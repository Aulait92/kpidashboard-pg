# Auftrag an PG Software aus der Rechtsprüfung KW 49 (Entwurf, noch nicht gesendet)

Details mit Normen und Links: docs/recht/rechtspruefung-2026-11-30.md (Funde G3 bis G14). Basis: Live-Branch Stand 31fe3ff3. Sichtbare Texte sind durch den Marketing-Agenten optimiert und rechtlich gegengeprüft (alle Pflichtinhalte der minimalen Fassung enthalten). Deploy nur im Abendfenster ab 20:00.

1. **G4 Banner Datennutzung** (src/lib/datennutzung.ts:34): Text ersetzen, DATENNUTZUNG_VERSION hochzählen.
   „Neu: Ihre Anzeigen lernen von den Erfahrungen anderer Kunden. Muster und Ergebnisse Ihrer Anzeigen fließen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Für KI-Funktionen nutzen wir zusätzlich Amazon Web Services (Frankfurt). Widerspruch innerhalb von 14 Tagen möglich.“
   Link „Details und Widerspruch“, Knopf „Verstanden“ (reine Kenntnisnahme). Grund: §§ 305c, 307 Abs. 1 S. 2 BGB.
   Minimale Fassung: „Neu: Wir nutzen zusätzlich Amazon Web Services (Frankfurt) für KI-Funktionen. Außerdem fließen Muster und Ergebnisse Ihrer Anzeigen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Widerspruch innerhalb von 14 Tagen möglich.“
2. **G3 Anzeigenlernen Quellen** (src/lib/anzeigenlernen.ts:17 bis :21): Quelle nur Ole-/Testkonten oder Kunden, deren Inhaber das Banner der aktuellen Version seit mindestens 14 Tagen gesehen und nicht widersprochen hat. Kunden ohne Inhaber-Login keine Quelle. Deibel (NDA) nur mit gespeicherter Zustimmung. Tests. Grund: § 4 Abs. 2 Nr. 2 GeschGehG, §§ 23, 44b UrhG, § 22 KUG.
3. **G6 Meta-Formular-Einwilligung** (src/lib/einwilligung-knopf-server.ts:16 bis :26, src/lib/einwilligung-leadformular.ts:70 bis :77): waConsent „ja“ nur, wenn der Text „WhatsApp“ und den Vermittler nennt; Textversion je Lead speichern; nicht rückwirkend. Tests. Grund: § 7 Abs. 2 Nr. 2 UWG, Art. 7 Abs. 1 DSGVO.
4. **G7 Formular-Einwilligung** (src/lib/einwilligung-leadformular.ts:84), erster Satz:
   „Ihr Angebot und Ihren Termin erhalten Sie schnell und bequem per WhatsApp, SMS, E-Mail oder Telefon.“ (minimal ohne „schnell und bequem“). SMS-Versand möglichst an die neue Textversion koppeln.
5. **G9 Nachhaken nach „Lieber im Termin“** (src/lib/vorbereitung/fragen.ts:595 bis :611): Satz „dann wird meist ein zweiter Termin nötig“ raus, neu:
   „Klar, gern im Termin! Nur als Tipp: Mit zwei Fotos, Fahrzeugschein und letzte Rechnung Ihrer Versicherung, kann {Person} Ihren Beitrag schon vorab rechnen. Möchten Sie die kurz schicken oder lieber im Termin?“ Knöpfe „Fotos jetzt senden“ / „Lieber im Termin“. Höchstens einmal, nie bei Kranken, BU, Leben. Grund: § 5 Abs. 1 UWG, Art. 7 Abs. 4 DSGVO.
6. **G11 Wochen-Mail an das Team** (Schalter, Logik src/lib/team-woche.ts:42), Hinweis:
   „Hält Ihr Team jede Woche auf dem Laufenden. Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vor dem Einschalten darüber.“ Grund: Art. 13 DSGVO.
7. **G14** docs/datenschutz.md:28 Anthropic als Empfänger beim Vertrieb ergänzen; Stand zu KW-48-Funden F10, F11, F18 melden.
8. **G12 nur Rückfrage**: Wer ist im Policen-v2-Pilot (Commit 051450de, CL Capital Living)?

Nicht Teil des Auftrags (Ole entscheidet): Servicemail an Bestandskunden (G5), Abmahnungen/Sperrliste (G1), Kfz-Anzeige (G2).
