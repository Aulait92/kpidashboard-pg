# Rechtsprüfung KW 53 (Stand 28.12.2026, Prüfzeitraum 21.12. bis 28.12.2026)

Vorprüfung, keine Rechtsberatung. Bis Budget für eine Anwältin da ist, ist diese Prüfung maßgeblich (Entscheidung Ole 18.11.2026); kritische Punkte lässt Ole anwaltlich prüfen.

Geprüft: pgmain Live (`origin/claude/facebook-ad-media-buyer-GdTgt`, Stand **06f60721** vom 28.12.2026, 00:32 UTC), 18 Commits ohne Merges seit 711610c6. Staging `origin/claude/whatsapp-crm` (Stand **2f447fce** vom 28.12.2026, 00:38 UTC; am 23.12. war es c952d6ee) enthält Live und zusätzlich fünf eigene Commits: Sentry-Schwärzung in Messungen (702c32f0), Policen-Formular (08c9ad23), Sicherheitsupdates (Next.js 16.5.2, papaparse, mysql2, es-toolkit), Allianz-Kalender. Meta-Formulare, Meta-App, Railway-Variablen, Datenbank, Pipedrive, Perspective und die Website performancegrowth.de wurden nicht selbst eingesehen. Angaben aus dem PG-Chat (Katzen-Formular, 17 geparkte Leads) sind als Angaben Dritter behandelt und, wo möglich, am Code geprüft.

**Kennzeichnung.** [LDH] = Fundstelle aus Legal Data Hunter (Lauf 28.12.2026 oder, wo vermerkt, frühere Läufe). [Web] = Websuche, nicht LDH. „Ohne Fundstelle“ = eigene Einschätzung. Links nur aus Tool-Ergebnissen.

**LDH-Status.** 17 Abfragen, alle erfolgreich, **Tageslimit nicht erreicht**, kein resets_at gemeldet. Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

**Texte.** Für jeden Fund mit Textänderung steht hier nur die rechtlich **minimale** Fassung mit Pflichtinhalten. Die conversionoptimierte Fassung macht ein eigener Marketing-Agent; die Stellen sind mit **[CONVERSION folgt]** markiert. Jede spätere Fassung muss alle genannten Pflichtinhalte behalten.

**Auftrag vom 21.12.** Im Code ist von A2 bis A29 **nichts umgesetzt**. A1 ist weiter teilweise (Partnerliste Katze seit 23.12. live, Listenstand je Einwilligung fehlt). Stand je Nummer im Kopf von `docs/recht/auftrag-pg-2026-12-28.md` (ersetzt den vom 21.12.).

---

## Kurzüberblick

| Nr | Fund | Risiko |
|---|---|---|
| M1 | Neues Katzen-Formular („Senden“): Verantwortlicher fehlt im Text, keine Zustimmung zur elektronischen Erstinformation, Widerruf „STOPP per WhatsApp“ ohne Empfänger; Partnerliste live, bei einem Abnehmer fehlt der Ort | gering bis mittel |
| M2 | Einwilligung aus dem Formular: Erkennung kennt „Tippen auf „Senden““ nur über den Titel; Pool-Leads ohne Nachweis werden trotzdem geliefert, auch an Testkunden | mittel |
| M3 | Sentry auf Live: Messungen (Spans) gehen seit Sentry 11 ohne Schwärzung geheimer Link-Tokens raus; Abhilfe nur auf Staging | gering bis mittel |
| M4 | Sicherheitsupdates (Next.js 16.5.2 u. a.) nur auf Staging, Live läuft auf Next.js 16.4.6 | gering bis mittel |
| M5 | Kindersparplan ohne Registerprüfung: Partnerliste nennt „Versicherungsvermittler“ und „§ 34d GewO“, obwohl der Code den Kindersparplan als „keine Versicherungssparte“ führt; Befugnis der Abnehmer ungeprüft | mittel |
| M6 | 17 geparkte Katzen-Leads ungenutzt; Code verwirft nach 48 Stunden, liegen sie noch mit Kontaktdaten da, ist die Frist verlängert | gering |
| M7 | Policen just in time: Auflage A5 bleibt erfüllt, Karte sagt „ablegen und auslesen“, ausgelesen wird ohne ZDR-Nachweis aber nicht | gering |
| M8 | Hinweis „Partner beim Termin dabei“ in Bestätigung und Erinnerungen, Variante mit „direkt gemeinsam entscheiden“ | gering |
| M9 | Digital-Omnibus KI (VO 2026/1744): Art. 50 Abs. 1 und 4 unverändert, Abs. 2 Übergang bis 2.12.2026 | ohne Befund (belegt) |
| M10 | Pipedrive plus Mail, Storno-Standard, erste Woche per Rechnung, Buchungsseite /termin in Du-Form, Erklärvideos, Zahlungssperre nachholen, Kampagnen-Aufgabe, Valtureon/HvK | ohne Befund |
| M11 | Meta-Fenster (A25) weiter nicht umgesetzt; Standard im Code „Einladung“, Admin-Einstellung nicht einsehbar | wie J2 |

