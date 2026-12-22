# Entscheidungslog

Neueste oben. Je Eintrag: Datum, Beschluss, Stufe, wer, Begründung, Quelle. Freigaben von Ole wörtlich oder sinngemäß.

## 20.12.2026
- **BESCHLOSSEN (Ole, 20.12.2026: „1, 3 und 4 bitte bauen“): Zusage nach dem Komplettcheck, Erinnerungen mit Angebot,
  persönliche Nachricht am Termintag.** Erfolgsseite der Buchung: nach dem Komplettcheck allein „Am Montag um 11 Uhr
  bekommen Sie Ihr Angebot. … hält sich 30 Minuten nur für Sie frei.“ mit [Ich bin dabei] (Appointment.zugesagtAt),
  danach „Wo sind Sie zum Termin?“ (zusageOrt; unterwegs beim Video Tipp Kopfhörer), Kalender ruhig, solange nicht
  eingetragen, „Passt doch nicht? Jetzt verschieben“. Der Berater sieht „zugesagt, unterwegs“ in der Terminkarte.
  Vortag und 1 Stunde vorher nennen bei vollständigen Angaben das Angebot (neue Utility-Vorlagen `reminder_angebot`,
  `reminder_soon_angebot`, bis zur Freigabe die bisherigen; E-Mail und SMS-Ersatz entsprechend), Splittest
  `erinnerung_angebot` (b = bisherige Texte). Am Termintag 8:30 Uhr (vor 10 Uhr 7:30 Uhr) „Guten Morgen …, hier ist
  [Berater]. Bis später um 11 Uhr …“ nur per WhatsApp (`termin_morgen`), Splittest `termin_morgen` (b = ohne). Branch
  `termin-zusage`, Livegang entscheidet Ole.

## 19.12.2026
- **BESCHLOSSEN (Ole, 19.12.2026: „ja, beides bauen, SMS nur am Termintag“): Ersatzkette für Termin-Nachrichten und
  „kein WhatsApp“ je Nummer.** Anlass Fall Barg (Buchung 09:17 für 11:00 mit abweichender Handynummer, nur die
  Bestätigungsmail kam an). Geht eine Termin-Nachricht per WhatsApp nicht, Ersatz per E-Mail (1 Stunde, 15 Minuten,
  „wartet im Videoraum“ neu als Mail) und per SMS nur am Kalendertag des Termins (Kosten); Vortag nur E-Mail. Kein
  Doppelversand (TerminErsatz je Termin, Nachricht und Zeit). Erstanschreiben nach einer Buchung mit anderer Nummer
  entfällt. Umsetzung auf Branch `termin-ersatzkette`, Livegang entscheidet Ole (nur ab 20 Uhr).

## 08.12.2026
- **BESCHLOSSEN (Ole, 08.12.2026: „ja bau das“): WhatsApp-Vorlagen nennen den zuständigen Berater statt fest den
  Inhaber.** Kundenfall CL Capital Living (Vorlagen nannten „Herr Grzella“, die Leads bearbeitet Lisa). Umsetzung wie die
  Maklervollmacht v6: Die Person ist in allen Vorlagen mit Personennennung ein Meta-Platzhalter (neue Textversion je
  Zweck, `BERATER_PLATZHALTER_AB` in `lib/whatsapp/templates.ts`, Text sonst gleich), beim Senden der zuständige Berater
  wie im Freitext, sonst der Inhaber. Bis zur Freigabe bei Meta gehen die bisherigen Vorlagen mit ihren alten Werten.
  Kampagne „Lücke schließen“ zugleich mit der vorgemerkten Fassung der Rechtsvorprüfung (16.11.2026).

## 24.11.2026
- **BESCHLOSSEN (Ole, 24.11.2026): Nachfass-Mails und -WhatsApps richten sich nach dem bisherigen Verlauf.** „Das Tool
  muss anhand des bisherigen Verlaufs erkennen, was der nächste Schritt ist und die Mail entsprechend anpassen.“ Umsetzung:
  feste Regeln ohne KI (`lib/vertrieb/lage.ts`), Hinweis „Erkannt: …“ im Fenster „Nicht erreicht“ und im E-Mail-Fenster
  der Kontaktakte, WhatsApp außerhalb des 24-Stunden-Fensters nur mit freigegebenen Vorlagen. Texte zur Lage sind
  Standard, B-Fassung „Bezug zuerst“ läuft als Test `vertrieb_nachfassen_lage` (docs/firma/ab-tests.md).
- **BESCHLOSSEN (Ole, 24.11.2026, Stufe A): Bei Leadbestellungen (Nur Leads, Pay-per-Lead + Software) liefern wir
  immer nach und erstatten nichts; Garantien und andere nicht geltende AGB-Teile raus aus Leadangeboten.** Umsetzung:
  jede anerkannte Reklamation = 1 kostenloser Ersatzlead (kein 50:50), Reste bezahlter Bestellungen werden nachgeliefert,
  Erstattung nur in engen Ausnahmen (Anbieter kündigt, Erlaubnis fällt weg, dauerhaft keine Lieferung, z. B. mehr als
  3 Monate) wegen § 307 BGB. Nur neue Verträge; bestehende Bezüge und angenommene Angebote behalten die alten
  Bedingungen. Quelle: docs/recht/2026-11-24-nachlieferung-statt-erstattung.md.
- **BESCHLOSSEN (Ole, 24.11.2026): Der KI-Hinweis steht nur in der ersten Nachricht an den Lead, nicht in jeder
  Erinnerung; neuer Wortlaut der Erinnerung.** „Guten Tag Herr Kranert, hier ist noch einmal [Agentur]. Sollen wir mit
  Ihrer Anfrage zur Kfz-Versicherung weitermachen? Es dauert nur ein paar Minuten.“ (Du entsprechend), Sparte aus dem
  Produkt des Leads, ohne Sparte „mit Ihrer Anfrage“. Fragt der Lead, ob er mit einem Menschen schreibt, antwortet der
  Assistent immer ehrlich. Umsetzung: Vorlage `followup_nudge` v5 (bis zur Freigabe bei Meta die alte v4), Fassung mit
  Fußzeile „Digitaler KI-Assistent“ für Terminbestätigung und Erinnerung, wenn sie die erste Nachricht im Chat sind.
  Kein Splittest (direkter Auftrag). Quelle: docs/recht/2026-11-24-ki-hinweis-erste-nachricht.md, docs/firma/ab-tests.md.

