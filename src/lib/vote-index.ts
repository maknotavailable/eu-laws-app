import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const LAW_REPO_PATH = resolve(process.env.LAW_REPO_PATH ?? "../eu-law-data");

export interface VoteEntry {
  id: string;
  institution: string;
  date: string;
  subject: string;
  related_celex: string[];
  procedure_reference: string | null;
  result: { for: number; against: number; abstention: number };
  filePath: string;
}

let votes: VoteEntry[] = [];
let byCelex: Map<string, VoteEntry[]> = new Map();
let byProcedure: Map<string, VoteEntry[]> = new Map();
let byId: Map<string, VoteEntry> = new Map();

export async function initVoteIndex(): Promise<void> {
  votes = [];
  byCelex = new Map();
  byProcedure = new Map();
  byId = new Map();

  const votesDir = join(LAW_REPO_PATH, "votes");

  try {
    await readdir(votesDir);
  } catch {
    console.log("No votes directory found, vote index is empty.");
    return;
  }

  await walkVotes(votesDir, "votes");
  console.log(`Indexed ${votes.length} votes.`);
}

async function walkVotes(dir: string, relativePath: string): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    const relPath = `${relativePath}/${entry.name}`;

    if (entry.isDirectory()) {
      await walkVotes(fullPath, relPath);
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      try {
        const raw = await readFile(fullPath, "utf-8");
        const data = JSON.parse(raw) as VoteEntry;
        data.filePath = relPath;

        votes.push(data);
        byId.set(data.id, data);

        for (const celex of data.related_celex) {
          const existing = byCelex.get(celex) ?? [];
          existing.push(data);
          byCelex.set(celex, existing);
        }

        if (data.procedure_reference) {
          const existing = byProcedure.get(data.procedure_reference) ?? [];
          existing.push(data);
          byProcedure.set(data.procedure_reference, existing);
        }
      } catch (err) {
        console.warn(`Skipping ${relPath}:`, (err as Error).message);
      }
    }
  }
}

export function getVotesByCelex(celex: string): VoteEntry[] {
  return byCelex.get(celex) ?? [];
}

export function getVotesByProcedure(procedure: string): VoteEntry[] {
  return byProcedure.get(procedure) ?? [];
}

export function getVoteById(id: string): VoteEntry | undefined {
  return byId.get(id);
}

export function getAllVotes(): VoteEntry[] {
  return votes;
}