---

## Funde im Einzelnen

### M1 Katzen-Formular mit Einwilligung per „Senden“ (gering bis mittel)
- **Was:** Seit 23.12. läuft laut PG-Chat ein neues Meta-Formular (Seite „Pfotenschutz“) mit dem Text: „Ihre persönlichen Angebote zur Katzenversicherung erhalten Sie von einem Versicherungsvermittler aus unserer Partnerliste per Telefon, E-Mail oder WhatsApp. Mit Tippen auf „Senden“ willigen Sie ein, dass wir Ihre Angaben an diesen Partner weitergeben und er Sie auf diesen Wegen zu Ihrer Anfrage kontaktiert. Partnerliste mit Name, Ort und Registernummer: https://app.performancegrowth.de/partner/katze. Widerruf jederzeit mit „STOPP“ per WhatsApp oder per E-Mail an ole.kannapinn@performancegrowth.de. Mehr in der Datenschutzerklärung.“ Die Partnerliste `/partner/katze` ist seit 937506c9 live (`src/app/partner/[produkt]/page.tsx`, Produkt „Katzenkrankenversicherung“) und nennt am Fuß die Ole Kannapinn UG mit Anschrift.
- **Abgleich mit A1 (21.12.):**
  - Empfänger und Kanäle: erfüllt (Partnerliste mit Link, ein Vermittler, Telefon, E-Mail, WhatsApp).
  - **Verantwortlicher fehlt im Text.** „wir“ auf einer Seite namens „Pfotenschutz“ sagt nicht, wer die Daten weitergibt. Die UG steht erst auf der Partnerliste und in der Datenschutzerklärung. Für eine informierte Einwilligung muss die Person mindestens wissen, wer der Verantwortliche ist (ErwG 42 DSGVO [LDH, früherer Lauf], [EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); A1 verlangte deshalb „die Ole Kannapinn UG (performancegrowth)“ im Text.
  - **Zustimmung zur elektronischen Erstinformation fehlt.** § 16 Abs. 2 Nr. 2 lit. b, Abs. 3 VersVermV [LDH, früherer Lauf] ([§ 16](https://www.gesetze-im-internet.de/versvermv_2018/__16.html)): Auskunft über eine Website nur mit Zustimmung. Pflicht des Käufers; ohne den Satz muss er die Zustimmung im ersten Anruf holen oder auf Papier informieren.
  - **Widerruf „mit STOPP per WhatsApp“:** Performancegrowth schreibt Pool-Leads nicht per WhatsApp an; das „STOPP“ landet beim Käufer. Der Weg ist zulässig, wenn klar ist, an wen. Art. 7 Abs. 3 DSGVO (Widerruf so einfach wie die Erteilung).
  - **Partnerliste:** bei einem Abnehmer fehlt der Ort (laut Chat). Die Firma und Registernummer identifizieren ihn; der Text verspricht aber „Name, Ort und Registernummer“. Der Ort gehört nachgetragen (Partner-Angaben am Kunden, `partnerAnschrift`).
  - **Liste nur hinter einem Link:** LG Düsseldorf 20.12.2013, 33 O 95/13 [LDH, 28.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/duesseldorf/lg_duesseldorf/j2013/33_O_95_13_U_Urteil_20131220.html)) hält eine Einwilligung für unzureichend, „dass insoweit auf eine Liste Bezug genommen wird, die gesondert angeklickt werden muss“ (Gewinnspiel mit Sponsorenliste); OLG Frankfurt 17.12.2015, 6 U 30/15 [LDH, 28.12.] ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE190018347)): unwirksam bei Link auf 59 Unternehmen mit Abwahl je Unternehmen; der BGH hat das in I ZR 7/16 bestätigt (Leitsatz 1 [LDH, früherer Lauf], [rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml)). Unsere Liste ist kurz, ohne Abwahl, mit „genau einem Vermittler“ und ohne Gewinnspiel; das Restrisiko bleibt (Anwältin).
