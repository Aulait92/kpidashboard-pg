# UX- und Design-Prüfung Kundenbereich, Admin, öffentliche Seiten, 23.12.2026

## Stand

* Geprüft: `c952d6ee` (origin/claude/whatsapp-crm, Staging, 23.12.2026). Darin alles von Live (`feb5b051`, origin/claude/facebook-ad-media-buyer-GdTgt) plus nur auf Staging: Next.js 16.5.2, es-toolkit, papaparse, mysql2 (Sicherheit), Sentry-Spans, Policen-Formular bei parallelem Cron, Tarifkatalog-Prüfung.
* Vergleichsstand: `cf5adefa` (Bericht und Nachprüfung vom 19.12.). Seitdem 100 Commits, 85 Dateien unter `src`, 10 neue Migrationen.
* Nur lokal mit Demo-Daten (Postgres 16 auf 5433, `prisma migrate deploy`, Seeds `seed.ts`, `wa.ts`, `termin.ts`, `qa.ts`, `ev_zustand.mjs`, `wa_einrichtung.mjs`, `next build`, `next start`). Keine Anfrage an die Produktion, externe Anfragen im Browser gesperrt.
* Für das neue Meta-Fenster beim WhatsApp-Verbinden lokal Platzhalter-IDs (`META_WA_APP_ID` usw.) gesetzt und beim Demo-Kunden `waConnectFlow = meta_fenster`. Ohne Netz lädt das Facebook-Skript nicht, deshalb zeigt der Schritt lokal sofort „Das Fenster von Meta lädt nicht“; der Klick selbst wurde nicht geprüft.
* Datenstand: Klicktest hat Marcel Vogel in der lokalen Datenbank auf „Abschluss“ gesetzt.

## Vorgehen

* Playwright (Chromium), 1440×900 und 390×844, Skala 1 für die Prüfung, Skala 2 für die Bilder hier. Inhaber 44 Seiten, Beraterin 36, offene Einrichtung (Max Mustermann) 13, Admin 66 plus 20 Kundenakten-Seiten am Rechner und 7 am Handy, öffentlich 16 Seiten. Je Seite: Status, Weiterleitung, Querscrollen, Schrift unter 13 px, Abgeschnittenes, „n/a“, `{{`, Gedankenstriche, „undefined/NaN“, Konsolenfehler.
* Kontrast neu gemessen (Farben über Canvas in RGB umgerechnet; die Automatik vom 19.12. konnte `oklab()`/`lab()` aus Tailwind 4 nicht lesen und hatte Kontraste deshalb ausgelassen).
* Klickabläufe am Handy: Lead anrufen und Ergebnis, Termin verschieben, E-Mail mit Vorlage, Abschluss eintragen, Termin-Ergebnis auf Heute und im Kontakt, WhatsApp verbinden in der Einrichtung (Einladung und Meta-Fenster), Meta-Schritt.
* Skills `pg-design` (Regeln, Bausteine, Prüfung) und `web-design-guidelines` auf die geänderten `.tsx` angewendet. `tests/unit/gedankenstriche.test.ts` grün.

## Neue Funktionen seit 15.12. (Live und Staging)

| Funktion | Commit | Geprüft |
|---|---|---|
| WhatsApp über das Meta-Fenster verbinden (Embedded Signup, 360dialog), vier Schritte vor dem Knopf erklärt, Schalter je Kunde im Admin | `f7edf6c5`, `de19536f` | Oberfläche ja (ohne echten Klick) |
| Einrichtung: Kalender und Postfach Schritt für Schritt, Meta-Konto freigeben als geführter Ablauf (11 Schritte), Impressum automatisch, Zurücksetzen für Testkunden | `7a770319`, `9c6e1b7f`, `e7f047ed` | Übersicht, WhatsApp- und Meta-Schritt |
| Kranken, BU und Leben: Zustimmung bei der ersten Police statt in der Einrichtung (Karte im Chat, Kontakt, Heute, Vorbereitung) | `13703734` | nur Code (Karte braucht `policenAn()` und eine wartende Police) |
| Buchungsseite `/termin` eingebettet in Du-Form, Foto von Ole, Firma und Interesse freiwillig | `1468d7a8`, `711610c6` | nur „Online-Buchung gerade nicht verfügbar“ (lokal kein Kalender) |
| Terminstrecke: Erfolgsseite mit Fragen, „Ja, ich bin da“, Ersatz per E-Mail und SMS | `efc209c7` ff. | nicht vertieft |
| Pay-per-Lead: erste Woche per Rechnung bei Überweisung, Storno standardmäßig 7 Tage, Kindersparplan ohne Registerprüfung, Pausen einzelner Bezüge | `5c13f306`, `a255188c`, `d904789b` | Angebot und Admin-Bezug nur Übersicht |
| Kundenakte: Absturz bei Impressum ohne „missing“ behoben | `3463ddba` | Kundenakte lädt (beide Demo-Kunden) |
| Neuigkeiten: „Kleinere Verbesserungen KW 51“, „Gesundheit bei erster Police“ | Migrationen 19.12., 22.12. | Liste ja |

