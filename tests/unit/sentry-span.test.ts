import { describe, expect, it } from "vitest";
import { scrubSpan } from "@/lib/sentry-redact";

describe("scrubSpan (Sentry-Messungen)", () => {
  it("entfernt geheime Link-Tokens und Query aus Name und Attributen", () => {
    const span = scrubSpan({
      name: "/angebot/geheim123",
      attributes: {
        "url.full": "https://app.example.test/angebot/geheim123?q=1",
        "sentry.segment.name": "/angebot/geheim123",
        "http.request.method": "GET",
        "http.response.status_code": 200,
      },
    });
    expect(JSON.stringify(span)).not.toContain("geheim123");
    expect(span.name).toBe("/angebot/[token]");
    expect(span.attributes).toEqual({
      "url.full": "https://app.example.test/angebot/[token]",
      "sentry.segment.name": "/angebot/[token]",
      "http.request.method": "GET",
      "http.response.status_code": 200,
    });
  });

  it("kommt ohne Attribute aus", () => {
    expect(scrubSpan({ name: "GET /beratung/geheim123" } as { name: string; attributes?: object }).name).toBe("GET /beratung/[token]");
  });
});
