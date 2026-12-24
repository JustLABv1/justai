# KI-Modelle und Tools

## KI-Modelle (Endpunkte) {#endpoints}

Ein Endpunkt verbindet JustAI mit einem KI-Dienst: OpenAI, Google Gemini,
Anthropic, Ollama, jedem OpenAI-kompatiblen Dienst (z. B. LiteLLM, vLLM, LM
Studio, OpenRouter) oder einem selbst betriebenen pyannote-Dienst zur
Sprechertrennung. Unter
**Workspace-Einstellungen → KI-Modelle** siehst du alle Endpunkte, die im
Workspace verfügbar sind – auch die globalen der Plattform (**Von Plattform
verwaltet**).

### Endpunkt hinzufügen

Klicke auf **Endpunkt hinzufügen**. Der Assistent hat drei Schritte:

1. **Anbieter** – Was verbindest du?
   - **Sprachmodell**: Chat, Vision, Embeddings, Bilder, Transkription und
     Sprachausgabe.
   - **Sprechertrennung**: ein Dienst, der in Transkripten Sprecher
     unterscheidet (z. B. der mitgelieferte pyannote-Dienst).
2. **Verbindung** – Anzeigename, Basis-URL (nur für Proxys oder regionale
   Adressen ändern), API-Schlüssel und **Wer darf ihn nutzen?**:
   - **Nur ich** – persönlicher Endpunkt für deine eigenen Chats.
   - **Workspace** – alle Mitglieder dieses Workspaces.
   - **Global (Plattformverwaltung)** – nur für Plattformadministratoren.

   Die Sichtbarkeit lässt sich später nicht mehr ändern.

3. **Modell & Speichern** – JustAI prüft die Verbindung und listet die
   verfügbaren Modelle. Wähle ein Modell und speichere.

API-Schlüssel werden verschlüsselt gespeichert und nie wieder angezeigt. Unter
**Erweiterte Einstellungen** findest du optionale Fähigkeiten, API-Pfad und
-Version sowie Laufzeitgrenzen.

### Maximale Ausgabetokens {#output-tokens}

Dieser Wert begrenzt, wie viel ein Modell pro Antwort schreiben darf. Er gilt
für alle Chat-Modelle des Endpunkts.

- **Zu niedrig**: Lange Antworten brechen mittendrin ab. Modelle, die erst
  nachdenken, liefern im schlimmsten Fall gar keinen Text, weil das Nachdenken
  mitzählt.
- **Zu hoch**: Der Anbieter lehnt Anfragen ab, wenn der Wert über dem Limit des
  Modells liegt.

Neben dem Feld stehen passende Vorschläge. Nennt der Anbieter das Limit des
Modells, berücksichtigt JustAI es dabei. Für die meisten Modelle sind 8.192
Tokens ein guter Startwert. Ein höherer Wert kostet für sich genommen nichts:
Abgerechnet wird, was das Modell tatsächlich schreibt. Bei einem ChatGPT-Abo
gibt es das Feld nicht, dort legt ChatGPT das Limit fest.

### Was ein Workspace typischerweise braucht

| Zweck            | Endpunkt                              | Wofür                                                    |
| ---------------- | ------------------------------------- | -------------------------------------------------------- |
| Chat             | Sprachmodell mit Chat-Modell          | Chat, Agenten, Zusammenfassungen, Grammatikkorrektur     |
| Transkription    | Sprachmodell mit Transkriptionsmodell | Live- und Video-Transkription, Bundestag                 |
| Sprechertrennung | Sprechertrennung                      | „Sprecher trennen“ in Transkripten                       |
| Embeddings       | Sprachmodell mit Embedding-Modell     | Semantische Suche im Wissen (ohne: reine Stichwortsuche) |
| Bilder           | Sprachmodell mit Bildmodell           | Bildstudio                                               |

Was die Plattform bereits global bereitstellt, musst du nicht noch einmal
anlegen.

### Endpunkte pflegen {#maintain-endpoints}

Im Menü eines Endpunkts kannst du **Testen**, **Funktionen testen**,
**Als Standard festlegen**, **Bearbeiten** und **Entfernen**. Der Status zeigt
**Funktionsfähig**, **Prüfung fehlgeschlagen** oder **Nicht getestet**. Über die
Filter siehst du z. B. nur deaktivierte oder nur Workspace-Endpunkte.

