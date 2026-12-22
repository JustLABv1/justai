# Chat

Im Chat unterhältst du dich mit KI-Modellen. Der Chat kann Dateien lesen, in
deinem Wissen suchen, Tools verwenden, Code ausführen, Bilder erzeugen und
Dateien erstellen.

## Modell wählen

Über die Modellauswahl im Eingabefeld wählst du Endpunkt und Modell. Zu jedem
Modell siehst du, ob es Bilder versteht (Vision), Tools nutzen kann oder
Reasoning unterstützt. Ohne eigene Wahl verwendet JustAI den Standard deines
Workspaces. Häufig genutzte Modelle kannst du als Favoriten markieren.

Statt eines Modells kannst du auch einen **Agenten** auswählen; dann beantwortet
er deine Nachrichten mit seinen Anweisungen und Tools (siehe
[Agenten](/help/user/agents)).

## Kontext anhängen

- **Datei anhängen:** Über **Datei anhängen** im Eingabefeld oder per Drag & Drop. Text, PDFs,
  Office-Dokumente und Bilder (bei Modellen mit Vision).
- **Mit `@` erwähnen:** Tippe `@`, um Dateien aus dem Speicher, Notizen,
  Transkriptionssitzungen, Wissensquellen oder MCP-Server an die Unterhaltung
  zu hängen oder ein verbundenes Git-Repository auszuwählen, in das der Chat
  schauen soll (siehe [Git-Repositorys](/help/user/git)).
- **Im Web suchen:** Über **Im Web suchen** suchst du im Web oder öffnest eine
  Adresse und hängst Treffer oder Seiten an den Chat.
- **Tiefer Kontext:** Durchsucht bei angehängten Repositories bzw. großen
  Quellen eine breitere Auswahl an Passagen, damit JustAI Zusammenhänge über
  mehrere Dateien hinweg herstellen kann.

Antworten mit Wissensquellen zeigen ihre **Quellen**, damit du die Aussagen
prüfen kannst.

## Tools und Freigaben {#tools}

Hat dein Workspace MCP-Server (Tools wie Ticketsysteme, Kalender oder Smart
Home) eingerichtet, kann das Modell sie verwenden. Standardmäßig fragt JustAI
vor jedem Tool-Aufruf nach: Die Karte **Freigabe erforderlich** zeigt, welches
Tool mit welchen Daten aufgerufen werden soll. Du gibst frei oder lehnst ab. Nur
ausdrücklich als lesend markierte Tools vertrauenswürdiger Server laufen ohne
Rückfrage.

Manche Tools sind „automatisch verfügbar“: JustAI bietet dann passend zu
deiner Frage bis zu acht relevante Tools an, ohne dass du den Server anhängen
musst. Solche Aufrufe brauchen immer deine Freigabe.

## Weitere Möglichkeiten

- **Code ausführen:** Das Modell kann Code in einer isolierten Sandbox
  ausführen, z. B. für Berechnungen oder Diagramme.
- **Dateien erstellen:** Das Modell kann Dokumente erstellen, die du
  herunterlädst oder mit **Im Wissen speichern** ablegst.
- **Vorlagen ausfüllen:** „Fülle meine Vorlage Reisekosten mit diesen Belegen
  aus“ – siehe [Speicher, Wissen und Vorlagen](/help/user/storage-and-templates).
- **Bildstudio:** Erzeuge ein Bild aus einer Beschreibung oder lade eines hoch
  und lass es gezielt bearbeiten (benötigt einen Bild-Endpunkt).
- **Spracheingabe:** Sprich mit JustAI in Echtzeit; Antworten lassen sich mit
  **Antwort vorlesen** auch vorlesen.
- **Transkripte und Bundestag:** Der Chat kann deine Transkripte lesen und – wenn
  das Modul aktiv ist – Bundestagsdebatten suchen, Sitzungen öffnen und
  Aufnahmen planen (siehe [Bundestag](/help/user/bundestag#chat)).

## Denktiefe und Gedankengang {#thinking}

Über **+ → Denktiefe** wählst du, wie lange das Modell nachdenkt:
**Automatisch**, **Schnell** oder **Gründlich**. Die Wahl gilt, bis du sie
änderst oder den Chat verlässt. Kann ein Modell das nicht, bleibt die
Einstellung ohne Wirkung; bei Anbietern ohne diese Funktion ist der Eintrag
ausgegraut.

Liefert das Modell seinen **Gedankengang** mit, siehst du ihn live über der
Antwort. Danach klappt er zu; ein Klick öffnet ihn wieder.

## Lange Unterhaltungen {#long-chats}

Wird ein Chat lang, fasst JustAI die älteren Nachrichten für das Modell
zusammen und weist im Chat darauf hin. Dein Chat selbst bleibt vollständig.
Einzelheiten können in der Zusammenfassung fehlen; wiederhole wichtige Angaben
im Zweifel.

## Temporärer Chat {#temporary}

Schalte in einem neuen Chat **+ → Temporärer Chat** ein, bevor du die erste
Nachricht schreibst oder etwas anhängst. Der Chat erscheint nicht im Verlauf,
nutzt keine Erinnerungen und legt keine an. Sobald du ihn verlässt, wird er
gelöscht, samt der nur dort hochgeladenen Dateien. Schließt du stattdessen den
Browser, löscht ihn der Server etwa einen Tag nach der letzten Nachricht.
Dateien, die das Modell erstellt hat, bleiben unter deinen Dateien.

## Nachrichten bearbeiten und bewerten

An jeder Nachricht kannst du kopieren, eine eigene Nachricht bearbeiten, eine
Antwort neu erzeugen lassen und sie als gut oder schlecht bewerten.

## Unterhaltungen verwalten

Unterhaltungen erscheinen links im Verlauf. Über ihr Menü kannst du sie
umbenennen, teilen, archivieren, löschen oder als Markdown oder PDF
exportieren. Den offenen Chat exportierst du auch über **+ → Chat exportieren**.
Die Datei enthält Fragen, Antworten, Canvas-Texte und Quellen. Mit **Neue Unterhaltung** beginnst
du von vorn.

## Erinnerungen

JustAI kann sich Dinge über Unterhaltungen hinweg merken, etwa deine Rolle oder
bevorzugte Formate. Unter **Speicher → Erinnerungen** siehst, bearbeitest,
deaktivierst und löschst du sie oder legst selbst welche an.

## Token-Limit

Hat dein Workspace ein monatliches Token-Limit, siehst du deinen Verbrauch unter
**Profil → Nutzung**. Ist das Limit erreicht, meldet der Chat **Monatliches
Nutzungslimit erreicht**; dann hilft dir dein Workspace-Inhaber weiter.
