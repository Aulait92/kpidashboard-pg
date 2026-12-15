# Rechtsprüfung KW 51 (Stand 14.12.2026, Prüfzeitraum 06.12. bis 14.12.2026)

Vorprüfung, keine Rechtsberatung. Bis Budget für eine Anwältin da ist, ist diese Prüfung maßgeblich (Entscheidung Ole 18.11.2026); kritische Punkte lässt Ole anwaltlich prüfen.
Geprüft: pgmain Live (`origin/claude/facebook-ad-media-buyer-GdTgt`, Stand 58a110e6 vom 11.12.2026, 06:31 UTC), 17 Commits ohne Merges seit 99bb8c03 (Stand der KW-50-Prüfung), davon 46 Dateien unter `src`, `prisma`, `docs` (der Rest ist die Tarifkatalog-Quellprüfung). Staging `origin/claude/whatsapp-crm` (ca3acd46) hat zusätzlich nur die Tarifkatalog-Prüfung vom 13.12. Dazu nicht gemergte Branches mit Rechtsbezug: `origin/partnerliste-produkt` (bbbdc6d5, Partnerliste Privatschutz). Den Chat von PG Software (Sitzung session_01AGr77XAu2jS75fQAbdinYQ) habe ich als Daten gelesen: Neu vertontes Erklärvideo „WhatsApp verbinden“ („unser WhatsApp-Partner“ statt 360dialog, Branch `video-wa-1312`, nicht live) und der Hinweis, das Privatschutz-Formular erst nach der Partnerliste zu veröffentlichen. Meta-Anzeigen, Instantly, Railway-Variablen, Pipedrive und Google Sheets wurden nicht selbst eingesehen.

**Kennzeichnung.** [LDH] = Fundstelle aus Legal Data Hunter (Lauf 14.12.2026 oder, wo vermerkt, frühere Läufe). „Ohne Fundstelle“ = eigene Einschätzung. Links nur aus Tool-Ergebnissen.

**LDH-Status.** 17 Abfragen erfolgreich, dann Tageslimit. Antwort des Tools wörtlich: limit_type „day“, Plan „free“, Upgrade https://legaldatahunter.com/pricing, **resets_at 2026-12-15T05:45:00+00:00** (06:45 Uhr deutscher Zeit). Nicht mehr erreicht: Urteil EuGH C-21/23, EuGH C-34/21, Tenor C-49/11, Rechtsprechung zu Erfolgsangaben und Referenzwerbung. Eine Meldung an LDH (report_source_issue, data_quality) zu den unlesbaren EDSA-Leitlinien ist abgesetzt (report_id 4844eba9-0248-4779-ad66-183c8f8589f6).

**Auftrag vom 07.12.** Nicht an PG gegangen und im Code **nicht umgesetzt** (A1 bis A19; alle betroffenen Dateien unverändert, Einzelheiten im Kopf von `docs/recht/auftrag-pg-2026-12-14.md`). Teilweise vorbereitet: A1 (Partnerliste je Produkt auf `origin/partnerliste-produkt`, nur Privatschutz). Ein älterer Punkt ist erledigt: Cross-Selling-Vorlage v5 mit der Fassung der Rechtsvorprüfung vom 16.11. Alles offene steht im neuen, einzigen Auftragsdokument `docs/recht/auftrag-pg-2026-12-14.md` (Teil A: A1 bis A23, Teil B: B1 bis B7).

---

## Kurzüberblick

| Nr | Fund | Risiko |
|---|---|---|
| I1 | PPL-Lauf als CSV für Google Sheets: dauerhafter geheimer Link ohne Ablauf und ohne Sperre, mit allen Kontaktdaten | gering bis mittel |
| I2 | Keine neue Lastschrift mehr, Vertragstexte und AGB Kundenkonto sprechen weiter von Lastschrift | gering |
| I3 | „Später zahlen“ jetzt auch im Vertragstext und in der Angebotsmail | ohne Befund (verbessert) |
| I4 | WhatsApp-Vorlagen: zuständiger Berater als Meta-Platzhalter, „von [Firma]“ statt Statuszusatz | gering (Hinweis) |
| I5 | Öffentliche Partnerliste je Produkt (Privatschutz), noch nicht live | ohne Befund, Ergänzung für A1 |
| I6 | „Abschluss zurücknehmen“, „Verlorene ausblenden“, Produktfilter, Team-Mail „Zuständig“ | ohne Befund |
| I7 | Bewertungsbitte per WhatsApp nur mit Einwilligung (neu belegt) | ohne Befund |
| I8 | Erstinformation bei Leads, die der Käufer anruft: § 16 Abs. 4 VersVermV | gering |
| I9 | Kampagnen-KI beschreibt Makler als „unabhängig“ (Prompt seit 13.11.), keine Sperre in der Textprüfung | gering bis mittel |

