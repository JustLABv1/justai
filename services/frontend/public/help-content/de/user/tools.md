# Tools

Unter **Tools** in der linken Leiste findest du Helfer für Dokumente. Keines
der Tools speichert deine Dateien: Sie werden nur für die Bearbeitung
gelesen und danach verworfen.

Alle Tools lesen PDFs, Scans und Fotos (PNG, JPG, WebP, TIFF) sowie DOCX,
TXT, Markdown und CSV bis 10 MiB.

## Texterkennung (OCR) {#ocr}

Enthält eine PDF-Seite keinen Text, etwa weil sie gescannt wurde, oder lädst du
ein Foto hoch, erkennt JustAI den Text auf dem Seitenbild. Das geschieht
automatisch in allen Tools und auf dem JustAI-Server, nicht bei einem
KI-Anbieter. Erkannt werden deutsche und englische Texte.

- Die Erkennung dauert je nach Seitenzahl bis zu einer Minute. Es werden bis zu
  40 gescannte Seiten pro Dokument erkannt.
- Seiten mit erkanntem Text sind mit **OCR** markiert.
- Bei Handschrift, Tabellen und schlechten Scans können Wörter falsch gelesen
  werden. Prüfe das Ergebnis, bevor du dich darauf verlässt.
- Ist die Textebene einer PDF fehlerhaft, zum Beispiel mit unlesbaren Zeichen,
  wähle in der Schwärzung **Text erkennen**. Dann liest JustAI die Seitenbilder
  statt der Textebene.

Das Tool **Texterkennung** zeigt dir den erkannten Text. Du kannst ihn kopieren,
als TXT herunterladen oder eine **durchsuchbare PDF** speichern: Sie sieht aus
wie das Original, und ihr Text lässt sich durchsuchen, markieren und kopieren.

## Schwärzen {#redaction}

1. Öffne **Tools → Schwärzung** und lade ein Dokument hoch.
2. Wähle ein Modell und klicke auf **Personenbezogene Daten suchen**. Der Text
   wird abschnittsweise an das Modell gesendet, und die Fundstellen erscheinen
   rechts.
3. Hake Fundstellen ab oder ergänze sie: Markiere eine Stelle im Dokument oder
   suche nach einem Wort und schwärze alle Treffer.
4. Prüfe die **Vorschau** und lade das Ergebnis herunter.

Das Ergebnis hat das Format des Originals:

- **PDF, Scan oder Foto:** eine PDF aus Seitenbildern. Die geschwärzten Stellen
  sind darin übermalt, und die Datei enthält weder Text noch Metadaten des
  Originals.
- **DOCX:** ein Word-Dokument mit seiner Formatierung. Die Stellen sind durch
  `████` ersetzt, auch in Kopf- und Fußzeilen, Fußnoten und Links. Kommentare,
  Änderungsverfolgung und Dokumenteigenschaften wie der Autor werden entfernt.
  Bilder im Dokument werden nicht geprüft. Wird eine Stelle in der Datei nicht
  gefunden, etwa weil ein Feld sie teilt, weist JustAI dich darauf hin.
  Kommt eine Formulierung mehrfach vor, wird sie überall ersetzt.
- **TXT, Markdown, CSV:** dieselbe Textdatei mit `████` an den Stellen.

## Pseudonymisieren {#pseudonymize}

Beim Pseudonymisieren werden persönliche Daten nicht geschwärzt, sondern durch
Platzhalter wie `[PERSON_1]` oder `[ADRESSE_2]` ersetzt. Derselbe Name erhält
überall denselben Platzhalter. So bleibt der Text verständlich, und du kannst
ihn zum Beispiel einem externen KI-Modell geben, ohne die Namen preiszugeben.

1. Öffne **Tools → Pseudonymisierung**, oder wechsle in der Schwärzung oben
   rechts zu **Pseudonymisieren**.
2. Suche und wähle die Fundstellen wie beim Schwärzen.
3. Lade das Ergebnis in der **Vorschau** herunter. Es hat das Format des
   Originals wie beim Schwärzen. In einer PDF stehen die Platzhalter dort, wo
   die Stellen waren. Den Text allein kannst du auch kopieren oder als TXT
   herunterladen.
4. Lade den **Schlüssel** herunter und bewahre ihn getrennt vom Text auf. Mit
   ihm werden aus den Platzhaltern wieder Namen.

### Namen wiederherstellen {#restore}

Füge eine Antwort, die du zum pseudonymisierten Text erhalten hast, unter
**Namen in einem Text wiederherstellen** ein. JustAI setzt die Namen wieder ein,
auch wenn das Modell einen Platzhalter etwas anders geschrieben hat, etwa
`[Person 1]`. Für eine frühere Pseudonymisierung lädst du zuerst die
Schlüsseldatei.

Das Wiederherstellen läuft nur in deinem Browser. Weder der Schlüssel noch der
Text werden an JustAI oder ein Modell gesendet.

## Dokumente vergleichen {#compare}

1. Öffne **Tools → Dokumentvergleich**.
2. Lade die ursprüngliche und die neue Fassung hoch. Die Dateien dürfen
   verschiedene Formate haben, etwa eine DOCX und einen Scan.
3. JustAI zeigt den Text mit allen Änderungen: Entferntes ist rot
   durchgestrichen, Hinzugefügtes grün. Unveränderte Abschnitte sind
   zusammengeklappt; unter **Ganzer Text** siehst du alles.
4. Springe mit den Pfeilen oder über die Liste rechts von Änderung zu Änderung.

Zeilenumbrüche, Leerzeichen und Silbentrennung am Zeilenende zählen nicht als
Änderung. Der Vergleich selbst läuft in deinem Browser.

Mit **Änderungen zusammenfassen** beschreibt ein Modell, was sich inhaltlich
geändert hat, zum Beispiel bei Fristen, Beträgen oder Zuständigkeiten. Es
erhält nur die Änderungen und jeweils einige Wörter davor und danach. Die
Zahlen in eckigen Klammern verweisen auf die Änderungen in der Liste.

**Bericht herunterladen** speichert die Zusammenfassung und alle Änderungen als
Markdown-Datei.
