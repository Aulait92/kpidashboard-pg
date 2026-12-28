# Auftrag an PG Software aus der Rechtsprüfung KW 53 (Entwurf, noch nicht gesendet)

Vorprüfung, keine Rechtsberatung. Dies ist das **eine aktuelle Auftragsdokument**: Es ersetzt `docs/recht/auftrag-pg-2026-12-21.md` und enthält dessen Teil A und Teil B vollständig (mit Stand je Nummer), ergänzt um die Funde der KW 53 (M1 bis M11). Details mit Normen, Links und Risiko: `docs/recht/rechtspruefung-2026-12-28.md` (neu), `docs/recht/rechtspruefung-2026-12-21.md` (J1 bis J13), `docs/recht/rechtspruefung-2026-12-14.md` (I1 bis I9) und `docs/recht/rechtspruefung-2026-12-07.md` (H1 bis H14, G-Punkte). Basis: Live-Branch `origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 06f60721 vom 28.12.2026; Staging `origin/claude/whatsapp-crm` (2f447fce) mit fünf eigenen Commits (Sentry-Spans, Policen-Formular, Sicherheitsupdates, Allianz-Kalender).

**Stand der Umsetzung (geprüft 28.12., 18 Commits seit 711610c6):**
- **Teilweise:** A1 (`/partner/katze` live seit 937506c9; Einwilligungstext je Lead seit f73cbb26; Listenstand bzw. Hash je Einwilligung fehlt weiter; der neue Formulartext erfüllt A1 nur zum Teil, siehe A30).
- **Nicht umgesetzt:** A2 bis A29 und der Nachtrag zu A17. Die betroffenen Dateien sind seit 21.12. unverändert (`pipedrive.ts`, `lead-ziehen.ts`, `anzeige-ki.ts`, `anzeige-creative.ts`, `anzeige-creative-server.ts`, `agents.ts`, `datennutzung.ts`, `anzeigenlernen.ts`, `kampagnen/context.ts`, `api/ops/kampagne/route.ts`, `einwilligung-leadformular.ts`, `offer-actions.ts`, `orders.ts`, `templates.ts`, `fragen.ts`, `team-woche.ts`, `docs/datenschutz.md`, `lauf-export.ts`, `whatsapp-meta-signup.tsx`, `datenloeschung/page.tsx`, `datenschutz-vermittler.ts`, `legal-texts.ts`, `datenschutz-antwort.ts`, `gesundheitsdaten.ts`) oder nur aus anderen Gründen geändert: `offer-document.tsx` (Kindersparplan, USt-Satz aus A9 fehlt weiter, Zeile 336), `einwilligung-knopf-server.ts` (Nachtragen des Formulartexts, A14 nicht), `ppl/delivery.ts` (Pipedrive plus Mail, A28 nicht), `termin-strecke-texte.ts` (Mitentscheider, „wo Sie sparen können“ weiter in Zeile 82 und 135, A24 nicht), `whatsapp/bot.ts` (Mitentscheider, A29 nicht).
- **Neu in diesem Auftrag:** Teil A: A30 bis A36. Teil B: B11 bis B13.

**Regeln für alle Punkte**
- Deploy nur im Abendfenster **ab 20:00 Uhr**.
- Sichtbare Texte: Wo zwei Fassungen stehen, ist die **gewählte mit [GEWÄHLT]** markiert. Die minimale Fassung ist die rechtliche Untergrenze; jede Abweichung muss alle dort genannten Pflichtinhalte behalten.
- Marketing-Durchgang: Alle neuen oder geänderten Texte hat die Rolle Conversion-Texter/UX für Versicherungsvermittler und ihre Endkunden überarbeitet (kurz, Nutzen zuerst, Handlungsknopf, Pflichtangaben an der Stelle der Handlung oder hinter einem Klick, wo zulässig). In dieser Sitzung stand kein Werkzeug für einen eigenen Hilfsagenten zur Verfügung; der Durchgang lief in derselben Sitzung in getrennter Rolle, danach Pflichtangaben-Abgleich je Text („Pflichtinhalte geprüft“).
- **Neu ab 28.12.:** Texte aus A30 bis A36 stehen nur in der rechtlich minimalen Fassung und sind mit **[CONVERSION folgt]** markiert. Die conversionoptimierte Fassung liefert der Marketing-Agent nach; umgesetzt wird erst die Fassung, die alle genannten Pflichtinhalte behält. Fehlt sie beim Deploy, gilt die minimale Fassung.
- Keine Garantie- oder Erfolgszusagen an Endkunden. Texte ohne Gedankenstriche, Sie-Form wie im jeweiligen Umfeld.
- Neue Textfassungen bekommen eine neue Version (Konstante hochzählen), der angezeigte Wortlaut wird je Nachweis gespeichert.
- **Rückmeldung an Ole** nach jedem Deploy: welche Nummern live sind (Commit, Uhrzeit), welche Tests liefen, was offen bleibt, bei Meta-Vorlagen der Einreichungsstand.

---

## Teil A: darf ohne Ole umgesetzt werden

### A1 Pfotenschutz-Formular: Empfänger und Kanäle in die Einwilligung, Partnerliste je Produkt (H1, I5, I8)
- **Stand 21.12.:** teilweise. `/partner/privatschutz` live (217d92d2), `katze` fehlt, kein Listen-Hash. **Ergänzung 21.12.:** Seit dcaf800a liegen die TKV-Produkte Katze, Hund und Pferd in bestehenden Pools; der Produktschlüssel der Partnerliste muss dem Pool folgen, aus dem der Lead geliefert wird (z. B. `/partner/tierkranken` oder je Tierart), sonst zeigt die Liste nicht die tatsächlichen Empfänger. Den Link im Formulartext entsprechend setzen.
- **Stand 28.12.:** teilweise. `/partner/katze` live (937506c9), Einwilligungstext je Lead (f73cbb26), Listen-Hash fehlt; neues Katzen-Formular ohne Verantwortlichen und ohne Erstinformation, siehe A30.
- **Was und wo:**
  1. Branch `origin/partnerliste-produkt` (Seite `src/app/partner/[produkt]/page.tsx`, `ladePartnerProdukt` in `src/lib/funnel/partner.ts`) mergen und in `PARTNER_PRODUKTE` zusätzlich `katze` (Pfotenschutz, Produkt der Katzen-Bezüge von Marco Rutsch und CL Capital Living) aufnehmen. Live erst, wenn die Seite für beide Produkte Firma, Sitz und Registernummer zeigt (`fehlt` leer, sonst Hinweis im Admin).
  2. Listenstand je Einwilligung sichern: Beim Eingang eines Leads aus einem Instant Form mit Partnerliste die Liste (Firmen, Stand) bzw. einen Hash davon am Pool-Lead speichern (`PoolLead.consentData`), damit belegbar ist, welche Unternehmen der Lead beim Absenden sehen konnte. Die Seite ist dynamisch und ändert sich mit den Bezügen.
  3. Neues Meta-Formular „Pfotenschutz“ mit dem Text unten anlegen (Meta-Formulare sind nach Veröffentlichung nicht änderbar), Zuordnung unter Liefern › Formulare auf „Pay-per-Lead“. Altes Formular erst abschalten, wenn das neue liefert. Für Privatschutz gilt dasselbe: Instant Form erst veröffentlichen, wenn `/partner/privatschutz` live ist (so auch PG am 13.12.).
- **Norm:** § 7 Abs. 2 Nr. 1 und 2 UWG ([gesetze-im-internet.de, UWG](https://www.gesetze-im-internet.de/uwg_2004/)); Art. 4 Nr. 11, Art. 7 Abs. 1, Art. 13 Abs. 1 lit. e DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); BGH I ZR 169/10 „Einwilligung in Werbeanrufe II“ ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml)) und BGH I ZR 7/16 „Cookie-Einwilligung II“ ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml)): Der Verbraucher muss wissen, welche Unternehmen die Einwilligung erfasst. Erstinformation elektronisch: § 16 Abs. 2 Nr. 2 lit. b und Abs. 3 VersVermV ([gesetze-im-internet.de, VersVermV § 16](https://www.gesetze-im-internet.de/versvermv_2018/__16.html)): Auskunft über eine Website nur mit Zustimmung des Versicherungsnehmers und elektronisch mitgeteilter Adresse; angemessen, wenn er eine E-Mail-Adresse angibt.
- **Risiko:** mittel (Anrufe von Marco und CL ohne wirksame Einwilligung; performancegrowth hat die Einwilligung eingeholt und weitergegeben).
- **Text (Custom Disclaimer, Titel bleibt „Letzter Schritt: Tippen Sie unten auf „Senden““):**
  - Minimal: „Mit Klick auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (performancegrowth) Ihre Angaben an einen Experten für Katzenversicherungen aus unserer Partnerliste ({Partnerliste-URL}) weitergibt und dieser Sie zu Ihrer Anfrage per Telefon, E-Mail oder WhatsApp kontaktiert. Seine Erstinformation erhalten Sie elektronisch. Widerruf jederzeit per E-Mail an {E-Mail}. Datenschutz: {URL}“
  - Conversion [GEWÄHLT]: „Ihr persönliches Angebot für Ihre Katze bekommen Sie von einem Versicherungsexperten aus unserer Partnerliste ({Partnerliste-URL}). Mit Klick auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (performancegrowth) Ihre Angaben an ihn weitergibt und er Sie dazu per Telefon, E-Mail oder WhatsApp kontaktiert. Seine Erstinformation erhalten Sie elektronisch per E-Mail oder Link. Widerruf jederzeit per E-Mail an {E-Mail}. Datenschutz: {URL}“
  - Pflichtinhalte geprüft: Verantwortlicher (UG), Empfänger (Partnerliste mit Link, `{Partnerliste-URL}` = `/partner/katze`), Zweck (Anfrage), Kanäle (Telefon, E-Mail, WhatsApp), Erstinformation elektronisch (Zustimmung nach § 16 Abs. 2 Nr. 2 lit. b VersVermV), Widerruf mit Weg, Datenschutzlink, Handlung („Senden“, wird von `knopfEinwilligungAus` erkannt): alle enthalten.
- **Tests:** `/partner/katze` und `/partner/privatschutz` zeigen nur aktive, nicht ruhende Nicht-Test-Bezüge; unbekanntes Produkt 404; Listen-Hash wird am Pool-Lead gespeichert; `knopfEinwilligungAus` erkennt den Text; `waConsent` = „ja“; Pipedrive-Notiz und Lieferungsmail enthalten den neuen Wortlaut; Leads aus dem alten Formular behalten `waConsent = "nein"`.
- **Deploy:** ab 20 Uhr.

### A2 Pipedrive: nur eigene Deals lesen, Zweck auf der Karte nennen (H2)
- **Stand 21.12.:** offen (`pipedrive.ts` unverändert, Karte nur gestalterisch geändert).
- **Stand 28.12.:** unverändert offen.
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
- **Stand 21.12.:** offen (Einstellung nur gestalterisch geändert, Satz fehlt).
- **Stand 28.12.:** unverändert offen.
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
- **Stand 21.12.:** offen.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:**
  1. `src/lib/kampagnen/anzeige-creative.ts:96` bis `:106` (Standardtexte) und `src/lib/kampagnen/anzeige-ki.ts:56` (`themaAusKurzname`: „jetzt vergleichen“): Ist `vermittlerTyp` „vertreter“, „prüfen lassen“ statt „vergleichen“ („Kfz-Beitrag gestiegen, jetzt prüfen lassen“; kfz-auto Unterzeile „Persönliche Prüfung, Termin per WhatsApp.“; kfz-mix Schritt „Tarif prüfen lassen“). Tier-Vorlage „Tarif vom Makler verglichen“ nur bei Maklern, sonst „Tarif persönlich geprüft“; „Kostenfrei vergleichen“ bei Vertretern „Kostenfrei prüfen lassen“.
  2. `anzeige-ki.ts:130` `KI_WINKEL`: „Wechselfrist bzw. Sonderkündigung“ ersetzen durch „Sonderkündigung nach Beitragserhöhung“; im Prompt ergänzen: „Keine Stichtage und keine Wechselfrist zum 30.11.“.
  3. Prüfung `pruefeKiVorschlag` (`anzeige-ki.ts:312` ff.) um zwei Regeln erweitern: (a) bei Vertretern Wortstamm „vergleich“ ablehnen; (b) Datumsangaben wie „bis 30.11.“, „nur bis“ ablehnen; (c) „günstiger“ nur zulassen, wenn im selben Satz „ob“, „vielleicht“ oder „prüfen“ steht (keine Zusage eines günstigeren Preises).
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1, 2 und 3 UWG ([gesetze-im-internet.de, UWG § 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); BGH „All Net Flat“, Einschränkung am Blickfang ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE318052015&psml=bsjrsprod.psml)).
- **Risiko:** gering bis mittel (Lohmann ist Allianz-Vertreter; „Vergleich“ weckt die Erwartung eines Marktvergleichs; Wechselfrist zum 30.11. ist seit 1.12. unwahr).
- **Texte (Anzeigen, Leads):** Kfz Vertreter, Bild kfz-auto:
  - Minimal: Titel „Kfz-Versicherung prüfen lassen?“, Unterzeile „Persönliche Prüfung Ihres Tarifs.“, Knopf „Termin wählen“.
  - Conversion [GEWÄHLT]: Titel „Kfz-Beitrag gestiegen?“, Unterzeile „Persönliche Prüfung, Termin per WhatsApp.“, Knopf „Jetzt prüfen lassen“.
  - Pflichtinhalte geprüft: keine Vergleichszusage, kein Stichtag, keine Preis- oder Ersparniszusage. Erfüllt.
- **Tests:** Unit für `themaAusKurzname` mit Vertreter und Makler; `pruefeKiVorschlag` lehnt „Jetzt vergleichen“ bei Vertreter, „nur bis 30.11.“ und „günstigerer Preis garantiert“ ab, lässt „Prüfen Sie, ob es günstiger geht“ zu.
- **Deploy:** ab 20 Uhr. Laufende Anzeigen bleiben unberührt; Ole prüft bestehende Kfz-Anzeigen (B3).

### A5 KI-Bilder: Kennzeichnung bei Meta setzen (H4)
- **Stand 21.12.:** offen.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/lib/kampagnen/anzeige-creative-server.ts`: Wird ein Bild über den Bild-Brief erzeugt (kein Stockfoto), am Anzeigenentwurf die KI-Kennzeichnung von Meta setzen, sofern die Marketing API das Feld anbietet; sonst im Admin beim Anlegen sichtbar „KI-Bild“ markieren und den Hinweis an Ole geben. Stockfoto bleibt Standard.
- **Norm:** Art. 50 Abs. 2 und 4 KI-VO ([EUR-Lex 32024R1689](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)), siehe H4.
- **Risiko:** gering.
- **Kundensichtbar:** nur das Meta-Label, kein eigener Text.
- **Tests:** Erzeugtes Bild trägt `foto.quelle = "ki"` und setzt die Kennzeichnung; Stockfoto nicht.
- **Deploy:** ab 20 Uhr.

