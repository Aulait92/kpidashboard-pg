# Rechtsprüfung KW 52 (Stand 21.12.2026, Prüfzeitraum 14.12. bis 21.12.2026)

Vorprüfung, keine Rechtsberatung. Bis Budget für eine Anwältin da ist, ist diese Prüfung maßgeblich (Entscheidung Ole 18.11.2026); kritische Punkte lässt Ole anwaltlich prüfen.

Geprüft: pgmain Live (`origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 711610c6 vom 20.12.2026, 15:21 UTC), 65 Commits ohne Merges seit 58a110e6 (Stand der KW-51-Prüfung). Staging `origin/claude/whatsapp-crm` (e15f146f vom 20.12.2026) hat nur drei Commits zusätzlich (Next.js-Sicherheitsupdate 16.5.2, Kampagnen-Aufgabe, Tarifkatalog), alle ohne Rechtsbezug. Den Chat von PG Software habe ich diesmal nicht gelesen (freiwillig). Die UX-Pakete 1 und 2 und den Filter „Nur offene Kontakte“ habe ich am Live-Code geprüft (Filter bleibt wie er ist, Hinweis Ole). Meta-Anzeigen, Meta-App-Einstellungen, Railway-Variablen, Pipedrive und das CRM von Thomas Huck wurden nicht selbst eingesehen; dass App-Domains, Plattform und AGB-URL in der Meta-App eingetragen sind, ist Oles Angabe.

**Kennzeichnung.** [LDH] = Fundstelle aus Legal Data Hunter (Lauf 21.12.2026 oder, wo vermerkt, frühere Läufe). [Web] = Fundstelle aus einer Websuche (Firecrawl), nicht aus LDH. „Ohne Fundstelle“ = eigene Einschätzung. Links nur aus Tool-Ergebnissen.

**LDH-Status.** 19 Abfragen, alle erfolgreich, **Tageslimit nicht erreicht**, daher kein resets_at gemeldet (Plan „free“, Limit nach den bisherigen Läufen etwa 17 bis 21 Abfragen am Tag). Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

**Auftrag vom 14.12.** Ob er an PG ging, ist im Repo nicht dokumentiert. Im Code ist von A2 bis A23 **nichts umgesetzt**, A1 nur zum Teil (Partnerliste Privatschutz live, Katze fehlt, kein Listen-Hash). Einzelheiten je Nummer im Kopf von `docs/recht/auftrag-pg-2026-12-21.md`, dem neuen einzigen Auftragsdokument (ersetzt das vom 14.12.; Teil A: A1 bis A29, Teil B: B1 bis B10).

---

## Kurzüberblick

| Nr | Fund | Risiko |
|---|---|---|
| J1 | Terminstrecke: „schaut, wo Sie sparen können“ in Vortags-Erinnerung (Vorlage reminder v6) und im Betreff der Bestätigungsmail | gering bis mittel |
| J2 | WhatsApp verbinden über das Meta-Fenster: Facebook-SDK lädt schon beim Öffnen des Schritts, `autoLogAppEvents: true`, kein Hinweis | gering bis mittel |
| J3 | Meta App Review und Datenlöschseite: Angaben zum Facebook-Login fehlen auf der Löschseite | gering |
| J4 | Ersatzkette E-Mail und SMS bei Terminen: zulässig, Datenschutzhinweis für Leads und Unterauftragsliste beschreiben die SMS zu eng; AWS Bedrock fehlt im Hinweis an Leads | gering |
| J5 | Fragen auf der Buchungsseite, Zusage-Schritt, Termin morgen mit Angebot | ohne Befund |
| J6 | Kranken, BU, Leben ohne 2FA einschaltbar, 2FA beim Öffnen der Unterlagen | ohne Befund (verbessert) |
| J7 | Impressum automatisch vorbefüllen, „Einrichtung zurücksetzen“ nur für Testkunden | ohne Befund |
| J8 | Neuer Webhook „crm“ (Anbindung Huck): Einwilligungstext und Zeitpunkt werden nicht mitgeschickt | gering bis mittel |
| J9 | Antwort auf DSGVO-Mails im eigenen Vertrieb: Löschung sofort, auch wenn eine Abmahnung droht | mittel (Beweis), Ole |
| J10 | Meta-Klausel „AI Providers“ (seit 15.01.2026): Assistent ist geschäftsbezogen, aber ohne Themenbegrenzung im Prompt | gering |
| J11 | Lastschrift je Angebot wieder freischaltbar (`allowSepa`) | ohne Befund, Ergänzung zu A21 und B7 |
| J12 | UX-Pakete 1 und 2, Filter, Splittests, Anrede, Monatsberichte aus, Feedback-Seite, Postfach-Abgleich, kein WhatsApp je Nummer | ohne Befund |
| J13 | Partnerliste je Produkt live, aber nur Privatschutz; TKV-Produkte in bestehende Pools verschoben | gering (Stand A1) |

---

## Funde im Einzelnen

### J1 „Wo Sie sparen können“ in Erinnerung und Betreff (gering bis mittel)
- **Was:** `src/lib/termin-strecke-texte.ts:133` (`sparSatz`) liefert „wo Sie bei Ihren Versicherungen sparen können.“ (Du: „wo du bei deinen Versicherungen sparen kannst.“). Der Satz geht als {{4}} in die Vortags-Erinnerung `reminder` v6 (`src/lib/whatsapp/templates.ts:496`: „morgen um {{2}} schaut {{3}} mit Ihnen, {{4}} Legen Sie sich gern Ihre Unterlagen bereit.“). Der Betreff der Bestätigungsmail beim Komplettcheck (`termin-strecke-texte.ts:82`) lautet „{Tag}, {Uhr}: {Berater} schaut, wo Sie sparen können“. Beides setzt voraus, dass es eine Ersparnis gibt. Der Policen-Schritt sagt richtig „wo Sie vielleicht sparen können“ (`:277`).
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 1 UWG ([gesetze-im-internet.de, UWG § 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); Beweislast für eigene Angaben: BGH 3.7.2014 „Wir zahlen Höchstpreise“ [LDH, 15.12.] ([NeuRIS](https://testphase.rechtsinformationen.bund.de/suche/KORE301672014)); verwandt OLG Köln 30.1.1998, 6 U 73/97, Garantie-Aussage in Versicherungswerbung irreführend [LDH, 21.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/olgs/koeln/j1998/6_U_73_97urteil19980130.html)). Ein Urteil speziell zu „sparen“ habe ich nicht gefunden. Dazu die Hausregel: keine unbelegten Ersparniszusagen.
- **Risiko:** gering bis mittel. Der Lead hat schon gebucht, die Aussage steht aber in einer Service-Nachricht; eine Erinnerung mit Werbeversprechen schwächt außerdem die Einordnung als reine Service-Nachricht (BGH VI ZR 225/17 [LDH, 14.12.]).
- **Änderung:** A24. „ob“ statt „wo“. Ist v6 bei Meta noch nicht eingereicht oder noch nicht freigegeben, den neuen Satz direkt verwenden ({{4}} ist eine Variable, die Vorlage selbst ändert sich nicht).
- **Gewählter Text:** „schaut mit Ihnen, ob und wo Sie bei Ihren Versicherungen sparen können.“; Betreff „{Tag}, {Uhr}: {Berater} schaut, ob Sie sparen können“.

### J2 Facebook-SDK beim WhatsApp-Verbinden (gering bis mittel)
- **Was:** `src/components/whatsapp-meta-signup.tsx:81` lädt das SDK (`https://connect.facebook.net/de_DE/sdk.js`, `:43`) im `useEffect` beim Anzeigen des Knopfs, also bevor der Vermittler „Mit Facebook verbinden“ klickt, und ruft `FB.init` mit `autoLogAppEvents: true` (`:36`) auf. Damit setzt bzw. liest Meta beim bloßen Öffnen des Schritts Informationen im Browser und erhält App-Events. Unter dem Knopf steht kein Hinweis. PG hat dazu am 19.12. selbst einen Entwurf angelegt (`docs/recht/2026-12-19-whatsapp-meta-fenster-datenweitergabe-ENTWURF.md`); dessen Kurztext passt, der Vorschlag, den Abschnitt in `src/lib/datenschutz-vermittler.ts` aufzunehmen, aber nicht: Das ist der Hinweis an Leads. Das SDK betrifft den Vermittler als Nutzer der App, gehört also in die Datenschutzerklärung von performancegrowth (performancegrowth.de/datenschutz, nicht im Repo).
- **Norm:** § 25 Abs. 1 und Abs. 2 Nr. 2 TTDSG, heute TDDDG [LDH, 21.12.] ([gesetze-im-internet.de, § 25](https://www.gesetze-im-internet.de/ttdsg/__25.html)): ohne Einwilligung nur, wenn „unbedingt erforderlich, damit der Anbieter eines digitalen Dienstes einen vom Nutzer ausdrücklich gewünschten digitalen Dienst zur Verfügung stellen kann“. OLG Frankfurt 11.12.2025, 6 U 81/23: das Verbot gilt gegenüber jedermann [LDH] ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE260000013)); OLG Frankfurt 27.6.2024, 6 U 192/23: auch der Software-Anbieter haftet für Cookies auf fremden Seiten ohne Einwilligung [LDH, 21.12.] ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE240000913)). OLG Dresden 3.2.2026, 4 U 292/25, Leitsätze 3 und 4: Abgleich und Zwischenspeichern von Off-Site-Daten ist rechtfertigungsbedürftige Verarbeitung; wer Business Tools von Meta einbindet, ist mit Meta gemeinsam verantwortlich; Leitsatz 6: 1.500 € für Kontrollverlust [LDH, 21.12.] ([justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)). Art. 13, 26 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)).
- **Risiko:** gering bis mittel. Nach dem Klick ist das Fenster der vom Vermittler gewünschte Dienst (Ausnahme Abs. 2 Nr. 2, eigene Einschätzung); vorher und für App-Events greift die Ausnahme nicht. Betroffen sind nur Vermittler (B2B), die den Weg „Meta-Fenster bei uns“ nutzen.
- **Änderung:** A25. SDK erst beim Klick laden (oder frühestens nach der Wahl „neue Nummer“), `autoLogAppEvents: false`, Hinweis unter dem Knopf. A26 für die Löschseite. Absatz für die Website-Datenschutzerklärung siehe A25 (Ole bzw. Webseiten-Sitzung). Bis dahin Meta-Fenster nur für Testkunden (B9).
- **Gewählter Text:** „Sie geben Ihre Nummer im Fenster von Meta für uns und 360dialog frei. Meta erhält dabei technische Daten Ihres Browsers; Ihre Facebook-Zugangsdaten sehen und speichern wir nicht. Mehr in der Datenschutzerklärung.“

### J3 Meta App Review und Datenlöschung (gering)
- **Was:** Der Plan `docs/meta-app-review-public-profile.md` (19.12.) ist stimmig: `public_profile` nur zur Identifizierung im Signup, Token wird nicht gespeichert (`src/lib/whatsapp/meta-signup.ts`), gespeichert werden nur Konto- und Nummer-Kennungen und ein Audit-Eintrag. Die Löschseite `src/app/rechtliches/datenloeschung/page.tsx` (Pflichtangabe der Meta-App) behandelt Leads und Kunden, aber nicht den Facebook-Login beim Verbinden.
- **Norm:** Art. 12, 13, 17 DSGVO ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); Meta Platform Terms zur Datenlöschanleitung (ohne Fundstelle, nicht abgefragt).
- **Risiko:** gering (Ablehnung im Review eher als Rechtsfolge).
- **Antworten im Formular „Datenumgang“ (Vorschlag, deckungsgleich mit `SUBPROCESSORS` in `src/lib/legal-texts.ts`):**

| Frage bei Meta | Antwort |
|---|---|
| Verarbeiter, die Plattformdaten erhalten | 360dialog GmbH (WhatsApp Business API), Railway (Hosting EU), Anthropic, OpenAI und Amazon Web Services Bedrock Frankfurt (KI, nur Chatnachrichten, keine Profildaten), Cloudflare R2 (Ablage), Resend (E-Mail), Sentry (Fehler ohne Inhalte) |
| Verantwortlicher | Ole Kannapinn UG (haftungsbeschränkt), Anschrift wie Impressum |
| Behördenanfragen in den letzten 12 Monaten | nach Oles Kenntnis keine (Ole bestätigt) |
| Speicherung von `public_profile` | keine; nur WABA-ID und Nummer-ID, kein Token |

- **Änderung:** A26 (ein Abschnitt auf der Löschseite, Rechtstext ohne Marketing-Durchgang). Das Formular füllt Ole.

### J4 Ersatzkette E-Mail und SMS bei Terminen (gering)
- **Was:** `src/lib/termin-ersatz.ts` (19.12.): Scheitert WhatsApp (keine Einwilligung, kein WhatsApp, Nummer falsch), geht die Nachricht per E-Mail, am Termintag und bei „wartet“ bzw. „nicht erreicht“ zusätzlich per SMS (seven.io). Wer „STOPP“ geschrieben hat, bekommt nur E-Mail. Die SMS-Texte sind reine Service-Texte ohne Werbung. Der Hinweis an Leads (`src/lib/datenschutz-vermittler.ts:74`, Fassung 20.11.2026) beschreibt SMS nur für „nicht per WhatsApp erreichbar“ und „Link zur Terminwahl bzw. Erinnerung“; der Abschnitt „Erinnerungen und E-Mails“ (`:99` ff.) nennt nur WhatsApp und E-Mail. Die Fragen auf der Buchungsseite stehen nur allgemein drin. Unter „KI-Verarbeitung“ und bei den Empfängern (`:115`) fehlt AWS Bedrock (Frankfurt), das laut AVV Anlage 2 seit 24.11. genutzt wird. `SUBPROCESSORS` (`src/lib/legal-texts.ts:912`) beschreibt seven.io ebenso eng.
- **Norm:** Art. 6 Abs. 1 lit. b DSGVO für Terminnachrichten, Art. 13 Abs. 1 lit. c und e ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); Service-Nachrichten ohne Werbung: BGH 15.12.2015, VI ZR 134/15, automatische Bestätigungsmail mit Werbung ist unzulässig [LDH, 21.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302822016&psml=bsjrsprod.psml)); BGH 10.7.2018, VI ZR 225/17 [LDH, 14.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE309042018&psml=bsjrsprod.psml)).
- **Risiko:** gering (Kette selbst zulässig; Hinweis unvollständig).
- **Änderung:** A27. Hinweis ergänzen (fehlende Angaben, darf ich ohne Ole), Version hochzählen, `SUBPROCESSORS` erweitern. Weiter keine Werbung in Ersatz-SMS und Ersatz-Mails.