## Gesamtbild

Kein Absturz, keine 500, kein Querscrollen, keine Schrift unter 13 px im Kundenbereich, kein „n/a“, kein `{{`, keine Gedankenstriche, kein „undefined/NaN“ auf 125 Kunden- und öffentlichen Seiten. Die Woche hat vor allem die Einrichtung umgebaut. Dort sitzen jetzt die meisten neuen Reibungen: lange Schrittseiten, kleine Textlinks und ein Hilfe-Link, der ins Leere führt. Im Alltag (Heute, Kontakte, Kontakt) ist seit 19.12. nichts Sichtbares geändert worden; die offenen Punkte vom 19.12. sind deshalb fast alle noch offen.

## Usability: größte Probleme

| # | Was | Beleg | Betroffen |
|---|---|---|---|
| U1 | Vier verschiedene Wortsätze für dasselbe Ergebnis. Anruf „Erreicht“: Termin vereinbart, Angebot gesendet, Abschluss, Später nochmal, Kein Interesse. Termin auf Heute: Angebot folgt, Abschluss, Nicht erschienen, Kein Interesse. Kontakt „Etwas anderes“ und Liste/Pipeline: Angebot senden, Nicht erschienen, Termin anbieten, Abschluss, Verloren. Phase im Kontakt: Handy „Kein Interesse, Disqualifiziert“, Rechner „Verloren“. | `vorher-3a-anruf-ergebnis-m.png`, `vorher-3b-termin-ergebnis-heute-m.png`, `vorher-3c-wie-geht-es-weiter-m.png`; `src/components/call-outcome.tsx:202`, `today-inbox.tsx:603`, `next-step.tsx:776`, `:801`, `kanban-board.tsx:92` | alle Nutzer, täglich (jedes Ergebnis) |
| U2 | WhatsApp verbinden in der Einrichtung: Seite am Handy etwa 2.270 px lang, drei Hinweiskästen, Bedingung doppelt und widersprüchlich („Nummer schon einige Tage“ gegen „mindestens etwa 7 Tage“), „Ihr Handy …“ direkt neben „Einen Computer statt des Handys“, vier Ausstiege als 20 px hohe Textlinks („Später“, „Mein Versicherer erlaubt das nicht“, „Ohne WhatsApp arbeiten“, „Ändern“) | `vorher-1-whatsapp-verbinden-m.png`; `src/lib/whatsapp/connect-guide.ts:29`, `:83`, `:245` | jeder neue Kunde einmal, Kernschritt für den Start |
| U3 | Hilfe-Link im WhatsApp-Schritt führt ins Leere: „Lieber gemeinsam? 15-Minuten-Hilfetermin buchen“ bzw. „Gemeinsam im Einrichtungstermin“ öffnet bei Kunden mit Kampagne `/buyer/einrichtung?schritt=metaAccess#hilfetermin`, dort gibt es kein `#hilfetermin` mehr; man landet auf „Meta freigeben, Schritt 1 von 11: Haben Sie ein privates Facebook-Konto?“. Außerdem verspricht der Link 15 Minuten, die Übersicht bucht 60 Minuten. | `beleg-hilfetermin-link-landet-in-meta-schritt-m.png`; `src/app/buyer/einrichtung/page.tsx:355`, `:1159`, `:357` (Hilfebox nur ohne Kampagne), `src/app/buyer/hilfe/whatsapp/page.tsx:146`, `src/components/whatsapp-guide.tsx:114` | alle Kunden mit Kampagne, die beim Verbinden Hilfe wollen |
| U4 | Heute „Angebote senden 2“ listet Marcel Vogel und Miriam Hahn mit „Angebot ablegen und senden“, in Kontakte stehen beide schon auf „Angebot gesendet“ (seit 16.12. offen, U3 alt) | `shots/owner-buyer-m.png`, `owner-buyer_kontakte-d.png`; `today-inbox.tsx:807`, `src/lib/angebot-senden.ts:25` | Inhaber und Berater mit Angeboten |
| U5 | Heute am Handy: zuerst Datennutzungs-Hinweis (5 Zeilen, zweiter Knopf), dann Team-Karte, Arbeit erst ab etwa 450 px (seit 16.12. offen) | `shots/owner-buyer-m.png` | Inhaber mit Team |
| U6 | Phase am Rechner als Pfeilleiste in Grün, „Angebot gesen…“ abgeschnitten, am Handy dieselbe Phase als blauer Chip; Wiedervorlage weiter violett | `vorher-2-kontakt-kopf-d.png`; `src/components/lead-actions.tsx:263`, `:397` | alle am Rechner |
| U7 | Tippziele unter 40 px in neuen und alten Abläufen: Phasen-Chip im Kontakt 28 px, Vorlagen-Chips in „E-Mail schreiben“ 30 px, „Weitere (11)“ 20 px, Ja/Nein im WhatsApp-Schritt 34 px, Ausstiegslinks 20 px | Klicktest (gemessen); `src/components/lead-mail.tsx:379` | alle am Handy |
| U8 | Abschluss-Fenster hat zwei Schließen-Knöpfe („Fertig“ blau und „Schließen“ darunter), Hinweis „Geht nur bis 24 Stunden …“ grau auf Grau | `beleg-abschluss-fertig-schliessen-m.png` | jeder Abschluss |

