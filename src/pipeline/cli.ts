import { discover } from "./discover.ts";
import { fetchAll } from "./fetch.ts";
import { parseAll } from "./parse.ts";
import { commitAll } from "./commit.ts";
import { discoverConsolidated } from "./discover-consolidated.ts";
import { commitConsolidated } from "./commit-consolidated.ts";
import { discoverVotesEp } from "./discover-votes-ep.ts";
import { commitVotes } from "./commit-votes.ts";

const args = process.argv.slice(2);
const command = args[0];

// Parse --limit flag
const limitIdx = args.indexOf("--limit");
const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : undefined;

async function main() {
  switch (command) {
    case "discover":
      await discover({ limit });
      break;

    case "fetch":
      await fetchAll({ limit });
      break;

    case "parse":
      await parseAll({ limit });
      break;

    case "commit":
      await commitAll({ limit });
      break;

    case "discover-consolidated":
      await discoverConsolidated({ limit });
      break;

    case "commit-consolidated":
      await commitConsolidated({ limit });
      break;

    case "discover-votes":
      await discoverVotesEp({ limit });
      break;

    case "commit-votes":
      await commitVotes({ limit });
      break;

    case "sync":
      console.log("=== Step 1/7: Discover regulations ===");
      await discover({ limit });
      console.log("\n=== Step 2/7: Discover consolidated versions ===");
      await discoverConsolidated({ limit });
      console.log("\n=== Step 3/7: Fetch HTML ===");
      await fetchAll({ limit });
      console.log("\n=== Step 4/7: Parse HTML ===");
      await parseAll({ limit });
      console.log("\n=== Step 5/7: Commit regulations ===");
      await commitAll({ limit });
      console.log("\n=== Step 6/7: Commit consolidated versions ===");
      await commitConsolidated({ limit });
      console.log("\n=== Step 7/7: Discover & commit votes ===");
      await discoverVotesEp({ limit });
      await commitVotes({ limit });
      console.log("\n=== Sync complete ===");
      break;

    default:
      console.log(`Usage: node src/pipeline/cli.ts <command> [--limit N]

Commands:
  discover                Find EU regulations via CELLAR SPARQL endpoint
  discover-consolidated   Find consolidated versions of regulations
  discover-votes          Find EP voting records
  fetch                   Download HTML from EUR-Lex for discovered regulations
  parse                   Convert cached HTML to markdown
  commit                  Commit parsed markdown to the law git repo
  commit-consolidated     Commit consolidated versions (updates original files)
  commit-votes            Commit voting records to the law git repo
  sync                    Run all steps in sequence
`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("Pipeline error:", err);
  process.exit(1);
});
