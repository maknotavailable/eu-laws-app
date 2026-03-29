/**
 * CELEX number parser.
 * Format: [Sector][Year][Type][Number]
 * Example: 32016R0679 -> Sector 3, Year 2016, Regulation, Number 679
 */

const SECTOR_NAMES: Record<string, string> = {
  "1": "Treaties",
  "2": "International agreements",
  "3": "Secondary legislation",
  "4": "Complementary legislation",
  "5": "Preparatory documents",
  "6": "Case law",
  "7": "National implementation",
  "8": "References to national case law",
  "9": "Parliamentary questions",
  "0": "Consolidated texts",
  C: "Other documents",
  E: "EFTA documents",
};

const TYPE_NAMES: Record<string, string> = {
  R: "Regulation",
  L: "Directive",
  D: "Decision",
  H: "Recommendation",
  A: "Opinion",
  PC: "Proposal for a Regulation",
  DC: "Proposal for a Directive",
};

export interface CelexInfo {
  celex: string;
  sector: string;
  sectorName: string;
  year: number;
  type: string;
  typeName: string;
  number: number;
}

export function parseCelex(celex: string): CelexInfo | null {
  // Allow optional corrigendum suffix like R(01), R(04) at the end
  const match = celex.match(/^(\d)(\d{4})([A-Z]{1,2})(\d+)(?:[A-Z]\(\d+\))?$/);
  if (!match) return null;

  const [, sector, yearStr, type, numberStr] = match;
  return {
    celex,
    sector,
    sectorName: SECTOR_NAMES[sector] ?? "Unknown",
    year: parseInt(yearStr, 10),
    type,
    typeName: TYPE_NAMES[type] ?? type,
    number: parseInt(numberStr, 10),
  };
}

/** Convert CELEX to file path in the law repo */
export function celexToFilePath(celex: string): string | null {
  const info = parseCelex(celex);
  if (!info) return null;
  if (info.type === "R") {
    return `regulations/${info.year}/reg-${info.year}-${info.number}.md`;
  }
  if (info.type === "L") {
    return `directives/${info.year}/dir-${info.year}-${info.number}.md`;
  }
  if (info.type === "D") {
    return `decisions/${info.year}/dec-${info.year}-${info.number}.md`;
  }
  return null;
}

/**
 * Parse a consolidated CELEX number.
 * Format: 0[Year][Type][Number]-[YYYYMMDD]
 * Example: 02016R0679-20180525 -> original 32016R0679, date 2018-05-25
 */
export interface ConsolidatedCelexInfo {
  celex: string;
  originalCelex: string;
  year: number;
  type: string;
  typeName: string;
  number: number;
  consolidationDate: string; // YYYY-MM-DD
}

export function parseConsolidatedCelex(celex: string): ConsolidatedCelexInfo | null {
  const match = celex.match(/^0(\d{4})([A-Z]{1,2})(\d+)-(\d{4})(\d{2})(\d{2})$/);
  if (!match) return null;

  const [, yearStr, type, numberStr, y, m, d] = match;
  return {
    celex,
    originalCelex: `3${yearStr}${type}${numberStr}`,
    year: parseInt(yearStr, 10),
    type,
    typeName: TYPE_NAMES[type] ?? type,
    number: parseInt(numberStr, 10),
    consolidationDate: `${y}-${m}-${d}`,
  };
}

/** Convert file path back to a human-friendly label */
export function filePathToLabel(filePath: string): string {
  const match = filePath.match(/(reg|dir|dec)-(\d{4})-(\d+)\.md$/);
  if (!match) return filePath;
  const typeMap: Record<string, string> = { reg: "Regulation", dir: "Directive", dec: "Decision" };
  return `${typeMap[match[1]] ?? match[1]} ${match[2]}/${match[3]}`;
}
