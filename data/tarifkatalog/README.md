# Tarifkatalog (Stand 27.12.2026)

Tarifdaten für die Terminvorbereitung (Entwurf: `docs/ux/2026-11-15-aufraeumen-und-terminvorbereitung.md`, Teil 2 bis 4).
Je Sparte bis zu 3 Tarife einer Gesellschaft auf der Vergleichsfolie, höchstens 5 Merkmale und 2 Bausteine.
**Keine Preise:** Den Beitrag trägt der Vermittler selbst ein. Der Katalog liefert nur Tarifnamen, Kurznamen, Stufen,
Merkmal-Werte und Bausteine.

Prüftest: `npx vitest run tests/unit/tarifkatalog-daten.test.ts`

## Format

### `schema.json`
Gemeinsames Merkmal-Schema je Sparte, gleich für alle Gesellschaften.

```json
{ "sparten": [ { "key": "rechtsschutz", "label": "Rechtsschutz", "produkt": "privatschutz", "formularMatch": "Rechtsschutz",
   "merkmale": [ { "key": "vs", "label": "Versicherungssumme", "kurz": "Versicherungssumme", "standard": true } ],
   "bausteine": [ { "key": "sb0", "label": "Ohne Selbstbeteiligung", "kurz": "Ohne SB" } ] } ] }
```

- Sparten-Keys: `katze-kranken, katze-op, hund-kranken, hund-op, pferd-op, pferd-kranken, haftpflicht, hausrat,
  rechtsschutz, wohngebaeude, tierhalter-hund, tierhalter-pferd, unfall`.
- Pferde-Sparten (16.11.2026) wie Tierkranken, dazu die pferdetypischen Merkmale `chips` (Entfernung von Gelenk-Chips)
  und `kolik` (Wartezeit bei Kolik) sowie der Baustein `reha` (Reha-Baustein, Physiotherapie nach OP); belegt bei
  Allianz und Uelzener. Ein Lead mit Produkt „Pferd…“ bekommt `pferd-op`, mit „Kranken“ oder „Voll“ `pferd-kranken`.
- `standard: true`: vorausgewählte Merkmale (höchstens 5), an denen sich die Stufen am meisten unterscheiden und die
  Kunden am meisten interessieren. Die übrigen Merkmale stehen zur Tauschauswahl.
- `kurz`: Merkmal höchstens 28 Zeichen, Baustein höchstens 20 Zeichen.
- Zusätzlich (nur Hinweise, darf ignoriert werden): `version`, `stand`, `grenzen` (Foliengrenzen und Längen),
  `bausteinWerte`, je Sparte `produkt` (Produkt im Lead: `katze`, `hund`, `pferd`, `privatschutz`) und `formularMatch`
  (Wort im Leadformular für die Vorauswahl).

### `<gesellschaft>/<sparte>.json`
Ordner: Schlüssel der Gesellschaft, klein mit Bindestrich: `allianz`, `axa`, `signal-iduna` (Vertreter-Gesellschaften),
`advocard`, `agila`, `arag`, `barmenia-gothaer`, `devk`, `dfv`, `ergo`, `generali`, `haftpflichtkasse`, `hansemerkur`,
`huk-coburg`, `lvm`, `provinzial`, `roland`, `ruv` (R+V, wie die Adresse ruv.de; „+“ taugt nicht als Ordnername),
`uelzener`, `vhv`, `zurich`. Neue Ordner prüft der Datentest automatisch mit; jeder Ordner braucht einen Eintrag in
`src/lib/tarifkatalog.ts` (`GESELLSCHAFT_NAMEN`, `gesellschaftAusText`), sonst schlägt der Datentest an.
Reihenfolge in Listen: Allianz, AXA, SIGNAL IDUNA zuerst, dann alle übrigen alphabetisch nach Anzeigename.

**BarmeniaGothaer** (Ole, 16.11.2026): Barmenia und Gothaer sind fusioniert und stehen als eine Gesellschaft im
Ordner `barmenia-gothaer` (Tier-Tarife der Barmenia und Sachtarife der Gothaer Allgemeine). `gesellschaftAusText`
erkennt „Barmenia“, „Gothaer“ und „BarmeniaGothaer“; früher gespeicherte Schlüssel `barmenia` bzw. `gothaer` stellt
`gesellschaftSchluessel` um.

```json
{ "gesellschaft": "Allianz", "sparte": "rechtsschutz", "produkt": "Rechtsschutzversicherung",
  "empfehlung": "Gesellschaft",
  "inAllenTarifen": ["Telefonische Rechtsberatung, auch in nicht versicherten Fällen", "…"],
  "tarife": [ { "name": "Rechtsschutz Komfort", "kurz": "Komfort", "stufe": 3, "empfohlen": true,
     "werte": { "vs": "5 Mio. €", "beruf": "ja" }, "bausteine": { "sb0": "optional" },
     "quelle": "https://…", "stand": "2026-11-15" } ],
  "quellen": ["https://…", "https://…"],
  "offen": ["…was fehlt…"] }
```

- `werte`: kurze Anzeigetexte, höchstens 24 Zeichen („ja“, „nein“, „bis 5.000 €“, „optional“). Fehlt ein Merkmal, ist
  der Wert nicht belegt (nicht „nein“!), Grund steht in `offen`. „optional“ heißt: gegen Aufpreis als Baustein wählbar.
- `bausteine`: nur `optional` (gegen Aufpreis wählbar), `inklusive` (in der Stufe enthalten) oder `nein` (in dieser Stufe
  nicht wählbar). Fehlt ein Baustein, ist es nicht belegt.
- `kurz`: Stufenname ohne Produkt, höchstens 14 Zeichen. `stufe` aufsteigend ab 1, höchstens 4 Stufen je Datei.
- `empfohlen`: genau die Stufe, die die Gesellschaft hervorhebt („Beliebtester Tarif“, „Empfehlung“), sonst die mittlere
  Stufe (bei 4 Stufen die dritte). Woher die Empfehlung kommt, steht in `empfehlung`: `Gesellschaft`, `mittlere Stufe`
  oder `keine` (zwei Stufen ohne Markierung der Gesellschaft: kein Tarif hat `empfohlen: true`). Höchstens ein Tarif je Datei.
- Ein Tarif ohne Stufen (eine Gesellschaft hat nur einen Tarif) steht als einzige Stufe 1 mit Kurzname „Tarif“.
- `inAllenTarifen`: höchstens 3 kurze Punkte, die in jeder Stufe gleich sind.
- Zusätzlich gegenüber dem ursprünglichen Format (additiv, darf ignoriert werden): `empfehlung`, `quellen` (alle
  verwendeten Dokumente der Gesellschaft, bei Allianz Rechtsschutz auch Oles Rechner-Screenshot).
- `ungeprueft: true` je Tarif (optional, Ole 16.11.2026): Die Werte sind nicht am Bildschirm bzw. an der Quelle
  gegengeprüft. Die Terminvorbereitung zeigt dann bei „Tarife ändern“ und an der Tarifkarte „bitte prüfen“ statt des
  Stands; auf den Kundenfolien erscheint nichts davon. Gesetzt bei VHV, LVM, Die Haftpflichtkasse und Provinzial
  (Symboltabellen, Werte nur teilweise lesbar). Nach dem Gegenprüfen das Feld entfernen.
- `buendel.json` je Gesellschaft: Bündel- bzw. Kombirabatte.
  `{ "gesellschaft", "name", "linien": ["Komfort","Premium"], "mindestLaufzeitJahre": 3 | null, "sparten": [...],
  "staffel": [{ "anzahl": 2, "prozent": 5 }, …], "quelle", "stand", "offen": [] }`. Ein Staffeleintrag mit
  `"abAnzahl": true` gilt für diese und jede höhere Anzahl. Leere `staffel` = nicht veröffentlicht (Grund in `offen`).
  Stand: Allianz Staffel belegt (2: 5 %, 3: 10 %, 4: 15 %, ab 5: 20 %, Linien Komfort und Premium, Mindestlaufzeit nicht
  als Bedingung genannt); AXA und SIGNAL IDUNA veröffentlichen keine Staffel. ERGO: Staffel nur für Wohngebäude
  (2: 8 %, 3: 10 %); R+V PrivatPolice (2: 3 %, 3: 6 %, ab 4: 9 %); HUK-COBURG Kombi-Bonus nur auf die Pkw-Versicherung
  (ab 3 Verträgen 5 %, 29.11.2026); Die Haftpflichtkasse nur auf die Unfall (5 % bei PHV oder Hausrat, 10 % bei beiden,
  29.11.2026); EUROPA 5 % ab 2 Verträgen (27.12.2026). Ohne Staffel (Grund in `offen`): DEVK, Generali, Zurich, BarmeniaGothaer, VHV, LVM, Provinzial, ARAG,
  ROLAND, ADVOCARD.

## Quellenregel
- Nur öffentliche Quellen der Gesellschaft: Produktseite mit Tarifvergleich, Produktsteckbrief, Produktinformationsblatt
  (IPID), Leistungsvergleich. Vergleichsportale höchstens als Hinweis, nie als einzige Quelle.
- Jeder Tarif hat `quelle` (exakte URL) und `stand` (Datum des Abrufs, hier 15.11.2026). Stand der Dokumente steht unten.
- Nichts erfunden: Was nicht belegbar ist, fehlt und steht in `offen`. Lieber weniger, aber richtig.
- Wöchentliche Quellprüfung (Ole, 16.11.2026; geplante Aufgabe „Tarifkatalog wöchentlich aktualisieren“, sonntags 21:17 Uhr): je Tarif `quelle` neu lesen und mit `werte` vergleichen, Änderungen deployen (nie werktags 8 bis 20 Uhr). Letzte Prüfung: 27.12.2026 (Abschnitt „Änderungen 27.12.2026“).

## Stand je Datei

vollständig = alle Standardmerkmale belegt; teilweise = Standardmerkmale fehlen; fehlt = keine Datei.

| Sparte | Allianz | AXA | SIGNAL IDUNA |
|---|---|---|---|
| katze-kranken | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| katze-op | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| hund-kranken | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| hund-op | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| pferd-op | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| pferd-kranken | vollständig (4 Stufen) | fehlt (kein Produkt auf axa.de) | fehlt (kein Produkt auf signal-iduna.de) |
| haftpflicht | vollständig (4 Stufen) | vollständig (3 Stufen) | vollständig (3 Stufen) |
| hausrat | vollständig (4 Stufen) | teilweise (3 Stufen, einfacher Diebstahl offen) | teilweise (3 Stufen, einfacher Diebstahl offen) |
| rechtsschutz | vollständig (4 Stufen) | teilweise (3 Stufen, Strafkaution offen) | teilweise (2 Stufen, Summe und Strafkaution offen) |
| wohngebaeude | vollständig (4 Stufen) | vollständig (2 Stufen) | vollständig (2 Stufen) |
| tierhalter-hund | vollständig (3 Stufen) | vollständig (1 Tarif) | teilweise (2 Stufen, Flyer 2012) |
| tierhalter-pferd | vollständig (3 Stufen) | teilweise (1 Tarif, nur Summe) | teilweise (2 Stufen, Flyer 2012) |
| unfall | vollständig (4 Stufen) | vollständig (3 Stufen) | teilweise (2 Stufen, Summen individuell) |

