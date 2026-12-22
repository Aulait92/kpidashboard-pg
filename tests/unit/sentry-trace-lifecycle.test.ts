import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Sentry 11 ignoriert beforeSendTransaction im Standard „stream“. Dann gehen geheime Link-Tokens aus Pfaden
// (z. B. /beratung/<token>) ungeschwärzt an Sentry. Wer beforeSendTransaction nutzt, muss „static“ setzen.
describe("Sentry: Schwärzung von Transaktionen bleibt wirksam", () => {
  it.each(["src/instrumentation-client.ts", "src/lib/monitoring.ts"])("%s setzt traceLifecycle static", (datei) => {
    const quelle = readFileSync(datei, "utf8");
    expect(quelle).toMatch(/^\s*beforeSendTransaction:.*scrubSentryEvent/m);
    expect(quelle).toMatch(/^\s*traceLifecycle: "static",/m);
  });
});
