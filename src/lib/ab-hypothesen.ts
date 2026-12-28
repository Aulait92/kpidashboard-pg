// Hypothesen der laufenden A/B-Tests für die Admin-Seite Liefern › A/B-Tests (Ole, 19.11.2026). Quelle und Lehren:
// docs/firma/ab-tests.md (A/B-Test-Labor). Neuer Test = Hypothese hier und im Lernbuch eintragen. Rein, ohne Datenbank.

/** Je Vorlagen-Zweck mit B-Fassung (TEMPLATE_BODY_B): was die B-Fassung zeigen soll. */
export const VORLAGEN_HYPOTHESE: Record<string, string> = {
  outreach: "Steht die Frage direkt hinter der Anrede, ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  outreach_tkv: "Steht die Frage direkt hinter der Anrede, ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  outreach_zahn: "Steht die Frage direkt hinter der Anrede, ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  outreach_pkv: "Steht die Frage direkt hinter der Anrede, ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  outreach_privatschutz: "Beide Fassungen nennen die vom Lead gewählten Sparten (v14, kein falsches „Haftpflicht und Hausrat“ mehr). Steht die Frage direkt hinter der Anrede (b), ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  outreach_hausrat: "Steht die Frage direkt hinter der Anrede, ist sie in Benachrichtigung und Chatliste sichtbar und es antworten mehr Leads.",
  // Kfz-Einstiegsfrage (A/B-Test-Labor 21.11.2026, docs/firma/ab-tests.md): gleiche Hypothese, eigener Test je Anlass
  outreach_kfz: "Kfz: Steht die Einstiegsfrage (jetziges oder neues Auto) direkt hinter der Anrede, sehen Kfz-Leads sie schon in der Benachrichtigung und antworten öfter.",
  outreach_kfz_wechsel: "Kfz: Steht die Einstiegsfrage (wann läuft der jetzige Vertrag aus) direkt hinter der Anrede, sehen Kfz-Leads sie schon in der Benachrichtigung und antworten öfter.",
  outreach_kfz_neu: "Kfz: Steht die Einstiegsfrage (ist das neue Auto schon da) direkt hinter der Anrede, sehen Kfz-Leads sie schon in der Benachrichtigung und antworten öfter.",
  // Kindersparplan (Ole 28.12.2026: „ja eigenes bauen“; A/B-Test-Labor, erstanschreiben.ts ERSTANSCHREIBEN_V10)
  outreach_kindersparplan:
    "Kindersparplan: Fragt die erste Nachricht, wann wir „Ihren Sparplan“ kurz durchgehen, statt nach „einem kurzen Gespräch“, wirkt der Termin wie die Übergabe dessen, was der Lead angefordert hat, nicht wie ein Verkaufsgespräch: Mehr Leads antworten (72 h) und buchen.",
  followup_last: "Eine rücksichtsvolle Frage („Ich möchte Sie nicht weiter stören“) holt mehr Rückmeldungen als ein weiteres Nachfassen.",
  campaign_cross_sell: "Ein konkretes, kleines Angebot („in 10 Minuten kurz prüfen“) bringt mehr Antworten.",
};