## 23.11.2026
- **BESCHLOSSEN (Ole, 23.11.2026, Stufe A, ersetzt den vorläufigen Beschluss unten): Partner-Ltd. erhält eine virtuelle
  Beteiligung statt echter Anteile; Vergütung im Gleichlauf mit dem GF-Gehalt, Start erst ab fester Liquiditäts- und
  Rohertragsschwelle.** Einzelheiten nur in den Vertragsentwürfen bei Ole (nicht im Repository). Steuerbüro rechnet beide
  Varianten.
- **VORLÄUFIG BESCHLOSSEN (Ole, 23.11.2026, Simulation Beratertermin, vor Prüfung durch Steuerberater, Notar, Anwalt):
  Holding gehört Ole allein, Mirkos Iron Brain Ltd. (Zypern, Director Mirko) direkt 50 % an der operativen GmbH.**
  Reihenfolge: erst 100 % der UG steuerneutral in Oles Holding, dann Eintritt der Ltd per Kapitalerhöhung. Gewinnvorab,
  Reverse Vesting, Patt- und Ausschüttungsregel in der operativen Gesellschaft. Ole alleiniger Geschäftsführer („top so
  machen wir es“), Mirko über Vertriebsvereinbarung, Geschäftsführung für Mirko frühestens nach Prüfung in Zypern. UG
  zunächst unverändert einbringen, Umwandlung zur GmbH mit geprüfter Bilanz 2026. Gehalt und Miete in der operativen
  Gesellschaft. Private Entnahmen 2026 höchstens 3.000 €. Ziel: Ole und Mirko ziehen gleich viel aus der Firma.
  Grundlage und offene Punkte: Claude-Docs-Dokument „Grundlage Beratertermin“ (Abschnitt „Ergebnis der Simulation“).
- **BESCHLOSSEN (Ole, 23.11.2026): „Ja, bei jeder Absage nachfassen.“** Sagt ein Lead seinen Termin selbst ab (Link
  „Termin verwalten“, im Chat, Absage der Kalendereinladung), fragt der Assistent einmal per WhatsApp nach einem neuen
  Termin: 20 Minuten danach (im Chat abgesagt: 2 Stunden), nur Mo bis Sa 9 bis 19 Uhr, vorher in „Nächste Nachrichten“
  sichtbar und überspringbar. Nicht beim Verschieben, mit weiterem Termin, bei verlorenen Leads, Stopp, ohne WhatsApp,
  Pay-per-Lead, Assistent bzw. Nachfassen aus. Splittest `absage_nachfassen` (offene Frage gegen zwei konkrete Zeiten),
  Lernbuch docs/firma/ab-tests.md. Umsetzung: lib/absage-nachfassen.ts.

## 22.11.2026
- **BESCHLOSSEN (Ole, 22.11.2026): Variante A, Steuerberater bleibt, Belege automatisch per GetMyInvoices an DATEV.**
  Erst alles vollständig und zugeordnet übergeben, danach verhandelt Ole die laufende Buchhaltung (heute 250 € netto im
  Monat, Jahresabschluss extra) nach. Variante B (BuchhaltungsButler, Steuerberater nur Abschluss) bleibt Rückfall, falls
  er nicht nachgibt. Nächste Schritte siehe offene Aufgaben.
- **Vorlage dazu: Belegwerkzeug GetMyInvoices Professional** (Empfehlung CFO mit Red Team): Abruf aus Portalen und
  Postfächern ab 1.1.2026, Abgleich mit Commerzbank und Amex, Übergabe an DATEV Unternehmen online der Kanzlei, API für
  „Beleg ja/nein + Link“ je `BankTransaction`. Kosten ca. 99 € netto/Monat plus einmalig bis ca. 275 € fürs Nachholen,
  DATEV-Module ca. 21 €/Monat falls nicht über die Kanzlei. Candis (ab 389 €), DATEV allein (kein Portalabruf),
  Lexware Office und BuchhaltungsButler (doppelte Buchhaltung) verworfen. Bedingungen: 14-Tage-Test mit
  Abdeckungsprüfung der 19 Anbieter, AVV/Serverstandort geprüft, Fragen an den Steuerberater geklärt, Monatszahlung im
  ersten Quartal. Vorgaben Ole (22.11.): DATEV, ab 1.1.2026, Werkzeug statt Eigenbau. `protokolle/2026-11-22-belegwerkzeug.md`.
- **Bestellkonto für PPL-Hauptkunden** (A, Ole): Nico Yagci und Tobias D'Angelo bestellen wöchentlich selbst für ihre
  Vertriebspartner (vorerst nur Dennis Müller bzw. Lukas Socki) und zahlen zentral (eine Zahlungsart, Rechnung an sie).
  Technik und Livegang: docs/pay-per-lead.md, Abschnitt „Bestellkonto“.

## 21.11.2026
- **„Entscheidet noch jemand mit?“ vor dem Terminvorschlag** (A, Ole, 21.11. spät: als eigene Frage vor dem
  Terminvorschlag, damit der Termin nicht verlegt werden muss). Standard (Fassung a); ohne Antwort kommen die Zeiten nach
  30 Min. trotzdem, Terminwunsch geht immer vor. Nach AGENTS.md läuft trotzdem ein Test (`partner_vor_termin`, Fassung b:
  Halbsatz im Terminvorschlag plus Frage nach der Buchung); entschieden wird über die Buchungsquote, Verschiebequote als
  Gegenprobe (docs/firma/ab-tests.md).
- **Meilenstein: erste Agentur ongeboardet, erste Leads** (Allianz Henrik Lohmann). Führungsrunde (CEO, Customer Success,
  CPO): Lohmann erst „live“, wenn ein echter Lead geantwortet hat; 14-Tage-Begleitplan; Feature-Stopp außer Korrekturen
  für Lohmann und Einrichtung; Allianz-Einrichtungs-Branches bis 24.11. mergen.
- **Admin liest mit** (A, Ole, 21.11.): Push an Admins bei Lead (nur eigener Funnel bzw. Software, nicht Perspective),
  Termin und Abschluss, je Kunde über die Glocke abschaltbar. **Assistent automatisch an** beim Verbinden von WhatsApp,
  bei allen verbundenen Kunden eingeschaltet (A, Ole).
