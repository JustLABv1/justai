# Überblick für die Plattformverwaltung

Dieser Abschnitt richtet sich an **Plattformadministratoren**. Die Verwaltung
öffnest du über **Plattformverwaltung** unten in der linken Leiste.

Installation, Server-Konfiguration und Betrieb (Deployment, Umgebungsvariablen,
Stream-Relay, pyannote, Skalierung) sind im
[Installationshandbuch auf GitHub](https://github.com/JustLABv1/justai/blob/main/docs/guide/README.md) (Englisch)
beschrieben.

## Aufbau der Plattformverwaltung {#structure}

| Gruppe | Seiten | Hilfe |
| --- | --- | --- |
| **Überwachung** | Übersicht, Zustand, Analysen, Prüfprotokoll | [Überwachung und Backup](/help/admin/monitoring-and-backup) |
| **Personen & Zugriff** | Benutzer, Workspaces, Authentifizierung | [Benutzer und Workspaces](/help/admin/users-and-workspaces), [Anmeldung und E-Mail](/help/admin/sign-in-and-email) |
| **KI & Integrationen** | Endpunkte, MCP | [KI-Modelle und Integrationen](/help/admin/models-and-integrations) |
| **Plattform** | Plattformsteuerung, E-Mail, Ankündigungen, Speicher, Backup | [Plattformsteuerung](/help/admin/platform-controls), [Überwachung und Backup](/help/admin/monitoring-and-backup) |

Transkriptions-Worker, Sprechertrennung und Bundestag-Streams behandelt
[Transkription betreiben](/help/admin/transcription-operations).

Als Plattformadministrator hast du außerdem in jedem Workspace dieselben Rechte
wie dessen Inhaber (siehe [Überblick für Workspace-Inhaber](/help/owner/overview)).

## Rollen und Rechte {#roles}

| Aufgabe | Mitglied | Workspace-Administrator | Workspace-Inhaber | Plattformadministrator |
| --- | :---: | :---: | :---: | :---: |
| Chatten, transkribieren, Wissen und Vorlagen nutzen | ✓ | ✓ | ✓ | ✓ |
| Persönliche Endpunkte und MCP-Server („Nur ich“) anlegen | ✓ | ✓ | ✓ | ✓ |
| Workspace-Endpunkte und -MCP-Server verwalten | – | ✓ | ✓ | ✓ |
| Mitglieder hinzufügen, Rollen ändern, entfernen | – | ✓ ¹ | ✓ | ✓ |
| Chat-Standards, Analysen und Token-Limits des Workspaces | – | ✓ | ✓ | ✓ |
| Inhaberschaft übertragen, Workspace archivieren oder löschen | – | – | ✓ | ✓ |
| Globale Endpunkte, Anmeldung, Module, Backup, Benutzerverwaltung | – | – | – | ✓ |

¹ Workspace-Administratoren können nur Mitglieder verwalten, keine anderen
Administratoren oder den Inhaber.

## Checkliste nach der Installation {#checklist}

1. Den Setup-Assistenten abschließen (erster Workspace, optional OIDC, erster
   KI-Endpunkt, E-Mail und Dienste). Für das erste Administratorkonto braucht
   es den Setup-Code aus dem Backend-Log.
2. Anmeldung festlegen: OIDC-Anbieter einrichten, Registrierung und
   Passwortanmeldung passend einschränken. Den lokalen Administrator als
   Notfallzugang behalten.
3. Ausgehende E-Mails einrichten und testen.
4. Globale Endpunkte anlegen: Chat, Transkription, ggf. Sprechertrennung,
   Embeddings, Bilder. Globalen Standard-Chat-Endpunkt setzen.
5. In der Plattformsteuerung nicht benötigte Funktionen abschalten und
   optionale Module (z. B. Bundestag) einschalten.
6. Regelmäßige Backups einrichten und eine Wiederherstellung testen.
