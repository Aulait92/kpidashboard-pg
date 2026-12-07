# Rechtsprüfung KW 50 (Stand 07.12.2026, Prüfzeitraum 29.11. bis 07.12.2026)

Vorprüfung, keine Rechtsberatung. Bis Budget für eine Anwältin da ist, ist diese Prüfung maßgeblich (Entscheidung Ole 18.11.2026).
Geprüft: pgmain Live (`origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 99bb8c03 vom 04.12.2026, 14:23 UTC), 46 Commits ohne Merges seit 31fe3ff3 (Stand der KW-49-Prüfung), 236 Dateien. Staging `origin/claude/whatsapp-crm` steht einen Commit weiter (e7b67a98, Tarifkatalog-Quellprüfung, ohne Rechtsbezug) und enthält alle Live-Commits. Dazu die neuen Notizen auf dem Live-Branch (`docs/recht/2026-12-01-ppl-pipedrive-einwilligung.md`, `docs/recht/2026-11-24-antwortvorschlaege.md`, `docs/plaene/2026-12-01-ppl-pipedrive.md`, `docs/pay-per-lead.md`), die Vertriebsunterlagen (`docs/unterlagen`) und die Teamstart-Präsentation Signal Iduna. Meta-Anzeigen, Instantly, Railway-Variablen und Pipedrive wurden nicht selbst eingesehen.

**Kennzeichnung.** [LDH] = Fundstelle aus Legal Data Hunter (Lauf 07.12.2026 oder, wo vermerkt, frühere Läufe). „Ohne Fundstelle“ = eigene Einschätzung. Links nur aus Tool-Ergebnissen.

**LDH-Status.** Der erste Abruf heute Morgen lief ins Tageslimit (Antwort des Tools: limit_type „day“, Plan „free“, Upgrade https://legaldatahunter.com/pricing, resets_at 2026-12-07T06:07:00+00:00). Nach dem Reset liefen 19 Abfragen erfolgreich. Nicht im Bestand (resolve_reference „no_document“): § 26 BDSG, § 25 TDDDG; § 15 VersVermV und § 4 UStG über Suche bzw. get_document gefunden. EDSA-Leitlinien 07/2020 per Suche erneut nicht gefunden (nur Eurojust-Treffer).

**Auftrag vom 30.11.** Nicht an PG gegangen und im Code nicht umgesetzt: G3, G4, G6, G7, G9, G11, G14 (Dateien seit 30.11. unverändert), G5 und G12 offen. Übernommen in `docs/recht/auftrag-pg-2026-12-07.md` (A12 bis A19, B4, B5).

**Neu belegt zu den offenen Punkten vom 30.11. [LDH, 07.12.]:** G5: Ein Banner oder eine Seite im Kundenbereich ist keine Textform; § 126b BGB verlangt eine an den Empfänger persönlich gerichtete Erklärung auf einem dauerhaften Datenträger, der sie unverändert wiedergibt ([BGB](https://www.gesetze-im-internet.de/bgb/)); ein Hyperlink auf der eigenen Website reicht nach EuGH C-49/11 Content Services nicht ([EUR-Lex 62011CJ0049](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62011CJ0049)). Also Mitteilung per E-Mail (B4). G1: § 13a Abs. 2 UWG schließt bei erstmaliger Abmahnung durch Mitbewerber wegen Verstößen nach § 13 Abs. 4 und weniger als 100 Mitarbeitern eine Vertragsstrafe aus, Abs. 3 deckelt bei unerheblicher Beeinträchtigung auf 1.000 € ([UWG](https://www.gesetze-im-internet.de/uwg_2004/)); vor jeder Unterwerfung prüfen, ob die Abmahnung von einem Mitbewerber kommt (B5). G11: Art. 88 Abs. 2 DSGVO verlangt bei Beschäftigtendaten Transparenz und Schutz bei Überwachungssystemen am Arbeitsplatz ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); § 26 BDSG ist in LDH nicht im Bestand.

---

## Kurzüberblick

| Nr | Fund | Risiko |
|---|---|---|
| H1 | Pay-per-Lead Katze an Marco Rutsch (Pipedrive) und CL: Einwilligungstext nennt weder Empfänger noch Kanal | mittel |
| H2 | Pipedrive-Zugang: Webhook auf alle Deals, Abgleich liest alle Deals einer Stufe beim Käufer | gering bis mittel |
| H3 | Team „Mir zuteilen“: fremde Leads standardmäßig übernehmbar (voller Zugriff inkl. Gesundheitsangaben); Berater lösen Platzkosten aus | gering bis mittel |
| H4 | „Anzeige hinzufügen“ mit „Mit KI füllen“: KI-Texte und KI-Bilder in Werbung, „Vergleich“ bei Vertretern | gering bis mittel |
| H5 | Kfz-Anzeigen zur Beitragserhöhung: Winkel „Wechselfrist“, „günstiger“ | gering bis mittel |
| H6 | Angebotsmail vor Versand frei bearbeitbar | gering |
| H7 | Videolink mit Google Meet oder Microsoft Teams im Vertrieb | gering |
| H8 | Bankverbindung auf Rechnungen, „Erneut abbuchen“ storniert die alte Rechnung still | gering bis mittel |
| H9 | Leads steuerfrei nach § 4 Nr. 11 UStG nur mit geprüfter Registernummer | wie 19.11. (gelb) |
| H10 | Maklervollmacht per WhatsApp mit Beraternamen statt Firma | gering |
| H11 | Eigene Signatur ersetzt die Standardsignatur auch ohne Postfach | gering |
| H12 | Erstinformation entfällt für Kunden, die Leads nur in Pipedrive bekommen | ohne Befund |
| H13 | Vertriebsunterlagen: Sprechzettel mit „Garantien“ und „nicht sagen, dass Daten anderer Kunden genutzt werden“ | mittel (selbst korrigiert) |
| H14 | Nachfassen im Vertrieb: jede Antwort macht einen Kaltkontakt „warm“ | gering |

---

## Funde im Einzelnen

### H1 Pay-per-Lead Katze: Einwilligung ohne Empfänger und Kanal (mittel)

- **Was:** Seit 01.12. gehen Leads aus dem Meta-Formular „Pfotenschutz“ in den PPL-Pool (`LeadSource.pplPool`, `src/lib/lead-intake.ts:192` ff., `src/lib/ppl/meta-formular.ts`) und von dort in das Pipedrive von Marco Rutsch (Katzen bis 4 Jahre, 8 € je Lead) bzw. kostenlos an CL Capital Living (über 4 Jahre). Der Einwilligungstext lautet: „Ich willige ein, dass ein spezialisierter Katzenversicherungs-Experte mich kontaktieren und mir meine persönlichen Angebote zeigen darf. Dafür dürfen meine Angaben an den Berater weitergegeben werden. (Jederzeit widerrufbar.)“ (`docs/recht/2026-12-01-ppl-pipedrive-einwilligung.md`). Kein Empfänger, keine Partnerliste, kein Kanal, kein Verantwortlicher. Die App setzt richtig `waConsent = "nein"` und schreibt Pipedrive-Leads nie selbst an; Marco und CL rufen aber an.
- **Rolle:** performancegrowth ist für das Formular Verantwortlicher und **übermittelt** an Marco bzw. CL als eigene Verantwortliche (sie entscheiden selbst über Kontakt und Beratung). Keine Auftragsverarbeitung; Pipedrive ist Auftragsverarbeiter von Marco. Rechtsgrundlage der Weitergabe: Einwilligung (Art. 6 Abs. 1 lit. a DSGVO) oder vorvertragliche Maßnahme auf Anfrage (lit. b); für den Anruf beim Verbraucher braucht Marco eine vorherige ausdrückliche Einwilligung nach § 7 Abs. 2 Nr. 1 UWG.
- **Norm:** § 7 Abs. 2 Nr. 1 UWG [LDH, 24.11.] ([UWG](https://www.gesetze-im-internet.de/uwg_2004/)); BGH, Urteil vom 25.10.2012, I ZR 169/10 „Einwilligung in Werbeanrufe II“ [LDH] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml)), Leitsatz 3: wirksam nur in Kenntnis der Sachlage und für den konkreten Fall; der Verbraucher muss wissen, „auf welche Art von Werbemaßnahmen und auf welche Unternehmen sich seine Einwilligung bezieht“; BGH, Urteil vom 28.5.2020, I ZR 7/16 „Cookie-Einwilligung II“ [LDH] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml)), Leitsatz 1: ohne Kenntnis der Partnerliste keine Einwilligung für den konkreten Fall. Eine Einwilligung kann mehrere Kanäle erfassen (BGH 1.2.2018 [LDH, nur Auszug], [rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300312018&psml=bsjrsprod.psml)). Art. 6 Abs. 1 lit. a, Art. 7, Art. 13 Abs. 1 lit. e DSGVO [LDH, 18.11.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko: mittel.** Ohne erkennbaren Empfänger ist die Einwilligung nicht „für den bestimmten Fall“ und nicht informiert; Anrufe von Marco und CL sind dann unzulässige Werbeanrufe, performancegrowth hat sie mit veranlasst und liefert den Nachweis („Einwilligung“ als Notiz am Deal), der die Lücke nicht schließt. Die Information über Empfänger (Art. 13 Abs. 1 lit. e) fehlt im Formular.
- **Änderung:** Neues Formular mit Partnerliste und Kanälen (Auftrag A1, Text nach dem Muster des PKV-Funnels `src/lib/funnel/pkv-beitrag-texte.ts:210` ff.); bis dahin Entscheidung Ole (B3).
- **Kundensichtbar:** ja (Leads). Texte in A1.

### H2 Pipedrive-Zugang über den Bedarf hinaus (gering bis mittel)

- **Was:** Beim Verbinden legt die App im Pipedrive des Käufers einen Webhook „deal updated“ für **alle** Deals an (`src/lib/ppl/pipedrive.ts:113`). Der stündliche Abgleich liest **alle** Deals der Stufe „Reklamation“ (`:418`), also auch Deals, die nicht von uns stammen. Verwendet werden nur IDs eigener Deals; gespeichert wird nichts Fremdes (`webhookEingang`, `:390` bis `:407`). Der API-Token gibt performancegrowth Vollzugriff auf das CRM des Käufers.
- **Norm:** Art. 5 Abs. 1 lit. c (Datenminimierung), Art. 25 Abs. 1, Art. 28 Abs. 1 DSGVO [LDH, Volltext 18.11.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). Wer im Auftrag des Käufers Daten in dessen CRM verarbeitet, ist insoweit dessen Auftragsverarbeiter (Art. 28 Abs. 3); das Lesen fremder Deals ist dafür nicht nötig (eigene Einschätzung).
- **Risiko: gering bis mittel.** Kein Schaden bisher, aber unnötiger Zugriff auf Kundendaten eines Dritten ohne Vertrag.
- **Änderung:** Abgleich nur über eigene Deal-IDs, Zweck auf der Karte nennen (A2); Vertragsabsatz für Käufer (B6).
- **Kundensichtbar:** ja (Vermittler), ein Satz auf der Pipedrive-Karte (A2).

### H3 Team: „Mir zuteilen“ und Zuteilung nach Uhrzeit (gering bis mittel)

- **Was:** Seit 01.12. teilen sich Berater Leads selbst zu (`src/lib/lead-ziehen.ts`, `src/lib/lead-ziehen-server.ts`). Standard: an; Leads anderer Berater „Nach Rückfrage übernehmen“ (`lead-ziehen.ts:11`, `ZIEH_STANDARD`). Die Liste zeigt nur Name, Produkt und Datum (`lead-ziehen-server.ts:96`), nach der Übernahme hat der neue Berater aber vollen Zugriff, auch auf Chat-Dokumente und Policen (Berechtigung „Inhaber, zugewiesener Berater“, Commit a224be19). Zuteilung nach Uhrzeit und Wochentag (Commit 69646383): ohne Rechtsfrage.
- **Kosten:** „Durch das Übernehmen zählen Sie heute als weiterer aktiver Verkäufer Ihrer Agentur ({Preis} im Monat, tagesgenau abgerechnet).“ (`lead-ziehen.ts:51`). Ein Mitarbeiter des Kunden löst Kosten aus, die der Kunde trägt.
- **Norm:** Art. 25 Abs. 2 DSGVO (Voreinstellung: nur die für den Zweck erforderlichen Daten, nicht einer unbestimmten Zahl von Personen zugänglich) und Art. 32 Abs. 4 [LDH, Art. 25 Abs. 2 im Wortlaut 07.12.: standardmäßig nur die erforderlichen Daten, auch bezogen auf ihre Zugänglichkeit; personenbezogene Daten werden „by default“ nicht ohne Eingreifen der Person einer unbestimmten Zahl von Personen zugänglich gemacht] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). Für Personenversicherungen § 203 StGB: Schon der Umstand der Personenversicherung ist geschützt (BGH VIII ZR 53/09 [LDH, 24.11.], [rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302852010&psml=bsjrsprod.psml)); Kollegen im Betrieb sind als Gehilfen grundsätzlich einbezogen, der Zugriff sollte aber an den Bedarf gebunden bleiben (ohne Fundstelle). Kosten: Vertretung im Kundenbereich, § 307 BGB (ohne Fundstelle für die Vertretungsfrage).
- **Risiko: gering bis mittel** (Gesundheitssparten), sonst gering.
- **Änderung:** Hinweis in der Einstellung (A3); Standard für fremde Leads und Kostenfrage durch Ole (B1, B2).
- **Policen-Bezug:** siehe Abschnitt Policen, neuer Punkt P1.

### H4 „Anzeige hinzufügen“ mit „Mit KI füllen“ (gering bis mittel)

- **Was:** Admin-Funktion (Commits 4fba5923, aac6eef6, 8fe996a7, 9e7d11af): Ein Claude-Aufruf schreibt 4 Anzeigentexte und 3 Creatives zu einer laufenden Anzeige des Kunden (`src/lib/kampagnen/anzeige-ki.ts`, `anzeige-ki-server.ts`). Gute Leitplanken: keine Garantie, keine Preise, Prozente oder Ersparnis-Beträge, keine Superlative, keine Unterstellungen, keine erfundene Dringlichkeit, Vertreter vergleicht „nicht alle Anbieter“ (`anzeige-ki.ts:154` bis `:165`), Prüfung der Antwort (`:273` ff.), Anlage nur **pausiert**, aktiv erst auf Klick (`anzeige-hinzufuegen-server.ts:2`), nur Vorlagen aus dem eigenen Werbekonto (`anzeige-ki-server.ts`, „Vorlage gehört nicht zum Werbekonto des Kunden“), Kontext ohne Fremdvorlagen (`loadCampaignContext(…, { vorlagen: false })`). Bilder: Stockfoto (Pexels), Rückfall KI-Bild nach „Bild-Brief“.
- **Lücken:** Standardtexte und Themen nutzen „vergleichen“ auch für Vertreter: „Kfz-Beitrag gestiegen, jetzt vergleichen“ (`anzeige-ki.ts:56`), „Persönlicher Vergleich“, „Tarif vergleichen lassen“ (`anzeige-creative.ts:105`, `:106`), Tier-Vorlage „Tarif vom Makler verglichen“, „Kostenfrei vergleichen“ (`:99`, `:102`). Henrik Lohmann ist Allianz-Vertreter.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG (Angaben über Eigenschaften und Befähigung des Unternehmers) [LDH, 24.11.] ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)). KI-VO: Art. 50 Abs. 2 VO (EU) 2024/1689 [LDH, 07.12.] ([EUR-Lex 32024R1689](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)): Anbieter von KI-Systemen, die synthetische Bild- oder Textinhalte erzeugen, müssen die Ausgaben maschinenlesbar kennzeichnen; Ausnahme bei bloßer Hilfsfunktion für Standardbearbeitung. Die Pflicht trifft den Anbieter des Modells; als Betreiber hat performancegrowth bei Bildern keine eigene Pflicht nach Abs. 4 (kein Deepfake), Metas Richtlinie zu KI-Inhalten verlangt aber die Kennzeichnung (ohne Fundstelle). Gilt ab 2.8.2026.
- **Risiko: gering bis mittel.**
- **Änderung:** A4 (Vertreter „prüfen lassen“, Prüfregeln), A5 (KI-Bild kennzeichnen).
- **Kundensichtbar:** ja (Leads, Anzeigen). Texte in A4.

### H5 Kfz-Anzeigen zur Beitragserhöhung (gering bis mittel)

- **Was:** Neue Kfz-Vorlagen (`anzeige-creative.ts:104` ff.): „Beitragserhöhung bekommen?“ mit einem nachgebildeten Schreiben „Beitragsanpassung Kfz-Versicherung“ und „Neuer Beitrag ab 1. Januar“ (ohne Logo, ohne Versicherer). Prompt erlaubt Fristen nur, „wenn sie allgemein gelten (z. B. Sonderkündigung nach Beitragserhöhung)“, der Blickwinkel heißt aber weiter „Wechselfrist bzw. Sonderkündigung“ (`anzeige-ki.ts:130`). „günstiger“ ist erlaubt (nur „günstigste“ wird abgelehnt). Die Recherche nennt CHECK24 „Nur bis 30.11.“ als Vorbild (`docs/recherche/2026-12-01-kfz-creatives.md`).
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1 (Verfügbarkeit, Zeitpunkt) und Nr. 2 (Preis, besonderer Preisvorteil) UWG [LDH, 24.11.]; Blickfang muss für sich zutreffen (BGH „All Net Flat“ [LDH, 24.11.], [rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE318052015&psml=bsjrsprod.psml)). Die Sonderkündigung nach Beitragserhöhung trifft nur Kunden mit Erhöhung; als Frage („Beitragserhöhung bekommen?“) richtig adressiert (ohne Fundstelle zu § 40 VVG, nicht abgefragt).
- **Bewertung:** Das nachgebildete Schreiben ist ohne Versicherer-Logo keine Verwechslungsgefahr. Eine Aussage „günstigerer Preis“ ohne Bedingung wäre ein unbelegter Preisvorteil. Nach dem 30.11. ist jede „Wechselfrist“ unwahr (wie G2).
- **Änderung:** A4 Nr. 2 und 3; laufende Anzeigen prüft Ole (B3).
- **Kundensichtbar:** ja (Leads).

### H6 Angebotsmail vor Versand bearbeitbar (gering)

- **Was:** Commit 25d65106: Betreff, Anrede, Einleitung und ein Zusatz sind frei änderbar; Fußzeile mit Firma, Anschrift, Geschäftsführer und Register (`src/lib/email.ts:165` bis `:194`), Knopf, „Das Angebot gilt bis …“ und AGB-Link bleiben fest; Gedankenstriche werden entfernt.
- **Norm:** § 35a GmbHG [LDH, 30.11.] ([GmbHG](https://www.gesetze-im-internet.de/gmbhg/)): erfüllt, da die Fußzeile fest bleibt. § 5 Abs. 1 UWG [LDH] für Zusagen im freien Text; eine Zusage in der Mail kann als Individualabrede den AGB vorgehen (§ 305b BGB, ohne Fundstelle).
- **Risiko: gering.**
- **Änderung:** Warnung bei „Garantie“ und Leistungszusagen im freien Text (A6).

### H7 Videolink mit Google Meet oder Microsoft Teams (gering)

- **Was:** Commit 969f7eef: Im Vertrieb kann Ole beim Termin Teams statt Meet wählen; Teams-Meeting über Microsoft Graph (`src/lib/vertrieb/teams-meeting.ts`, `videolink.ts`). Google und Microsoft verarbeiten damit Name und E-Mail der Vermittler als Auftragsverarbeiter von performancegrowth (Vertrieb). Die Auskunftsvorlage nennt bei Terminen nur „Calendly bzw. Ihr Kalenderanbieter“ (`src/lib/vertrieb/datenschutz-recht.ts:206`), das Verarbeitungsverzeichnis Vertrieb nennt weder Google noch Microsoft noch Anthropic (`docs/datenschutz.md:28`, siehe G14). Für Kunden (Anlage 2) sind Google und Microsoft schon gelistet (`src/lib/legal-texts.ts:930`), das betrifft aber den Kalender des Vermittlers, nicht unseren Vertrieb.
- **Norm:** Art. 13 Abs. 1 lit. e, Art. 15 Abs. 1 lit. c, Art. 28, Art. 30 Abs. 1 lit. d DSGVO [LDH, Volltext 18.11.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); Drittland Art. 44 ff. (Microsoft und Google über das EU-US Data Privacy Framework bzw. Standardvertragsklauseln, ohne Fundstelle zum Zertifizierungsstand).
- **Risiko: gering.** Neue Unterauftragnehmer im eigenen Vertrieb, keine Kundendaten. Eine unvollständige Auskunft wäre aber ein eigener Verstoß (vgl. G1).
- **Änderung:** A7. Prüfen, ob für Microsoft 365 und Google Workspace die AV-Verträge (Online-Bedingungen) im Konto akzeptiert sind (Ole).

### H8 Bankverbindung und „Erneut abbuchen“ (gering bis mittel)

- **Was:** Commits 087849e0, 2797ae6d: Mit `PG_BANK_IBAN` steht die Bankverbindung im Fuß jeder Bestellrechnung (`src/lib/ppl/zahlung-alternativ.ts:50` ff., `src/lib/billing.ts:1374`); nach fehlgeschlagener Abbuchung Karte oder Überweisung. „Erneut abbuchen“ storniert die offene Stripe-Rechnung (`voidInvoice`, `src/lib/ppl/orders.ts:86` bis `:94`) und stellt eine neue mit neuer Nummer aus. Der Kunde erfährt davon nichts; die erste Rechnung hatte er schon per Mail (Zahlungshinweis mit Rechnungsnummer).
- **Norm:** § 14c Abs. 1 UStG [LDH, 07.12.] ([§ 14c](https://www.gesetze-im-internet.de/ustg_1980/__14c.html)): Wer in einer Rechnung einen höheren Steuerbetrag ausweist, als er schuldet, schuldet auch den Mehrbetrag; Berichtigung gegenüber dem Leistungsempfänger nach § 17 Abs. 1. Zwei Rechnungen über dieselbe Leistung mit 19 % bergen dieses Risiko, solange die erste dem Kunden gegenüber nicht erkennbar storniert ist. §§ 14, 14a UStG (Pflichtangaben) ohne neue Fundstelle.
- **Bewertung:** Die Bankverbindung ist keine Pflichtangabe, schadet nicht. Pflichtangaben stehen über Stripe und `invoice-footer` (Steuerbefreiungshinweis „Steuerfreie Leistung nach § 4 Nr. 11 UStG“, `src/lib/ppl/steuer.ts:23`, je Position und im Fuß). Risiko liegt bei 19 %-Rechnungen: Zwei Rechnungen für dieselbe Leistung, die erste nicht erkennbar storniert.
- **Risiko: gering bis mittel.**
- **Änderung:** Storno-Mitteilung (A8).

### H9 § 4 Nr. 11 UStG nur mit geprüfter Registernummer (wie 19.11.)

- **Was:** Registernummer ist Pflichtfeld bei der Annahme eines Angebots mit erster Woche (`src/lib/offers.ts`, `erste-woche-shared.ts`); Steuerfreiheit erst nach Prüfung durch einen Menschen (`effektiveSteuer`, `src/lib/ppl/steuer.ts`); AGB-Absatz „Umsatzsteuer auf Leads“ mit Nachberechnung (`src/lib/legal-texts.ts:197`). Bestellmaske: „Umsatzsteuerfrei nach Registerprüfung (sonst 19 %).“ Angebotsdokument: nur „umsatzsteuerfrei für geprüfte Vermittler“ (`src/components/offer-document.tsx:305`).
- **Norm:** § 4 Nr. 11 UStG [LDH, 07.12.] ([UStG](https://www.gesetze-im-internet.de/ustg_1980/)): steuerfrei sind „die Umsätze aus der Tätigkeit als Bausparkassenvertreter, Versicherungsvertreter und Versicherungsmakler“. Ob der Leadverkauf an Vermittler darunter fällt, bleibt Gegenstand der internen Prüfung vom 19.11.; § 14c UStG [LDH, 07.12.] für den Fall des Steuerausweises bei steuerfreier Leistung.
- **Bewertung:** Umsetzung entspricht der internen Prüfung vom 19.11. (`docs/recht/ust-leadverkauf-2026-11-19.md`, Ampel GELB). Offen bleibt die verbindliche Auskunft beim Finanzamt (Steuerberater).
- **Änderung:** Zusatz im Angebotsdokument (A9).

### H10 Maklervollmacht per WhatsApp mit Beraternamen (gering)

- **Was:** Vorlage v6 (Commit de303bbf): „damit {{2}} Ihre bestehenden Verträge übernehmen und für Sie betreuen kann, unterschreiben Sie hier bitte kurz digital die Maklervollmacht“, {{2}} = zuständiger Berater (z. B. „Frau Leinweber“). Bevollmächtigt wird laut Dokument die Maklerfirma (`src/lib/maklervollmacht/texte.ts`, Kommentar „bevollmächtigt wird immer das Maklerunternehmen“). Zustellfehler werden ehrlich angezeigt, Versand per E-Mail als Ausweg: gut.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG [LDH, 24.11.]; § 59 Abs. 3 VVG (Makler ist, wer die Vermittlung gewerbsmäßig übernimmt) [LDH, 30.11.] ([VVG](https://www.gesetze-im-internet.de/vvg_2008/)).
- **Risiko: gering.** Der Lead kann annehmen, die Mitarbeiterin persönlich werde bevollmächtigt.
- **Änderung:** Vorlage v7 mit Firma (A10).

### H11 Eigene Signatur ohne Postfach (gering)

- **Was:** Commit 68cf0f4d: Die eigene Signatur des Beraters ersetzt die Standardsignatur auch beim Versand über Resend; der Link zur Erstinformation wird ergänzt, wenn er fehlt (`src/lib/mail/lead-versand.ts`, `resendSignatur`). Die Standardsignatur enthielt die Angaben aus der Erstinformation.
- **Norm:** § 35a GmbHG [LDH, 30.11.] für Vermittler in GmbH/UG; § 37a Abs. 1 HGB [LDH, 07.12.] ([HGB](https://www.gesetze-im-internet.de/hgb/)) für Einzelkaufleute: auf allen Geschäftsbriefen gleichviel welcher Form an einen bestimmten Empfänger Firma, Rechtsformzusatz, Ort der Handelsniederlassung, Registergericht und Registernummer. Pflicht des Vermittlers; die Erstinformation nach § 15 VersVermV bleibt über den Link erreichbar.
- **Risiko: gering.**
- **Änderung:** Hinweis im Signatur-Editor (A11).

### H12 Erstinformation bei reiner Pipedrive-Lieferung (ohne Befund)

- **Was:** Commit b82386c3: Kunden, deren Bezüge nur nach Pipedrive liefern, bekommen keinen Erstinformations-Hinweis (`src/lib/erstinformation.ts:163` ff.), weil die App diese Leads nie anschreibt.
- **Norm:** § 15 VersVermV [LDH, 07.12.] ([§ 15 VersVermV](https://www.gesetze-im-internet.de/versvermv_2018/__15.html)): „Der Gewerbetreibende hat dem Versicherungsnehmer beim ersten Geschäftskontakt folgende Angaben nach Maßgabe des § 16 Absatz 1 mitzuteilen“: Die Pflicht trifft den Vermittler beim ersten Geschäftskontakt, nicht performancegrowth als Lieferanten. Richtig umgesetzt; im neuen Formulartext (A1) steht der Hinweis „Seine Erstinformation erhalten Sie elektronisch“.

### H13 Vertriebsunterlagen (mittel, selbst korrigiert)

- **Was:** `docs/unterlagen/sprechzettel-vertrieb.md` (Stand 18.11.): Folie 23 „Garantien kurz erklären“, obwohl Garantien seit 26.11. nicht mehr im Angebot stehen; Folie 20 „Nicht sagen, dass Daten anderer Kunden genutzt werden.“, obwohl das gemeinsame Anzeigenlernen gilt und Kunden widersprechen können; Folie 7 „nur Sie sehen die Unterlagen“ (Team und KI sehen sie auch); Folie 21 „Setup nach etwa 1,5 Monaten wieder drin“ als feste Aussage.
- **Norm:** § 5 Abs. 1, § 5a UWG [LDH, 24.11.] ([UWG](https://www.gesetze-im-internet.de/uwg_2004/)); BGH „Werbung mit Garantie“ [LDH, 24.11.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE313212011&psml=bsjrsprod.psml)); § 307 Abs. 1 S. 2 BGB [LDH, 24.11.] ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)).
- **Änderung (erledigt in diesem Commit):** Sprechzettel angepasst: keine Garantie, stattdessen „steht im Angebot“; Anzeigenlernen auf Nachfrage offen erklären; „Sie und Ihr Team“; 1,5 Monate als Beispiel; Allianz-Referenz nur wie belegt. Die PDF/PPTX-Fassungen der Präsentationen (Folie 23 „Ihr Risiko ist klar begrenzt“) habe ich nicht geändert: Folientext prüfen, ob dort Garantien stehen (Ole bzw. Unterlagen-Sitzung).
- **Teamstart Signal Iduna** (`docs/unterlagen/teamstart-signal-iduna/index.html`): „Im ersten Jahr: ≈ 33.800 € Überschuss*“ mit Fußnote (Beispielrechnung auf Basis eines realen Ergebnisses, Annahmen offen, „Ergebnisse können … abweichen“). Zulässig, wenn das reale Ergebnis belegt ist; Beleg (Zahlen des Allianz-Vertreters, Zeitraum) ablegen, die Beweislast für Erfolgsangaben trägt der Werbende (Queue Nr. 2, 15). „Lieferant der Allianz-Zentrale“ in `ueberblick-2-seiten/doc-video.html`: zutreffende Referenz zulässig (Queue Nr. 16 offen).

### H14 Nachfassen im Vertrieb (gering)

- **Was:** `istWarm` (`src/lib/vertrieb/nicht-erreicht.ts:41`) zählt jede eingehende Mail ohne Autoantwort als „warm“; danach sind Nachfass-Mails und WhatsApp nach „Nicht erreicht“ erlaubt. Abmeldungen und „Kein Interesse“ sperren den Kontakt nur, wenn der Antwortvorschlag gesendet bzw. die Antwort eingeordnet wurde. Versandruhe an Sonn- und Feiertagen (`src/lib/versandruhe.ts`) gilt weiter.
- **Norm:** § 7 Abs. 2 Nr. 2 UWG [LDH, 24.11.]; eine Antwort ist keine ausdrückliche Einwilligung in weitere Werbung (ohne Fundstelle).
- **Risiko: gering**, weil Ole vorher angerufen hat (B2B) und die Nachricht sich auf den Kontaktversuch bezieht.
- **Änderung (nur Hinweis, kein Auftrag):** Antworten der Kategorie „Kein Interesse“ oder „Abmeldung“ nicht als warm zählen, auch wenn sie noch nicht bearbeitet sind.

### Ohne Befund (geprüft)

- Zuteilung nach Uhrzeit und Wochentag, Abwesenheit reihum (69646383): reine Organisation.
- Agentur-Kalender über das Konto einer Beraterin (7497af10, 86d6a83c u. a.): Rechte auf die Person begrenzt (`src/lib/calendar/agentur-kalender-recht.ts`).
- Tieralter-Filter, Tagesdeckel, kostenlose Leads (4c332a83): Tiergesundheit ist kein Gesundheitsdatum nach Art. 9 DSGVO; Abrechnung B2B.
- Mehrere Lead-Produkte in der ersten Bestellung (e343ee16): Steuer je Zeile, Summen transparent.
- „Kein Kunde, trotzdem löschen“ (847fccd6): unterstützt Art. 17 DSGVO; gut.
- Danke-Seite mit neuem Vorbereitungsvideo (f2c4cf3b): Einbau weiter über youtube-nocookie (seit 20.11.), nur die Video-ID ist neu. § 25 TDDDG ist in LDH nicht im Bestand; Bewertung wie 24.11. (Queue Nr. 5).
- Signal-Iduna-Agenturseiten als Quelle für Telefonnummern (14ff914a, 186eac52): öffentliche Geschäftsangaben, Herkunft wird in der Auskunft genannt (`datenschutz-recht.ts:225`). Für Anrufe gilt § 7 Abs. 2 Nr. 1 UWG (B2B: mutmaßliche Einwilligung) wie bisher, Kalt-Mail-Risiko wie G1.
- Sicherheitsupdates (minimatch, cross-spawn, glob): gut.

---

## Policen per WhatsApp: Stand A1 bis A9 gegen Live (07.12.)

Code der Policen-Strecke seit 30.11. unverändert (`src/lib/policen`, `src/lib/gesundheitsdaten.ts`, `src/lib/vorbereitung`, `src/lib/whatsapp/termin-strecke.ts` ohne Änderung; Textversionen Chat `2026-11-18.g2`, Formular `2026-11-19.g1`). Ampel **GELB**, Tabelle vom 30.11. gilt weiter: A1 bis A9 im Code erfüllt; offen Anlage 2 bei allen Kunden, Pilotliste v2 (G12), ZDR-Nachweis (K2, Kranken, BU, Leben werden nicht ausgelesen).

Neue Berührungspunkte:
- **P1 (zu A5 und AVV-Ergänzung § 5):** „Mir zuteilen“ macht jeden übernehmenden Berater zum Zuständigen, damit öffnet er Policen und Chat-Dokumente (2FA bleibt Pflicht, a224be19). Bei Gesundheitssparten sollte die Übernahme fremder Leads aus sein (B1).
- **P2:** Unterlagen vom Kunden ohne 2FA führen jetzt zur Einrichtung statt zu einem toten Text (a224be19): stärkt die Zugriffskontrolle, kein Befund.
- Belege: `git diff 31fe3ff3 99bb8c03 --stat` ohne Änderung in den genannten Pfaden; Art. 25 Abs. 2 DSGVO [LDH, 07.12.] wie H3; § 203 StGB [LDH, 24.11.] ([§ 203](https://www.gesetze-im-internet.de/stgb/__203.html)). Ergänzung im Policen-Gutachten, Abschnitt „Prüfung Live-Code 07.12.“.

## Benchmark-Klausel: Stand

Code 07.12.: „Mit KI füllen“ lernt nur aus dem eigenen Werbekonto (Prüfung des Werbekontos in `anzeige-ki-server.ts`, Kontext ohne Vorlagen). Gemeinsames Anzeigenlernen über `vorlagenVon` nimmt weiter **jeden** Kunden als Quelle, geprüft wird nur ein Widerspruch (`src/lib/kampagnen/context.ts:52` ff., `src/app/api/ops/kampagne/route.ts:110` ff.); eine Beschränkung auf Oles Konten und Testkunden gibt es im Code nicht. Die Kfz-Vorlagen sind eigene Vorlagen von performancegrowth (kein Kundenmaterial). Folge: G3 bleibt offen (A13). Belege: Art. 28 Abs. 3 lit. a DSGVO und EuGH C-413/23 P wie im Entwurf (`docs/strategie/benchmark-klausel-entwurf.md`, Abschnitt 10 neu). Ampel GELB.

---

## Ole muss entscheiden

| Nr | Thema | Vorschlag |
|---|---|---|
| E1 | Team: fremde Leads übernehmen (H3, B1) | Standard „Nicht übernehmen“, Gesundheitssparten immer gesperrt |
| E2 | Team: Platzkosten durch Berater (H3, B2) | Nur Berater mit „bekommt Leads“ dürfen ziehen |
| E3 | Pfotenschutz bis zum neuen Formular (H1, B3) | Neues Formular sofort; Marco und CL schriftlich: kein Kaltanruf, Bezug auf Anfrage |
| E4 | Laufende Kfz-Anzeigen (H5, B3) | Ole prüft auf „bis 30.11.“, „Wechselfrist“, „vergleichen“ |
| E5 | Vertragsabsatz Pipedrive-Lieferung (H2, B6) | Absatz in die PPL-Bedingungen |
| E6 | AWS-Mitteilung in Textform (G5, B4) | wie 30.11. |
| E7 | Abmahnungen, Frist 11.12. (G1, B5) | wie 30.11., Stand bestätigen |

## Für später an die Anwältin

1. PPL-Einwilligung für mehrere mögliche Abnehmer (Partnerliste) und Telefonanruf durch den Käufer: Reicht die Partnerliste per Link im Meta-Formular? Haftung von performancegrowth als Lieferant der Einwilligung (H1).
2. Zugriff auf das CRM des Käufers: Auftragsverarbeitung für den Käufer oder eigene Verarbeitung (H2).
3. Team-Übernahme fremder Leads mit Gesundheitsdaten: Grenzen nach Art. 25, 32 DSGVO und § 203 StGB innerhalb der Agentur (H3, P1).
4. Offene Punkte vom 30.11.: Abmahnungen (Vertragsstrafe, Reichweite), Banner als Vertragsänderung und Textform, Rechteketten bei Fotografenbildern, Leistungsdaten je Mitarbeiter.
5. Restfragen Policen (unverändert, Policen-Gutachten Abschnitt „Für die Anwältin“).
6. Umsatzsteuer Leadverkauf: Sache des Steuerberaters (verbindliche Auskunft).

## Stand der Queue

Erledigt bzw. belegt: Nr. 3, 12, 13, 17, 18 (neu 07.12.), neu Nr. 23, 24, 26, 27. Weitgehend belegt: Nr. 6, 7, 8. Teilweise: Nr. 1, 2, 4, 5, 9, 10, 14, 15, 16, 19, 20, 21, neu Nr. 25. Offen: Nr. 11 (Benchmark, EDSA-Leitlinien), Nr. 22 (EDSA unlesbar bzw. nicht gefunden), neu Nr. 28. Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

## Fundstellen [LDH], Lauf 07.12.2026

- § 126b BGB, Textform und dauerhafter Datenträger: https://www.gesetze-im-internet.de/bgb/ (zu G5: ein Banner ist nicht an den Empfänger persönlich gerichtet und nicht unverändert gespeichert, also keine Textform)
- EuGH 5.7.2012, C-49/11 Content Services (Hyperlink auf der Website ist kein dauerhafter Datenträger, nur Leitworte gelesen): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62011CJ0049
- § 13a UWG, Vertragsstrafe (Abs. 2 keine Strafe bei erstmaliger Abmahnung durch Mitbewerber nach § 13 Abs. 4 und weniger als 100 Mitarbeitern; Abs. 3 höchstens 1.000 €): https://www.gesetze-im-internet.de/uwg_2004/
- § 15 VersVermV: https://www.gesetze-im-internet.de/versvermv_2018/__15.html
- Art. 25, Art. 88 DSGVO: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679
- Art. 50 KI-VO: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689
- BGH 25.10.2012, I ZR 169/10 „Einwilligung in Werbeanrufe II“: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml
- BGH 28.5.2020, I ZR 7/16 „Cookie-Einwilligung II“: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml
- BGH 1.2.2018 (Einwilligung für mehrere Kanäle, nur Auszug): https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300312018&psml=bsjrsprod.psml
- BGH 14.4.2011 „Einwilligungserklärung für Werbeanrufe“ (nur Auszug): https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE313282011&psml=bsjrsprod.psml
- § 4 Nr. 11, § 14c UStG: https://www.gesetze-im-internet.de/ustg_1980/ , https://www.gesetze-im-internet.de/ustg_1980/__14c.html
- § 37a HGB: https://www.gesetze-im-internet.de/hgb/
- Nicht im Bestand: § 26 BDSG, § 25 TDDDG (resolve_reference „no_document“); EDSA-Leitlinien 07/2020 nicht gefunden.
