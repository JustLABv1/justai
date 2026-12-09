# Agenten

Agenten sind KI-Assistenten mit eigenen Anweisungen, Modellen und Tools. Sie
erledigen Aufgaben selbstständig, auch mehrschrittig und nach Zeitplan. Der
Bereich **Agenten** hat vier Reiter.

## Aufgaben

Unter **Aufgaben** gibst du einem Agenten einen Auftrag:

1. **Aufgabe beschreiben**, z. B. „Recherchiere die Positionen der Fraktionen
   zum Heizungsgesetz und erstelle eine Übersicht als PDF“.
2. Wähle den Agenten.
3. Starte die Aufgabe.

Der Lauf erscheint Schritt für Schritt, sobald er beginnt. Du siehst, welche
Tools der Agent aufruft und welche Zwischenergebnisse entstehen. Erstellte
Dateien findest du unter **Ergebnisdateien**: Du kannst sie herunterladen oder
mit **Im Wissen speichern** in einen Ordner im Speicher legen.

## Freigaben

Will ein Agent eine Aktion ausführen, die eine Bestätigung braucht (etwa ein
Tool, das Daten verändert), erscheint sie unter **Freigaben**. Prüfe die
Details und wähle **Freigeben** oder **Ablehnen**. Der Lauf setzt danach fort
oder endet. Unbeantwortete Freigaben laufen nach einiger Zeit ab.

## Routinen

Routinen sind Abläufe aus einem oder mehreren Agenten-Schritten, die du selbst
oder nach Zeitplan startest – zum Beispiel ein täglicher Pressespiegel um 7 Uhr.

- Mit **Neue Routine** beginnst du leer oder mit einer fertigen Vorlage.
- Jeder Schritt hat ein **Ausgabeformat** (PDF, Markdown, Text, JSON, CSV oder
  HTML). Das Ergebnis wird als Datei des Laufs gespeichert.
- Ein Zeitplan startet die Routine automatisch. Über Benachrichtigungen (Browser,
  E-Mail oder Webhooks wie Telegram, siehe [Profil](/help/user/profile)) erfährst du, wenn
  ein Lauf fertig ist oder eine Freigabe braucht.
- Unter **Letzte Läufe** siehst du Ergebnisse und Fehler.

## Agenten

Hier findest du alle Agenten, die du nutzen darfst, und legst eigene an:

- **Eigener Agent** (läuft in JustAI mit deinen Modellen, Erinnerungen und
  Tools): Vergib Name, Beschreibung und Anweisungen, wähle Modell und Tools
  (MCP-Server) und lege fest, wer den Agenten nutzen darf. Im Reiter **Testen**
  probierst du ihn aus, bevor du eine Version speicherst.
- **Externer A2A-Agent**: Ein Agent, der auf einem anderen System läuft und über
  das A2A-Protokoll angebunden ist.
- **Vorlagen**: Fertige Agenten als Ausgangspunkt, die du vor dem Speichern
  anpasst.

Agenten kannst du auch im [Chat](/help/user/chat) auswählen und dich direkt mit ihnen
unterhalten.