## Tools & MCP {#mcp}

Über MCP-Server (Model Context Protocol) bekommen Chat und Agenten Zugriff auf
externe Systeme – Ticketsysteme, Wikis, Kalender, Home Assistant und vieles mehr.
JustAI verbindet sich nur ausgehend über HTTP.

### MCP-Server hinzufügen

1. **Workspace-Einstellungen → Tools & MCP → MCP-Server hinzufügen**.
2. Anzeigename, optional Logo, **Endpunkt-URL**.
3. **Authentifizierung**: **Keine Authentifizierung**, **Bearer-Token**,
   LiteLLM-API-Schlüssel oder OAuth. Bei OAuth lässt du das Token leer und
   klickst nach dem Speichern auf **Autorisieren**.
4. Sichtbarkeit wählen (persönlich, Workspace oder – nur Plattformverwaltung –
   Plattform).
5. Speichern, dann **Tools ermitteln** und **Verbindung testen**.

### Sicherheit und Freigaben

- Jeder Tool-Aufruf braucht standardmäßig eine ausdrückliche Freigabe der
  Person im Chat.
- Mit **Tools mit Lesezugriff vertrauen** dürfen Tools, die der Server
  ausdrücklich als lesend und nicht verändernd kennzeichnet, ohne Rückfrage
  laufen. Setze das nur bei Servern, denen du vertraust; mit **Vertrauen für
  Lesezugriff entfernen** nimmst du es zurück.
- Mit **Automatisch verfügbar machen** muss niemand den Server anhängen: JustAI
  bietet passend zur Frage bis zu acht relevante Tools an. Diese Aufrufe brauchen
  immer eine Freigabe. **Manuelles Anhängen erfordern** schaltet das wieder ab.
- **Deaktivieren** schaltet einen Server ab, ohne ihn zu löschen.
- Läuft eine OAuth-Verbindung bald ab, zeigt JustAI einen Hinweis; mit **OAuth
  erneut verbinden** erneuerst du sie.

Welche MCP-Server neue Unterhaltungen automatisch nutzen, legst du unter
[Standards, Nutzung und Limits](/help/owner/defaults-and-limits) fest.

## Git-Repositorys {#git}

Unter **Workspace-Einstellungen → Tools & Integrationen → Git** kann jede Person
ihr eigenes GitHub- oder GitLab-Konto verbinden (auch ein selbst gehostetes
GitLab). Owner und Admins können zusätzlich Lesezugriff auf ausgewählte
Repositorys mit dem ganzen Workspace teilen. Der Chat beantwortet dann Fragen zu
diesen Repositorys, ihren Issues, Pull/Merge Requests, Commits und ihrem Code.
Tippe im Chat **@**, um ein Repository auszuwählen.

- **Meine Git-Konten** gehören nur dir. Ein Token lässt sich auf ausgewählte
  Repositorys beschränken.
- **Mit dem Workspace geteilte** Verbindungen verwalten Owner und Admins.
  Mitglieder nutzen sie ohne eigenes Token und sehen das Token nie.
- Nimm ein möglichst eng gefasstes Token: ein GitHub Fine-grained Token für die
  betreffenden Repositorys oder ein GitLab Projekt- bzw. Gruppen-Zugriffstoken
  mit der Rolle Reporter und dem Bereich `read_api`.
- **Aus Token laden** zeigt, was das Token sehen kann; hake die Repositorys an,
  die du teilen willst. Über eine geteilte Verbindung sind nur diese lesbar, auch
  wenn das Token mehr sieht. JustAI prüft die Liste bei jeder Anfrage.
- **Nutzung** zeigt für die letzten 90 Tage, wer eine geteilte Verbindung mit
  welchem Tool und Repository genutzt hat.
- Kann sowohl dein eigenes Konto als auch eine geteilte Verbindung ein
  Repository lesen, wird dein eigenes Konto genutzt.
- Geteilte Verbindungen lesen nur. Wer den Chat Issues anlegen, kommentieren,
  committen oder Pull/Merge Requests öffnen lassen will, erlaubt Änderungen für
  sein eigenes Konto; jede Änderung braucht die Freigabe im Chat und wird im
  Audit-Log als `chat.git.change` festgehalten (siehe
  [Git-Repositorys](/help/user/git#changes)).
