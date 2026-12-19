# ENTWURF: Datenweitergabe beim WhatsApp-Verbinden über das Meta-Fenster

Stand 19.12.2026. **Nur Entwurf, nicht in der Oberfläche.** Ole prüft zuerst (interne Rechtsprüfung, AGENTS.md
„Rechtliches mit Conversion-Blick“). Erst nach Freigabe durch einen Conversion-Texter/UX-Durchgang kürzen und an die
Stelle der Handlung setzen (z. B. ein Satz unter dem Knopf, Details hinter „Mehr“).

## Was technisch passiert (Grundlage für die Texte)

1. Der Vermittler tippt in der Einrichtung auf „Mit Facebook verbinden“. Erst dann bzw. beim Öffnen des Schritts lädt
   die Seite das Facebook-SDK von connect.facebook.net (Meta Platforms Ireland Ltd.). Dabei erhält Meta technische Daten
   des Browsers (IP-Adresse, Browserkennung, ggf. vorhandene Facebook-Cookies).
2. Im Fenster von Meta meldet sich der Vermittler bei Facebook an, wählt bzw. legt sein Unternehmensportfolio, ein
   WhatsApp-Konto und die Nummer an und gibt diese für unsere App „performancegrowth Messaging“ und unseren Partner
   360dialog (360dialog GmbH, Berlin) frei. Diese Angaben macht er direkt bei Meta.
3. Meta gibt unserer Seite die IDs zurück (WhatsApp-Konto, Nummer, Portfolio) und einen Einmal-Code. Wir tauschen den
   Code serverseitig gegen einen Zugangsschlüssel, prüfen damit nur, welches WhatsApp-Konto freigegeben wurde, und
   **speichern den Schlüssel nicht**.
4. Wir übergeben WhatsApp-Konto-ID und Nummer-ID an 360dialog. 360dialog registriert die Nummer, legt den Kanal an und
   gibt uns einen API-Schlüssel für den Versand (verschlüsselt gespeichert, wie beim bisherigen Weg).
5. Bei 360dialog legen wir dazu ein Kundenkonto auf den Namen des Vermittlers mit seiner Login-E-Mail an (ohne
   E-Mail an ihn). Gespeichert bei uns: WhatsApp-Konto-ID, Nummer-ID, Kanal-ID, Telefonnummer, Anzeigename.
6. Messpunkte im Protokoll (AuditLog, 1 Jahr): Start, Abbruch (mit Schritt und Fehlermeldung von Meta), Erfolg, Fehler.

## Textvorschlag Oberfläche (Sie-Form, ohne Gedankenstriche), Langfassung zur Prüfung

> Mit dem Verbinden geben Sie Ihre WhatsApp-Nummer für performancegrowth und unseren WhatsApp-Partner 360dialog frei.
> Dafür öffnet sich ein Fenster von Meta, in dem Sie sich mit Facebook anmelden. Meta erhält dabei die üblichen
> technischen Daten Ihres Browsers. Wir speichern nur die Kennungen Ihres WhatsApp-Kontos und Ihrer Nummer, keine
> Zugangsdaten zu Facebook. Mehr in unserer Datenschutzerklärung.

Kurzfassung (Vorschlag für unter den Knopf, nach Freigabe):

> Sie geben Ihre Nummer im Fenster von Meta für uns und 360dialog frei. Facebook-Zugangsdaten speichern wir nicht.

## Offene Punkte für die Prüfung

- Datenschutzerklärung für Vermittler (`src/lib/datenschutz-vermittler.ts`): Abschnitt Meta (Facebook-SDK, Embedded
  Signup) ergänzen; 360dialog steht schon drin. Rechtsgrundlage Art. 6 Abs. 1 lit. b DSGVO (Vertragserfüllung,
  der Vermittler startet das Verbinden selbst).
- Facebook-SDK erst nach Klick laden statt beim Öffnen des Schritts? Heute lädt es beim Öffnen des Schritts, damit das
  Fenster beim Klick sofort aufgeht (Browser blockieren Fenster nach Wartezeit). Alternative: zweistufig („Verbinden
  vorbereiten“, dann Fenster), kostet einen Klick.
- Drittlandtransfer Meta (USA): Data Privacy Framework, Meta ist zertifiziert. Hinweis wie beim Werbekonto-Zugriff.
- AVV mit 360dialog deckt den neuen Weg ab (gleiche Verarbeitung wie bei der Einladung)? Bitte bestätigen.