## Kernabläufe (Klicks, Handy)

| Ablauf | Klicks | Bemerkung |
|---|---|---|
| Lead anrufen und Ergebnis | 3 (Anrufen, Erreicht, Ergebnis) | Ergebnisfrage erscheint sofort nach „Anrufen“, gut; Wörter siehe U1 |
| Termin verschieben | 1 + Datum + Uhrzeit + 1 | Kontakt, Terminkarte „Verschieben“; Datumsfeld nativ (im Test „mm/dd/yyyy“, liegt an der Chromium-Sprache, in deutschem Browser „tt.mm.jjjj“) |
| E-Mail mit Vorlage | 4 (Mehr, E-Mail schreiben, Vorlage, Im eigenen Mailprogramm öffnen) | ohne verbundenes Postfach; Vorlagen-Chips klein (U7) |
| Abschluss eintragen | 2 (Phase, Abschluss) + Fertig | Beitrag per Tipp (350/600/900 €), gut |
| Bestand importieren und Kampagne | nicht erreichbar | Modul im Demo-Kunden ausgeblendet (`/buyer/bestand` leitet auf Heute) |
| WhatsApp verbinden | 4 bis zur Übergabe (Schritt öffnen, Nummer, „Nein“, „Jetzt WhatsApp verbinden“ bzw. „Mit Facebook verbinden“) | unverändert 4; Meta-Fenster spart danach den E-Mail-Umweg |
| Zahlart hinterlegen | nicht geprüft | `/buyer/bestellen` leitet bei beiden Demo-Kunden auf Heute; Zahlart nur im Angebot (Stripe extern) |

## Design: Top 3 mit Vorher und Nachher

1. **WhatsApp verbinden kürzer, eine Hauptaktion** (Wirkung hoch, Aufwand klein bis mittel).
   Vorher `vorher-1-whatsapp-verbinden-m.png`, Nachher `nachher-1-whatsapp-verbinden.png` (`skizzen/nachher-1-whatsapp-verbinden.html`).
   Gewählte Nummer als kompakte Zeile mit „Ändern“, Anbieterfrage als 44 px-Segmente, drei statt vier „Halten Sie bereit“ ohne Widerspruch, ein blauer Knopf mit einem Satz darunter, die vier Schritte aufklappbar, Ausstiege als 44 px-Zeilen, Hilfe-Link auf die Übersicht (`#hilfetermin`). Etwa halb so lang.
