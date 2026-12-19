// Zwei-Faktor-Pflicht beim ÖFFNEN von Unterlagen (AVV-Ergänzung § 5), nicht beim Einschalten (Ole, 19.12.2026).
// Wächter ohne Datenbank: jede Stelle, die Inhalte von Policen-Unterlagen bzw. Chat-Dateien mit Gesundheitsbezug
// ausliefert, prüft den Zwei-Faktor-Login VOR dem Laden. Das Verhalten selbst prüft
// tests/integration/policen-sicherheit.test.ts (Liste, Route, signierter Link, direkt; Einschalten ohne).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const lies = (p: string) => readFileSync(path.join(root, p), "utf8");

function alleDateien(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(path.join(root, dir))) {
    const p = path.join(dir, n);
    if (statSync(path.join(root, p)).isDirectory()) out.push(...alleDateien(p));
    else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}

describe("Policen: Zwei-Faktor beim Öffnen", () => {
  it("ladeUnterlage prüft den Zwei-Faktor-Login, bevor die Datei geladen wird", () => {
    const s = lies("src/lib/policen/server.ts");
    const f = s.slice(s.indexOf("export async function ladeUnterlage("));
    const pruefung = f.indexOf("zweiFaktorAktiv(ctx.userId)");
    const laden = f.indexOf("holeAb(");
    expect(pruefung).toBeGreaterThan(0);
    expect(pruefung).toBeLessThan(laden);
    // Liste: ohne Zwei-Faktor kein Link zum Öffnen
    expect(s).toMatch(/ansehen: !opts\.preview && zweiFaktor/);
  });

  it("beide Routen der Unterlagen und die Chat-Dateien verlangen den Zwei-Faktor-Login", () => {
    expect(lies("src/app/api/buyer/leads/[id]/unterlagen/[docId]/route.ts")).toMatch(/zweiFaktorAktiv\(ctx\.userId\)/);
    expect(lies("src/app/api/buyer/policen/datei/route.ts")).toMatch(/ladeUnterlage\(/);
    const chat = lies("src/lib/chat-dateien-vermittler.ts");
    expect(chat.indexOf('d.oeffnen === "zwei_faktor" && !(await zweiFaktorAktiv(ctx.userId))')).toBeGreaterThan(0);
    expect(chat.indexOf("zweiFaktorAktiv(ctx.userId)")).toBeLessThan(chat.indexOf("await laden("));
  });

  it("Inhalte von Unterlagen werden im Kundenbereich nur über ladeUnterlage bzw. ladeVermittlerDatei ausgeliefert", () => {
    const erlaubt = new Set(["src/lib/policen/server.ts", "src/lib/policen/auslesen/server.ts", "src/lib/policen/ablage.ts"]);
    const treffer = [...alleDateien("src/app"), ...alleDateien("src/components")].filter((p) => /holeAb\(|ladeDateiInhalt\(/.test(lies(p)) && !erlaubt.has(p));
    expect(treffer).toEqual([]);
  });

  it("Einschalten Kranken/BU/Leben verlangt keinen Zwei-Faktor-Login mehr", () => {
    const s = lies("src/lib/policen/freischaltung.ts");
    expect(s).not.toMatch(/zweiFaktorAktiv/);
    expect(lies("src/components/policen-freischaltung.tsx")).not.toMatch(/Zuerst Zwei-Faktor/);
  });
});
