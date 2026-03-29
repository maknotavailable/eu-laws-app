import simpleGit from "simple-git";
import { resolve } from "node:path";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";

const LAW_REPO_PATH = resolve(process.env.LAW_REPO_PATH ?? "../eu-law-data");

const git = simpleGit(LAW_REPO_PATH);

export interface LawFrontmatter {
  celex: string;
  eli?: string;
  title: string;
  type: string;
  number: number;
  year: number;
  date_document: string;
  date_entry_into_force?: string;
  in_force?: boolean;
  [key: string]: unknown;
}

export interface LawFile {
  filePath: string;
  frontmatter: LawFrontmatter;
  content: string;
}

export interface GitCommit {
  hash: string;
  date: string;
  message: string;
  author: string;
}

/** Recursively find all .md files in the law repo */
export async function listLawFiles(): Promise<string[]> {
  const files: string[] = [];

  async function walk(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        await walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(fullPath.slice(LAW_REPO_PATH.length + 1));
      }
    }
  }

  await walk(LAW_REPO_PATH);
  return files;
}

/** Read a law file and parse its frontmatter */
export async function readLaw(filePath: string): Promise<LawFile> {
  const fullPath = join(LAW_REPO_PATH, filePath);
  const raw = await readFile(fullPath, "utf-8");
  const { data, content } = matter(raw);
  return {
    filePath,
    frontmatter: data as LawFrontmatter,
    content,
  };
}

/** Get git log for a specific file */
export async function getLawHistory(filePath: string): Promise<GitCommit[]> {
  try {
    const log = await git.log({ file: filePath, maxCount: 100 });
    return log.all.map((entry) => ({
      hash: entry.hash,
      date: entry.date,
      message: entry.message,
      author: entry.author_name,
    }));
  } catch {
    return [];
  }
}

/** Get file content at a specific commit */
export async function getLawAtCommit(filePath: string, hash: string): Promise<string> {
  const result = await git.show([`${hash}:${filePath}`]);
  return result;
}

/** Get diff between two commits for a file */
export async function getLawDiff(filePath: string, fromHash: string, toHash: string): Promise<string> {
  const result = await git.diff([fromHash, toHash, "--", filePath]);
  return result;
}

/** Get the repo path */
export function getRepoPath(): string {
  return LAW_REPO_PATH;
}
