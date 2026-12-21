# Auftrag an PG Software aus der Rechtsprüfung KW 51 (Entwurf, noch nicht gesendet)

**Ersetzt am 21.12.2026 durch `docs/recht/auftrag-pg-2026-12-21.md`** (alle Punkte dort mit Stand übernommen).

Vorprüfung, keine Rechtsberatung. Dies ist das **eine aktuelle Auftragsdokument**: Es ersetzt `docs/recht/auftrag-pg-2026-12-07.md` (nie gesendet) und enthält dessen Teil A und Teil B vollständig, ergänzt um die Funde der KW 51 (I1 bis I9). Details mit Normen, Links und Risiko: `docs/recht/rechtspruefung-2026-12-14.md` (neu) und `docs/recht/rechtspruefung-2026-12-07.md` (H1 bis H14, G-Punkte). Basis: Live-Branch `origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 58a110e6 vom 11.12.2026; Staging `origin/claude/whatsapp-crm` (ca3acd46) hat nur die Tarifkatalog-Prüfung vom 13.12. zusätzlich. Dazu der nicht gemergte Branch `origin/partnerliste-produkt` (bbbdc6d5, Partnerliste Privatschutz).

**Stand der Umsetzung (geprüft 14.12.):** Von A1 bis A19 ist im Code **nichts umgesetzt**. Alle betroffenen Dateien sind seit 04.12. unverändert (`anzeige-ki.ts`, `anzeige-creative.ts`, `anzeige-creative-server.ts`, `datenschutz-recht.ts`, `ppl/orders.ts`, `maklervollmacht/texte.ts`, `postfach/page.tsx`, `datennutzung.ts`, `anzeigenlernen.ts`, `kampagnen/context.ts`, `api/ops/kampagne/route.ts`, `einwilligung-knopf-server.ts`, `einwilligung-leadformular.ts`, `vorbereitung/fragen.ts`, `team-woche.ts`, `lead-ziehen.ts`, `pipedrive-karte.tsx`, `docs/datenschutz.md`); `offer-document.tsx` wurde geändert, der USt-Satz aus A9 aber nicht (jetzt Zeile 331). Teilweise vorbereitet: A1 (öffentliche Partnerliste je Produkt auf `origin/partnerliste-produkt`, bisher nur Privatschutz, nicht live). Erledigt aus älteren Aufträgen: Cross-Selling-Vorlage v5 mit der Fassung der Rechtsvorprüfung vom 16.11. („Beim Thema … gibt es oft Lücken“, Commit d709ad47).

**Regeln für alle Punkte**
- Deploy nur im Abendfenster **ab 20:00 Uhr**.
- Sichtbare Texte: Wo zwei Fassungen stehen, ist die **gewählte mit [GEWÄHLT]** markiert. Die minimale Fassung ist die rechtliche Untergrenze; jede Abweichung muss alle dort genannten Pflichtinhalte behalten.
- Marketing-Durchgang: Alle neuen oder geänderten Texte hat die Rolle Conversion-Texter/UX für Versicherungsvermittler und ihre Endkunden überarbeitet (kurz, Nutzen zuerst, Handlungsknopf, Pflichtangaben an der Stelle der Handlung oder hinter einem Klick, wo zulässig). In dieser Sitzung stand kein Werkzeug für einen eigenen Hilfsagenten zur Verfügung; der Durchgang lief in derselben Sitzung in getrennter Rolle, danach Pflichtangaben-Abgleich je Text („Pflichtinhalte geprüft“).
- Keine Garantie- oder Erfolgszusagen an Endkunden. Texte ohne Gedankenstriche, Sie-Form wie im jeweiligen Umfeld.
- Neue Textfassungen bekommen eine neue Version (Konstante hochzählen), der angezeigte Wortlaut wird je Nachweis gespeichert.
- **Rückmeldung an Ole** nach jedem Deploy: welche Nummern live sind (Commit, Uhrzeit), welche Tests liefen, was offen bleibt, bei Meta-Vorlagen der Einreichungsstand.

---

## Teil A: darf ohne Ole umgesetzt werden

### A1 Pfotenschutz-Formular: Empfänger und Kanäle in die Einwilligung, Partnerliste je Produkt (H1, I5, I8)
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
- **Was und wo:** `src/components/offer-document.tsx:331` (am 07.12. Zeile 305): „umsatzsteuerfrei für geprüfte Vermittler“ ergänzen um „(ohne geprüften Registereintrag zzgl. 19 % USt.)“, wie schon in der Bestellmaske („Umsatzsteuerfrei nach Registerprüfung (sonst 19 %)“).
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
- **Neu 14.12.:** Seit 08.12. (Commits d709ad47, 6ac5f396) nennen die anderen Vorlagen „hier ist {Berater} von [Firma]“ mit dem Berater als Meta-Platzhalter (`BERATER_PLATZHALTER_AB`). Für v7 dasselbe Muster nutzen: Berater bleibt Platzhalter {{2}}, [Firma] fest je Kunde wie in den Kampagnen.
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


### A20 Lauf-Tabelle für Käufer: Link widerrufbar und befristet (I1)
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
- **Was:** Der Schaltertext aus A17 bekommt einen Satz zum Betriebsrat. Sonst unverändert.
- **Wo:** Schalter zu `src/lib/team-woche.ts` (Einstellungen, Erinnerungen und Aufgaben), wie A17.
- **Norm:** BAG 16.7.2024, Headset-System als technische Einrichtung zur Überwachung nach § 87 Abs. 1 Nr. 6 BetrVG [LDH, 15.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KARE600069331&psml=bsjrsprod.psml)); EuGH 30.3.2023, C-34/21: nationale Beschäftigtendatenschutz-Regeln nur, wenn Art. 88 Abs. 2 DSGVO erfüllt ist [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0034)). Rechtsgrundlage beim Kunden daher Art. 6 Abs. 1 DSGVO, nicht § 26 BDSG; in Texten von performancegrowth § 26 BDSG nicht nennen (im Code nicht gefunden, nur zur Vorsicht).
- **Risiko:** gering (die meisten Agenturen haben keinen Betriebsrat; wer einen hat, braucht dessen Zustimmung vor dem Einschalten).
- **Texte:**
  - Minimal: „Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vorher. Gibt es einen Betriebsrat, stimmen Sie die Mail vorher mit ihm ab.“
  - Conversion [GEWÄHLT]: „Hält Ihr Team jede Woche auf dem Laufenden. Die Mail zeigt die Zahlen je Person. Bitte informieren Sie Ihr Team vor dem Einschalten darüber; gibt es bei Ihnen einen Betriebsrat, stimmen Sie sie vorher mit ihm ab.“
  - Pflichtinhalte geprüft: Zahlen je Person benannt, Information der Beschäftigten (Art. 13 DSGVO), Hinweis auf Mitbestimmung: erfüllt.
- **Tests:** Snapshot des Schaltertexts. **Deploy:** ab 20 Uhr, zusammen mit A17.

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
- **Neu 14.12. (I8):** In das Schreiben an Marco und CL zusätzlich: „Bitte schicken Sie jedem Kunden direkt nach dem ersten Anruf Ihre Erstinformation (§ 16 Abs. 4 VersVermV).“ Seit 10.12. bekommt Marco die Leads per E-Mail und als Tabelle (A20); der Pfotenschutz-Text ist unverändert alt (A1 nicht umgesetzt). Empfehlung unverändert: A1 zuerst, mit der Partnerliste aus `origin/partnerliste-produkt`.
- **Vorschlag Kfz:** Ole prüft alle laufenden Kfz-Anzeigen (Lohmann) auf „bis 30.11.“, „Wechselfrist“ und „vergleichen“; neu (I9): alle laufenden Makler-Anzeigen auf „unabhängig“ und „neutral“ (G2 nicht im Code prüfbar, Meta nicht eingesehen).

### B4 (G5) AWS-Mitteilung in Textform
Unverändert: automatische Servicemail mit dem Banner-Wortlaut an den Inhaber bei erster Anzeige bzw. „Verstanden“, oder Restrisiko bewusst tragen.

### B5 (G1, G13) Abmahnungen und Kalt-Mail
Unverändert aus 30.11. (E1, E2). Die Frist zur Unterlassung (11.12.) ist abgelaufen; im Repo ist kein Stand dokumentiert. Bitte bestätigen, ob und wie geantwortet wurde (Mitbewerber-Prüfung, § 13a Abs. 2 und 3 UWG [LDH, 07.12.]).

### B6 Vertrag mit Pipedrive-Käufern (H2)
- **Vorschlag:** In die PPL-Bedingungen einen Absatz „Lieferung in Ihr CRM“: Zugang nur zum Anlegen der Leads und zum Lesen der Reklamationsstufe unserer Leads; Käufer bleibt Verantwortlicher für die weitere Nutzung; Kontakt nur im Rahmen der Einwilligung laut Formulartext (wird mitgeliefert). Neue Pflicht für den Käufer, darum Ole.

### B7 AGB Kundenkonto: „per SEPA-Lastschrift“ an die neue Zahlungspraxis anpassen (I2)
- **Was:** `src/lib/legal-texts.ts:325` „Der Anbieter rechnet wöchentlich ab und zieht den Betrag per SEPA-Lastschrift ein“; `:332` bis `:336` Titel „Ausfälle, Pausen und Lastschrift“, „Wird eine Lastschrift zurückgegeben, darf der Anbieter die Kampagnen pausieren“. Neue Kunden können seit 09.12. keine Lastschrift mehr einrichten.
- **Vorschlag:** „… und belastet die hinterlegte Zahlungsart (Karte oder, bei Bestandskunden, SEPA-Lastschrift)“ und „Scheitert eine Zahlung oder wird eine Lastschrift zurückgegeben, darf der Anbieter die Kampagnen pausieren, bis der offene Betrag gezahlt ist.“ Neue AGB-Fassung mit Datum, nur für neue Verträge; Bestandsverträge unverändert. Norm § 305c Abs. 2, § 307 Abs. 1 S. 2 BGB [LDH]. Ole, weil AGB-Text (die Pause bei gescheiterter Kartenzahlung ist eine neue Folge für Kartenkunden).

### Nachtrag 15.12. zu B5: Reichweite der Unterlassungserklärung, Klagerecht von Mitbewerbern
- **Neu belegt [LDH, 15.12.]:** LG Hagen 25.10.2013, 2 O 278/13: eine auf einzelne E-Mail-Adressen beschränkte Unterlassungserklärung beseitigt die Wiederholungsgefahr nicht ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/hagen/lg_hagen/j2013/2_O_278_13_Urteil_20131025.html)). BGH 13.11.2013, I ZR 77/12: Hamburger Brauch zulässig, aber keine Pflicht; überhöhte vorformulierte feste Vertragsstrafe unwirksam ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE315632014&psml=bsjrsprod.psml)). BGH 27.10.2022, I ZR 141/21: Verjährung der Vertragsstrafe beim Hamburger Brauch erst ab Festlegung der Höhe ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302392022&psml=bsjrsprod.psml)). BGH 7.3.2024, I ZR 83/23: Rechtsmissbrauch kann auch der Vertragsstrafe entgegenstehen ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300492024&psml=bsjrsprod.psml)).
- **Änderung gegenüber E1 vom 30.11.:** Die Empfehlung „eng auf die konkrete Adresse“ reicht nach LG Hagen nicht. **Vorschlag:** Erklärung auf den Abmahner beziehen (Person bzw. seine Firma: „an den Abmahner ohne Einwilligung keine Werbe-E-Mails zu senden“), Vertragsstrafe nach Hamburger Brauch, keine feste Summe, kein Kostenanerkenntnis; dafür die Sperre in `src/lib/vertrieb/sperrliste.ts` auf **alle** bekannten Adressen der Person und, bei eigener Agentur-Domain, auf die Domain ausweiten (heute ausdrücklich ohne Domain, `sperrliste.ts:19`). Technische Sperre und Erklärung müssen deckungsgleich sein. Ole entscheidet, weil es die bereits abgegebenen Erklärungen (Az. ABCNX, H79MA, 6L4S8, LSD5Y) betrifft; bei bereits abgegebenen weiten Erklärungen nur die Sperre ausweiten.
- **Hinweis § 13a UWG:** Die Grenzen aus § 13a Abs. 2 und 3 UWG (keine Vertragsstrafe bei erster Mitbewerber-Abmahnung, höchstens 1.000 €) gelten nur für Abmahnungen nach UWG. Mahnt der Empfänger selbst aus dem Gewerbebetrieb ab (BGH 14.3.2017 [LDH, 24.11.]), greifen sie nach meiner Einschätzung nicht (ohne Fundstelle).
- **Neu: Mitbewerber dürfen DSGVO-Verstöße abmahnen.** EuGH 4.10.2024, C-21/23 (Große Kammer), Tenor 1 [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0021)). Damit wird der Verzicht auf den Datenschutzhinweis in Kalt-Mails (Entscheidung Ole 19.11., Art. 14 DSGVO) auch für andere Lead-Agenturen angreifbar, nicht nur für Behörden. Vorschlag: Ole überdenkt die Fußzeile (ein Satz mit Link genügt).

### B8 Gesundheitsfilter: Zahn-Begriffe ergänzen (neu 15.12., Queue Nr. 1)
- **Was:** `src/lib/gesundheitsdaten.ts` erkennt Gesundheitsangaben an der Frage (`LABEL_RE`) und an eindeutigen Antworten (`VALUE_RE`). „Zähne“, „Zahnlücke“, „Zahnstatus“, „Parodont“, „Kieferorthop“ sind drin, **„Zahnersatz“, „Implantat“, „Prothese“, „Krone“, „Brücke“, „Wurzelbehandlung“ fehlen**. Eine Frage „Ist Zahnersatz geplant?“ mit Antwort „Ja“ oder eine Antwort „Implantat“ geht heute an die KI und in WhatsApp-Texte.
- **Norm:** EuGH 4.10.2024, C-21/23, Rn. 83 und 90 [LDH, 15.12.] ([eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0021)): Gesundheitsdatum ist schon, was durch Kombination oder Ableitung mit Wahrscheinlichkeit auf den Gesundheitszustand schließen lässt; Art. 9 Abs. 1 DSGVO; Zusage im AVV (Gesundheitsangaben nicht an KI und WhatsApp).
- **Vorschlag:** `LABEL_RE` um `zahnersatz|implantat|prothese|zahnkrone|\bkrone\b|brücke|wurzelbehandl|kieferchirurg` ergänzen, `VALUE_RE` um `zahnersatz|implantat|prothese|wurzelbehandl`. „Prophylaxe“ und „Zahnreinigung“ als bloßer Leistungswunsch bleiben sichtbar (kein Schluss auf den Gesundheitszustand), als Frage nach einer geplanten Behandlung („behandl“) sind sie schon erfasst. Tests in `tests/unit` mit „Ist Zahnersatz geplant?“ / „Ja“ und Antwort „Implantat“.
- **Warum Ole:** Technische Änderung am Datenfluss, kein Text; kann Zusammenfassungen und Vorlagen für Zahn-Leads knapper machen. Empfehlung: umsetzen, Risiko ohne Änderung mittel (Zusage im AVV, seit C-21/23 auch durch Mitbewerber angreifbar).

---

## Rückmeldung an Ole (nach Umsetzung)
Je Nummer: live ja oder nein, Commit, Deploy-Zeit (ab 20 Uhr), Tests, offene Punkte; bei A1 und A10 Einreichungsstand bei Meta; bei A19 die Antwort auf die Rückfrage. Teil B wird erst nach Oles Entscheidung umgesetzt.