### J5 Buchungsseite, Zusage, Termin morgen (ohne Befund)
Fragen auf der Erfolgsseite der Buchung (`src/app/book/[slug]/actions.ts`, `src/lib/whatsapp/termin-strecke.ts`): Für Tierkranken, Zahn, PKV und BU gibt `seitenStand` null zurück, also keine Fragen; der Fragenkatalog fragt nach Vorschäden und Tiergesundheit, nicht nach der Gesundheit von Menschen; Adressfrage ausgenommen; Rate-Limit und Token-Prüfung vorhanden. Zusage-Schritt (`src/lib/termin-zusage.ts`): „hat die {n} Minuten fest nur für Sie reserviert“ und „Am Montag um 11 Uhr bekommen Sie Ihr Angebot.“ sind Ablaufangaben, keine Ergebnis- oder Preiszusage (geringes Restrisiko, falls im Termin kein Angebot kommt; eigene Einschätzung). Vorlage `termin_morgen` im Namen des Beraters: zulässig, weil der KI-Hinweis im Chat schon gegeben ist und die Nachricht nicht von der KI geschrieben wird (Art. 50 Abs. 1 KI-VO [LDH, 30.11.]).

### J6 2FA beim Öffnen von Unterlagen (ohne Befund, verbessert)
Commit e7f047ed: Kranken, BU, Leben lassen sich ohne 2FA einschalten, das Öffnen von Unterlagen und Chat-Dateien mit Gesundheitsbezug verlangt 2FA (`listUnterlagen`, `ladeUnterlage`, beide Routen), mit Wächter-Test; `docs/datenschutz.md` und `datenschutz-policen.md` sind angepasst. Der Schutz sitzt jetzt am Zugriff, nicht am Schalter: Art. 32 DSGVO erfüllt (eigene Einschätzung). Policen-Bedingungen A1 bis A9 bleiben erfüllt.

