# Antwortvorschläge auf Cold-Mail-Antworten (interne Rechtsprüfung, 24.11.2026)

Anlass: Ole (24.11.2026): „Auf diese Mails brauche ich automatische Antwortvorschläge, die ich direkt raussenden kann und
wo dann die nötigen Aktionen (Löschung etc.) vollzogen werden.“ Beispiel: Ein Vermittler fragt, ob wir Kontakt hatten,
woher wir seine Adresse haben und warum wir ihn anschreiben, und bittet bis zur Klärung um keine weiteren Nachrichten
(Auskunft nach Art. 15 DSGVO und Widerspruch).

Prüfung intern (AGENTS.md: keine Anwaltsfreigabe abwarten). Die Texte unten gelten als geprüft; Änderungen am Wortlaut
nur mit neuem Eintrag hier.

## Wo und wie
- Kontaktakte → Karte „Cold Mails“ → unter der neuesten unbeantworteten Antwort: Block „Antwortvorschlag“ mit Art, Frist,
  Sie/Du, Betreff, Text (bearbeitbar) und einer Hauptaktion **Senden und erledigen**. Nichts geht automatisch raus.
- Code: `src/lib/vertrieb/antwortvorschlag.ts` (Einordnung, Texte), `src/lib/vertrieb/antwortvorschlag-server.ts`
  (Versand, Aktionen), Rechtstexte in `src/lib/vertrieb/datenschutz-recht.ts`. Tests: `tests/unit/antwortvorschlag.test.ts`.
- Einordnung nur nach Regeln (`dsgvoAusAntwort`, gespeicherte Kategorie), **keine KI**: Mailinhalte gehen an keinen
  KI-Anbieter (Datenminimierung, keine neue Übermittlung).

## Arten und Aktionen
| Art | Text | Danach |
|---|---|---|
| Auskunft (Art. 15), auch Herkunft der Adresse, Einwilligungsnachweis | Auskunft mit Antwort auf die Fragen vorab | Fall „Datenschutz und Recht“, Antwortdatum im Nachweisprotokoll, Nie kontaktieren, Instantly-Blocklist und Stopp, Aufgaben erledigt, Verloren (Sonstiges) |
| Auskunft und Löschverlangen | Auskunft, Speicherdauer kündigt die Löschung an | wie oben, **danach** Löschung nach Art. 17 |
| Löschung (Art. 17) | Löschbestätigung mit Datum und Sperrvermerk | wie oben, **nach dem Senden** Löschung (Hülle mit Hash) |
| Löschung mit Ausnahme (Kunde, Login, Angebot, Lead bzw. Empfehlung eines Kunden) | Widerspruchsbestätigung, **keine** Löschbestätigung | gesperrt, Aufgabe „Löschverlangen prüfen“ bleibt |
| Widerspruch bzw. Abmeldung | Widerspruchsbestätigung | Nie kontaktieren, Instantly, Aufgaben, Verloren |
| Kein Interesse | kurzer Dank, aus dem Verteiler entfernt | wie Abmeldung (Grund: Kein Interesse) |
| Beschwerde bzw. Abmahnung | **kein Text** („Keine Unterlassungserklärung unterschreiben. Zur Prüfung an Claude geben. Nicht selbst antworten.“) | bleibt gesperrt (beim Eingang), kein Senden möglich |
| Interesse, Frage | Dank und persönlicher Buchungslink | Antwort-Aufgabe erledigt, Nachfassen in 2 Werktagen |
| Später | Dank, Meldung im Monat des Follow-ups | Antwort-Aufgabe erledigt |
| Abwesenheit | kein Vorschlag | nichts |

Reihenfolge beim Löschen: erst senden (die Antwort braucht die Adresse), dann speichern und protokollieren, die Löschung
zuletzt. Das Ereignis „antwort“ im Nachweisprotokoll bleibt nach der Löschung (ohne Inhalte, ohne Adresse).

Unverändert: Ein reines Löschverlangen ohne Auskunft und ohne Ausnahme löscht wie bisher schon beim Eingang
(`recordReply`, Kalt-Mail-Regeln); dann bestätigt die Karte „Datenschutz und Recht“ die Löschung.

## Geprüfte Texte (Sie-Fassung; die Du-Fassung ist inhaltsgleich)
Anrede nach `anredeZeile` („Guten Tag Herr Muster,“ bzw. „Hallo Max,“). Gruß Rechtstexte: „Freundliche Grüße, Ole
Kannapinn, Ole Kannapinn UG (haftungsbeschränkt), Anschrift“. Gruß Vertrieb: „Viele Grüße, Ole Kannapinn, Firma“.

