# API-Zugang

Über die OpenAI-kompatible API nutzt du JustAI aus Skripten, IDE-Plugins und
Tools wie n8n, Continue oder Open WebUI, also aus allem, was die OpenAI-API
spricht. Anfragen laufen unter deinem Konto, nutzen die Modelle deines
Workspaces und zählen zu deinem monatlichen Nutzungslimit.

Der API-Zugang ist ein optionales Modul. Ist er nicht eingeschaltet, zeigt
**Profil → API** einen Hinweis; ein Plattform-Admin kann ihn unter
**Plattform-Admin → Steuerung → API-Zugang** aktivieren.

## Token erstellen {#tokens}

1. Öffne **Profil → API** und wähle **Token erstellen**.
2. Gib dem Token einen Namen, an dem du es später wiedererkennst, z. B. „n8n“.
3. Wähle, wann es abläuft: nach 30 Tagen, 90 Tagen, einem Jahr oder nie.
4. Kopiere das Token. Es wird **nur dieses eine Mal** angezeigt; JustAI speichert
   davon nur einen Fingerabdruck.

Ein Token gehört zu dem Workspace, der beim Erstellen aktiv ist. Für einen
anderen Workspace wechselst du zuerst dorthin und erstellst dort ein Token.

Behandle ein Token wie ein Passwort: Lege es im Zugangsdaten-Speicher deines
Tools oder in einem Passwort-Manager ab, nicht im Code oder in einem Chat.
Brauchst du es nicht mehr oder ist es in falsche Hände geraten, wähle
**Widerrufen**; es funktioniert dann sofort nicht mehr.

Ein Token hört außerdem auf zu funktionieren, wenn es abläuft, wenn du den
Workspace verlässt, wenn dein Konto gesperrt wird oder wenn ein Plattform-Admin
dich auf allen Geräten abmeldet.

## Nutzung und Protokoll {#usage}

In der Liste unter **Profil → API** siehst du zu jedem Token die Anfragen, Tokens
und Fehler der letzten 30 Tage. **Nutzung** öffnet die Details:

- **Anfragen, Tokens und Fehler** pro Tag
- **Modelle**, die das Token genutzt hat
- **Clients:** von welchen Adressen und mit welchen Programmen (z. B.
  `OpenAI/Python`, `n8n`) das Token benutzt wurde – so fällt auf, wenn es
  irgendwo auftaucht, wo es nicht hingehört
- **Nutzungsprotokoll:** jede Anfrage mit Zeit, Modell, Ergebnis, Tokens und
  Dauer, auch abgelehnte (z. B. wegen des Nutzungslimits). Einträge werden nach
  180 Tagen gelöscht.
- **Verlauf:** wann das Token erstellt und widerrufen wurde und ob du oder ein
  Plattform-Admin es widerrufen hat

Widerrufene Tokens bleiben 90 Tage unter **Widerrufene Tokens** sichtbar, damit
du ihre Nutzung noch nachvollziehen kannst. Plattform-Admins sehen dieselben
Angaben zu allen Tokens der Plattform.

## Verbinden {#connect}

Trage in deinem Tool zwei Werte ein:

- **Basis-URL:** die Adresse, die unter **Profil → API** steht, z. B.
  `https://justai.example.org/api/v1/openai`
- **API-Schlüssel:** dein Token (beginnt mit `jai_`)

Beispiel mit `curl`:

```bash
curl https://justai.example.org/api/v1/openai/chat/completions \
  -H "Authorization: Bearer $JUSTAI_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model": "default", "messages": [{"role": "user", "content": "Hallo!"}]}'
```

Beispiel mit dem OpenAI-SDK für Python:

```python
from openai import OpenAI

client = OpenAI(base_url="https://justai.example.org/api/v1/openai", api_key="jai_…")
answer = client.chat.completions.create(
    model="default",
    messages=[{"role": "user", "content": "Fasse diesen Text zusammen: …"}],
)
print(answer.choices[0].message.content)
```

## Modelle wählen {#models}

- `default` nutzt das Standardmodell deines Workspaces – dasselbe wie im Chat.
- `GET /models` listet alle Modelle, die du nutzen kannst, in der Form
  `<endpunkt>/<modell>`, z. B. `litellm/gpt-4o`.
- Ein Name ohne Endpunkt, z. B. `gpt-4o`, geht an den Standard-Endpunkt deines
  Workspaces.

## Was unterstützt wird

- `GET /models` und `GET /models/{id}`
- `POST /chat/completions` mit und ohne Streaming (`stream: true`), inklusive
  `stream_options.include_usage`
- System-, Benutzer- und Assistenten-Nachrichten; Bilder als Base64-Data-URL bei
  Modellen mit Vision
- `temperature` sowie `max_tokens` bzw. `max_completion_tokens` (nur nach unten;
  ein vom Admin gesetztes Limit des Endpunkts gilt weiter)

Nicht unterstützt sind Tool-Aufrufe (`tools`), mehrere Antworten (`n > 1`),
Embeddings und Bilder über externe Adressen. Solche Anfragen lehnt JustAI mit
einer klaren Fehlermeldung ab.

## Grenzen

- Pro Token sind höchstens 120 Anfragen pro Minute erlaubt.
- Du kannst bis zu 25 aktive Tokens haben.
- Ist dein monatliches Nutzungslimit erreicht, antwortet die API mit dem Fehler
  `usage_limit_reached` (HTTP 429), bis das Limit zurückgesetzt oder erhöht wird.
  Deinen Verbrauch siehst du unter **Profil → Nutzung**.
