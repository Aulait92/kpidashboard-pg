import { describe, expect, it } from "vitest";
import { berlinZeitpunkt, minZuUhrzeit, regelGreift, tageText, uhrzeitZuMin, zustaendigNachUhrzeit, type ZeitRegel } from "@/lib/zuteilung-uhrzeit";

// Lohmann (Ole, 01.12.2026): Mo–Fr 00:00–13:59 → Merle, Mo–Fr 14:00–23:59 → Frank, Sa–So ganztags → Frank
const REGELN: ZeitRegel[] = [
  { userId: "merle", vonMin: 0, bisMin: 839, wochentage: [1, 2, 3, 4, 5] },
  { userId: "frank", vonMin: 840, bisMin: 1439, wochentage: [1, 2, 3, 4, 5] },
  { userId: "frank", vonMin: 0, bisMin: 1439, wochentage: [0, 6] },
];
const wer = (iso: string) => zustaendigNachUhrzeit(REGELN, new Date(iso));

describe("Zuteilung nach Uhrzeit", () => {
  it("Berliner Zeit und Wochentag, Winterzeit (UTC+1)", () => {
    // Di 01.12.2026 12:59 UTC = 13:59 Berlin
    expect(berlinZeitpunkt(new Date("2026-12-01T12:59:00Z"))).toEqual({
      min: 839,
      wochentag: 2,
    });
  });

  it("Grenze 13:59 / 14:00 im Winter", () => {
    expect(wer("2026-12-01T12:59:59Z")).toEqual(["merle"]);
    expect(wer("2026-12-01T13:00:00Z")).toEqual(["frank"]);
    expect(wer("2026-12-01T08:00:00Z")).toEqual(["merle"]); // 09:00
    expect(wer("2026-12-01T14:00:00Z")).toEqual(["frank"]); // 15:00
  });

  it("Grenze 13:59 / 14:00 im Sommer (UTC+2)", () => {
    expect(wer("2026-07-01T11:59:00Z")).toEqual(["merle"]);
    expect(wer("2026-07-01T12:00:00Z")).toEqual(["frank"]);
  });

  it("Mitternacht: 23:59 Frank, 00:00 Merle, Tageswechsel in Berliner Zeit", () => {
    // Mi 02.12. 23:59 Berlin = 22:59 UTC; Do 03.12. 00:00 Berlin = Mi 23:00 UTC
    expect(wer("2026-12-02T22:59:00Z")).toEqual(["frank"]);
    expect(wer("2026-12-02T23:00:00Z")).toEqual(["merle"]);
  });

  it("Wochenende ganztags an Frank, Freitag/Montag nach Uhrzeit", () => {
    expect(wer("2026-12-05T08:00:00Z")).toEqual(["frank"]); // Sa 09:00
    expect(wer("2026-12-06T05:00:00Z")).toEqual(["frank"]); // So 06:00
    // Fr 04.12. 23:30 Berlin → Frank (Werktag nachmittags), Sa 00:00 Berlin = Fr 23:00 UTC → Frank (Wochenende)
    expect(wer("2026-12-04T22:30:00Z")).toEqual(["frank"]);
    expect(wer("2026-12-05T23:00:00Z")).toEqual(["frank"]); // So 06.12. 00:00 Berlin
    expect(wer("2026-12-06T23:00:00Z")).toEqual(["merle"]); // Mo 07.12. 00:00 Berlin = So 23:00 UTC
    expect(wer("2026-12-06T22:59:00Z")).toEqual(["frank"]); // So 23:59
  });

  it("Umstellungstage: Sonntag 29.03.2026 und 25.10.2026", () => {
    expect(berlinZeitpunkt(new Date("2026-03-29T01:00:00Z"))).toEqual({
      min: 180,
      wochentag: 0,
    }); // 03:00 MESZ
    expect(berlinZeitpunkt(new Date("2026-10-25T01:30:00Z"))).toEqual({
      min: 150,
      wochentag: 0,
    }); // 02:30 MEZ
    expect(berlinZeitpunkt(new Date("2026-03-30T11:59:00Z")).min).toBe(839); // Mo 13:59 MESZ
    expect(wer("2026-03-30T12:00:00Z")).toEqual(["frank"]);
  });

  it("über Mitternacht (22:00 bis 05:59) und alle Tage", () => {
    const r = { vonMin: 1320, bisMin: 359, wochentage: [] };
    expect(regelGreift(r, { min: 1320, wochentag: 3 })).toBe(true);
    expect(regelGreift(r, { min: 0, wochentag: 3 })).toBe(true);
    expect(regelGreift(r, { min: 359, wochentag: 3 })).toBe(true);
    expect(regelGreift(r, { min: 360, wochentag: 3 })).toBe(false);
    expect(regelGreift(r, { min: 1319, wochentag: 3 })).toBe(false);
  });

  it("keine Regel → niemand", () => {
    expect(zustaendigNachUhrzeit([], new Date())).toEqual([]);
  });

  it("Anzeige und Eingabe", () => {
    expect(minZuUhrzeit(839)).toBe("13:59");
    expect(minZuUhrzeit(0)).toBe("00:00");
    expect(uhrzeitZuMin("14:00")).toBe(840);
    expect(uhrzeitZuMin("24:00")).toBeNull();
    expect(uhrzeitZuMin("abc")).toBeNull();
    expect(tageText([])).toBe("Alle Tage");
    expect(tageText([5, 1, 2, 3, 4])).toBe("Mo–Fr");
    expect(tageText([6, 0])).toBe("Sa–So");
    expect(tageText([0, 1])).toBe("Mo, So");
  });
});
