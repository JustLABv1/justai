# Video-Transkription

Mit der Video-Transkription verwandelst du eine vorhandene Aufnahme in ein
durchsuchbares Transkript mit Sprechern und Zusammenfassung.

## Ein Video hochladen {#upload}

1. Öffne **Video-Transkription** und klicke auf **Neue Video-Transkription**.
2. Zieh dein Video in das Feld oder klicke zum Auswählen (MP4, MOV, MKV, WebM und
   weitere Formate).
3. Vergib einen Namen und wähle die Sprache.
4. Entscheide, ob JustAI **Sprecher trennen** und **Grammatik korrigieren**
   soll. Die Standardeinstellungen passen für die meisten Aufnahmen; unter
   **Erweiterte Einstellungen** wählst du Transkriptions-, Sprechertrennungs-
   und Grammatikmodell.
5. Klicke auf **Transkription starten**.

Der Upload lässt sich pausieren und fortsetzen. Den Fortschritt der Verarbeitung
siehst du auf der nächsten Seite; dort erscheinen auch schon erste Zeilen als
**Live-Transkriptvorschau**. Du musst nicht warten – JustAI verarbeitet das
Video im Hintergrund.

Dauert die Sprechertrennung zu lange oder brauchst du sie nicht, kannst du sie
mit **Trennung überspringen** abbrechen; ebenso die Grammatikkorrektur mit
**Grammatikkorrektur überspringen**.

## Das fertige Transkript

- **Wortgetreu / Überarbeitet:** Wechsle zwischen dem Originaltext und der
  korrigierten Fassung.
- **Video abspielen:** Ein Klick auf eine Zeile springt im Video an diese Stelle.
- **Transkript durchsuchen:** Findet Stellen und springt zu ihnen.
- **Sprecherübersicht:** Zeigt die erkannten Sprecher. Mit
  **Sprecher-Hörprobe abspielen** hörst du, wer gemeint ist; mit **Sprecher
  umbenennen** vergibst du den richtigen Namen.

## Namen aus Videoeinblendungen {#name-captions}

Bei Videos mit eingeblendeten Namen (Bauchbinden), etwa aus dem
Parlamentsfernsehen oder Talkshows, kann JustAI die Namen automatisch lesen. Dafür
braucht dein Workspace einen Endpunkt mit Vision-Modell.

- **Beim Upload:** Schalte **Sprecher trennen** und dann **Namen erkennen**
  ein. Unter **Erweiterte Einstellungen** wählst du bei Bedarf Modell und Bildbudget und ob **Eindeutige Namen
  automatisch übernehmen** soll.
- **Nachträglich:** Im fertigen Video unter den Sprechern **Sprechernamen aus
  Einblendungen lesen** wählen und die **Einblendungsanalyse starten**.

JustAI liest die Namen aus einzelnen Videobildern und ordnet sie den getrennten
Stimmen zu; Gesichter werden nicht erkannt. Zu jedem Treffer gibt es ein Bild als
Beleg. Unsichere Treffer bleiben Vorschläge, die du unter **Einblendungen prüfen**
einzeln übernimmst.

## Weiterarbeiten

Zusammenfassen, KI-Fragen, Teilen und Export funktionieren wie bei allen
Transkripten, siehe [Mit Transkripten arbeiten](/help/user/transcripts).
