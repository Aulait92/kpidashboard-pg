// Zurück aus dem Kontakt in genau die Liste, aus der man kam (UX-Paket 1, 19.12.2026): Suche, Filter, Zeitraum,
// Ansicht (Liste/Pipeline) und am Handy die Pipeline-Phase bleiben erhalten. Rein, auch im Browser nutzbar.

/** Parameter der Kontakte-Seite, die beim Zurückgehen erhalten bleiben (alles andere fällt weg). */
export const ZURUECK_PARAMETER = ["modus", "ansicht", "phase", "q", "range", "from", "to", "produkt", "zustaendig", "verlorene", "spalte"] as const;

/** Nur erlaubte Parameter, kurz gehalten. */
export function zurueckQuery(sp: URLSearchParams | string | null | undefined): string {
  const ein = new URLSearchParams(typeof sp === "string" ? sp : (sp?.toString() ?? ""));
  const aus = new URLSearchParams();
  for (const k of ZURUECK_PARAMETER) {
    const v = ein.get(k);
    if (v && v.length <= 120) aus.set(k, v);
  }
  return aus.toString();
}

/** Link in den Kontakt mit dem aktuellen Listenstand (nur für Links aus „Kontakte“). */
export function mitZurueck(href: string, sp: URLSearchParams | string | null | undefined): string {
  if (!href.startsWith("/buyer/kontakte/")) return href;
  const q = zurueckQuery(sp);
  if (!q) return href;
  return `${href}${href.includes("?") ? "&" : "?"}zurueck=${encodeURIComponent(q)}`;
}

/** Ziel des Zurück-Links im Kontakt. */
export function zurueckHref(zurueck: string | null | undefined, fallback: string): string {
  const q = zurueckQuery(zurueck);
  return q ? `/buyer/kontakte?${q}` : fallback;
}
