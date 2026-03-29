import { writeFile, readFile, mkdir, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { loadDiscovered, type DiscoveredRegulation } from "./discover.ts";
import { loadConsolidated } from "./discover-consolidated.ts";

const EURLEX_BASE = process.env.EURLEX_BASE_URL ?? "https://eur-lex.europa.eu";
const CACHE_DIR = new URL(".cache/html", import.meta.url).pathname;
const RATE_LIMIT_MS = parseInt(process.env.FETCH_RATE_LIMIT_MS ?? "1000", 10);

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function fetchAll(options: { limit?: number } = {}): Promise<void> {
  const regulations = await loadDiscovered();
  // Also include consolidated versions for fetching
  const consolidated = await loadConsolidated();
  const consolidatedAsFetchable = consolidated.map((c) => ({ celex: c.celex }));

  const allItems = [...regulations, ...consolidatedAsFetchable];
  if (allItems.length === 0) {
    console.log("No discovered regulations. Run 'discover' first.");
    return;
  }

  await mkdir(CACHE_DIR, { recursive: true });

  const toFetch = options.limit ? allItems.slice(0, options.limit) : allItems;
  let fetched = 0;
  let skipped = 0;
  let failed = 0;

  console.log(`Fetching HTML for ${toFetch.length} items (${regulations.length} regulations + ${consolidatedAsFetchable.length} consolidated)...`);

  for (const reg of toFetch) {
    const cachePath = join(CACHE_DIR, `${reg.celex}.html`);

    if (await fileExists(cachePath)) {
      skipped++;
      continue;
    }

    try {
      const html = await fetchRegulationHtml(reg.celex);
      if (html) {
        await writeFile(cachePath, html);
        fetched++;
        console.log(`  [${fetched}] Fetched ${reg.celex}`);
      } else {
        failed++;
        console.warn(`  [SKIP] No HTML content for ${reg.celex}`);
      }
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${reg.celex}: ${(err as Error).message}`);
    }

    await sleep(RATE_LIMIT_MS);
  }

  console.log(`Done. Fetched: ${fetched}, Skipped (cached): ${skipped}, Failed: ${failed}`);
}

export async function fetchRegulationHtml(celex: string, retries = 3): Promise<string | null> {
  const url = `${EURLEX_BASE}/legal-content/EN/TXT/HTML/?uri=CELEX:${celex}`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "eu-rule/0.1 (https://github.com/eu-rule; legislation-tracker)",
        Accept: "text/html",
      },
    });

    if (res.ok) {
      return res.text();
    }

    if (res.status === 429 || res.status === 503) {
      const backoff = RATE_LIMIT_MS * Math.pow(2, attempt);
      console.warn(`  Rate limited on ${celex}, waiting ${backoff}ms...`);
      await sleep(backoff);
      continue;
    }

    if (res.status === 404) {
      return null;
    }

    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  }

  throw new Error(`Failed after ${retries} retries`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
