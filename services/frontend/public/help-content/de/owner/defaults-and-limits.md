# Standards, Nutzung und Limits

Chat-Standards und Analysen findest du unter **Workspace-Einstellungen →
Workspace-Verwaltung**, die Token-Limits unter **Workspace-Einstellungen →
Mitglieder**. Ändern können sie Inhaber und Administratoren.

## Standardeinstellungen für neue Chats

Unter **Standardeinstellungen für neue Chats** legst du fest, womit eine neue
Unterhaltung startet:

- **Standard-Chat-Endpunkt** – das Modell, das neue Chats verwenden. Mit
  **Routing-Reihenfolge verwenden** wählt JustAI den Endpunkt, der als Standard
  markiert ist (siehe **Als Standard festlegen** unter
  [KI-Modelle](/help/owner/models-and-tools#maintain-endpoints)).
- **Standard-MCP-Server** – Tools, die jeder neuen Unterhaltung automatisch
  angehängt werden.

Speichere mit **Standardeinstellungen speichern**. Bestehende Unterhaltungen bleiben
unverändert, und Mitglieder können im Chat jederzeit ein anderes Modell wählen.

## Analysen

Der Bereich **Analysen** zeigt für 7, 30 oder 90 Tage bzw. ein Jahr:
Anfragen, Erfolgsquote, durchschnittliche Latenz, Tool-Aufrufe und Fehler –
aufgeschlüsselt nach Endpunkt, Modell und Tool. So erkennst du, welche Modelle
genutzt werden und wo es hakt.

## Nutzung und Token-Limits {#limits}

Im Abschnitt **Nutzung und Limits** unter **Mitglieder** siehst du den Token-Verbrauch jedes Mitglieds im
laufenden Monat. Gezählt wird pro Kalendermonat (UTC) anhand der Token, die der
KI-Anbieter für jeden Chat-Lauf meldet.

- **Standard-Monatslimit pro Mitglied** – gilt für alle ohne eigenes Limit.
  Leer oder `0` bedeutet kein Limit.
- **Eigenes Limit** – am einzelnen Mitglied mit **Limit festlegen**; damit
  hebst du das Limit für eine Person auch auf oder setzt ein höheres.

Ist das Limit erreicht, kann das Mitglied bis zum Monatsende keine neuen
Chat-Nachrichten senden und sieht **Monatliches Nutzungslimit erreicht**. Das
Limit gilt für den Chat; Transkriptionen werden dadurch nicht gestoppt.

## Team-Vorlagen für Zusammenfassungen

Jeder Workspace hat einen eigenen Katalog von Zusammenfassungsvorlagen (siehe
[Mit Transkripten arbeiten](/help/user/transcripts#summary-templates)). Alle
Mitglieder können Vorlagen anlegen; Inhaber und Administratoren können zusätzlich
die Vorlagen anderer bearbeiten und löschen. Lege für wiederkehrende Formate –
etwa „Plenardebatte“ oder „Projektbesprechung“ – gemeinsame Vorlagen an, damit
Zusammenfassungen im Team einheitlich aussehen.
