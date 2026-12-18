# Überwachung und Backup

## Überwachung

| Seite | Inhalt |
| --- | --- |
| **Übersicht** | Kennzahlen der Instanz auf einen Blick. |
| **Zustand** | **Dienstzustand** von Datenbank, Anbietern und Agenten (*Betriebsbereit*, *Beeinträchtigt*, *Nicht verfügbar*), **Hintergrund-Worker** mit letztem Heartbeat und **Transkriptions-Worker** mit Auslastung und Warteschlange. |
| **Analysen** | Nutzung über alle Workspaces: Anfragen, Erfolgsquote, Latenz, Token, Tool-Aufrufe, nach Workspace, Endpunkt und Modell filterbar. |
| **Prüfprotokoll** | Aufgezeichnete Plattformaktionen mit Details der Anfrage, durchsuchbar und filterbar nach Aktion, Ressourcentyp und handelnder Person. |

Prüfe **Zustand**, wenn Benutzer über hängende Transkriptionen oder
Agenten-Läufe berichten: Ein Worker ohne aktuellen Heartbeat oder eine volle
Warteschlange zeigt die Ursache meist direkt.

## Speicher

**Plattformverwaltung → Speicher** zeigt, was Platz belegt: Aufnahmen, Videos
und temporäre Dateien, die Datenbank nach Bereichen, die Workspaces mit den
meisten Dateien und bei einem lokalen Verzeichnis den freien Platz auf dem
Datenträger. Die Prüfung wiederholt sich täglich; **Jetzt prüfen** startet sie
sofort.

**Dateien ohne Transkription** bleiben übrig, wenn eine Transkription, ein
Benutzer oder ein Workspace gelöscht wurde, die Dateien aber nicht.
**Aufräumen** löscht sie endgültig. JustAI macht das nie von selbst und lässt
unberührt:

- Dateien der letzten 24 Stunden, da sie noch in Gebrauch sein können,
- Dateien, die es nicht angelegt hat (*Nicht von JustAI angelegt*).

**Vor dem Aufräumen:** Nutzt eine andere JustAI-Installation denselben Bucket
oder dasselbe Verzeichnis, sehen auch deren Dateien hier wie Reste aus. Räume
dann nicht auf.

## Backup

Unter **Plattformverwaltung → Backup** sicherst du die gesamte Instanz als ein
ZIP-Archiv.

1. Optional **Gespeicherte Dateien einschließen** (Aufnahmen und hochgeladene
   Videos) abwählen, wenn Speicherverzeichnis bzw. S3-Bucket anderweitig
   gesichert werden.
2. **Backup erstellen** und **Backup herunterladen**.

Nicht enthalten sind Anmeldesitzungen, Einmal-Token und Worker-Heartbeats.

**Encryption Key:** API-Schlüssel, MCP-Geheimnisse und Aufnahmeschlüssel bleiben
im Backup verschlüsselt. Lesbar sind sie nur auf einer Instanz mit demselben
`JUSTAI_ENCRYPTION_KEY`. Bewahre den Schlüssel getrennt vom Backup auf.

## Wiederherstellung

Eine Wiederherstellung **ersetzt alle Daten** der Instanz und meldet alle ab.

1. Live-Transkriptionen und Agenten-Läufe beenden.
2. **Backup wiederherstellen** → Archiv hochladen. Der Upload lässt sich
   pausieren und nach Abbruch fortsetzen.
3. JustAI prüft das Archiv und zeigt Inhalt, Version und Warnungen. Bis hier ist
   nichts verändert.
4. Zur Bestätigung `RESTORE` tippen und starten.
5. Backend neu starten und mit einem Konto aus dem Backup anmelden.

Backups derselben oder einer älteren Version lassen sich einspielen, Backups
einer neueren Version nicht. Für große Archive `JUSTAI_BACKUP_STAGING_PATH` auf
ein Volume mit genug Platz legen.

Alle Details: [Backup und Wiederherstellung](https://github.com/JustLABv1/justai/blob/main/docs/guide/backup-restore.md) (Englisch).
