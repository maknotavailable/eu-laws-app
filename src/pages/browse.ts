import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getAllLaws, type LawEntry } from "../lib/law-index.ts";

route("GET", "/browse", (req, res) => {
  const query = (req as any).query as Record<string, string>;
  const yearFilter = query.year ? parseInt(query.year, 10) : null;
  const page = Math.max(1, parseInt(query.page ?? "1", 10));
  const perPage = 25;

  let laws = getAllLaws();

  if (yearFilter) {
    laws = laws.filter((l) => l.year === yearFilter);
  }

  // Sort by date descending
  laws.sort((a, b) => b.dateDocument.localeCompare(a.dateDocument));

  const totalPages = Math.ceil(laws.length / perPage);
  const paginated = laws.slice((page - 1) * perPage, page * perPage);

  // Collect available years for filter
  const allYears = [...new Set(getAllLaws().map((l) => l.year))].sort((a, b) => b - a);

  const yearOptions = allYears
    .map(
      (y) =>
        `<option value="${y}"${y === yearFilter ? " selected" : ""}>${y}</option>`
    )
    .join("\n");

  const lawCards = paginated
    .map(
      (law) => `
    <tr>
      <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.celex)}</a></td>
      <td><a href="/regulation/${escapeHtml(law.celex)}">${escapeHtml(law.title)}</a></td>
      <td>${law.year}</td>
      <td>${escapeHtml(law.dateDocument)}</td>
      <td>${law.inForce ? '<span class="badge in-force">In force</span>' : '<span class="badge repealed">Repealed</span>'}</td>
    </tr>`
    )
    .join("\n");

  const paginationHtml = buildPagination(page, totalPages, yearFilter);

  const html = layout(
    "Browse",
    `
    <h1>Browse EU legislation</h1>

    <form action="/browse" method="get" class="filter-form">
      <select name="year" aria-label="Filter by year">
        <option value="">All years</option>
        ${yearOptions}
      </select>
      <button type="submit">Filter</button>
    </form>

    <p>${laws.length} regulation${laws.length !== 1 ? "s" : ""} found.</p>

    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>CELEX</th>
            <th>Title</th>
            <th>Year</th>
            <th>Date</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${lawCards}
        </tbody>
      </table>
    </div>

    ${paginationHtml}
    `,
    { activeNav: "browse" }
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});

function buildPagination(current: number, total: number, yearFilter: number | null): string {
  if (total <= 1) return "";
  const yearParam = yearFilter ? `&year=${yearFilter}` : "";
  const links: string[] = [];

  if (current > 1) {
    links.push(`<a href="/browse?page=${current - 1}${yearParam}">&laquo; Previous</a>`);
  }
  links.push(`<span>Page ${current} of ${total}</span>`);
  if (current < total) {
    links.push(`<a href="/browse?page=${current + 1}${yearParam}">Next &raquo;</a>`);
  }

  return `<nav class="pagination">${links.join(" ")}</nav>`;
}
