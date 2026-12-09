# Plattformsteuerung

Unter **Plattformverwaltung → Plattformsteuerung** schaltest du Funktionen für
die ganze Instanz ein und aus. Änderungen werden sofort gespeichert und gelten
für alle Workspaces.

## Funktionen

| Gruppe | Schalter | Wirkung |
| --- | --- | --- |
| **Zugang & Registrierung** | Anmeldung, Passwortanmeldung, Registrierung | siehe [Anmeldung und E-Mail](/help/admin/sign-in-and-email) |
| **KI & Verarbeitung** | **KI-Chat** | Modellanfragen und Text-Chat |
| | **Agenten** | Agenten-Läufe, Delegation, geplante Routinen |
| | **Spracheingabe** | Echtzeit-Sprachmodus und Sprachausgabe |
| | **Transkription** | Räume, Aufnahme und Verarbeitung (Live, Video, Bundestag) |
| **Tools & Inhalte** | **MCP** | Ermitteln, Anhängen und Ausführen von MCP-Tools |
| | **Wissen** | Hochladen, Indexieren und Durchsuchen von Quellen |
| | **Anhänge** | Datei-, URL- und Textanhänge im Chat |

Abgeschaltete Funktionen verschwinden aus der Oberfläche bzw. werden mit einem
Hinweis abgelehnt. Inhalte werden dabei nicht gelöscht.

## Optionale Module

Diese Module sind für bestimmte Einsatzzwecke gedacht und standardmäßig aus.

### Bundestag {#bundestag}

Schaltet den Bereich **Bundestag** frei: vergangene Sitzungen aus den amtlichen
Plenarprotokollen, Debattensuche, Abgleich aufgezeichneter Sitzungen mit ihren
Protokollen, Themen-Abos und die Bundestag-Tools im Chat. Solange das Modul an
ist, ruft JustAI öffentliche Daten von bundestag.de ab (Sitzungsplan, Ablaufplan
der Sitzungswoche, Plenarprotokolle).

Voraussetzungen und Empfehlungen:

- **Transkription** muss eingeschaltet sein, und die Benutzer brauchen einen
  Transkriptions-Endpunkt.
- Das Backend braucht ausgehenden Zugriff auf bundestag.de.
- Für die Aufnahme von Livestreams aus einem abgeschotteten Netz richtest du ein
  Stream-Relay mit Bundestag-Kanälen ein, siehe
  [Transkription und Bundestag](/help/admin/transcription-operations#bundestag-streams).

Das Ausschalten blendet den Bereich aus; aufgezeichnete Sitzungen bleiben als
Live-Sitzungen erhalten.

### ChatGPT-Abo

Erlaubt Benutzern, ihr eigenes ChatGPT-Abo über „Sign in with ChatGPT“ als
persönlichen Endpunkt zu verbinden, statt einen API-Schlüssel zu nutzen. Die
Nutzung zählt gegen das Kontingent ihres Abos. Diese Endpunkte unterstützen Chat,
Bilder und Tool-Aufrufe, aber keine Transkription, Sprachausgabe oder
Embeddings. Ausschalten stoppt alle ChatGPT-Endpunkte, ohne sie zu löschen.

### API-Zugang {#api}

Erlaubt Benutzern, unter **Profil → API** persönliche API-Tokens zu erstellen
und JustAI über die OpenAI-kompatible API unter `/api/v1/openai` aus Skripten
und Tools zu nutzen. Jedes Token gehört zu einem Workspace; es gelten dessen
Endpunkte, Standardmodell und Nutzungslimits, und jede Anfrage erscheint in der
Nutzungsstatistik. Tool-Aufrufe sind über die API nicht möglich, und
ChatGPT-Abo-Endpunkte werden dort nicht angeboten. Erstellen und Widerrufen von
Tokens steht im Audit-Log. **Sitzungen widerrufen** bei einem Benutzer widerruft
auch seine Tokens. Ausschalten stoppt alle Tokens, ohne sie zu
löschen.

Unter **Plattform-Admin → API-Tokens** siehst du alle Tokens der Plattform mit
Inhaber, Workspace, letzter Nutzung (inklusive Adresse) und den Anfragen,
Tokens und Fehlern der letzten 30 Tage, oben zusammengefasst für die ganze
Plattform. **Nutzung** zeigt zu einem Token Tagesverlauf, Modelle, Clients, das
Nutzungsprotokoll (jede Anfrage, auch abgelehnte; 180 Tage aufbewahrt) und den
Verlauf. Mit **Widerrufen** beendest du ein Token sofort, etwa wenn es
missbraucht wird; der Inhaber sieht, dass ein Admin es widerrufen hat. Der
Widerruf steht im Audit-Log. Details für Benutzer: [API-Zugang](/help/user/api).

## Wartungsmodus

Mit **Wartungsseite anzeigen** sehen alle Benutzer statt JustAI eine
Wartungsseite mit **Titel**, **Nachricht** und optionalen **Links** (z. B. zu
einer Statusseite). Die Vorschau zeigt, wie die Seite aussieht. Dieselbe Seite
erscheint, wenn jemand eine abgeschaltete Funktion aufruft.

## Ankündigungen

Unter **Plattformverwaltung → Ankündigungen** veröffentlichst du Hinweise für
alle Benutzer, etwa zu geplanten Wartungen oder neuen Funktionen. Jede
Ankündigung hat Nachricht und Darstellung, **Priorität**, einen optionalen
**Link**, einen Zeitraum (oder kein Ende) und kann **Ausblendbar** sein.