- **Norm:** § 7 Abs. 2 Nr. 1 UWG; Art. 4 Nr. 11, Art. 7, Art. 13 Abs. 1 lit. a und e DSGVO; BGH I ZR 169/10 „Einwilligung in Werbeanrufe II“ [LDH, früherer Lauf] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml)); Folge einer unwirksamen Einwilligung für den Lieferanten: LG Düsseldorf 33 O 95/13 (oben): Leadvertrag nach § 134 BGB nichtig, kein Vergütungsanspruch, keine Rückforderung durch den Käufer (§ 817 S. 2 BGB).
- **Risiko:** gering bis mittel (Text ist deutlich besser als das alte Formular; fehlender Verantwortlicher ist ein Transparenzmangel, kein Totalausfall).
- **Änderung:** A30. Neues Formular mit der Minimalfassung, altes abschalten, sobald das neue liefert (Meta-Formulare sind nach Veröffentlichung nicht änderbar). Ort beim betroffenen Abnehmer nachtragen.
- **Minimale Fassung [CONVERSION folgt]** (sieht der Endkunde im Meta-Sofortformular, Seite „Pfotenschutz“, Feld „Eigener Hinweis“ vor „Senden“, Sie-Form; Titel „Letzter Schritt: Tippen Sie unten auf „Senden““ bis A31 live ist unverändert lassen):
  „Mit Tippen auf „Senden“ willigen Sie ein, dass die Ole Kannapinn UG (haftungsbeschränkt) (performancegrowth) Ihre Angaben an einen Versicherungsvermittler aus unserer Partnerliste weitergibt und dieser Sie zu Ihrer Anfrage zur Katzenversicherung per Telefon, E-Mail oder WhatsApp kontaktiert. Partnerliste mit Name, Ort und Registernummer: https://app.performancegrowth.de/partner/katze. Seine Erstinformation erhalten Sie elektronisch per E-Mail oder Link. Widerruf jederzeit per E-Mail an ole.kannapinn@performancegrowth.de oder mit „STOPP“ an den Vermittler. Datenschutz: https://performancegrowth.de/datenschutz“
  - Pflichtinhalte: (1) Verantwortlicher mit Firma, (2) Empfänger: ein Vermittler aus der Partnerliste mit Link, (3) Zweck: Kontakt zur Anfrage Katzenversicherung, (4) Kanäle Telefon, E-Mail, WhatsApp, (5) Handlung „Senden“, (6) Zustimmung zur elektronischen Erstinformation, (7) Widerruf mit Weg und Empfänger, (8) Link zur Datenschutzerklärung.

### M2 Einwilligung aus dem Formular: Erkennung und Lieferung ohne Nachweis (mittel)
- **Was:** Seit f73cbb26 liest die App bei Pool-Formularen ohne Häkchen den Text einmal bei Meta (`src/lib/ppl/meta-formular.ts:56` ff., `knopfEinwilligungNachtragen`) und speichert ihn an der Zuordnung; je Lead geht Wortlaut, Zeitpunkt, Fassung und Kanäle als `PoolLead.consentData` mit (`formularEinwilligung`, `:25`). Das ist der Nachweis, den A1 und A28 verlangen. Zwei Lücken:
  1. `knopfEinwilligungAus` (`src/lib/einwilligung-leadformular.ts:70`) erkennt die Knopf-Einwilligung nur am Titel „Letzter Schritt: Tippen Sie unten auf „Senden““ oder am Text „Klick auf „Senden““. Der neue Katzen-Text sagt „Mit Tippen auf „Senden““. Weicht der Titel ab, wird **kein** Text gespeichert.
  2. Ohne Nachweis (`einw === null`) geht der Lead trotzdem in die Verteilung (`ingestPplFormular`, `:74`), und zwar **ohne** die Sperre „nur Partner“ (`src/lib/ppl/engine.ts:264`, `nurPartner` nur mit Nachweis): er kann an Testkunden und an Abnehmer gehen, die nicht auf der Partnerliste stehen, ohne Einwilligungstext in Mail oder Pipedrive.
