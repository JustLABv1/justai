# KI-Modelle und Integrationen

## Globale Endpunkte

Unter **Plattformverwaltung → Endpunkte** pflegst du den Plattformkatalog:
Endpunkte mit der Sichtbarkeit **Global**, die alle Workspaces nutzen können.
Workspaces sehen sie als **Von Plattform verwaltet** und können sie nicht
ändern.

Das Anlegen funktioniert wie bei Workspace-Endpunkten (siehe
[KI-Modelle und Tools](/help/owner/models-and-tools)). Empfohlene
Grundausstattung:

| Zweck | Benötigt für |
| --- | --- |
| Chat-Modell | Chat, Agenten, Zusammenfassungen, Grammatikkorrektur, Themenerkennung |
| Transkriptionsmodell (z. B. Whisper-kompatibel oder Realtime) | Live-, Video- und Bundestag-Transkription |
| Sprechertrennung (pyannote) | „Sprecher trennen“ |
| Embedding-Modell | Semantische Suche im Wissen; ohne läuft die Suche nur über Stichwörter |
| Vision-Modell | Bildverständnis, Namen aus Videoeinblendungen |
| Bildmodell | Bildstudio |

API-Schlüssel und Zugangsdaten werden verschlüsselt im Backend gespeichert und
nie an den Browser gegeben.

### Plattform-Standards

Unter **Workspace-Einstellungen → Workspace-Verwaltung** siehst du als
Plattformadministrator zusätzlich **Plattform-Standardeinstellungen**. Dort legst
du den **Globalen Chat-Endpunkt** fest, den alle verwenden, solange ihr Workspace
keinen eigenen Standard setzt.

## Globale MCP-Server

Unter **Plattformverwaltung → MCP** richtest du MCP-Server ein, die allen
Workspaces zur Verfügung stehen. Es gelten dieselben Sicherheitsregeln wie in
Workspaces:

- MCP läuft nur ausgehend über HTTP.
- Jeder Tool-Aufruf braucht standardmäßig eine Freigabe.
- Ohne Rückfrage laufen nur ausdrücklich als lesend und nicht verändernd
  gekennzeichnete Tools auf Servern, denen du **Tools mit Lesezugriff
  vertrauen** gegeben hast.
- OAuth nutzt einen PKCE-Ablauf, der im Backend erzeugt wird. Die
  Callback-Adresse konfigurierst du mit `mcp_oauth_redirect_url`.

## Dienste

Unter **Plattformverwaltung → Dienste** verbindest du JustAI mit seinen
Hilfsdiensten: Adresse und Dienst-Token eintragen, einschalten, speichern und mit
**Verbindung testen** prüfen. Das Token wird verschlüsselt gespeichert und nicht
wieder angezeigt.

- **Code Runner:** Das Chat-Tool zum Ausführen von Python-Code nutzt einen
  isolierten Code-Runner-Dienst. Ohne ihn wird das Tool nicht angeboten.
  Einrichtung:
  [`services/code-runner`](https://github.com/JustLABv1/justai/blob/main/services/code-runner/README.md)
  bzw. das Compose-Overlay `compose.code-runner.yaml`.
- **Meeting-Bot:** Tritt Online-Meetings automatisch bei und schickt ihren Ton an
  die Live-Transkription.
- **Stream Relays:** Nehmen Livestreams und Bundestagsreden außerhalb deines Netzes
  auf. Mit **Relay hinzufügen** trägst du Name, HTTPS-Adresse und Token ein. Es
  können höchstens acht Relays gleichzeitig verwendet werden; Relays aus der
  Serverkonfiguration (`stream_relay`, `stream_relays`, `JUSTAI_STREAM_RELAY*`)
  zählen zuerst und werden nur angezeigt. Ein Relay mit derselben Adresse wie eines
  aus der Konfiguration wird ignoriert. Unter jedem Relay steht der Zustand seiner
  Quellen: **Bereit** (wird gerade nicht gebraucht), **Läuft**, **Instabil** (der Ton
  bricht ab, wiederholt sich oder fehlt teilweise) oder **Kein Ton**. Ältere Relays
  zeigen keinen Zustand, bis du sie aktualisierst.

Steht ein Dienst in der Serverkonfiguration (`code_runner` bzw.
`JUSTAI_CODE_RUNNER_*`, `JUSTAI_MEETING_BOT_*`), hat sie Vorrang. Die Seite zeigt
ihn dann nur an.

## URL-Abrufe

Beim Einlesen von URLs ins Wissen blockiert JustAI private und Loopback-Adressen.
Nur wenn interne Quellen ausdrücklich erlaubt sein sollen, setze
`allow_private_targets: true`.
