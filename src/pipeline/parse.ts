import { readFile, writeFile, readdir, mkdir, stat } from "node:fs/promises";
import { join, basename } from "node:path";
import { load } from "cheerio";
import TurndownService from "turndown";
import { loadDiscovered, type DiscoveredRegulation } from "./discover.ts";
import { loadConsolidated } from "./discover-consolidated.ts";
import { parseCelex, parseConsolidatedCelex } from "../lib/celex.ts";

const HTML_CACHE_DIR = new URL(".cache/html", import.meta.url).pathname;
const PARSED_DIR = new URL(".cache/parsed", import.meta.url).pathname;

export async function parseAll(options: { limit?: number } = {}): Promise<void> {
  const discovered = await loadDiscovered();
  const discoveredMap = new Map(discovered.map((r) => [r.celex, r]));

  // Build metadata for consolidated versions so they can be parsed too
  const consolidated = await loadConsolidated();
  for (const c of consolidated) {
    if (!discoveredMap.has(c.celex)) {
      const consInfo = parseConsolidatedCelex(c.celex);
      // Find the original regulation to get its metadata
      const original = discoveredMap.get(c.originalCelex);
      discoveredMap.set(c.celex, {
        celex: c.originalCelex, // Use original celex for frontmatter
        title: c.title || original?.title || "Consolidated version",
        dateDocument: c.consolidationDate,
        dateEntryIntoForce: original?.dateEntryIntoForce ?? null,
        inForce: original?.inForce ?? true,
        procedureReference: original?.procedureReference ?? null,
      });
    }
  }

  await mkdir(PARSED_DIR, { recursive: true });

  let files: string[];
  try {
    files = (await readdir(HTML_CACHE_DIR)).filter((f) => f.endsWith(".html"));
  } catch {
    console.log("No cached HTML files. Run 'fetch' first.");
    return;
  }

  if (options.limit) {
    files = files.slice(0, options.limit);
  }

  let parsed = 0;
  let skipped = 0;
  let failed = 0;

  console.log(`Parsing ${files.length} HTML files...`);

  for (const file of files) {
    const celex = basename(file, ".html");
    const metadata = discoveredMap.get(celex);
    if (!metadata) {
      console.warn(`  [SKIP] No metadata for ${celex}`);
      continue;
    }

    try {
      const htmlPath = join(HTML_CACHE_DIR, file);
      const outPath = join(PARSED_DIR, `${celex}.md`);

      // Skip if parsed file exists and is newer than the HTML source
      try {
        const [htmlStat, parsedStat] = await Promise.all([stat(htmlPath), stat(outPath)]);
        if (parsedStat.mtimeMs >= htmlStat.mtimeMs) {
          skipped++;
          continue;
        }
      } catch {
        // Parsed file doesn't exist yet, proceed
      }

      const html = await readFile(htmlPath, "utf-8");
      const markdown = parseRegulationHtml(html, metadata);
      const celexInfo = parseCelex(celex);

      if (!celexInfo) {
        console.warn(`  [SKIP] Cannot parse CELEX: ${celex}`);
        continue;
      }

      await writeFile(outPath, markdown);
      parsed++;

      if (parsed % 50 === 0) {
        console.log(`  Parsed ${parsed} files...`);
      }
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${celex}: ${(err as Error).message}`);
    }
  }

  console.log(`Done. Parsed: ${parsed}, Skipped (unchanged): ${skipped}, Failed: ${failed}`);
}

export function parseRegulationHtml(html: string, metadata: DiscoveredRegulation): string {
  const $ = load(html);
  const turndown = createTurndownService();

  // Try to extract the main content area
  let contentEl = $(".eli-container").first();
  if (contentEl.length === 0) contentEl = $("#document1").first();
  if (contentEl.length === 0) contentEl = $("body").first();

  // Remove elements we don't want
  contentEl.find("style, script, .oj-note, .oj-remark").remove();

  // Convert to markdown
  let body = turndown.turndown(contentEl.html() ?? "");

  // Clean up excessive whitespace
  body = body
    .replace(/\n{4,}/g, "\n\n\n")
    .replace(/[ \t]+$/gm, "")
    .trim();

  // Build frontmatter
  const celexInfo = parseCelex(metadata.celex);
  const frontmatter = buildFrontmatter(metadata, celexInfo);

  return `${frontmatter}\n\n${body}\n`;
}

export function buildFrontmatter(metadata: DiscoveredRegulation, celexInfo: ReturnType<typeof parseCelex>): string {
  const lines = ["---"];
  lines.push(`celex: "${metadata.celex}"`);
  lines.push(`eli: "http://data.europa.eu/eli/reg/${celexInfo?.year}/${celexInfo?.number}/oj"`);
  lines.push(`title: "${escapeYaml(metadata.title)}"`);
  lines.push(`type: "regulation"`);
  lines.push(`number: ${celexInfo?.number ?? 0}`);
  lines.push(`year: ${celexInfo?.year ?? 0}`);
  lines.push(`date_document: "${metadata.dateDocument}"`);
  if (metadata.dateEntryIntoForce) {
    lines.push(`date_entry_into_force: "${metadata.dateEntryIntoForce}"`);
  }
  lines.push(`in_force: ${metadata.inForce}`);
  if (metadata.procedureReference) {
    lines.push(`procedure_reference: "${escapeYaml(metadata.procedureReference)}"`);
  }
  lines.push("---");
  return lines.join("\n");
}

function escapeYaml(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

function createTurndownService(): TurndownService {
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });

  // Custom rule: EUR-Lex article headings
  td.addRule("eurlex-article-heading", {
    filter(node) {
      return (
        node.nodeName === "P" &&
        (node.classList?.contains("oj-ti-art") || node.classList?.contains("oj-ti-section-1"))
      );
    },
    replacement(content) {
      return `\n### ${content.trim()}\n\n`;
    },
  });

  // Custom rule: EUR-Lex chapter headings
  td.addRule("eurlex-chapter-heading", {
    filter(node) {
      return (
        node.nodeName === "P" &&
        (node.classList?.contains("oj-ti-grseq-1") ||
          node.classList?.contains("oj-ti-grseq-2") ||
          node.classList?.contains("oj-ti-section-2"))
      );
    },
    replacement(content) {
      return `\n## ${content.trim()}\n\n`;
    },
  });

  // Custom rule: EUR-Lex title
  td.addRule("eurlex-title", {
    filter(node) {
      return node.nodeName === "P" && node.classList?.contains("oj-doc-ti") === true;
    },
    replacement(content) {
      return `\n# ${content.trim()}\n\n`;
    },
  });

  return td;
}
