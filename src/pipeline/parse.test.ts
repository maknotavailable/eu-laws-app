import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildFrontmatter, parseRegulationHtml } from "./parse.ts";
import { parseCelex } from "../lib/celex.ts";
import type { DiscoveredRegulation } from "./discover.ts";

function makeReg(overrides: Partial<DiscoveredRegulation> = {}): DiscoveredRegulation {
  return {
    celex: "32024R3248",
    title: "Commission Regulation (EU) 2024/3248",
    dateDocument: "2024-12-20",
    dateEntryIntoForce: "2024-11-06",
    inForce: true,
    procedureReference: null,
    ...overrides,
  };
}

describe("buildFrontmatter", () => {
  it("sets in_force: true when regulation is in force", () => {
    const metadata = makeReg({ inForce: true });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes("in_force: true"));
  });

  it("sets in_force: false when regulation is not in force", () => {
    const metadata = makeReg({ inForce: false });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes("in_force: false"));
  });

  it("includes date_entry_into_force when present", () => {
    const metadata = makeReg({ dateEntryIntoForce: "2024-11-06" });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes('date_entry_into_force: "2024-11-06"'));
  });

  it("omits date_entry_into_force when null", () => {
    const metadata = makeReg({ dateEntryIntoForce: null });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(!fm.includes("date_entry_into_force"));
  });

  it("produces valid YAML frontmatter delimiters", () => {
    const metadata = makeReg();
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.startsWith("---\n"));
    assert.ok(fm.endsWith("\n---"));
  });

  it("includes correct celex, type, year, and number", () => {
    const metadata = makeReg({ celex: "32024R3248" });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes('celex: "32024R3248"'));
    assert.ok(fm.includes('type: "regulation"'));
    assert.ok(fm.includes("year: 2024"));
    assert.ok(fm.includes("number: 3248"));
  });

  it("escapes quotes in title", () => {
    const metadata = makeReg({ title: 'Regulation "GDPR" (EU) 2016/679' });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes('title: "Regulation \\"GDPR\\" (EU) 2016/679"'));
  });

  it("escapes backslashes in title", () => {
    const metadata = makeReg({ title: "Path\\to\\regulation" });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes("Path\\\\to\\\\regulation"));
  });

  it("replaces newlines in title with spaces", () => {
    const metadata = makeReg({ title: "Line one\nLine two" });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes("Line one Line two"));
    assert.ok(!fm.includes("Line one\nLine two"));
  });

  it("builds ELI URI from year and number", () => {
    const metadata = makeReg({ celex: "32024R3248" });
    const celexInfo = parseCelex(metadata.celex);
    const fm = buildFrontmatter(metadata, celexInfo);

    assert.ok(fm.includes('eli: "http://data.europa.eu/eli/reg/2024/3248/oj"'));
  });

  it("falls back to 0 for year and number when celexInfo is null", () => {
    const metadata = makeReg();
    const fm = buildFrontmatter(metadata, null);

    assert.ok(fm.includes("year: 0"));
    assert.ok(fm.includes("number: 0"));
  });
});

describe("parseRegulationHtml", () => {
  it("produces frontmatter + markdown body", () => {
    const html = "<body><p>Hello world</p></body>";
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.startsWith("---\n"));
    assert.ok(result.includes("celex:"));
    assert.ok(result.includes("Hello world"));
  });

  it("extracts content from .eli-container", () => {
    const html = `<body><div class="eli-container"><p>Inside container</p></div><p>Outside</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("Inside container"));
    // Outside content may or may not appear depending on cheerio structure
  });

  it("falls back to #document1 when no .eli-container", () => {
    const html = `<body><div id="document1"><p>Doc content</p></div></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("Doc content"));
  });

  it("falls back to body when no container found", () => {
    const html = `<body><p>Body content</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("Body content"));
  });

  it("removes style and script elements", () => {
    const html = `<body><style>.foo{}</style><script>alert(1)</script><p>Content</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(!result.includes(".foo{}"));
    assert.ok(!result.includes("alert(1)"));
    assert.ok(result.includes("Content"));
  });

  it("removes .oj-note and .oj-remark elements", () => {
    const html = `<body><p class="oj-note">Note</p><p class="oj-remark">Remark</p><p>Keep</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(!result.includes("Note"));
    assert.ok(!result.includes("Remark"));
    assert.ok(result.includes("Keep"));
  });

  it("converts EUR-Lex article headings to ### markdown", () => {
    const html = `<body><p class="oj-ti-art">Article 1</p><p>Text</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("### Article 1"));
  });

  it("converts EUR-Lex chapter headings to ## markdown", () => {
    const html = `<body><p class="oj-ti-grseq-1">CHAPTER I</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("## CHAPTER I"));
  });

  it("converts EUR-Lex doc title to # markdown", () => {
    const html = `<body><p class="oj-doc-ti">REGULATION (EU) 2024/3248</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("# REGULATION (EU) 2024/3248"));
  });

  it("collapses excessive blank lines from paragraphs", () => {
    const html = `<body><p>A</p><p>&nbsp;</p><p>&nbsp;</p><p>&nbsp;</p><p>&nbsp;</p><p>&nbsp;</p><p>B</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    // Body portion (after frontmatter) should not have 4+ consecutive newlines
    const body = result.split("---\n").pop()!;
    assert.ok(!body.match(/\n{4,}/), "Expected no runs of 4+ newlines in body");
  });

  it("reflects inForce: false in output frontmatter", () => {
    const html = `<body><p>Content</p></body>`;
    const metadata = makeReg({ inForce: false });
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.includes("in_force: false"));
  });

  it("ends with a trailing newline", () => {
    const html = `<body><p>Content</p></body>`;
    const metadata = makeReg();
    const result = parseRegulationHtml(html, metadata);

    assert.ok(result.endsWith("\n"));
  });
});
