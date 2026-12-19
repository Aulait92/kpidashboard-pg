# Meta App Review: public_profile (Advanced Access) für das WhatsApp-Verbinden

Stand 19.12.2026. Für Ole zum Selbst-Aufnehmen. 360dialog verlangt für Partner-Hosted Embedded Signup Advanced Access
für `public_profile` (docs.360dialog.com/partner/onboarding/partner-hosted-embedded-signup, „Requirements“).

## Vorher prüfen

- App „performancegrowth Messaging“ ist im Modus **Live** (nicht Entwicklung), Datenschutz-URL und Nutzungsbedingungen
  sind eingetragen (App-Einstellungen → Allgemeines), App-Symbol gesetzt, Unternehmensverifizierung erledigt.
- Facebook Login for Business → Einstellungen: Client OAuth, Web OAuth, HTTPS erzwingen, Embedded Browser OAuth,
  Strict Mode, Login mit JavaScript SDK an. Erlaubte Domains und gültige OAuth-Weiterleitungen:
  `https://app.performancegrowth.de`.
- Railway-Variablen gesetzt (siehe unten), Schalter im Admin für einen **Testkunden** auf „Meta-Fenster bei uns“
  (Kundenakte › WhatsApp › Verbindung zu 360dialog › „Weg zum Verbinden“).

## Bildschirmvideo (ca. 2 Minuten, Englisch-Untertitel oder kurze Texteinblendungen reichen)

1. Browser mit `https://app.performancegrowth.de/login`, Anmeldung mit dem Testzugang (siehe unten).
2. Einrichtung → Schritt „WhatsApp verbinden“ → „Eine neue Nummer oder Festnetz“ wählen.
3. Auf **„Mit Facebook verbinden“** klicken. Zeigen, dass sich das Meta-Fenster mit dem Namen der App öffnet.
4. Mit Facebook anmelden, Fenster durchklicken (Portfolio, WhatsApp-Konto, Nummer, Bestätigen). Für die Aufnahme
   genügt die Sandbox-Nummer aus App-Dashboard → WhatsApp → Quickstart → „Testing Integrations“.
5. Zurück in der App: „Fast geschafft“ bzw. „Verbunden“ zeigen.
6. Einblendung: „We use public_profile only to identify the business user who completes WhatsApp Embedded Signup.
   We do not store profile data.“

## Begründung im Formular (Vorschlag, Englisch)

> Our app lets insurance brokers connect their WhatsApp Business number to our software via WhatsApp Embedded Signup
> (Partner-hosted, with our Solution Partner 360dialog). public_profile is required by Facebook Login for Business to
> identify the user who completes the signup. We do not store or use profile data beyond the signup session.

## Testzugang für die Prüfer

- Eigenen Testkunden anlegen (Admin → Kunden → Testkunde), Login-E-Mail z. B. `meta-review@performancegrowth.de`,
  sicheres Passwort, Paket mit Software, Schalter „Meta-Fenster bei uns“.
- Zugang im Formular unter „Testanleitung“ eintragen (URL, E-Mail, Passwort, Schritte 1 bis 3 von oben).
- Nach der Freigabe: Passwort ändern bzw. Testkunden löschen.

## Umgebungsvariablen (Railway)

| Variable | Inhalt |
| --- | --- |
| `META_WA_APP_ID` | App-ID „performancegrowth Messaging“ |
| `META_WA_ES_CONFIG_ID` | Konfigurations-ID (Facebook Login for Business → Konfigurationen) |
| `META_WA_SOLUTION_ID` | Solution-ID der Multi-Partner-Lösung mit 360dialog |
| `META_WA_APP_SECRET` | optional, empfohlen: App-Geheimnis, prüft serverseitig, welches WhatsApp-Konto freigegeben wurde |
| `META_WA_GRAPH_VERSION` | optional, Standard `v25.0` |

Ohne die ersten drei bleibt alles beim Einladungs-Weg. Auch mit allen Variablen gilt der Einladungs-Weg, bis der
Standard unter Admin → Einstellungen → WhatsApp bzw. beim Kunden auf „Meta-Fenster bei uns“ steht.
