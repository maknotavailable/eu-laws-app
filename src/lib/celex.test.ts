import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCelex, celexToFilePath, filePathToLabel } from "./celex.ts";

describe("parseCelex", () => {
  it("parses a regulation CELEX number", () => {
    const info = parseCelex("32016R0679");
    assert.ok(info);
    assert.equal(info.celex, "32016R0679");
    assert.equal(info.sector, "3");
    assert.equal(info.sectorName, "Secondary legislation");
    assert.equal(info.year, 2016);
    assert.equal(info.type, "R");
    assert.equal(info.typeName, "Regulation");
    assert.equal(info.number, 679);
  });

  it("parses a directive CELEX number", () => {
    const info = parseCelex("32006L0112");
    assert.ok(info);
    assert.equal(info.type, "L");
    assert.equal(info.typeName, "Directive");
    assert.equal(info.year, 2006);
    assert.equal(info.number, 112);
  });

  it("parses a decision CELEX number", () => {
    const info = parseCelex("32020D1234");
    assert.ok(info);
    assert.equal(info.type, "D");
    assert.equal(info.typeName, "Decision");
  });

  it("parses a two-letter type code (PC)", () => {
    const info = parseCelex("32024PC0001");
    assert.ok(info);
    assert.equal(info.type, "PC");
    assert.equal(info.typeName, "Proposal for a Regulation");
    assert.equal(info.number, 1);
  });

  it("returns null for invalid CELEX format", () => {
    assert.equal(parseCelex("invalid"), null);
    assert.equal(parseCelex(""), null);
    assert.equal(parseCelex("ABC123"), null);
  });

  it("returns null for CELEX with lowercase type", () => {
    assert.equal(parseCelex("32024r0001"), null);
  });

  it("handles large regulation numbers", () => {
    const info = parseCelex("32024R3248");
    assert.ok(info);
    assert.equal(info.number, 3248);
    assert.equal(info.year, 2024);
  });

  it("handles sector 0 (consolidated texts)", () => {
    const info = parseCelex("02016R0679");
    assert.ok(info);
    assert.equal(info.sector, "0");
    assert.equal(info.sectorName, "Consolidated texts");
  });
});

describe("celexToFilePath", () => {
  it("maps regulation to regulations/{year}/reg-{year}-{number}.md", () => {
    assert.equal(celexToFilePath("32024R3248"), "regulations/2024/reg-2024-3248.md");
  });

  it("maps directive to directives/{year}/dir-{year}-{number}.md", () => {
    assert.equal(celexToFilePath("32006L0112"), "directives/2006/dir-2006-112.md");
  });

  it("maps decision to decisions/{year}/dec-{year}-{number}.md", () => {
    assert.equal(celexToFilePath("32020D0555"), "decisions/2020/dec-2020-555.md");
  });

  it("returns null for unsupported types", () => {
    assert.equal(celexToFilePath("32024H0001"), null); // Recommendation
  });

  it("returns null for invalid CELEX", () => {
    assert.equal(celexToFilePath("garbage"), null);
  });
});

describe("filePathToLabel", () => {
  it("converts regulation path to human label", () => {
    assert.equal(filePathToLabel("regulations/2024/reg-2024-3248.md"), "Regulation 2024/3248");
  });

  it("converts directive path to human label", () => {
    assert.equal(filePathToLabel("directives/2006/dir-2006-112.md"), "Directive 2006/112");
  });

  it("converts decision path to human label", () => {
    assert.equal(filePathToLabel("decisions/2020/dec-2020-555.md"), "Decision 2020/555");
  });

  it("returns original path for unrecognized format", () => {
    assert.equal(filePathToLabel("unknown/path.md"), "unknown/path.md");
  });
});
