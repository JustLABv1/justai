# Benutzer und Workspaces

## Benutzer

**Plattformverwaltung → Benutzer** zeigt alle Konten der Instanz. Du kannst
nach Name oder E-Mail suchen und nach Rolle filtern (**Standardzugriff** oder
**Plattformadministrator**).

In den Details eines Kontos siehst du seine Workspaces, den letzten Zugriff und
alle angemeldeten Geräte. Aktionen:

| Aktion | Wirkung |
| --- | --- |
| **Zum Administrator befördern** / **Administrator herabstufen** | Gibt oder entzieht Plattformadministrator-Rechte. |
| **Sitzungen widerrufen** | Meldet das Konto auf allen Geräten ab, z. B. bei Verdacht auf Missbrauch. Einzelne Geräte lassen sich auch gezielt abmelden. |
| **Benutzer löschen** | Löscht das Konto endgültig. Zur Bestätigung tippst du `DELETE`. |

Konten entstehen durch Registrierung mit Passwort oder bei der ersten Anmeldung
über OIDC – sofern **Registrierung** in der
[Plattformsteuerung](/help/admin/platform-controls) erlaubt ist. Workspace-Inhaber
können nur Personen hinzufügen, die bereits ein Konto haben.

> Halte mindestens zwei Plattformadministratoren vor, davon einen mit lokalem
> Passwort, damit du bei einem Ausfall des Identitätsanbieters nicht
> ausgesperrt bist.

## Workspaces

**Plattformverwaltung → Workspaces** (Workspace-Verzeichnis) listet alle
Workspaces mit Status **Aktiv**, **Gesperrt** oder **Archiviert**. Die Details
zeigen Mitglieder sowie die Anzahl an Unterhaltungen, Endpunkten, MCP-Servern,
Wissensquellen und Transkriptionen.

| Aktion | Wirkung |
| --- | --- |
| **Sperren** / **Entsperren** | Mitglieder können den Workspace vorübergehend nicht nutzen; Inhalte bleiben erhalten. |
| **Archivieren** / **Wiederherstellen** | Blendet den Workspace aus bzw. holt einen archivierten zurück. |
| **Inhaberschaft übertragen** | Setzt einen neuen Inhaber (per Benutzer-ID), z. B. wenn der bisherige das Unternehmen verlassen hat. |
| **Workspace löschen** | Löscht den Workspace und alle seine Daten endgültig. Zur Bestätigung tippst du seinen Namen. |
