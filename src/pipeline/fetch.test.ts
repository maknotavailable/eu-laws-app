import { describe, it, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { fetchRegulationHtml } from "./fetch.ts";

describe("fetchRegulationHtml", () => {
  beforeEach(() => {
    mock.restoreAll();
  });

  it("returns HTML on successful response", async () => {
    mock.method(globalThis, "fetch", () =>
      Promise.resolve(new Response("<html>content</html>", { status: 200 })),
    );

    const html = await fetchRegulationHtml("32024R3248");
    assert.equal(html, "<html>content</html>");
  });

  it("returns null on 404", async () => {
    mock.method(globalThis, "fetch", () =>
      Promise.resolve(new Response("", { status: 404 })),
    );

    const html = await fetchRegulationHtml("32024R9999");
    assert.equal(html, null);
  });

  it("retries on 429 rate limit", async () => {
    let attempt = 0;
    mock.method(globalThis, "fetch", () => {
      attempt++;
      if (attempt === 1) {
        return Promise.resolve(new Response("", { status: 429 }));
      }
      return Promise.resolve(new Response("<html>ok</html>", { status: 200 }));
    });

    const html = await fetchRegulationHtml("32024R0001", 3);
    assert.equal(html, "<html>ok</html>");
    assert.equal(attempt, 2);
  });

  it("retries on 503 service unavailable", async () => {
    let attempt = 0;
    mock.method(globalThis, "fetch", () => {
      attempt++;
      if (attempt === 1) {
        return Promise.resolve(new Response("", { status: 503 }));
      }
      return Promise.resolve(new Response("<html>ok</html>", { status: 200 }));
    });

    const html = await fetchRegulationHtml("32024R0001", 3);
    assert.equal(html, "<html>ok</html>");
    assert.equal(attempt, 2);
  });

  it("throws after exhausting retries on 429", async () => {
    mock.method(globalThis, "fetch", () =>
      Promise.resolve(new Response("", { status: 429 })),
    );

    await assert.rejects(() => fetchRegulationHtml("32024R0001", 2), {
      message: /Failed after 2 retries/,
    });
  });

  it("throws immediately on unexpected HTTP error", async () => {
    mock.method(globalThis, "fetch", () =>
      Promise.resolve(new Response("", { status: 500, statusText: "Internal Server Error" })),
    );

    await assert.rejects(() => fetchRegulationHtml("32024R0001"), {
      message: /HTTP 500/,
    });
  });

  it("builds correct EUR-Lex URL", async () => {
    const calls: string[] = [];
    mock.method(globalThis, "fetch", (url: string) => {
      calls.push(url);
      return Promise.resolve(new Response("<html/>", { status: 200 }));
    });

    await fetchRegulationHtml("32024R3248");
    assert.ok(calls[0].includes("CELEX:32024R3248"));
    assert.ok(calls[0].includes("eur-lex.europa.eu"));
  });
});