Tierversicherer (Abruf 16.11.2026; nur Tier-Sparten). „1 Tarif“ = die Gesellschaft hat keine Stufen, nur wählbare
Summen bzw. Selbstbeteiligung (Stufe „Tarif“).

| Sparte | AGILA | BarmeniaGothaer | DFV | ERGO | HanseMerkur | R+V | Uelzener |
|---|---|---|---|---|---|---|---|
| katze-kranken | vollständig (4 Stufen, Start neu) | vollständig (2 Stufen, neue Generation 11/2026) | fehlt (nur Hunde) | fehlt (kein Produkt) | vollständig (3 Stufen) | fehlt (kein Produkt) | vollständig (1 Tarif) |
| katze-op | vollständig (3 Stufen) | vollständig (3 Stufen, Unfall-OP neu) | fehlt (nur Hunde) | fehlt (kein Produkt) | teilweise (3 Stufen, Vorsorge nicht genannt) | fehlt (kein Produkt) | vollständig (1 Tarif) |
| hund-kranken | vollständig (4 Stufen, Start neu) | vollständig (2 Stufen, neue Generation 11/2026) | vollständig (1 Tarif) | fehlt (kein Produkt) | vollständig (3 Stufen) | fehlt (nur OP) | vollständig (1 Tarif) |
| hund-op | vollständig (3 Stufen) | vollständig (3 Stufen) | vollständig (1 Tarif) | fehlt (kein Produkt) | teilweise (3 Stufen, Vorsorge nicht genannt) | teilweise (3 Stufen, Vorsorge nicht genannt) | vollständig (1 Tarif) |
| pferd-op | fehlt (nur Hund, Katze) | teilweise (2 Stufen, Erstattung %, Vorsorge offen) | fehlt (nur Hunde) | fehlt (kein Produkt) | fehlt (kein Pferdeprodukt) | teilweise (3 Stufen, Erstattung %, Vorsorge offen) | vollständig (1 Tarif) |
| pferd-kranken | fehlt (nur Hund, Katze) | fehlt (kein Vollschutz für Pferde) | fehlt (nur Hunde) | fehlt (kein Produkt) | fehlt (kein Pferdeprodukt) | fehlt (kein Produkt) | vollständig (1 Tarif) |
| tierhalter-hund | vollständig (3 Stufen) | teilweise (1 Tarif, siehe Privatschutz) | vollständig (1 Tarif) | teilweise (1 Tarif, Fremdhüter offen) | vollständig (2 Stufen) | teilweise (3 Stufen, SB nur classic) | vollständig (1 Tarif) |
| tierhalter-pferd | fehlt (kein Produkt) | teilweise (1 Tarif, siehe Privatschutz) | fehlt (kein Produkt) | teilweise (1 Tarif, Flurschäden offen) | fehlt (kein Produkt) | teilweise (3 Stufen, SB offen) | vollständig (1 Tarif) |

Nicht aufgenommen: PETPROTECT (Vermittler der BarmeniaGothaer, Tarifvergleich nur als Symbole ohne Werte),
Helvetia (helvetia.de nennt nur „je nach Tarifwahl“, keine Stufen; Seiten für automatische Abrufe gesperrt).

Privatschutz (Abruf 16.11.2026; Tierhalter von ERGO und R+V siehe Tierversicherer). Zahl in Klammern = Stufen.
**ungeprüft** = Werte mit `ungeprueft: true`, bitte gegenprüfen.

| Sparte | ERGO | R+V | HUK-COBURG | DEVK | Generali |
|---|---|---|---|---|---|
| haftpflicht | vollständig (2, Mietsachschäden offen) | vollständig (3) | vollständig (3) | vollständig (3) | vollständig (1 Tarif) |
| hausrat | teilweise (2, einf. Diebstahl) | teilweise (3, einf. Diebstahl) | teilweise (3, Basis kaum belegt, GF) | teilweise (3, Wertsachen, Fahrrad) | teilweise (2, Wertsachen) |
| rechtsschutz | vollständig (3, Basic neu) | vollständig (2, Bausteinkonzept) | teilweise (2, Strafkaution) | teilweise (2, Strafkaution) | vollständig (1 Tarif, ADVOCARD) |
| wohngebaeude | vollständig (2, Broschüre 9.2024) | vollständig (2) | vollständig (2) | teilweise (3, Ableitungsrohre) | teilweise (1 Tarif, Rohre, Kosten) |
| unfall | vollständig (3, Summe wählbar) | teilweise (3, Rente, Tagegeld) | vollständig (2) | teilweise (3, Grundsumme individuell) | teilweise (1 Tarif, Rente, Tagegeld) |
| tierhalter-hund | siehe Tierversicherer | siehe Tierversicherer | vollständig (1 Tarif) | teilweise (2, fremde Hüter) | teilweise (1 Tarif, SB, Welpen) |
| tierhalter-pferd | siehe Tierversicherer | siehe Tierversicherer | vollständig (1 Tarif) | vollständig (2) | teilweise (1 Tarif, SB, Flurschäden) |

| Sparte | Zurich | BarmeniaGothaer | VHV (ungeprüft) | Die Haftpflichtkasse (ungeprüft) | LVM (ungeprüft) | Provinzial (ungeprüft) |
|---|---|---|---|---|---|---|
| haftpflicht | vollständig (2) | vollständig (3) | vollständig (2) | vollständig (3) | vollständig (2) | teilweise (3, Summe) |
| hausrat | teilweise (2, einf. Diebstahl) | teilweise (3, einf. Diebstahl) | teilweise (2, einf. Diebstahl, GF) | teilweise (2, einf. Diebstahl) | teilweise (2, einf. Diebstahl) | teilweise (3, einf. Diebstahl) |
| rechtsschutz | vollständig (2) | teilweise (3, Strafkaution; ROLAND) | vollständig (2; NRV) | fehlt (kein Produkt) | teilweise (2, Klassik-Summen) | teilweise (2, Strafkaution; ÖRAG) |
| wohngebaeude | vollständig (2) | vollständig (3) | teilweise (2, GF, Ableitung Klassik) | fehlt (kein Produkt) | teilweise (2, GF, Kosten) | teilweise (3, PV und Ableitung Kompakt) |
| unfall | teilweise (2, ab Grad) | teilweise (3, ab Grad) | teilweise (2, ab Grad) | teilweise (3, Summen) | vollständig (1) | vollständig (1) |
| tierhalter-hund | teilweise (2, SB) | teilweise (1, SB, Miete) | teilweise (1, SB) | teilweise (1, Summe, SB) | teilweise (2, SB, Hüter, Miete) | teilweise (1, SB, Miete) |
| tierhalter-pferd | teilweise (2, SB) | teilweise (1, SB) | teilweise (1, SB) | teilweise (1, Summe, SB) | teilweise (2, SB, Flurschäden) | teilweise (1, SB) |

| Sparte | ARAG | ROLAND | ADVOCARD |
|---|---|---|---|
| rechtsschutz | vollständig (3) | teilweise (3, Strafkaution) | vollständig (2) |

### Allianz
- Quelle ist jeweils der Tarifvergleich der Produktseite auf allianz.de (Abruf 15.11.2026), dazu der Produktsteckbrief.
  Stand der Dokumente: Hausrat-Tarifvergleich 10/2026 (Steckbrief 10/2026), Wohngebäude-Steckbrief 04/2026,
  Haftpflicht-Steckbrief 06/2025, Hundehalter-Steckbrief 06/2025, Tierkranken-Steckbriefe 01/2026.
- **Haftpflicht, Hausrat und Wohngebäude haben die vier Stufen Basis, Smart, Komfort, Premium** (wie Rechtsschutz,
  Unfall und die Tierkrankenversicherung). Hunde- und Pferdehalterhaftpflicht haben nur drei: Smart, Komfort, Premium.
- Empfehlung von Allianz markiert: Hausrat und Wohngebäude Komfort („Beliebtester Tarif“ bzw. „Beliebt“), Rechtsschutz
  Komfort (Allianz-Rechner, Screenshot Ole). Übrige: Komfort als mittlere Stufe.
- Hausrat: Der ältere Leistungsvergleich 09/2023 weicht vom aktuellen Tarifvergleich ab (z. B. Premium 1.300 statt
  900 €/m²) und wurde nicht verwendet.

### AXA
- Quelle: Tarifvergleiche der Produktseiten auf axa.de (Abruf 15.11.2026), bei Haftpflicht die Produktübersicht
  „Leistungen im Überblick“ (PDF ohne Datum; Farbe der Punkte ausgewertet: blau = versichert, schwarz = nicht versichert),
  bei Unfall die Leistungsübersicht (PDF).
- Stufen: Haftpflicht, Hausrat, Unfall als Online-Tarife S, M, L (Kurzname „Tarif S“ usw.); Rechtsschutz über den
  Partner ROLAND als Topschutz-Starter, -Komfort, -Premium; Wohngebäude als BOXFLEX und BOXFLEX PREMIUM (2 Stufen);
  Hunde- und Pferdehaftpflicht je ein Tarif.
- **AXA bietet auf axa.de keine Tierkranken- oder Tier-OP-Versicherung an** (nur ein Ratgebersatz ohne Produkt). Die vier
  Tier-Sparten fehlen deshalb für AXA.
- BOXflex (das modulare Vertreterprodukt) ist auf axa.de nur für Wohngebäude als Tarifvergleich veröffentlicht.
- Empfehlung: AXA markiert nur bei Wohngebäude eine Spalte als „Bestseller“ (laut Seitenquelltext BOXFLEX, bitte am
  Bildschirm gegenprüfen); sonst mittlere Stufe.

### SIGNAL IDUNA
- Quelle: Tariftabellen der Produktseiten auf signal-iduna.de (Abruf 15.11.2026); Rechtsschutz zusätzlich der
  ALLRECHT-Flyer „Rechtsschutz für das Privatleben“ (Stand 09/2025), Tierhalter der verlinkte Flyer (Stand 09/2012).
- Stufen: Haftpflicht und Hausrat Pur, Basis, Premium; Rechtsschutz (ALLRECHT), Wohngebäude und Unfall Basis, Premium;
  Tierhalter-Haftpflicht Optimal, Exklusiv (für Hund und Pferd gleich, alternativ Baustein Tiere in der Privathaftpflicht).
