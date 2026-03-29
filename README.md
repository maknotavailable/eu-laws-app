# EU Laws App

Git-based EU legislation tracker. Discovers, fetches, and parses EU regulations from EUR-Lex into a git-versioned Markdown repository, and serves a web UI for browsing, searching, and diffing them.

## Setup

```sh
pnpm install
cp .env.example .env  # configure DATA_REPO path
```

## Development

```sh
pnpm dev
```

## Pipeline

The pipeline syncs legislation from EUR-Lex into the [eu-law-data](../eu-law-data) repository:

```sh
pnpm pipeline:discover   # find new regulations on EUR-Lex
pnpm pipeline:fetch       # download regulation HTML
pnpm pipeline:parse       # convert HTML to Markdown
pnpm pipeline:commit      # commit changes to the data repo
pnpm pipeline:sync        # run all steps
```

## Tech

- Node.js (TypeScript, ESM)
- Cheerio + Turndown for HTML-to-Markdown conversion
- MiniSearch for full-text search
- simple-git for data repo operations
