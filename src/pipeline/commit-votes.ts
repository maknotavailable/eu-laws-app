import simpleGit from "simple-git";
import { readFile, mkdir, writeFile as fsWriteFile, access } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { loadVotesEp, type EpVote } from "./discover-votes-ep.ts";

const LAW_REPO_PATH = resolve(process.env.LAW_REPO_PATH ?? "../eu-law-data");

interface VoteFile {
  id: string;
  institution: string;
  date: string;
  subject: string;
  related_celex: string[];
  procedure_reference: string | null;
  result: { for: number; against: number; abstention: number };
}

function voteToFilePath(vote: EpVote): string {
  const year = vote.date.slice(0, 4);
  const safeId = vote.id.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `votes/ep/${year}/${safeId}.json`;
}

function epVoteToFile(vote: EpVote): VoteFile {
  return {
    id: `ep-${vote.id}`,
    institution: "european_parliament",
    date: vote.date,
    subject: vote.title,
    related_celex: [],
    procedure_reference: vote.procedureReference,
    result: vote.result,
  };
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function commitVotes(options: { limit?: number } = {}): Promise<void> {
  const git = simpleGit(LAW_REPO_PATH);

  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    console.error(`${LAW_REPO_PATH} is not a git repository. Run 'git init' there first.`);
    return;
  }

  const votes = await loadVotesEp();
  if (votes.length === 0) {
    console.log("No EP votes. Run 'discover-votes' first.");
    return;
  }

  // Sort by date ascending
  const sorted = [...votes].sort((a, b) => a.date.localeCompare(b.date));
  const toCommit = options.limit ? sorted.slice(0, options.limit) : sorted;

  console.log(`Committing ${toCommit.length} EP votes to ${LAW_REPO_PATH}...`);

  let committed = 0;
  let skipped = 0;

  for (const vote of toCommit) {
    const filePath = voteToFilePath(vote);
    const targetPath = join(LAW_REPO_PATH, filePath);
    const content = JSON.stringify(epVoteToFile(vote), null, 2) + "\n";

    // Skip if identical file exists
    if (await fileExists(targetPath)) {
      try {
        const existing = await readFile(targetPath, "utf-8");
        if (existing === content) {
          skipped++;
          continue;
        }
      } catch {
        // proceed to write
      }
    }

    await mkdir(dirname(targetPath), { recursive: true });
    await fsWriteFile(targetPath, content);
    await git.add(filePath);

    const commitDate = `${vote.date}T00:00:00+00:00`;
    const shortTitle = vote.title.length > 70 ? vote.title.slice(0, 67) + "..." : vote.title;
    const message = `[VOTE] EP: ${shortTitle}\n\nVote ID: ${vote.id}\nDate: ${vote.date}${vote.procedureReference ? `\nProcedure: ${vote.procedureReference}` : ""}`;

    await git
      .env("GIT_AUTHOR_DATE", commitDate)
      .env("GIT_COMMITTER_DATE", commitDate)
      .commit(message);

    committed++;
    if (committed % 10 === 0) {
      console.log(`  Committed ${committed}/${toCommit.length}...`);
    }
  }

  console.log(`Done. Committed: ${committed}, Skipped (unchanged): ${skipped}`);
}