### J7 Impressum automatisch, Einrichtung zurücksetzen (ohne Befund)
`src/lib/impressum-auto.ts`: ein Abruf der Website des Vermittlers, keine Freemail-Domains, 8 s Zeitlimit; die Werte füllen die Erstinformation nur vor, `saveErstinfo` prüft und bestätigt wie bisher. Verantwortlich für die Richtigkeit bleibt der Vermittler (§ 15 VersVermV [LDH, 07.12.]). „Einrichtung zurücksetzen“ nur für interne Testkunden.

### J8 Webhook „crm“ ohne Einwilligungsnachweis (gering bis mittel)
- **Was:** `src/lib/ppl/delivery.ts:406` `crmWebhookBody` (Commit fdf29ca3, Anbindung Thomas Huck, 18.12.) schickt Vorname, Nachname, E-Mail, Telefon, Geburtsdatum, PLZ, Ort, Berufsgruppe und `custom_fields` (Versicherer, Dauer PKV, Monatsbeitrag), aber **keinen Einwilligungstext und keinen Zeitpunkt**. Das Standardformat schickt `consent`, `consentText` und `consentAt` (`:220`).
- **Norm:** Art. 7 Abs. 1 DSGVO, Nachweispflicht ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)); § 7 Abs. 2 Nr. 1 UWG; AG Bonn 19.11.2013, 82 OWi 400 Js 792/13: Einwilligung in Werbeanrufe nur wirksam, wenn sie gegenüber dem tatsächlich Werbenden erklärt ist [LDH, 21.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2013/82_OWi_400_Js_792_13_362_13_Urteil_20131119.html)); AG Bonn 10.10.2019, 715 OWi 5/19: 17.500 € Geldbuße wegen fahrlässiger Aufsichtspflichtverletzung [LDH, 21.12.] ([nrwe.justiz.nrw.de](https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2019/715_OWI_5_19_Urteil_20191010.html)).
- **Risiko:** gering bis mittel. Der Käufer ruft an und muss die Einwilligung belegen können; fehlt sie in seinem CRM, fällt die Frage auf performancegrowth als Lieferant zurück.
- **Änderung:** A28. In `custom_fields` zusätzlich `einwilligung_text` und `einwilligung_zeit` (ISO), oder, falls das CRM keine weiteren Felder annimmt, den Nachweis wie beim Standard per Mail oder PDF an den Käufer. Kein Endkunden-Text.