2. **Kontakt-Kopf am Rechner wie am Handy** (Wirkung hoch, Aufwand klein).
   Vorher `vorher-2-kontakt-kopf-d.png`, Nachher `nachher-2-kontakt-kopf.png` (`skizzen/nachher-2-kontakt-kopf.html`).
   Phase als Chip in der Statusfarbe (`statusToneClass`) mit Auswahl und kleinem Fortschritt „Phase 4 von 6“ statt grüner Pfeilleiste mit abgeschnittenem Text; „Kein Interesse“ statt „Verloren“; Wiedervorlage in Markenblau.
3. **Ein Wortsatz für alle Ergebnisfenster** (Wirkung hoch, Aufwand klein).
   Vorher `vorher-3a-anruf-ergebnis-m.png`, `vorher-3b-termin-ergebnis-heute-m.png`, `vorher-3c-wie-geht-es-weiter-m.png`, Nachher `nachher-3-ergebnis-ein-wortschatz.png` (`skizzen/nachher-3-ergebnis-ein-wortschatz.html`).
   Immer Abschluss, Angebot folgt, Nicht erschienen (nur Termin), Kein Interesse, Etwas anderes, mit einer Zeile, was danach passiert. Genau die Wörter aus `pg-design`. Betrifft `next-step.tsx:776`, `:801`, `call-outcome.tsx:202`, `kanban-board.tsx:92`, `today-inbox.tsx:383`.

Weitere Design-Befunde:
* CI: #2563eb, #0b1220, Geist, Radien 8/12/16 px, Schatten unverändert eingehalten; neue Einrichtungsteile nutzen die Bausteine.
* Kontrast (AA) im Kundenbereich: 12 Stellen auf 43 Seiten, alle knapp: „Passt es doch nicht?“ 4,33:1 (`/buyer/einstellungen/assistent`), Uhrzeiten in der WhatsApp-Vorschau 4,30:1 und „KI-Assistent“ 3,71:1 (Ablauf), „Sie bekommen“ 4,40:1 (Empfehlen), „Allianz“ 3,98:1 (Präsentation). Öffentlich: Fußzeile im Angebotskopf 4,23:1. Admin: Rollen-Untertitel in der Navigation 3,65:1 und aktiver Untertitel 3,59:1 auf allen Seiten.
* Schrift unter 13 px: Kundenbereich keine; Admin 313 Stellen auf 66 Seiten (11 px in Navigation, Zählern, „Strg K“).
* Admin: nativer Datei-Knopf „Choose Files / No file chosen“ auf Englisch (`/admin/neu/zahlen/kosten/belege`), dort auch „100 % · 0 von 0 Ausgaben haben einen Beleg“.
* Einrichtung „Start“: Überschrift „Start“, darunter „Unser Teil: Kampagne & Leadformular · Testlead · Start“ (doppelt), `einrichtung/page.tsx:1026`. Status „im Termin“ klein geschrieben neben Schrittnamen.
* Ladezustände: Skeleton beim Seitenwechsel weiter vorhanden; Meta-Fenster zeigt „Fenster von Meta ist offen …“ und „Nummer wird verbunden …“ (Code).

## Vorschläge nach Wirkung

| # | Vorschlag | Wirkung | Aufwand |
|---|---|---|---|
| 1 | Ein Wortsatz für Ergebnis und Phase (U1, Design 3) | hoch | klein |
| 2 | Hilfe-Link im WhatsApp-Schritt auf `/buyer/einrichtung#hilfetermin`, Text „Einrichtungstermin buchen“ (U3) | hoch | klein |
| 3 | WhatsApp-Schritt kürzen, Widersprüche raus, Ausstiege 44 px (U2, Design 1) | hoch | klein bis mittel |
| 4 | „Angebote senden“ nur für Leads ohne gesendetes Angebot, sonst „Angebot nachfassen“ (U4) | mittel | klein |
| 5 | Kontakt-Kopf am Rechner als Chip, Wiedervorlage blau (U6, Design 2) | mittel | klein |
| 6 | Heute am Handy: Arbeit zuerst, Hinweis als eine Zeile (U5) | mittel | klein |
| 7 | Tippziele: Phasen-Chip, Vorlagen-Chips, „Weitere“, Ja/Nein auf 40 px (U7) | mittel | klein |
| 8 | Abschluss-Fenster: nur „Fertig“ (U8) | niedrig | klein |
| 9 | Kontraste der genannten Stellen auf `--muted` bzw. dunkleres Grün | niedrig | klein |
| 10 | Admin: 11 px auf 12 bis 13 px, Rollen-Untertitel dunkler, Datei-Knopf deutsch | niedrig | klein |

