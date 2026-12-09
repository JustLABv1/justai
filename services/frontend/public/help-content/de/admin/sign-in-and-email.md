# Anmeldung und E-Mail

## Anmeldearten

Welche Anmeldewege es gibt, steuerst du in der
[Plattformsteuerung](/help/admin/platform-controls) unter **Zugang & Registrierung**:

| Schalter | Wirkung |
| --- | --- |
| **Anmeldung** | Bestehende Benutzer dürfen sich anmelden. Ausschalten sperrt alle aus – nur in Ausnahmefällen. |
| **Passwortanmeldung** | Anmeldung und Kontoerstellung mit Passwort. |
| **Registrierung** | Neue Konten per Passwort oder bei der ersten OIDC-Anmeldung. |

Typische Einstellung mit Single Sign-on: **Registrierung** an (damit Konten beim
ersten OIDC-Login entstehen), **Passwortanmeldung** an, aber nur für den
Notfall-Administrator genutzt.

## OIDC-Identitätsanbieter (Single Sign-on)

**Plattformverwaltung → Authentifizierung → Identitätsanbieter hinzufügen**:

1. **Anzeigename** (steht auf dem Anmeldeknopf, z. B. „Firmen-SSO“) und **Slug**.
2. **Issuer-URL** des Anbieters (Keycloak, Entra ID, Authentik, Google …).
3. **Client-ID** und **Client-Secret** aus der App-Registrierung beim Anbieter.
   Das Secret wird verschlüsselt gespeichert; beim Bearbeiten leer lassen, um es
   zu behalten.
4. **Weiterleitungs-URL** – trage genau diese Adresse beim Identitätsanbieter als
   Redirect-URI ein. Standard ist
   `https://<deine-adresse>/api/v1/auth/oidc/callback`.
5. **Berechtigungsbereiche** (Scopes), üblicherweise `openid profile email`.
6. **Anbieter aktiviert** – zeigt den Anbieter auf der Anmeldeseite.

Mit **Verbindung testen** prüfst du die Konfiguration. Mehrere Anbieter sind
möglich.

## Ausgehende E-Mails

JustAI verschickt E-Mails für Benachrichtigungen – z. B. wenn ein geteiltes
Transkript oder ein Bundestagsthema fertig ist oder ein Agent eine Freigabe
braucht.

**Plattformverwaltung → E-Mail**:

1. **E-Mails verschicken** einschalten.
2. **SMTP-Server**, **Port**, **Verschlüsselung** (STARTTLS, TLS oder keine),
   **Benutzername**, **Passwort** und **Absender** (z. B.
   `JustAI <justai@example.org>`).
3. **Öffentliche Adresse** – die Adresse, auf die Links in E-Mails zeigen. Ist
   `JUSTAI_PUBLIC_URL` gesetzt, wird sie von dort übernommen.
4. Mit **Test-E-Mail senden** an deine eigene Adresse prüfen.

Sind SMTP-Werte in der Server-Konfiguration (`smtp.*` bzw. `JUSTAI_SMTP_*`)
gesetzt, haben sie Vorrang und die Seite ist schreibgeschützt.
