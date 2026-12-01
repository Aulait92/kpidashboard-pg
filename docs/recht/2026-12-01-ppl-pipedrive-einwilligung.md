# Einwilligung bei Pay-per-Lead Katze (Pipedrive Marco Rutsch, CL Capital Living), 01.12.2026

Interne Prüfung (keine Anwaltsfreigabe, Ole 18.11.2026). Nichts an Formular oder Texten geändert.

## Befund

- Formular (Meta, Seite „Pfotenschutz“): „Ich willige ein, dass ein spezialisierter Katzenversicherungs-Experte mich
  kontaktieren und mir meine persönlichen Angebote zeigen darf. Dafür dürfen meine Angaben an den Berater weitergegeben
  werden. (Jederzeit widerrufbar.)“
- Der Text nennt keinen Empfänger (weder Marco Rutsch noch CL Capital Living noch performancegrowth) und keinen Kanal
  (Telefon, E-Mail, WhatsApp). Es gibt keinen Verweis auf eine Partnerliste.
- Zum Vergleich: Die eigenen Funnels (lib/funnel) verweisen auf die öffentliche Partnerliste mit Firma, Ort und
  Registernummer aller Abnehmer (Auflage L2, docs/recht/pkv-funnel.md) und nennen die Kanäle (Auflage L3).
- Bei Meta-Formularen, die Kunden über die Software bekommen, gibt es keine Partnerliste; der Empfänger ist dort der
  Kunde selbst (Seite/Formular der Agentur). Für PPL aus unserem Formular wird der Empfänger erst bei der Verteilung
  bestimmt (Marco oder CL).

## Umsetzung in der App

- Der Wortlaut geht als Einwilligungsnachweis mit jedem Lead (Lead.consentData, Notiz am Pipedrive-Deal).
- WhatsApp: Kanäle werden nur gesetzt, wenn der Text sie nennt. Pfotenschutz nennt keinen, darum `waConsent = "nein"`:
  kein WhatsApp-Anschreiben durch unseren Assistenten (CL über den Kundenbereich). Pipedrive-Leads gehen nicht in den
  Kundenbereich, also schreibt die App sie nie an. Was Marco aus seinem CRM tut, liegt bei ihm.

## Offen für Ole

1. Reicht „ein spezialisierter Katzenversicherungs-Experte“ / „den Berater“ als Empfängerbezeichnung für die Weitergabe an
   Marco Rutsch bzw. CL Capital Living? Sonst: Empfänger oder Partnerliste im Formular nennen.
2. Kanal: „kontaktieren“ ohne Kanal. Telefonanruf (§ 7 Abs. 2 Nr. 1 UWG) und E-Mail brauchen eine Einwilligung, die den
   Kanal erkennen lässt; WhatsApp ist nicht genannt. Hinweis an Marco und CL, wie sie kontaktieren dürfen.
3. Bisher an CL zugeordnete Meta-Formulare mit Knopf-Einwilligung setzen `waConsent = "ja"`, auch wenn der Text WhatsApp
   nicht nennt (lib/einwilligung-knopf-server.ts, lib/lead-intake.ts). Falls das Pfotenschutz-Formular bisher so an CL
   lief, wurden diese Leads per WhatsApp angeschrieben. Prüfen, ob das so bleiben soll.
