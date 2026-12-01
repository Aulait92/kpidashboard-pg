// Eigene Signatur auch ohne Postfach (Ole, 30.11.2026, Fall Lisa Leinweber).
import { describe, expect, it } from "vitest";
import { resendSignatur } from "@/lib/mail/lead-versand";

describe("resendSignatur", () => {
  it("ohne eigene Signatur: null (Standard aus den Anbieterangaben)", () => {
    expect(resendSignatur(null, "https://x.test/e")).toBeNull();
    expect(resendSignatur("  ", "https://x.test/e")).toBeNull();
  });
  it("hängt den Erstinformations-Link an, wenn er fehlt", () => {
    const s = resendSignatur("Viele Grüße\nLisa Leinweber", "https://x.test/e")!;
    expect(s.text).toBe("Viele Grüße\nLisa Leinweber\n\nErstinformation: https://x.test/e");
    expect(s.html).toContain('href="https://x.test/e"');
  });
  it("lässt die Signatur, wenn der Link schon drin ist oder keiner da ist", () => {
    expect(resendSignatur("Gruß\nhttps://x.test/e", "https://x.test/e")!.text).toBe("Gruß\nhttps://x.test/e");
    expect(resendSignatur("Gruß", null)!.text).toBe("Gruß");
  });
});