### J9 DSGVO-Antwort löscht sofort, auch bei Abmahnung (mittel, Ole)
- **Was:** `src/lib/vertrieb/datenschutz-antwort.ts` (Commit 392c3923): Der Knopf löscht direkt nach dem Senden (`:10`, Text `:156` „Unmittelbar nach dieser Nachricht löschen wir heute …“). Ist eine Abmahnung oder Unterlassungsforderung erkannt (`:90`), gibt es nur den Hinweis an Ole, keine Unterlassungserklärung abzugeben. Die Daten, die man zur Verteidigung braucht (welche Mail ging wann an wen, Quelle der Adresse), sind danach weg.
- **Norm:** Art. 17 Abs. 3 lit. e DSGVO (keine Löschpflicht, soweit zur Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen erforderlich), Art. 18 Abs. 1 lit. c DSGVO (Einschränkung) ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)). Gegenstandswerte: KG Berlin 17.1.2022, 5 W 152/21, 3.000 € im Hauptsacheverfahren auch bei Werbe-E-Mail an einen Gewerbebetrieb [LDH, 21.12.] ([gesetze.berlin.de](https://gesetze.berlin.de/perma?d=NJRE001491567)).
- **Risiko:** mittel für die Verteidigung (Kosten, Nachweis von Einwilligung oder Rechtsmissbrauch), nicht für die DSGVO selbst.
- **Vorschlag:** B10. Bei `abmahnung` oder `unterlassungserklaerung` nicht löschen, sondern einschränken (gesperrt, nur Ole, Löschfrist 3 Jahre ab Jahresende) und in der Antwort einen Satz. Ole entscheidet, weil es den Ablauf seiner Antworten ändert.

### J10 Meta-Klausel „AI Providers“ (gering)
- **Was:** Seit 15.01.2026 verbieten die WhatsApp Business Solution Terms KI-Anbieter auf der Plattform, wenn KI die „primary (rather than incidental or ancillary) functionality“ ist [Web] ([Terms Vorschau](https://www.whatsapp.com/legal/business-solution-terms/preview?lang=en); Bericht [TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/)). Der Assistent (`src/lib/whatsapp/bot.ts`) dient der Terminvereinbarung und Vorbereitung für einen bestimmten Vermittler, ist als KI gekennzeichnet und berät nicht zu Tarifen (`:452` bis `:454`). Eine Regel, allgemeine oder themenfremde Fragen abzulehnen, fehlt.
- **Norm:** WhatsApp Business Solution Terms, Abschnitt „AI Providers“ [Web]; Art. 50 Abs. 1 KI-VO [LDH, 30.11.].
- **Risiko:** gering (geschäftsbezogener Assistent; Restrisiko, wenn Leads ihn als allgemeinen Chatbot nutzen).
- **Änderung:** A29. Prompt-Regel mit fester Antwort.
- **Gewählter Text:** „Da muss ich passen, ich bin nur für Ihren Termin mit {Berater} da. Soll ich Ihnen gleich eine Zeit vorschlagen?“

### J11 Lastschrift je Angebot (ohne Befund, Ergänzung)
Commit 46406ae9: `allowSepa` am Angebot (Ole, 14.12.); `zahlwegText` (`src/components/offer-document.tsx:156`) lässt dann „per SEPA-Lastschrift oder Karte“ stehen. A21 muss das berücksichtigen: Die Lastschrift-Sätze (Zeile 1281, 1302, `src/lib/ppl/kundenkonto.ts:170`, `:234`, `:235`) nur umstellen, wenn weder `acceptedAt` noch `allowSepa` gesetzt ist. B7 bleibt richtig („hinterlegte Zahlungsart“). Sprechzettel angepasst.

### J12 Ohne Befund (geprüft)
- UX-Pakete 1 und 2 (b29618e0, 9b0f0358, b9b4b9b4): Bestätigungsdialoge, Löschtext „Für Löschwünsche nach DSGVO … bleibt ein anonymer Eintrag“, Widerruf mit Löschen der Unterlagen nach Rückfrage: sachlich und richtig.
- Filter „Nur offene Kontakte“: ohne Rechtsbezug, bleibt.
- Splittests (`src/lib/experimente.ts`, `termin_morgen`, Erinnerungen mit Angebot): Varianten ohne Zusage; Zuordnung ohne personenbezogenes Profil.
- Anrede „Hallo Herr/Frau“, Monatsberichte aus, Feedback-Seite, Postfach-Abgleich gesendeter Mails, „kein WhatsApp“ je Nummer, Erklärvideos, Einrichtung neu gestaltet, Meta-Zuordnung über System-User, Lead-Eingang in den Pool, Aufträge verschieben.
- `templates.ts`: `booking_confirmation` v8 „… Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?“, `reminder_soon` v6, `termin_nicht_erreicht` v1, `reminder_angebot` v1: Service-Texte ohne Werbung. `FRUEHERER_TEXT` hält v7 bzw. v3 bis zur Meta-Freigabe.

### J13 Stand A1 Partnerliste (gering)
`/partner/privatschutz` ist live (217d92d2). `PARTNER_PRODUKTE` enthält nur Privatschutz, Katze fehlt; der Listen-Hash am Pool-Lead wird nicht gespeichert. Commit dcaf800a hat die TKV-Produkte Katze, Hund, Pferd in bestehende Pools verschoben; der Produktschlüssel der Partnerliste muss den Pools folgen (Ergänzung in A1). Risiko wie 14.12. (mittel für Pfotenschutz, solange das alte Formular läuft).

---

## Policen per WhatsApp: Stand A1 bis A9 gegen Live (21.12.)

Code der Policen-Strecke seit 14.12. bis auf `src/lib/policen/freischaltung.ts` unverändert (2FA jetzt beim Öffnen statt beim Einschalten, J6). Die Fragen auf der Buchungsseite und der Policen-Schritt laufen nur für Sachsparten („wo Sie vielleicht sparen können“); Erinnerungen und Ersatz-SMS enthalten keine Werbung und keine Einladung zu Policen. **Ampel GELB**, A1 bis A9 erfüllt; offen wie bisher Anlage 2 bei allen Kunden, Pilotliste v2 (A19), ZDR-Nachweis. Neu belegt [LDH, 21.12.]: DSK-Whitepaper Messenger im Krankenhaus vom 07.11.2019: WhatsApp „führt bei einer geschäftliche Nutzung zu einer Reihe von Problemen, die einen Einsatz im Krankenhaus weitgehend ausschließen“ ([datenschutzkonferenz-online.de](https://www.datenschutzkonferenz-online.de/media/oh/20191106_whitepaper_messenger_krankenhaus_dsk.pdf)); dazu DSK-Stellungnahme 29.04.2021 ([datenschutzkonferenz-online.de](https://www.datenschutzkonferenz-online.de/media/st/20210429_DSK_Stellungnahme_Messengerdienste_Krankenhausbereich.pdf)). Das stützt die Empfehlung, Kranken, BU und Leben nicht über WhatsApp, sondern über den EU-Upload-Link zu holen (Gutachten E1). Einzelheiten im Gutachten, Abschnitt „Prüfung Live-Code 21.12.“.

## Benchmark-Klausel: Stand

Code 21.12.: `vorlagenVon`, `src/lib/kampagnen/context.ts`, `src/lib/anzeigenlernen.ts` und `src/app/api/ops/kampagne/route.ts` unverändert seit 07.12. Quelle kann weiter **jeder** Kunde sein, geprüft wird nur ein Widerspruch. Kreatives Lernen läuft also **nicht** nur auf Oles Konten und Testkunden. **Ampel: GELB für die Klausel, ROT für den Ist-Zustand** (A12, A13 offen). Neu [LDH, 21.12.]: EuGH 5.12.2023, C-683/21 (Große Kammer, Verantwortung des Verantwortlichen für den Auftragsverarbeiter) aufgelöst, Tenor nicht gelesen; OLG Dresden 4 U 292/25, Leitsatz 4 (gemeinsame Verantwortung beim Einbinden fremder Werkzeuge) als Parallele für die Rolle von performancegrowth beim gemeinsamen Lernen. EDSA 07/2020 nicht erneut versucht (Meldung offen). Eingearbeitet in `docs/strategie/benchmark-klausel-entwurf.md`, Abschnitt „Stand 21.12.“. Nicht an PG gesendet, keine Kunden kontaktiert.

---

## Vertriebsunterlagen (selbst geändert)

`docs/unterlagen/sprechzettel-vertrieb.md`: Zahlung: Lastschrift nur, wenn im Angebot freigeschaltet (J11); Wortwahl „ob Sie sparen können“ statt „wo“ (J1); Unterlagen aus Kranken, BU und Leben nur mit 2FA (J6); Meta-Fenster: „Ihre Facebook-Zugangsdaten sehen und speichern wir nicht“ (J2); Impressum wird vorbefüllt, der Vermittler prüft und bestätigt (J7). PDF- und PPTX-Präsentationen nicht geändert.

## Ole muss entscheiden

| Nr | Thema | Vorschlag |
|---|---|---|
| E1 bis E8 | wie 14.12. (Team-Übernahme, Platzkosten, Pfotenschutz, laufende Anzeigen, Pipedrive-Absatz, AWS-Mitteilung, Abmahnungen, AGB Lastschrift) | unverändert offen, Vorschläge wie 14.12. (B1 bis B7) |
| E9 | Auftrag versenden | Teil A aus `auftrag-pg-2026-12-21.md` jetzt an PG geben (A1, A13 mittleres Risiko seit 30.11.) |
| E10 bis E12 | wie 15.12. (Sperre deckungsgleich, Fußzeile Kalt-Mails, Gesundheitsfilter Zahn) | unverändert offen (B5 Nachtrag, B8) |
| E13 | DSGVO-Antwort bei Abmahnung (J9, B10) | einschränken statt löschen, Satz in der Antwort |
| E14 | Webhook „crm“ für Huck (J8) | Einwilligung mitschicken (A28, Teil A); falls Huck keine Felder annimmt, Lieferung bis dahin zusätzlich mit Nachweis-PDF per Mail |
| E15 | Meta App Review (J3) | Formular mit der Tabelle aus J3 ausfüllen; Absatz Meta-Fenster in die Website-Datenschutzerklärung (A25) vor der Freigabe |
| E16 | Meta-Fenster als Standard (J2, B9) | „Meta-Fenster bei uns“ bis A25 und Website-Absatz live sind nur für Testkunden; danach freigeben |

## Für später an die Anwältin

1. PPL-Einwilligung mit dynamischer Partnerliste und Haftung von performancegrowth als Lieferant (H1, I5, J8; AG Bonn 82 OWi 400 Js 792/13 und 715 OWi 5/19 als Anhaltspunkte).
2. Lauf-Tabelle per geheimem Link (I1), Zugriff auf das CRM des Käufers (H2).
3. Team-Übernahme fremder Leads mit Gesundheitsdaten (H3).
4. Gemeinsames Anzeigenlernen (A12, A13, Benchmark-Entwurf), mit C-683/21.
5. Abmahnungen: Gegenstandswert (KG 3.000 €), Reichweite der Erklärung, Aufbewahrung zur Verteidigung (J9).
6. Facebook-SDK im Kundenbereich: gemeinsame Verantwortung mit Meta nach OLG Dresden 4 U 292/25 auch für das Embedded Signup? (J2)
7. Restfragen Policen (Policen-Gutachten, Abschnitt „Für die Anwältin“).
8. Umsatzsteuer Leadverkauf: Steuerberater.

## Stand der Queue

Bearbeitet am 21.12.: Nr. 19 (Gegenstandswert belegt), Nr. 14 (kein Urteil zu „Re:“, verwandt BGH VI ZR 134/15), Nr. 23 und 30 (AG Bonn, Haftung des Lieferanten weiter offen), Nr. 29 (keine Aufsichtspraxis gefunden), Nr. 31 (BGH I ZR 7/13), Nr. 8 (Digital-Omnibus als VO (EU) 2026/1744 gefunden, Inhalt zu Art. 50 nicht gelesen), Nr. 5 (§ 25 TTDSG Wortlaut, OLG Frankfurt 6 U 192/23), Nr. 10 (DSK Messenger), Nr. 11 (C-683/21), Nr. 12 (BGH 14.3.2017 Volltext). Neu: Nr. 34 bis 37. Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

## Fundstellen, Lauf 21.12.2026

- [LDH] KG Berlin 17.1.2022, 5 W 152/21: https://gesetze.berlin.de/perma?d=NJRE001491567 ; KG 5 W 6/23: https://gesetze.berlin.de/perma?d=NJRE001567512 ; OLG Hamm 6 U 95/13: https://nrwe.justiz.nrw.de/olgs/hamm/j2013/6_U_95_13_Urteil_20131017.html
- [LDH] § 25 TTDSG: https://www.gesetze-im-internet.de/ttdsg/__25.html
- [LDH] OLG Frankfurt 6 U 81/23: https://www.lareda.hessenrecht.hessen.de/perma?d=LARE260000013 ; OLG Frankfurt 6 U 192/23: https://www.lareda.hessenrecht.hessen.de/perma?d=LARE240000913
- [LDH] OLG Dresden 3.2.2026, 4 U 292/25: https://www.justiz.sachsen.de/esamosplus/pages/index.aspx
- [LDH] BGH 28.11.2013, I ZR 7/13 „Online-Versicherungsvermittlung“: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302942014&psml=bsjrsprod.psml
- [LDH] AG Bonn 82 OWi 400 Js 792/13: https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2013/82_OWi_400_Js_792_13_362_13_Urteil_20131119.html ; AG Bonn 715 OWi 5/19: https://nrwe.justiz.nrw.de/lgs/bonn/ag_bonn/j2019/715_OWI_5_19_Urteil_20191010.html
- [LDH] BGH 14.3.2017, VI ZR 721/15: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303012017&psml=bsjrsprod.psml
- [LDH] BGH 15.12.2015, VI ZR 134/15: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302822016&psml=bsjrsprod.psml
- [LDH] OLG Köln 6 U 73/97: https://nrwe.justiz.nrw.de/olgs/koeln/j1998/6_U_73_97urteil19980130.html ; OLG Köln 6 U 63/25 (Inhalt nicht ausgewertet): https://nrwe.justiz.nrw.de/olgs/koeln/j2026/6_U_63_25_Urteil_20260311.html ; Honorar nach Jahresersparnis in Vermittler-AGB intransparent: https://www.gesetze-bayern.de/Content/Document/Y-300-Z-BECKRS-B-2025-N-20967
- [LDH] DSK Whitepaper Messenger 2019: https://www.datenschutzkonferenz-online.de/media/oh/20191106_whitepaper_messenger_krankenhaus_dsk.pdf ; DSK Stellungnahme 2021: https://www.datenschutzkonferenz-online.de/media/st/20210429_DSK_Stellungnahme_Messengerdienste_Krankenhausbereich.pdf
- [LDH] EuGH C-683/21: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0683
- [LDH] VO (EU) 2026/1744 (Änderung KI-VO): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744
- [Web] WhatsApp Business Solution Terms (Vorschau): https://www.whatsapp.com/legal/business-solution-terms/preview?lang=en ; TechCrunch 18.10.2025: https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/
