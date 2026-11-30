# Rechtsprüfung KW 49 (Stand 30.11.2026, Prüfzeitraum 24.11. bis 30.11.2026)

Vorprüfung, keine Rechtsberatung. Bis Budget für eine Anwältin da ist, ist diese Prüfung maßgeblich (Entscheidung Ole 18.11.2026).
Geprüft: pgmain Live (`origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 31fe3ff3 vom 29.11.2026, 21:41 UTC), 169 Commits ohne Merges seit f3c34b16 (Stand der KW-48-Prüfung). Staging `origin/claude/whatsapp-crm` ist aktiv und steht auf demselben Commit 31fe3ff3 (Live wird laufend aus Staging zusammengeführt); es gibt dort keine eigenen, nicht live gegangenen Änderungen. Dazu die neuen internen Rechtsnotizen auf dem Live-Branch (`docs/recht/2026-11-24-*.md`, `2026-11-25-*.md`, `2026-11-26-*.md`) und der Plan der Führungsrunde vom 28.11. (`docs/firma/protokolle/2026-11-28-fuehrungsrunde-plan.md`). Instantly-Texte, Railway-Variablen und Meta-Anzeigen wurden nicht selbst eingesehen.

**Kennzeichnung.** [LDH] = Fundstelle aus Legal Data Hunter (Lauf 30.11.2026 oder, wo vermerkt, frühere Läufe). „Ohne Fundstelle“ = eigene Einschätzung. Links nur aus Tool-Ergebnissen.

**LDH-Status.** 20 Abfragen erfolgreich, die 21. und 22. Abfrage (§ 126b BGB per get_document, EuGH Content Services per Suche) wurden mit Tageslimit beantwortet: limit_type „day“, Plan „free“, Upgrade https://legaldatahunter.com/pricing, **resets_at 2026-12-01T05:46:00+00:00**. Nicht mehr erreicht: § 126b BGB, EuGH C-49/11, Urteil EuGH C-21/23, Beweislast bei Erfolgszahlen, § 23 MarkenG, §§ 15, 16 VersVermV, § 34d GewO, §§ 61, 62 VVG, §§ 13, 13a UWG, Art. 88 DSGVO und § 26 BDSG. Die EDSA-Leitlinien 05/2020 und 07/2020 hat das Tool gefunden, der gespeicherte Text ist aber unlesbar (Fassung mit entfernten kyrillischen Buchstaben); Inhalt daher weiter ohne Fundstelle.

---

## Kurzüberblick

| Nr | Fund | Risiko |
|---|---|---|
| G1 | Drei Abmahnungen vom 27.11. (Kalt-Mail), Art.-15-Auskunft heute fällig, Unterlassung bis 11.12. | **hoch** (fristgebunden) |
| G2 | Kfz-Anzeige Lohmann „Wechsel nur bis 30.11.“ läuft ab 1.12. mit unwahrer Frist | **hoch** ab 1.12. |
| G3 | Gemeinsames Anzeigenlernen: Quellkunde muss nicht informiert sein, nur Widerspruch wird geprüft | mittel |
| G4 | Banner „KI-Hilfe und Anzeigenlernen“ nennt nur die eine Richtung | mittel |
| G5 | AWS-Mitteilung an Bestandskunden nur per Banner, deren AVV verlangt Textform | mittel |
| G6 | Einwilligung aus von Hand angelegten Meta-Formularen wird ohne Inhaltsprüfung angenommen, auch rückwirkend | gering bis mittel |
| G7 | SMS an Leads ausgeweitet, Formulartext nennt SMS nicht | gering |
| G8 | KI-Hinweis nur noch in der ersten Nachricht | gering (zulässig) |
| G9 | Nachhaken nach „Lieber im Termin“ mit Satz „dann wird meist ein zweiter Termin nötig“ | gering |
| G10 | Neues Nachfassen zum Angebot (Tag 3, 7, 14) | gering |
| G11 | Wochen-Mail „Ihr Team diese Woche“ mit Leistungszahlen je Mitarbeiter | gering bis mittel |
| G12 | Policen-Formular v2 wird offenbar über den Testkunden hinaus veröffentlicht | gering bis mittel |
| G13 | Kalt-Mail: „Re:“-Betreff jetzt mit § 6 Abs. 2 DDG belegt; Pflichtangaben § 35a GmbHG jetzt belegt | wie KW 48 (hoch bzw. mittel) |
| G14 | Offene KW-48-Funde ohne Änderung im Code (F10, F11, F18) und kleine Dokufehler | gering |

Erledigt seit KW 48 (geprüft): „Erfolgsgarantie“ in Instantly entfernt (Ole 24.11.); AGB ohne Garantien seit 26.11. mit Archivfassung für Altverträge (`src/lib/legal-texts.ts`, `src/lib/agb-2026-11-25.ts`); AGB je Angebot nur mit den geltenden Teilen und Nachweis per Hash (`agbFiltern`, `Offer.agbHash`); AWS Bedrock in Anlage 2 der AVV und in `SUBPROCESSORS` (F12); technische Leitplanken für `vorlagenVon` mit Bildidee statt Bild, Hostfilter, fester Ausgabeprüfung und Widerspruch (F9, Auflage T4 weitgehend erfüllt); Support-Zugriff auf Chat-Dokumente mit Grund, Protokoll und Mitteilung, Gesundheitsbezug gesperrt (TOMs ergänzt); Policen-Satz in der Vortags-Erinnerung ohne werblichen Zusatz (A8a).

---

## Funde im Einzelnen

### G1 Drei Abmahnungen vom 27.11.2026 und Art.-15-Frist heute (hoch)

- **Was:** Drei Abmahnungen mit Aktenzeichen (H79MA, 6L4S8, LSD5Y) vom 27.11. Die Adressen stehen als Hash auf der Sperrliste, ausdrücklich **ohne** Domain (`src/lib/vertrieb/sperrliste.ts:19`); die Kontakte sind auf Name und E-Mail reduziert, Mails und Verlauf bleiben als Beleg (`src/lib/ops-aktionen.ts`, Commit 52079f5e; Migration b4b7b2d0). Dazu ein Unterlassungsvertrag vom 16.11. (`sperrliste.ts:17`, Az. ABCNX). Laut Führungsplan ist die Art.-15-Auskunft am **30.11.** fällig und die Unterlassung bis **11.12.** (`docs/firma/protokolle/2026-11-28-fuehrungsrunde-plan.md:9`, `:25`). Vier Fälle in zwei Wochen: Das in KW 48 (F6) bewusst getragene Risiko ist eingetreten.
- **Norm:** § 7 Abs. 2 Nr. 2 UWG: elektronische Post ohne vorherige ausdrückliche Einwilligung ist auch gegenüber Unternehmern unzumutbare Belästigung [LDH, Lauf 24.11.] ([gesetze-im-internet.de, UWG](https://www.gesetze-im-internet.de/uwg_2004/)); einmalige Mail genügt (OLG Dresden, 4 U 168/24 [LDH, 24.11.], [justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)); Unterlassungsanspruch des Empfängers aus dem Eingriff in den Gewerbebetrieb (BGH, Urteil vom 14.3.2017 [LDH, 24.11.], [rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303012017&psml=bsjrsprod.psml)). Auskunft: Art. 12 Abs. 3 (spätestens ein Monat) und Art. 15 DSGVO [LDH, Volltext 18.11.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). §§ 13, 13a UWG (Form der Abmahnung, Vertragsstrafe) nicht mehr erreicht (Limit).
- **Risiko: hoch.** Versäumt Ole die Auskunft, ist das ein eigener Verstoß (Beschwerde, Bußgeld, Schadensersatz), unabhängig von der Abmahnung. Eine Unterlassungserklärung, die weiter reicht als die Sperre (zum Beispiel „den Abmahner“ statt „diese Adresse“), führt bei der nächsten Mail an eine andere Adresse derselben Person zur Vertragsstrafe.
- **Änderung:**
  1. Art.-15-Auskunft heute versenden (Vorlage aus KW 48, F8; Empfänger einschließlich Anthropic, das steht in `src/lib/vertrieb/datenschutz-recht.ts:279`).
  2. Unterlassungserklärung nur modifiziert, eng auf die konkrete Adresse bzw. Person, Vertragsstrafe nach Hamburger Brauch, ohne Kostenanerkenntnis. Der Umfang der Erklärung und der Umfang der Sperre müssen deckungsgleich sein: Ist der Abmahner eine eigene Agentur mit eigener Domain (keine Konzerndomain wie allianz.de), die **Domain** sperren; nennt die Erklärung die Person, alle bekannten Adressen der Person sperren.
  3. Sobald eine Abmahnung von einer Kanzlei, einem Mitbewerber oder einem Verband kommt: Anwältin (Cash-Plan sieht 300 bis 1.500 € vor).
  4. Kalt-Mail-Volumen halten und ERGO, AXA, DVAG, Gemischt pausieren (Entscheidung 2 des Führungsplans). Das stütze ich ausdrücklich.
  5. Dokufehler auf dem Live-Branch: `docs/recht/2026-11-24-abmahnung-cold-mail-art15.md:21` nennt „§ 7 Abs. 2 Nr. 1 UWG“ für E-Mail; richtig ist Nr. 2 (Nr. 1 ist Telefon). Bei Gelegenheit korrigieren.
- **Kundensichtbar:** nein (Schreiben an Abmahner und Auskunftsersuchende, Vorlagen KW 48 F8).

### G2 Kfz-Anzeige „Wechsel nur bis 30.11.“ (hoch ab 1.12.)

- **Was:** In Lohmanns Werbekonto läuft eine Anzeige „Kfz-Wechsel nur bis 30.11.“; sie soll am 30.11. abends aus (`docs/firma/offene-aufgaben.md:52`, Abschnitt „Kfz-Anzeigen Lohmann“; Führungsplan Nr. 6). Die Sitzung hat laut Aufgabenliste keinen Schreibzugriff auf Meta, also hängt es an Ole.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1 UWG (Verfügbarkeit, Zeitpunkt) [LDH, 24.11.] ([gesetze-im-internet.de, UWG § 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)). Ab 1.12. ist die Frist unwahr. performancegrowth haftet als Gestalter der Anzeige neben Lohmann (ohne Fundstelle).
- **Änderung:** Heute bis 23:59 Uhr ausschalten, nicht nur das Budget senken. Die Ersatzanzeige „beitrag-gestiegen“ erst am 1.12. einschalten und ohne Frist formulieren.
- **Kundensichtbar:** ja (Leads). Rechtlich minimale Fassung: Anzeige abschalten; kein Ersatztext nötig.

### G3 Gemeinsames Anzeigenlernen: Quelle ohne Information (mittel)

- **Was:** Ob die Anzeigen eines Kunden als Muster für andere dienen dürfen, prüft die App nur über einen aktiven Widerspruch (`src/lib/anzeigenlernen.ts:17` bis `:21`, `anzeigenlernenWiderspruchAt: { not: null }`; angeschlossen über `src/lib/kampagnen/lern-sperre.ts`). Das Banner sehen aber nur Inhaber von Software-Kunden (`src/lib/datennutzung.ts:126` und `:134` bis `:139`, `istSoftwareKunde`, `bannerFaellig`). Kunden „Nur Betreuung“, reine Pay-per-Lead-Kunden mit Kampagnen und Kunden, die das Banner noch nicht gesehen haben oder bei denen die 14 Tage noch laufen, können damit Quelle sein. Die interne Notiz nennt das selbst als offen (`docs/recht/2026-11-24-hinweis-ki-anzeigenlernen.md`, Abschnitt „Offen“).
- **Norm:** § 4 Abs. 2 Nr. 2 GeschGehG (Nutzung entgegen vertraglicher Beschränkung) [LDH, 24.11.] ([§ 4](https://www.gesetze-im-internet.de/geschgehg/__4.html)). Neu [LDH, 30.11.]: § 23 Abs. 1 UrhG: Bearbeitungen dürfen nur mit Zustimmung des Urhebers veröffentlicht oder verwertet werden; „Wahrt das neu geschaffene Werk einen hinreichenden Abstand zum benutzten Werk“, liegt keine Bearbeitung vor ([gesetze-im-internet.de, UrhG](https://www.gesetze-im-internet.de/urhg/)). § 44b UrhG: Text und Data Mining an rechtmäßig zugänglichen Werken zulässig, Vervielfältigungen sind zu löschen, wenn sie nicht mehr erforderlich sind, und nur ohne Nutzungsvorbehalt, online nur maschinenlesbar wirksam (gleiche Quelle). § 22 KUG: Bildnisse nur mit Einwilligung des Abgebildeten ([gesetze-im-internet.de, KUG § 22](https://www.gesetze-im-internet.de/kunsturhg/__22.html)).
- **Bewertung:** Die technischen Leitplanken (Commit c56f8bb7) halten den Abstand nach § 23 Abs. 1 S. 2 UrhG ein (keine wörtlichen Übernahmen ab 8 Wörtern, Bild nur als feste Kategorien) und vermeiden § 22 KUG (Bild der Quelle geht nie in die Erzeugung). Offen ist allein die **vertragliche Grundlage** beim Quellkunden: Ohne Information und abgelaufene Widerspruchsfrist trägt das Banner-Modell (Entscheidung Ole 24.11.) nicht, und bei Deibel steht die NDA dagegen (KW 48 F14).
- **Änderung:** Quelle nur, wenn (a) Testkunde oder Oles eigenes Konto oder (b) `datennutzungAngezeigtAt` mindestens 14 Tage zurückliegt und kein Widerspruch besteht; bei Kunden mit NDA zusätzlich Zustimmung nach Baustein F. Für „Nur Betreuung“ und Pay-per-Lead-Kunden mit Kampagnen das Banner ebenfalls zeigen oder sie als Quelle ausschließen. Für § 44b Abs. 2 S. 2 UrhG: gespeicherte Bildidee-Schlüssel genügen, Vorlagenbilder nicht dauerhaft speichern.
- **Kundensichtbar:** nein (Logik), außer das Banner wird auf weitere Pakete ausgedehnt (Text wie G4).

### G4 Banner nennt nur eine Richtung (mittel)

- **Was:** `src/lib/datennutzung.ts:34`: „… und Ihre Anzeigen lernen anonym aus den Ergebnissen aller Kunden. So werden die Anzeigen für alle besser.“ Dass die eigenen Anzeigen und Ergebnisse in Anzeigen anderer Kunden einfließen, steht erst auf der Detailseite (`:52`). Wer nur „Verstanden“ klickt, liest die belastende Richtung nicht.
- **Norm:** § 307 Abs. 1 S. 2 BGB (Transparenz) [LDH, 24.11.] ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)); § 305c Abs. 1 BGB (überraschende Klausel) [LDH, 24.11.] ([BGB](https://www.gesetze-im-internet.de/bgb/)). Das Schweigen auf das Banner soll eine Vertragsänderung tragen; das gelingt nur, wenn die Mitteilung die Änderung selbst klar benennt (ohne Fundstelle).
- **Änderung:** Banner-Text austauschen und `DATENNUTZUNG_VERSION` hochzählen (Banner erscheint dann erneut, die 14 Tage laufen neu).
- **Kundensichtbar:** ja (Vermittler). Rechtlich minimale Fassung (gleiche Länge wie bisher):
  „Neu: Wir nutzen zusätzlich Amazon Web Services (Frankfurt) für KI-Funktionen. Außerdem fließen Muster und Ergebnisse Ihrer Anzeigen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Widerspruch innerhalb von 14 Tagen möglich.“

### G5 AWS-Mitteilung an Bestandskunden ohne Textform (mittel)

- **Was:** Die AVV der Bestandskunden lautete „Über beabsichtigte Änderungen informiert der Auftragnehmer in Textform“; erst die Fassung 2 vom 24.11. ergänzt „oder im Kundenbereich“ (`src/lib/legal-texts.ts:833`, Vorfassung im Diff zu f3c34b16). Fassung 2 gilt nur für Neukunden ab Annahme (Kommentar `legal-texts.ts:88` ff.). Bestandskunden wurden nur per Banner informiert (Entscheidung Ole 24.11.: keine Mail). AWS Bedrock lief schon vor der Mitteilung (KW 48 F12).
- **Norm:** Art. 28 Abs. 2 S. 2 DSGVO: Information über jede beabsichtigte Änderung mit Möglichkeit zum Einspruch [LDH, Volltext 18.11.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). Textform nach § 126b BGB verlangt eine Erklärung auf einem dauerhaften Datenträger; ein Banner auf einer Webseite ist das nach meinem Kenntnisstand regelmäßig nicht (ohne Fundstelle, Abfrage § 126b BGB und EuGH C-49/11 vom Limit gestoppt).
- **Risiko: mittel.** Die Mitteilung kann gegenüber Bestandskunden als nicht vertragsgemäß gelten; dann fehlt die Genehmigung für AWS, und die 14 Tage laufen nicht.
- **Änderung (ohne „Kunden anschreiben“ im Sinne einer Kampagne):** Beim ersten Anzeigen des Banners bzw. beim Klick auf „Verstanden“ automatisch eine E-Mail mit demselben Wortlaut an den Inhaber senden (Servicemail, Textform). Alternativ nur in der nächsten Rechnungsmail einen Absatz anhängen. Entscheidung Ole (E3 unten).
- **Kundensichtbar:** ja (Vermittler). Rechtlich minimale Fassung der Mail: Betreff „Neuer Unterauftragsverarbeiter und Anzeigenlernen“, Text: Wortlaut der Detailseite Punkte 1 bis 4 (`datennutzung.ts:47` bis `:57`) plus „Widerspruch innerhalb von 14 Tagen ab dieser Mail über Einstellungen, KI-Hilfe und Anzeigenlernen oder per Antwort auf diese Mail.“

### G6 Einwilligung aus von Hand angelegten Meta-Formularen (gering bis mittel)

- **Was:** Commit 42b64647: Liest die App bei einem unbekannten Formular einen Hinweistext ohne Häkchen mit „Klick auf Senden“, gilt das als Einwilligung; alle bisherigen Leads dieses Formulars bekommen rückwirkend `waConsent: "ja"` (`src/lib/einwilligung-knopf-server.ts:16` bis `:26`; Erkennung `src/lib/einwilligung-leadformular.ts:70` bis `:77`). Geprüft wird nur Titel bzw. „Klick auf Senden“, nicht, ob der Text WhatsApp, den Vermittler oder die Erstinformation nennt. Gespeichert wird als Textversion trotzdem `2026-11-22b-knopf`.
- **Norm:** § 7 Abs. 2 Nr. 2 UWG [LDH, 24.11.]; Art. 7 Abs. 1 DSGVO (Nachweis) [LDH, 18.11.]. Positiv: Der tatsächliche Wortlaut wird mitgespeichert, und Meta-Formulare lassen sich nach Veröffentlichung nach meinem Kenntnisstand nicht mehr ändern (ohne Fundstelle), der Text galt also auch für die älteren Leads.
- **Änderung:** `waConsent: "ja"` nur, wenn der gelesene Text „WhatsApp“ und den Namen bzw. die Firma des Vermittlers enthält; sonst wie bisher „keine Einwilligung gespeichert“ mit Hinweis an Admin. Als Textversion `…-knopf-fremd` statt der eigenen Version speichern.
- **Kundensichtbar:** nein.

### G7 SMS ausgeweitet, Formulartext ohne „SMS“ (gering)

- **Was:** Erst-SMS bei „kein WhatsApp“ jetzt auch ohne E-Mail-Adresse und mit Nachholen im Cron (Commit 29c202ec), dazu SMS-Ersatz für Terminerinnerungen (d31c7862, `src/lib/sms/termin-erinnerung*.ts`). Der Formulartext sagt weiter „per WhatsApp, E-Mail oder Telefon“ (`src/lib/einwilligung-leadformular.ts:84`). Die Empfehlung vom 22.11. („SMS“ aufnehmen) ist nicht umgesetzt.
- **Norm:** § 7 Abs. 2 Nr. 2 UWG [LDH]: SMS ist elektronische Post. Tragend bleibt, dass die SMS nur die eigene Anfrage bzw. den gebuchten Termin betrifft (interne Prüfungen 22.11. und 25.11., vertretbar).
- **Änderung:** Bei der nächsten Fassung des Formulartexts „SMS“ ergänzen, `CONSENT_VERSION` hochzählen.
- **Kundensichtbar:** ja (Leads). Rechtlich minimale Fassung, nur der erste Satz ändert sich: „Ihr Angebot und Ihren Termin erhalten Sie per WhatsApp, SMS, E-Mail oder Telefon.“

### G8 KI-Hinweis nur in der ersten Nachricht (gering, zulässig)

- **Was:** Erinnerung `followup_nudge` v5 ohne „digitaler KI-Assistent“, Hinweis nur in der ersten Nachricht des Chats; Sicherheitsnetz gegen „ich bin ein Mensch“ (Commit 3aed8ade, `docs/recht/2026-11-24-ki-hinweis-erste-nachricht.md`).
- **Norm [LDH, 30.11.]:** Art. 50 Abs. 1 KI-VO: Information, dass man mit einem KI-System interagiert, „unless this is obvious“; Art. 50 Abs. 5: „in a clear and distinguishable manner at the latest at the time of the first interaction or exposure“, barrierefrei. Art. 113: Die Verordnung gilt seit **2.8.2026**; Kapitel IV mit Art. 50 fällt unter keine Ausnahme ([EUR-Lex 32024R1689](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)). Ob der Digital-Omnibus daran etwas ändert, ist nicht geprüft.
- **Bewertung:** Die Regel „spätestens bei der ersten Interaktion“ ist erfüllt. Die Nur-SMS und die SMS-Terminerinnerung sind feste Texte ohne KI-Gespräch; Art. 50 Abs. 1 setzt eine Interaktion voraus, darum vertretbar. Kein Änderungsbedarf.

### G9 Nachhaken nach „Lieber im Termin“ (gering)

- **Was:** Commit aec3829b: Einmal je Termin hakt der Assistent nach: „Ohne Ihren Fahrzeugschein und die letzte Rechnung … kann {Person} im Termin noch keinen Beitrag für Sie rechnen, dann wird meist ein zweiter Termin nötig.“ (`src/lib/vorbereitung/fragen.ts:595` bis `:611`). Gesundheitsfragen zu Personen werden nie gestellt (`src/lib/vorbereitung/sparten.ts:11`).
- **Norm:** § 5 Abs. 1 UWG [LDH] für die Tatsachenbehauptung „meist ein zweiter Termin“; Freiwilligkeit der Policen-Einwilligung (Art. 7 Abs. 4 DSGVO [LDH, 18.11.]), deren Text zusagt, dass der Termin auch ohne Unterlagen stattfindet.
- **Änderung:** „meist ein zweiter Termin nötig“ nur, wenn die Auswertung das trägt; sonst neutral formulieren. Das Nachhaken nie auf die Policen-Bitte für Kranken, BU, Leben ausdehnen.
- **Kundensichtbar:** ja (Leads). Rechtlich minimale Fassung (Sie): „Verstehe! Nur kurz: Mit Fahrzeugschein und letzter Rechnung kann {Person} Ihren Beitrag schon vor dem Termin rechnen. Es sind nur zwei Fotos. Wollen wir das noch schnell machen? Geht aber auch im Termin.“ Für die übrigen Sparten: „Verstehe! Nur kurz: Mit {Angaben} kann {Person} Ihren Beitrag schon vor dem Termin rechnen. {Aufwand} Wollen wir die noch schnell machen? Geht aber auch im Termin.“

### G10 Nachfassen zum Angebot (gering)

- **Was:** Neue Abfolge `offer_status` (Tag 3 WhatsApp „Konnten Sie sich das Angebot … schon anschauen?“, Tag 7 Anruf-Aufgabe, Tag 14 „Möchten Sie es noch in Ruhe prüfen, oder soll ich es schließen?“), keine Nachrichten an Sonn- und Feiertagen (`src/lib/lead-sequences.ts:240` bis `:249`, `:325` ff.; `src/lib/versandruhe.ts`).
- **Norm:** § 7 Abs. 2 Nr. 2 UWG [LDH]; BGH, Urteil vom 10.7.2018 (VI ZR 225/17 nach Datum und Leitsatz) [LDH, 24.11.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE309042018&psml=bsjrsprod.psml)): auch Nachfragen sind Werbung. Gedeckt durch die Einwilligung „zu dieser Anfrage kontaktiert“, weil es um das angefragte Angebot geht. Zwei Nachrichten und eine Anruf-Aufgabe sind verhältnismäßig.
- **Änderung:** keine. Darauf achten, dass die Tag-3-Nachricht kein weiteres Produkt nennt.

### G11 Wochen-Mail mit Zahlen je Mitarbeiter (gering bis mittel)

- **Was:** Commit 700203bc: montags an Inhaber mit Team „Ihr Team diese Woche“ mit Anrufen, Terminen, neuen Leads und fälligen Wiedervorlagen je Person (`src/lib/team-woche.ts:1` ff., `:42`). Im Januar ist „Zahlen je Berater“ geplant (Führungsplan, 90 Tage Nr. 3).
- **Norm:** Beschäftigtendaten (Art. 88 DSGVO, § 26 BDSG): Leistungskontrolle ist dem Arbeitgeber in Grenzen erlaubt, Mitarbeiter müssen informiert sein (Art. 13 DSGVO [LDH, Volltext 18.11.]). Art. 88 und § 26 BDSG nicht mehr über das Tool geprüft (Limit, Queue Nr. 20).
- **Änderung:** In Hilfe bzw. Einstellung einen Satz für den Inhaber: Er muss seine Mitarbeiter über die Auswertung informieren; Baustein für die Mitarbeiterinformation bereitstellen. Bei Teams ab einer Größe mit Betriebsrat Hinweis auf Mitbestimmung (ohne Fundstelle).
- **Kundensichtbar:** ja (Vermittler). Rechtlich minimale Fassung unter dem Schalter: „Die Mail zeigt Zahlen je Person. Bitte informieren Sie Ihr Team darüber.“

### G12 Policen-Formular v2 über den Testkunden hinaus (gering bis mittel)

- **Was:** Commit 051450de: Das Veröffentlichen des Policen-Formulars scheiterte für CL Capital Living alle 30 Minuten an Metas Integritätssperre. Das geht nur, wenn `POLICEN_FLOW=1` und `POLICEN_FLOW_KUNDEN` diesen Kunden enthält oder leer ist (`src/lib/policen/flow/server.ts:2` bis `:3`, `:82` bis `:86`, `:824` ff.). Laut Aufgabenliste wartet „für alle“ noch auf Oles Test (`docs/firma/offene-aufgaben.md:37`). Railway-Variablen nicht eingesehen.
- **Bewertung:** Für die Sach-Sparten unbedenklich, wenn die AVV-Anlage 2 (Auslesen per KI) bei CL Capital Living vorliegt; für Kranken, BU, Leben greift die Freischaltung (A5) und K2. Siehe `docs/recht/policen-whatsapp-gesundheitsdaten.md`, „Prüfung Live-Code 30.11.“.
- **Änderung:** Klären, ob die Pilotliste bewusst erweitert wurde; Anlage 2 bei CL Capital Living nachweisen.

### G13 Kalt-Mail: Belege nachgeholt (wie KW 48)

- **„Re:“-Betreff und erfundenes Zitat (KW 48 F2):** § 6 Abs. 2 DDG [LDH, 30.11.] ([gesetze-im-internet.de, DDG § 6](https://www.gesetze-im-internet.de/ddg/__6.html)): Bei kommerzieller Kommunikation per E-Mail darf in Kopf- und Betreffzeile „weder der Absender noch der kommerzielle Charakter der Nachricht verschleiert oder verheimlicht werden“; das liegt vor, „wenn die Kopf- oder die Betreffzeile absichtlich so gestaltet ist, dass der Empfänger vor Einsichtnahme in den Inhalt … irreführende Informationen über … den kommerziellen Charakter der Nachricht erhält“. Ein „Re:“ ohne Vorkorrespondenz täuscht eine Antwort vor; Absicht liegt bei einem Spintax-Betreff nahe. Risiko unverändert **hoch**; die Pause von „Gemischt“ (Führungsplan) löst es für diese Kampagne, nicht für andere mit demselben Muster. Änderung und Text wie KW 48 F2.
- **Pflichtangaben (KW 48 F7):** § 35a Abs. 1 GmbHG [LDH, 30.11.] ([gesetze-im-internet.de, GmbHG](https://www.gesetze-im-internet.de/gmbhg/)): „Auf allen Geschäftsbriefen gleichviel welcher Form, die an einen bestimmten Empfänger gerichtet werden“, Rechtsform, Sitz, Registergericht, Registernummer und alle Geschäftsführer mit Familiennamen und mindestens einem ausgeschriebenen Vornamen. Die Ausnahme in Abs. 2 gilt nur innerhalb einer bestehenden Geschäftsverbindung mit Vordrucken, also nicht für Kalt-Mails. § 37a HGB betrifft den eingetragenen Kaufmann und ist für die UG nicht einschlägig (ohne Fundstelle). Ob die 60 Instantly-Postfächer und Oles Google-Signatur die Zeile tragen, ist weiter nicht belegt. Text wie KW 48 F7.
- **Impressum auf Versanddomains:** § 5 Abs. 1 DDG [LDH, 30.11.] ([gesetze-im-internet.de, DDG](https://www.gesetze-im-internet.de/ddg/)) gilt für „geschäftsmäßige, in der Regel gegen Entgelt angebotene digitale Dienste“. Reine Versanddomains ohne Webseite brauchen danach kein eigenes Impressum; sobald unter der Domain eine Seite erreichbar ist, ja (eigene Einschätzung).

### G14 Offene KW-48-Funde und kleine Punkte (gering)

- F10 (`src/lib/zahlen-tipps-server.ts`, Schnitt aller Kunden ohne Mindestzahl), F11 (`src/lib/gesundheitsdaten.ts:63` und `:81`, Tier-Leads ohne Filter für die ganze Nachricht) und F18 (`docs/datenschutz.md:28`, „mutmaßliche Einwilligung B2B“) sind unverändert.
- `docs/datenschutz.md:28` (Verarbeitungsverzeichnis, Vertrieb): Empfänger nennen Anthropic nicht, obwohl der Vertrieb Claude direkt nutzt (Antwortvorschlag aus dem Verlauf, Commit 806af925, `src/lib/vertrieb/mail-vorschlag.ts`; Abmeldeerkennung). Die Auskunftsvorlage nennt Anthropic richtig (`src/lib/vertrieb/datenschutz-recht.ts:279`). Art. 30 Abs. 1 lit. d DSGVO [LDH, Volltext]: Spalte ergänzen.

### Ohne Befund (geprüft)

- AGB ohne Garantien und AGB je Angebot (f614c061, 34f87a66, ed8b192d, 09e47619): Die Altfassung bleibt für Angebote vor dem 22.11., 19:15 Uhr abrufbar; gefilterte Fassung mit Hash bei der Annahme gespeichert. §§ 305c, 307 BGB [LDH] nicht berührt; die Transparenz steigt.
- Kostenloser Start höchstens 15 Tage, sonst anteilig (f9faa8dd, 3c05883d): Preisregel B2B, im Angebot sichtbar; kein Befund.
- Support-Zugriff auf Chat-Dokumente (471f6bc5, 67350634): Grund, unveränderbares Protokoll, Mitteilung, 15-Minuten-Link, eingehende Dateien in Lead-Chats und Leads aus Personenversicherungen gesperrt. Das deckt auch § 203 StGB nach BGH VIII ZR 53/09 [LDH] (schon der Umstand der Personenversicherung ist geschützt). Grün.
- Chat-Dateien für Vermittler mit 2FA bei Gesundheitsbezug (c9419d20): erfüllt die Zugriffskontrolle aus dem Policen-Gutachten.
- Policen-Satz in der Vortags-Erinnerung: „Wenn Sie mögen, schicken Sie vorab Ihre Policen hier in den Chat …, dann kann sich {Person} schon vorbereiten. Geht aber auch ohne.“ (`src/lib/whatsapp/termin-strecke.ts:258` f.): kein werblicher Zusatz, A8a erfüllt.
- Buchungsseite „Weiter auf WhatsApp“ mit Splittest (e17d9d80, 2dbabc5d): Klick über eigene Route, QR serverseitig; keine Speicherung im Browser gefunden, § 25 TDDDG nicht berührt (Normtext nicht erneut abgefragt).
- BFSG: Buchungsseite und Kundenlink richten sich an Verbraucher; „Dienstleistungen im elektronischen Geschäftsverkehr“ fallen unter § 1 Abs. 3 Nr. 5 BFSG [LDH, 30.11.] ([gesetze-im-internet.de, BFSG](https://www.gesetze-im-internet.de/bfsg/)), Kleinstunternehmen, die Dienstleistungen erbringen, sind nach § 3 Abs. 3 BFSG ausgenommen ([§ 3](https://www.gesetze-im-internet.de/bfsg/__3.html)). Die meisten Vermittler sind Kleinstunternehmen; Agenturen wie Deibel oder CL Capital Living vielleicht nicht. Die Kontrast- und Schriftgrößen-Korrekturen der Woche (55b2a32f, 4e67f2b3) gehen in die richtige Richtung. Anforderungen nach § 19 BFSGV ([gesetze-im-internet.de, BFSGV § 19](https://www.gesetze-im-internet.de/bfsgv/__19.html)) für die Buchungsseite bei der nächsten Gelegenheit prüfen.
- Face ID in der App (21b0ccc1): Biometrie bleibt auf dem Gerät, keine Verarbeitung durch performancegrowth (ohne Fundstelle).
- Tarifkatalog (daa27623): Tarifmerkmale aus öffentlichen Quellen; keine Rechtsfrage mit Änderungsbedarf.
- Paketbündel und § 7a VVG [LDH, 30.11.] ([gesetze-im-internet.de, VVG](https://www.gesetze-im-internet.de/vvg_2008/)): Abs. 1 betrifft Versicherung plus Nebenprodukt, das keine Versicherung ist; Bündel mehrerer Versicherungen (Privatschutz) fällt nicht darunter. Abs. 2 (Paket mit anderer Deckung als beim Einzelkauf) richtet sich an den Versicherer. Für die Beratungspräsentation kein Änderungsbedarf.

---

## Ole muss entscheiden

| Nr | Thema | Vorschlag |
|---|---|---|
| E1 | Abmahnungen und Auskunft (G1) | **Heute** Art.-15-Auskunft senden. Unterlassung bis 11.12. nur modifiziert und eng; Sperre deckungsgleich mit der Erklärung (eigene Agentur-Domain sperren, Konzerndomain nicht). Bei Kanzlei, Mitbewerber oder Verband: Anwältin. |
| E2 | Kalt-Mail-Beschluss (G1, G13) | Beschluss vom 19.11. „skalieren“ durch „halten, ERGO/AXA/DVAG/Gemischt pausieren“ ersetzen (Führungsplan Nr. 2): **ja**. Zusätzlich bis 11.12. kein „Re:“-Betreff in keiner Sequenz. |
| E3 | AWS-Mitteilung in Textform (G5) | Automatische Servicemail mit dem Banner-Wortlaut an Inhaber bei erster Anzeige bzw. „Verstanden“. Das ist eine Pflichtmitteilung, keine Werbung. Wenn weiter keine Mail: Restrisiko bewusst tragen und im Entscheidungslog vermerken. |
| E4 | Anzeigenlernen (G3, G4) | Banner-Text nach G4 austauschen; Quelle erst nach Information und 14 Tagen; „Nur Betreuung“ und PPL mit Kampagnen entweder informieren oder ausschließen. Deibel nur mit Zustimmung (NDA). |
| E5 | Kfz-Anzeige (G2) | Heute abend abschalten. |
| E6 | Formulartext mit „SMS“ (G7) | Bei der nächsten Formularrunde aufnehmen. Kostet keine Conversion, ein Wort. |
| E7 | Policen v2 (G12) | Bestätigen, ob CL Capital Living bewusst im Pilot ist; Anlage 2 vorher. |

## Für später an die Anwältin

1. Abmahnungen: Reichweite der modifizierten Unterlassungserklärung (Adresse, Person, Unternehmen), Höhe einer angemessenen Vertragsstrafe nach Hamburger Brauch, Risiko bei mehreren Abmahnern aus demselben Konzern (G1).
2. Banner mit Widerspruch als Vertragsänderung im B2B (Anzeigenlernen, AWS): Reicht Schweigen nach Mitteilung, und ist ein Banner Textform im Sinne der alten AVV (G4, G5)?
3. `vorlagenVon`: Rechteketten bei Fotografenbildern der Kunden, § 23 UrhG bei stark ähnlichen Gestaltungen trotz Bildidee-Kategorien (G3, Benchmark-Entwurf).
4. Restfragen Policen (unverändert, siehe Policen-Gutachten, Abschnitt „Für die Anwältin“).
5. Benchmark-Weisungsmodell und EDSA-Leitlinien 07/2020 (Text im Tool unlesbar).
6. Leistungsdaten je Mitarbeiter in Team-Mails (G11): Grenzen nach Art. 88 DSGVO und § 26 BDSG, Mitbestimmung.

## Stand der Queue

Siehe `docs/recht/legal-data-hunter-queue.md` (aktualisiert 30.11.2026). Neu belegt: Nr. 7 (BFSG §§ 1, 3, BFSGV § 19), Nr. 8 (Art. 50 und Art. 113 KI-VO), Nr. 14 (§ 6 DDG), Nr. 17 (§ 35a GmbHG), Rest von Nr. 11 (§§ 23, 44b UrhG, § 22 KUG), Nr. 9 teilweise (§ 7a VVG). EDSA 05/2020 und 07/2020 gefunden, Text unlesbar. Neu aufgenommen: Nr. 18 bis 22 (Textform, Abmahnung/Vertragsstrafe, Beschäftigtendaten, Erstinformation bei SMS, EDSA-Texte). Nächster Lauf nach 2026-12-01T05:46 UTC.

## Fundstellen [LDH], Lauf 30.11.2026

- [GmbHG § 35a](https://www.gesetze-im-internet.de/gmbhg/) (Quelle DE/BGBl, BJNR004770892#sec=35a)
- [DDG § 6](https://www.gesetze-im-internet.de/ddg/__6.html), [DDG § 5](https://www.gesetze-im-internet.de/ddg/) (BJNR0950B0024)
- [UrhG §§ 23, 44b](https://www.gesetze-im-internet.de/urhg/) (BJNR012730965)
- [KUG § 22](https://www.gesetze-im-internet.de/kunsturhg/__22.html)
- [BFSG §§ 1, 3](https://www.gesetze-im-internet.de/bfsg/), [BFSG § 3](https://www.gesetze-im-internet.de/bfsg/__3.html), [BFSGV § 19](https://www.gesetze-im-internet.de/bfsgv/__19.html)
- [VVG § 7a](https://www.gesetze-im-internet.de/vvg_2008/)
- [VO (EU) 2024/1689, Art. 50 und Art. 113](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)
- [EDSA-Leitlinien 05/2020 (Einwilligung)](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_en) und [EDSA-Leitlinien 07/2020 (Verantwortlicher, Auftragsverarbeiter)](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-072020-concepts-controller-and-processor-gdpr_en): gefunden, gespeicherter Text unlesbar, Inhalt nicht über das Tool geprüft.
- Aus früheren Läufen weiter genutzt: UWG §§ 5, 5a, 7, BGB §§ 305c, 307, 310, GeschGehG §§ 2, 4, DSGVO-Volltext, BGH VIII ZR 53/09, BGH 10.7.2018, BGH 14.3.2017, OLG Dresden 4 U 168/24 (Links in `docs/recht/rechtspruefung-2026-11-23.md`).