- **50/50-Test PKV: vorerst Ersatzkennzahl „gültige Leads je Besucher“** (A, Ole: „erstmal nur Ersatzkennzahl“): geliefert,
  verkauft, nicht storniert, nicht reklamiert. Grund: Von 66 PKV-Leads in 30 Tagen ist nur einer als erreicht markiert
  (Socki 0 von 29, Müller 1 von 3, verrata24 und HvK nur per E-Mail ohne Rückmeldung; Diagnose q=ppl-rueckmeldung).
  Klick-Rückmeldung in Mail/PDF vorerst nicht gebaut.
- **Qualitäts-Ereignis „LeadErreicht“ an Meta eingeschaltet** (A, Ole: „Ja“): FUNNEL_META_QUALITAET=an (Railway). Gesendet
  über die Conversions API, sobald der Vermittler einen Funnel-Lead als erreicht markiert (stündlich, nicht erst nach 14 Tagen),
  nur mit Cookie-Einwilligung, mit dem Leadpreis als Wert. Kampagnen optimieren weiter auf „Lead“; Umstellung auf das neue
  Ereignis erst bei genug Ereignissen je Woche (Lernphase). Perspective-Leads ohne Einwilligung zur Weitergabe: nie.
- **Eigener PKV-Funnel live, 50/50 gegen Perspective** (A, Ole: „50/50 vom Traffic, wenn unsere Version besser ist,
  Perspective abschalten“; DNS-Weg statt Anzeigen ändern): start.pkv-tarife.com (Ziel aller PKV-Anzeigen) zeigt seit
  21.11.2026 auf die App; die Weiche (`src/lib/funnel/weiche.ts`, `/f/pkv-beitrag/go`) schickt je Aufruf zufällig 50 % nach
  beitrag.pkv-tarife.com, 50 % zu Perspective (leads.performancegrowth.de/beitrag-halbieren). HvK-Anzeigen (utm_campaign
  hvk) immer Perspective. Entscheidung nach A/B-Regel (p < 0,01) auf erreichte bzw. terminierte Leads je Besucher; Testaufrufe
  (utm_source test, deploycheck, weichecheck) nicht mitzählen. L7 (Impressum, Datenschutz 6a) über Lovable veröffentlicht.
- **Kfz: Einstiegsfrage im Erstanschreiben** (B, Ole: „Bei KFZ brauchen wir noch eine Einstiegsfrage, die nicht direkt auf
  den Termin geht.“). Je Anlass aus dem Kfz-Leadformular eine feste Frage mit Knöpfen (Wechsel: „Wann läuft Ihr jetziger
  Vertrag aus?“, neues Auto: „Ist das neue Auto schon da?“, ohne Angabe: „Für Ihr jetziges Auto oder ein neues?“), danach
  direkt der Terminvorschlag mit der Antwort. A ist Standard (direkt beauftragt), B „Frage zuerst“ im A/B-Test
  (docs/firma/ab-tests.md). Vorlagen werden automatisch bei Meta eingereicht, bis zur Freigabe das bisherige Erstanschreiben.
  Wortlaut vom A/B-Test-Labor; Ole sieht ihn im Bericht und kann ihn vor dem Deploy ändern (sonst neue Version).
- **Kfz-Versicherung als Lead-Produkt** (B, Ole: „Folgendes braucht der Allianzer, um Preise zu rechnen: aus letzter
  Rechnung von Vorversicherer die SFR, Versicherungsscheinnummer und Versicherer. Typ (3 Ziffern oder Buchstaben),
  Hersteller (4 Ziffern), Fahrzeugschein.“; „Volle Versicherungsscheinnummer bitte mit auslesen“; „Bei Kfz auch
  Cross-Selling betreiben, also nach anderen Policen fragen“). Assistent bittet nach der Buchung um Fahrzeugschein und
  letzte Rechnung (Rückfall: HSN/TSN und Versicherer/SF-Klasse im Chat), lädt ein, weitere Policen mitzuschicken
  (Komplettcheck). Auslesen: HSN, TSN, Erstzulassung, volle Vers.-Nr. nur bei Kfz (Zweck SF-Übertragung,
  docs/recht/policen-whatsapp-gesundheitsdaten.md). Einwilligungs- und Vorlagentexte unverändert.
- **Kleine Fixes sofort deployen** (A, Ole: „bei kleinen fixes direkt pushen“): Kleine Fehlerkorrekturen mit grünen Tests
  gehen direkt live, auch tagsüber. Größere Änderungen (neue Funktionen, Umbauten, Migrationen mit Datenänderung) weiter
  abends ab 20 Uhr bzw. früher nur mit Oles Freigabe.
- **Abschlussbonus abgeschafft, stattdessen Jahresplan in der Präsentation** (A, Ole: „Nimm den Abschlussbonus raus
  überall und nimm in die Vertriebspräsentation den Jahresplan für 3 Monate sparen auf.“; Nachtrag: „Bei den offenen
  drin lassen. Habe ich schon versprochen.“). Neue Angebote haben keinen Bonus mehr (Formularfeld weg, serverseitig nur
  noch bei neuen Versionen bzw. Entwürfen offener Angebote, die ihn schon haben). Offene Angebote mit Bonus behalten ihn
  samt Anzeige, Erinnerungen und Abrechnung; angenommene Angebote werden wie vereinbart abgerechnet. Präsentation
  (Web, PPTX/PDF Vertreter und Makler): Folie „Jahresplan: 3 Monate sparen“ vor „Ihr Start in 3 Schritten“ (12 Monate
  Laufzeit, jährlich im Voraus, 9 statt 12 Monatsbeträge, Ersparnis in Euro); Bonusfolie nur noch bei Angeboten mit
  zugesagtem Bonus. Leitfaden Setter-Call, Einwandbehandlung und Sprechzettel ohne Bonus. Aufgabe „Abschlussbonus nur
  im Call ab 21.11.“ entfällt.

## 20.11.2026
- **Leitfaden Setter-Call, Fassung 4** (Ole): Interessent soll das Problem bei Neukundengewinnung oder Wachstum selbst
  aussprechen (Fragen nach Ursache, Versuchen, Dauer, Folgen, dann Bedarf bestätigen); neu Mitarbeiter und Bestand als
  Maßstab fürs Budget; Budget erst Bereitschaft, dann Zahl, dann Verfügbarkeit; Entscheider mit Nachfrage und Einladung.
  Rahmen „Auftrag im Termin, IBAN bereithalten“ samt Zögern-Satz gestrichen. `docs/firma/vertrieb/leitfaden-setter-call.md`.