- **Norm:** Art. 7 Abs. 1 DSGVO (Nachweispflicht); § 7 Abs. 2 Nr. 1 UWG; AG Bonn 82 OWi 400 Js 792/13 [LDH, 21.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2013/82_OWi_400_Js_792_13_362_13_Urteil_20131119.html)); LG Düsseldorf 33 O 95/13 [LDH, 28.12.] (Lieferant muss die Einwilligung je Adresse darlegen und beweisen können).
- **Risiko:** mittel, solange nicht belegt ist, dass die Katzen-Leads seit 23.12. `consentData` haben. Prüfung im Admin: Pool-Leads „Katze“ seit 23.12. mit Einwilligungsnachweis „Senden“.
- **Änderung:** A31 (Erkennung „Tippen“ wie „Klick“, kein Text). Pool-Leads ohne Nachweis parken statt liefern: B11 (ändert die Lieferung, darum Ole).

### M3 Sentry auf Live ohne Schwärzung in Messungen (gering bis mittel)
- **Was:** Live nutzt `@sentry/nextjs` 11.11.0. Laut Staging-Commit 702c32f0 gehen seit Sentry 11 Messungen (Seitenaufrufe, Anfragen) einzeln als Spans raus und laufen „weder durch beforeSendTransaction noch durch Event-Prozessoren“. Live (`src/instrumentation-client.ts:19`, `:20`) schwärzt nur Fehler und Transaktionen; `tracesSampleRate` 0,1 in Produktion. Damit können Adressen mit geheimen Link-Tokens (Angebot, Termin verwalten, Policen-Upload, Lauf-Tabelle `/api/ppl/lauf/[token]`) in Sentry landen. Die Abhilfe `scrubSpan` (`beforeSendSpan`) liegt nur auf Staging. Sentry ist kein neuer Unterauftragnehmer: Functional Software, Inc. steht schon in `SUBPROCESSORS` (`src/lib/legal-texts.ts:929`, Datenregion EU) und der Zweck „Fehlerüberwachung … keine Inhalte aus Leads“ ist unverändert richtig.
- **Norm:** Art. 5 Abs. 1 lit. c und f, Art. 32 Abs. 1 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); Zusage in `SUBPROCESSORS` und Policen-Auflage A7 (keine Medien-URLs in Fehlertracking).
- **Risiko:** gering bis mittel (Token = Zugangsschlüssel zu Leaddaten; Empfänger ist ein gelisteter Auftragsverarbeiter in der EU-Region).
- **Änderung:** A32. 702c32f0 auf Live bringen; danach in Sentry vorhandene Spans mit Token-Pfaden löschen lassen (Sentry-Projekt › Data Management, ohne Fundstelle); Lauf-Tabellen-Links, die in Spans standen, neu erzeugen (erst möglich mit A20). Kein Text.

### M4 Sicherheitsupdates nur auf Staging (gering bis mittel)
- **Was:** Staging hat Next.js 16.5.2 („Dezember-Sicherheitsrelease“, 06296d60), papaparse 5.7.1, mysql2 3.26.6 (f93a3b30) und es-toolkit 1.54.0 (ca98bbb5). Live steht auf Next.js 16.4.6 (`package.json`). Nur Playwright/Basis-Image wurde auf Live aktualisiert (3e168158).
- **Norm:** Art. 32 Abs. 1 DSGVO (Stand der Technik), Art. 5 Abs. 1 lit. f ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering bis mittel (welche Lücken der Release schließt, habe ich nicht geprüft; ohne Fundstelle).
- **Änderung:** A33. Sicherheitsupdates im nächsten Abendfenster auf Live, Tests wie üblich. Kein Text.

