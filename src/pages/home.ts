import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getStats, getAllLaws } from "../lib/law-index.ts";

route("GET", "/", (_req, res) => {
  const stats = getStats();
  const recent = getAllLaws()
    .sort((a, b) => b.dateDocument.localeCompare(a.dateDocument))
    .slice(0, 10);

  const recentHtml = recent
    .map(
      (law) => `
    <tr>
      <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.celex)}</a></td>
      <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.title)}</a></td>
      <td>${escapeHtml(law.dateDocument)}</td>
      <td>${law.inForce ? '<span class="badge in-force">In force</span>' : '<span class="badge repealed">Repealed</span>'}</td>
    </tr>`
    )
    .join("\n");

  const typesHtml = Object.entries(stats.types)
    .map(([type, count]) => `<li><strong>${escapeHtml(type)}</strong>: ${count}</li>`)
    .join("\n");

  const html = layout(
    "Home",
    `
    <section class="hero">
      <h1>EU Rule</h1>
      <p>European Union legislation in version control. Browse, search, and track changes to EU law over time.</p>
      <form action="/search" method="get" role="search" class="search-form">
        <input type="search" name="q" placeholder="Search EU legislation..." aria-label="Search" autofocus>
        <button type="submit">Search</button>
      </form>
    </section>

    <section class="stats-grid">
      <article>
        <h3>${stats.total}</h3>
        <p>Total laws indexed</p>
      </article>
      <article>
        <h3>${stats.inForce}</h3>
        <p>Currently in force</p>
      </article>
      <article>
        <h3>${stats.years.length > 0 ? stats.years[0] + " - " + stats.years[stats.years.length - 1] : "N/A"}</h3>
        <p>Year range</p>
      </article>
    </section>

    ${stats.total > 0 ? `
    <section>
      <h2>Recent legislation</h2>
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>CELEX</th>
              <th>Title</th>
              <th>Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${recentHtml}
          </tbody>
        </table>
      </div>
    </section>
    ` : `
    <section>
      <h2>Getting started</h2>
      <p>No laws have been imported yet. Run the pipeline to fetch EU legislation:</p>
      <pre><code>pnpm pipeline:sync --limit 10</code></pre>
    </section>
    `}
    `,
    { activeNav: "home" }
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
