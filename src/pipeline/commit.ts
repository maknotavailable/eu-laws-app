import simpleGit from "simple-git";
import { readFile, readdir, mkdir, writeFile as fsWriteFile } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import matter from "gray-matter";
import { parseCelex, celexToFilePath } from "../lib/celex.ts";

const LAW_REPO_PATH = resolve(process.env.LAW_REPO_PATH ?? "../eu-law-data");
const PARSED_DIR = new URL(".cache/parsed", import.meta.url).pathname;

interface ParsedLaw {
  celex: string;
  title: string;
  dateDocument: string;
  filePath: string; // target path in law repo
  sourcePath: string; // path to parsed .md file
}

export async function commitAll(options: { limit?: number } = {}): Promise<void> {
  const git = simpleGit(LAW_REPO_PATH);

  // Check if repo is initialized
  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    console.error(`${LAW_REPO_PATH} is not a git repository. Run 'git init' there first.`);
    return;
  }

  let files: string[];
  try {
    files = (await readdir(PARSED_DIR)).filter((f) => f.endsWith(".md"));
  } catch {
    console.log("No parsed files. Run 'parse' first.");
    return;
  }

  // Read and sort by date
  const laws: ParsedLaw[] = [];
  for (const file of files) {
    const sourcePath = join(PARSED_DIR, file);
    const raw = await readFile(sourcePath, "utf-8");
    const { data } = matter(raw);
    const celex = data.celex as string;
    const filePath = celexToFilePath(celex);
    if (!filePath) {
      console.warn(`  Cannot map CELEX ${celex} to file path, skipping.`);
      continue;
    }
    laws.push({
      celex,
      title: data.title as string,
      dateDocument: data.date_document as string,
      filePath,
      sourcePath,
    });
  }

  // Sort by date ascending (chronological commits)
  laws.sort((a, b) => a.dateDocument.localeCompare(b.dateDocument));

  const toCommit = options.limit ? laws.slice(0, options.limit) : laws;

  console.log(`Committing ${toCommit.length} regulations to ${LAW_REPO_PATH}...`);

  let committed = 0;
  let skipped = 0;

  for (const law of toCommit) {
    const targetPath = join(LAW_REPO_PATH, law.filePath);

    // Check if file already exists with same content
    try {
      const existing = await readFile(targetPath, "utf-8");
      const newContent = await readFile(law.sourcePath, "utf-8");
      if (existing === newContent) {
        skipped++;
        continue;
      }
    } catch {
      // File doesn't exist yet, will create
    }

    // Ensure directory exists
    await mkdir(dirname(targetPath), { recursive: true });

    // Copy parsed file to law repo
    const content = await readFile(law.sourcePath, "utf-8");
    await fsWriteFile(targetPath, content);

    // Stage and commit with historical date
    await git.add(law.filePath);

    // Apple Git doesn't support pre-1970 dates; clamp to epoch minimum
    const parsed = new Date(law.dateDocument);
    const commitDate = parsed.getTime() < 0
      ? "1970-01-01T00:00:01+00:00"
      : `${law.dateDocument}T00:00:00+00:00`;
    const shortTitle = law.title.length > 80 ? law.title.slice(0, 77) + "..." : law.title;
    const message = `[ENACT] ${shortTitle}\n\nCELEX: ${law.celex}\nDate: ${law.dateDocument}`;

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