### M5 Kindersparplan ohne Registerprüfung (mittel)
- **Was:** Seit d904789b (22.12.) fragt die Bestellung bei reinem Kindersparplan keine Registernummer ab und bucht ohne Prüfung ab; Begründung im Code: Kindersparplan sei „keine Versicherungssparte“ (`src/lib/ppl/erste-woche-shared.ts`). Seit 50dc4758 (27.12.) gibt es `/partner/kindersparplan`; die Einwilligung im Quiz-Funnel bei Perspective verweist dorthin (Text nicht im Repo). Die Seite sagt für alle Produkte „An diese **Versicherungsvermittler** geben wir Ihre Angaben weiter“ und „Registernummer nach **§ 34d GewO**“. Ohne Prüfung kann dort ein Abnehmer ohne Registernummer stehen, und für einen Fondssparplan wäre § 34f GewO die passende Erlaubnis. Das Quiz fragt nach „Erfahrung mit Geldanlage“ und „Monatliche Sparrate“ (`src/lib/ppl/perspective.ts`), also nach einem Anlageprodukt.
- **Norm:** § 34f Abs. 1 GewO [LDH, 28.12.] ([gesetze-im-internet.de, GewO](https://www.gesetze-im-internet.de/gewo/)): Anlageberatung und Anlagevermittlung zu Anteilen an Investmentvermögen bedürfen als Finanzanlagenvermittler der Erlaubnis; § 34d GewO [LDH, früherer Lauf] für Versicherungsprodukte (fondsgebundene Kinderrente). Irreführung über den Empfänger der Daten: § 5 Abs. 1, Abs. 2 Nr. 3 UWG; Art. 13 Abs. 1 lit. e DSGVO. Für performancegrowth selbst: HessVGH 6.1.2006, 6 TG 985/05 [LDH, 28.12.] ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE190028351)): die BaFin hatte ein Call-Center, das nach Adressenselektion Interesse an einer Vermögensverwaltung abfragte, als erlaubnispflichtige Anlagevermittlung in Form des Nachweises eingestuft; der VGH hat die aufschiebende Wirkung angeordnet, weil diese Erstreckung nicht von der damaligen Richtlinie gedeckt war. Ob Leadverkauf zu Fondssparplänen heute Nachweis im Sinne des KWG ist, ist ohne Fundstelle (Anwältin). Für Versicherungen siehe BGH 28.11.2013, I ZR 7/13 „Online-Versicherungsvermittlung“ [LDH, 21.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302942014&psml=bsjrsprod.psml)).
- **Risiko:** mittel (falsche Angabe zum Empfänger in Einwilligung und Partnerliste; Abnehmer ohne Erlaubnis; Rückfall auf den Lieferanten nach LG Düsseldorf 33 O 95/13).
- **Änderung:** A34 (Partnerliste: Wortlaut für Kindersparplan, reine Ergänzung). B12: Registerprüfung auch für Kindersparplan (§ 34d oder § 34f; beide stehen im Vermittlerregister, das Format D-F-… erkennt `registerNummer` schon). Ole legt den Einwilligungstext aus dem Perspective-Quiz vor.
- **Minimale Fassung [CONVERSION folgt]** (sieht der Endkunde auf `/partner/kindersparplan`, Sie-Form; für Privatschutz und Katze bleibt der bisherige Text):
  - Einleitung: „An diese Vermittler geben wir Ihre Angaben weiter, wenn Sie eine Anfrage zum Kindersparplan stellen. Sie bekommen genau einen Vermittler.“
  - Fuß: „Registernummer nach § 34d oder § 34f GewO, einsehbar unter vermittlerregister.info.“ (Rest unverändert: Verantwortlicher, Anschrift, Widerruf, Datenschutz.)
  - Pflichtinhalte: zutreffende Art des Empfängers, je Partner Firma, Ort, Registernummer, Hinweis auf das Register mit der richtigen Erlaubnisnorm, Verantwortlicher, Widerruf, Datenschutzlink.

### M6 17 geparkte Katzen-Leads (gering)
- **Was:** Seit 42f49bf9 (21.12.) ist der kostenlose Bezug von CL Capital Living (Katzen über 4 Jahre) pausiert; passende Leads werden geparkt. Laut Chat liegen 17 ungenutzt. Im Code verfallen geparkte Leads nach `PPL_PARK_MAX_HOURS` (Standard 48 Stunden) und verlieren Name, Telefon, E-Mail und Antworten (`src/lib/ppl/engine.ts`, `expireParked`; `src/lib/ppl/parken.ts`). Liegen sie nach einer Woche noch mit Kontaktdaten da, ist die Variable auf Railway erhöht (nicht eingesehen) oder der Verfall läuft nicht.
- **Norm:** Art. 5 Abs. 1 lit. b und e DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)): Die Einwilligung deckt die Weitergabe zur Anfrage an einen Partner; Aufbewahren ohne absehbare Weitergabe deckt sie nicht. Eigene Löschfrist im Code: 48 Stunden geparkt, 30 Tage für verworfene.
- **Risiko:** gering.
- **Vorschlag:** B13. Ole entscheidet binnen einer Woche: an einen Partner von der Liste liefern (Lead hat für einen Vermittler aus der Partnerliste eingewilligt) oder verwerfen (Kontaktdaten weg). Variable prüfen.

