// Storno-Standard je Bezug (Ole, 23.12.2026: „so muss das standardmäßig immer hinterlegt sein“): 7 Tage Storno-Fenster,
// diese vier Gründe („Sonstiges“ kommt in der Oberfläche automatisch dazu), Reklamationen immer automatisch anerkannt (Ole, 23.12.2026),
// Nachlieferung statt Gutschrift. Gilt für neue Bezüge (Angebotsannahme, Admin „Neuer Bezug“); bestehende ohne Storno
// hat die Migration 20261223100000_ppl_storno_standard nachgezogen.
export const STORNO_STANDARD = {
  stornoDays: 7,
  stornoReasons: ["Kontaktdaten falsch", "Spaßanfrage", "Im Versicherungsvertrieb tätig", "Wohnsitz im Ausland"],
  stornoAutoApprove: true,
  stornoErsatz: true,
} as const;
