import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getLawByCelex } from "../lib/law-index.ts";
import { getVotesByCelex, getVotesByProcedure } from "../lib/vote-index.ts";

route("GET", "/regulation/:celex/votes", async (_req, res, params) => {
  const entry = getLawByCelex(params.celex);
  if (!entry) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(layout("Not Found", `<h1>Regulation not found</h1>`));
    return;
  }

  // Find votes by CELEX and by procedure reference
  let votes = getVotesByCelex(params.celex);

  // Also check procedure reference from frontmatter if available
  const fm = entry as any;
  if (fm.procedureReference) {
    const byProc = getVotesByProcedure(fm.procedureReference);
    const ids = new Set(votes.map((v) => v.id));
    for (const v of byProc) {
      if (!ids.has(v.id)) {
        votes.push(v);
      }
    }
  }

  // Sort by date descending
  votes.sort((a, b) => b.date.localeCompare(a.date));

  const votesHtml =
    votes.length > 0
      ? votes
          .map(
            (vote) => `
          <article>
            <header>
              <h3><a href="/vote/${escapeHtml(encodeURIComponent(vote.id))}">${escapeHtml(vote.subject)}</a></h3>
              <small>${escapeHtml(vote.date)} &mdash; ${escapeHtml(vote.institution.replace(/_/g, " "))}</small>
            </header>
            <div class="vote-result">
              <span class="badge vote-for">For: ${vote.result.for}</span>
              <span class="badge vote-against">Against: ${vote.result.against}</span>
              <span class="badge vote-abstention">Abstention: ${vote.result.abstention}</span>
            </div>
            ${vote.procedure_reference ? `<small>Procedure: ${escapeHtml(vote.procedure_reference)}</small>` : ""}
          </article>
        `
          )
          .join("\n")
      : "<p>No voting records found for this regulation.</p>";

  const html = layout(
    `Votes - ${entry.title}`,
    `
    <nav aria-label="breadcrumb">
      <ul>
        <li><a href="/regulation/${escapeHtml(params.celex)}">${escapeHtml(entry.title)}</a></li>
        <li>Votes</li>
      </ul>
    </nav>

    <h1>Voting records</h1>
    <p>${votes.length} vote${votes.length !== 1 ? "s" : ""} found.</p>

    ${votesHtml}
    `
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