- **Keine Tierkranken- oder Tier-OP-Versicherung auf signal-iduna.de** (alle Produktadressen 404, keine Fundstelle).
- Empfehlung: nur Rechtsschutz (Flyer: BASIS als Kundenempfehlung). Haftpflicht und Hausrat: Basis als mittlere Stufe.
  Bei zwei Stufen ohne Markierung (Wohngebäude, Unfall, Tierhalter) ist keine Empfehlung gesetzt
  (`empfehlung: "keine"`, kein Tarif mit `empfohlen: true`); der Vermittler setzt den Stern selbst.

### Allianz Pferd (16.11.2026)
- Pferde OP-Schutz und Vollschutz Basis, Smart, Komfort, Premium aus den Tarifvergleichen auf allianz.de
  (`/gesundheit/op-versicherung-pferd/`, `/gesundheit/pferdekrankenversicherung/`), Steckbrief Pferdekranken.
- Keine Markierung; Komfort als mittlere Stufe. Kastration steht nicht im Tarifvergleich.

### AGILA
- Quelle: Tariftabellen auf agila.de (Hunde- und Katzen-OP, -Krankenschutz, Hundehaftpflicht) und das Vertragswerk
  07/2026 (Informationsblätter 11/2025). Tierkranken seit 27.12.2026 zusätzlich Stufe Start (1.500 € im Jahr, 80 %). Stufen Basis, Komfort, Exklusiv (Summe und Kostenübernahme 80, 90, 100 %);
  Hundehaftpflicht Schutz 24, Schutz, Exklusiv. AGILA markiert Komfort bzw. den mittleren Haftpflichtschutz als „Beliebt“.
- Zusätzlicher Schutz (Vorsorge, Physiotherapie, Zahn) gegen Aufpreis; der Flex-Tarif ist nicht als Stufe geführt.
- Kein Pferdeprodukt, keine Pferdehaftpflicht.

### BarmeniaGothaer
- Eine Gesellschaft (Ordner `barmenia-gothaer`): barmenia.de und gothaer.de leiten auf barmeniagothaer.de um.
- Tier (neue Generation 11/2026, seit 06.12.2026): Produkttabellen auf barmeniagothaer.de und AVB A 3987-01 (Tier-OP/KV),
  A 3995-01 (Tier-Unfall-OP), A 3994-01 (Pferde-OP); die Leistungsübersichten WS1281/WS1282 sind nicht mehr abrufbar.
  Risikoträger Barmenia Allgemeine. Tierkranken Premium („Empfehlung“), Premium Plus (OP-Schutz plus Heilbehandlung);
  Tier-OP Unfall-OP-Schutz (jetzt auch Katzen), Premium („Empfehlung“), Premium Plus; Pferde-OP Premium, Premium Plus
  („Empfehlung“). Care Plus (Vorsorge u. a.) steht in `offen`.
- Privatschutz: Die Sachtarife (Privat Kompakt) trägt laut Bedingungen die Gothaer Allgemeine Versicherung AG. Quelle
  sind die Leistungsübersichten „im Überblick“ in den Bedingungen (Download-Links der Produktseiten): Haftpflicht Spar,
  Basis, Premium (09/2026); Hausrat Klassik, Plus, Premium (06/2026); Wohngebäude Basis, Plus, Premium (06/2026);
  Unfall Klassik, Plus, Premium (07/2023).
- Hunde- und Pferdehaftpflicht als ein Tarif mit wählbarer Summe (AHB 04/12, BBR 02/18); die Stufen Klassik/Premium
  bzw. Basis/Top/Premium sind auf barmeniagothaer.de nur im Fließtext erwähnt und deshalb nicht als Stufen aufgenommen.
- Rechtsschutz über den Partner ROLAND (Top-Rechtsschutz Starter, Komfort, Premium), Werte wie bei ROLAND.
- Keine Empfehlung markiert, bei drei Stufen die mittlere gesetzt.

### DFV (Deutsche Familienversicherung)
- Quelle: Leistungsübersichten auf deutsche-familienversicherung.de. Je ein Tarif: TierkrankenSchutz OP-Schutz und
  Vollschutz („Leistungs-Empfehlung“), HundehaftpflichtSchutz mit oder ohne Selbstbeteiligung. Nur Hunde.

### ERGO
- Tier: Produktseiten und Kurzinformationen (Flyer 12/2020 bzw. 6.22) auf ergo.de. Hunde- und Pferdehalter-Haftpflicht
  je ein Tarif mit 5, 10 oder 50 Mio. €. Keine Tierkranken- oder Tier-OP-Versicherung als Produkt auf ergo.de (nur
  Ratgeber).
- Privatschutz: Tarifvergleiche der Produktseiten auf ergo.de (Abruf 16.11.2026); Wohngebäude aus der Broschüre
  (Stand 9.2024, Tabelle als Bild ausgewertet), Hausrat ergänzt aus der Broschüre (Stand 9.2025). Die
  Leistungsübersichten auf ergo-meine-druckstuecke.de waren für automatische Abrufe gesperrt und sind nicht verwendet.
- Stufen: Haftpflicht, Hausrat, Wohngebäude Smart und Best; Rechtsschutz (seit 11/2026) und Unfall Basic, Smart, Best.
- Rechtsschutz ist ERGOs eigener Rechtsschutz: Die D.A.S. heißt seit 2019 ERGO Rechtsschutzversicherung (laut ergo.de).
  Privat, Beruf, Wohnen, Verkehr sind frei kombinierbar, daher Beruf, Wohnen und Verkehr als „optional“.
- Empfehlung: ERGO markiert Best als „Bestseller“ (Haftpflicht, Hausrat, Rechtsschutz). Wohngebäude ohne Markierung
  (`empfehlung: "keine"`), Unfall: Smart als mittlere Stufe.
- Bündel: Broschüre Wohngebäude nennt bis 15 % Bündelnachlass, bei zwei Verträgen 8 %; das Preisbeispiel der Produktseite
  rechnet mit 10 % bei drei Verträgen. Nur für Wohngebäude belegt.

### HanseMerkur
- Quelle: Leistungstabellen auf hansemerkur.de, Leistungsübersicht Hundehaftpflicht (MS 201, 05/2025).
  OP- und Krankenversicherung Komfort, Premium, Premium plus („Bestseller“, am 29.11.2026 an der Spalte korrigiert) für
  Hund und Katze; Hundehaftpflicht Komfort und Premium plus („Testsieger“). Kein Pferdeprodukt.

### R+V
- Ordner `ruv` (wie die Adresse ruv.de).
- Tier: Leistungstabellen auf ruv.de (Hunde-OP, Pferde-OP) und das Produktinformationsblatt Pferde-OP. Stufen Basis,
  Premium, Exzellent („Topseller“). Keine Katzen- und keine Krankenvollversicherung; Hunde- und Pferdehalterhaftpflicht
  classic, comfort („Topseller“ bei Hund), premium; Selbstbeteiligung nur als Berechnungsbeispiel (classic 250 €).
- Privatschutz: Leistungstabellen der Produktseiten auf ruv.de (Abruf 16.11.2026), Rechtsschutz von der Seite
  Privatrechtsschutz, Bündel von der Seite PrivatPolice. Haftpflicht und Hausrat classic, comfort, premium; Unfall
  (Risiko-UnfallPolice) Classic, Comfort, Premium als zusammengestellte Angebotsvarianten; Rechtsschutz und Wohngebäude
  classic und comfort.
- Rechtsschutz ist R+V selbst (Bausteinkonzept: Privat plus Beruf, Verkehr, Immobilien).
- Empfehlung: R+V markiert comfort als „Topseller“ bei Hausrat und Hundehaftpflicht; Haftpflicht, Pferd, Unfall: comfort
  als mittlere Stufe; Rechtsschutz und Wohngebäude ohne Markierung (`empfehlung: "keine"`).
- Bündel: PrivatPolice mit 3 % (2 Verträge), 6 % (3), 9 % (ab 4); alle Haftpflichtverträge zählen einmal, Unfall nicht.

### Uelzener
- Quelle: Produktseiten und Leistungsübersichten auf uelzener.de (Hund 12/2025, Katze 08/2025, Pferd 03/2025,
  Hundehaftpflicht 02/2024) und Informationsblätter. Uelzener hat keine Tarifstufen: je Produkt ein Tarif mit wählbarer
  Erstattungshöhe bzw. Deckungssumme und Selbstbeteiligung; die Auswahl steht im Wert (z. B. „3.000/6.000 €/unbegrenzt“).
- Einzige Gesellschaft mit Pferde-OP und Pferdekranken als eigene Produkte neben Allianz; dazu Kolik-Versicherung
  (nicht im Schema).

### HUK-COBURG
- Quelle: Produktseiten auf huk.de (Abruf 16.11.2026), Haftpflicht mit Tarifvergleich Basis, Classic, Classic PLUS;
  Unfall und Rechtsschutz an der Produktseite gegengeprüft (kein Tarifvergleich, Classic und PLUS-Baustein aus dem
  Fließtext).
- Stufen: Haftpflicht und Hausrat Basis, Classic, Classic PLUS; Wohngebäude und Unfall Classic und Classic PLUS (PLUS ist
  jeweils ein Zusatzbaustein); Rechtsschutz PBV und PBV mit Rechtsschutz PLUS; Hunde- und Pferdehaftpflicht je ein Tarif
  (15 Mio. €, ohne Selbstbeteiligung).
- Rechtsschutz ist HUK-COBURG selbst (kein Partner genannt). Wohnen ist eine Ergänzung.
- Empfehlung: HUK markiert keine Stufe; Haftpflicht und Hausrat Classic als mittlere Stufe, sonst `empfehlung: "keine"`.
- Bündel: Kombi-Bonus 5 % nur auf die Pkw-Versicherung bei 2 weiteren kombifähigen Verträgen (huk.de, 29.11.2026);
  für die Sachsparten selbst kein Bündelrabatt (nur Neukaufnachlass Wohngebäude).

### DEVK
- Quelle: Tarifvergleiche der Produktseiten auf devk.de (Abruf 16.11.2026); Hunde- und Pferdehaftpflicht von der Seite
  Tierhalter.
- Stufen: Haftpflicht, Hausrat, Wohngebäude, Unfall Basis, Komfort, Premium; Rechtsschutz (Allroundschutz Privat, Wohnen,
  Beruf, Verkehr) Komfort und Premium; Hunde- und Pferdehaftpflicht Komfort und Premium.
- Rechtsschutz ist DEVK selbst; Clever-Varianten bis 15 % günstiger.
- Empfehlung: DEVK empfiehlt bei der Haftpflicht ausdrücklich Premium; Hausrat, Wohngebäude, Unfall Komfort als mittlere
  Stufe; Rechtsschutz und Tierhalter ohne Markierung (`empfehlung: "keine"`).
