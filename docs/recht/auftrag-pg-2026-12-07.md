# Auftrag an PG Software aus der Rechtsprüfung KW 50 (Entwurf, noch nicht gesendet)

Vorprüfung, keine Rechtsberatung. Details mit Normen, Links und Risiko: `docs/recht/rechtspruefung-2026-12-07.md` (Funde H1 bis H14, offene G-Punkte vom 30.11.). Basis: Live-Branch `origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 99bb8c03 vom 04.12.2026; Staging `origin/claude/whatsapp-crm` (e7b67a98) hat nur einen zusätzlichen Commit (Tarifkatalog, ohne Rechtsbezug).

Der Auftrag vom 30.11. (G3 bis G14) ist nicht rausgegangen und im Code **nicht umgesetzt** (geprüft 07.12.: `datennutzung.ts`, `anzeigenlernen.ts`, `einwilligung-knopf-server.ts`, `einwilligung-leadformular.ts`, `vorbereitung/fragen.ts`, `team-woche.ts`, `docs/datenschutz.md` seit 30.11. unverändert). Die offenen Punkte sind unten übernommen (A10 bis A17, B4 bis B6).

**Regeln für alle Punkte**
- Deploy nur im Abendfenster **ab 20:00 Uhr**.
- Sichtbare Texte: Wo zwei Fassungen stehen, ist die **gewählte mit [GEWÄHLT]** markiert. Die minimale Fassung ist die rechtliche Untergrenze; jede Abweichung muss alle dort genannten Pflichtinhalte behalten.
- Marketing-Durchgang: Die Texte hat die Rolle Conversion-Texter/UX für Versicherungsvermittler und ihre Endkunden überarbeitet (kurz, Nutzen zuerst, Pflichtangaben an der Stelle der Handlung). Hinweis: In dieser Sitzung stand kein Werkzeug für einen eigenen Hilfsagenten zur Verfügung; der Durchgang lief in derselben Sitzung in getrennter Rolle, danach Pflichtangaben-Abgleich je Text (Spalte „Pflichtinhalte geprüft“).
- Texte ohne Gedankenstriche, Sie-Form wie im jeweiligen Umfeld.
- Neue Textfassungen bekommen eine neue Version (Konstante hochzählen), der angezeigte Wortlaut wird je Nachweis gespeichert.

---

## Teil A: darf ohne Ole umgesetzt werden

### A1 Pfotenschutz-Formular: Empfänger und Kanäle in die Einwilligung (H1)
- **Was und wo:** Meta-Formular „Pfotenschutz“ (Katze, PPL Marco Rutsch und CL Capital Living). Heutiger Text nennt weder Empfänger noch Kanal (`docs/recht/2026-12-01-ppl-pipedrive-einwilligung.md`). Neues Formular anlegen (Meta-Formulare sind nach Veröffentlichung nicht änderbar), Zuordnung unter Liefern › Formulare auf „Pay-per-Lead“. Partnerliste für das Produkt wie beim PKV-Funnel (`src/app/f/[funnel]/partner/page.tsx`, `src/lib/funnel/pkv-beitrag-texte.ts:210` ff.) mit Firma, Ort und Registernummer von Marco Rutsch und CL Capital Living.
- **Norm:** § 7 Abs. 2 Nr. 1 und 2 UWG ([gesetze-im-internet.de, UWG](https://www.gesetze-im-internet.de/uwg_2004/)); Art. 4 Nr. 11, Art. 7 Abs. 1, Art. 13 Abs. 1 lit. e DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); EuGH C-673/17 Planet49 ([EUR-Lex 62017CJ0673](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62017CJ0673)). Weitere Fundstellen siehe Rechtsprüfung H1. BGH I ZR 169/10 „Einwilligung in Werbeanrufe II“ ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml)) und BGH I ZR 7/16 „Cookie-Einwilligung II“ ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml)): Der Verbraucher muss wissen, welche Unternehmen die Einwilligung erfasst (Partnerliste).
- **Risiko:** mittel (Anrufe von Marco und CL ohne wirksame Einwilligung; performancegrowth hat die Einwilligung eingeholt und weitergegeben).
- **Text (Custom Disclaimer, Titel bleibt „Letzter Schritt: Tippen Sie unten auf „Senden““):**
  - Minimal: „Mit Klick auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (performancegrowth) Ihre Angaben an einen Experten für Katzenversicherungen aus unserer Partnerliste ({Partnerliste-URL}) weitergibt und dieser Sie zu Ihrer Anfrage per Telefon, E-Mail oder WhatsApp kontaktiert. Seine Erstinformation erhalten Sie elektronisch. Widerruf jederzeit per E-Mail an {E-Mail}. Datenschutz: {URL}“
  - Conversion [GEWÄHLT]: „Ihr persönliches Angebot für Ihre Katze bekommen Sie von einem Versicherungsexperten aus unserer Partnerliste ({Partnerliste-URL}). Mit Klick auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (performancegrowth) Ihre Angaben an ihn weitergibt und er Sie dazu per Telefon, E-Mail oder WhatsApp kontaktiert. Seine Erstinformation erhalten Sie elektronisch. Widerruf jederzeit per E-Mail an {E-Mail}. Datenschutz: {URL}“
  - Pflichtinhalte geprüft: Einwilligender Verantwortlicher (UG), Empfänger (Partnerliste mit Link), Zweck (Anfrage), Kanäle (Telefon, E-Mail, WhatsApp), Erstinformation, Widerruf mit Weg, Datenschutzlink, Handlung („Senden“, wird von `knopfEinwilligungAus` erkannt): alle enthalten.
- **Tests:** `knopfEinwilligungAus` erkennt den Text; `waConsent` = „ja“, weil WhatsApp genannt ist; Pipedrive-Notiz enthält den neuen Wortlaut; Partnerliste-Seite listet beide Abnehmer mit Registernummer; Leads aus dem alten Formular behalten `waConsent = "nein"` (nicht rückwirkend).
- **Deploy:** ab 20 Uhr; altes Formular erst abschalten, wenn das neue liefert.

### A2 Pipedrive: nur eigene Deals lesen, Zweck auf der Karte nennen (H2)
- **Was und wo:** `src/lib/ppl/pipedrive.ts:113` legt einen Webhook für **alle** Deal-Änderungen im Pipedrive des Käufers an; `:418` liest **alle** Deals der Stufe „Reklamation“ (auch fremde Kunden des Käufers). Änderung: Abgleich nur über die eigenen Deal-IDs (`PipedriveLieferung.dealId`, Abruf `/deals/{id}` je offenem Lead der letzten 60 Tage); im Webhook-Eingang (`webhookEingang`, `:390`) nichts aus dem Inhalt speichern oder loggen außer der Deal-ID (heute schon so, als Test absichern). Karte „Lieferung in Ihr Pipedrive“ (`src/app/buyer/bestellen/pipedrive-karte.tsx`) bekommt einen Satz zum Zweck.
- **Norm:** Art. 5 Abs. 1 lit. b und c, Art. 25 Abs. 1 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering bis mittel (Zugriff auf Kundendaten des Käufers, die wir nicht brauchen).
- **Text auf der Karte:**
  - Minimal: „Wir nutzen den Zugang nur, um Ihre Leads anzulegen und bei unseren Leads die Stufe „Reklamation“ zu lesen. Andere Daten in Ihrem Pipedrive lesen oder speichern wir nicht.“
  - Conversion [GEWÄHLT]: „Neue Leads landen automatisch in Ihrer Pipeline. Wir nutzen den Zugang nur dafür und um bei unseren Leads eine Reklamation zu erkennen. Ihre übrigen Pipedrive-Daten lesen und speichern wir nicht.“
  - Pflichtinhalte geprüft: Zweck (Anlegen, Reklamation), Begrenzung (nur unsere Leads), keine Speicherung anderer Daten: enthalten.
- **Tests:** Abgleich ruft nur `/deals/{id}` eigener Deals auf (gemockte API, kein Listenabruf); Webhook zu fremdem Deal ergibt „nicht von uns“ ohne weiteren API-Aufruf und ohne Log des Inhalts; Reklamation eigener Deals wie bisher.
- **Deploy:** ab 20 Uhr.

### A3 Team-Leads: Hinweis zur Übernahme fremder Leads (H3, Teil der Lösung)
- **Was und wo:** Einstellung „Leads selbst übernehmen“ (`src/app/buyer/team/leads-ziehen-einstellung.tsx`, Texte `src/lib/lead-ziehen.ts:56` ff.). Unter der Auswahl „Leads anderer Berater“ einen Satz. Den Standard selbst entscheidet Ole (B1).
- **Norm:** Art. 25 Abs. 2, Art. 32 Abs. 4 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering bis mittel (Zugriff auf Gesundheitsangaben und Policen durch Kollegen ohne Bedarf).
- **Text:**
  - Minimal: „Wer einen Lead übernimmt, sieht alle Angaben und Unterlagen dazu, auch Gesundheitsangaben.“
  - Conversion [GEWÄHLT]: „Übernommene Leads sind sofort komplett sichtbar, mit Chat, Unterlagen und Gesundheitsangaben. Wählen Sie „Nicht übernehmen“, wenn das nur der zuständige Berater sehen soll.“
  - Pflichtinhalte geprüft: Folge der Übernahme (voller Zugriff inkl. Gesundheitsangaben), Wahlmöglichkeit: enthalten.
- **Tests:** Text erscheint nur beim Inhaber; Snapshot.
- **Deploy:** ab 20 Uhr.

### A4 „Mit KI füllen“ und Kfz-Vorlagen: kein „Vergleich“ bei Vertretern, keine Wechselfrist nach dem 30.11. (H4, H5)
- **Was und wo:**
  1. `src/lib/kampagnen/anzeige-creative.ts:96` bis `:106` (Standardtexte) und `src/lib/kampagnen/anzeige-ki.ts:56` (`themaAusKurzname`: „jetzt vergleichen“): Ist `vermittlerTyp` „vertreter“, „prüfen lassen“ statt „vergleichen“ („Kfz-Beitrag gestiegen, jetzt prüfen lassen“; kfz-auto Unterzeile „Persönliche Prüfung, Termin per WhatsApp.“; kfz-mix Schritt „Tarif prüfen lassen“). Tier-Vorlage „Tarif vom Makler verglichen“ nur bei Maklern, sonst „Tarif persönlich geprüft“; „Kostenfrei vergleichen“ bei Vertretern „Kostenfrei prüfen lassen“.
  2. `anzeige-ki.ts:130` `KI_WINKEL`: „Wechselfrist bzw. Sonderkündigung“ ersetzen durch „Sonderkündigung nach Beitragserhöhung“; im Prompt ergänzen: „Keine Stichtage und keine Wechselfrist zum 30.11.“.
  3. Prüfung `pruefeKiVorschlag` (`anzeige-ki.ts:273` ff.) um zwei Regeln erweitern: (a) bei Vertretern Wortstamm „vergleich“ ablehnen; (b) Datumsangaben wie „bis 30.11.“, „nur bis“ ablehnen; (c) „günstiger“ nur zulassen, wenn im selben Satz „ob“, „vielleicht“ oder „prüfen“ steht (keine Zusage eines günstigeren Preises).
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1, 2 und 3 UWG ([gesetze-im-internet.de, UWG § 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); BGH „All Net Flat“, Einschränkung am Blickfang ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE318052015&psml=bsjrsprod.psml)).
- **Risiko:** gering bis mittel (Lohmann ist Allianz-Vertreter; „Vergleich“ weckt die Erwartung eines Marktvergleichs; Wechselfrist zum 30.11. ist seit 1.12. unwahr).
- **Texte (Anzeigen, Leads):** Kfz Vertreter, Bild kfz-auto:
  - Minimal: Titel „Kfz-Versicherung prüfen lassen?“, Unterzeile „Persönliche Prüfung Ihres Tarifs.“, Knopf „Termin wählen“.
  - Conversion [GEWÄHLT]: Titel „Kfz-Beitrag gestiegen?“, Unterzeile „Persönliche Prüfung, Termin per WhatsApp.“, Knopf „Jetzt prüfen lassen“.
  - Pflichtinhalte geprüft: keine Vergleichszusage, kein Stichtag, keine Preis- oder Ersparniszusage. Erfüllt.
- **Tests:** Unit für `themaAusKurzname` mit Vertreter und Makler; `pruefeKiVorschlag` lehnt „Jetzt vergleichen“ bei Vertreter, „nur bis 30.11.“ und „günstigerer Preis garantiert“ ab, lässt „Prüfen Sie, ob es günstiger geht“ zu.
- **Deploy:** ab 20 Uhr. Laufende Anzeigen bleiben unberührt; Ole prüft bestehende Kfz-Anzeigen (B3).

### A5 KI-Bilder: Kennzeichnung bei Meta setzen (H4)
- **Was und wo:** `src/lib/kampagnen/anzeige-creative-server.ts`: Wird ein Bild über den Bild-Brief erzeugt (kein Stockfoto), am Anzeigenentwurf die KI-Kennzeichnung von Meta setzen, sofern die Marketing API das Feld anbietet; sonst im Admin beim Anlegen sichtbar „KI-Bild“ markieren und den Hinweis an Ole geben. Stockfoto bleibt Standard.
- **Norm:** Art. 50 Abs. 2 und 4 KI-VO ([EUR-Lex 32024R1689](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)), siehe H4.
- **Risiko:** gering.
- **Kundensichtbar:** nur das Meta-Label, kein eigener Text.
- **Tests:** Erzeugtes Bild trägt `foto.quelle = "ki"` und setzt die Kennzeichnung; Stockfoto nicht.
- **Deploy:** ab 20 Uhr.

### A6 Angebotsmail: von Hand geänderte Texte prüfen (H6)
- **Was und wo:** `src/app/admin/vertrieb/offer-actions.ts` `eigenSauber`: zusätzlich `pruefeText` aus `src/lib/kampagnen/anzeige-creative.ts` (Garantie, Leistungszusage, Prozent) auf Betreff, Einleitung und Zusatz; bei Treffer Warnung in der Vorschau („Enthält eine Zusage, die nicht im Angebot steht. Bitte prüfen.“), Senden bleibt möglich. Fußzeile mit Pflichtangaben und Gültigkeitssatz bleiben fest (heute schon so, Test ergänzen).
- **Norm:** § 5 Abs. 1 UWG ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); § 35a GmbHG ([gesetze-im-internet.de, GmbHG](https://www.gesetze-im-internet.de/gmbhg/)).
- **Risiko:** gering.
- **Kundensichtbar:** nein (Warnung nur für Ole).
- **Tests:** eigene Einleitung mit „Garantie“ erzeugt Warnung; Mail enthält immer Registergericht, HRB, Geschäftsführer und „Das Angebot gilt bis“.
- **Deploy:** ab 20 Uhr.

### A7 Videolink: Google und Microsoft als Empfänger in Auskunft und Verzeichnis (H7)
- **Was und wo:** `src/lib/vertrieb/datenschutz-recht.ts:204` ff. `EMPFAENGER_TEXT`: neuer Schlüssel `video` „Google (Google Workspace, Kalender und Google Meet) bzw. Microsoft (Microsoft Teams) für Videotermine, je nach gewähltem Termin“; gesetzt, wenn die Akte einen Termin mit Videolink hat. `docs/datenschutz.md:28` Vertrieb: Empfänger Google Ireland, Microsoft Ireland (Videotermine) und Anthropic (G14) ergänzen. Datenschutzerklärung der Webseite (nicht im Repo) mit gleichem Satz: Ole bzw. Webseiten-Sitzung.
- **Norm:** Art. 13 Abs. 1 lit. e, Art. 15 Abs. 1 lit. c, Art. 30 Abs. 1 lit. d DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering (unvollständige Auskunft ist ein eigener Verstoß, vgl. G1).
- **Kundensichtbar:** ja, in der Auskunft (Rechtstext, kein Marketing-Durchgang nötig, sachlich).
- **Tests:** Auskunft für Kontakt mit Teams-Termin nennt Microsoft, mit Meet-Termin Google.
- **Deploy:** ab 20 Uhr.

### A8 Erneut abbuchen: alte Rechnung sichtbar stornieren (H8)
- **Was und wo:** `src/lib/ppl/orders.ts:86` bis `:94` storniert die offene Stripe-Rechnung (`voidInvoice`) und erzeugt eine neue mit neuer Nummer. Danach eine Servicemail an den Zahler und eine Zeile unter Leads bestellen: alte Nummer ungültig, neue Nummer. Die stornierte Rechnung bleibt in Stripe (Status „void“) für die Buchhaltung.
- **Norm:** § 14 Abs. 4 UStG und § 14c Abs. 1 UStG (zwei Rechnungen mit Steuerausweis für dieselbe Leistung), siehe H8. Wortlaut § 14c Abs. 1: [gesetze-im-internet.de, § 14c UStG](https://www.gesetze-im-internet.de/ustg_1980/__14c.html).
- **Risiko:** gering bis mittel bei 19 %-Rechnungen (Steuer aus der ersten Rechnung würde zusätzlich geschuldet, wenn sie nicht erkennbar storniert ist).
- **Text (Mail an Vermittler, Betreff „Rechnung {alt} storniert“):**
  - Minimal: „Die Rechnung {alt} vom {Datum} ist storniert und ungültig. Sie wird ersetzt durch die Rechnung {neu} über {Betrag}.“
  - Conversion [GEWÄHLT]: „Guten Tag {Name}, wir haben Ihre Bestellung neu abgebucht. Deshalb gilt ab jetzt nur noch die Rechnung {neu} über {Betrag}. Die Rechnung {alt} vom {Datum} ist storniert und ungültig, bitte nicht mehr bezahlen.“
  - Pflichtinhalte geprüft: alte Nummer und Datum, Storno, neue Nummer, Betrag: enthalten.
- **Tests:** „Erneut abbuchen“ mit offener Rechnung sendet genau eine Mail mit beiden Nummern; ohne alte Rechnung keine Mail.
- **Deploy:** ab 20 Uhr.

### A9 Umsatzsteuer-Hinweis vollständig (H9)
- **Was und wo:** `src/components/offer-document.tsx:305`: „umsatzsteuerfrei für geprüfte Vermittler“ ergänzen um „(ohne geprüften Registereintrag zzgl. 19 % USt.)“, wie schon in der Bestellmaske („Umsatzsteuerfrei nach Registerprüfung (sonst 19 %)“).
- **Norm:** § 4 Nr. 11 UStG, AGB-Abschnitt „Umsatzsteuer auf Leads“ (`src/lib/legal-texts.ts:197`); § 5 Abs. 1 UWG. Wortlaut: [gesetze-im-internet.de, UStG](https://www.gesetze-im-internet.de/ustg_1980/).
- **Risiko:** gering.
- **Text:** Minimal und gewählt gleich [GEWÄHLT]: „umsatzsteuerfrei für geprüfte Vermittler (ohne geprüften Registereintrag zzgl. 19 % USt.)“. Pflichtinhalte geprüft.
- **Tests:** Angebot mit erster Woche zeigt den Zusatz.
- **Deploy:** ab 20 Uhr.

### A10 Maklervollmacht per WhatsApp: Firma statt nur Person (H10)
- **Was und wo:** `src/lib/whatsapp/templates.ts` Vorlage `maklervollmacht` und `maklervollmacht_erinnerung` v7. Bevollmächtigt wird die Maklerfirma (`src/lib/maklervollmacht/texte.ts`), die Nachricht sagt heute „damit {Berater} Ihre bestehenden Verträge übernehmen … kann“. Neuer Platzhalter Firma; bis zur Meta-Freigabe bleibt v6.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); § 59 Abs. 3 VVG ([gesetze-im-internet.de, VVG](https://www.gesetze-im-internet.de/vvg_2008/)).
- **Risiko:** gering.
- **Text (Sie):**
  - Minimal: „damit {{2}} von {{3}} Ihre bestehenden Verträge übernehmen und für Sie betreuen kann, unterschreiben Sie hier bitte kurz digital die Maklervollmacht für {{3}}. Das dauert etwa 2 Minuten: {{4}} Vielen Dank!“
  - Conversion [GEWÄHLT]: „damit {{2}} von {{3}} Ihre bestehenden Verträge für Sie übernehmen und betreuen kann, fehlt nur noch Ihre Unterschrift unter der Maklervollmacht. Das geht digital in etwa 2 Minuten: {{4}} Vielen Dank!“ (Du-Fassung inhaltsgleich; Erinnerung mit „kurze Erinnerung:“ davor.)
  - Pflichtinhalte geprüft: Berater, Firma (Bevollmächtigte), Zweck, Link: enthalten. „Maklervollmacht für {{3}}“ fällt in der Conversion-Fassung weg; die Firma steht trotzdem als Bevollmächtigte im Satz „von {{3}}“ und im Dokument. Zulässig.
- **Tests:** Parameter v7 = Vorname, Berater, Firma, Link; ohne Firma Rückfall auf Inhabername; v6 bis zur Freigabe.
- **Deploy:** ab 20 Uhr, Vorlage vorher bei Meta einreichen (UTILITY).

### A11 Eigene Signatur: Hinweis auf Pflichtangaben (H11)
- **Was und wo:** Signatur-Editor (`src/app/buyer/postfach/page.tsx`): Hinweis unter dem Feld. Seit 30.11. ersetzt die eigene Signatur die Standardsignatur auch ohne Postfach (`src/lib/mail/lead-versand.ts`); der Link zur Erstinformation wird angehängt (gut).
- **Norm:** § 35a GmbHG ([gesetze-im-internet.de, GmbHG](https://www.gesetze-im-internet.de/gmbhg/)), für Einzelkaufleute § 37a HGB (siehe H11). Wortlaut § 37a HGB: [gesetze-im-internet.de, HGB](https://www.gesetze-im-internet.de/hgb/).
- **Risiko:** gering (Pflicht des Vermittlers, nicht von performancegrowth).
- **Text:**
  - Minimal: „Bei GmbH, UG oder eingetragenem Kaufmann gehören Rechtsform, Sitz, Registergericht, Registernummer und bei GmbH/UG die Geschäftsführer in die Signatur.“
  - Conversion [GEWÄHLT]: „Tipp: Ist Ihre Firma im Handelsregister eingetragen (z. B. GmbH, UG, e. K.), gehören Rechtsform, Sitz, Registergericht und Registernummer in die Signatur, bei GmbH und UG auch die Geschäftsführer. Den Link zu Ihrer Erstinformation fügen wir automatisch an.“
  - Pflichtinhalte geprüft: alle Pflichtangaben benannt.
- **Tests:** Snapshot.
- **Deploy:** ab 20 Uhr.

### A12 bis A19: Offene Punkte vom 30.11. (unverändert offen, Texte vom 30.11. bleiben, Marketing-Durchgang war damals)
- **A12 (G4) Banner Datennutzung**, `src/lib/datennutzung.ts:34`, `DATENNUTZUNG_VERSION` hochzählen. Minimal: „Neu: Wir nutzen zusätzlich Amazon Web Services (Frankfurt) für KI-Funktionen. Außerdem fließen Muster und Ergebnisse Ihrer Anzeigen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Widerspruch innerhalb von 14 Tagen möglich.“ Conversion [GEWÄHLT]: „Neu: Ihre Anzeigen lernen von den Erfahrungen anderer Kunden. Muster und Ergebnisse Ihrer Anzeigen fließen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Für KI-Funktionen nutzen wir zusätzlich Amazon Web Services (Frankfurt). Widerspruch innerhalb von 14 Tagen möglich.“ Norm §§ 305c, 307 Abs. 1 S. 2 BGB ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)). Risiko mittel. Tests: Banner erscheint mit neuer Version erneut, Nachweis speichert Wortlaut.
- **A13 (G3) Anzeigenlernen nur aus informierten Quellen**, `src/lib/anzeigenlernen.ts:17` ff., `src/lib/kampagnen/context.ts:52` ff., `src/app/api/ops/kampagne/route.ts:110` ff. (vorlagenVon nimmt weiter jeden Kunden): Quelle nur Ole-/Testkonten oder Kunden, deren Inhaber das Banner der aktuellen Version seit mindestens 14 Tagen gesehen und nicht widersprochen hat; Deibel (NDA) nur mit gespeicherter Zustimmung. Norm § 4 Abs. 2 Nr. 2 GeschGehG ([§ 4](https://www.gesetze-im-internet.de/geschgehg/__4.html)), §§ 23, 44b UrhG ([UrhG](https://www.gesetze-im-internet.de/urhg/)). Risiko mittel. Tests: Quelle ohne Banner bzw. unter 14 Tagen ergibt 422 mit Meldung.
- **A14 (G6) Meta-Formular-Einwilligung nur mit Inhalt**, `src/lib/einwilligung-knopf-server.ts:16` ff., `src/lib/einwilligung-leadformular.ts:70` ff.: `waConsent` „ja“ nur, wenn der Text „WhatsApp“ und den Vermittler nennt; Textversion `…-knopf-fremd`; nicht rückwirkend. Norm § 7 Abs. 2 Nr. 2 UWG, Art. 7 Abs. 1 DSGVO. Risiko gering bis mittel. Tests wie 30.11.
- **A15 (G7) Formular-Einwilligung mit SMS**, `src/lib/einwilligung-leadformular.ts:84`, `CONSENT_VERSION` hochzählen. Minimal: „Ihr Angebot und Ihren Termin erhalten Sie per WhatsApp, SMS, E-Mail oder Telefon.“ Conversion [GEWÄHLT]: „Ihr Angebot und Ihren Termin erhalten Sie schnell und bequem per WhatsApp, SMS, E-Mail oder Telefon.“ Rest unverändert. Risiko gering.
- **A16 (G9) Nachhaken nach „Lieber im Termin“**, `src/lib/vorbereitung/fragen.ts:599`, `:600`, `:608`, `:609`: „dann wird meist ein zweiter Termin nötig“ raus. Conversion [GEWÄHLT]: „Klar, gern im Termin! Nur als Tipp: Mit zwei Fotos, Fahrzeugschein und letzte Rechnung Ihrer Versicherung, kann {Person} Ihren Beitrag schon vorab rechnen. Möchten Sie die kurz schicken oder lieber im Termin?“ Knöpfe „Fotos jetzt senden“ / „Lieber im Termin“. Höchstens einmal, nie bei Kranken, BU, Leben. Norm § 5 Abs. 1 UWG, Art. 7 Abs. 4 DSGVO. Risiko gering.
- **A17 (G11) Wochen-Mail an das Team**, Schalter zu `src/lib/team-woche.ts`: „Hält Ihr Team jede Woche auf dem Laufenden. Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vor dem Einschalten darüber.“ [GEWÄHLT]. Norm Art. 13 DSGVO. Risiko gering bis mittel.
- **A18 (G14)** `docs/datenschutz.md:28` Anthropic (und nach A7 Google, Microsoft) als Empfänger beim Vertrieb; Stand zu F10 (`zahlen-tipps-server.ts`), F11 (`gesundheitsdaten.ts:63`, `:81`), F18 (`docs/datenschutz.md:28`, „mutmaßliche Einwilligung B2B“) melden. Alle drei unverändert.
- **A19 (G12) nur Rückfrage:** Wer ist im Policen-v2-Pilot (`POLICEN_FLOW_KUNDEN`)? Liegt Anlage 2 bei CL Capital Living vor?

---

## Teil B: braucht Oles Entscheidung (mit fertigem Vorschlag)

### B1 Team: Standard für die Übernahme fremder Leads (H3)
- **Was:** Heute Standard „an“ und fremde Leads „Nach Rückfrage übernehmen“ (`src/lib/lead-ziehen.ts:11`). Damit kann jeder Berater jeden Lead eines Kollegen übernehmen und sieht danach Chat, Policen und Gesundheitsangaben.
- **Vorschlag:** Für neue und bestehende Teams fremde Leads auf „Nicht übernehmen“, freie Leads bleiben „Mir zuteilen“. Inhaber kann umstellen (mit Hinweis A3). Bei Leads aus Kranken, BU, Leben, Pflege immer nur Inhaber oder Zuständiger. Norm Art. 25 Abs. 2 DSGVO. Kosten der Conversion: keine für den Endkunden; für Teams ein Klick mehr.

### B2 Team: Berater lösen Platzkosten des Inhabers aus (H3)
- **Was:** „Durch das Übernehmen zählen Sie heute als weiterer aktiver Verkäufer Ihrer Agentur ({Preis} im Monat, tagesgenau abgerechnet)“ (`src/lib/lead-ziehen.ts:51`). Ein Mitarbeiter erzeugt Kosten für den Vertragspartner.
- **Vorschlag:** Entweder (a) nur Berater mit „bekommt Leads“ an dürfen ziehen (keine neuen Kosten), oder (b) Satz in den AGB „Leistungen, die Nutzer des Kunden im Kundenbereich auslösen, gelten als vom Kunden beauftragt“ plus Schalter-Text „Berater können dadurch zusätzliche Plätze auslösen“. Empfehlung (a), weil ohne AGB-Änderung. Norm §§ 164 ff. BGB (ohne Fundstelle), § 307 BGB.

### B3 Pfotenschutz bis zum neuen Formular und bestehende Kfz-Anzeigen (H1, H5)
- **Vorschlag Pfotenschutz:** Bis A1 live ist, weiter an Marco liefern, aber Marco und CL schriftlich bitten, nur per E-Mail und WhatsApp mit Bezug auf die Anfrage zu kontaktieren und nicht kalt anzurufen; Restrisiko bewusst tragen und im Entscheidungslog vermerken. Strenger: Lieferung pausieren, bis das neue Formular läuft (ein bis zwei Tage). Empfehlung: neues Formular sofort, alte Leads weiter liefern.
- **Vorschlag Kfz:** Ole prüft alle laufenden Kfz-Anzeigen (Lohmann) auf „bis 30.11.“, „Wechselfrist“ und „vergleichen“ (G2 nicht im Code prüfbar, Meta nicht eingesehen).

### B4 (G5) AWS-Mitteilung in Textform
Unverändert: automatische Servicemail mit dem Banner-Wortlaut an den Inhaber bei erster Anzeige bzw. „Verstanden“, oder Restrisiko bewusst tragen.

### B5 (G1, G13) Abmahnungen und Kalt-Mail
Unverändert aus 30.11. (E1, E2). Frist Unterlassung 11.12.: Stand bitte bestätigen.

### B6 Vertrag mit Pipedrive-Käufern (H2)
- **Vorschlag:** In die PPL-Bedingungen einen Absatz „Lieferung in Ihr CRM“: Zugang nur zum Anlegen der Leads und zum Lesen der Reklamationsstufe unserer Leads; Käufer bleibt Verantwortlicher für die weitere Nutzung; Kontakt nur im Rahmen der Einwilligung laut Formulartext (wird mitgeliefert). Neue Pflicht für den Käufer, darum Ole.
