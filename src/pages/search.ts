import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { search } from "../lib/law-index.ts";

// HTML search page
route("GET", "/search", (req, res) => {
  const query = (req as any).query as Record<string, string>;
  const q = query.q ?? "";

  let resultsHtml = "";
  if (q) {
    const results = search(q);
    if (results.length > 0) {
      const rows = results
        .map(
          (law) => `
        <tr>
          <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.celex)}</a></td>
          <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.title)}</a></td>
          <td>${law.year}</td>
          <td>${law.inForce ? '<span class="badge in-force">In force</span>' : '<span class="badge repealed">Repealed</span>'}</td>
        </tr>`
        )
        .join("\n");

      resultsHtml = `
        <p>${results.length} result${results.length !== 1 ? "s" : ""} for <strong>${escapeHtml(q)}</strong></p>
        <div class="table-responsive">
          <table>
            <thead>
              <tr><th>CELEX</th><th>Title</th><th>Year</th><th>Status</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    } else {
      resultsHtml = `<p>No results found for <strong>${escapeHtml(q)}</strong>.</p>`;
    }
  }

  const html = layout(
    q ? `Search: ${q}` : "Search",
    `
    <h1>Search EU legislation</h1>
    <form action="/search" method="get" role="search" class="search-form">
      <input type="search" name="q" value="${escapeHtml(q)}" placeholder="Search by title, CELEX number..." aria-label="Search" autofocus>
      <button type="submit">Search</button>
    </form>
    ${resultsHtml}
    `,
    { activeNav: "search" }
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});

// JSON API for JS-driven search
route("GET", "/api/search", (req, res) => {
  const query = (req as any).query as Record<string, string>;
  const q = query.q ?? "";
  const results = q ? search(q, 10) : [];

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(results));
});
