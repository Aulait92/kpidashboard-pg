# Sicherheits-Advisories: bewertet, nicht behebbar

Liste von Advisories aus `npm audit`/Websuche, die geprüft wurden, aber (noch) nicht behoben werden können.
Der automatische Sicherheits-Dienst sucht vor dem Melden per `git log` nach der Advisory-ID – ein Eintrag hier verhindert Mehrfachmeldungen.

| Datum | Advisory | Paket | Schwere | Einschätzung | Maßnahme |
|---|---|---|---|---|---|
| 2026-11-17 | GHSA-fc5q-39xc-vjpf | picomatch ≤ 4.0.7 (transitiv über @sentry/nextjs → @rollup/plugin-commonjs, @rollup/pluginutils, vite/tinyglobby/fdir) | high (ReDoS, CVSS 7.5) | Keine gepatchte Version veröffentlicht (neueste 4.0.7). picomatch läuft nur im Build-Werkzeug von Sentry mit festen Mustern aus der Konfiguration, nie mit Nutzereingaben; unser Code nutzt es nicht. Zur Laufzeit nicht ausnutzbar. `npm audit fix` schlägt nur ein Downgrade auf @sentry/nextjs 8 vor (sinnlos). | Beobachten; sobald picomatch > 4.0.7 erscheint, per `npm update`/Override anheben. **17.11.2026 abends erneut geprüft:** weiterhin keine gepatchte Version (npm: neueste 4.0.7, Advisory-Bereich `<=4.0.7`). Befristete CI-Ausnahme in `scripts/audit-check.mjs` bis **2026-12-15**; danach schlägt die CI wieder an und die Ausnahme muss neu bewertet (verlängert oder per Override behoben) werden. |
| 2026-11-19 | GHSA-7589-6fvf-x4pw | effect ≤ 3.22.0 (transitiv über prisma 7.10.1 → @prisma/config, dort fest auf 3.20.0) | high (ReDoS in Schema.TemplateLiteral) | Nur im Prisma-CLI beim Laden von prisma.config.ts (Migrationen beim Start), nie mit Nutzereingaben; praktisch nicht ausnutzbar. Prisma hat noch keine Version mit neuerem effect. | **Behoben** per `overrides` in package.json auf effect 3.22.5 (gleiche Hauptversion). Override entfernen, sobald @prisma/config selbst ≥ 3.22.1 mitbringt. |
| 2026-12-21 | GHSA-2m3w-6mh6-8j3w | papaparse < 5.7.1 (direkt) | high (DoS, quadratische Laufzeit bei CSV mit Anführungszeichen) | Betrifft unsere CSV-Importe (Bestand, Vertriebskontakte, LinkedIn, Instantly): eine präparierte Datei könnte den Server blockieren. | **Behoben** durch papaparse 5.7.1. |
| 2026-12-21 | GHSA-f763-mv98-7rv9 | mysql2 ≤ 3.24.6 (transitiv über prisma 7.10.1, dort fest auf 3.24.4) | high (SQL-Injection bei NO_BACKSLASH_ESCAPES) | Wir nutzen nur Postgres, mysql2 wird nicht verwendet; nicht ausnutzbar. | **Behoben** per `overrides` in package.json auf mysql2 3.26.6 (gleiche Hauptversion). Override entfernen, sobald prisma selbst eine Version > 3.24.6 mitbringt. |
| 2026-12-22 | GHSA-mc5p-3gj7-h877 | es-toolkit 1.26.0 bis < 1.53.1 (transitiv über recharts 3.8.1) | high (Codeausführung über Optionen von `compat/template`) | recharts nutzt nur get, sortBy, throttle usw., nie `template`; unser Code nutzt es-toolkit nicht direkt. Nicht ausnutzbar. | **Behoben** durch es-toolkit 1.54.0 (nur Lockfile). |

## CI-Ausnahmen (`scripts/audit-check.mjs`)

Die CI prüft mit `node scripts/audit-check.mjs` (wertet `npm audit --omit=dev --json` aus) und schlägt bei jeder
Advisory ab „high“ fehl. Ausnahmen gelten nur für einzelne Advisory-IDs, die hier bewertet sind, und nur bis zu ihrem
Ablaufdatum (Liste `AUSNAHMEN` im Skript, mit Begründung). Nach Ablauf meldet die CI die Advisory wieder.
Wird eine Ausnahme nicht mehr gemeldet, weist das Skript darauf hin; dann den Eintrag im Skript entfernen.

| Advisory | gültig bis |
|---|---|
| GHSA-fc5q-39xc-vjpf (picomatch) | 2026-12-15 |