---

## Funde im Einzelnen

### I1 PPL-Lauf als Tabelle: Link ohne Ablauf und Sperre (gering bis mittel)

- **Was:** Commits fbe69fa5 und cc577b7f (10.12., Fall Rutsch): Für jeden Wochenbezug gibt es unter `/api/ppl/lauf/<token>` eine CSV mit Eingang, Zustellstand, Name, Telefon, E-Mail, allen Formularantworten und Lead-ID aller Leads des laufenden Laufs, plus kostenlose Zusatzleads (`src/lib/ppl/lauf-export.ts`). Die Adresse ist öffentlich (`src/middleware.ts`, `PUBLIC_PREFIXES`), gedacht für `=IMPORTDATA(…)` im Google Sheet des Käufers. Token = Bezug-ID plus HMAC mit `ENCRYPTION_KEY`, kein Datenbankfeld, kein Ablauf; sperren ginge nur über einen neuen Schlüssel. Gut: gelöschte Leads (`erasedAt`) fehlen, Formeln werden entschärft, `noindex`, `no-store`, Rate-Limit. Dazu „nicht zugestellte Leads per E-Mail nachsenden“ (nur wenn der Lieferweg auf E-Mail steht): ohne Befund.
- **Rolle:** performancegrowth übermittelt an den Käufer (eigener Verantwortlicher, wie H1). Google ist beim Abruf per IMPORTDATA Auftragsverarbeiter des Käufers, nicht von performancegrowth (ohne Fundstelle).
- **Norm:** Art. 5 Abs. 1 lit. f, Art. 25, Art. 32 DSGVO [LDH, Volltext 18.11.; Art. 25 Abs. 2 im Wortlaut 07.12.] ([EUR-Lex 32016R0679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)): standardmäßig nicht ohne Eingreifen der Person einer unbestimmten Zahl von Personen zugänglich; Sicherheit dem Risiko angemessen. Ein unbefristeter, nicht sperrbarer Link reicht dafür bei Kontaktdaten vieler Verbraucher nicht (eigene Einschätzung).
- **Risiko: gering bis mittel.** Wird das Sheet geteilt oder der Link weitergeleitet, sind alle Leads dauerhaft offen, ohne Möglichkeit, das gezielt zu beenden.
- **Änderung:** A20 (Token in der Datenbank, Ablauf, Sperrknopf, Abrufprotokoll, Hinweistexte).
- **Kundensichtbar:** nur Ole (Admin) und Käufer (Mailsatz). Texte in A20.

### I2 Nur noch Karte, Texte sprechen von Lastschrift (gering)

