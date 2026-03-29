import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { match } from "./router.ts";
import { initIndex } from "./lib/law-index.ts";
import { initVoteIndex } from "./lib/vote-index.ts";
import "./pages/home.ts";
import "./pages/browse.ts";
import "./pages/regulation.ts";
import "./pages/history.ts";
import "./pages/diff.ts";
import "./pages/search.ts";
import "./pages/votes.ts";
import "./pages/vote-detail.ts";

const PORT = parseInt(process.env.PORT ?? "3000", 10);
const PUBLIC_DIR = join(import.meta.dirname, "..", "public");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

async function serveStatic(pathname: string): Promise<{ body: Buffer; contentType: string } | null> {
  try {
    const filePath = join(PUBLIC_DIR, pathname);
    if (!filePath.startsWith(PUBLIC_DIR)) return null;
    const body = await readFile(filePath);
    const ext = extname(pathname);
    return { body, contentType: MIME_TYPES[ext] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

async function main() {
  console.log("Building law index...");
  await initIndex();
  console.log("Law index ready.");

  console.log("Building vote index...");
  await initVoteIndex();
  console.log("Vote index ready.");

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    const method = req.method ?? "GET";

    // Try static files first
    const staticFile = await serveStatic(url.pathname);
    if (staticFile) {
      res.writeHead(200, { "Content-Type": staticFile.contentType });
      res.end(staticFile.body);
      return;
    }

    // Try matched routes
    const matched = match(method, url.pathname);
    if (matched) {
      try {
        // Attach query params and url to req for handlers
        (req as any).query = Object.fromEntries(url.searchParams);
        (req as any).params = matched.params;
        await matched.handler(req, res, matched.params);
      } catch (err) {
        console.error("Handler error:", err);
        res.writeHead(500, { "Content-Type": "text/html" });
        res.end("<h1>500 Internal Server Error</h1>");
      }
      return;
    }

    // 404
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end("<h1>404 Not Found</h1>");
  });

  server.listen(PORT, () => {
    console.log(`EU Rule running at http://localhost:${PORT}`);
  });
}

main();
