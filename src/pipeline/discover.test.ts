import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mergeDiscovered, type DiscoveredRegulation } from "./discover.ts";

function makeReg(overrides: Partial<DiscoveredRegulation> = {}): DiscoveredRegulation {
  return {
    celex: "32024R0001",
    title: "Test Regulation",
    dateDocument: "2024-01-01",
    dateEntryIntoForce: "2024-02-01",
    inForce: true,
    procedureReference: null,
    ...overrides,
  };
}

describe("mergeDiscovered", () => {
  it("adds new regulations to an empty cache", () => {
    const incoming = [makeReg({ celex: "32024R0001" }), makeReg({ celex: "32024R0002" })];
    const { merged, added, updated } = mergeDiscovered([], incoming);

    assert.equal(added, 2);
    assert.equal(updated, 0);
    assert.equal(merged.length, 2);
  });

  it("skips unchanged regulations", () => {
    const existing = [makeReg({ celex: "32024R0001" })];
    const incoming = [makeReg({ celex: "32024R0001" })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(added, 0);
    assert.equal(updated, 0);
    assert.equal(merged.length, 1);
  });

  it("updates regulation when title changes", () => {
    const existing = [makeReg({ celex: "32024R0001", title: "Old Title" })];
    const incoming = [makeReg({ celex: "32024R0001", title: "New Title" })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(added, 0);
    assert.equal(updated, 1);
    assert.equal(merged[0].title, "New Title");
  });

  it("updates regulation when inForce changes from true to false", () => {
    const existing = [makeReg({ celex: "32024R0001", inForce: true })];
    const incoming = [makeReg({ celex: "32024R0001", inForce: false })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(updated, 1);
    assert.equal(merged[0].inForce, false);
  });

  it("updates regulation when inForce changes from false to true", () => {
    const existing = [makeReg({ celex: "32024R0001", inForce: false })];
    const incoming = [makeReg({ celex: "32024R0001", inForce: true })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(updated, 1);
    assert.equal(merged[0].inForce, true);
  });

  it("updates regulation when dateDocument changes", () => {
    const existing = [makeReg({ celex: "32024R0001", dateDocument: "2024-01-01" })];
    const incoming = [makeReg({ celex: "32024R0001", dateDocument: "2024-01-15" })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(updated, 1);
    assert.equal(merged[0].dateDocument, "2024-01-15");
  });

  it("updates regulation when dateEntryIntoForce changes from null", () => {
    const existing = [makeReg({ celex: "32024R0001", dateEntryIntoForce: null })];
    const incoming = [makeReg({ celex: "32024R0001", dateEntryIntoForce: "2024-06-01" })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(updated, 1);
    assert.equal(merged[0].dateEntryIntoForce, "2024-06-01");
  });

  it("updates regulation when dateEntryIntoForce changes to null", () => {
    const existing = [makeReg({ celex: "32024R0001", dateEntryIntoForce: "2024-06-01" })];
    const incoming = [makeReg({ celex: "32024R0001", dateEntryIntoForce: null })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(updated, 1);
    assert.equal(merged[0].dateEntryIntoForce, null);
  });

  it("preserves existing regulations not in incoming batch", () => {
    const existing = [makeReg({ celex: "32024R0001" }), makeReg({ celex: "32024R0002" })];
    const incoming = [makeReg({ celex: "32024R0003" })];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(added, 1);
    assert.equal(updated, 0);
    assert.equal(merged.length, 3);
    const celexes = merged.map((r) => r.celex);
    assert.ok(celexes.includes("32024R0001"));
    assert.ok(celexes.includes("32024R0002"));
    assert.ok(celexes.includes("32024R0003"));
  });

  it("handles mixed add and update in one batch", () => {
    const existing = [makeReg({ celex: "32024R0001", title: "Old" })];
    const incoming = [
      makeReg({ celex: "32024R0001", title: "Updated" }),
      makeReg({ celex: "32024R0002" }),
    ];
    const { merged, added, updated } = mergeDiscovered(existing, incoming);

    assert.equal(added, 1);
    assert.equal(updated, 1);
    assert.equal(merged.length, 2);
  });

  it("handles empty incoming with existing cache", () => {
    const existing = [makeReg({ celex: "32024R0001" })];
    const { merged, added, updated } = mergeDiscovered(existing, []);

    assert.equal(added, 0);
    assert.equal(updated, 0);
    assert.equal(merged.length, 1);
  });

  it("handles both empty", () => {
    const { merged, added, updated } = mergeDiscovered([], []);

    assert.equal(added, 0);
    assert.equal(updated, 0);
    assert.equal(merged.length, 0);
  });

  it("does not count unchanged fields as updates", () => {
    const reg = makeReg({
      celex: "32024R0001",
      title: "Same",
      dateDocument: "2024-01-01",
      dateEntryIntoForce: null,
      inForce: false,
    });
    const { updated } = mergeDiscovered([reg], [{ ...reg }]);

    assert.equal(updated, 0);
  });
});