- **Onboarding Herr Lohmann, Nacharbeiten** (A, Ole): (1) Nach der Annahme „Passwort jetzt festlegen“ auf der
  Angebotsseite, nur im Browser der Annahme (signiertes httpOnly-Merkmal, 12 h), Link entsteht erst beim Tippen; Mail
  bleibt Rückfall. Neue Links aus Knopf und „Einladungslink kopieren“ (Admin) entwerten den Mail-Link nicht mehr; sobald
  ein Passwort gesetzt ist, sind alle übrigen Links ungültig. (2) Nach einem Deploy: automatischer Reload höchstens alle
  30 s, danach Hinweis „Die App wurde aktualisiert. Bitte noch einmal tippen.“ (3) www.app.… → app.… per 308.
  (4) Ohne Website ersetzt die vollständige Erstinformation das Impressum in der Admin-Checkliste. (5) Status „Pilot bis …“
  (`Customer.pilotBis`): echter Kunde, keine Platz-Abrechnung bis zum Ende, Erinnerungen 7 Tage vorher und am Ende;
  bestehende Stripe-Abos bleiben unberührt. Umsetzung `src/lib/annahme-direktzugang*.ts`, `src/lib/neue-version.ts`,
  `src/lib/www-app-host.ts`, `src/lib/impressum-ersatz.ts`, `src/lib/pilot*.ts`.
- **Pay-per-Lead im Werbekonto des Vermittlers: Preismechanik „Festpreis je Lead minus Werbekosten“** (A, Ole: „finde
  besser 35 € pro Lead minus Werbekosten“): Kunde zahlt Meta direkt, wir rechnen Leads × Festpreis (z. B. Privatschutz 35 €)
  minus sein Meta-Budget ab; feste Pauschale je Lead bzw. „so viel wie Meta“ verworfen. 35 € sind der Endpreis brutto
  (Meta inkl. 13b-Steuer und unsere Rechnung inkl. USt), Software kommt dazu (Ole: „brutto zzgl. Software“). Abrechnung
  **wöchentlich per Lastschrift** (Ole): jeden Montag Leads der Vorwoche × 35 € minus deren Meta-Kosten, automatisch über
  Stripe; platzt die Lastschrift, pausieren die Kampagnen. Steuer: mit 19 % kalkulieren (`docs/recht/ust-ppl-im-kundenkonto-2026-11-20.md`),
  streng getrennt vom steuerfreien PPL aus unserem Konto. Nur mit Startpaket ab 1.500 € Leadumsatz; Software inklusive, solange mindestens 1.500 € Leadumsatz im Monat, sonst Listenpreis (Ole, ersetzt „ab 1.750 €“ und „ab 50 Leads“), auf der Rechnung
  als eigene Position 349 € netto. Produkte im neuen Modell: Privatschutz (35 €) und Kindersparplan (65 €, ohnehin 19 %,
  daher ohne Margeneinbuße; Abnehmer mit § 34f) (Ole). Offen: Fragen an den Steuerberater, Pilotkunde. Siehe `protokolle/2026-11-20-ppl-im-kundenkonto.md`.
- **Garantien: „Termine wahrgenommen“ für alle in den AGB klargestellt** (A, Ole: „ja, für alle in den AGB klarstellen“):
  Nur Absagen oder Versäumnisse des Vermittlers zählen gegen ihn; Absage, Verschiebung oder Nichterscheinen des
  Interessenten zählen als wahrgenommen, im Zweifel für den Kunden; Berechnung mit Liste auf Anfrage in Textform.
  Gilt als Klarstellung auch für bestehende Verträge. Berechnung in der Software angeglichen, keine Neuigkeit.
  Siehe `docs/recht/garantie-termine-wahrgenommen-2026-11-20.md`.
- **Löschfrist 30 Tage für verworfene Pay-per-Lead-Leads** (A, Ole): Ungültige, doppelte, von Hand verworfene und
  verfallene Pool-Leads (alle Endstatus außer ausgeliefert) verlieren 30 Tage nach Eingang Name, Telefon, E-Mail und
  Antworten (`PPL_DISCARD_DELETE_DAYS`); Produkt, PLZ, Gesellschaft, Beitrag, Anzeige, Zeitpunkte und Grund bleiben für
  die Auswertung. Die Dublettenprüfung (30 Tage) nutzt nur ausgelieferte und geparkte Leads und bleibt unberührt.
  Vermittler sehen davon nichts, daher keine Neuigkeit. Umsetzung `src/lib/ppl/loeschfrist.ts`, `expireDiscarded` in
  `engine.ts`, Aufruf im WhatsApp-Cron; `docs/datenschutz.md` Löschfristen.
- **Eigener PKV-Funnel statt Perspective** (A, Ole): Nachbau von start.pkv-tarife.com/beitrag-halbieren in der App, gleich unter
  neuer Subdomain `beitrag.pkv-tarife.com`. Dauerhaft A/B-Tests; Hauptkennzahl Umsatz je Besucher = Lead verkauft und
  nach 14 Tagen weder storniert noch reklamiert (unser PPL-Umsatz, weil Vermittler ihren Umsatz kaum eintragen).
  „Bis zu 50 %“ bleibt (Ole). Qualitäts-Ereignis an Meta erst nach Oles Freigabe.
- **A/B-Test Termin-Zusage** (A, Ole): Bestätigung mit „Kann Herr Kannapinn fest mit Ihnen rechnen?“ [Ja, sicher]
  [Lieber andere Zeit], vierte Zeile erlaubt; Vorlage „Halbzeit-Erinnerung“ wird schon eingereicht.
- **Befund:** Kein echter Kunde hat WhatsApp verbunden (nur Testkonto und Support). WhatsApp-A/B-Tests bekommen echte
  Daten erst mit dem ersten verbundenen Kunden.

