import { route } from "../router.ts";
import { layout, escapeHtml } from "../html.ts";
import { getVoteById } from "../lib/vote-index.ts";

route("GET", "/vote/:id", async (_req, res, params) => {
  const vote = getVoteById(decodeURIComponent(params.id));
  if (!vote) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(layout("Not Found", `<h1>Vote not found</h1>`));
    return;
  }

  const total = vote.result.for + vote.result.against + vote.result.abstention;
  const forPct = total > 0 ? ((vote.result.for / total) * 100).toFixed(1) : "0";
  const againstPct = total > 0 ? ((vote.result.against / total) * 100).toFixed(1) : "0";
  const abstainPct = total > 0 ? ((vote.result.abstention / total) * 100).toFixed(1) : "0";

  const html = layout(
    vote.subject,
    `
    <h1>${escapeHtml(vote.subject)}</h1>

    <div class="metadata-card">
      <dl>
        <dt>Date</dt>
        <dd>${escapeHtml(vote.date)}</dd>
        <dt>Institution</dt>
        <dd>${escapeHtml(vote.institution.replace(/_/g, " "))}</dd>
        ${vote.procedure_reference ? `<dt>Procedure</dt><dd>${escapeHtml(vote.procedure_reference)}</dd>` : ""}
        ${vote.related_celex.length > 0 ? `<dt>Related regulations</dt><dd>${vote.related_celex.map((c) => `<a href="/regulation/${escapeHtml(c)}">${escapeHtml(c)}</a>`).join(", ")}</dd>` : ""}
      </dl>
    </div>

    <h2>Result</h2>
    <div class="vote-result-large">
      <div class="vote-bar">
        <div class="vote-bar-for" style="width: ${forPct}%"></div>
        <div class="vote-bar-against" style="width: ${againstPct}%"></div>
        <div class="vote-bar-abstention" style="width: ${abstainPct}%"></div>
      </div>
      <div class="vote-numbers">
        <span class="badge vote-for">For: ${vote.result.for} (${forPct}%)</span>
        <span class="badge vote-against">Against: ${vote.result.against} (${againstPct}%)</span>
        <span class="badge vote-abstention">Abstention: ${vote.result.abstention} (${abstainPct}%)</span>
      </div>
    </div>

    <p><small>Individual MEP vote data can be added via <a href="https://howtheyvote.eu/" target="_blank" rel="noopener">HowTheyVote.eu</a>.</small></p>
    `
  );

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