- Bündel: keine Staffel veröffentlicht; Rechtsschutz nennt einen Bestandskunden-Bonus bis 5 %.

### Generali
- Quelle: Produktseiten auf generali.de (Abruf 16.11.2026, nur Highlights, keine Tarifvergleiche); Rechtsschutz von
  advocard.de (ADVOCARD-360°-PRIVAT), da Generali Rechtsschutz über den Partner ADVOCARD anbietet.
- Stufen: je Sparte ein Tarif (Optimal bzw. Unfall Aktiv); Hausrat zusätzlich Optimal XXL (Allgefahren-Baustein) als
  zweite Stufe. Vertrieb über die Deutsche Vermögensberatung (DVAG).
- Empfehlung: einzelne Tarife als „mittlere Stufe“ markiert; Hausrat mit zwei Stufen ohne Empfehlung.
- Bündel: Vermögenssicherungspolice (VSP) mit 10 % VSP-Bonus und bis 25 % Kundenbonus, nicht nach Anzahl gestaffelt;
  daher leere Staffel, Details in `offen`.

### Zurich
- Quelle: Deckungskonzepte (Leistungsübersichten, PDF) auf zurich.de: Haftpflicht inkl. Tierhalter 04/2025, Hausrat
  10/2022 (Dateiname 2023_10, Einfache Übersicht 04/2026), Wohngebäude 04/2024, Unfall 04/2024, Rechtsschutz 10/2024.
  Die Produktseiten laden ihre Inhalte per Skript und ließen sich nicht automatisch lesen.
- Stufen: PrivatSchutz Basis und Top in allen Sparten (Unfall zusätzlich Baustein Premium auf Top). Keine Empfehlung
  markiert (`empfehlung: "keine"`).
- Rechtsschutz: Privat und Beruf ein Baustein, Verkehr und Immobilien je eigener Baustein; Top schließt Immobilien-RS
  für selbst genutzte Einheiten ein.

### VHV (ungeprüft)
- Quelle: Produktübersichten (PDF) auf vhv.de: Haftpflicht 09.2024, Hausrat 09.2025, Wohngebäude 06.2026, Unfall
  07.2026, Tierhalter 09.2024, Rechtsschutz 10.2026 (Risikoträger NRV), dazu die Produktseiten.
- Stufen: KLASSIK-GARANT und KLASSIK-GARANT mit Zusatzpaket EXKLUSIV; Tierhalter nur KLASSIK-GARANT.
- Die Übersichten kennzeichnen enthalten/optional/nicht enthalten mit Symbolen, die nicht lesbar sind; erfasst sind
  nur Zeilen mit Beträgen und Angaben der Produktseiten.

### Die Haftpflichtkasse (ungeprüft)
- Quelle: Deckungsübersichten im Dokumentencenter auf haftpflichtkasse.de: PHV Einfach Gut, Besser, Komplett
  (01.01.2025), Hausrat Einfach Besser, Komplett (25.02.2025), Tierhalter Einfach Komplett (01.07.2026), Unfall
  Einfach (Tarifunterlagen 07/2025, ergänzt aus der Übersicht von 2019).
- Keine Wohngebäude- und keine eigenständige Rechtsschutzversicherung.
- Enthaltene Leistungen als Bildsymbol: Zellen ohne Betrag und ohne Strich sind als „ja“ erfasst.

### LVM (ungeprüft)
- Quelle: Broschüren und Produktseiten auf lvm.de. Haftpflicht Komfort, Premium (W 2111, 09/2026); Hausrat und
  Rechtsschutz MeineKlassik, MeinPremium; Wohngebäude Grundbaustein und WohngebäudePlus; Unfall ein Tarif mit
  Bausteinen; Hund und Pferd MeineKlassik, MeinPremium.
- Viele Tabellen der Broschüren nutzen Bildsymbole oder sind als Grafik gesetzt (Rechtsschutz); erfasst sind nur
  lesbare Beträge. Hausrat und Haftpflicht zusätzlich aus den Vertragsgrundlagen (VHB 2025, H 700/H 700a) ergänzt.

### Provinzial (ungeprüft)
- Region West (Provinzial Versicherung AG, provinzial.de/west); die Provinzial Nord hat eigene Unterlagen.
- Haftpflicht: Smart, Komfort, Komfort mit Plus-Paket (Leistungsübersicht 11/2022, PIB 08.2026, Produktseite).
  Hausrat und Wohngebäude: Kompaktschutz, Rundumschutz 2.0, Rundumschutz 2.0 mit Plus-Paket 2.0 (Leistungsübersichten
  West 03/24). Unfall: ein Tarif mit Bausteinen (Leistungsübersicht West 11/25). Rechtsschutz über ÖRAG: Rundum-Schutz
  und Rundum-Schutz PLUS (Produktseiten, Flyer 2024).
- Hund und Pferd: je ein Tarif aus den Produktseiten (Summe 15 oder 50 Mio. €); alternativ Baustein der Privathaftpflicht.

### ARAG, ROLAND, ADVOCARD (Rechtsschutz)
- ARAG: Kompakt, Komfort, Premium aus dem Tarifvergleich auf arag.de; Privat Grundbaustein, Beruf, Verkehr, Wohnen
  wählbar. Strafkaution Europa 300.000 € bzw. unbegrenzt.
- ROLAND: Top-Rechtsschutz Starter (ohne Beruf), Komfort, Premium (roland-rechtsschutz.de/privat/rechtsschutzversicherung/), Wartezeit Starter und
  Komfort 6 Monate laut Beiblatt, Premium 3 Monate. Strafkaution je Tarif nicht belegt (ARB-Pakete heißen anders).
- ADVOCARD: Privat-Modul mit wählbaren Modulen und ADVOCARD-360°-PRIVAT (von ADVOCARD empfohlen), Produktseite.

## Offen (wichtigste Lücken)
- VHV, LVM, Die Haftpflichtkasse, Provinzial: als `ungeprueft` gekennzeichnet. Symboltabellen nicht lesbar, Werte nur
  teilweise; bitte am Bildschirm gegenprüfen und danach `ungeprueft` entfernen.
- Privatschutz allgemein: Selbstbeteiligung bei Tierhalter fast überall offen; einfacher Diebstahl in der Hausrat bei
  keiner der neuen Gesellschaften als Leistung genannt; Leistung ab Invaliditätsgrad (Unfall) meist nicht belegt.
- Provinzial: Deckungssumme der Privathaftpflicht je Stufe offen; Tierhalter ohne SB.
- Zurich Hausrat: Deckungskonzept 10/2022, Aktualität bestätigen.
- ERGO: Haftpflicht ohne Mietsachschäden, Ehrenamt, Drohnen; Hausrat ohne einfachen Diebstahl und Phishing;
  Wohngebäude aus der Broschüre 9.2024 (aktuelle Fassung gesperrt); Leistungsübersichten auf ergo-meine-druckstuecke.de
  bitte von Hand gegenprüfen.
- R+V: Unfall ohne Progression, Unfallrente und Tagegeld (Varianten individuell); Pferd ohne Selbstbeteiligung; Hausrat
  ohne einfachen Diebstahl; Rechtsschutz ohne Selbstbeteiligung und Wartezeit.
- HUK-COBURG: Hausrat Basis fast ohne Angaben, grobe Fahrlässigkeit und Wertsachen nicht beziffert; Rechtsschutz ohne
  Strafkaution; Unfall ohne Tarifvergleich (Todesfall und Tagegeld nicht beziffert); Bündel nur Kfz-Kombi-Bonus.
- DEVK: Hausrat ohne Wertsachen- und Bargeldgrenzen; Wohngebäude ohne Ableitungsrohre und Kosten nach Schaden;
  Rechtsschutz ohne Strafkaution und Selbstbeteiligung; Unfall-Grundsumme individuell.
- Generali: generali.de zeigt nur Highlights; Wertsachen, Selbstbeteiligung, Unfallrente, Tagegeld und Wohngebäude-Details
  fehlen. Verbindliche Werte bitte über die DVAG-Unterlagen bzw. Bedingungen ergänzen.
- Tierversicherer: HanseMerkur OP ohne Angabe zur Vorsorge; BarmeniaGothaer Pferde-OP ohne Erstattungssatz in Prozent und
  ohne Vorsorge; ERGO Hundehaftpflicht ohne Angabe zu fremden Hütern, Pferdehaftpflicht ohne Flurschäden; Uelzener
  ohne veröffentlichte SB-Beträge bei Hund und Pferdehaftpflicht.
- Pferdekranken gibt es nur bei Allianz und Uelzener; Pferde-OP zusätzlich bei BarmeniaGothaer und R+V.
- Allianz Hausrat: Überspannung, Hotelkosten, Außenversicherung, Diebstahl aus dem Auto stehen nicht
  im aktuellen Tarifvergleich.
- Allianz Unfall: Ob Invaliditätssumme, Unfallrente und Tagegeld je Stufe fest oder im Rechner wählbar sind, ist nicht belegt.
- Allianz Pferd: Fohlen, Ausland nicht belegt.
- AXA: keine Tierkrankenversicherung; Pferdehaftpflicht nur mit Deckungssumme, Fohlen, Forderungsausfall belegt;
  Rechtsschutz ohne Strafkaution und SB; Haftpflicht M Nebenberuf widersprüchlich (Produktseite nur L, PDF auch M).
- SIGNAL IDUNA: keine Tierkrankenversicherung; Tierhalter nur aus einem Flyer von 2012 (Aktualität bestätigen);
  Rechtsschutz ohne Versicherungssumme und Strafkaution; Unfall-Summen werden individuell gewählt.
- Keine der drei Gesellschaften veröffentlicht ein Bündel mit festen Stufen für alle Sparten; die Stufennamen
  unterscheiden sich je Sparte (z. B. AXA Tarif S/M/L, Topschutz, BOXFLEX).
- Details je Datei unter `offen`.

## Alle Versicherungsprodukte (17.11.2026)

Ole: „Wir müssen auf sämtliche Versicherungsprodukte erweitern, damit wir Gesellschaften und Tarife beim
Cross-Selling mit in die Präsentation nehmen können“ (Chat pusht auf einen Komplettcheck, Vermittler wollen dann z. B.
BU und PKV anbieten). Neue Sparten im Schema: `bu, risikoleben, grundfaehigkeit, pkv, zahnzusatz, krankenhauszusatz,
ambulant, pflegezusatz, rente, basisrente, kfz, reise-kranken, sterbegeld`. Gruppen der Auswahl „+ Versicherung“:
`SPARTEN_GRUPPEN` in `src/lib/tarifkatalog.ts`.

