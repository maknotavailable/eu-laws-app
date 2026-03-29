import MiniSearch from "minisearch";
import { listLawFiles, readLaw, type LawFrontmatter } from "./git-reader.ts";

export interface LawEntry {
  id: string; // celex
  celex: string;
  title: string;
  type: string;
  number: number;
  year: number;
  dateDocument: string;
  dateEntryIntoForce: string | null;
  inForce: boolean;
  filePath: string;
  eli: string | null;
}

let laws: LawEntry[] = [];
let miniSearch: MiniSearch<LawEntry>;

export async function initIndex(): Promise<void> {
  const files = await listLawFiles();
  laws = [];

  for (const filePath of files) {
    try {
      const { frontmatter } = await readLaw(filePath);
      laws.push(frontmatterToEntry(frontmatter, filePath));
    } catch (err) {
      console.warn(`Skipping ${filePath}:`, (err as Error).message);
    }
  }

  miniSearch = new MiniSearch<LawEntry>({
    fields: ["title", "celex"],
    storeFields: ["celex", "title", "type", "year", "dateDocument", "inForce", "filePath"],
    idField: "id",
    searchOptions: {
      boost: { title: 2 },
      fuzzy: 0.2,
      prefix: true,
    },
  });

  miniSearch.addAll(laws);
  console.log(`Indexed ${laws.length} laws.`);
}

function frontmatterToEntry(fm: LawFrontmatter, filePath: string): LawEntry {
  return {
    id: fm.celex,
    celex: fm.celex,
    title: fm.title,
    type: fm.type,
    number: fm.number,
    year: fm.year,
    dateDocument: fm.date_document,
    dateEntryIntoForce: fm.date_entry_into_force ?? null,
    inForce: fm.in_force ?? true,
    filePath,
    eli: (fm.eli as string) ?? null,
  };
}

export function search(query: string, limit = 20): LawEntry[] {
  if (!miniSearch) return [];
  const results = miniSearch.search(query, { limit });
  return results.map((r) => {
    const entry = laws.find((l) => l.celex === r.id);
    return entry!;
  }).filter(Boolean);
}

export function getAllLaws(): LawEntry[] {
  return laws;
}

export function getLawByCelex(celex: string): LawEntry | undefined {
  return laws.find((l) => l.celex === celex);
}

export function getLawsByYear(year: number): LawEntry[] {
  return laws.filter((l) => l.year === year);
}

export function getStats(): { total: number; inForce: number; years: number[]; types: Record<string, number> } {
  const years = [...new Set(laws.map((l) => l.year))].sort((a, b) => a - b);
  const types: Record<string, number> = {};
  let inForce = 0;

  for (const law of laws) {
    types[law.type] = (types[law.type] ?? 0) + 1;
    if (law.inForce) inForce++;
  }

  return { total: laws.length, inForce, years, types };
}