- **Geparkte Pay-per-Lead-Leads verfallen nach 48 h** (A, Ole): Ein geparkter Lead (kein freies Kontingent) wird nur
  bis 48 h ab Eingang neu verteilt (`PPL_PARK_MAX_HOURS`), danach endgültig verworfen (Status `expired`) und nie wieder
  verkauft, auch nicht über Admin-Knöpfe. Kontaktdaten werden dabei gelöscht (Zweck entfallen, `docs/datenschutz.md`).
  Push und Slack nennen beim Parken die Frist; Kosten bleiben in der Auswertung als „verworfen (geparkt > 48 h)“ sichtbar.
  Vermittler sehen davon nichts, daher keine Neuigkeit. Umsetzung `src/lib/ppl/parken.ts`, `expireParked` in `engine.ts`.

- **Fußzeile Erstanschreiben „Digitaler KI-Assistent“** (A, Ole, Vorschlag „digitaler Assistent“; Recht: das Wort KI
  bleibt, KI-VO Art. 50). Technisch Version v12 (Text wie v10, B-Fassung weiter „Frage zuerst“), weil Meta eingereichte
  Fußzeilen nicht ändern lässt.
- **Policen-Hinweis ohne Opt-in** (A, Ole): nur als ein Satz in der Vortags-Terminerinnerung (A8 neu, GELB gering);
  eigene Erinnerungen weiter nur mit Opt-in (Häkchen oder künftig Knopf „Später schicken“). In der Strecke v2 ersetzt der Satz
  die eigene Nachricht am Vortag um 18 Uhr. Datenschutzhinweise (Text c) um „Terminerinnerungen“ ergänzt.
- **Erstanschreiben v10 sofort Standard** (A, Ole): feste Frage mit Antwortknöpfen, kurz (ohne „Mehr lesen“), PDF der
  Erstinformation bleibt im Kopf, Fußzeile nur „KI-Assistent“ (Rechtsprüfung grün, `docs/recht/erstanschreiben-fusszeile.md`),
  für alle Produkte inkl. Privatschutz. Dazu B-Fassung v11 („Frage zuerst“) im A/B-Test gegen v10.
- **A/B-Tests entwickelt immer ein ganzes Team** (A, Ole): A/B-Test-Labor mit Conversion-Texter, UX, Personas,
  Data, ggf. Recht; lernt aus allen bisherigen Tests (`docs/firma/ab-tests.md`).
- **Immer A/B-Tests bei Conversion-Nachrichten** (A, Ole): ständig eine B-Fassung im Test, Gewinner wird Standard,
  sofort nächster Test (AGENTS.md).
- **Setter und Closer im Vertrieb** (Ole): Auf performancegrowth.de/termin ist nur noch ein 15-Minuten-Telefonat buchbar
  (Ole ruft an; Budget, Mitentscheider, Start, Zahlen, Zusage zum Abschluss im Termin). Den 45-Minuten-Sales-Call
  („Beratungsgespräch“, Video) bucht Ole im Vertriebskontakt, Interessenten können ihn nicht selbst buchen.
  Leitfäden: `docs/firma/vertrieb/`.
- **Entscheidungs-Call abgeschaltet** (Ole): nicht mehr online buchbar, kein Buchungslink mehr in Angebotsmail,
  Angebotsseite und Zahlungserinnerung. Abgeschlossen wird im Beratungsgespräch. Schon gebuchte Termine bleiben.

- **Policen auslesen überarbeitet** (B, Umsetzung; Livegang für alle A, Ole): Spickzettel oben in der
  Terminvorbereitung, Vertragsseite mit einer Hauptaktion, Fristen konservativ mit Resttagen, „doppelt“ nur Haftpflicht,
  Hausrat, Rechtsschutz, Lead-Texte ohne Ersparnisversprechen. SUS 68 → 90 (Personas 84 bis 88), Recht GRÜN mit zwei
  gelben Auflagen (Sammelprüfung nicht für unplausible Felder; neue Meta-Vorlagen). **Einwilligungstexte werden nur
  geändert, wenn Versionierung (`FLOW_TEXT_VERSION`, `textHash`) und Nachweis stimmen**; diesmal unverändert.
  Quelle: `docs/ux/2026-11-19-policen-champions.md`, Abschnitt Ergebnis.
- **Empfehlungsmodul überarbeitet, bleibt ausgeblendet bis Ole einschaltet** (C, Führungsteam/CPO; Einschalten A, Ole).
  Umbau auf Branch `empfehlung-champions`: Einwilligung beim Abschluss, Obergrenze 3 Bitten je 365 Tage, Arbeitsliste
  „Heute fragen“, öffentliche Seiten in Du und Sie. SUS 58 → 91 (UX-Messung), Persona-Abnahme 84; Rechtsprüfung grün mit
  gelben Punkten. Vor dem Einschalten Hindernisse 1 bis 4 beheben und Screenshots nachholen.
  Quelle: `docs/ux/2026-11-19-empfehlung-champions.md` (Abschnitt 11), `docs/recht/empfehlungsmodul-2026-11-19.md`.
- **Bestandskunden-Modul überarbeitet, bleibt ausgeblendet** (B umgesetzt, Einschalten A, Ole). Cockpit „Heute zuerst“,
  Kampagne in einem Bildschirm mit Terminlink, Einwilligung als Umsatzhebel, ein automatisches Nachfassen.
  SUS 48 → 84 → 88 → 91 (Personas: 84 bis 89), Recht intern GRÜN. Vor dem Einschalten 5 Fehler beheben und eine
  Testwoche mit einem Allianz-Vertreter und einem Makler. Quelle: `docs/ux/2026-11-19-bestand-champions.md`
  (Abschnitt „Ergebnis“), Branch `bestand-champions`.
- **Führungsteam Phase 1 mit 19 Agenten** (A, Ole). Content & Brand, Partnerships, Investor Relations später.
  Alle Meetings laufen von Anfang an; an Agentenkosten wird nicht gespart.
- **Fokus zwei Wochen:** Abschlüsse mit Vorauszahlung, Umsatzsteuer klären, neue Kunden sauber live bringen.
  2 Wochen Feature-Stopp außerhalb des Plans (Empfehlung Führungsrunde, Freigabe-Tabelle im Claude-Dokument).
- **Reihenfolge des Geldes:** Umsatzsteuer-Rücklage, dann Oles Gehalt, dann Investitionen (Empfehlung CFO).
- **Kalt-Mails skalieren trotz Abmahnrisiko** (A, Ole), mit Schutz: Austragungen sofort und dauerhaft sperren,
  Hauptdomain nicht im Versand, Bounces unter 3 %, Fokus auf Signal Iduna und Allianz. Siehe `kaltakquise.md`.