**Datenschutz:** Nur Produktmerkmale, nie Gesundheitsangaben (keine Gesundheitsfragen, keine Risikozuschläge). Angebote
zu Leben, Gesundheit und Vorsorge liest die KI nicht aus (`angebotAuslesbar`, AVV); der Vermittler trägt den Beitrag
selbst ein. „Ohne Gesundheitsfragen“ (Sterbegeld) ist ein Produktmerkmal.

**Alle Werte `ungeprueft: true`** (recherchiert am 17.11.2026 von den Seiten der Gesellschaften), bitte gegenprüfen.
Zahl = Stufen; offene Standardmerkmale in Klammern (Grund im Feld `offen`).

| Sparte | Allianz | AXA | SIGNAL IDUNA |
|---|---|---|---|
| bu | 3 | 3 (rückwirkend) | 2 |
| risikoleben | 3 (weltweit) | 2 (vorgezogen, Verlängerung, Umtausch) | 3 (Umtausch, weltweit) |
| grundfaehigkeit | 1, KörperSchutzPolice (Anzahl) | 1, Existenzschutz (Anzahl, Prognose, Psyche) | 2 (Psyche) |
| pkv | 2, nur Angestellte | 3 | 3 (Selbstbehalt) |
| zahnzusatz | 3 | 3 (Implantate) | 3 |
| krankenhauszusatz | 3 | 3 (Krankenhauswahl) | 4 |
| ambulant | 2 (Arzneimittel) | 2 | 2 |
| pflegezusatz | 1 | 3 (Einmalleistung) | 2 |
| rente | 4 Vorsorgekonzepte (Rentenfaktor teils) | 3 (Hinterbliebene, Rentenfaktor teils) | 2 (Rentenfaktor) |
| basisrente | 1 (Garantie, Rentenfaktor) | 2 (Rentenfaktor) | 2 |
| kfz | 4 inkl. Allianz Direct (grobe Fahrl. bei Direct) | 3 (Neuwert, Marder teils) | 2 |
| reise-kranken | 2 (USA nicht ausdrücklich) | 2 (USA nicht ausdrücklich) | 2 |
| sterbegeld | 1 | 1 (Partner IDEAL) | 1 (Unfall, Beitragsende) |

Zum Gegenprüfen besonders: Rente (Stufen sind Anlagekonzepte, keine Leistungsstufen; Empfehlung nur „mittlere
Stufe“), AXA Kfz (Neupreisentschädigung 12 bzw. 3 Monate widersprüchlich), SIGNAL IDUNA Krankenhaus (Stufen
unterscheiden sich vor allem darin, wann sie leisten), selbst vergebene Kurznamen (SIGNAL IDUNA Risikoleben).
Folien-Test: `tests/unit/vergleichsfolie-passt.test.ts` misst jede Sparte aller drei Gesellschaften.

### Welle 1: Marktführer Leben und Gesundheit (17.11.2026)

Weitere Sparten `dienstunfaehigkeit, krankentagegeld, kinderinvaliditaet, reiseruecktritt`; neue Gesellschaften
Debeka, Alte Leipziger, Hallesche, Swiss Life, Canada Life, Hannoversche, Europa, CosmosDirekt; ERGO (mit DKV),
HUK-COBURG, R+V, HanseMerkur, BarmeniaGothaer und DFV um Leben, Gesundheit und Vorsorge ergänzt. Zahl = Stufen,
„·“ = kein Produkt bei der Gesellschaft bzw. nicht recherchiert. Alles `ungeprueft: true`.

| Sparte | Allianz | AXA | SI | ERGO | HUK | R+V | Debeka | HM | BG | DFV | AL | Hall. | SL | CL | Hann. | Europa | Cosmos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bu | 3 | 3 | 2 | 2 | 3 | 3 | 1 | · | 2 | · | 1 | · | 2 | 1 | 3 | 2 | 2 |
| dienstunfaehigkeit | 1 | 1 | 2 | · | · | 3 | 1 | · | · | · | · | · | · | · | · | · | · |
| grundfaehigkeit | 1 | 1 | 2 | · | · | 3 | · | · | · | · | 3 | · | 2 | 1 | · | · | · |
| risikoleben | 3 | 2 | 3 | 3 | 3 | 3 | 2 | · | 3 | · | 2 | · | · | 2 | 3 | 2 | 3 |
| kinderinvaliditaet | 1 | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| sterbegeld | 1 | 1 | 1 | 3 | 1 | 1 | 1 | · | · | · | · | · | · | · | 3 | · | 1 |
| pkv | 2 | 3 | 3 | 3 | 3 | 3 | 4 | 3 | 4 | · | · | 3 | · | · | · | · | · |
| krankentagegeld | 4 | 1 | 3 | 3 | · | 1 | 2 | 1 | 1 | · | · | 2 | · | · | · | · | · |
| zahnzusatz | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 4 | · | 3 | · | · | · | · | · |
| krankenhauszusatz | 3 | 3 | 4 | 3 | 2 | 3 | 1 | 3 | 2 | 4 | · | 3 | · | · | · | · | · |
| ambulant | 2 | 2 | 2 | 3 | 2 | 3 | 2 | 3 | 3 | 4 | · | 3 | · | · | · | · | · |
| pflegezusatz | 1 | 3 | 2 | 3 | 2 | 3 | 2 | 2 | 2 | 3 | · | 2 | · | · | · | · | · |
| reise-kranken | 2 | 2 | 2 | 2 | 2 | · | 1 | 2 | · | 1 | · | 1 | · | · | · | 1 | · |
| rente | 4 | 3 | 2 | 4 | 1 | 3 | 3 | · | 2 | · | 4 | · | 1 | 3 | 2 | 3 | 1 |
| basisrente | 1 | 2 | 2 | 3 | 1 | 2 | 1 | · | · | · | 2 | · | 1 | 2 | · | · | · |
| kfz | 4 | 3 | 2 | 3 | 3 | 3 | 2 | · | · | · | · | · | · | · | · | · | 2 |
| reiseruecktritt | 4 | 2 | 3 | 3 | · | · | · | 3 | · | · | · | · | · | · | · | · | · |

Kein eigenes Produkt laut Seiten der Gesellschaft: Kinderinvalidität bei SIGNAL IDUNA, HUK, R+V, ERGO, Alte Leipziger;
Dienstunfähigkeit bei Alte Leipziger und Swiss Life (BU ohne DU-Klausel); Sterbegeld bei DFV und Europa; Basisrente
bei CosmosDirekt (kein Neugeschäft). Swiss Life Risikoleben fehlt (Produktseite für Abrufe gesperrt).

Zum Gegenprüfen besonders: Stufen, die Zielgruppen oder Varianten sind statt Leistungsstufen (Krankentagegeld,
Rente, Basisrente, Pflege, Reise); Allianz und AXA Kinderinvalidität (Baustein der Kinderunfall bzw. Rente nach
medizinischen Kriterien); Swiss Life (Werte aus Bedingungen, Produktseiten gesperrt); Debeka PKV (Stufen selbst
gebildet, Beihilfetarife fehlen); Hannoversche „110 % Vorabauszahlung“ nur bis 30.11.2026.
Folien-Test misst jetzt jede Sparte jeder Gesellschaft.

### Welle 2: alle wichtigen Gesellschaften (17.11.2026)

Ole: „Alle wichtigen Gesellschaften brauchen wir.“ 23 neue Gesellschaften (Monuta nicht: kein Versicherer mehr in
Deutschland) und Leben, Gesundheit und Kfz für Generali, Zurich, DEVK, LVM, Provinzial und VHV. Stand: 510 Dateien.
Zahl = Stufen, „·“ = kein Produkt bzw. nicht beauftragt. Alles `ungeprueft: true`.

| Sparte | Conti | Württ. | NÜRN | Stuttg. | VB | Bay. | LV1871 | Basler | Helv. | UKV | SDK | INTER | uniV. | MV | IDEAL | Gen. | Dialog | Zurich | DA | DEVK | LVM | Prov. | VHV | WGV | Itz. | Conc. | ERV | Würzb. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bu | 2 | 1 | 3 | 2 | 1 | 1 | 1 | 1 | 1 | · | · | 1 | 2 | · | · | 2 | 1 | 1 | · | 1 | 1 | 2 | · | · | · | 2 | · | · |
| dienstunfaehigkeit | · | · | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| grundfaehigkeit | · | · | 1 | 1 | 1 | 2 | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | · | · | · | · |
| risikoleben | 2 | 2 | 3 | 1 | 1 | 2 | 2 | 2 | 2 | · | · | 1 | 1 | · | 2 | 3 | 3 | 1 | · | 2 | 1 | 3 | · | · | · | 1 | · | · |
| kinderinvaliditaet | · | · | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| sterbegeld | 1 | 1 | 1 | 1 | · | 1 | · | · | · | · | · | · | · | 1 | 3 | 1 | · | · | · | 1 | · | 1 | · | · | · | · | · | · |
| pkv | 3 | 3 | · | · | · | · | · | · | · | 2 | 3 | 3 | 4 | 3 | · | 3 | · | · | · | · | 3 | · | · | · | · | · | · | · |
| krankentagegeld | 1 | · | · | · | · | · | · | · | · | 2 | 2 | 2 | 3 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| zahnzusatz | 4 | 3 | · | · | · | 3 | · | · | · | 3 | 4 | 3 | 3 | 3 | · | 3 | · | · | 3 | 3 | 4 | · | · | · | · | · | · | · |
| krankenhauszusatz | 2 | 1 | · | · | · | · | · | · | · | 2 | 3 | 3 | 3 | 2 | · | 1 | · | · | 1 | 1 | 2 | · | · | · | · | · | · | · |
| ambulant | 3 | 2 | · | · | · | · | · | · | · | 2 | 4 | 3 | 3 | 2 | · | 1 | · | · | · | · | 2 | · | · | · | · | · | · | · |
| pflegezusatz | 3 | 3 | · | · | · | 3 | · | · | · | 2 | 3 | 1 | 2 | 3 | 3 | 2 | · | · | · | 2 | 1 | · | · | · | · | · | · | · |
| reise-kranken | 1 | 2 | · | · | · | · | · | · | · | 2 | 3 | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | 2 | 2 |
| rente | 4 | 1 | 3 | 4 | 4 | 3 | 2 | 1 | 3 | · | · | 2 | 3 | 1 | 2 | 1 | · | 1 | · | 3 | 1 | 3 | · | · | · | · | · | · |
| basisrente | 3 | 1 | 1 | 3 | 4 | 2 | 1 | · | 1 | · | · | · | · | · | · | 1 | · | 1 | · | · | 2 | 1 | · | · | · | · | · | · |
| kfz | · | 2 | 3 | · | · | · | · | 2 | · | · | · | · | · | · | · | 1 | · | 2 | 3 | 3 | 1 | 2 | 2 | 2 | 2 | 3 | · | · |
| reiseruecktritt | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 2 |
| haftpflicht | 3 | 3 | · | · | · | 4 | · | 3 | 3 | · | · | · | · | · | · | 1 | · | 2 | · | 3 | 2 | 3 | 2 | 3 | 2 | 1 | · | · |
| hausrat | 3 | 3 | · | · | · | 4 | · | 2 | 2 | · | · | · | · | · | · | 2 | · | 2 | · | 3 | 2 | 3 | 2 | 3 | 2 | 1 | · | · |
| wohngebaeude | 3 | 3 | · | · | · | · | · | 2 | 2 | · | · | · | · | · | · | 1 | · | 2 | · | 3 | 2 | 3 | 2 | 3 | 2 | 1 | · | · |
| unfall | 3 | 3 | 3 | · | · | 3 | · | 2 | 2 | · | · | · | · | · | 2 | 1 | · | 2 | · | 3 | 1 | 1 | 2 | 3 | 3 | 1 | · | · |
| rechtsschutz | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · | 2 | · | 2 | 2 | 2 | 2 | 2 | · | 2 | · | · |
| tierhalter-hund | · | 1 | · | · | · | 2 | · | · | · | · | · | · | · | · | · | 1 | · | 2 | · | 2 | 2 | 1 | 1 | · | · | · | · | · |

