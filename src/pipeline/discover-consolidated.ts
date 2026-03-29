import { writeFile, readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const SPARQL_ENDPOINT = process.env.CELLAR_SPARQL_ENDPOINT ?? "http://publications.europa.eu/webapi/rdf/sparql";
const CACHE_FILE = new URL(".cache/consolidated.json", import.meta.url).pathname;

export interface ConsolidatedVersion {
  celex: string; // e.g. "02016R0679-20180525"
  originalCelex: string; // e.g. "32016R0679"
  title: string;
  consolidationDate: string; // e.g. "2018-05-25"
}

const SPARQL_QUERY = `
PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

SELECT DISTINCT ?celex ?title ?consDate ?origCelex
WHERE {
  ?work cdm:work_has_resource-type <http://publications.europa.eu/resource/authority/resource-type/REG_CONS> .
  ?work cdm:resource_legal_id_celex ?celex .
  ?work cdm:work_date_document ?consDate .

  ?work cdm:consolidated_version_of ?origWork .
  ?origWork cdm:resource_legal_id_celex ?origCelex .

  ?exp cdm:expression_belongs_to_work ?work .
  ?exp cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> .
  ?exp cdm:expression_title ?title .

  FILTER NOT EXISTS { ?work cdm:do_not_index "true"^^xsd:boolean }
}
ORDER BY ?origCelex ?consDate
`;

async function runSparqlQuery(query: string, offset: number, limit: number): Promise<any> {
  const paginatedQuery = `${query}\nOFFSET ${offset}\nLIMIT ${limit}`;

  const res = await fetch(SPARQL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/sparql-results+json",
    },
    body: `query=${encodeURIComponent(paginatedQuery)}`,
  });

  if (!res.ok) {
    throw new Error(`SPARQL query failed: ${res.status} ${res.statusText}`);
  }

  return res.json();
}

export async function discoverConsolidated(options: { limit?: number } = {}): Promise<ConsolidatedVersion[]> {
  const allResults: ConsolidatedVersion[] = [];
  const pageSize = 1000;
  let offset = 0;
  const maxResults = options.limit ?? Infinity;

  console.log("Discovering consolidated regulation versions via CELLAR SPARQL...");

  while (true) {
    const batchLimit = Math.min(pageSize, maxResults - allResults.length);
    if (batchLimit <= 0) break;

    console.log(`  Fetching offset ${offset}, limit ${batchLimit}...`);
    const data = await runSparqlQuery(SPARQL_QUERY, offset, batchLimit);
    const bindings = data.results?.bindings ?? [];

    if (bindings.length === 0) break;

    for (const binding of bindings) {
      allResults.push({
        celex: binding.celex.value,
        originalCelex: binding.origCelex.value,
        title: binding.title.value,
        consolidationDate: binding.consDate.value,
      });
    }

    console.log(`  Got ${bindings.length} results (total: ${allResults.length})`);

    if (bindings.length < batchLimit || allResults.length >= maxResults) break;
    offset += pageSize;

    await sleep(1000);
  }

  // Deduplicate by consolidated CELEX
  const seen = new Set<string>();
  const deduped = allResults.filter((r) => {
    if (seen.has(r.celex)) return false;
    seen.add(r.celex);
    return true;
  });

  // Merge with existing cache
  const existing = await loadConsolidated();
  const existingMap = new Map(existing.map((r) => [r.celex, r]));
  let added = 0;

  for (const ver of deduped) {
    if (!existingMap.has(ver.celex)) {
      existingMap.set(ver.celex, ver);
      added++;
    }
  }

  const merged = Array.from(existingMap.values());
  console.log(`Discovered ${deduped.length} consolidated versions (added: ${added}, total: ${merged.length}).`);

  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(merged, null, 2));
  console.log(`Saved to ${CACHE_FILE}`);

  return merged;
}

export async function loadConsolidated(): Promise<ConsolidatedVersion[]> {
  try {
    const data = await readFile(CACHE_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