### A6 Angebotsmail: von Hand geänderte Texte prüfen (H6)
- **Stand 21.12.:** offen (`offer-actions.ts` geändert, aber ohne `pruefeText`).
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/app/admin/vertrieb/offer-actions.ts` `eigenSauber`: zusätzlich `pruefeText` aus `src/lib/kampagnen/anzeige-creative.ts` (Garantie, Leistungszusage, Prozent) auf Betreff, Einleitung und Zusatz; bei Treffer Warnung in der Vorschau („Enthält eine Zusage, die nicht im Angebot steht. Bitte prüfen.“), Senden bleibt möglich. Fußzeile mit Pflichtangaben und Gültigkeitssatz bleiben fest (heute schon so, Test ergänzen).
- **Norm:** § 5 Abs. 1 UWG ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); § 35a GmbHG ([gesetze-im-internet.de, GmbHG](https://www.gesetze-im-internet.de/gmbhg/)).
- **Risiko:** gering.
- **Kundensichtbar:** nein (Warnung nur für Ole).
- **Tests:** eigene Einleitung mit „Garantie“ erzeugt Warnung; Mail enthält immer Registergericht, HRB, Geschäftsführer und „Das Angebot gilt bis“.
- **Deploy:** ab 20 Uhr.

### A7 Videolink: Google und Microsoft als Empfänger in Auskunft und Verzeichnis (H7)
- **Stand 21.12.:** offen.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/lib/vertrieb/datenschutz-recht.ts:204` ff. `EMPFAENGER_TEXT`: neuer Schlüssel `video` „Google (Google Workspace, Kalender und Google Meet) bzw. Microsoft (Microsoft Teams) für Videotermine, je nach gewähltem Termin“; gesetzt, wenn die Akte einen Termin mit Videolink hat. `docs/datenschutz.md:28` Vertrieb: Empfänger Google Ireland, Microsoft Ireland (Videotermine) und Anthropic (G14) ergänzen. Datenschutzerklärung der Webseite (nicht im Repo) mit gleichem Satz: Ole bzw. Webseiten-Sitzung.
- **Norm:** Art. 13 Abs. 1 lit. e, Art. 15 Abs. 1 lit. c, Art. 30 Abs. 1 lit. d DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering (unvollständige Auskunft ist ein eigener Verstoß, vgl. G1).
- **Kundensichtbar:** ja, in der Auskunft (Rechtstext, kein Marketing-Durchgang nötig, sachlich).
- **Tests:** Auskunft für Kontakt mit Teams-Termin nennt Microsoft, mit Meet-Termin Google.
- **Deploy:** ab 20 Uhr.

