# Sign-in and e-mail

## Sign-in methods

Which sign-in methods exist is set in the [platform
controls](/help/admin/platform-controls) under **Access & registration**:

| Switch | Effect |
| --- | --- |
| **Login** | Existing users may sign in. Turning it off locks everyone out – only for exceptional cases. |
| **Local password auth** | Sign-in and account creation with a password. |
| **Signup** | New accounts by password or on first OIDC sign-in. |

A typical setup with single sign-on: **Signup** on (so accounts are created on
first OIDC sign-in), **Local password auth** on, but used only by the emergency
administrator.

## OIDC identity providers (single sign-on)

**Platform admin → Authentication → Add identity provider**:

1. **Display name** (shown on the sign-in button, for example "Company SSO") and
   **Slug**.
2. The provider's **Issuer URL** (Keycloak, Entra ID, Authentik, Google …).
3. **Client ID** and **Client secret** from the app registration at the provider.
   The secret is stored encrypted; leave it blank when editing to keep it.
4. **Redirect URL** – register exactly this address as redirect URI at the
   identity provider. The default is
   `https://<your-address>/api/v1/auth/oidc/callback`.
5. **Scopes**, usually `openid profile email`.
6. **Provider enabled** – shows the provider on the sign-in page.

**Test connection** checks the configuration. Several providers are possible.

## Outgoing e-mail

JustAI sends e-mail for notifications – for example when a shared transcript or a
Bundestag topic is finished or an agent needs an approval.

**Platform admin → E-mail**:

1. Turn on **Send e-mail**.
2. **SMTP server**, **Port**, **Encryption** (STARTTLS, TLS or none),
   **Username**, **Password** and **Sender** (for example
   `JustAI <justai@example.org>`).
3. **Public address** – the address links in e-mails point to. If
   `JUSTAI_PUBLIC_URL` is set, it is taken from there.
4. Check it with **Send test e-mail** to your own address.

If SMTP values are set in the server configuration (`smtp.*` or
`JUSTAI_SMTP_*`), they take precedence and the page is read-only.
