# Kfz-Creatives: Was gute Meta-Bildanzeigen ausmacht (Recherche 01.12.2026)

Anlass: erster echter Lauf von „Mit KI füllen“ für Lohmann (Kfz, bundesweit, Termin per WhatsApp). Ergebnis laut Ole:
abgeschnittener Agenturname, Fotos ohne Bezug (Tacho-Uhr, Riesenrad mit Parkplatz, Autobahn von oben), „persönlich in
Buchholz“ trotz bundesweiter Kampagne, insgesamt beliebig. Auftrag: „recherchiere, was richtig gute creatives ausmacht
und schau dir international gute kfz ads an“.

Hinweis zu den Quellen: Meta selbst veröffentlicht kaum harte Regeln. Vieles stammt von Agenturen und Tool-Anbietern
(Eigeninteresse). Zahlen daraus nur als Richtung lesen; was zählt, ist der eigene Test im Werbekonto.

## Die wichtigsten Erkenntnisse

1. **Ein Bild, ein Gedanke, Aufhänger zuerst.** Im Feed entscheidet der erste Blick. Text im Bild kurz halten
   (Richtwert 5 bis 7 Wörter für die Überschrift), Rest in Haupttext, Überschrift und Beschreibung der Anzeige. Die alte
   20-%-Textregel gibt es nicht mehr, viel Text kostet aber weiter Auslieferung. [5][6][7]
2. **Mit der Sorge des Käufers öffnen, dann den einfachen Weg zeigen.** Die stärksten Versicherungsbeispiele starten bei
   der Frage im Kopf („Zahle ich zu viel?“), zeigen die erste Frage des Ablaufs schon im Bild (NerdWallet) oder machen den
   Unterschied in einem Satz greifbar (Lemonade: „We only judge your driving, not your birth year“ mit Stoppschild statt
   Autofoto). Ein Knopf, eine Handlung. [2][3]
3. **Echte Menschen und „native“ Optik schlagen Hochglanz-Stock.** Gesichter sind laut einer Columbia-Studie das
   stärkste visuelle Merkmal für Interaktion; UGC/native liegt in Motions Benchmarks vor Hochglanz-Produktionen. Wichtig ist
   nicht „hässlich“, sondern sofort verständlich und wie ein normaler Beitrag. Ein Auto allein (Autobahn, Tacho) sagt
   nichts über Versicherung und hat keinen Menschen. [8][9][10]
4. **Kreative Vielfalt statt Varianten (Meta Andromeda).** Meta wählt Anzeigen stärker nach dem Bild selbst aus und fasst
   sehr ähnliche Bilder zusammen. Drei Bilder sollten drei verschiedene Ideen sein (Problem/Brief, Mensch und Auto,
   Ablauf in Schritten), nicht dieselbe Idee mit anderer Überschrift. Zielgruppe breit lassen, das Bild „targetet“. [11][12][13]
5. **4:5 Hochformat, Wichtiges in die Mitte.** Meta empfiehlt für Einzelbilder im Feed 4:5 (mehr Fläche auf dem Handy);
   1:1 geht weiter. Karussell und einzelne Platzierungen schneiden auf 1:1 zu, also Text, Absender und Knopf im mittleren
   Quadrat halten. Oben rechts liegt Metas Menü (und im Admin unser Auswahl-Häkchen). [4][5][14]
6. **Deutscher Markt: Wechselzeit und Sonderkündigung.** Bis 30.11. läuft der große Wechsel (CHECK24: „Nur bis 30.11.
   wechseln“, rund 1,5 Mio. Wechsler zum Jahresende 2025). Ab Dezember bleibt der Anlass „Beitragserhöhung bekommen?“
   (Sonderkündigungsrecht), den CHECK24 auf seiner Facebook-Landingpage direkt anspricht („Jetzt Sonderkündigungsrecht
   nutzen“). Für uns ohne Beträge und ohne Ersparnis-Versprechen. [15][16][17]
7. **Meta-Richtlinie „persönliche Merkmale“.** Verboten sind Aussagen, die ein Merkmal der Person unterstellen (z. B.
   Finanzlage „Sind Sie pleite?“, Gesundheit). Erlaubt ist eine Frage zu einem allgemeinen Ereignis. Bewertung für uns:
   „Beitragserhöhung bekommen?“ fragt nach einem Ereignis (Post vom Versicherer), nicht nach der Finanzlage, und ist
   damit vertretbar; „Ihr Beitrag ist zu hoch“ oder „Sie zahlen zu viel“ unterstellt Wissen über die Person und bleibt
   verboten. Im Brief-Motiv steht deshalb „Beitragsanpassung“ und „Neuer Beitrag ab 1. Januar“ statt „Ihr neuer Beitrag“. [18]

## Internationale Kfz-Beispiele (kurz)

| Marke | Idee | Was wir übernehmen |
| --- | --- | --- |
| Lemonade Car | Ein Satz zum Unterschied, überraschendes Bild (Stoppschild), viel Pink, knappe Typo | Ein Gedanke, großer Text, keine Autobahn-Stockfotos |
| NerdWallet / LendingTree | Frage „Zahlen Sie zu viel?“, erste Formularfrage im Bild, Vorher/Nachher-Beträge | Frage-Aufhänger, Ablauf im Bild zeigen (Beträge nicht, siehe Regeln) |
| Root | „Test Drive Your Rate“: Fahrverhalten statt Profil | Nutzen in eigenen Worten statt Versicherer-Sprache |
| Progressive / GEICO | Markenfigur (Flo, Gecko), Humor, Wiedererkennung | Fester Absender: kurzer Name des Vermittlers als Person |
| Hastings Direct | „Car insurance that's simple“, viele dynamische Varianten | „So einfach geht's“ in 3 Schritten |
| CHECK24 | Anlass (30.11., Sonderkündigung), Vergleich, Siegel | Anlass „Beitragserhöhung“; Siegel und Beträge nicht (unsere Regeln) |
| HUK-COBURG / CosmosDirekt | Testimonial-Figur, Bonus-Botschaft | Mensch im Bild statt Produkt |