### A8 Erneut abbuchen: alte Rechnung sichtbar stornieren (H8)
- **Stand 21.12.:** offen (`voidInvoice` jetzt `orders.ts:93`, keine Mail).
- **Stand 28.12.:** unverändert offen.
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
- **Stand 21.12.:** offen, Stelle jetzt `offer-document.tsx:336`.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/components/offer-document.tsx:331` (am 07.12. Zeile 305): „umsatzsteuerfrei für geprüfte Vermittler“ ergänzen um „(ohne geprüften Registereintrag zzgl. 19 % USt.)“, wie schon in der Bestellmaske („Umsatzsteuerfrei nach Registerprüfung (sonst 19 %)“).
- **Norm:** § 4 Nr. 11 UStG, AGB-Abschnitt „Umsatzsteuer auf Leads“ (`src/lib/legal-texts.ts:197`); § 5 Abs. 1 UWG. Wortlaut: [gesetze-im-internet.de, UStG](https://www.gesetze-im-internet.de/ustg_1980/).
- **Risiko:** gering.
- **Text:** Minimal und gewählt gleich [GEWÄHLT]: „umsatzsteuerfrei für geprüfte Vermittler (ohne geprüften Registereintrag zzgl. 19 % USt.)“. Pflichtinhalte geprüft.
- **Tests:** Angebot mit erster Woche zeigt den Zusatz.
- **Deploy:** ab 20 Uhr.

### A10 Maklervollmacht per WhatsApp: Firma statt nur Person (H10)
- **Stand 21.12.:** offen (`templates.ts` hält v6).
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/lib/whatsapp/templates.ts` Vorlage `maklervollmacht` und `maklervollmacht_erinnerung` v7. Bevollmächtigt wird die Maklerfirma (`src/lib/maklervollmacht/texte.ts`), die Nachricht sagt heute „damit {Berater} Ihre bestehenden Verträge übernehmen … kann“. Neuer Platzhalter Firma; bis zur Meta-Freigabe bleibt v6.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); § 59 Abs. 3 VVG ([gesetze-im-internet.de, VVG](https://www.gesetze-im-internet.de/vvg_2008/)).
- **Risiko:** gering.
- **Text (Sie):**
  - Minimal: „damit {{2}} von {{3}} Ihre bestehenden Verträge übernehmen und für Sie betreuen kann, unterschreiben Sie hier bitte kurz digital die Maklervollmacht für {{3}}. Das dauert etwa 2 Minuten: {{4}} Vielen Dank!“
  - Conversion [GEWÄHLT]: „damit {{2}} von {{3}} Ihre bestehenden Verträge für Sie übernehmen und betreuen kann, fehlt nur noch Ihre Unterschrift unter der Maklervollmacht. Das geht digital in etwa 2 Minuten: {{4}} Vielen Dank!“ (Du-Fassung inhaltsgleich; Erinnerung mit „kurze Erinnerung:“ davor.)
  - Pflichtinhalte geprüft: Berater, Firma (Bevollmächtigte), Zweck, Link: enthalten. „Maklervollmacht für {{3}}“ fällt in der Conversion-Fassung weg; die Firma steht trotzdem als Bevollmächtigte im Satz „von {{3}}“ und im Dokument. Zulässig.
- **Neu 14.12.:** Seit 08.12. (Commits d709ad47, 6ac5f396) nennen die anderen Vorlagen „hier ist {Berater} von [Firma]“ mit dem Berater als Meta-Platzhalter (`BERATER_PLATZHALTER_AB`). Für v7 dasselbe Muster nutzen: Berater bleibt Platzhalter {{2}}, [Firma] fest je Kunde wie in den Kampagnen.
- **Tests:** Parameter v7 = Vorname, Berater, Firma, Link; ohne Firma Rückfall auf Inhabername; v6 bis zur Freigabe.
- **Deploy:** ab 20 Uhr, Vorlage vorher bei Meta einreichen (UTILITY).

### A11 Eigene Signatur: Hinweis auf Pflichtangaben (H11)
- **Stand 21.12.:** offen.
- **Stand 28.12.:** unverändert offen.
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
- **Stand 21.12.:** alle offen. A16: „zweiter Termin“ jetzt `fragen.ts:602`, `:603`, `:611` und weitere Stellen.
- **Stand 28.12.:** unverändert offen.
- **A12 (G4) Banner Datennutzung**, `src/lib/datennutzung.ts:34`, `DATENNUTZUNG_VERSION` hochzählen. Minimal: „Neu: Wir nutzen zusätzlich Amazon Web Services (Frankfurt) für KI-Funktionen. Außerdem fließen Muster und Ergebnisse Ihrer Anzeigen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Widerspruch innerhalb von 14 Tagen möglich.“ Conversion [GEWÄHLT]: „Neu: Ihre Anzeigen lernen von den Erfahrungen anderer Kunden. Muster und Ergebnisse Ihrer Anzeigen fließen in Anzeigen anderer Kunden ein und umgekehrt, ohne Namen, Fotos, Logos oder Zahlen. Für KI-Funktionen nutzen wir zusätzlich Amazon Web Services (Frankfurt). Widerspruch innerhalb von 14 Tagen möglich.“ Norm §§ 305c, 307 Abs. 1 S. 2 BGB ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)). Risiko mittel. Tests: Banner erscheint mit neuer Version erneut, Nachweis speichert Wortlaut.
- **A13 (G3) Anzeigenlernen nur aus informierten Quellen**, `src/lib/anzeigenlernen.ts:17` ff., `src/lib/kampagnen/context.ts:52` ff., `src/app/api/ops/kampagne/route.ts:110` ff. (vorlagenVon nimmt weiter jeden Kunden): Quelle nur Ole-/Testkonten oder Kunden, deren Inhaber das Banner der aktuellen Version seit mindestens 14 Tagen gesehen und nicht widersprochen hat; Deibel (NDA) nur mit gespeicherter Zustimmung. Norm § 4 Abs. 2 Nr. 2 GeschGehG ([§ 4](https://www.gesetze-im-internet.de/geschgehg/__4.html)), §§ 23, 44b UrhG ([UrhG](https://www.gesetze-im-internet.de/urhg/)). Risiko mittel. Tests: Quelle ohne Banner bzw. unter 14 Tagen ergibt 422 mit Meldung.
- **A14 (G6) Meta-Formular-Einwilligung nur mit Inhalt**, `src/lib/einwilligung-knopf-server.ts:16` ff., `src/lib/einwilligung-leadformular.ts:70` ff.: `waConsent` „ja“ nur, wenn der Text „WhatsApp“ und den Vermittler nennt; Textversion `…-knopf-fremd`; nicht rückwirkend. Norm § 7 Abs. 2 Nr. 2 UWG, Art. 7 Abs. 1 DSGVO. Risiko gering bis mittel. Tests wie 30.11.
- **A15 (G7) Formular-Einwilligung mit SMS**, `src/lib/einwilligung-leadformular.ts:84`, `CONSENT_VERSION` hochzählen. Minimal: „Ihr Angebot und Ihren Termin erhalten Sie per WhatsApp, SMS, E-Mail oder Telefon.“ Conversion [GEWÄHLT]: „Ihr Angebot und Ihren Termin erhalten Sie schnell und bequem per WhatsApp, SMS, E-Mail oder Telefon.“ Rest unverändert. Risiko gering.
- **A16 (G9) Nachhaken nach „Lieber im Termin“**, `src/lib/vorbereitung/fragen.ts:599`, `:600`, `:608`, `:609`: „dann wird meist ein zweiter Termin nötig“ raus. Conversion [GEWÄHLT]: „Klar, gern im Termin! Nur als Tipp: Mit zwei Fotos, Fahrzeugschein und letzte Rechnung Ihrer Versicherung, kann {Person} Ihren Beitrag schon vorab rechnen. Möchten Sie die kurz schicken oder lieber im Termin?“ Knöpfe „Fotos jetzt senden“ / „Lieber im Termin“. Höchstens einmal, nie bei Kranken, BU, Leben. Norm § 5 Abs. 1 UWG, Art. 7 Abs. 4 DSGVO. Risiko gering.
- **A17 (G11) Wochen-Mail an das Team**, Schalter zu `src/lib/team-woche.ts`: „Hält Ihr Team jede Woche auf dem Laufenden. Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vor dem Einschalten darüber.“ [GEWÄHLT]. Norm Art. 13 DSGVO. Risiko gering bis mittel.
- **A18 (G14)** `docs/datenschutz.md:28` Anthropic (und nach A7 Google, Microsoft) als Empfänger beim Vertrieb; Stand zu F10 (`zahlen-tipps-server.ts`), F11 (`gesundheitsdaten.ts:63`, `:81`), F18 (`docs/datenschutz.md:28`, „mutmaßliche Einwilligung B2B“) melden. Alle drei unverändert.
- **A19 (G12) nur Rückfrage:** Wer ist im Policen-v2-Pilot (`POLICEN_FLOW_KUNDEN`)? Liegt Anlage 2 bei CL Capital Living vor?


### A20 Lauf-Tabelle für Käufer: Link widerrufbar und befristet (I1)
- **Stand 21.12.:** offen (`lauf-export.ts` unverändert).
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/lib/ppl/lauf-export.ts`, `src/app/api/ppl/lauf/[token]/route.ts`, `src/app/admin/ppl/bezug/[id]/lauf-tabelle.tsx` (Commits fbe69fa5, cc577b7f). Heute ist der Token ein HMAC aus der Bezug-ID mit `ENCRYPTION_KEY`, ohne Datenbankfeld: Er gilt unbegrenzt, lässt sich nur durch Tausch des Schlüssels sperren (der auch andere Daten schützt) und liefert ohne Anmeldung Name, Telefon, E-Mail und alle Formularantworten aller Leads des Laufs (beim Katzenprodukt auch Gesundheitsangaben des Tiers). Änderung:
  1. Token als Zufallswert in der Datenbank je Bezug (z. B. `LeadSubscription.laufTokenHash`, gespeichert nur der Hash), mit Ablauf (Ende des Laufs plus 30 Tage) und Knopf „Link sperren und neu erzeugen“ in der Karte.
  2. Jeder Abruf wird mit Zeit und IP-Kürzel protokolliert (Audit `ppl.lauf.abruf`, ohne Inhalt); Anzeige „zuletzt abgerufen“ in der Karte.
  3. Nur Bezüge, deren Kunde der Weitergabe zugestimmt hat (Lieferweg E-Mail oder Pipedrive aktiv), und nur Leads mit `erasedAt = null` (heute schon so, Test ergänzen). Nach Widerruf oder Löschung eines Leads verschwindet die Zeile beim nächsten Abruf.
  4. Rate-Limit eigener Schlüssel statt `offerAccept`.
- **Norm:** Art. 5 Abs. 1 lit. f, Art. 25 Abs. 1, Art. 32 Abs. 1 lit. b und Abs. 4 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). Art. 25 Abs. 2 [LDH, 07.12.]: Daten nicht ohne Eingreifen der Person einer unbestimmten Zahl von Personen zugänglich machen.
- **Risiko:** gering bis mittel (wer den Link hat, etwa durch Weiterleiten des Sheets, sieht dauerhaft alle Leads; Sperren heute nicht möglich).
- **Text in der Admin-Karte (nur Ole):**
  - Minimal: „Link gültig bis {Datum}. Wer ihn hat, sieht Namen, Telefonnummern und Antworten aller Leads dieses Laufs. Nur an den Käufer geben.“
  - Conversion [GEWÄHLT]: „Nur an {Käufer} schicken: Wer den Link hat, sieht alle Leads mit Kontaktdaten. Gültig bis {Datum}, jederzeit sperrbar.“ Knopf: „Link sperren und neu erzeugen“.
  - Satz für die Mail an den Käufer (Ole schickt sie): Conversion [GEWÄHLT] „Ihre Leads laufend als Tabelle: In Google Sheets in Zelle A1 einfügen, die Tabelle aktualisiert sich selbst. Bitte nicht weitergeben, der Link zeigt alle Kontaktdaten. Gültig bis {Datum}.“
  - Pflichtinhalte geprüft: Inhalt des Links, Weitergabeverbot, Ablauf, Sperrmöglichkeit: enthalten.
- **Tests:** abgelaufener oder gesperrter Token ergibt 404; neuer Token nach „sperren“ funktioniert, alter nicht; gelöschter Lead fehlt in der CSV; Abruf schreibt Audit ohne Inhalt; CSV-Schutz gegen Formeln bleibt (vorhandener Test).
- **Deploy:** ab 20 Uhr. Danach Marco den neuen Link schicken, alter Link wird ungültig.

### A21 Vertragstexte: keine Lastschrift mehr versprechen, wo nur Karte geht (I2)
- **Stand 21.12.:** offen. **Ergänzung 21.12. (J11):** Seit 46406ae9 kann Ole die Lastschrift je Angebot freischalten (`allowSepa`). Alle Umstellungen unten nur, wenn **weder** `acceptedAt` **noch** `allowSepa` gesetzt ist, wie in `zahlwegText` (`offer-document.tsx:156`). Zeilen jetzt 1281 und 1302; in `kundenkonto.ts` zusätzlich `:234` und `:235` („abgerechnet wöchentlich per Lastschrift“), dort „abgerechnet wöchentlich über Ihre hinterlegte Zahlungsart“ [GEWÄHLT] bzw. Du-Form. Test: Angebot mit `allowSepa` behält „Lastschrift“.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** Seit 09.12. keine neue Lastschrift (`src/lib/zahlart.ts`, Commit b2dd3f79). `zahlwegText` in `src/components/offer-document.tsx` ersetzt nur „per SEPA-Lastschrift oder Karte“. Weiter steht vor der Annahme: Zeile 1266 „(auch für die wöchentliche Lastschrift)“, Zeile 1287 „Leads werden wöchentlich per Lastschrift abgerechnet, wie oben beschrieben.“; Angebotsmail Kundenkonto `src/lib/ppl/kundenkonto.ts:170` „Abrechnung wöchentlich per Lastschrift“. Für noch nicht angenommene Angebote (wie `zahlwegText`, `acceptedAt` leer) umstellen; angenommene Angebote behalten ihren Text. Die AGB-Stelle ist Teil B (B7).
- **Norm:** § 305c Abs. 2 BGB (Zweifel bei der Auslegung gehen zu Lasten des Verwenders) [LDH, 14.12.] ([BGB](https://www.gesetze-im-internet.de/bgb/)); § 307 Abs. 1 S. 2 BGB (Transparenz) [LDH, 24.11.] ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)).
- **Risiko:** gering (widersprüchliche Zahlungsregel im Vertrag; im Streit gilt die kundenfreundlichere Auslegung).
- **Texte:**
  - Zeile 1266 Minimal und [GEWÄHLT]: „(auch für die wöchentliche Abrechnung)“.
  - Zeile 1287 Minimal: „Leads werden wöchentlich über Ihre hinterlegte Zahlungsart abgerechnet, wie oben beschrieben.“ Conversion [GEWÄHLT]: „Leads rechnen wir wöchentlich über Ihre hinterlegte Karte ab, wie oben beschrieben.“
  - `kundenkonto.ts:170` Conversion [GEWÄHLT]: „Abrechnung wöchentlich über Ihre hinterlegte Karte: Leads der Vorwoche × Preis je Lead, …“ (Rest unverändert).
  - Pflichtinhalte geprüft: Zahlweg, Rhythmus, Berechnungsgrundlage: enthalten.
- **Tests:** Angebot Kundenkonto vor Annahme enthält kein „Lastschrift“; angenommenes Angebot unverändert (Snapshot); Mailtext Kundenkonto ohne „Lastschrift“.
- **Deploy:** ab 20 Uhr.

### A22 PPL-Lieferung: Hinweis auf die Erstinformation nach dem ersten Anruf (I8)
- **Stand 21.12.:** offen. Gilt auch für das neue Format „crm“ (A28): dort als Feld `hinweis` oder in der Begleitmail.
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** Lieferungsmail an den Käufer (`src/lib/ppl/delivery.ts`, Abschnitt nach der Einwilligung, Zeilen 246 und 291) und Pipedrive-Notiz (`src/lib/ppl/pipedrive.ts:203` ff.): eine Zeile unter der Einwilligung. Käufer wie Marco Rutsch und CL rufen die Leads an; die App schreibt Pipedrive- und Mail-Leads nicht selbst an, die Erstinformation (H12) kommt also nur vom Käufer.
- **Norm:** § 15 VersVermV ([§ 15](https://www.gesetze-im-internet.de/versvermv_2018/__15.html)) und § 16 Abs. 4 VersVermV [LDH, 14.12.] ([§ 16](https://www.gesetze-im-internet.de/versvermv_2018/__16.html)): Bei telefonischem Kontakt ist die Mitteilung unmittelbar nach dem ersten Geschäftskontakt zu erteilen, auf Papier oder nach Abs. 2 elektronisch.
- **Risiko:** gering für performancegrowth (Pflicht des Käufers); senkt aber das Risiko, dass ein fehlerhafter Erstkontakt auf das Formular zurückfällt.
- **Text:**
  - Minimal: „Hinweis: Senden Sie dem Kunden Ihre Erstinformation unmittelbar nach dem ersten Anruf (§ 16 Abs. 4 VersVermV).“
  - Conversion [GEWÄHLT]: „Tipp für den Erstkontakt: Direkt nach dem Anruf Ihre Erstinformation per E-Mail oder WhatsApp schicken. Das ist Pflicht (§ 16 Abs. 4 VersVermV) und wirkt gleich professionell.“
  - Pflichtinhalte geprüft: Zeitpunkt (unmittelbar nach dem Anruf), Weg (elektronisch), Norm: enthalten. Kein Endkunden-Text.
- **Tests:** Lieferungsmail und Pipedrive-Notiz enthalten die Zeile; Kundenbereich-Lieferung (App schreibt selbst an) ohne die Zeile.
- **Deploy:** ab 20 Uhr.

### A23 Kampagnen-KI: kein „unabhängig“ bei Maklern (I9)
- **Stand 21.12.:** offen (`agents.ts` unverändert).
- **Stand 28.12.:** unverändert offen.
- **Was und wo:** `src/lib/kampagnen/agents.ts:79`: „Versicherungsmakler, unabhängig, vergleicht mehrere Versicherer“ ersetzen durch „Versicherungsmakler, vergleicht Angebote mehrerer Versicherer“ und im Regelteil des Prompts ergänzen: „Nie „unabhängig“ oder „neutral“ für den Vermittler schreiben.“ In `VERBOTEN` (`src/lib/kampagnen/anzeige-creative.ts:182` ff.) eine Regel `[/unabh(ä|ae)ngig|\bneutral(e|er)?\b/i, "Unabhängigkeit"]`; dieselbe Sperre in `pruefeKiVorschlag` (`anzeige-ki.ts:312` ff.).
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); OLG Dresden, 28.10.2025, 14 U 1740/24 ([justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)): „unabhängiger Versicherungsmakler“ irreführend, wenn Vergütung vom Versicherer fließt.
- **Risiko:** gering bis mittel.
- **Texte (Anzeigen Makler, Beispiel Zahn):**
  - Minimal: „Ihr Versicherungsmakler vergleicht Tarife mehrerer Versicherer.“
  - Conversion [GEWÄHLT]: „Mehrere Versicherer, ein Ansprechpartner: Ihr Makler vergleicht für Sie.“
  - Pflichtinhalte geprüft: Makler als Rolle, Vergleich mehrerer Versicherer (zutreffend nach § 60 Abs. 1 VVG), keine Unabhängigkeits- oder Ersparniszusage: erfüllt.
- **Tests:** `pruefeText("Ihr unabhängiger Makler")` lehnt ab; „Ihr Makler vergleicht für Sie“ geht durch; Prompt-Snapshot ohne „unabhängig“.
- **Deploy:** ab 20 Uhr. Laufende Anzeigen bleiben unberührt (B3).

### Nachtrag 15.12. zu A17: Wochen-Mail, Hinweis auf den Betriebsrat (Text)
- **Stand 21.12.:** offen (Schalter zeigt „Montags: Anrufe, Termine und fällige Wiedervorlagen je Person“ ohne den Text).
- **Stand 28.12.:** unverändert offen.
- **Was:** Der Schaltertext aus A17 bekommt einen Satz zum Betriebsrat. Sonst unverändert.
- **Wo:** Schalter zu `src/lib/team-woche.ts` (Einstellungen, Erinnerungen und Aufgaben), wie A17.
- **Norm:** BAG 16.7.2024, Headset-System als technische Einrichtung zur Überwachung nach § 87 Abs. 1 Nr. 6 BetrVG [LDH, 15.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KARE600069331&psml=bsjrsprod.psml)); EuGH 30.3.2023, C-34/21: nationale Beschäftigtendatenschutz-Regeln nur, wenn Art. 88 Abs. 2 DSGVO erfüllt ist [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0034)). Rechtsgrundlage beim Kunden daher Art. 6 Abs. 1 DSGVO, nicht § 26 BDSG; in Texten von performancegrowth § 26 BDSG nicht nennen (im Code nicht gefunden, nur zur Vorsicht).
- **Risiko:** gering (die meisten Agenturen haben keinen Betriebsrat; wer einen hat, braucht dessen Zustimmung vor dem Einschalten).
- **Texte:**
  - Minimal: „Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vorher. Gibt es einen Betriebsrat, stimmen Sie die Mail vorher mit ihm ab.“
  - Conversion [GEWÄHLT]: „Hält Ihr Team jede Woche auf dem Laufenden. Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vor dem Einschalten darüber; gibt es bei Ihnen einen Betriebsrat, stimmen Sie sie vorher mit ihm ab.“
  - Pflichtinhalte geprüft: Zahlen je Person benannt, Information der Beschäftigten (Art. 13 DSGVO), Hinweis auf Mitbestimmung: erfüllt.
- **Tests:** Snapshot des Schaltertexts. **Deploy:** ab 20 Uhr, zusammen mit A17.

### A24 Terminstrecke: „ob“ statt „wo Sie sparen können“ (J1, neu 21.12.)
- **Was und wo:** `src/lib/termin-strecke-texte.ts:133` (`sparSatz`, wird {{4}} der Vortags-Erinnerung `reminder` v6, `src/lib/whatsapp/templates.ts:496`) und `:82` (`bestaetigungsBetreffKomplettcheck`). Kommentare `:78` und `templates.ts:229` mitziehen. Die Vorlage selbst ändert sich nicht ({{4}} ist Variable); falls der Beispieltext der Einreichung bei Meta den alten Satz enthält, Beispiel bei der nächsten Einreichung anpassen. Der Policen-Schritt (`:277`, „wo Sie vielleicht sparen können“) bleibt.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1 UWG ([gesetze-im-internet.de, UWG § 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); BGH 3.7.2014 „Wir zahlen Höchstpreise“, Beweislast für eigene Angaben [LDH, 15.12.] ([NeuRIS](https://testphase.rechtsinformationen.bund.de/suche/KORE301672014)); Hausregel: keine unbelegte Ersparnis.
- **Risiko:** gering bis mittel.
- **Texte (Sie, Du inhaltsgleich):**
  - Minimal: „prüft mit Ihnen, ob Sie bei Ihren Versicherungen sparen können.“ / Betreff „{Tag}, {Uhr}: Termin mit {Berater}“.
  - Conversion [GEWÄHLT]: „schaut mit Ihnen, ob und wo Sie bei Ihren Versicherungen sparen können.“ (Du: „schaut mit dir, ob und wo du bei deinen Versicherungen sparen kannst.“) / Betreff „{Tag}, {Uhr}: {Berater} schaut, ob Sie sparen können“ (Du: „… schaut, ob du sparen kannst“).
  - Pflichtinhalte geprüft: keine Zusage einer Ersparnis, Termin, Berater, Zweck: erfüllt. Erinnerung bleibt ohne weitere Werbung (BGH VI ZR 225/17 [LDH, 14.12.]).
- **Tests:** Snapshot `sparSatz` Sie und Du enthält „ob“; Betreff Komplettcheck enthält „ob Sie sparen“; Parameter {{4}} der Vorlage v6 mit neuem Satz.
- **Deploy:** ab 20 Uhr.

### A25 Meta-Fenster: Facebook-SDK erst beim Klick, keine App-Events, Hinweis (J2, neu 21.12.)
- **Was und wo:** `src/components/whatsapp-meta-signup.tsx`.
  1. `ladeSdk` nicht mehr im `useEffect` beim Anzeigen (`:81`), sondern erst im Klick auf „Mit Facebook verbinden“ (Ladezustand am Knopf; Popup danach im selben Klick öffnen, notfalls zweiter Klick „Fenster öffnen“). Den `message`-Listener weiter beim Anzeigen setzen, er lädt nichts.
  2. `FB.init` mit `autoLogAppEvents: false` (`:36`).
  3. Hinweis unter dem Knopf mit Link auf die Datenschutzerklärung (performancegrowth.de/datenschutz).
  4. Der PG-Entwurf vom 19.12. (`docs/recht/2026-12-19-whatsapp-meta-fenster-datenweitergabe-ENTWURF.md`) schlägt einen Abschnitt in `src/lib/datenschutz-vermittler.ts` vor: **nicht dort** (das ist der Hinweis an Leads). Der Absatz unten gehört in die Website-Datenschutzerklärung von performancegrowth (nicht im Repo, Ole bzw. Webseiten-Sitzung).
- **Norm:** § 25 Abs. 1, Abs. 2 Nr. 2 TTDSG/TDDDG [LDH, 21.12.] ([gesetze-im-internet.de, § 25](https://www.gesetze-im-internet.de/ttdsg/__25.html)); OLG Frankfurt 6 U 192/23 [LDH, 21.12.] ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE240000913)); OLG Dresden 4 U 292/25, Leitsätze 3, 4 [LDH, 21.12.] ([justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)); Art. 13, 26 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering bis mittel.
- **Text unter dem Knopf:**
  - Minimal: „Mit dem Verbinden öffnet sich ein Fenster von Meta. Dort geben Sie Ihre WhatsApp-Nummer für performancegrowth und unseren Partner 360dialog frei. Meta erhält dabei technische Daten Ihres Browsers. Wir speichern nur die Kennungen von Konto und Nummer, keine Facebook-Zugangsdaten. Datenschutz“
  - Conversion [GEWÄHLT]: „Sie geben Ihre Nummer im Fenster von Meta für uns und 360dialog frei. Meta erhält dabei technische Daten Ihres Browsers; Ihre Facebook-Zugangsdaten sehen und speichern wir nicht. Mehr in der Datenschutzerklärung.“
  - Pflichtinhalte geprüft: Empfänger (Meta, 360dialog, performancegrowth), Datenart (technische Browserdaten), was gespeichert wird bzw. nicht (keine Zugangsdaten; Kennungen in der Datenschutzerklärung), Link: erfüllt. „Kennungen von Konto und Nummer“ steht in der Conversion-Fassung nur hinter dem Link; zulässig, weil der Absatz unten es nennt.
- **Absatz für die Website-Datenschutzerklärung (Ole, fehlende Angabe, Sachtext):** „WhatsApp verbinden über Meta. Wählen Sie im Kundenbereich „Mit Facebook verbinden“, laden wir erst dann das JavaScript SDK von Meta Platforms Ireland Ltd. Im Fenster von Meta melden Sie sich bei Facebook an und geben Ihr WhatsApp-Business-Konto und Ihre Nummer für uns und unseren Partner 360dialog GmbH frei. Meta erhält dabei technische Daten Ihres Browsers (z. B. IP-Adresse, Gerätedaten, Cookies von Meta). Wir erhalten und speichern nur die Kennungen Ihres WhatsApp-Business-Kontos und Ihrer Nummer, nicht Ihre Facebook-Zugangsdaten und kein Zugriffstoken. Rechtsgrundlage ist die Erfüllung des Vertrags (Art. 6 Abs. 1 lit. b DSGVO); das Speichern und Auslesen im Browser ist für den von Ihnen gewünschten Dienst unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Für die Datenerhebung im Fenster sind wir und Meta gemeinsam verantwortlich, die weitere Verarbeitung bei Meta richtet sich nach der Datenrichtlinie von Meta. Meta kann Daten in die USA übermitteln (EU-US Data Privacy Framework, Art. 45 DSGVO).“
- **Tests:** Ohne Klick wird `connect.facebook.net` nicht angefragt (Test mit gemocktem `document.createElement`); nach Klick Aufruf mit `autoLogAppEvents: false`; Hinweistext im Snapshot; Fehlerweg „blockiert“ funktioniert weiter.
- **Deploy:** ab 20 Uhr. Bis A25 und der Website-Absatz live sind, „Meta-Fenster bei uns“ nur für Testkunden (B9).

### A26 Datenlöschseite: Abschnitt Facebook-Login beim Verbinden (J3, neu 21.12.)
- **Was und wo:** `src/app/rechtliches/datenloeschung/page.tsx`, neuer Abschnitt nach „Sie sind Kunde von performancegrowth“ (`:55`) und Satz im englischen Teil (`:79`).
- **Norm:** Art. 12, 13, 17 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); Pflichtangabe der Meta-App (ohne Fundstelle).
- **Risiko:** gering.
- **Text (Rechtstext, sachlich, kein Marketing-Durchgang nötig):** Überschrift „Sie haben WhatsApp über Facebook verbunden“. „Beim Verbinden speichern wir nur die Kennungen Ihres WhatsApp-Business-Kontos und Ihrer Nummer, keine Facebook-Zugangsdaten und kein Zugriffstoken. Zum Löschen trennen Sie die Verbindung im Kundenbereich unter Einstellungen › WhatsApp oder schreiben an {E-Mail}; wir löschen die Kennungen innerhalb von 30 Tagen. Die App „performancegrowth Messaging“ entfernen Sie zusätzlich in Facebook unter Einstellungen › Apps und Websites.“ Englisch: „If you connected WhatsApp via Facebook, we only store the IDs of your WhatsApp Business account and phone number, no Facebook login data and no access token. To delete them, disconnect WhatsApp in your account settings or email {E-Mail}; we delete them within 30 days. You can also remove the app in Facebook under Settings › Apps and Websites.“ Den Menüpfad im Kundenbereich bitte an den tatsächlichen anpassen.
- **Tests:** Snapshot der Seite.
- **Deploy:** ab 20 Uhr.

### A27 Datenschutzhinweis für Leads: SMS-Ersatz, Fragen auf der Buchungsseite, AWS Bedrock (J4, neu 21.12.)
- **Was und wo:** `src/lib/datenschutz-vermittler.ts` (Fassung `DATENSCHUTZ_VERMITTLER_VERSION` „20.11.2026“ hochzählen auf das Deploy-Datum): Satz `:74` ersetzen, Abschnitt „Erinnerungen und E-Mails“ (`:99` ff.) ergänzen, Abschnitt „KI-Verarbeitung“ (`:78` ff.) und Empfängerliste (`:115`) um AWS Bedrock ergänzen, Abschnitt zu freiwilligen Angaben um die Fragen auf der Buchungsseite. `src/lib/legal-texts.ts:912` Zweck von seven.io erweitern. Nur fehlende Angaben, keine neue Verarbeitung.
- **Norm:** Art. 13 Abs. 1 lit. c und e DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); BGH VI ZR 134/15 [LDH, 21.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302822016&psml=bsjrsprod.psml)): Service-Mails bleiben ohne Werbung.
- **Risiko:** gering.
- **Texte (Rechtstexte, sachlich; Marketing-Durchgang nur auf Verständlichkeit):**
  - Statt `:74`: „Kommt eine Nachricht per WhatsApp nicht an (etwa ohne WhatsApp, ohne Einwilligung oder nach Abmeldung), senden wir sie per E-Mail. Am Tag des Termins und wenn der Berater Sie nicht erreicht, kann zusätzlich eine SMS kommen (seven communications GmbH & Co. KG). Diese Nachrichten betreffen nur Ihren Termin und enthalten keine Werbung.“
  - Ergänzung „Erinnerungen und E-Mails“: „Bestätigung, Erinnerungen und Hinweise zum Termin, etwa dass der Berater Sie gerade angerufen hat, kommen per WhatsApp, E-Mail oder SMS (Art. 6 Abs. 1 lit. b DSGVO, hilfsweise lit. f).“
  - Ergänzung freiwillige Angaben: „Nach der Buchung können Sie auf der Bestätigungsseite freiwillig Fragen zu Ihrem Anliegen beantworten (bei Sachversicherungen etwa Fahrzeug, Wohnfläche oder Vorschäden). Fragen zu Ihrer Gesundheit stellen wir dort nicht.“
  - KI und Empfänger: „… an einen KI-Dienst (Anthropic, PBC, oder Amazon Web Services EMEA SARL mit Rechenzentrum in Frankfurt) übermittelt.“ und in `:115` „Anthropic, PBC, Amazon Web Services EMEA SARL (Region Frankfurt) und OpenAI Ireland Ltd. (KI)“.
  - `SUBPROCESSORS` seven.io: „Versand von SMS an Leads zu Terminen (Link zur Terminwahl, Bestätigung, Erinnerung, Hinweis nach Anrufversuch), wenn WhatsApp nicht möglich ist, und am Termintag“.
  - Pflichtinhalte geprüft: Empfänger, Zweck, Kanal, Rechtsgrundlage, keine Werbung: erfüllt.
- **Tests:** Snapshot der Hinweisseite mit neuer Version; Text nennt SMS, Bedrock, Buchungsfragen; `SUBPROCESSORS`-Snapshot.
- **Deploy:** ab 20 Uhr.

### A28 Webhook „crm“: Einwilligungsnachweis mitschicken (J8, neu 21.12.)
- **Was und wo:** `src/lib/ppl/delivery.ts:406` `crmWebhookBody` und Aufruf `:314`: in `custom_fields` zusätzlich `einwilligung_text` (Text aus `einwilligungFuer`, `:167`) und `einwilligung_zeit` (ISO 8601), dazu `hinweis_erstinformation` mit dem Satz aus A22. Nimmt das CRM keine weiteren Felder an (400 o. ä.), Lieferung trotzdem ausführen und den Nachweis wie beim Standard per Mail mit PDF an den Käufer schicken; im Admin vermerken.
- **Norm:** Art. 7 Abs. 1 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); § 7 Abs. 2 Nr. 1 UWG ([gesetze-im-internet.de, UWG](https://www.gesetze-im-internet.de/uwg_2004/)); AG Bonn 82 OWi 400 Js 792/13 [LDH, 21.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2013/82_OWi_400_Js_792_13_362_13_Urteil_20131119.html)).
- **Risiko:** gering bis mittel.
- **Kundensichtbar:** nur für den Käufer (Feldinhalt ist der vorhandene Einwilligungstext, kein neuer Text).
- **Tests:** `crmWebhookBody` enthält Text und Zeit, bei fehlendem Nachweis `null`; Lieferung bei abgelehntem Zusatzfeld läuft mit Mail-Nachweis weiter.
- **Deploy:** ab 20 Uhr, vorher Huck (über Ole) fragen, ob die Felder ankommen.

### A29 Assistent: nur Termin und Vorbereitung, themenfremde Fragen höflich ablehnen (J10, neu 21.12.)
- **Was und wo:** `src/lib/whatsapp/bot.ts`, Regelteil des Prompts (bei `:451` ff.): „Du hilfst nur bei Termin, Vorbereitung und Fragen zum Ablauf mit {Berater}. Allgemeine Fragen, Hausaufgaben, Texte, Rechnen, Programmieren oder andere Themen beantwortest du nicht, sondern sagst kurz, wofür du da bist, und bietest einen Termin an.“ Feste Antwort als Beispiel im Prompt.
- **Norm:** WhatsApp Business Solution Terms, Abschnitt „AI Providers“, seit 15.01.2026 [Web] ([whatsapp.com](https://www.whatsapp.com/legal/business-solution-terms/preview?lang=en)); Art. 50 Abs. 1 KI-VO [LDH, 30.11.] ([EUR-Lex 32024R1689](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689)).
- **Risiko:** gering.
- **Texte (Antwort an den Lead):**
  - Minimal: „Dabei kann ich leider nicht helfen. Ich kümmere mich um Ihren Termin mit {Berater} und die Vorbereitung.“
  - Conversion [GEWÄHLT]: „Da muss ich passen, ich bin nur für Ihren Termin mit {Berater} da. Soll ich Ihnen gleich eine Zeit vorschlagen?“ (Du: „Da muss ich passen, ich bin nur für deinen Termin mit {Berater} da. Soll ich dir gleich eine Zeit vorschlagen?“)
  - Pflichtinhalte geprüft: keine Antwort auf das fremde Thema, Zweck des Assistenten, Berater genannt; KI-Hinweis bleibt wie bisher: erfüllt.
- **Tests:** Prompt-Snapshot mit der Regel; Bot-Test „Schreib mir ein Gedicht“ ergibt Ablehnung mit Terminangebot (gemocktes Modell, nur Prompt-Prüfung).
- **Deploy:** ab 20 Uhr.

---

### A30 Katzen-Formular: Verantwortlicher und Erstinformation in den Text, Ort in der Partnerliste (M1, neu 28.12.)
- **Was und wo:** Das seit 23.12. laufende Formular „Pfotenschutz“ nennt nicht, wer die Daten weitergibt („wir“), und fragt keine Zustimmung zur elektronischen Erstinformation ab. Neues Meta-Formular mit dem Text unten anlegen (Formulare sind nach Veröffentlichung nicht änderbar), unter Liefern › Formulare auf „Pay-per-Lead“ zuordnen, altes Formular abschalten, sobald das neue liefert. Beim Katzen-Abnehmer ohne Ort den Ort nachtragen (Partner-Angaben am Kunden); bis dahin zeigt `/partner/katze` bei ihm keinen Ort, obwohl der Formulartext „Name, Ort und Registernummer“ verspricht.
- **Norm:** Art. 4 Nr. 11, Art. 7, Art. 13 Abs. 1 lit. a DSGVO; § 7 Abs. 2 Nr. 1 UWG; § 16 Abs. 2 Nr. 2 lit. b, Abs. 3 VersVermV; LG Düsseldorf 33 O 95/13 (Einzelheiten in `rechtspruefung-2026-12-28.md`, M1).
- **Text [CONVERSION folgt]** (Endkunde, Meta-Sofortformular, Feld „Eigener Hinweis“ vor „Senden“, Sie-Form; Titel bleibt „Letzter Schritt: Tippen Sie unten auf „Senden““):
  „Mit Tippen auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (haftungsbeschränkt) (performancegrowth) Ihre Angaben an einen Versicherungsvermittler aus unserer Partnerliste weitergibt und dieser Sie zu Ihrer Anfrage zur Katzenversicherung per Telefon, E-Mail oder WhatsApp kontaktiert. Partnerliste mit Name, Ort und Registernummer: https://app.performancegrowth.de/partner/katze. Seine Erstinformation erhalten Sie elektronisch per E-Mail oder Link. Widerruf jederzeit per E-Mail an ole.kannapinn@performancegrowth.de oder mit „STOPP“ an den Vermittler. Datenschutz: https://performancegrowth.de/datenschutz“
  - Pflichtinhalte: Verantwortlicher mit Firma; Empfänger (ein Vermittler aus der Partnerliste, Link); Zweck (Anfrage Katzenversicherung); Kanäle Telefon, E-Mail, WhatsApp; Handlung „Senden“; Zustimmung zur elektronischen Erstinformation; Widerruf mit Weg und Empfänger; Datenschutzlink. Die Datenschutz-URL vor dem Anlegen gegen die Website prüfen.
- **Tests:** Lead aus dem neuen Formular hat `consentData` mit diesem Wortlaut und `kanaele` Telefon, E-Mail, WhatsApp; `waConsent` „ja“; Pipedrive-Notiz und Lieferungsmail zeigen den Wortlaut.
- **Deploy:** kein Code; Formular jederzeit, Abschalten des alten erst nach erstem Lead aus dem neuen.

### A31 Einwilligung „Tippen auf „Senden““ erkennen (M2, neu 28.12.)
- **Was und wo:** `src/lib/einwilligung-leadformular.ts:70` ff. (`knopfEinwilligungAus`): Die Knopf-Einwilligung wird nur am Titel `KNOPF_TITEL` oder am Text „Klick auf „Senden““ erkannt. Den regulären Ausdruck auf „(Klick|Tippen) auf „Senden““ erweitern (gleiches für „Mit Tippen auf“). Dann je Katzen-Pool-Lead seit 23.12. im Admin prüfen, ob `PoolLead.consentData` gesetzt ist; wenn nicht, `knopfEinwilligungNachtragen` für das Formular einmal laufen lassen (gilt für künftige Leads) und Ole die Zahl der Leads ohne Nachweis melden.
- **Norm:** Art. 7 Abs. 1 DSGVO (Nachweis); § 7 Abs. 2 Nr. 1 UWG.
- **Text:** keiner (kein sichtbarer Text).
- **Tests:** Text „Mit Tippen auf „Senden“ willigen Sie ein …“ mit beliebigem Titel ergibt `knopf: true`; alter Text mit „Klick“ unverändert; Text ohne „Senden“ bleibt `null`.
- **Deploy:** ab 20 Uhr.

### A32 Sentry: Schwärzung der Messungen (Spans) auf Live (M3, neu 28.12.)
- **Was und wo:** Commit 702c32f0 (Staging: `src/lib/sentry-redact.ts` `scrubSpan`, `beforeSendSpan` in `src/instrumentation-client.ts` und `src/lib/monitoring.ts`, Test `sentry-span.test.ts`) auf Live bringen. Danach in Sentry die gespeicherten Spans mit Token-Pfaden (Angebot, Termin verwalten, Policen-Upload, Lauf-Tabelle) löschen bzw. bis zum Ablauf der Aufbewahrung sperren und Ole melden, welche Linkarten betroffen waren.
- **Norm:** Art. 5 Abs. 1 lit. c und f, Art. 32 Abs. 1 DSGVO; Zusage in `SUBPROCESSORS` (Sentry ohne Inhalte aus Leads).
- **Text:** keiner. `SUBPROCESSORS` und Datenschutzerklärung bleiben unverändert (Sentry ist dort schon genannt).
- **Deploy:** ab 20 Uhr.

### A33 Sicherheitsupdates auf Live (M4, neu 28.12.)
- **Was und wo:** Next.js 16.5.2 (06296d60), papaparse und mysql2 (f93a3b30), es-toolkit (ca98bbb5) von Staging auf Live, Tests wie üblich. Vorher `node_modules/next/dist/docs/` auf Änderungen zwischen 16.4 und 16.5 lesen (AGENTS.md).
- **Norm:** Art. 32 Abs. 1 DSGVO.
- **Text:** keiner.
- **Deploy:** ab 20 Uhr.

### A34 Partnerliste Kindersparplan: richtige Bezeichnung und Erlaubnisnorm (M5, neu 28.12.)
- **Was und wo:** `src/app/partner/[produkt]/page.tsx`: Für `kindersparplan` steht heute „An diese Versicherungsvermittler …“ und „Registernummer nach § 34d GewO“. Nur für dieses Produkt die Fassung unten zeigen (Feld je Eintrag in `PARTNER_PRODUKTE`, z. B. `vermittlerArt`, `erlaubnis`). Privatschutz und Katze unverändert. Zusätzlich: Partner ohne Registernummer stehen heute ohne Nummer auf der Liste; in `partnerAus` für Kindersparplan wie bei den anderen Produkten `fehlt` füllen, damit der Admin den Hinweis sieht.
- **Norm:** § 34d, § 34f GewO; § 5 Abs. 1 UWG; Art. 13 Abs. 1 lit. e DSGVO.
- **Text [CONVERSION folgt]** (Endkunde, `/partner/kindersparplan`, Sie-Form):
  - Einleitung: „An diese Vermittler geben wir Ihre Angaben weiter, wenn Sie eine Anfrage zum Kindersparplan stellen. Sie bekommen genau einen Vermittler.“
  - Fuß: „Registernummer nach § 34d oder § 34f GewO, einsehbar unter vermittlerregister.info.“ Rest wie bisher (Ole Kannapinn UG mit Anschrift, Widerruf, Datenschutz).
  - Pflichtinhalte: zutreffende Art des Empfängers; je Partner Firma, Ort, Registernummer; Register mit richtiger Erlaubnisnorm; Verantwortlicher; Widerruf; Datenschutzlink.
- **Tests:** `/partner/kindersparplan` zeigt die neue Fassung, `/partner/katze` und `/partner/privatschutz` die alte.
- **Deploy:** ab 20 Uhr.

### A35 Policen-Karte: „ablegen“ statt „ablegen und auslesen“, solange der ZDR-Nachweis fehlt (M7, neu 28.12.)
- **Was und wo:** `src/components/policen-freischaltung.tsx`, Karte `PoliceAnnehmen`: Kranken, BU und Leben werden ohne `zdrNachweisAm` nicht ausgelesen (`freigegebeneSparten`, `src/lib/policen/auslesen/konfig.ts:101`). Text nur „ablegen“, bis der Nachweis hinterlegt ist; danach darf „auslesen“ wieder rein (Bedingung im Code).
- **Norm:** Art. 28 Abs. 3 DSGVO (AVV-Ergänzung beschreibt den Umfang); § 5 Abs. 1 UWG gegenüber dem Vermittler.
- **Text [CONVERSION folgt]** (Inhaber im Chat bzw. Kontakt des Leads, auf Heute, in der Terminvorbereitung, Sie-Form):
  „{Lead} hat eine Kranken-, BU- oder Lebens-Police geschickt. Damit Ihr Assistent sie für Sie ablegen darf, stimmen Sie einmal unserer Datenschutz-Ergänzung zu: Speicherung nur in der EU, Zugriff nur mit Zwei-Faktor-Anmeldung, Löschung 90 Tage nach dem Termin.“
  - Pflichtinhalte: Anlass; Zweck ohne „auslesen“ (bis ZDR-Nachweis); Zustimmung zur AVV-Ergänzung; Speicherort EU; Zugriffsschutz; Löschfrist; Link „Ergänzung lesen“ bleibt.
- **Deploy:** ab 20 Uhr.

### A36 Mitentscheider-Hinweis: nur Ablauf, kein Abschlussdruck (M8, neu 28.12.)
- **Was und wo:** Splittest `mitentscheider_hinweis` (`src/lib/experimente.ts`, Texte in `src/lib/whatsapp/mitentscheider-server.ts` bzw. `gespraech.ts`), beide Varianten durch die Fassung unten ersetzen; der Splittest kann mit zwei Fassungen weiterlaufen, die beide nur den Ablauf beschreiben. Gilt für Terminvorschlag, Bestätigung, „Ja, ich bin da“, Vortags- und Stunden-Erinnerung.
- **Norm:** BGH VI ZR 134/15 und BGH 10.7.2018 (Service-Nachricht mit werblichem Zusatz ist Werbung).
- **Text [CONVERSION folgt]** (Lead in WhatsApp, Ansprache wie beim Kunden eingestellt):
  - Sie: „Entscheidet Ihr Partner oder Ihre Partnerin mit, kann er oder sie gern beim Termin dabei sein.“
  - Du: „Entscheidet dein Partner oder deine Partnerin mit, kann er oder sie gern beim Termin dabei sein.“
  - Pflichtinhalte: nur Ablaufhinweis zum gebuchten Termin; keine Aufforderung zur Entscheidung oder zum Abschluss; keine Zusage zu Ergebnis oder Ersparnis.
- **Deploy:** ab 20 Uhr.


## Teil B: braucht Oles Entscheidung (mit fertigem Vorschlag)

### B1 Team: Standard für die Übernahme fremder Leads (H3)
- **Stand 21.12.:** offen.
- **Stand 28.12.:** unverändert offen.
- **Was:** Heute Standard „an“ und fremde Leads „Nach Rückfrage übernehmen“ (`src/lib/lead-ziehen.ts:11`). Damit kann jeder Berater jeden Lead eines Kollegen übernehmen und sieht danach Chat, Policen und Gesundheitsangaben.
- **Vorschlag:** Für neue und bestehende Teams fremde Leads auf „Nicht übernehmen“, freie Leads bleiben „Mir zuteilen“. Inhaber kann umstellen (mit Hinweis A3). Bei Leads aus Kranken, BU, Leben, Pflege immer nur Inhaber oder Zuständiger. Norm Art. 25 Abs. 2 DSGVO. Kosten der Conversion: keine für den Endkunden; für Teams ein Klick mehr.

### B2 Team: Berater lösen Platzkosten des Inhabers aus (H3)
- **Was:** „Durch das Übernehmen zählen Sie heute als weiterer aktiver Verkäufer Ihrer Agentur ({Preis} im Monat, tagesgenau abgerechnet)“ (`src/lib/lead-ziehen.ts:51`). Ein Mitarbeiter erzeugt Kosten für den Vertragspartner.
- **Vorschlag:** Entweder (a) nur Berater mit „bekommt Leads“ an dürfen ziehen (keine neuen Kosten), oder (b) Satz in den AGB „Leistungen, die Nutzer des Kunden im Kundenbereich auslösen, gelten als vom Kunden beauftragt“ plus Schalter-Text „Berater können dadurch zusätzliche Plätze auslösen“. Empfehlung (a), weil ohne AGB-Änderung. Norm §§ 164 ff. BGB (ohne Fundstelle), § 307 BGB.

### B3 Pfotenschutz bis zum neuen Formular und bestehende Kfz-Anzeigen (H1, H5)
- **Vorschlag Pfotenschutz:** Bis A1 live ist, weiter an Marco liefern, aber Marco und CL schriftlich bitten, nur per E-Mail und WhatsApp mit Bezug auf die Anfrage zu kontaktieren und nicht kalt anzurufen; Restrisiko bewusst tragen und im Entscheidungslog vermerken. Strenger: Lieferung pausieren, bis das neue Formular läuft (ein bis zwei Tage). Empfehlung: neues Formular sofort, alte Leads weiter liefern.
- **Neu 14.12. (I8):** In das Schreiben an Marco und CL zusätzlich: „Bitte schicken Sie jedem Kunden direkt nach dem ersten Anruf Ihre Erstinformation (§ 16 Abs. 4 VersVermV).“ Seit 10.12. bekommt Marco die Leads per E-Mail und als Tabelle (A20); der Pfotenschutz-Text ist unverändert alt (A1 nicht umgesetzt). Empfehlung unverändert: A1 zuerst, mit der Partnerliste aus `origin/partnerliste-produkt`.
- **Vorschlag Kfz:** Ole prüft alle laufenden Kfz-Anzeigen (Lohmann) auf „bis 30.11.“, „Wechselfrist“ und „vergleichen“; neu (I9): alle laufenden Makler-Anzeigen auf „unabhängig“ und „neutral“ (G2 nicht im Code prüfbar, Meta nicht eingesehen).

### B4 (G5) AWS-Mitteilung in Textform
Unverändert: automatische Servicemail mit dem Banner-Wortlaut an den Inhaber bei erster Anzeige bzw. „Verstanden“, oder Restrisiko bewusst tragen.

### B5 (G1, G13) Abmahnungen und Kalt-Mail
Unverändert aus 30.11. (E1, E2). Die Frist zur Unterlassung (11.12.) ist abgelaufen; im Repo ist kein Stand dokumentiert. Bitte bestätigen, ob und wie geantwortet wurde (Mitbewerber-Prüfung, § 13a Abs. 2 und 3 UWG [LDH, 07.12.]).

### B6 Vertrag mit Pipedrive-Käufern (H2)
- **Vorschlag:** In die PPL-Bedingungen einen Absatz „Lieferung in Ihr CRM“: Zugang nur zum Anlegen der Leads und zum Lesen der Reklamationsstufe unserer Leads; Käufer bleibt Verantwortlicher für die weitere Nutzung; Kontakt nur im Rahmen der Einwilligung laut Formulartext (wird mitgeliefert). Neue Pflicht für den Käufer, darum Ole.

### B7 AGB Kundenkonto: „per SEPA-Lastschrift“ an die neue Zahlungspraxis anpassen (I2)
- **Stand 21.12.:** offen. Vorschlag bleibt; „hinterlegte Zahlungsart“ deckt seit J11 auch die je Angebot freigeschaltete Lastschrift ab.
- **Stand 28.12.:** unverändert offen.
- **Was:** `src/lib/legal-texts.ts:325` „Der Anbieter rechnet wöchentlich ab und zieht den Betrag per SEPA-Lastschrift ein“; `:332` bis `:336` Titel „Ausfälle, Pausen und Lastschrift“, „Wird eine Lastschrift zurückgegeben, darf der Anbieter die Kampagnen pausieren“. Neue Kunden können seit 09.12. keine Lastschrift mehr einrichten.
- **Vorschlag:** „… und belastet die hinterlegte Zahlungsart (Karte oder, bei Bestandskunden, SEPA-Lastschrift)“ und „Scheitert eine Zahlung oder wird eine Lastschrift zurückgegeben, darf der Anbieter die Kampagnen pausieren, bis der offene Betrag gezahlt ist.“ Neue AGB-Fassung mit Datum, nur für neue Verträge; Bestandsverträge unverändert. Norm § 305c Abs. 2, § 307 Abs. 1 S. 2 BGB [LDH]. Ole, weil AGB-Text (die Pause bei gescheiterter Kartenzahlung ist eine neue Folge für Kartenkunden).

### Nachtrag 15.12. zu B5: Reichweite der Unterlassungserklärung, Klagerecht von Mitbewerbern
- **Neu belegt [LDH, 15.12.]:** LG Hagen 25.10.2013, 2 O 278/13: eine auf einzelne E-Mail-Adressen beschränkte Unterlassungserklärung beseitigt die Wiederholungsgefahr nicht ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/hagen/lg_hagen/j2013/2_O_278_13_Urteil_20131025.html)). BGH 13.11.2013, I ZR 77/12: Hamburger Brauch zulässig, aber keine Pflicht; überhöhte vorformulierte feste Vertragsstrafe unwirksam ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE315632014&psml=bsjrsprod.psml)). BGH 27.10.2022, I ZR 141/21: Verjährung der Vertragsstrafe beim Hamburger Brauch erst ab Festlegung der Höhe ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302392022&psml=bsjrsprod.psml)). BGH 7.3.2024, I ZR 83/23: Rechtsmissbrauch kann auch der Vertragsstrafe entgegenstehen ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300492024&psml=bsjrsprod.psml)).
- **Änderung gegenüber E1 vom 30.11.:** Die Empfehlung „eng auf die konkrete Adresse“ reicht nach LG Hagen nicht. **Vorschlag:** Erklärung auf den Abmahner beziehen (Person bzw. seine Firma: „an den Abmahner ohne Einwilligung keine Werbe-E-Mails zu senden“), Vertragsstrafe nach Hamburger Brauch, keine feste Summe, kein Kostenanerkenntnis; dafür die Sperre in `src/lib/vertrieb/sperrliste.ts` auf **alle** bekannten Adressen der Person und, bei eigener Agentur-Domain, auf die Domain ausweiten (heute ausdrücklich ohne Domain, `sperrliste.ts:19`). Technische Sperre und Erklärung müssen deckungsgleich sein. Ole entscheidet, weil es die bereits abgegebenen Erklärungen (Az. ABCNX, H79MA, 6L4S8, LSD5Y) betrifft; bei bereits abgegebenen weiten Erklärungen nur die Sperre ausweiten.
- **Hinweis § 13a UWG:** Die Grenzen aus § 13a Abs. 2 und 3 UWG (keine Vertragsstrafe bei erster Mitbewerber-Abmahnung, höchstens 1.000 €) gelten nur für Abmahnungen nach UWG. Mahnt der Empfänger selbst aus dem Gewerbebetrieb ab (BGH 14.3.2017 [LDH, 24.11.]), greifen sie nach meiner Einschätzung nicht (ohne Fundstelle).
- **Neu: Mitbewerber dürfen DSGVO-Verstöße abmahnen.** EuGH 4.10.2024, C-21/23 (Große Kammer), Tenor 1 [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0021)). Damit wird der Verzicht auf den Datenschutzhinweis in Kalt-Mails (Entscheidung Ole 19.11., Art. 14 DSGVO) auch für andere Lead-Agenturen angreifbar, nicht nur für Behörden. Vorschlag: Ole überdenkt die Fußzeile (ein Satz mit Link genügt).

### B8 Gesundheitsfilter: Zahn-Begriffe ergänzen (neu 15.12., Queue Nr. 1)
- **Stand 21.12.:** offen (`gesundheitsdaten.ts` unverändert).
- **Stand 28.12.:** unverändert offen.
- **Was:** `src/lib/gesundheitsdaten.ts` erkennt Gesundheitsangaben an der Frage (`LABEL_RE`) und an eindeutigen Antworten (`VALUE_RE`). „Zähne“, „Zahnlücke“, „Zahnstatus“, „Parodont“, „Kieferorthop“ sind drin, **„Zahnersatz“, „Implantat“, „Prothese“, „Krone“, „Brücke“, „Wurzelbehandlung“ fehlen**. Eine Frage „Ist Zahnersatz geplant?“ mit Antwort „Ja“ oder eine Antwort „Implantat“ geht heute an die KI und in WhatsApp-Texte.
- **Norm:** EuGH 4.10.2024, C-21/23, Rn. 83 und 90 [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0021)): Gesundheitsdatum ist schon, was durch Kombination oder Ableitung mit Wahrscheinlichkeit auf den Gesundheitszustand schließen lässt; Art. 9 Abs. 1 DSGVO; Zusage im AVV (Gesundheitsangaben nicht an KI und WhatsApp).
- **Vorschlag:** `LABEL_RE` um `zahnersatz|implantat|prothese|zahnkrone|\bkrone\b|brücke|wurzelbehandl|kieferchirurg` ergänzen, `VALUE_RE` um `zahnersatz|implantat|prothese|wurzelbehandl`. „Prophylaxe“ und „Zahnreinigung“ als bloßer Leistungswunsch bleiben sichtbar (kein Schluss auf den Gesundheitszustand), als Frage nach einer geplanten Behandlung („behandl“) sind sie schon erfasst. Tests in `tests/unit` mit „Ist Zahnersatz geplant?“ / „Ja“ und Antwort „Implantat“.
- **Warum Ole:** Technische Änderung am Datenfluss, kein Text; kann Zusammenfassungen und Vorlagen für Zahn-Leads knapper machen. Empfehlung: umsetzen, Risiko ohne Änderung mittel (Zusage im AVV, seit C-21/23 auch durch Mitbewerber angreifbar).

### Nachtrag 21.12. zu B5: Gegenstandswert
- **Neu belegt [LDH, 21.12.]:** KG Berlin 17.1.2022, 5 W 152/21: 3.000 € im Hauptsacheverfahren auch bei Werbe-E-Mail an einen Gewerbebetrieb; je weitere Mail ein Drittel mehr, bei eng verbundenen Mails nur 10 % ([gesetze.berlin.de](https://gesetze.berlin.de/perma?d=NJRE001491567)); ebenso KG 5 W 6/23 ([gesetze.berlin.de](https://gesetze.berlin.de/perma?d=NJRE001567512)); ältere Linie 6.000 € (KG 5 W 1035/20, 5 W 121/19); OLG Hamm 6 U 95/13 ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/olgs/hamm/j2013/6_U_95_13_Urteil_20131017.html)). BGH 14.3.2017, VI ZR 721/15, Volltext: geschäftliche E-Mail-Adresse über den Gewerbebetrieb geschützt; vorformulierte Einwilligung nach §§ 305 ff. BGB zu messen; im Fall war der Werbende für Mails verklagt, die beauftragte Partner versandt hatten ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303012017&psml=bsjrsprod.psml)).
- **Folge:** Kostenforderungen in Abmahnungen nach einem Wert über 3.000 € je Mail nicht ungeprüft zahlen (Anwältin). Vorschlag sonst unverändert.

### B9 Meta-Fenster als Standard erst nach A25 (J2, neu 21.12.)
- **Was:** Schalter „Weg zum Verbinden“ (Admin › Einstellungen › WhatsApp bzw. Kundenakte) auf „Meta-Fenster bei uns“.
- **Vorschlag:** Bis A25 live ist und der Absatz in der Website-Datenschutzerklärung steht, „Meta-Fenster bei uns“ nur für Testkunden (auch für das App-Review-Video); danach als Standard freigeben. Einladungs-Weg bleibt Rückfall. Warum Ole: Freischalten bzw. Zurückhalten einer Funktion. Kosten der Conversion: keine für Bestandskunden (Einladungs-Weg läuft).

### B10 DSGVO-Antwort im eigenen Vertrieb: bei Abmahnung einschränken statt löschen (J9, neu 21.12.)
- **Was:** `src/lib/vertrieb/datenschutz-antwort.ts` löscht direkt nach dem Senden (`:10`, `:156`), auch wenn `abmahnung` oder `unterlassungserklaerung` erkannt ist (`:90`).
- **Norm:** Art. 17 Abs. 3 lit. e, Art. 18 Abs. 1 lit. c DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Vorschlag:** Bei diesen Fällen Akte, gesendete Mails und Quelle der Adresse **einschränken** (nur Ole, gesperrt für jede Nutzung, Löschung 3 Jahre nach Jahresende, eigene Einschätzung zur Frist nach § 195 BGB, ohne Fundstelle) statt löschen; Sperrvermerk wie bisher. Antworttext:
  - Minimal: „Ihre Daten sperren wir ab heute für jede weitere Nutzung. Soweit wir sie zur Verteidigung gegen die geltend gemachten Ansprüche brauchen, bewahren wir sie bis zum Abschluss auf (Art. 17 Abs. 3 lit. e DSGVO) und löschen sie danach.“
  - Conversion [GEWÄHLT]: „Sie erhalten von uns keine Werbung mehr, Ihre Daten sind ab heute für jede Nutzung gesperrt. Weil Sie Ansprüche geltend machen, bewahren wir die dazu nötigen Unterlagen gesperrt auf, bis die Sache erledigt ist (Art. 17 Abs. 3 lit. e DSGVO); danach löschen wir sie.“
  - Pflichtinhalte geprüft: keine Werbung mehr, Sperre, Grund und Norm, Dauer, spätere Löschung: erfüllt. Keine Unterlassungserklärung im Text.
- **Warum Ole:** ändert den Ablauf seiner Antworten und das Versprechen „wir löschen heute“.

### B11 Pool-Leads ohne Einwilligungsnachweis: parken statt liefern (M2, neu 28.12.)
- **Was:** `src/lib/ppl/meta-formular.ts` (`ingestPplFormular`) verteilt Pool-Leads auch, wenn kein Einwilligungstext vorliegt (`einw === null`); dann gilt die Sperre „nur Partner“ nicht (`src/lib/ppl/engine.ts`, `nurPartner`), der Lead kann an Testkunden und an Abnehmer ohne Partnerliste gehen.
- **Vorschlag:** Bei Pool-Formularen ohne Nachweis den Lead parken (wie heute bei Bezügen ohne Abnehmer) und Ole einen Hinweis im Admin zeigen; nach Klärung (Text nachgetragen) liefern. Ausnahme nur für Formulare, die ausdrücklich als „ohne Pool“ zugeordnet sind.
- **Warum Ole:** ändert die Lieferung und kann Leads verzögern.

### B12 Kindersparplan: Registerprüfung wieder einschalten (M5, neu 28.12.)
- **Was:** Seit d904789b (22.12.) bucht die Bestellung bei reinem Kindersparplan ohne Registerprüfung ab („keine Versicherungssparte“). Abnehmer brauchen je nach Produkt eine Erlaubnis nach § 34d (Versicherung, z. B. fondsgebundene Kinderrente) oder § 34f GewO (Fondssparplan).
- **Vorschlag:** Registernummer auch beim Kindersparplan abfragen (Format D-F-… wird schon erkannt), Abbuchung wie bei den anderen Produkten erst nach Prüfung; bis dahin Kindersparplan-Leads nur an Abnehmer mit hinterlegter Registernummer liefern. Ole legt den Einwilligungstext aus dem Perspective-Quiz vor (nicht im Repo), damit Empfängerangabe und Partnerliste zusammenpassen.
- **Warum Ole:** ändert Bestellablauf und Zahlungszeitpunkt.

### B13 Geparkte Katzen-Leads (CL, Katzen über 4) (M6, neu 28.12.)
- **Was:** Laut PG liegen 17 geparkte Katzen-Leads ungenutzt. Im Code verfallen geparkte Leads nach `PPL_PARK_MAX_HOURS` (Standard 48 Stunden) mit Löschung der Kontaktdaten.
- **Vorschlag:** PG prüft die Variable auf Railway und den Status der 17 Leads. Ole entscheidet binnen einer Woche: an einen Abnehmer von `/partner/katze` liefern, der Katzen über 4 Jahre nimmt, oder verwerfen (Kontaktdaten weg). Keine längere Parkdauer ohne Abnehmer.
- **Warum Ole:** Lieferentscheidung und Preis.

---

## Rückmeldung an Ole (nach Umsetzung)
Je Nummer: live ja oder nein, Commit, Deploy-Zeit (ab 20 Uhr), Tests, offene Punkte; bei A1, A10, A24 und A30 Einreichungsstand bei Meta; bei A19 die Antwort auf die Rückfrage. Teil B wird erst nach Oles Entscheidung umgesetzt.

## Conversion-Fassungen A30, A34, A35, A36 (Marketing-Agent 28.12., Rechtsprüfung danach bestanden)

Für jede Nummer gilt die mit [GEWÄHLT] markierte Fassung. Die minimale Fassung oben bleibt die Rückfallfassung. Bei allen vier ist geprüft, dass die Pflichtinhalte vollständig enthalten sind.

**A30 Katzen-Formular, Eigener Hinweis [GEWÄHLT]**
- Titel: „Letzter Schritt: Ihre Beratung zur Katzenversicherung“
- Text: „Ein Versicherungsvermittler aus unserer Partnerliste meldet sich zu Ihrer Anfrage zur Katzenversicherung per Telefon, E-Mail oder WhatsApp. Mit Tippen auf „Senden“ willigen Sie in drei Dinge ein: Die Ole Kannapinn UG (haftungsbeschränkt) (performancegrowth) gibt Ihre Angaben an diesen einen Vermittler weiter, er kontaktiert Sie dazu, und Sie erhalten seine Erstinformation elektronisch per E-Mail oder Link. Partnerliste mit Name, Ort und Registernummer: https://app.performancegrowth.de/partner/katze. Widerruf jederzeit per E-Mail an ole.kannapinn@performancegrowth.de oder mit „STOPP“ an den Vermittler. Datenschutz: https://performancegrowth.de/datenschutz“
- Vor dem Livegang prüfen: Zeigt die Meta-Vorschau den Text ungekürzt? Stimmt die Datenschutz-URL? Ist der Ort beim zweiten Abnehmer nachgetragen?

**A34 /partner/kindersparplan [GEWÄHLT]**
- Einleitung: „Bei Ihrer Anfrage zum Kindersparplan kümmert sich genau ein Vermittler aus dieser Liste um Sie. Nur an ihn geben wir Ihre Angaben weiter.“
- Fuß: „Registernummer nach § 34d oder § 34f GewO, prüfbar unter vermittlerregister.info.“

**A35 Policen-Karte [GEWÄHLT]**
- Text: „{Lead} hat eine Kranken-, BU- oder Lebens-Police geschickt. Ihr Assistent legt sie für Sie ab, sobald Sie einmal unserer Datenschutz-Ergänzung zustimmen. Speicherung nur in der EU, Zugriff nur mit Zwei-Faktor-Anmeldung, Löschung 90 Tage nach dem Termin.“
- Hauptknopf: „Zustimmen“. Nebenlink: „Ergänzung lesen“. Die Rechtsprüfung hat „Zustimmen und ablegen“ verworfen, damit die Zustimmung als eigener Schritt erkennbar bleibt.

**A36 Mitentscheider [GEWÄHLT]**
- Sie: „Entscheidet Ihr Partner oder Ihre Partnerin mit? Dann ist er oder sie beim Termin herzlich willkommen.“
- Du: „Entscheidet dein Partner oder deine Partnerin mit? Dann ist er oder sie beim Termin herzlich willkommen.“
