import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getLawByCelex } from "../lib/law-index.ts";
import { readLaw } from "../lib/git-reader.ts";
import { renderMarkdown } from "../lib/markdown.ts";

route("GET", "/regulation/:celex", async (_req, res, params) => {
  const entry = getLawByCelex(params.celex);
  if (!entry) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(layout("Not Found", `<h1>Regulation not found</h1><p>No regulation with CELEX <code>${escapeHtml(params.celex)}</code> was found.</p>`));
    return;
  }

  const lawFile = await readLaw(entry.filePath);
  const { html: bodyHtml, toc } = renderMarkdown(lawFile.content);

  const tocHtml = toc
    .filter((t) => t.level <= 3)
    .map(
      (t) =>
        `<li class="toc-level-${t.level}"><a href="#${t.id}">${escapeHtml(t.text)}</a></li>`
    )
    .join("\n");

  const fm = lawFile.frontmatter;

  const metadataHtml = `
    <div class="metadata-card">
      <h3>Metadata</h3>
      <dl>
        <dt>CELEX</dt>
        <dd><code>${escapeHtml(fm.celex)}</code></dd>
        ${fm.eli ? `<dt>ELI</dt><dd><a href="${escapeHtml(fm.eli)}" target="_blank" rel="noopener">Link</a></dd>` : ""}
        <dt>Type</dt>
        <dd>${escapeHtml(fm.type)}</dd>
        <dt>Number</dt>
        <dd>${fm.number}</dd>
        <dt>Year</dt>
        <dd>${fm.year}</dd>
        <dt>Document date</dt>
        <dd>${escapeHtml(fm.date_document)}</dd>
        ${fm.date_entry_into_force ? `<dt>Entry into force</dt><dd>${escapeHtml(fm.date_entry_into_force)}</dd>` : ""}
        <dt>Status</dt>
        <dd>${fm.in_force !== false ? '<span class="badge in-force">In force</span>' : '<span class="badge repealed">Repealed</span>'}</dd>
      </dl>
      <h3>Actions</h3>
      <ul>
        <li><a href="/regulation/${escapeHtml(fm.celex)}/history">View history</a></li>
        <li><a href="/regulation/${escapeHtml(fm.celex)}/votes">View votes</a></li>
        <li><a href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${escapeHtml(fm.celex)}" target="_blank" rel="noopener">View on EUR-Lex</a></li>
      </ul>
    </div>
  `;

  const html = layout(
    fm.title,
    `
    <div class="regulation-layout">
      <aside class="regulation-sidebar">
        ${metadataHtml}
        ${toc.length > 0 ? `
        <nav class="toc-nav">
          <h3>Contents</h3>
          <ul class="toc-list">
            ${tocHtml}
          </ul>
        </nav>
        ` : ""}
      </aside>
      <article class="regulation-content">
        ${bodyHtml}
      </article>
    </div>
    `
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
