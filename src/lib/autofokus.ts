// Automatischer Fokus nur mit Maus/Trackpad (UX-Paket 1, 19.12.2026): am Handy öffnete autoFocus sofort die Tastatur
// und verdeckte das halbe Fenster, bevor man lesen konnte.
export function autoFokus(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
}