### M7 Policen: Zustimmung bei der ersten Police (gering)
- **Was:** 13703734 (22.12.): Der Einrichtungsschritt entfällt; kommt die erste Kranken-, BU- oder Lebens-Police ohne Freigabe, wird sie wie bisher nicht abgerufen und bei Meta gelöscht, der Inhaber bekommt eine Karte „Policen mit Gesundheitsangaben annehmen?“ und einen neutralen Push. Neu und gut: Eine Einwilligung des Leads in der Sach-Fassung deckt keine Gesundheitsangaben (`decktGesundheit`, `src/lib/policen/bitte.ts`), auch nach späterer Freigabe nicht. Die Zustimmung speichert Wortlaut, Fassung und Datenschutz-URL (`stimmeAvvZu`, `src/lib/policen/freischaltung.ts:86`). Die Karte sagt: „Damit Ihr Assistent sie für Sie ablegen und auslesen darf …“. Kranken, BU und Leben werden aber ohne ZDR-Nachweis nicht ausgelesen (`freigegebeneSparten`, `src/lib/policen/auslesen/konfig.ts:101`).
- **Norm:** Art. 28 Abs. 3, Art. 9 Abs. 2 lit. a DSGVO; § 5 Abs. 1 UWG gegenüber dem Vermittler (ohne Fundstelle zur Erheblichkeit).
- **Risiko:** gering.
- **Änderung:** A35.
- **Minimale Fassung [CONVERSION folgt]** (sieht der Inhaber im Chat bzw. Kontakt des Leads, auf Heute und in der Terminvorbereitung, Sie-Form):
  „{Lead} hat eine Kranken-, BU- oder Lebens-Police geschickt. Damit Ihr Assistent sie für Sie ablegen darf, stimmen Sie einmal unserer Datenschutz-Ergänzung zu: Speicherung nur in der EU, Zugriff nur mit Zwei-Faktor-Anmeldung, Löschung 90 Tage nach dem Termin.“
  - Pflichtinhalte: Anlass, Zweck „ablegen“ (kein „auslesen“, solange der ZDR-Nachweis fehlt), Zustimmung zur AVV-Ergänzung, Speicherort EU, Zugriffsschutz, Löschfrist, Link „Ergänzung lesen“ (bleibt).

### M8 Mitentscheider-Hinweis in Bestätigung und Erinnerungen (gering)
- **Was:** 06f60721 (28.12.): Nennt der Lead im Kindersparplan-Quiz oder im Chat einen Mitentscheider, kommt ein Satz in Terminvorschlag, Bestätigung, „Ja, ich bin da“, Vortags- und Stunden-Erinnerung (`src/lib/whatsapp/mitentscheider-server.ts`, Texte `gespraech.ts`). Splittest: a „Wichtig: Ihr Partner oder Ihre Partnerin sollte beim Termin mit dabei sein, damit Sie direkt gemeinsam entscheiden können.“, b „… entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.“ (`src/lib/experimente.ts`).
- **Norm:** BGH 10.7.2018 [LDH, 24.11.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE309042018&psml=bsjrsprod.psml)) und BGH 15.12.2015, VI ZR 134/15 [LDH, 21.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302822016&psml=bsjrsprod.psml)): Service-Nachrichten mit werblichem Zusatz sind Werbung. Der Hinweis betrifft den gebuchten Termin; „direkt entscheiden“ zielt auf den Abschluss.
- **Risiko:** gering (Lead hat den Termin gebucht und in WhatsApp eingewilligt; Satz ist eher Ablauf als Werbung). Der Satz steht in Bestätigungs- und Erinnerungsvorlagen im freien Platzhalter {{4}} (`src/lib/whatsapp/reminders.ts`). Sind diese als „Utility“ eingereicht (Kategorie im Repo nicht je Vorlage sichtbar), kann Meta werbliche Zusätze als falsche Kategorie werten (ohne Fundstelle).
- **Änderung:** A36 (Text am Splittest, beide Varianten).
- **Minimale Fassung [CONVERSION folgt]** (sieht der Lead in WhatsApp, Bestätigung und Erinnerungen; Sie oder Du je Ansprache des Kunden):
  - Sie: „Entscheidet Ihr Partner oder Ihre Partnerin mit, kann er oder sie gern beim Termin dabei sein.“
  - Du: „Entscheidet dein Partner oder deine Partnerin mit, kann er oder sie gern beim Termin dabei sein.“
  - Pflichtinhalte: nur Ablaufhinweis zum gebuchten Termin, keine Aufforderung zum Abschluss, keine Ersparnis- oder Ergebniszusage.

