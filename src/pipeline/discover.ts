import { writeFile, readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const SPARQL_ENDPOINT = process.env.CELLAR_SPARQL_ENDPOINT ?? "http://publications.europa.eu/webapi/rdf/sparql";
const CACHE_FILE = new URL(".cache/discovered.json", import.meta.url).pathname;

export interface DiscoveredRegulation {
  celex: string;
  title: string;
  dateDocument: string;
  dateEntryIntoForce: string | null;
  inForce: boolean;
  procedureReference: string | null;
}

const SPARQL_QUERY = `
PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

SELECT DISTINCT ?celex ?title ?date ?force_date ?in_force ?procedure
WHERE {
  ?work cdm:work_has_resource-type <http://publications.europa.eu/resource/authority/resource-type/REG> .
  ?work cdm:resource_legal_id_celex ?celex .
  ?work cdm:work_date_document ?date .

  OPTIONAL { ?work cdm:resource_legal_date_entry-into-force ?force_date . }
  OPTIONAL { ?work cdm:resource_legal_in-force ?in_force . }
  OPTIONAL { ?work cdm:resource_legal_based_on_concept_type_procedure ?procedure . }

  ?exp cdm:expression_belongs_to_work ?work .
  ?exp cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> .
  ?exp cdm:expression_title ?title .

  FILTER NOT EXISTS { ?work cdm:do_not_index "true"^^xsd:boolean }
}
ORDER BY DESC(?date)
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

export async function discover(options: { limit?: number } = {}): Promise<DiscoveredRegulation[]> {
  const allResults: DiscoveredRegulation[] = [];
  const pageSize = 1000;
  let offset = 0;
  const maxResults = options.limit ?? Infinity;

  console.log("Discovering EU regulations via CELLAR SPARQL...");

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
        title: binding.title.value,
        dateDocument: binding.date.value,
        dateEntryIntoForce: binding.force_date?.value ?? null,
        inForce: binding.in_force?.value === "true",
        procedureReference: binding.procedure?.value ?? null,
      });
    }

    console.log(`  Got ${bindings.length} results (total: ${allResults.length})`);

    if (bindings.length < batchLimit || allResults.length >= maxResults) break;
    offset += pageSize;

    // Rate limit
    await sleep(1000);
  }

  // Deduplicate by CELEX (SPARQL can return duplicates due to multiple expressions)
  const seen = new Set<string>();
  const deduped = allResults.filter((r) => {
    if (seen.has(r.celex)) return false;
    seen.add(r.celex);
    return true;
  });

  // Merge with existing cache — update changed entries, keep the rest
  const existing = await loadDiscovered();
  const { merged, added, updated } = mergeDiscovered(existing, deduped);
  console.log(`Discovered ${deduped.length} unique regulations (added: ${added}, updated: ${updated}, total: ${merged.length}).`);

  // Save to cache
  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(merged, null, 2));
  console.log(`Saved to ${CACHE_FILE}`);

  return merged;
}

export function mergeDiscovered(
  existing: DiscoveredRegulation[],
  incoming: DiscoveredRegulation[],
): { merged: DiscoveredRegulation[]; added: number; updated: number } {
  const existingMap = new Map(existing.map((r) => [r.celex, r]));
  let added = 0;
  let updated = 0;

  for (const reg of incoming) {
    const prev = existingMap.get(reg.celex);
    if (!prev) {
      existingMap.set(reg.celex, reg);
      added++;
    } else if (
      prev.title !== reg.title ||
      prev.dateDocument !== reg.dateDocument ||
      prev.dateEntryIntoForce !== reg.dateEntryIntoForce ||
      prev.inForce !== reg.inForce ||
      prev.procedureReference !== reg.procedureReference
    ) {
      existingMap.set(reg.celex, reg);
      updated++;
    }
  }

  return { merged: Array.from(existingMap.values()), added, updated };
}

export async function loadDiscovered(): Promise<DiscoveredRegulation[]> {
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