Zum Gegenprüfen besonders: Basler und Helvetia (seit 05.05.2026 verkauft helvetia.de die früheren Basler-Produkte,
Risikoträger Baloise; am 29.11.2026 beide Ordner Wert für Wert geprüft, `ungeprueft` entfernt), Zurich (Produktseiten gesperrt, Werte aus Bedingungen, Kfz
von 2016, Premium fehlt), Generali (dünne Produktseiten), ERV-Reiserücktritt gleich ERGO (keine eigene Datei),
selbst gebildete Stufen (LVM PKV, SDK PKV, uniVersa PKV). Helvetia ist mit curl abrufbar (früherer Hinweis „gesperrt“ überholt).

### Welle 3: möglichst alle Gesellschaften (17.11.2026)

Ole: „Ich hätte gerne möglichst alle Gesellschaften und Tarife drin.“ Stand: 766 Dateien, 82 Gesellschaften.
Nicht aufgenommen: FRIDAY (gehört zu Allianz Direct, Name wird der Allianz zugeordnet), Heidelberger Leben (kein
Neugeschäft seit 2014), GVV (Seite sperrt automatische Abrufe, von Hand erfassen), Monuta (kein Versicherer mehr).
Folien-Test misst jetzt jede Sparte jeder Gesellschaft.

| Gesellschaft | Sparten (Stufen) |
|---|---|
| vkb | basisrente 4, bu 1, grundfaehigkeit 1, haftpflicht 2, hausrat 2, kfz 3, kinderinvaliditaet 1, rechtsschutz 1, reiseruecktritt 2, rente 4, risikoleben 3, sterbegeld 1, tierhalter-hund 2, tierhalter-pferd 2, unfall 3, wohngebaeude 2 |
| sv | basisrente 2, bu 2, haftpflicht 3, hausrat 3, kfz 3, rechtsschutz 2, reiseruecktritt 2, rente 3, risikoleben 1, sterbegeld 1, tierhalter-hund 3, tierhalter-pferd 3, unfall 3, wohngebaeude 3 |
| vgh | ambulant 3, basisrente 3, bu 2, grundfaehigkeit 3, haftpflicht 3, hausrat 3, kfz 3, krankenhauszusatz 3, krankentagegeld 3, pflegezusatz 3, pkv 2, rechtsschutz 3, reise-kranken 2, rente 3, risikoleben 2, sterbegeld 1, tierhalter-hund 1, tierhalter-pferd 1, unfall 3, wohngebaeude 3, zahnzusatz 3 |
| s-direkt | haftpflicht 3, hausrat 3, hund-kranken 3, hund-op 3, katze-kranken 1, katze-op 1, kfz 3, pferd-kranken 1, pferd-op 3, rechtsschutz 2, reiseruecktritt 3, tierhalter-hund 3, wohngebaeude 3, zahnzusatz 2 |
| neue-leben | basisrente 1, bu 2, grundfaehigkeit 1, rente 3, risikoleben 2, sterbegeld 1, unfall 2 |
| hdi | ambulant 3, basisrente 1, bu 3, grundfaehigkeit 1, haftpflicht 3, hausrat 2, kfz 2, krankentagegeld 2, pflegezusatz 3, rechtsschutz 1, rente 1, risikoleben 1, tierhalter-hund 2, tierhalter-pferd 2, unfall 2, wohngebaeude 2, zahnzusatz 3 |
| wwk | basisrente 2, bu 1, grundfaehigkeit 1, haftpflicht 2, hausrat 2, kfz 2, rente 3, risikoleben 1, sterbegeld 1, tierhalter-hund 1, tierhalter-pferd 1, unfall 2, wohngebaeude 2 |
| vpv | bu 2, grundfaehigkeit 2, haftpflicht 2, hausrat 2, kfz 2, rechtsschutz 2, rente 4, risikoleben 1, sterbegeld 2, tierhalter-hund 2, tierhalter-pferd 2, unfall 2, wohngebaeude 2 |
| condor | bu 3, dienstunfaehigkeit 3 |
| adam-riese | haftpflicht 3, hausrat 2, rechtsschutz 2, tierhalter-hund 2, unfall 2, wohngebaeude 2 |
| getsafe | haftpflicht 2, hausrat 2, hund-kranken 2, hund-op 1, katze-kranken 2, katze-op 1, tierhalter-hund 2, zahnzusatz 3 |
| verti | haftpflicht 2, kfz 3 |
| neodigital | kfz 2 |
| janitos | haftpflicht 3, hausrat 3, kfz 2, krankenhauszusatz 1, tierhalter-hund 2, tierhalter-pferd 1, unfall 3, wohngebaeude 2, zahnzusatz 3 |
| ammerlaender | haftpflicht 2, hausrat 4, tierhalter-hund 2, unfall 2, wohngebaeude 2 |
| interrisk | bu 2, haftpflicht 3, hausrat 2, rente 2, risikoleben 3, sterbegeld 1, tierhalter-hund 1, tierhalter-pferd 1, unfall 3, wohngebaeude 3 |
| rhion | haftpflicht 3, hausrat 3, kfz 3, tierhalter-hund 2, tierhalter-pferd 2, unfall 3, wohngebaeude 3 |
| nv | haftpflicht 3, hausrat 3, tierhalter-hund 2, tierhalter-pferd 2, unfall 3, wohngebaeude 3 |
| mecklenburgische | ambulant 4, basisrente 2, bu 1, grundfaehigkeit 1, haftpflicht 1, hausrat 2, kfz 2, krankenhauszusatz 2, krankentagegeld 1, pflegezusatz 2, pkv 3, rechtsschutz 2, reise-kranken 1, rente 2, risikoleben 1, sterbegeld 1, tierhalter-hund 1, tierhalter-pferd 1, unfall 1, wohngebaeude 2, zahnzusatz 4 |
| ostangler | haftpflicht 2, hausrat 2, tierhalter-hund 1, tierhalter-pferd 1, unfall 3, wohngebaeude 1 |
| domcura | haftpflicht 3, hausrat 3, rechtsschutz 2, tierhalter-hund 1, tierhalter-pferd 1, unfall 3, wohngebaeude 4 |
| auxilia | rechtsschutz 3 |
| oerag | rechtsschutz 2 |
| deurag | rechtsschutz 4 |
| standard-life | basisrente 1, rente 3 |
| ottonova | krankenhauszusatz 2, krankentagegeld 2, pkv 4, zahnzusatz 3 |
| envivas | ambulant 2, krankenhauszusatz 3, krankentagegeld 2, pflegezusatz 3, reise-kranken 4, zahnzusatz 3 |
| arag | ambulant 3, grundfaehigkeit 2, haftpflicht 3, hausrat 3, hund-kranken 3, hund-op 1, katze-kranken 3, katze-op 1, krankenhauszusatz 4, krankentagegeld 1, pflegezusatz 3, pkv 3, rechtsschutz 3, reise-kranken 1, reiseruecktritt 2, tierhalter-hund 3, tierhalter-pferd 3, unfall 4, zahnzusatz 4 |
| petprotect | hund-kranken 3, hund-op 3, katze-kranken 3, katze-op 2, pferd-op 2, tierhalter-hund 3, tierhalter-pferd 3 |
| figo | hund-kranken 1, hund-op 1, katze-kranken 1, katze-op 1 |
| petolo | hund-kranken 3, hund-op 2, katze-kranken 3, katze-op 2, tierhalter-hund 2 |
| santevet | hund-kranken 3, katze-kranken 3 |

Zum Gegenprüfen besonders: Partnerprodukte stehen bei mehreren Gesellschaften (ÖRAG-Rechtsschutz bei VKB, SV, S-Direkt;
URV-Reiserücktritt bei VKB, SV, S-Direkt; Uelzener-Tier bei S-Direkt mit älteren Unterlagen), Symboltabellen als Bild
gelesen (InterRisk, NV, VGH, Itzehoer), WWK und HDI nur Produktseiten (PDFs nicht abrufbar).

### Lücken gefüllt (17.11.2026)

Für 48 Gesellschaften aus den Wellen 0 bis 2 jede fehlende Sparte geprüft: eigenes Privatkundenprodukt → Datei, sonst
nur im Bericht. Stand: 1031 Dateien, 82 Gesellschaften. Neu u. a. Tierkranken bei HUK, LVM, Concordia, Münchener
Verein, DA Direkt; Sach bei CosmosDirekt, Europa, Dialog, INTER, uniVersa, Alte Leipziger, NÜRNBERGER; Gesundheit bei
NÜRNBERGER, Concordia, WGV. Partnerprodukte mit eigener Tarifseite der Gesellschaft sind aufgenommen (z. B. Uelzener-Tier
bei Debeka und DEVK, UKV-Gesundheit bei Provinzial, Barmenia-Tarife bei der Bayerischen); Werte stehen dann doppelt.
Keine Datei, wo nur vermittelt wird (z. B. VHV Leben über Hannoversche, CosmosDirekt Rechtsschutz über ADVOCARD).

## Änderungen 29.11.2026

Wöchentliche Quellprüfung: alle 82 Gesellschaften, 1030 Dateien, rund 2.050 Quellen neu gelesen. `stand` steht auf
2026-11-29, außer wo die Quelle nicht lesbar war (VKB: 8 Tarifvergleichstabellen per Abruf nicht lesbar; Zurich
`buendel.json`: Produktseite hinter Bot-Schutz). Zahlen und Tarifnamen sind überall gegen die Quelle abgeglichen;
reine ja/nein-Werte aus Symboltabellen nur bei VHV, Basler, Helvetia, PETPROTECT, INTER und Haftpflichtkasse Zeile für
Zeile, sonst in Stichproben.