### M9 Digital-Omnibus KI (ohne Befund, belegt)
VO (EU) 2026/1744 vom 8.7.2026 [LDH, 28.12.] ([EUR-Lex 32026R1744](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744)): In Art. 50 KI-VO wird nur Abs. 7 (Verhaltenskodizes) ersetzt; neu in Art. 111 ein Abs. 4: Anbieter von Systemen, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen und vor dem 2.8.2026 in Verkehr gebracht wurden, müssen Art. 50 Abs. 2 bis 2.12.2026 erfüllen (ErwG 38: vier Monate Übergang). Art. 50 Abs. 1 (Hinweis beim Chatbot) und Abs. 4 gelten unverändert seit 2.8.2026. Für uns: Kennzeichnung des Assistenten bleibt richtig (G8, J5); die Markierungspflicht nach Abs. 2 trifft den Anbieter des Bildmodells (OpenAI), unsere Pflicht bleibt A5 (Meta-Kennzeichnung bei KI-Bildern).

### M10 Ohne Befund (geprüft)
- **Pipedrive plus Mail** (e7705f7d): Lead geht zusätzlich per Mail an `deliveryEmail`; die Mail enthält den Einwilligungsnachweis wie beim Standard. Käufer ist Verantwortlicher für beide Kopien. Für Marco Rutsch löst das den Nachweis aus J8 praktisch; für den Webhook „crm“ (Huck) bleibt A28.
- **Storno-Standard** (a255188c): 7 Tage, vier Gründe, automatisch anerkannt, Ersatz; für Bestandsbezüge nur zugunsten der Kunden, keine AGB-Änderung nötig (ohne Fundstelle).
- **Erste Woche per Rechnung** (5c13f306): Rechnung mit denselben Positionen, Steuerhinweis und Bankverbindung im Fuß, Lieferung nach Zahlungseingang.
- **Einwilligungstext je Lead** (f73cbb26): der Nachweis selbst ist richtig angelegt (Wortlaut, Zeitpunkt, Fassung, Kanäle aus dem Text); Lücken siehe M2.
- **Buchungsseite /termin in Du-Form** (1468d7a8, schon im Stand 711610c6): B2B, Einwilligung unverändert in Ich-Form mit Kanälen und Widerruf; Firma und Interesse freiwillig (Art. 5 Abs. 1 lit. c, besser als vorher).
- Erklärvideos, Kampagnen-Automatik, Valtureon/HvK pausiert, Zahlungssperre 360dialog nachholen (Antwort nur auf eigene Nachrichten der Leads, höchstens 3 Tage zurück; ob außerhalb des 24-Stunden-Fensters Vorlagen genutzt werden, nicht geprüft), Allianz-Kalender, Policen-Formular auf Staging (nur Fehlerbehandlung).

### M11 Meta-Fenster (wie J2)
`src/components/whatsapp-meta-signup.tsx` unverändert: SDK lädt beim Anzeigen, `autoLogAppEvents: true`. Ohne Admin-Einstellung gilt im Code die Einladung (`waehleFlow`, `src/lib/whatsapp/meta-signup-shared.ts`); ob Ole den Standard auf „Meta-Fenster bei uns“ gestellt hat, ist im Repo nicht sichtbar. A25, A26, B9 offen.

---

## Policen per WhatsApp: Stand A1 bis A9 gegen Live (28.12.)
**Ampel GELB, A1 bis A9 erfüllt**, zum Teil verbessert (Sach-Einwilligung deckt keine Gesundheitsangaben). Einzelheiten und offene Punkte im Gutachten, Abschnitt „Prüfung Live-Code 28.12.“: Anlage 2 bei allen Kunden, Pilotliste v2 (A19), ZDR-Nachweis, Kartentext (A35), Team-Zugriff (B1).

## Benchmark-Klausel: Stand
Code 28.12.: `vorlagenVon`, `src/lib/kampagnen/context.ts`, `src/lib/anzeigenlernen.ts`, `src/app/api/ops/kampagne/route.ts`, `src/lib/datennutzung.ts` seit 07.12. unverändert. Creative-Lernen läuft **nicht** nur auf Oles Konten und Testkunden. **Ampel: Klausel GELB, Ist-Zustand ROT** (A12, A13). Neu: Tenor C-683/21 gelesen [LDH, 28.12.]. Einzelheiten in `docs/strategie/benchmark-klausel-entwurf.md`, Abschnitt „Stand 28.12.“.

---