- **Was:** Commits 0e2fb6c5, 4230e863, b2dd3f79, 8f5657a4: Karte vorausgewählt, seit 09.12. keine neue Lastschrift (`src/lib/zahlart.ts`), bestehende Mandate laufen weiter. Vor der Annahme ersetzt `zahlwegText` im Angebot „per SEPA-Lastschrift oder Karte“ durch „per Karte“; angenommene Angebote behalten ihren Text (richtig). Nicht erfasst: Kundenkonto im Angebot („auch für die wöchentliche Lastschrift“, `offer-document.tsx:1266`; „Leads werden wöchentlich per Lastschrift abgerechnet“, `:1287`), Angebotsmail Kundenkonto (`src/lib/ppl/kundenkonto.ts:170`), AGB Abschnitt Kundenkonto (`src/lib/legal-texts.ts:325`, `:332` bis `:336`).
- **Norm:** § 305c Abs. 2 BGB [LDH, 14.12.] ([BGB](https://www.gesetze-im-internet.de/bgb/)): Zweifel bei der Auslegung von AGB gehen zu Lasten des Verwenders; § 305c Abs. 1 (überraschende Klauseln) nicht berührt. § 307 Abs. 1 S. 2 BGB [LDH, 24.11.] ([§ 307](https://www.gesetze-im-internet.de/bgb/__307.html)).
- **Risiko: gering.** Widerspruch zwischen Zahlungsregel im Vertrag und tatsächlichem Zahlweg; die Pausenregel knüpft nur an eine zurückgegebene Lastschrift an und deckt eine gescheiterte Kartenzahlung nach dem Wortlaut nicht.
- **Änderung:** A21 (Angebots- und Mailtexte vor Annahme), B7 (AGB, Ole).

### I3 „Später zahlen“ im Vertrag (ohne Befund)

- **Was:** Commits 8f5657a4, 060b4206: Ist „Später zahlen“ erlaubt, sagt der Vertragstext jetzt „Auf Wunsch wählen Sie bei der Annahme einen späteren Zahlungstag, spätestens {n} Tage vor dem Start der Kampagne“, die Mail „Sie zahlen jetzt oder an einem späteren Tag Ihrer Wahl“. Vorher stand im Vertrag nur „mit Vertragsschluss fällig“, obwohl die Annahmeseite einen späteren Tag anbot. Gleiche Regel an allen Stellen (`spaeterZahlenMoeglich`).
- **Bewertung:** beseitigt einen Widerspruch (§ 305c Abs. 2 BGB [LDH]); keine Garantie- oder Erfolgszusage. Ohne Befund.

### I4 WhatsApp-Vorlagen mit dem zuständigen Berater (gering, Hinweis)

- **Was:** Commits d709ad47, 6ac5f396, 6a367589 (08.12., Fall CL Capital Living): In 17 Vorlagen ist die Person ein Meta-Platzhalter (zuständiger Berater, sonst Inhaber); Kampagnen sagen „hier ist {Berater} von [Firma]“ statt „hier ist [Berater][Rolle]“ (vorher z. B. „, Ihr Versicherungsmakler“ oder „ von der Allianz“). Cross-Selling v5 mit der Fassung vom 16.11. („Beim Thema … gibt es oft Lücken“) statt „Viele meiner Kunden haben … eine Lücke“: Auftrag vom 16.11. damit erledigt. Bewertungsbitte und Empfehlungsdank mit „hier ist …“ vorn, Text sonst gleich.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG [LDH, 24.11.] ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)). Die Statusangabe nach § 15 VersVermV ist beim ersten Geschäftskontakt Pflicht, nicht in jeder späteren Nachricht ([§ 15](https://www.gesetze-im-internet.de/versvermv_2018/__15.html) [LDH, 07.12.]); Kampagnen gehen an Bestandskunden. Neu [LDH, 14.12.]: OLG Dresden, 28.10.2025, 14 U 1740/24, Leitsatz: Die Bezeichnung „unabhängiger Versicherungsmakler“ ist irreführend, wenn dem Makler, wie in aller Regel, eine Vergütung vom Versicherer zufließt ([justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)).
- **Bewertung:** Die richtige Person zu nennen verbessert die Transparenz (vorher stand der Inhaber, obwohl eine Mitarbeiterin schrieb). Der Wegfall des Statuszusatzes ist zulässig. Hinweis: Bei Vertretern, deren Firmenname den Versicherer nicht erkennen lässt, war „von der Allianz“ hilfreich; kein Auftrag. Das Wort „unabhängig“ kommt in den WhatsApp-Vorlagen und den Vertriebsunterlagen nicht vor (geprüft), wohl aber im Prompt der Kampagnen-KI (I9); im Sprechzettel jetzt ausdrücklich ausgeschlossen.
- **Änderung:** keine; A10 nutzt dasselbe Muster.

### I5 Öffentliche Partnerliste je Produkt (ohne Befund, Ergänzung zu A1)

- **Was:** Branch `origin/partnerliste-produkt` (bbbdc6d5, 11.12., nicht live): `/partner/privatschutz` listet automatisch alle aktiven Abnehmer des Produkts mit Firma, Ansprechpartner, Sitz und Registernummer, „Sie bekommen genau einen Vermittler“, Verantwortlicher, Widerruf per E-Mail, Datenschutzlink, `noindex`.
- **Norm:** BGH 28.5.2020, I ZR 7/16 „Cookie-Einwilligung II“, Leitsatz 1 [LDH, 07.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE303592020&psml=bsjrsprod.psml)); BGH 25.10.2012, I ZR 169/10, Leitsatz 3 [LDH, 07.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE300552013&psml=bsjrsprod.psml)).
- **Bewertung:** Genau das, was H1 verlangt. Zwei Ergänzungen: (1) Pfotenschutz (Katze) aufnehmen, (2) weil die Liste sich mit den Bezügen ändert, den Stand je Einwilligung sichern; sonst lässt sich später nicht belegen, welche Unternehmen der Lead beim Absenden sehen konnte (Beweislast Art. 7 Abs. 1 DSGVO [LDH]). In A1 eingearbeitet.

