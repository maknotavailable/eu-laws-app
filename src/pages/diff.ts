import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getLawByCelex } from "../lib/law-index.ts";
import { getLawDiff, getLawHistory, getLawAtCommit } from "../lib/git-reader.ts";

route("GET", "/regulation/:celex/diff", async (req, res, params) => {
  const query = (req as any).query as Record<string, string>;
  const entry = getLawByCelex(params.celex);
  if (!entry) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(layout("Not Found", `<h1>Regulation not found</h1>`));
    return;
  }

  const commits = await getLawHistory(entry.filePath);
  if (commits.length < 2 && !query.from) {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(
      layout(`Diff - ${entry.title}`, `
        <nav aria-label="breadcrumb"><ul>
          <li><a href="/regulation/${escapeHtml(params.celex)}">${escapeHtml(entry.title)}</a></li>
          <li>Diff</li>
        </ul></nav>
        <h1>No diff available</h1>
        <p>This regulation has fewer than 2 versions in its history.</p>
      `)
    );
    return;
  }

  const fromHash = query.from ?? commits[1]?.hash;
  const toHash = query.to ?? commits[0]?.hash;

  if (!fromHash || !toHash) {
    res.writeHead(400, { "Content-Type": "text/html" });
    res.end(layout("Diff", `<h1>Missing version parameters</h1><p>Provide <code>from</code> and <code>to</code> query parameters.</p>`));
    return;
  }

  const rawDiff = await getLawDiff(entry.filePath, fromHash, toHash);
  const diffHtml = renderDiffToHtml(rawDiff);

  const versionOptions = commits
    .map(
      (c) =>
        `<option value="${c.hash}">${new Date(c.date).toLocaleDateString("en-GB")} - ${c.hash.slice(0, 8)}</option>`
    )
    .join("\n");

  const html = layout(
    `Diff - ${entry.title}`,
    `
    <nav aria-label="breadcrumb"><ul>
      <li><a href="/regulation/${escapeHtml(params.celex)}">${escapeHtml(entry.title)}</a></li>
      <li><a href="/regulation/${escapeHtml(params.celex)}/history">History</a></li>
      <li>Diff</li>
    </ul></nav>

    <h1>Changes</h1>

    <form action="/regulation/${escapeHtml(params.celex)}/diff" method="get" class="diff-selector">
      <label>From:
        <select name="from">${versionOptions.replace(`value="${fromHash}"`, `value="${fromHash}" selected`)}</select>
      </label>
      <label>To:
        <select name="to">${versionOptions.replace(`value="${toHash}"`, `value="${toHash}" selected`)}</select>
      </label>
      <button type="submit">Compare</button>
    </form>

    <div class="diff-view">
      ${diffHtml || "<p>No differences found between these versions.</p>"}
    </div>
    `
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});

function renderDiffToHtml(rawDiff: string): string {
  if (!rawDiff.trim()) return "";

  const lines = rawDiff.split("\n");
  const htmlLines: string[] = [];
  let inHunk = false;

  for (const line of lines) {
    if (line.startsWith("@@")) {
      inHunk = true;
      htmlLines.push(`<div class="diff-hunk">${escapeHtml(line)}</div>`);
    } else if (inHunk) {
      if (line.startsWith("+")) {
        htmlLines.push(`<div class="diff-add">${escapeHtml(line)}</div>`);
      } else if (line.startsWith("-")) {
        htmlLines.push(`<div class="diff-del">${escapeHtml(line)}</div>`);
      } else {
        htmlLines.push(`<div class="diff-ctx">${escapeHtml(line)}</div>`);
      }
    }
  }

  return `<pre class="diff-output"><code>${htmlLines.join("\n")}</code></pre>`;
}
