// Alter des Tieres aus den Formularangaben (Pay-per-Lead, Ole 01.12.2026: „Katzen über 4 Jahren“ nicht an Marco Rutsch,
// sondern an CL Capital Living; ohne Altersangabe zurückhalten, keine Annahme). Rein, ohne Datenbank.
//
// Alter = volle Lebensjahre (eine Katze mit 4 Jahren und 11 Monaten ist 4). Aus den Angaben wird eine Spanne
// [von, bis] in vollen Jahren: Geburtsdatum → genau; Monat und Jahr → genau bis auf den Geburtsmonat; nur Jahr → Spanne;
// Altersangaben („3 Jahre“, „1-4 Jahre“, „über 4 Jahre“, „unter 1 Jahr“) → Spanne. Liegt die Grenze in der Spanne,
// ist das Alter unklar (der Bezug nimmt den Lead dann nicht).

export type Altersspanne = { von: number; bis: number; quelle: string };

const MONATE = ["januar", "februar", "maerz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
const MONAT_KURZ = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];

const fold = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").trim();

/** Tier-Wörter im Feldnamen: diese Felder gehen vor allgemeinen („Geburtsdatum“ kann sonst die Person meinen). */
const TIER = /tier|katze|kater|hund|pferd|haustier|fellnase|samtpfote/;
const GEBURT = /geburt|geboren/;
const ALTER = /\balter\b|wie alt|alter de|alter ihr|alter dein|alter \(/;

/** Monat 1–12 aus „Juni“, „06“, „6“, „Jun.“; null = unbekannt. */
export function monatAus(v: string | null | undefined): number | null {
  if (!v) return null;
  const s = fold(v).replace(/\.$/, "");
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  const voll = MONATE.indexOf(s);
  if (voll >= 0) return voll + 1;
  const kurz = MONAT_KURZ.indexOf(s.slice(0, 3));
  return kurz >= 0 && s.length <= 9 ? kurz + 1 : null;
}

/** Volle Jahre zwischen Geburt und jetzt (Kalenderdaten, UTC reicht für Tage). */
function volleJahre(y: number, m: number, d: number, now: Date): number {
  const ny = now.getUTCFullYear();
  const nm = now.getUTCMonth() + 1;
  const nd = now.getUTCDate();
  return ny - y - (nm < m || (nm === m && nd < d) ? 1 : 0);
}

const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const plausibel = (y: number, now: Date) => y >= now.getUTCFullYear() - 40 && y <= now.getUTCFullYear();

/** Spanne aus Geburtsjahr und optional Monat bzw. Tag. Geburt in der Zukunft = unplausibel. */
export function spanneAusGeburt(y: number, m: number | null, d: number | null, now: Date, quelle: string): Altersspanne | null {
  if (!plausibel(y, now)) return null;
  if (m && d) {
    const a = volleJahre(y, m, d, now);
    return a < 0 ? null : { von: a, bis: a, quelle };
  }
  if (m) {
    // Geburt irgendwann im Monat: spätester Tag ergibt das kleinste Alter, frühester das größte
    const von = volleJahre(y, m, lastDay(y, m), now);
    const bis = volleJahre(y, m, 1, now);
    return bis < 0 ? null : { von: Math.max(0, von), bis, quelle };
  }
  const von = volleJahre(y, 12, 31, now);
  const bis = volleJahre(y, 1, 1, now);
  return bis < 0 ? null : { von: Math.max(0, von), bis, quelle };
}

/** Freitext eines Altersfelds („3 Jahre“, „1-4 Jahre“, „über 4 Jahre“, „unter 1 Jahr“, „8 Monate“) → Spanne. */
export function spanneAusAlterText(raw: string, quelle: string): Altersspanne | null {
  const s = fold(raw).replace(/[‐-―]/g, "-");
  const nums = [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
  const monate = /monat|woche/.test(s) && !/jahr/.test(s);
  if (/unter\s*1\s*jahr|juenger als\s*1\s*jahr|welpe|kitten|baby/.test(s) || (monate && nums.length && Math.max(...nums) < 12)) return { von: 0, bis: 0, quelle };
  if (!nums.length) return null;
  const n = Math.floor(nums[0]);
  if (n > 40) return null;
  if (/ueber|aelter als|mehr als|ab\s/.test(s) && nums.length === 1) {
    // „ab 5“ schließt 5 ein, „über 4“ beginnt nach dem Jahr 4
    return { von: /ab\s/.test(s) ? n : n + 1, bis: 99, quelle };
  }
  if (/unter|juenger als|weniger als/.test(s) && nums.length === 1) return { von: 0, bis: Math.max(0, Math.ceil(nums[0]) - 1), quelle };
  if (/\bbis\b/.test(s) && nums.length === 1) return { von: 0, bis: n, quelle };
  if (nums.length >= 2 && /-|bis/.test(s)) {
    const [a, b] = [Math.floor(nums[0]), Math.floor(nums[1])].sort((x, y) => x - y);
    return b > 40 ? null : { von: a, bis: b, quelle };
  }
  return { von: n, bis: n, quelle };
}

/** Datum „12.03.2021“, „2021-03-12“, „03/2021“, „03.2021“, „März 2021“, „2021“ → Spanne. */
export function spanneAusDatumText(raw: string, now: Date, quelle: string): Altersspanne | null {
  const s = fold(raw);
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return spanneAusGeburt(Number(m[3]), Number(m[2]), Number(m[1]), now, quelle);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return spanneAusGeburt(Number(m[1]), Number(m[2]), Number(m[3]), now, quelle);
  m = /^(\d{1,2})\s*[./]\s*(\d{4})$/.exec(s);
  if (m) return spanneAusGeburt(Number(m[2]), monatAus(m[1]), null, now, quelle);
  m = /^([a-z]+)\.?\s+(\d{4})$/.exec(s);
  if (m && monatAus(m[1])) return spanneAusGeburt(Number(m[2]), monatAus(m[1]), null, now, quelle);
  // „2019 oder früher“, „vor 2019“: mindestens so alt wie ein Tier vom Ende dieses Jahres
  m = /(\d{4})/.exec(s);
  if (m && /frueher|aelter|vor\s/.test(s)) {
    const y = Number(m[1]) - (/vor\s/.test(s) ? 1 : 0);
    const sp = spanneAusGeburt(y, null, null, now, quelle);
    return sp ? { von: sp.von, bis: 99, quelle } : null;
  }
  m = /^(\d{4})$/.exec(s);
  if (m) return spanneAusGeburt(Number(m[1]), null, null, now, quelle);
  return null;
}

/**
 * Alter des Tieres aus den Antworten (Feldname → Wert). Reihenfolge: Felder mit Tier-Wort vor allgemeinen; Geburtsdatum
 * bzw. Geburtsmonat/-jahr vor Altersangabe. null = keine verwertbare Angabe.
 */
export function tierAlter(answers: Record<string, string>, now = new Date()): Altersspanne | null {
  const felder = Object.entries(answers)
    .map(([k, v]) => ({ k, f: fold(k), v: (v ?? "").trim() }))
    .filter((x) => x.v);
  const rang = (f: string) => (TIER.test(f) ? 0 : 1);
  const geburt = felder.filter((x) => GEBURT.test(x.f)).sort((a, b) => rang(a.f) - rang(b.f));
  const alter = felder.filter((x) => ALTER.test(x.f) && !GEBURT.test(x.f)).sort((a, b) => rang(a.f) - rang(b.f));
  // Nur allgemeine Felder ohne Tier-Wort, wenn es keine mit Tier-Wort gibt
  const nurTier = <T extends { f: string }>(xs: T[]) => (xs.some((x) => rang(x.f) === 0) ? xs.filter((x) => rang(x.f) === 0) : xs);

  const g = nurTier(geburt);
  const jahrFeld = g.find((x) => /jahr/.test(x.f));
  const monatFeld = g.find((x) => /monat/.test(x.f));
  if (jahrFeld && /^\d{4}$/.test(fold(jahrFeld.v))) {
    return spanneAusGeburt(Number(fold(jahrFeld.v)), monatAus(monatFeld?.v), null, now, monatFeld ? `${monatFeld.k}, ${jahrFeld.k}` : jahrFeld.k);
  }
  for (const x of g) {
    const sp = spanneAusDatumText(x.v, now, x.k);
    if (sp) return sp;
  }
  for (const x of nurTier(alter)) {
    const sp = spanneAusDatumText(x.v, now, x.k) ?? spanneAusAlterText(x.v, x.k);
    if (sp) return sp;
  }
  return null;
}

/** Grund, warum ein Bezug mit Altersfilter den Lead nicht nimmt; null = passt (oder kein Filter). */
export function tierAlterGrund(filter: { tierAlterBis: number | null; tierAlterUeber: number | null }, answers: Record<string, string>, now = new Date()): string | null {
  const bis = filter.tierAlterBis;
  const ueber = filter.tierAlterUeber;
  if (bis == null && ueber == null) return null;
  const a = tierAlter(answers, now);
  if (!a) return "Alter fehlt";
  if (bis != null) {
    if (a.von > bis) return "Tier zu alt";
    if (a.bis > bis) return "Alter unklar";
  }
  if (ueber != null) {
    if (a.bis <= ueber) return "Tier zu jung";
    if (a.von <= ueber) return "Alter unklar";
  }
  return null;
}

/** Kurztext für Admin und Notiz: „4 Jahre“, „3 bis 4 Jahre“, „über 4 Jahre“. */
export function alterText(a: Altersspanne): string {
  const j = (n: number) => `${n} ${n === 1 ? "Jahr" : "Jahre"}`;
  if (a.bis >= 99) return `mindestens ${j(a.von)}`;
  return a.von === a.bis ? j(a.von) : `${a.von} bis ${j(a.bis)}`;
}