## Was daraus im Code wurde

- Drei neue Kfz-Ideen im Hochformat 1080 × 1350, Wichtiges im mittleren Quadrat:
  `kfz-rechnung` (großer Frage-Aufhänger, echt wirkendes Schreiben „Beitragsanpassung“ mit Markierung und rotem Kreis,
  ohne Beträge und ohne Versicherer), `kfz-auto` (Alltagsfoto mit Mensch im Auto, Aufhänger als Instagram-Text-Sticker),
  `kfz-mix` (3 nummerierte Schritte plus Handy mit Chat; WhatsApp-Grün nur, wenn der Lead-Weg WhatsApp ist).
- Absender kurz (`markeKurz`: „Henrik Lohmann“ statt „Allianz Versicherung Henrik Lohmann Generalvertretung“, höchstens
  22 Zeichen), oben links bzw. im Chat-Kopf, nie oben rechts.
- Aufhänger höchstens 6 Wörter und 32 Zeichen, Unterzeile höchstens 60, Knopf höchstens 22 Zeichen.
- Fotos nur aus einer festen Motivliste je Layout (Mensch plus Brief, Auto oder Handy), Treffer von Pexels/Unsplash am
  Alternativtext geprüft (kein Riesenrad, keine Tacho-Nahaufnahme, keine Autobahn von oben, keine Marken- oder
  Oldtimer-Autos); KI-Foto mit genauem Bild-Brief als Rückfall.
- Ort nur bei regionaler Auslieferung (Targeting der Vorlage mit Städten, PLZ oder Umkreis); sonst kein Ort in der
  Anweisung und Ablehnung von Ortsnamen, „vor Ort“ und „in Ihrer Nähe“.

## Offene Punkte für den Test im Werbekonto

- Frage-Aufhänger („Beitragserhöhung bekommen?“) gegen Nutzen-Aufhänger („Kfz-Check in 3 Schritten“) laufen lassen,
  Kosten pro qualifiziertem Lead vergleichen, nicht nur pro Lead. [2]
- 4:5 gegen 1:1 beobachten (Platzierungen, Zuschnitt).
- Meta-Prüfung von „Beitragserhöhung bekommen?“ beobachten; bei Ablehnung auf „Post von der Kfz-Versicherung?“ wechseln.

## Quellen

1. Insurance Business: Lessons from car insurance campaigns: https://www.insurancebusinessmag.com/us/guides/important-lessons-from-the-funniest-car-insurance-marketing-campaigns-in-the-us-542197.aspx
2. Madgicx, Insurance ad examples (Lemonade, LendingTree, NerdWallet auf Meta, 11/2026): https://madgicx.com/blog/insurance-ad-examples
3. GetHookd, 5 insurance Facebook ad examples 2026: https://www.gethookd.ai/learn/5-insurance-facebook-ad-examples-in-2026/
4. Billo, Meta Ads Safe Zones 2026: https://billo.app/blog/meta-ads-safe-zones
5. postfa.st, Facebook Feed Post Specifications: https://postfa.st/sizes/facebook/feed/2025
6. Webtonic, Facebook ad sizes and specs: https://www.webtonic.io/blog/facebook-ad-sizes
7. Ryze, Facebook Ad Sizes 2026 (Überschrift 5 bis 7 Wörter): https://www.get-ryze.ai/blog/facebook-ad-sizes-complete-specs-guide-for-2026
8. Taboola, AI ads that work (Columbia-Studie zu Gesichtern): https://www.taboola.com/marketing-hub/ai-ads-that-work
9. Darkroom, UGC ads (Motion-Benchmarks 2026): https://www.darkroomagency.com/observatory/ugc-ads
10. Search Engine Land, „Ugly“ ads vs. polished creative: https://searchengineland.com/ugly-ads-outperforming-polished-creative-475007
11. Jon Loomer, Meta Andromeda: https://www.jonloomer.com/meta-andromeda/
12. Search Engine Land, Creative diversity matters more than volume: https://searchengineland.com/meta-ads-creative-diversity-485751
13. Marketing Brew, Meta creative diversification: https://www.marketingbrew.com/stories/meta-ad-creative-diversification-best-practices-advertiser-approach
14. Firstpier, Facebook ad image size (Karussell 1:1): https://www.firstpier.com/resources/facebook-ad-image-size
15. CHECK24, Facebook-Landingpage Kfz („Jetzt Sonderkündigungsrecht nutzen“): https://www.check24.de/kfz-versicherung/lp/vergleichen/?wpset=facebook_kfz
16. W&V, CosmosDirekt auf TikTok (1,5 Mio. Wechsler Ende 2025): https://www.wuv.de/themen/media/55000-follower-13000-aufrufe-das-tiktok-problem-von-cosmosdirekt
17. Finanztip, Kfz-Versicherung wechseln: https://www.finanztip.de/recht/verkehr/kfz-versicherung-ratgeber.htm
18. Meta Werberichtlinien, Datenschutzverletzungen und persönliche Merkmale: https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/
19. Billboard Insider, Lemonade OOH: https://billboardinsider.com/would-you-like-some-lemonade/
20. Lemonade „Slow Sign“ (Cash Studios): https://shots.net/news/view/lemonade-insurance-rewards-texass-safest-drivers-with-the-slow-sign
21. Hastings Direct auf Meta (AdMakeAI, Drittanbieter): https://admakeai.com/advertisers/hastings-direct
