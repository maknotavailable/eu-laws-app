import simpleGit from "simple-git";
import { readFile, readdir, mkdir, writeFile as fsWriteFile } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import matter from "gray-matter";
import { parseConsolidatedCelex, celexToFilePath } from "../lib/celex.ts";
import { loadConsolidated, type ConsolidatedVersion } from "./discover-consolidated.ts";

const LAW_REPO_PATH = resolve(process.env.LAW_REPO_PATH ?? "../eu-law-data");
const PARSED_DIR = new URL(".cache/parsed", import.meta.url).pathname;

interface ConsolidatedLaw {
  celex: string; // consolidated celex
  originalCelex: string;
  title: string;
  consolidationDate: string;
  filePath: string; // target path in law repo (original file)
  sourcePath: string; // path to parsed .md file
}

export async function commitConsolidated(options: { limit?: number } = {}): Promise<void> {
  const git = simpleGit(LAW_REPO_PATH);

  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    console.error(`${LAW_REPO_PATH} is not a git repository. Run 'git init' there first.`);
    return;
  }

  // Load consolidated versions from discovery cache
  const consolidated = await loadConsolidated();
  if (consolidated.length === 0) {
    console.log("No consolidated versions. Run 'discover-consolidated' first.");
    return;
  }

  // Find which consolidated versions have been parsed (have .md in cache)
  let parsedFiles: Set<string>;
  try {
    const files = await readdir(PARSED_DIR);
    parsedFiles = new Set(files.filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, "")));
  } catch {
    console.log("No parsed files. Run 'fetch' and 'parse' first.");
    return;
  }

  // Build list of consolidated versions that have parsed files and can be mapped to originals
  const laws: ConsolidatedLaw[] = [];

  for (const ver of consolidated) {
    if (!parsedFiles.has(ver.celex)) continue;

    const info = parseConsolidatedCelex(ver.celex);
    if (!info) {
      // Try using the originalCelex from discovery directly
      const filePath = celexToFilePath(ver.originalCelex);
      if (!filePath) {
        console.warn(`  Cannot map ${ver.celex} (original: ${ver.originalCelex}) to file path, skipping.`);
        continue;
      }
      laws.push({
        celex: ver.celex,
        originalCelex: ver.originalCelex,
        title: ver.title,
        consolidationDate: ver.consolidationDate,
        filePath,
        sourcePath: join(PARSED_DIR, `${ver.celex}.md`),
      });
      continue;
    }

    const filePath = celexToFilePath(info.originalCelex);
    if (!filePath) {
      console.warn(`  Cannot map original CELEX ${info.originalCelex} to file path, skipping.`);
      continue;
    }

    laws.push({
      celex: ver.celex,
      originalCelex: info.originalCelex,
      title: ver.title,
      consolidationDate: info.consolidationDate,
      filePath,
      sourcePath: join(PARSED_DIR, `${ver.celex}.md`),
    });
  }

  // Sort by original CELEX then by consolidation date (chronological updates per regulation)
  laws.sort((a, b) => {
    const cmp = a.originalCelex.localeCompare(b.originalCelex);
    if (cmp !== 0) return cmp;
    return a.consolidationDate.localeCompare(b.consolidationDate);
  });

  const toCommit = options.limit ? laws.slice(0, options.limit) : laws;

  console.log(`Committing ${toCommit.length} consolidated versions to ${LAW_REPO_PATH}...`);

  let committed = 0;
  let skipped = 0;

  for (const law of toCommit) {
    const targetPath = join(LAW_REPO_PATH, law.filePath);

    // Read new content
    const newContent = await readFile(law.sourcePath, "utf-8");

    // Check if file already exists with same content
    try {
      const existing = await readFile(targetPath, "utf-8");
      if (existing === newContent) {
        skipped++;
        continue;
      }
    } catch {
      // Original file doesn't exist yet — skip this consolidated version
      // (the original [ENACT] commit should come first)
      console.warn(`  [SKIP] Original file ${law.filePath} doesn't exist yet for ${law.celex}`);
      skipped++;
      continue;
    }

    // Ensure directory exists
    await mkdir(dirname(targetPath), { recursive: true });

    // Overwrite with consolidated content
    await fsWriteFile(targetPath, newContent);

    // Stage and commit with historical date
    await git.add(law.filePath);

    const commitDate = `${law.consolidationDate}T00:00:00+00:00`;
    const shortTitle = law.title.length > 80 ? law.title.slice(0, 77) + "..." : law.title;
    const message = `[CONSOLIDATED] ${shortTitle}\n\nCELEX: ${law.celex}\nConsolidates: ${law.originalCelex}\nDate: ${law.consolidationDate}`;

    await git
      .env("GIT_AUTHOR_DATE", commitDate)
      .env("GIT_COMMITTER_DATE", commitDate)
      .commit(message);

    committed++;
    if (committed % 10 === 0) {
      console.log(`  Committed ${committed}/${toCommit.length}...`);
    }
  }

  console.log(`Done. Committed: ${committed}, Skipped (unchanged/missing): ${skipped}`);
}
