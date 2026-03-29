import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getLawByCelex } from "../lib/law-index.ts";
import { getLawHistory } from "../lib/git-reader.ts";

route("GET", "/regulation/:celex/history", async (_req, res, params) => {
  const entry = getLawByCelex(params.celex);
  if (!entry) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(layout("Not Found", `<h1>Regulation not found</h1>`));
    return;
  }

  const commits = await getLawHistory(entry.filePath);

  const timelineHtml = commits.length > 0
    ? commits
        .map((commit, i) => {
          const prevHash = commits[i + 1]?.hash;
          const diffLink = prevHash
            ? `<a href="/regulation/${escapeHtml(params.celex)}/diff?from=${prevHash}&to=${commit.hash}">View diff</a>`
            : "";
          return `
          <div class="timeline-entry">
            <div class="timeline-date">${escapeHtml(new Date(commit.date).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" }))}</div>
            <div class="timeline-body">
              <p class="timeline-message">${escapeHtml(commit.message.split("\n")[0])}</p>
              <small class="timeline-hash">${commit.hash.slice(0, 8)} ${diffLink}</small>
            </div>
          </div>`;
        })
        .join("\n")
    : "<p>No history available for this regulation.</p>";

  const html = layout(
    `History - ${entry.title}`,
    `
    <nav aria-label="breadcrumb">
      <ul>
        <li><a href="/regulation/${escapeHtml(params.celex)}">${escapeHtml(entry.title)}</a></li>
        <li>History</li>
      </ul>
    </nav>

    <h1>Version history</h1>
    <p>${commits.length} version${commits.length !== 1 ? "s" : ""} recorded.</p>

    <div class="timeline">
      ${timelineHtml}
    </div>
    `
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
