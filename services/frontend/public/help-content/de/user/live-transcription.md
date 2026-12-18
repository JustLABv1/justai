# Live-Transkription

Eine Live-Sitzung ist ein Raum, in dem JustAI Audio in Echtzeit mitschreibt.
Das Audio kann aus deinem Mikrofon, einem Browser-Tab, einem Livestream oder
einem Meeting kommen. Für Bundestagssitzungen gibt es einen eigenen Ablauf, siehe
[Bundestag](/help/user/bundestag).

## Eine neue Live-Sitzung anlegen {#new-session}

Öffne **Live-Transkription** und klicke auf **Neue Live-Sitzung**. Der Assistent
fragt nacheinander:

### 1. Quelle – was willst du aufnehmen?

| Quelle | Geeignet für | Hinweise |
| --- | --- | --- |
| **Mikrofon** | Gespräche vor Ort, deine eigene Stimme | Der Browser fragt erst beim Start nach der Mikrofonfreigabe. Du kannst ein bestimmtes Mikrofon wählen. |
| **Browser-Tab oder System** | YouTube, TV-Livestreams, Webinare, ein anderer Tab | Der Browser öffnet seine Freigabeauswahl. Wähle den Tab und schalte **Audio teilen** ein. Der Tab muss offen bleiben. |
| **Livestream-Link** | Öffentliche Livestreams, Bundestag | JustAI nimmt auf dem Server auf; dein Browser kann geschlossen werden. Wähle eine Quelle aus dem Stream-Relay oder füge einen Link ein. |
| **Meeting-Bot** | Zoom, Google Meet, Microsoft Teams, Cisco Meeting Server | Je nach Einrichtung tritt ein JustAI-Bot dem Meeting als sichtbarer Gast bei, oder ein Adapter schickt das Audio. |

> YouTube-Seiten lassen sich nicht als Livestream-Link aufnehmen. Öffne das
> Video in einem Tab und verwende **Browser-Tab oder System**.

### 2. Stream (nur bei Livestream-Link)

Wähle eine Quelle des Stream-Relays oder füge unter **Eigener Link** eine
Webseite oder direkte Stream-Adresse ein. JustAI prüft den Link sofort.

### 3. Wann und was?

Bei Livestreams kannst du die Aufnahme planen:

- **Jetzt starten** – die Aufnahme beginnt sofort.
- **Eigenes Zeitfenster** – Start **Zur genauen Uhrzeit** oder **Sobald der
  Stream live geht**, Ende zu einer festen Zeit, wenn der Stream endet oder
  **Nach Stille beenden** (nach einer wählbaren Zahl Minuten ohne Sprache).
- **Bundestagssitzung** – folgt dem veröffentlichten Sitzungsplan, ganz oder
  nur für ausgewählte Themen (siehe [Bundestag](/help/user/bundestag)).

Zeiten gelten in der Zeitzone deines Browsers, im 24-Stunden-Format.

### 4. Optionen

- **Sitzungsname** und **Sprache** der Aufnahme.
- **Sprecher trennen** – kennzeichnet nach der Aufnahme, wer gesprochen hat.
  Dafür wird der Ton verschlüsselt gespeichert (standardmäßig 30 Tage).
- **Namen erkennen** – benennt die Sprecher anhand bekannter Stimmen aus der
  Sprecherbibliothek, des Gesagten und, bei TV-Streams, eingeblendeter Namen.
  Eindeutige Treffer stehen direkt im Transkript, unsichere bleiben Vorschläge.
  Über **Anpassen** wählst du die Sprecherbibliothek und was genutzt wird.
- **Grammatik korrigieren** – glättet nach der Aufnahme die Formulierungen. Das
  wortgetreue Transkript bleibt erhalten.
- **Mit dem Workspace teilen** – legt fest, wer das Transkript lesen kann.
- **Erweiterte Einstellungen** – Endpunkte und Modelle. Ohne Sprechertrennung
  kannst du hier **Quellaudio aufzeichnen** einschalten.

Ist eine Option ausgegraut, fehlt in deinem Workspace der passende Endpunkt
(z. B. „Kein Endpunkt für Sprechertrennung konfiguriert“).

Mit **Sitzung starten** (oder **Erstellen und planen** bei geplanten Aufnahmen)
legst du den Raum an.

## Während der Aufnahme

Das Transkript erscheint fortlaufend. Du kannst die Aufnahme pausieren und
beenden, weitere Quellen hinzufügen und Sprecher umbenennen. Eine Anzeige oben
zeigt, ob die Verbindung steht; kurze Abbrüche werden automatisch überbrückt.

### Andere mit ihrem Mikrofon beitreten lassen {#join}

Ein Raum kann Audio von mehreren Geräten aufnehmen, z. B. von Laptops in einem
Besprechungsraum.

1. Kopiere mit **Raumlink kopieren** den Link oder mit **Raumcode kopieren** den
   achtstelligen Code und gib ihn weiter.
2. Die andere Person öffnet den Link, gibt den **Raumcode** und einen
   **Mikrofonnamen** ein und klickt auf **Beitritt anfragen**.
3. Du bestätigst die Anfrage im Raum. Erst danach wird ihr Mikrofon
   verbunden; sie muss das Fenster offen lassen, solange sie spricht.

Mit **Neuer Code** machst du einen alten Code ungültig.

### Meeting-Bot {#meeting-bot}

Wählst du **Meeting-Bot** und eine Plattform, gibst du die Meeting-Adresse
bzw. **Meeting-ID** und gegebenenfalls einen Kenncode an. Mit **Bot tritt der
Besprechung automatisch bei** tritt JustAI als sichtbarer Gast bei und
transkribiert, was die anderen sagen. Nutze das nur mit Einverständnis der
Organisatorin oder des Organisators.

Für eigene Adapter erzeugt JustAI ein einmalig angezeigtes
**Übertragungstoken**. Bewahre es im Geheimnisspeicher des Adapters auf.

## Nach der Aufnahme {#after}

Wenn du die Aufnahme beendest, laufen die gewählten Nachbearbeitungsschritte:
Aufnahme sichern, Sprecher trennen, Grammatik korrigieren. Den Fortschritt
zeigt **Transkript-Nachbearbeitung**. Schlägt ein Schritt fehl, bleibt das
Transkript gespeichert; du kannst den Schritt mit **Schritt erneut versuchen**
wiederholen oder **Überspringen**.

Was du anschließend mit dem Transkript machen kannst, steht unter
[Mit Transkripten arbeiten](/help/user/transcripts).

## Übersicht deiner Sitzungen

Die Liste unter **Live-Transkription** lässt sich durchsuchen und nach
**Besprechungen** und **Livestreams** filtern. **Nur offene** blendet erledigte
Sitzungen aus; **Erfordert Aufmerksamkeit** zeigt Sitzungen mit Problemen. Mit
**Als erledigt markieren** hältst du die Liste aufgeräumt – auch für mehrere
Sitzungen auf einmal über **Auswählen**.
