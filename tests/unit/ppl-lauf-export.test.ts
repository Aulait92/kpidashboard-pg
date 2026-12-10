// Lauf als Tabelle (Ole, 10.12.2026, Fall Rutsch): CSV und geheimer Link.
import { describe, expect, it } from "vitest";
import { laufCsv, laufToken, laufTokenPruefen, zustellText } from "@/lib/ppl/lauf-export";

describe("Lauf-Export", () => {
  it("Token: gültig nur mit passendem Schlüssel und unverändert", () => {
    const t = laufToken("sub1", "k");
    expect(laufTokenPruefen(t, "k")).toBe("sub1");
    expect(laufTokenPruefen(t, "anders")).toBeNull();
    expect(laufTokenPruefen(t.slice(0, -1) + "x", "k")).toBeNull();
    expect(laufTokenPruefen("sub2." + t.split(".")[1], "k")).toBeNull();
  });

  it("CSV: Kontaktfelder fest, Fragen als Spalten, Formeln entschärft", () => {
    const csv = laufCsv([
      { eingang: new Date("2026-12-08T10:00:00Z"), zustellung: "Pipedrive", name: "Anna B", telefon: "+4917", email: "a@b.de", antworten: [{ label: "Name", value: "Anna B" }, { label: "Alter der Katze", value: "5" }], id: "l1" },
      { eingang: new Date("2026-12-09T10:00:00Z"), zustellung: "nicht zugestellt", name: "=HACK()", telefon: null, email: null, antworten: [{ label: "PLZ", value: "10115" }], id: "l2" },
    ]);
    const zeilen = csv.replace("﻿", "").trim().split("\n");
    expect(zeilen[0]).toBe("Eingang,Zustellung,Name,Telefon,E-Mail,Alter der Katze,PLZ,Lead-ID");
    expect(zeilen[1]).toContain(",Pipedrive,Anna B,+4917,a@b.de,5,,l1");
    expect(zeilen[2]).toContain(",'=HACK(),");
  });

  it("Zustellstand in Worten", () => {
    expect(zustellText({ emailedAt: null, pipedrive: "ok" })).toBe("Pipedrive");
    expect(zustellText({ emailedAt: null, pipedrive: "fehler" })).toBe("nicht zugestellt");
    expect(zustellText({ emailedAt: new Date(), pipedrive: "umgeleitet" })).toBe("E-Mail");
  });
});