## Vertriebsunterlagen (selbst geändert)
`docs/unterlagen/sprechzettel-vertrieb.md`, neuer Abschnitt „Wortwahl im Gespräch (Rechtsprüfung 28.12.2026)“: Kindersparplan-Käufer nach Erlaubnis fragen (§ 34d oder § 34f); Storno nur so beschreiben, wie es im Angebot steht; Kranken, BU und Leben werden beim ersten Eingang freigegeben, die erste Police muss der Kunde noch einmal schicken; Überweisung: erste Woche per Rechnung, Lieferung nach Zahlungseingang. PDF- und PPTX-Präsentationen nicht geändert.

## Ole muss entscheiden

| Nr | Thema | Vorschlag |
|---|---|---|
| E1 bis E16 | wie 21.12. (B1 bis B10, Auftrag versenden, Meta-Fenster, DSGVO-Antwort bei Abmahnung) | unverändert offen; vor allem E9: Teil A an PG geben (A1 bis A29 seit Wochen offen) |
| E17 | Pool-Leads ohne Einwilligungsnachweis (M2, B11) | parken statt liefern, Hinweis an Ole |
| E18 | Kindersparplan (M5, B12) | Registerprüfung wieder einschalten (§ 34d oder § 34f), bis dahin nur Abnehmer mit Registernummer liefern; Perspective-Text vorlegen |
| E19 | 17 geparkte Katzen-Leads (M6, B13) | binnen einer Woche liefern oder verwerfen; Variable `PPL_PARK_MAX_HOURS` prüfen |
| E20 | Katzen-Formular (M1, A30) | neues Formular mit Verantwortlichem und Erstinformation; Ort beim Abnehmer nachtragen lassen |

## Für später an die Anwältin
1. Partnerliste nur per Link in der Einwilligung (LG Düsseldorf 33 O 95/13, OLG Frankfurt 6 U 30/15, BGH I ZR 7/16); dynamische Liste und Nachweis des Listenstands (A1).
2. Leadvertrag und Einwilligung: Nichtigkeit nach § 134 BGB bei systematisch unwirksamen Einwilligungen (LG Düsseldorf 33 O 95/13), Folgen für Vergütung und Reklamation.
3. Kindersparplan: Ist der Leadverkauf zu Fondssparplänen Anlagevermittlung (Nachweis) nach KWG, und welche Erlaubnis müssen Abnehmer haben (HessVGH 6 TG 985/05, § 34f GewO)?
4. Wie 21.12.: Lauf-Tabelle (I1), CRM-Zugriff (H2), Team-Übernahme (H3), gemeinsames Anzeigenlernen mit C-683/21, Abmahnungen (J9), Facebook-SDK (J2), Policen-Restfragen, Umsatzsteuer (Steuerberater).

## Stand der Queue
Bearbeitet am 28.12.: Nr. 36 (Omnibus, belegt), Nr. 37 (Tenor C-683/21, belegt), Nr. 30 und 23 (LG Düsseldorf 33 O 95/13, BGH I ZR 46/09), Nr. 28 (nur Titel, BGH „Ansprechpartner“), Nr. 29 (kein Treffer), Nr. 22 (weiter unlesbar), Nr. 25 nicht abgefragt, Nr. 32 nicht abgefragt (Code unverändert). Neu: Nr. 38 bis 41. Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

## Fundstellen, Lauf 28.12.2026
- [LDH] VO (EU) 2026/1744: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744
- [LDH] EuGH 5.12.2023, C-683/21: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0683
- [LDH] § 34f GewO: https://www.gesetze-im-internet.de/gewo/
- [LDH] LG Düsseldorf 20.12.2013, 33 O 95/13: https://nrwe.justiz.nrw.de/lgs/duesseldorf/lg_duesseldorf/j2013/33_O_95_13_U_Urteil_20131220.html
- [LDH] OLG Frankfurt 17.12.2015, 6 U 30/15: https://www.lareda.hessenrecht.hessen.de/perma?d=LARE190018347
- [LDH] BGH 5.10.2010, I ZR 46/09 „Verbotsantrag bei Telefonwerbung“: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE310492011&psml=bsjrsprod.psml
- [LDH] HessVGH 6.1.2006, 6 TG 985/05: https://www.lareda.hessenrecht.hessen.de/perma?d=LARE190028351
- [LDH] BGH 21.4.2016, I ZR 151/15 „Ansprechpartner“ (nur Leitsatzanfang gesehen): https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE301552016&psml=bsjrsprod.psml
- [LDH] EDSA-Leitlinien 07/2020 (Text weiter unlesbar): https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-072020-concepts-controller-and-processor-gdpr_en