## Zu viele Menüpunkte, Widersprüche, Unklares

**Menü**
* Kundenbereich unverändert schlank: 4 Reiter, Hilfe und Profil. Einrichtung erscheint am Rechner als fünfter Punkt mit Zähler (8), solange offen.
* Alte Adressen leiten sauber weiter: `/buyer/leads` → Kontakte, `/buyer/kanban` → `?modus=pipeline`, `/buyer/zahlen` → Wachstum.
* Berater: `/buyer/konto`, `/buyer/team`, `/buyer/wachstum` leiten auf Heute bzw. Kontakte, ohne Hinweis. Wo ein Berater sein Passwort ändert, ist nicht erkennbar.
* Admin: weiter `/admin/neu/werkzeuge` → Einstellungen#technik (Menüpunkt ohne eigene Seite).

**Widersprüche**
* Ergebnis-Wörter (U1): Angebot folgt / Angebot gesendet / Angebot senden; Kein Interesse / Verloren / Disqualifiziert.
* Heute „Angebote senden“ gegen Phase „Angebot gesendet“ (U4).
* WhatsApp: „einige Tage“ gegen „mindestens etwa 7 Tage“; „Ihr Handy“ gegen „Einen Computer statt des Handys“; Hilfetermin 15 gegen 60 Minuten.
* Phase am Rechner grün, am Handy blau (gleiche Phase „Termin vereinbart“).
* Kontakte zählen „Zu erledigen 14“, Heute „Anrufen 8“ plus Wiedervorlagen; verschieden geschnitten, ohne Erklärung.

**Unklares**
* „Meta-Unternehmensportfolio (Business Manager)“, „Datensatz“, „Systemnutzer“ in der Einrichtung: Fachwörter, im Meta-Schritt erklärt, im WhatsApp-Schritt nicht.
* „Gemeinsamer Schritt“ oben rechts ohne Bezug, welche Nummer von wie vielen.
* Datennutzungs-Hinweis „Amazon Web Services (Frankfurt) … Widerspruch innerhalb von 14 Tagen möglich“ ganz oben auf Heute, ohne Link zum Widerspruch im Text selbst (nur „Mehr erfahren“).
* `/buyer/gibtsnicht` zeigt weiter die allgemeine Seite „Der Link ist abgelaufen oder unvollständig“ mit „Zur Startseite“.

## Eindeutige Fehler

1. **Kaputter Link** Hilfetermin im WhatsApp-Schritt: Ziel `?schritt=metaAccess#hilfetermin` hat kein Element `hilfetermin`, man landet in Schritt 1 von 11 des Meta-Ablaufs. `src/app/buyer/einrichtung/page.tsx:355` (hilfeSchritt „metaAccess“ bei Kampagne), `:1159`, Hilfebox nur ohne Kampagne `:357`; gleicher Link `src/app/buyer/hilfe/whatsapp/page.tsx:146`. Beleg `beleg-hilfetermin-link-landet-in-meta-schritt-m.png`.
2. **Falsche Angabe** Hilfetermin-Dauer: `src/components/whatsapp-guide.tsx:114` „15-Minuten-Hilfetermin buchen“, Übersicht bucht „Termin wählen (60 Minuten per Video)“ (`einrichtung/page.tsx:869`).
3. **Widersprüchlicher Text** `src/lib/whatsapp/connect-guide.ts:29` („Nummer schon einige Tage in Nutzung“) gegen `:245` („mindestens etwa 7 Tage“); `:83` „Einen Computer statt des Handys“ in derselben Liste wie „Ihr Handy mit der aktuellen WhatsApp Business App“.
4. **Falscher Arbeitsauftrag** Heute „Angebote senden“ für Leads in Phase „Angebot gesendet“ (Marcel Vogel, Miriam Hahn). `src/components/today-inbox.tsx:807`. Beleg `shots/owner-buyer-m.png` gegen `shots/owner-buyer_kontakte-d.png`.
5. **Abgeschnitten** „Angebot gesen…“ in der Phasenleiste am Rechner, `src/components/lead-actions.tsx:263` (`truncate`). Beleg `vorher-2-kontakt-kopf-d.png`.
6. **Falsche Zahl (klein, Admin)** „100 % · 0 von 0 Ausgaben haben einen Beleg“ auf `/admin/neu/zahlen/kosten/belege`.
7. Keine Abstürze, keine 500, kein „n/a“, keine Gedankenstriche, kein „undefined/NaN“ gefunden. 404 auf `/datenschutz`, `/rechtliches`, `/erstinformation` sind gewollt (nur Unterseiten mit Kennung).