/** Je Splittest (lib/experimente.ts). */
export const SPLITTEST_HYPOTHESE: Record<string, string> = {
  komplettcheck_text: "Der Hinweis, dass viele doppelt für dieselbe Absicherung zahlen, weckt mehr Interesse als „sparen“.",
  terminvorschlag_kostenlos: "Das Wort „kostenlos“ senkt die Hürde zum Termin.",
  buchungsseite_kompakt: "Weniger Hürden (nächste Tage zuerst, Datenschutz als Hinweis) bringen mehr Buchungen.",
  praesentation: "Einstieg mit dem Anliegen und Wahl zwischen zwei Paketen erhöhen die Zusage im Termin.",
  // Freigabe Ole 20.11.2026, gebaut (lib/experimente.ts termin_zusage, bot.ts, termin-strecke.ts)
  // Erster Test im eigenen PKV-Funnel (A/B-Test-Labor, Freigabe Ole 20.11.2026; lib/experimente.ts funnel_pkv_anlass)
  funnel_pkv_anlass:
    "Eine Überschrift mit dem konkreten Anlass (Beitragserhöhung zum 1. Januar) spricht Betroffene direkt an: Es fragen eher Leute mit echtem Anliegen an, die der Experte auch erreicht.",
  // A/B-Test-Labor 20.11.2026 (lib/experimente.ts buchung_erinnerung, Wortlaut lib/policen/regeln.ts)
  buchung_erinnerung:
    "Steht das freiwillige Häkchen als hervorgehobene Karte statt als grauer Kleindruck da, wird es wahrgenommen und öfter angehakt (gleicher Wortlaut, nie vorausgewählt).",
  // Ole 20.11.2026 (lib/experimente.ts buchungslink_andere_zeit, Texte lib/whatsapp/buchungslink.ts)
  buchungslink_andere_zeit:
    "Steht nach dem zweiten „Andere Zeit“ der Wunschtag im Chat vorn und der Buchungslink nur als Alternative am Ende, bleibt der Lead im Gespräch und bucht öfter als mit dem Link zuerst.",
  // Vertriebs-CRM, automatische Nachrichten an unsere eigenen Leads (A/B-Test-Labor, Auftrag Ole 22.11.2026;
  // lib/vertrieb/ab-tests.ts, Lernbuch docs/firma/ab-tests.md)
  vertrieb_angebot_naechste_schritte:
    "Wer vor dem Ja sieht, was danach konkret passiert (Zahlung, Zugang, Einrichtung Schritt für Schritt mit Anleitung, persönliche Hilfe), hat weniger Sorge vor Aufwand, nimmt öfter an und richtet die Zahlung ein (Angebotsmail, Bonus- und Zahlungserinnerung gemeinsam).",
  vertrieb_termin_vorabfrage:
    "Fragt die Erinnerung 24 Stunden vorher nach der wichtigsten Frage fürs Gespräch, wird der Termin „sein“ Gespräch statt eines Verkaufstermins, und wer antwortet, hat schon etwas investiert: Es erscheinen mehr.",
  vertrieb_followup_janein:
    "Eine Frage, die sich mit einem Wort beantworten lässt („Ist das Thema bei Ihnen noch aktuell?“), ist eine kleinere Hürde als die Bitte um einen Termin: Auf Mail 1 des Später-Follow-ups antworten mehr.",
  // Vertriebs-CRM „Nicht erreicht“ (A/B-Test-Labor, Freigabe Ole 22.11.2026; eigener Test ohne Splittest-Tabelle,
  // lib/vertrieb/nicht-erreicht.ts, Auswertung Diagnose q=vertrieb-nicht-erreicht)
  vertrieb_nicht_erreicht:
    "Eine Entweder-oder-Frage („Erreiche ich Sie besser vormittags oder nachmittags?“) lässt sich mit einem Wort beantworten und holt mehr Antworten bzw. Termine binnen 72 Stunden als die offene Bitte, eine passende Zeit zu nennen.",
  // Vertriebs-CRM „Nachfassen je Lage“ (Auftrag Ole 24.11.2026, Texte je Lage sind Standard; lib/vertrieb/lage.ts,
  // Auswertung Diagnose q=vertrieb-nachfassen-lage)
  vertrieb_nachfassen_lage:
    "Steht der Bezug (Video, Angebot, Termin) als erster Satz statt „Ich habe Sie gerade nicht erreicht“, erkennt der Kontakt sofort, worum es geht, und antwortet bzw. bucht öfter binnen 72 Stunden; der Anrufversuch steht nur als Satz am Ende.",
  // Ole 23.11.2026 (lib/experimente.ts absage_nachfassen, Texte lib/absage-nachfassen.ts)
  absage_nachfassen:
    "Wer nach einer Absage gleich zwei konkrete neue Zeiten sieht, muss nichts überlegen und bucht öfter neu als nach der offenen Frage nach einem neuen Termin.",
  termin_zusage: "Endet die Buchungsbestätigung mit der Zusage-Frage „Kann Herr Kannapinn fest mit Ihnen rechnen?“ [Ja, sicher] [Lieber andere Zeit], erscheinen mehr Leads zum Termin.",
  // Ole 20.12.2026 (lib/experimente.ts erinnerung_angebot, Texte lib/termin-zusage.ts): a ist der neue Standard, b die Gegenprobe
  erinnerung_angebot:
    "Nennen Vortags- und 1-Stunden-Erinnerung das Angebot, das der Berater mit den Angaben des Leads vorbereitet (das, was der Lead eigentlich will), erscheinen mehr Leads als mit der bisherigen Erinnerung an „den Termin“.",
  // Ole 20.12.2026 (lib/experimente.ts termin_morgen, lib/whatsapp/reminders.ts runMorgenNachricht): b = keine Nachricht
  termin_morgen:
    "Eine kurze, persönliche Nachricht des Beraters am Morgen des Termins („Bis später um 11 Uhr, ich freue mich auf unser Gespräch“) macht aus dem Termin eine Verabredung mit einem Menschen: Es erscheinen mehr Leads als ohne diese Nachricht.",
  // Ole 28.12.2026 (lib/experimente.ts mitentscheider_hinweis, Texte lib/whatsapp/gespraech.ts mitentscheiderSatz)
  mitentscheider_hinweis:
    "Nennt der Hinweis zum Mitentscheider den eigenen Nutzen (gleich gemeinsam entscheiden, kein zweiter Termin) statt einer Bitte, wirkt er weniger wie eine Auflage: Weniger Leads verschieben, weil der Partner nicht kann, und mehr erscheinen.",
  // Ole 26.11.2026 (lib/experimente.ts wa_weiter_knopf, Block src/app/book/[slug]/wa-weiter.tsx)
  wa_weiter_knopf:
    "Sieht der Knopf aus wie WhatsApp, nennt er die Aufgabe mit Zeitaufwand („Jetzt Fragen beantworten (1 Minute)“) und steht er mit einem fast fertigen Fortschritt direkt unter der Terminkarte im ersten Bildschirm, klicken mehr Leads nach der Buchung weiter auf WhatsApp.",
};