### I6 Ohne Befund (geprüft)

- „Abschluss zurücknehmen“ (6b554389): Lead zurück auf den vorigen Status, automatisch angelegter Vertrag „storniert“, Verlaufseintrag. Datenbestand bleibt nachvollziehbar.
- „Verlorene ausblenden“ (d42f26ca, ef09d41b): nur Ansicht; Löschfristen unverändert, kein „Assistent schreibt“ mehr bei verlorenen Leads (weniger Nachrichten, gut).
- Produktfilter in Chats (e8da2213), Team-Mail „Zuständig: noch frei“ (0aae3b28): ohne Rechtsbezug.
- Keine Bestell-Erinnerung für einen Testkunden (3e3296f2): ohne Rechtsbezug.
- Sicherheitsupdate Basis-Image Playwright (58a110e6): gut.
- Drei Migrationen sind nur Neuigkeiten-Einträge; keine neuen Drittanbieter, keine neuen Tracking-Dienste, keine Preisänderung, keine Änderung an Policen, Gesundheitsdaten, Einwilligungen, Maklervollmacht, Beratungsdokumentation, Impressum oder Datenschutzerklärung.

### I7 Bewertungsbitte per WhatsApp (ohne Befund, neu belegt)

- **Was:** Die Bewertungsbitte (`review_request` v4) geht nur mit gespeicherter Einwilligung raus (`src/lib/empfehlung/requests.ts:421` ff., „Bewertungsbitte ist Werbung“), STOPP sperrt.
- **Norm:** BGH 10.7.2018, VI ZR 225/17 [LDH, 14.12.] ([rechtsprechung-im-internet.de](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE309042018&psml=bsjrsprod.psml)), Leitsatz 2: Eine Kundenzufriedenheitsbefragung per E-Mail ist auch dann Werbung, wenn mit der E-Mail eine Rechnung übersandt wird; Leitsatz 3: ohne Einwilligung bzw. Widerspruchsmöglichkeit nach § 7 Abs. 3 UWG grundsätzlich rechtswidrig. Die Umsetzung entspricht dem.

### I8 Erstinformation, wenn der Käufer anruft (gering)

