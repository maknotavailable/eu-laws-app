export function layout(title: string, content: string, options?: { activeNav?: string }): string {
  const nav = options?.activeNav ?? "";
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} - EU Rule</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header class="container">
    <nav>
      <ul>
        <li><a href="/" class="logo"><strong>EU Rule</strong></a></li>
      </ul>
      <ul>
        <li><a href="/browse"${nav === "browse" ? ' class="active"' : ""}>Browse</a></li>
        <li><a href="/search"${nav === "search" ? ' class="active"' : ""}>Search</a></li>
      </ul>
    </nav>
  </header>
  <main class="container">
    ${content}
  </main>
  <footer class="container">
    <small>EU Rule &mdash; European Union legislation in version control. Data sourced from <a href="https://eur-lex.europa.eu" target="_blank" rel="noopener">EUR-Lex</a>.</small>
  </footer>
  <script src="/app.js"></script>
</body>
</html>`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