**Auskunft (Betreff „Auskunft nach Art. 15 DSGVO“)**
1. „Sie haben Auskunft über Ihre bei uns gespeicherten Daten verlangt (Art. 15 DSGVO). Hier ist sie.“
2. „Ihre E-Mail-Adresse ist bei uns gesperrt, Sie erhalten von uns keine weiteren Werbe-E-Mails.“
3. Kurz vorab zu Ihren Fragen: Wer wir sind (Anbieter laut Impressum, „Wir gewinnen Kunden für Versicherungsvermittler.“),
   bisheriger Kontakt (Daten unserer E-Mails; „Persönlichen Kontakt hatten wir nicht.“ bzw. bei Anruf oder Termin laut
   Akte „Außerdem gab es laut unseren Unterlagen ein Telefonat bzw. einen Termin.“, Hinweis an Ole zum Prüfen), Herkunft
   (Verweis auf 2.), Grund („Sie sind als Versicherungsvermittler tätig, und wir wollten Ihnen unsere Leistung für
   Vermittler vorstellen.“).
4. Abschnitte 1 bis 8 wie seit 19.11.2026 (Art. 15 Abs. 1 a bis h): gespeicherte Daten mit Werten, Herkunft mit Quelle,
   Quell-URL und Abrufdatum (fehlt sie, Hinweis vor dem Senden), Zweck, Rechtsgrundlage Art. 6 Abs. 1 lit. f DSGVO
   (geschäftliche Erstansprache), Empfänger (Instantly mit Standardvertragsklauseln, Railway EU, weitere laut Akte),
   Speicherdauer, Rechte (Art. 16, 17, 18, 21, Beschwerde Art. 77, „Dafür genügt eine kurze Antwort auf diese E-Mail.“,
   keine automatisierte Entscheidung), Verantwortlicher ohne Datenschutzbeauftragten.
5. Bei Löschverlangen statt der üblichen Speicherdauer: „Wie von Ihnen verlangt, löschen wir Ihre Daten direkt nach dieser
   Auskunft (Art. 17 DSGVO). Dauerhaft bleibt nur ein Sperrvermerk: ein verschlüsselter Abgleichwert Ihrer
   E-Mail-Adresse, damit Sie keine Werbung mehr von uns erhalten.“

**Löschung** (unverändert seit 19.11.2026): „Ihre Daten haben wir am TT.MM.JJJJ gelöscht. Sie erhalten von uns keine
Werbung mehr. Gespeichert bleibt nur ein Sperrvermerk: ein verschlüsselter Abgleichwert Ihrer E-Mail-Adresse, nicht die
Adresse selbst. Er dient allein dazu, dass Sie nie wieder Werbung von uns erhalten. Bitte entschuldigen Sie die Störung.“

**Widerspruch** (unverändert): „Ihren Widerspruch haben wir erhalten und sofort umgesetzt. Ihre E-Mail-Adresse ist bei
uns gesperrt, Sie erhalten von uns keine Werbung mehr. Bitte entschuldigen Sie die Störung.“

**Kein Interesse**: „danke für Ihre Rückmeldung. Dann schreibe ich Sie nicht mehr an, Ihre Adresse ist aus unserem
Verteiler entfernt. Alles Gute für Ihre Agentur.“

**Interesse bzw. Frage**: „danke für Ihre Rückmeldung, das freut mich.“ bzw. „danke für Ihre Nachricht.“ „Am einfachsten
zeige ich Ihnen alles in einem kurzen Gespräch. Hier können Sie sich direkt einen passenden Termin aussuchen: [Link]“

**Später**: „danke für Ihre Rückmeldung. Gern melde ich mich im [Monat Jahr] wieder bei Ihnen.“

## Ergebnis
- **Art. 15:** alle Angaben nach Abs. 1 a bis h enthalten; Herkunft nach Abs. 1 g aus der Akte, bei Lücken Pflichthinweis
  vor dem Senden. Antwort in Textform im selben Thread, aus dem Postfach, das die Anfrage empfangen hat.
- **Frist:** intern 7 Tage (Ole, 19.11.2026), gesetzlich ein Monat ab Eingang (Art. 12 Abs. 3). Beide stehen am Vorschlag;
  das Antwortdatum steht im Nachweisprotokoll.
- **Art. 17:** Löschung erst nach dem Senden, sonst geht die Antwort nicht raus bzw. legt danach wieder Daten an. Bei
  Ausnahmen keine Löschbestätigung (sonst falsche Auskunft).
- **Art. 21 bzw. § 7 UWG:** Stopp wird bestätigt und sofort umgesetzt (App, Instantly-Blocklist, alle Kampagnen).
- **Antwort an gesperrte Kontakte:** zulässig, weil sie die Anfrage beantwortet und keine Werbung enthält; nur von Hand.
- **Abmahnung:** kein Antwortvorschlag, keine Zusage, keine Unterlassungserklärung (unverändert).
- Keine Gedankenstriche (Test), kein „Garantie“, keine Versprechen.

## Auflagen
1. Nur von Hand senden, nie automatisch.
2. Herkunft vor dem Senden ergänzen, wenn der Hinweis erscheint.
3. Bei „Telefonat bzw. Termin“ den Satz zum bisherigen Kontakt prüfen.
4. Abmahnungen nie selbst beantworten.