- **Was:** Pipedrive- und Mail-Leads schreibt die App nie selbst an, also gibt es dort keinen Erstinformations-Hinweis (H12, richtig). Marco Rutsch und CL rufen die Leads an.
- **Norm:** § 16 VersVermV [LDH, 14.12.] ([gesetze-im-internet.de](https://www.gesetze-im-internet.de/versvermv_2018/__16.html)): Abs. 1 Mitteilung auf Papier; Abs. 2 Nr. 1 anderer dauerhafter Datenträger, wenn angemessen und der Versicherungsnehmer zwischen Papier und Datenträger wählen konnte; Abs. 2 Nr. 2 Website, wenn personalisiert oder wenn angemessen, der Versicherungsnehmer zugestimmt hat und Adresse und Fundstelle elektronisch mitgeteilt wurden; Abs. 3 angemessen insbesondere, wenn er eine E-Mail-Adresse mitteilt; **Abs. 4 bei telefonischem Kontakt unmittelbar nach dem ersten Geschäftskontakt.**
- **Bewertung:** Pflicht des Käufers. performancegrowth sollte es dem Käufer leicht machen und im Formular die Zustimmung zur elektronischen Erstinformation einholen (Formulierung in A1). Das beantwortet auch Queue Nr. 21 (Nur-SMS): Ein Link in der SMS genügt, wenn der Lead der elektronischen Auskunft zugestimmt hat und die Seite abrufbar bleibt (Abs. 2 Nr. 2 lit. b).
- **Änderung:** A22 (Zeile in Lieferungsmail und Pipedrive-Notiz), B3 (Satz im Schreiben an Marco und CL).

### I9 Kampagnen-KI: Makler als „unabhängig“ beschrieben (gering bis mittel)

- **Was:** Der Kundenblock im Prompt der Kampagnen-Agenten beschreibt Makler als „Versicherungsmakler, unabhängig, vergleicht mehrere Versicherer“ (`src/lib/kampagnen/agents.ts:79`, seit Commit c5570225 vom 13.11.). Die Textprüfung (`pruefeText`, `VERBOTEN` in `src/lib/kampagnen/anzeige-creative.ts:182` ff.) sperrt Garantie, Prozent, Siegel, aber nicht „unabhängig“. Damit kann die KI Anzeigen mit „Ihr unabhängiger Makler“ schreiben. Nicht neu im Code, neu ist die Fundstelle.
- **Norm:** § 5 Abs. 1, Abs. 2 Nr. 3 UWG [LDH, 24.11.] ([§ 5](https://www.gesetze-im-internet.de/uwg_2004/__5.html)); OLG Dresden, Urteil vom 28.10.2025, 14 U 1740/24 [LDH, 14.12.] ([justiz.sachsen.de](https://www.justiz.sachsen.de/esamosplus/pages/index.aspx)), Leitsatz: „unabhängiger Versicherungsmakler“ ist irreführend, wenn ihm, wie in aller Regel, eine Vergütung vom Versicherer zuwächst; die Angabe löst bei einem erheblichen Teil des Verkehrs eine Fehlvorstellung aus.
- **Risiko: gering bis mittel.** Abmahnfähig durch Mitbewerber und Verbände; trifft den Makler als Werbenden, performancegrowth als Ersteller der Anzeige mit.
- **Änderung:** A23 (Prompt ohne „unabhängig“, Sperre in `VERBOTEN` und `pruefeKiVorschlag`); Ole prüft laufende Makler-Anzeigen mit (B3, Kfz-Prüfung um „unabhängig“ erweitern).

---

## Policen per WhatsApp: Stand A1 bis A9 gegen Live (14.12.)

Code der Policen-Strecke seit 04.12. unverändert (`src/lib/policen`, `src/lib/gesundheitsdaten.ts`, `src/lib/vorbereitung`, `src/lib/whatsapp/termin-strecke.ts`). Geprüft am Live-Code: Einwilligungstext `einwilligungText` (`src/lib/policen/bitte.ts:81` ff.) nennt Vermittler mit Firma, Zweck, KI-Auslesen in der EU, Gesundheitsangaben nur bei Freigabe, Meta mit US-Zugriff, performancegrowth, Widerruf mit „Widerruf“ und den Satz „Ohne automatisches Auslesen? Dann antworten Sie einfach „ohne KI““ (A9). Die geänderten Vorlagen `booking_confirmation` v7 und `booking_prep_nudge` v3 setzen nur den Berater als Platzhalter ein und laden nicht zu Policen ein; die Vortags-Erinnerung (A8a) ist unverändert. **Ampel GELB**, A1 bis A9 im Code erfüllt; offen wie bisher Anlage 2 bei allen Kunden, Pilotliste v2 (A19), ZDR-Nachweis (Kranken, BU, Leben werden nicht ausgelesen).

Neu belegt [LDH, 14.12.]: BGH VIII ZR 53/09 erneut per resolve_reference bestätigt (Leitsätze 1 und 2: selbständiger Versicherungsvertreter ist Geheimnisträger; bei Personenversicherung ist schon der Umstand der Vorsorge geschützt). BGH VI ZR 225/17 (Werbung in Service-Nachrichten): stützt A8, Erinnerungen ohne werblichen Zusatz. EDSA-Leitlinien 05/2020 (Einwilligung) jetzt als Quelle `EU/EDPB` gefunden, Text im Tool unlesbar (Meldung abgesetzt). Messenger-Rechtsprechung zu Gesundheitsdaten: zwei Suchen ohne einschlägigen Treffer (nur Familiengerichte zu Smartphones, BGH VI ZR 62/23 zum Auskunftsanspruch gegen eine PKV). Einzelheiten im Gutachten, Abschnitt „Prüfung Live-Code 14.12.“.

## Benchmark-Klausel: Stand

Code 14.12.: unverändert gegenüber 07.12. `vorlagenVon` nimmt weiter **jeden** Kunden als Quelle, geprüft wird nur ein Widerspruch (`src/lib/kampagnen/context.ts`, `pruefeVorlagenQuelle`; `src/lib/anzeigenlernen.ts`). Eine Beschränkung auf Oles Konten und Testkunden gibt es im Code nicht; „Mit KI füllen“ lernt nur aus dem eigenen Werbekonto. **Ampel: GELB für die Klausel, ROT für den Ist-Zustand des gemeinsamen Lernens** (A13 offen). Neu belegt [LDH, 14.12.]: § 2 Nr. 1 lit. a bis c GeschGehG vollständig, § 72 UrhG (Lichtbilder, Schutz für jedes Foto auch ohne Werkhöhe), § 305c Abs. 1 und 2 BGB, § 22 KUG erneut; EDSA-Leitlinien 07/2020 erneut gefunden, unlesbar. Eingearbeitet in `docs/strategie/benchmark-klausel-entwurf.md`, Abschnitt „Stand 14.12.“. Nicht an PG gesendet, keine Kunden kontaktiert.

---

## Vertriebsunterlagen (selbst geändert)

`docs/unterlagen/sprechzettel-vertrieb.md`: Zahlung nur noch per Karte oder Überweisung auf Anfrage, „Später zahlen“ nur wie im Angebot (I2, I3); Makler nie „unabhängig“ oder „neutral“ nennen, Vertreter „prüfen lassen“ statt „vergleichen“ (I9, H4); Hinweise zu Pay-per-Lead-Leads (Erstinformation nach dem Anruf, I8) und zur Lead-Tabelle (I1). PDF- und PPTX-Präsentationen nicht geändert; Ole bitte Folie 22 bzw. Zahlungsfolie auf „Lastschrift“ prüfen.

## Ole muss entscheiden

| Nr | Thema | Vorschlag |
|---|---|---|
| E1 | Team: fremde Leads übernehmen (H3, B1) | Standard „Nicht übernehmen“, Gesundheitssparten immer gesperrt |
| E2 | Team: Platzkosten durch Berater (H3, B2) | Nur Berater mit „bekommt Leads“ dürfen ziehen |
| E3 | Pfotenschutz bis zum neuen Formular (H1, I8, B3) | Neues Formular mit Partnerliste sofort; Marco und CL schriftlich: kein Kaltanruf, Bezug auf Anfrage, Erstinformation direkt nach dem Anruf |
| E4 | Laufende Anzeigen (H5, I9, B3) | Ole prüft Kfz auf „bis 30.11.“, „Wechselfrist“, „vergleichen“ und alle Makler-Anzeigen auf „unabhängig“ |
| E5 | Vertragsabsatz Pipedrive-Lieferung (H2, B6) | Absatz in die PPL-Bedingungen, ergänzt um die Lauf-Tabelle (nicht weitergeben) |
| E6 | AWS-Mitteilung in Textform (G5, B4) | wie 30.11. |
| E7 | Abmahnungen (G1, B5) | Frist 11.12. ist vorbei: Stand bestätigen |
| E8 | AGB Kundenkonto: Lastschrift (I2, B7) | „hinterlegte Zahlungsart“, Pause auch bei gescheiterter Kartenzahlung, nur neue Verträge |
| E9 | Auftrag versenden | Teil A jetzt an PG geben (seit 30.11. liegt alles; mittleres Risiko A1, A13) |

## Für später an die Anwältin

1. PPL-Einwilligung mit dynamischer Partnerliste per Link im Meta-Formular: reicht das für „bestimmter Fall“ und informiert, wenn der Stand je Lead gesichert wird? Haftung von performancegrowth als Lieferant der Einwilligung (H1, I5).
2. Lauf-Tabelle per IMPORTDATA: Übermittlung an den Käufer über einen geheimen Link, Google als dessen Auftragsverarbeiter (I1).
3. Zugriff auf das CRM des Käufers: Auftragsverarbeitung für den Käufer oder eigene Verarbeitung (H2).
4. Team-Übernahme fremder Leads mit Gesundheitsdaten: Grenzen nach Art. 25, 32 DSGVO und § 203 StGB innerhalb der Agentur (H3).
5. Gemeinsames Anzeigenlernen über Kunden hinweg: GeschGehG, § 72 UrhG für Kundenfotos, Banner als Vertragsänderung (A12, A13, Benchmark-Entwurf).
6. Offene Punkte vom 30.11.: Abmahnungen (Vertragsstrafe, Reichweite), Textform der AWS-Mitteilung, Leistungsdaten je Mitarbeiter.
7. Restfragen Policen (unverändert, Policen-Gutachten Abschnitt „Für die Anwältin“).
8. Umsatzsteuer Leadverkauf: Sache des Steuerberaters (verbindliche Auskunft).

## Stand der Queue

Neu belegt bzw. erledigt am 14.12.: Nr. 21 (§ 16 VersVermV), Nr. 6 (BGH VIII ZR 53/09 bestätigt), Nr. 10 (VI ZR 225/17 im Volltext-Auszug, EDSA 05/2020 gefunden, Messenger ohne Treffer), Nr. 11 (§ 2 GeschGehG, § 72 UrhG, § 305c BGB), Nr. 22 (beide EDSA-Leitlinien gefunden, unlesbar, gemeldet), Nr. 28 (OLG Dresden 14 U 1740/24). Neu: Nr. 29 bis 32. Einzelheiten in `docs/recht/legal-data-hunter-queue.md`.

## Fundstellen [LDH], Lauf 14.12.2026

- § 16 VersVermV, Einzelheiten der Mitteilung: https://www.gesetze-im-internet.de/versvermv_2018/__16.html
- §§ 61, 62 VVG, Beratung, Dokumentation, Textform vor Vertragsschluss: https://www.gesetze-im-internet.de/vvg_2008/ , https://www.gesetze-im-internet.de/vvg_2008/__62.html
- § 34d GewO, Begriff des Versicherungsvermittlers: https://www.gesetze-im-internet.de/gewo/
- § 2 GeschGehG: https://www.gesetze-im-internet.de/geschgehg/
- § 72 UrhG: https://www.gesetze-im-internet.de/urhg/
- § 305c BGB: https://www.gesetze-im-internet.de/bgb/
- § 22 KUG: https://www.gesetze-im-internet.de/kunsturhg/__22.html
- BGH 10.2.2010, VIII ZR 53/09: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302852010&psml=bsjrsprod.psml
- BGH 10.7.2018, VI ZR 225/17: https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE309042018&psml=bsjrsprod.psml
- OLG Dresden 28.10.2025, 14 U 1740/24 („unabhängiger Versicherungsmakler“ irreführend): https://www.justiz.sachsen.de/esamosplus/pages/index.aspx
- EDSA-Leitlinien 05/2020 (gefunden, unlesbar): https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_en
- EDSA-Leitlinien 07/2020 (gefunden, unlesbar): https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-072020-concepts-controller-and-processor-gdpr_en
- Ohne einschlägigen Treffer: Rechtsprechung zu Messenger und Gesundheitsdaten (Suchen DE case_law); verwandt nur BGH 6.2.2024, VI ZR 62/23 (Auskunft gegen PKV): https://testphase.rechtsinformationen.bund.de/suche/KORE616332024
- Nicht mehr erreicht (Limit): Urteil EuGH C-21/23 (resolve_reference mit Limit beantwortet).

---

## Nachtrag 15.12.2026: offene Punkte aus dem Lauf vom 14.12.

Vorprüfung, keine Rechtsberatung. 20 Abfragen erfolgreich, dann Tageslimit: limit_type „day“, Plan „free“, Upgrade https://legaldatahunter.com/pricing, **resets_at 2026-12-16T05:57:00+00:00** (06:57 Uhr deutscher Zeit). Einzelheiten und alle Links in `docs/recht/legal-data-hunter-queue.md` (Nr. 1, 2, 15, 16, 19, 20, neu 33). Nichts an PG oder Kunden gesendet.

| Thema | Fund [LDH, 15.12.] | Was sich für uns ändert |
|---|---|---|
| EuGH C-21/23 Lindenapotheke | Urteil 4.10.2024 ([eur-lex](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0021)): Mitbewerber dürfen DSGVO-Verstöße nach UWG einklagen (Tenor 1); Bestelldaten sind Gesundheitsdaten, wenn sie mit Wahrscheinlichkeit Schlüsse auf die Gesundheit zulassen (Tenor 2, Rn. 83, 90). | Leadformulare Zahn, PKV, BU: „Zahnersatz geplant“ ist Gesundheitsdatum. Filter `src/lib/gesundheitsdaten.ts` erkennt „Zahnersatz“, „Implantat“, „Prothese“ nicht: **neu B8**. Jede DSGVO-Lücke (A13 gemeinsames Lernen, Fußzeile in Kalt-Mails) ist jetzt auch durch andere Lead-Agenturen abmahnbar: **Nachtrag B5**. |
| EuGH C-34/21 | Urteil 30.3.2023 ([eur-lex](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0034)): nationale Beschäftigtendatenschutz-Regeln nur bei Erfüllung von Art. 88 Abs. 2 DSGVO, sonst unanwendbar. BAG 16.7.2024 ([Headset](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KARE600069331&psml=bsjrsprod.psml)): Überwachungstechnik ist nach § 87 Abs. 1 Nr. 6 BetrVG mitbestimmungspflichtig. | Wochen-Mail „Ihr Team“ (`src/lib/team-woche.ts`): Rechtsgrundlage beim Kunden Art. 6 Abs. 1 DSGVO, nicht § 26 BDSG. Schaltertext um den Betriebsrat ergänzt: **Nachtrag A17 (Teil A, Text)**. |
| Beweislast Erfolgsangaben (§ 5 UWG) | BGH 3.7.2014 „Wir zahlen Höchstpreise“ ([NeuRIS](https://testphase.rechtsinformationen.bund.de/suche/KORE301672014)): Der Werbende muss die Tatsachen belegen, die der Kläger nicht oder nur schwer aufklären kann. | Interne Zahlen in Kalt-Mails, Sprechzettel und Präsentation („18 Kunden im Monat“, „12 %“, „40 bis 200 Anfragen“) muss performancegrowth im Streit selbst belegen. Bestätigt F4 vom 23.11.: Auswertung mit Zeitraum, Kundenzahl, Budget als PDF ablegen. Kein PG-Auftrag (Ole, Vertrieb). |
| Referenzwerbung | OLG Köln 6 U 7/97 ([nrwe](https://nrwe.justiz.nrw.de/olgs/koeln/j1997/6_U_7_97urteil19971210.html)): mehrdeutige Referenzliste mit fremden Kunden irreführend. BGH I ZR 236/16 „keine-vorwerk-vertretung“ ([rechtsprechung-im-internet](https://www.rechtsprechung-im-internet.de/jportal/?quelle=jlink&docid=KORE302572018&psml=bsjrsprod.psml)): Markeninhaber kann sich gegen eine suggerierte wirtschaftliche Verbindung wehren. OLG Frankfurt 6 U 232/21 ([lareda](https://www.lareda.hessenrecht.hessen.de/perma?d=LARE220002978)): bezahlte Rezensionen ohne Hinweis sind getarnte Werbung. | „für die Allianz“ (Sprechzettel Zeile 23, Instantly) nur bei Vertrag mit der Allianz selbst; sonst „für Vertreter der Allianz“ (Fassung F3). Ole bitte Zeile 23 anpassen, sobald der Beleg klar ist. Bewertungsbitte im Modul Empfehlungen (`src/lib/empfehlung/shared.ts`): ohne Prämie, nicht nur an Zufriedene: ohne Befund. |
| Hamburger Brauch, Abmahnungen | BGH I ZR 77/12, I ZR 141/21, I ZR 83/23; LG Hagen 2 O 278/13: auf einzelne Adressen beschränkte Erklärung beseitigt die Wiederholungsgefahr nicht (Links in der Queue Nr. 19). | Empfehlung vom 30.11. („eng auf die Adresse“) korrigiert: Erklärung auf die Person bzw. Firma, Hamburger Brauch, Sperre auf alle Adressen und ggf. die Domain ausweiten: **Nachtrag B5**. Gegenstandswert B2B weiter offen. |

**Neue bzw. geänderte Punkte im Auftrag** (`docs/recht/auftrag-pg-2026-12-14.md`, jeweils als „Nachtrag 15.12.“ markiert): Teil A: Nachtrag zu A17 (Betriebsrat im Schaltertext). Teil B: Nachtrag zu B5 (Reichweite der Erklärung, Sperre ausweiten, Fußzeile wegen C-21/23 überdenken), neu B8 (Gesundheitsfilter Zahn-Begriffe).

**Ole muss entscheiden (zusätzlich zu E1 bis E9):** E10 Sperre und Unterlassungserklärungen deckungsgleich auf Person bzw. Firma (B5). E11 Fußzeile mit Datenschutzhinweis in Kalt-Mails wieder aufnehmen (C-21/23). E12 Gesundheitsfilter Zahn umsetzen (B8, Empfehlung ja).

**Nächster Lauf (ab 16.12., 06:57 Uhr):** Gegenstandswert B2B bei Kalt-Mail (Nr. 19), BGH 14.3.2017 Volltext (Limit), Nr. 25 Rolle beim CRM-Zugriff, Nr. 29 geheime Links (doctrine DE), Nr. 30 Haftung des Lead-Lieferanten, Nr. 14 Rechtsprechung „Re:“-Betreff, Nr. 8 Digital-Omnibus.