- **Allianz:** Hausrat Premium einfacher Diebstahl bis 30.000 € (statt bis Versicherungssumme), SB 0 bis 2.000 €
  wählbar in allen Stufen; Haftpflicht-Seite umgezogen (`/recht-und-eigentum/privat-haftpflichtversicherung/`);
  Pferdehalter Ausland belegt; Reise-Kranken USA/Kanada belegt; Bündel zusätzlich Kfz-Nachlass ab 3 Verträgen (in `offen`).
- **AXA:** Haftpflicht geliehene Sachen S/M nein, L bis 20.000 €; Nebenberuf L bis 12.000 € Umsatz, M offen.
- **BarmeniaGothaer:** Empfehlungen der Produkttabellen übernommen (u. a. Hausrat Premium, Unfall Klassik, Zahn Kompakt
  100, Krankenhaus 1-Bett); Unfall-Sofortleistung inklusive statt optional. Offen: Produktseite Unfall nennt Basis,
  Klassik, Premium, die Datei folgt den Bedingungen (Klassik, Plus, Premium).
- **Basler, Helvetia:** Wert für Wert geprüft, `ungeprueft` entfernt; Wohngebäude PV, Kfz Basis (GAP, E-Auto,
  Rabattschutz nein), BU weltweit, Risikoleben Soforthilfe nur Premium; Helvetia Rente ohne Markierung (mittlere Stufe).
- **Concordia:** Hausrat 650 €/m², Tier Erstattung bis 100 %.
- **Continentale:** Unfall-Bedingungen und Ambulant-Seite umgezogen, Werte gleich.
- **CosmosDirekt:** Haftpflicht Comfort Nebenberuf Umsatz bis 12.000 € (statt Deckung 50.000 €).
- **DA Direkt, Volkswohl Bund, Rhion, ROLAND, die Bayerische:** Quell-URLs umgezogen, Werte gleich (Rhion jetzt rhion.digital).
- **Debeka:** Unfall-Progression 225/500/1.000 %; PKV-Bedingungen ab 01.01.2027 (Kinder-Selbstbehalt höher).
- **DEVK:** Katzen-OP Nachbehandlung bis 42 Tage.
- **DFV:** Rechtsschutz-Wartezeit belegt.
- **ERGO:** Rechtsschutz neu in drei Stufen Basic, Smart, Best (Smart und Best unbegrenzt, Basic 1 Mio. €).
- **Europa:** Basisrente neue Variante E-BRIG (Stufe 2, mittlere Stufe).
- **HanseMerkur:** „Bestseller“ sitzt bei Premium plus (Tier, Haftpflicht) bzw. Top (Hausrat), nicht eine Stufe tiefer;
  Kastration ergänzt.
- **Die Haftpflichtkasse:** Bündel Unfall 5/10 % neu belegt.
- **HUK-COBURG:** Kombi-Bonus Kfz 5 % neu.
- **INTER:** mehrere ja/nein-Werte aus den Tarifübersichten korrigiert (u. a. Zahn Z70 ohne Implantate und KFO).
- **Itzehoer:** Haftpflicht TOP geliehene Sachen bis 100.000 € (statt 200.000 €).
- **NÜRNBERGER, ARAG, VGH:** Empfehlungen der Gesellschaft übernommen (Zahn Komfort 100, PKV MAX6+, Rechtsschutz Komfort, KTG-G).
- **S-Direkt:** Katze Erstattung 100/80/60 % nach Alter.
- **SantéVet:** neue Tarifgeneration Basis, Komfort, Premium (AVB 01.10.2026), 100 % Erstattung, Wartezeit 30 Tage.
- **SIGNAL IDUNA:** Hausrat Phishing/Online je Stufe belegt.
- **SV:** Kfz Teilkasko Akku-Schutz belegt.
- **Swiss Life:** neue Bedingungen BU und Grundfähigkeit 2027, Werte gleich.
- **UKV:** Reise-Kranken heißt AKD-16 / AKE-16.
- **uniVersa:** Kfz-Leistungsvergleiche 04/2026 als Quelle ergänzt.
- **VHV:** Symboltabellen Zeile für Zeile gelesen, mehrere Werte ergänzt bzw. korrigiert (u. a. Klassik-Garant Neuwert
  und Nebenberuf nein, SB ohne oder 150 €); `ungeprueft` bleibt laut Datentest bis zur Prüfung durch Ole.
- **VKB:** neuer Tarif BasisRente FlexVario (Stufe 2).
- **PETPROTECT:** Pferde-OP Gelenk-Chips belegt.
- Ohne Wertänderung: alle übrigen Gesellschaften.

Nicht erreichbar bzw. gesperrt (nicht umgangen): Zurich-Produktseiten, Swiss-Life-Produktseiten,
ergo-meine-druckstuecke.de, Bedingungs-PDFs der Württembergischen (Fehlerseite), ERV-Produktinformationsblätter
(Zeitüberschreitung), Volkswohl-Bund-Bedingungen Risikoleben (404), Condor-Produktseite (nur per Skript). curl-Sperren
bei ukv.de, vkb.de, devk.de und Domcura: dort per WebFetch gelesen.

## Änderungen 06.12.2026

Wöchentliche Quellprüfung: alle 82 Gesellschaften, 1031 Dateien, rund 2.100 Quellen neu gelesen. `stand` steht auf
2026-12-06, außer wo die Quelle nicht lesbar war: ERGO (alle 23 Dateien, ergo.de wegen Wartung HTTP 503), ERV (2,
HTTP 503), VKB (8 Dateien, Tarifvergleichstabellen per Abruf nicht lesbar), NÜRNBERGER (9 Dateien, Tabelle „Tarife im
Detail“ wird per Skript geladen), Zurich `buendel.json` (Bot-Schutz). Zahlen und Tarifnamen überall gegen die Quelle
abgeglichen, ja/nein-Werte in Stichproben.

- **BarmeniaGothaer:** neue Tier-Tarifgeneration 11/2026. Tierkranken Hund und Katze jetzt Premium und Premium Plus
  (statt Basis, Top, Premium, Premium Plus), SB 0, 250 oder 500 € im Jahr (statt 20 %, max. 250 €), Physio 300/600 €,
  Nachbehandlung 30/120 Tage; Katzen-OP neu mit Unfall-OP-Schutz (3 Stufen), Empfehlung Premium statt Premium Plus;
  Pferde-OP Premium und Premium Plus (statt Basis, Top, Premium), Empfehlung Premium Plus, SB 0 bis 2.000 €;
  Ausland weltweit vorübergehend (Widerspruch geklärt). Wohngebäude-Empfehlung Premium, Ambulant „Mehr Gesundheit
  2.000 D“ (Markierung der Gesellschaft). Rechtsschutz und Bündel: 20-%-Aktion bis 30.11. abgelaufen (in `offen`).
- **LVM:** „Beliebt“-Markierung übernommen: Hunde- und Pferdehalter MeinPremium, Zahn ZahnPremium (statt ZahnKomfort);
  Hund MeineKlassik Forderungsausfall „ab 500 €, bis 10 Mio. €“, MeinPremium Nebenberuf bis 22.000 € Umsatz;
  Versicherungssumme Hund widersprüchlich (Broschüre 5 bis 100 Mio. € wählbar, Tabelle 20 bzw. 100 Mio. €, in `offen`).
- **DA Direkt:** Hunde- und Katzenkranken Empfehlung der Gesellschaft („Kundenfavorit“ Premium) statt mittlere Stufe.
- **Provinzial:** Haftpflicht, Hausrat, Wohngebäude `empfehlung` „mittlere Stufe“ statt „keine“ (Formatkorrektur).
- **Volkswohl Bund:** Rente FONDS PUR Garantie „10 bis 50 % wählbar“; Bedingungen Risikoleben und jetzt auch Pflege 404.
- **VKB:** BU Stundung „bis 24 Monate zinslos“; Basis- und Privatrente heißen auf der Seite jetzt „WachstumGarant (Basic)“
  (nur in `offen`).
- **Continentale:** AVB Zusatzversicherte umgezogen (neue Fassung 01.11.2026), Werte gleich.
- **HanseMerkur:** Pflege Assistance ab Pflegegrad 2 bis 2.500 € in den ersten 3 Monaten belegt (Lücke geschlossen).
- **Württembergische:** Reise-Kranken „nur bei Verschlechterung“ durch AVB RK belegt (Lücke geschlossen); neue
  Bedingungsstände 2026 bei PHV, Unfall, Tierhalter, Werte gleich.
- **petolo:** Neuabschluss Kranken bis vor dem 8. Geburtstag; SOS-Budget Katze einheitlich 160/200/240 €.
- **Ostangler:** Wohngebäude Leistungsübersicht VGV_3.4 (05.11.2026), Werte gleich.
- **VHV:** Rechtsschutz-Produktübersicht Stand 10.2026, Werte gleich.
- **Hannoversche:** Risikoleben-Aktion 110 % am 30.11. ausgelaufen (nur `offen`).
- **NÜRNBERGER:** Hundehalter laut Übersicht zwei Tarife Kompakt und Komfort, Forderungsausfall nur Komfort; Datei
  führt einen Tarif (neu in `offen`, bitte am Bildschirm prüfen).
- **Alte Leipziger, Nürnberger:** neue Bedingungsfassungen 12.2026 (Basisrente bzw. BU, DU, Grundfähigkeit), Werte gleich.
- Ohne Wertänderung: alle übrigen Gesellschaften.

Nicht erreichbar bzw. gesperrt (nicht umgangen): ergo.de komplett (Wartung, nächste Woche nachholen), ERV-Seiten und
-Produktinformationsblätter (503), Zurich-Produktseiten (Bot-Schutz; Tarifdateien über die PDFs geprüft), VKB- und
NÜRNBERGER-Tariftabellen (per Abruf nicht lesbar), Condor-Produktseite (nur Skript), Barmenia WS1281/WS1282 (Fehler 500),
Allianz Tierhalter-Merkblatt MMS--2108Z0 (404, von allianz.de noch verlinkt), Volkswohl-Bund-Bedingungen Risikoleben und
Pflege (404). curl-Sperren bei devk.de, ukv.de, vkb.de, wuerttembergische.de, Domcura und nuernberger.de: dort per
WebFetch gelesen.

## Änderungen 13.12.2026

Wöchentliche Quellprüfung: alle 82 Gesellschaften, 1032 Dateien, rund 2.100 Quellen neu gelesen. `stand` steht auf
2026-12-13, außer wo die Quelle nicht lesbar war: ERGO (alle 23 Dateien, ergo.de weiter „Wartungsarbeiten“, HTTP 503),
ERV (2, ergo-reiseversicherung.de 403, PDF-Server 503), VKB (8 Sachdateien, Tarifvergleichstabellen per Abruf nicht
lesbar), Zurich `buendel.json` (Bot-Schutz). NÜRNBERGER-Tabellen „Tarife im Detail“ waren wieder lesbar (9 Dateien
nachgeholt, ohne Abweichung). Zahlen und Tarifnamen überall gegen die Quelle abgeglichen, ja/nein-Werte in Stichproben.