## Stand der 10 offenen Nachbesserungen aus `nachpruefung.md`

| # | Punkt | Stand 23.12. | Beleg |
|---|---|---|---|
| 1 | Zwei Wortsätze im Termin-Ergebnis (`next-step.tsx`) | offen, jetzt vier Wortsätze (U1) | `next-step.tsx:776`, `:801` |
| 2 | Wiedervorlage violett statt Markenblau | offen | `buyer-leads-table.tsx:100`, `kanban-board.tsx:729`, `lead-actions.tsx:397`, `today-inbox.tsx:1104` |
| 3 | Tippziele unter 40 px | offen, neue Stellen dazu (U7) | Klicktest |
| 4 | Wirkungslose Fokusringe an `<span>` | offen | `buyer-shell.tsx:166`, `:551`, `:614`, `chats/page.tsx:595` |
| 5 | Neuigkeit zu UX-Paketen und Standardfilter „Nur offene Kontakte“ | teilweise: KW 51 und Gesundheit bei erster Police erschienen, zum Standardfilter weiter keine | `prisma/migrations/20261219190000_neuigkeit_kleinere_kw51`, `20261222120100_…` |
| 6 | `/buyer/gibtsnicht` zeigt alte 404-Seite | offen | `shots/owner-buyer_gibtsnicht-m.png` |
| 7 | Abschlüsse standardmäßig ausgeblendet ohne Hinweis | offen (Liste „Alle 26“ ohne Hinweis auf Abschlüsse) | `shots/owner-buyer_kontakte-d.png` |
| 8 | Reste „Rückruf nötig“, „ohne nächsten Schritt“ | offen | `buyer-leads-table.tsx:101`, `buyer-leads-body.tsx:247` |
| 9 | `erstinfo-form.tsx` toter Code | offen (nur noch Selbstverweis) | `src/app/buyer/einrichtung/erstinfo-form.tsx` |
| 10 | Toast „Notiz gelöscht“ über „Speichern“ | nicht erneut geprüft, Code unverändert | `src/components/ui/toast.tsx` |

Dazu die vier damals nicht beauftragten Punkte: Phasenleiste abgeschnitten (offen), Pipeline „Verloren“ gegen Wachstum (offen, `kanban-board.tsx:92`), Angebot-Widerspruch auf Heute (offen, U4), Team-Leads ohne Phase/Termin (nicht erneut geprüft).

## Nicht oder nur teilweise geprüft

* Echter Klick auf „Mit Facebook verbinden“ (externe Seite), Zustimmungskarte „Policen mit Gesundheitsangaben annehmen?“ (lokal nicht auslösbar), `/termin` mit freien Zeiten (lokal kein Kalender), Bestand und Kampagne (Modul aus), Zahlart, Erklärvideos.
* Echtes iPhone, Screenreader.

## Dateien

* Vorher: `vorher-1-whatsapp-verbinden-m.png`, `vorher-2-kontakt-kopf-d.png`, `vorher-3a-anruf-ergebnis-m.png`, `vorher-3b-termin-ergebnis-heute-m.png`, `vorher-3c-wie-geht-es-weiter-m.png`.
* Nachher: `nachher-1-whatsapp-verbinden.png`, `nachher-2-kontakt-kopf.png`, `nachher-3-ergebnis-ein-wortschatz.png`, Quellen in `skizzen/`.
* Belege: `beleg-hilfetermin-link-landet-in-meta-schritt-m.png`, `beleg-abschluss-fertig-schliessen-m.png`.
* Alle Aufnahmen, Automatik und Skripte lokal im Scratchpad unter `ux-1223/` (`shots/`, `flow/`, `audit-*.json`, `kontrast-*.json`).
