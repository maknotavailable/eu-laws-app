import { writeFile, readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";

const VOTES_CSV_URL = "https://github.com/HowTheyVote/data/releases/latest/download/votes.csv.gz";

const CACHE_FILE = new URL(".cache/votes-ep.json", import.meta.url).pathname;

/**
 * Vote summary — no individual MEP votes here (those are too large to hold
 * in memory; they're streamed during commit-votes instead).
 */
export interface EpVote {
  id: string;
  date: string;
  title: string;
  procedureReference: string | null;
  result: {
    for: number;
    against: number;
    abstention: number;
  };
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split("\n");
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseCsvLine(line);
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] ?? "";
    }
    rows.push(row);
  }

  return rows;
}

async function fetchGzippedCsv(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "eu-rule/0.1 (legislation-tracker)",
      Accept: "application/gzip",
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const gunzip = createGunzip();
    const stream = Readable.from(buffer);
    stream
      .pipe(gunzip)
      .on("data", (chunk: Buffer) => chunks.push(chunk))
      .on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")))
      .on("error", reject);
  });
}

export async function discoverVotesEp(options: { limit?: number } = {}): Promise<EpVote[]> {
  console.log("Downloading EP vote summaries from HowTheyVote.eu...");

  console.log("  Fetching votes.csv.gz (~700KB)...");
  const votesCsv = await fetchGzippedCsv(VOTES_CSV_URL);
  console.log("  Got votes.csv");

  console.log("  Parsing CSV data...");
  const voteRows = parseCsv(votesCsv);
  console.log(`  Parsed ${voteRows.length} votes`);

  let allVotes: EpVote[] = [];

  for (const v of voteRows) {
    allVotes.push({
      id: v.id,
      date: v.timestamp?.slice(0, 10) ?? "",
      title: v.display_title ?? "",
      procedureReference: v.procedure_reference || null,
      result: {
        for: parseInt(v.count_for ?? "0", 10),
        against: parseInt(v.count_against ?? "0", 10),
        abstention: parseInt(v.count_abstention ?? "0", 10),
      },
    });
  }

  if (options.limit) {
    allVotes = allVotes.slice(0, options.limit);
  }

  // Merge with existing
  const existing = await loadVotesEp();
  const existingMap = new Map(existing.map((v) => [v.id, v]));
  let added = 0;

  for (const vote of allVotes) {
    if (!existingMap.has(vote.id)) {
      existingMap.set(vote.id, vote);
      added++;
    }
  }

  const merged = Array.from(existingMap.values());
  console.log(`Discovered ${allVotes.length} EP votes (added: ${added}, total: ${merged.length}).`);

  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(merged, null, 2));
  console.log(`Saved to ${CACHE_FILE}`);

  return merged;
}

export async function loadVotesEp(): Promise<EpVote[]> {
  try {
    const data = await readFile(CACHE_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}