- **die Bayerische:** Tier-Tarife auf die neue BarmeniaGothaer-Generation 11/2026 umgestellt (Quellen jetzt
  Leistungsübersichten B 344033 Hund, B 344035 Katze, B 344031 Pferd statt WS1281/WS1282): Hunde- und Katzenkranken
  Premium und Premium Plus (statt 4 Stufen), Jahres-SB 0/250/500 €, Physio 300/600 €; Katzen-OP mit Unfall-OP-Tarif;
  Pferde-OP Premium und Premium Plus. Offen: Pferde-OP Wartezeit Premium Plus (12 oder 6 Monate) und Physio Premium
  (300 oder 600 €), Produktseite und Leistungsübersicht widersprechen sich.
- **Envivas:** Abschluss laut Vertragsunterlagen 12/2026 für alle GKV-Versicherten (statt nur TK-Versicherte), alle
  6 Dateien angepasst; PDF-Links auf die neuen Dokumente 12-26 umgestellt (alte 404). Werte und Stufen gleich.
- **Generali:** Grundfähigkeit nur noch ein Paket „Grundfähigkeits-Versicherung“ (13 Grundfähigkeiten), die Stufe
  „Police pro“ steht nicht mehr auf der Seite und ist entfernt (bitte bei der DVAG bestätigen); BU Stufe 2 heißt
  „Berufsunfähigkeits-Versicherung plus extra“.
- **VKB:** Basis- und Privatrente heißen „BasisRente/PrivatRente WachstumGarant (Basic)“ (Tarifnamen übernommen).
- **LV 1871:** Sterbegeld Eintrittsalter 40 bis 95 Jahre (statt 90), Beitragszahlung bis 90 oder lebenslang (statt 85);
  Unterseite nennt noch 85 (in `offen`).
- **S-Direkt:** Kfz Empfehlung der Gesellschaft AutoPlusProtect; Rabattschutz (optional) und GAP (Basis nein,
  PlusProtect und Premium ja) neu belegt. Katzen-OP Nachbehandlung 12 oder 14 Tage widersprüchlich (in `offen`).
- **WWK:** Produktübersichten auf vertrieb.wwk.de wieder abrufbar: Haftpflicht fast alle Merkmale ergänzt, Summe
  „15 oder 50 Mio. €“; Hunde- und Pferdehalter ergänzt (zwei wählbare Summen, Widerspruch geklärt).
- **Provinzial:** PKV Selbstbehalt 400/800/1.600 € und Sehhilfen, Zahn KFO bis 5.000 € (unter 19) aus den verlinkten
  UKV-Bedingungen belegt (Lücken geschlossen).
- **Janitos, LVM:** Krankenhauszusatz Wartezeit 3 Monate (entfällt bei Unfall; Entbindung, Psychotherapie 8 Monate)
  belegt (Lücken geschlossen).
- **Stuttgarter:** Zahn ZahnPremium KFO „90 %, bis 4.000 €“ (Formatkorrektur).
- **NÜRNBERGER:** Tierhalter-Übersicht entfernt (Weiterleitung), Hundehalter bleibt ein Tarif wie auf der Produktseite.
- **BarmeniaGothaer:** Rechtsschutz-Aktion nicht mehr auf der Seite (nur `offen`).
- **Neue Widersprüche in `offen` (bitte am Bildschirm prüfen):** Ammerländer Hausrat (Außenversicherung, Phishing:
  Seite gegen Leistungsübersicht 03.2026), Helvetia Wohngebäude (Überspannung, Aufräumkosten: Seite gegen
  Leistungsübersicht 10.26), Helvetia Unfall (Silber „empfohlener Basisschutz“, nicht als Empfehlung gewertet), VGH
  Ambulant (Kasten „Unsere Empfehlung“), SDK Krankentagegeld (bis 6 Monate oder unbegrenzt), VKB Unfall (Paketnamen).
- **Hinweis:** EUROPA nennt auf der Pferdehaftpflicht-Seite 5 % Bündelnachlass; `europa/buendel.json` gibt es noch nicht.
- Ohne Wertänderung: alle übrigen Gesellschaften.

Nicht erreichbar bzw. gesperrt (nicht umgangen): ergo.de komplett (Wartung, zweite Woche), ERV-Seiten und -PDFs,
Zurich-Produktseiten (Bot-Schutz; jetzt auch Wohngebäude-PDF per curl, per WebFetch lesbar), VKB-Tariftabellen,
Swiss-Life-Produktseiten (403; über die Bedingungen geprüft), Condor-Seite Einkommensabsicherung (nur Skript), Allianz
Tierhalter-Merkblatt MMS--2108Z0 (404), Volkswohl-Bund-Bedingungen Risikoleben und Pflege (404). curl-Sperren bei
allianz.de (PDFs), helvetia.de, devk.de, ukv.de, vkb.de, Domcura und wuerttembergische.de: dort per WebFetch gelesen.

## Änderungen 27.12.2026

Wöchentliche Quellprüfung (der Lauf vom 20.12. fehlt): 1032 Dateien, 82 Gesellschaften, rund 2.060 Quellen. 978 Dateien tragen
den `stand` 2026-12-27, 54 nicht, weil die Hauptquelle nicht lesbar war (Liste unten). Prüftiefe: Zahlen mit Einheit
automatisch gegen den Quelltext, Tariftabellen überwiegend spaltenweise; ja/nein-Symbole nur in Stichproben, Leben und Rente
teils nur per automatischem Abgleich. 75 Korrekturen, rund 400 bisher leere Werte belegt.

**Neue Tarife und Tarifgenerationen**
- **AGILA:** Hunde- und Katzenkranken mit neuer Stufe Start (1.500 € im Jahr, 80 %), jetzt 4 Stufen.
- **DFV:** Zahn „Premium 90“ statt „Premium 80“ (90 % statt 80 %, Prophylaxe bis 180 €, 1. Jahr max. 1.575 €).
- **Münchener Verein:** Sterbegeld Tarif 10Y statt 10S (Wartezeit 12 statt 36 Monate, doppelte Summe bei Unfalltod).
- **InterRisk:** BU nur noch XL und XXL (S-M.A.R.T steht in keiner Unterlage 12.26 mehr); AU-Leistung optional statt inklusive.
- **EUROPA:** `buendel.json` neu, 5 % ab 2 Verträgen; Zahnstaffel beziffert.

**Korrigierte Werte**
- **Concordia:** Zahnbehandlung Prophylaxe 100 %, max. 150 € in 2 Jahren (vorher falsch „100 €“).
- **Zurich:** Haftpflicht Basis Forderungsausfall bis 5 Mio. € (statt nein), Drohne Top bis 500 g, 5 kg optional; Unfall Top
  Sofortleistung 10 %, max. 25.000 €.
- **VKB:** Hausrat, Wohngebäude, Kfz und Risikoleben erstmals wieder belegt (Leitfäden und Flyer); Kfz TeilkaskoPLUS Neuwert
  12 Monate (statt nein), Empfehlung der Gesellschaft Kfz VollkaskoPLUS und Risikoleben Premium.
- **VGH:** Elementar immer mitversichert, abwählbar (Hausrat, Wohngebäude); viele Lücken aus den Leistungsübersichten.
- **Württembergische:** Ambulant PremiumPlus Sehhilfen 250 € je 2 Jahre (statt nein); PKV Kompakt Hilfsmittel teils 80 %.
- **DEVK:** Krankentagegeld Wartezeit 3 Monate, bei Unfall keine.
- **Mecklenburgische:** Pflegeplus Wartezeit 3 Jahre bei Pflegegrad 1 und 2.
- **BarmeniaGothaer:** Wohngebäude PV bis 20 kW. **Ammerländer, HanseMerkur:** Unfall-Progression beziffert.
- **Dialog, WWK, Münchener Verein:** Unfall-Sofortleistung genauer. **NÜRNBERGER:** Unfall Zecken FSME in allen Stufen.
- **Stuttgarter, INTER, LVM, Helvetia, SIGNAL IDUNA (Rente), ARAG (Grundfähigkeit):** einzelne Angaben genauer.
- **Lücken geschlossen**, vor allem VGH, DA Direkt, Provinzial, Württembergische, uniVersa, Rhion, Mecklenburgische, LVM, VPV,
  Concordia, DEVK, Münchener Verein, VKB, SIGNAL IDUNA. „Einfacher Diebstahl“ steht bei VGH, INTER, Rhion, Ostangler und
  Ammerländer als „Trickdiebstahl …“, mehr nennen die Quellen nicht.
- **Allianz:** alle Werte bestätigt, keine Änderung. **AXA:** nur Opferschutz im Rechtsschutz ergänzt.

**Bitte klären**
- **Münchener Verein BU Aktiv-Schutz:** volle Rente nur bei Unfall oder beeinträchtigtem Bewegungsapparat, sonst 25 %. Dafür
  gibt es kein Merkmal, auf der Folie wirkt der Tarif dadurch zu gut (erster Punkt in `offen`).
- **Evtl. eingestellt** (Produktseite leitet weiter, Dateien bleiben): ARAG Existenz-Schutz, NÜRNBERGER Risikoleben und
  Pferdehaftpflicht. Generali Risikoleben: Tarife RN, RS, RFN stehen nicht mehr auf der Produktseite.
- **Hallesche Reise-Kranken:** neuer Tarif ab 11.01.2027. **Generali Pflege:** neue Regelungen ab 01.01.2027.
- **WGV, SV, Württembergische:** werben mit Bündelnachlass ohne vollständige Staffel, noch keine `buendel.json`.

**Ohne neuen `stand`** (nicht umgangen): ERGO (23 Dateien, ergo.de HTTP 503, seit 06.12.), Domcura (7, HTTP 503), Die
Haftpflichtkasse (6, HTTP 503), neue leben (7, Wartung, 28.12. 10 Uhr Ende angekündigt, erneut 30.12. bis 04.01.), VKB (4: Haftpflicht, Tierhalter
Hund und Pferd, Unfall; Vergleich nicht lesbar), ERV (2, 403/503), NÜRNBERGER (2, Weiterleitung), HDI Pflege (Wartung bis
28.12. 10 Uhr), Hallesche Reise-Kranken, Zurich `buendel.json` (Bot-Schutz). Weitere gesperrte Seiten: Zurich- und
Swiss-Life-Produktseiten (über die PDFs geprüft), Condor (nur Skript), Allianz MMS--2108Z0 (404).