- **Instantly:** noch keine Kampagne live schalten (Ole). Light Speed empfohlen.
- **Maklervollmacht nach dem Termin:** Vorschlag mit einem Tipp statt Blindversand (A, Ole).
- **Policen-Formular v2 für alle Software-Kunden** (A, Ole); vorerst nur Testkunde, nach erfolgreichem Test für alle
  (`docs/recht/policen-whatsapp-gesundheitsdaten.md`).
- **Neue Verkaufspräsentation** (Fassung B) ist Standard; Fassung C läuft als Test dagegen (Ole).
- **Löschverlangen aus Kalt-Mails:** automatisch löschen und im Kontakt vermerken; bei Abmahnung keine Auto-Löschung;
  nur eigene Domains sperren, keine Konzern-Domains (Ole).
- **Zahlung nachträglich** und **Vorauszahlung mit Annahme** live (A, Ole), siehe `docs/recht/`.
- **Deploy nur bei grüner Testpipeline**; Code-Deploys werktags abends ab 20 Uhr, am Wochenende jederzeit (Ole, 21.11.2026); Blocker früher nur mit Oles Freigabe.
- **Policen auslesen für alle Sparten** (Ole): neu Unfall, Tier, Reise, Krankenzusatz, Pflege und „Sonstige“
  (Grunddaten jeder anderen Police). Unfall, Pflege und Krankenzusatz zählen wie PKV/BU/Leben als Gesundheitssparten:
  ausgelesen erst mit Nachweis „keine Speicherung“ beim KI-Anbieter (K2, Admin → Anbindungen) und Einwilligung mit
  Gesundheitsangaben. Unbeantwortete Sparten auf „Ihr Schutz im Überblick“ grau „Gleich besprechen“ (Entscheidung
  an Claude delegiert).
- **Ein Admin** (20.11.2026, Auftrag Ole 19.11.: „alte dinge, wie airtable können rausgenommen werden“): Der neue Admin
  unter /admin/neu ist der einzige. Die 60 alten Seiten unter /admin sind gelöscht, jede alte Adresse (auch Pushes,
  Mails, Lesezeichen) leitet dauerhaft weiter (`src/lib/admin-neu/umzug.ts`, `src/middleware.ts`). Werkzeuge ist die
  Gruppe Technik der Einstellungen. Airtable verschwindet aus der Oberfläche, der Abgleich im Hintergrund bleibt, bis
  AIRTABLE_SYNC_OFF gesetzt ist.
- **Admin v2 ist der einzige Admin** (19.11.2026, Abnahme in der Nacht zum 20.11.): Der alte Admin und der Schalter
  „Neue Oberfläche“ (Cookie pg_admin_neu) sind entfernt, alte Adressen leiten auf ihr Gegenstück. Airtable ist aus der
  Oberfläche raus, der Abgleich im Hintergrund bleibt, bis AIRTABLE_SYNC_OFF gesetzt ist. Abnahme: tsc, eslint, alle
  Unit-Tests und `next build` grün, Durchklick 124 Aufrufe (390 und 1280 px) ohne Fehler. Bewertung, SUS vorher/nachher
  und Restliste: `docs/ux/admin-neu/umbau-2026-11-19.md` (Abschnitt „Ergebnis“).

## 20.11.2026

- **Einrichtung für Allianz-Vertreter** (Ole, Punkte 3, 4, 10 nach der Einrichtung von Herrn Lohmann): Schritt 1 heißt
  „Ihre Angaben“ (Name, Telefon, Anschrift, Registernummer, bei Allianz Webex) und füllt Erstinformation und Signatur vor;
  Allianz-Vertreter verbinden den Kalender zuerst mit der Vertreternummer, Google/Outlook/Link eingeklappt; Meta-Schritt
  mit Vorprüfung (zweistufige Authentifizierung, zweiter Admin). Umsetzung UX/UI, Stufe B. Notiz: `docs/ux/onboarding-allianz-2026-11-20.md`.
- **HvK-Leads Frankfurt/Freiburg** (Ole): HvK kann voll beliefert werden, aber **auf keinen Fall Verlust**, Belieferungsquote
  zweitrangig. Kosten je Lead laut Ole aktuell 10 bis 15 €. Regeln: Start 60 €/Tag (Frankfurt 40, Freiburg 20), Deckel 500 €
  bis zur ersten HvK-Gutschrift, Pause bei über 30 € je angenommenem Lead nach 2 Tagen, Erhöhung nur unter 25 € und nach
  Eingang der Gutschrift. Liquidität im Blick: Montag 4.000 € USt, Eingänge 3.000 € (Socki, Seidel) und 900 € (HvK).
  Plan: `protokolle/2026-11-20-hvk-leads.md`. Start erst nach Rechtsprüfung der Texte und Oles Go.
- **Pay-per-Lead + Software** live (nur monatlich kündbar, erste Woche im Angebot, USt-Umbau, AGB „Umsatzsteuer auf Leads“).
- **Ergebnis-Präsentation** nach jedem Meeting/Team-Einsatz (README).
- **24.11.2026, Paket „Nur Leads“:** Leads per Stück ohne Software, ohne Monatsgebühr, ohne Laufzeit (Fall Kuhn). Annahme →
  Zahlungsart hinterlegen → Registerprüfung → erste Bestellung abgebucht (Ole: „Nach Registerprüfung“) → Kundenbereich nur
  mit Leads, Pipeline, Bestellen, Konto (Ole: „Dazu einfache Pipeline“). Paket `ppl` (`lib/offer-pricing.ts`,
  `lib/nur-leads.ts`), Besondere Bedingungen nach interner Rechtsprüfung (`docs/recht/2026-11-24-nur-leads.md`, Auflagen
  A1 bis A5). Wortlaut freigegeben, Einwilligung (A1) bestätigt, Leads exklusiv (Ole: „1 ok, 2 ok, 3 sind exklusiv!“).
- **24.11.2026, Reklamation im Pay-per-Lead-Angebot:** Angebote „Pay-per-Lead + Software“ nennen die Reklamation
  (7 Tage nach Zustellung in der App, Beispiele falsche Nummer, Dublette 30 Tage, Fake; Gutschrift auf der nächsten
  Rechnung, Grenzfälle zur Hälfte), im Angebot, am Annahme-Knopf und in der Auftragsbestätigung (`PPL_REKLAMATION`,
  `lib/vertrag-laufzeit.ts`). Gilt auch für das offene Angebot Kuhn (PG-2026-0168). Ole: „Ja passt … nur Pay per Leads“.
- **23.11.2026, Admin-Chats nur Leads:** Admins sehen in Betreuen → Chats bei Kunden-Nummern nur Pipeline-Chats (Lead
  zugeordnet oder selbst gebucht) und die Support-Nummer, keine privaten Chats bzw. Bestandskunden der Vermittler
  (Coexistence). Regel `ADMIN_CHAT_SICHTBAR` in `lib/whatsapp/nur-leads.ts`, gilt für Liste, Chat-Adresse, Aktionen und
  „Mein Tag“. Dazu Filter je Kunde. Ole: „das sollte ich nicht sehen, nur seine leads“.
- **22.11.2026, Partnerfrage:** im WhatsApp-Assistenten immer als eigene Frage vor dem Terminvorschlag, Splittest `partner_vor_termin` beendet (Fassung B aus). Ole: „ich möchte die frage nach partner immer eigenständig vor der buchung“.
- **22.11.2026, Kfz-Unterlagen prüfen:** Keine KI-Einordnung hochgeladener Fotos ohne ZDR-Nachweis (Datenschutz: Rot, K2,
  Fassung `.s1` ohne Gesundheitssatz). Stattdessen fragt die Bestätigung bei Kfz-Leads nach, ob Fahrzeugschein und letzte
  Rechnung beide dabei sind, mit Knopf „Weitere senden“. KI-Einordnung erst nach ZDR-Nachweis mit Auflagen A bis F
  (nur `.gN`, ein Aufzählungsfeld, Bremse, VVT/DSFA). Ole: „Ja einbauen“ → lokale Texterkennung (Tesseract im Dockerfile,
  `lib/policen/texterkennung.ts`): nur Kfz-Leads mit KI-Einwilligung, Text nie gespeichert, nur `LeadDocument.dokumentArt`;
  die Bestätigung nennt, was noch nicht erkannt ist. VVT-Eintrag „Dokumentart bestimmen (lokal)“ nachziehen.
- **22.11.2026, Leadformular ohne Häkchen (Lohmann):** Ole gibt den Wortlaut „Mit Klick auf ‚Senden‘ willigen Sie ein …“
  frei (Rechtsprüfung Gelb gering, `docs/recht/leadformular-einwilligung-knopf-2026-11-22.md`). Neue Formulare Kfz v4 Knopf
  (1712355006964288) und Privatschutz v5 Knopf (1867444814681861), Zuordnung mit Fassung `2026-11-22-knopf`, alte Formulare
  bleiben für Nachzügler zugeordnet. Alle 8 Anzeigen als Kopie mit neuem Formular, alte pausiert. Auswertung: Leads je
  Link-Klick vorher (Formular mit Häkchen) und nachher. Offen: Handy-Screenshot der Formular-Vorschau (Auflage 1);
  Ole danach: „Immer ohne Checkbox“ → Kampagnen-Builder legt alle neuen Formulare ohne Häkchen an (Standard-Fassung
  `2026-11-22-knopf`); alte Häkchen-Formulare werden weiter ausgewertet.
- **22.11.2026, Einwilligungstext kürzer (alle Formulare):** Ole: KI-Satz raus, Text conversionoptimiert. Standard jetzt
  Fassung `2026-11-22b-knopf`, Titel „Letzter Schritt: Tippen Sie unten auf „Senden““. Lohmann: neue Formulare Kfz v5
  (1829825371571727) und Privatschutz v6 (1837248347700709), Anzeigen erneut umgestellt (Lernphase am 22.11. zweimal neu).
- **22.11.2026, Vertriebs-CRM „Nicht erreicht“ und Gewonnen/Verloren:** Ole: „Bei Nicht erreicht geht WhatsApp und Email
  raus + ich brauche einen gewonnen, verloren button“. Nach dem Anruf-Ergebnis „Nicht erreicht“ gehen E-Mail (Resend,
  Antwort an Ole) und WhatsApp (Support-Nummer, Vorlage `pg_vertrieb_nicht_erreicht_v1`, UTILITY) mit persönlichem
  Buchungslink raus, höchstens einmal je 7 Tage, nur an warme Kontakte (Formular-Lead, Termin, Angebot, Antwort,
  „WhatsApp erlaubt“); reine Kaltkontakte bekommen nichts (§ 7 UWG, Schutz der Support-Nummer und der Hauptdomain).
  WhatsApp erst nach Freigabe der Vorlage bei Meta. Kontaktakte: Knöpfe „Gewonnen“ und „Verloren“ (mit Grund).
  Code: `lib/vertrieb/nicht-erreicht.ts`, `nicht-erreicht-server.ts`.
- **22.11.2026, ohne Garantie verkaufen** (Ole: „nimm die garantien für alle kommenden angebote raus, auch aus den
  vertriebsfolien. ich verkaufe erstmal ohne garantie“): Angebote ab 22.11.2026, 19:15 Uhr ohne Abschnitt „Garantien“
  (`GUARANTEES_UNTIL`), AGB „Garantien“ nur noch für ältere Angebote (Stand 22.11.2026), Empfehlungsseite ohne Garantien,
  Vertriebsfolie „Und wenn es schlecht läuft?“ ohne Garantien. Bestehende Verträge und schon versendete Angebote behalten
  ihre Garantien. Webseite: Eintrag in `docs/webseite-offen.md` (Montag).
- **22.11.2026, Keine Faxnummern im CRM:** Ole: „Fax-Nummern können bei allen Kontakten und Kontakten in der Zukunft
  immer raus.“ Spalte `SalesContact.fax` samt bestehender Nummern gelöscht (Migration `20261122140000_kontakt_fax_entfernen`),
  Anreicherung liest kein Fax mehr aus Impressum/Website, CSV-Import und Kontaktansicht ohne Fax.
- **22.11.2026, Vorauszahlung standardmäßig anbieten:** Ole: „biete die Vorauszahlung standardmäßig immer an“. Neue
  Angebote haben „Vorauszahlung anbieten“ vorausgewählt (6 Monate: 1 geschenkt, 12 Monate: 3 geschenkt); der Kunde wählt
  bei der Annahme weiter selbst, monatlich bleibt vorausgewählt. Abwählbar; greift nicht bei Pay-per-Lead, Startpreis
  oder ohne Laufzeit. Für „Zahlung nachträglich“ muss sie abgewählt werden.
- **22.11.2026, 20 Uhr eingespielt:** Terminsuche über 7 Tage (Wiedervorlage, Buchungslink nach zwei Absagen, Kalender
  voll → Aufgabe), Policen-Bitte nennt genannte Verträge bei allen Produkten (Ole: Variante A, im Fenster freie Nachricht
  ohne zweiten Knopf), Einrichtung Go-live-Hürden (anderer WhatsApp-Anbieter, private Einladungsmail, Firmengerät,
  Videolink-Pflicht, Makler, Test-Einladung; schon live geschaltete Kunden bleiben unberührt).
- **22.11.2026, Vorschau aller CRM-Nachrichten:** Ole: „Vorschau der Mails, die man im Admin-CRM raussenden wird, inkl.
  Templates“. Verkaufen → Geplante Nachrichten: Zeile antippen zeigt E-Mail und WhatsApp mit den echten Daten.
  Einstellungen → Mail- und WhatsApp-Vorlagen: alle automatischen Nachrichten mit Beispieldaten (Sie/Du) und Freigabestand
  der WhatsApp-Vorlagen. Versand und Vorschau nutzen dieselben Funktionen (`lib/vertrieb/nachricht-vorschau.ts`).
- **22.11.2026, A/B-Test „Nicht erreicht“ (Vertrieb):** Ole bestätigt den Wortlaut von Fassung B („Erreiche ich Sie besser
  vormittags oder nachmittags?“, Vorlage `pg_vertrieb_nicht_erreicht_b_v1`): „passt so“. Test läuft, Details in `docs/firma/ab-tests.md`.
- **22.11.2026, Belege: eigene Ablage statt GetMyInvoices (Ole):** GetMyInvoices ist unzuverlässig (Portale brechen ab,
  Mail-Import lückenhaft, falsche Belegdaten bei Weiterleitungen). Belege liegen jetzt in der App (Geld › Kosten › Belege):
  Beleg-Adresse belege-<token>@antwort.dein-beratungstermin.de, Upload (PDF/Bild/ZIP), KI-Auslesung, automatische Zuordnung
  zu Kontoumsätzen, Netto laut Beleg in der BWA. GetMyInvoices bleibt bis zur Übernahme seiner Dateien (Nachtlauf), dann
  kündbar (Probezeit bis 06.12.2026).
- **23.11.2026, Geschäftsführergehalt und Büromiete ab 01.01.2027 (Ole):** Kein rückwirkender Beginn (Rückwirkungsverbot
  beim beherrschenden Gesellschafter-GF, sonst vGA). Verträge schriftlich vor dem 01.01.2027: GF-Vertrag mit Festgehalt,
  Tantieme-Vereinbarung für 2027, Mietvertrag Arbeitszimmer (ortsüblich, eigener Raum). Steuerbüro prüft vorab und
  richtet die Lohnabrechnung ein. Erhöhungen später nur per Beschluss für die Zukunft.
- **23.11.2026, Leadformulare fragen die WhatsApp-Nummer ab:** Ole: 3 von 7 Lohmann-Leads ohne WhatsApp (2 Festnetz,
  vermutlich von Meta vorausgefüllt, 1 Handy ohne WhatsApp), obwohl das Formular auf die Handynummer lenkte. Statt
  PHONE nutzt der Kampagnen-Builder jetzt Metas Feld WHATSAPP_NUMBER (vorausgefüllt), der Import liest
  `whatsapp_number` vor `phone_number`. Lohmann sofort umgestellt (Ole): Kfz v6 (1125159183676509) und Privatschutz v7
  (2500202190504265), 8 neue Anzeigen mit gleichem Motiv und Text, alte werden pausiert, sobald die neuen freigegeben
  sind; alte Formulare bleiben zugeordnet (Nachzügler). Lernphase beginnt neu.
- **19.12.2026, Terminstrecke (Ole, Texte freigegeben):** Erfolgsseite der Buchung: erst „Ihr Termin steht“ mit [In meinen
  Kalender], dann die Kanäle der Bestätigung, dann die Fragen zur Angebotsberechnung direkt auf der Seite (gleicher Katalog
  wie die WhatsApp-Vorbereitung, lib/vorbereitung; Gesundheitsprodukte Zahn, PKV, BU sowie Tierkranken bleiben im Termin
  bzw. in WhatsApp). Neue Vorlagen (Utility): booking_confirmation v8 „hält sich … nur für Sie frei“ [Ja, ich bin da]
  [Lieber anderer Termin], booking_prep_nudge v4, reminder v6 (Vortag mit Sparsatz), reminder_soon v6 (auch 30 Min. vorher
  bei weniger als 2 Std. Vorlauf), termin_nicht_erreicht v1. Bis zur Freigabe bei Meta die bisherigen Fassungen. Anrufnummer
  je Berater (Mein Kalender), „unbestätigt, vorher kurz anrufen“ auf Heute ab 9 Uhr, Ergebnis-Push 30 Min. nach Terminende,
  „Nicht erschienen“ startet das Nachfassen sofort. Auswertung: Betreuen → Qualität → Angaben vorab.
- **22.12.2026, Kranken/BU/Leben just in time (Ole):** „Raus aus der Einrichtung und auf den Moment der ersten Police
  legen.“ Kein Einrichtungsschritt mehr; kommt die erste Police mit Gesundheitsbezug ohne Freigabe, bleibt es beim
  bisherigen Ablauf (nicht abgerufen, bei Meta gelöscht, Hinweis an den Lead), dazu Karte „Policen mit Gesundheitsangaben
  annehmen?“ im Chat, Kontakt, auf Heute und in der Terminvorbereitung sowie ein neutraler Push an den Inhaber.
  Unter Einstellungen → Datenschutz weiter einschaltbar. Zusätzlich: Eine Einwilligung des Leads in der Sach-Fassung deckt
  keine Gesundheitsangaben (auch nach späterer Freigabe nicht).
