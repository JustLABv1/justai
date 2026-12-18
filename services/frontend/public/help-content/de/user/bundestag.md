# Bundestag

Der Bereich **Bundestag** bündelt alles rund um Plenar- und Ausschusssitzungen:
Sitzungen live mitschneiden und transkribieren, nur ausgewählte
Tagesordnungspunkte aufnehmen, vergangene Debatten aus den amtlichen
Plenarprotokollen öffnen und Themen abonnieren, damit JustAI passende
Tagesordnungspunkte künftig von selbst aufnimmt.

> Den Bereich gibt es nur, wenn die Plattformverwaltung das optionale Modul
> **Bundestag** eingeschaltet hat. Solange es aktiv ist, ruft JustAI öffentliche
> Daten von bundestag.de ab (Sitzungsplan, Tagesordnungen, Plenarprotokolle).

## Überblick {#overview}

Die Seite hat drei Reiter:

| Reiter | Inhalt |
| --- | --- |
| **Meine Sitzungen** | Alle Sitzungen, die du aufgezeichnet oder aus einem Protokoll geöffnet hast, mit ihren Themen. |
| **Debatten finden** | Suche in den amtlichen Plenarprotokollen nach Thema, Redner, Sitzungsnummer oder Datum. |
| **Kommende Sitzungen** | Die nächsten Sitzungen laut veröffentlichtem Plan, mit Tagesordnung und Uhrzeiten. |

Oben rechts findest du **Themen-Abos** und **Sitzung aufzeichnen**.

## Eine Sitzung aufzeichnen {#record}

1. Klicke auf **Sitzung aufzeichnen** (oder in **Kommende Sitzungen** bei einer
   Sitzung auf **Aufzeichnen**). Es öffnet sich der Assistent für eine neue
   Live-Sitzung.
2. **Quelle:** Wähle **Livestream-Link**.
3. **Stream:** Wähle unter **Stream-Relay** die Karte **Bundestag**. Sie fasst
   alle Bundestag-Kanäle zusammen; den passenden Kanal (Plenum auf Kanal 1,
   Ausschüsse auf weiteren Kanälen des Parlamentsfernsehens) wählt JustAI
   anhand der Sitzung selbst. Der Status zeigt, ob der Stream gerade **Live**
   ist, **Startet bei Bedarf** oder **Offline** ist.
   Gibt es kein Relay, kannst du unter **Eigener Link** die Live-Seite des
   Bundestags (bundestag.de/mediathek/live) einfügen.
4. **Wann soll JustAI aufnehmen?** Wähle **Bundestagssitzung**. JustAI lädt den
   veröffentlichten Sitzungsplan; wähle die Sitzung aus der Liste.
5. **Was soll aufgenommen werden?**
   - **Ganze Sitzung** – JustAI nimmt die komplette Sitzung auf.
   - **Nur ausgewählte Themen** – du hakst die Tagesordnungspunkte an, die dich
     interessieren (siehe unten).
6. Lass **Terminänderungen folgen** eingeschaltet. Verschiebt der Bundestag
   die Sitzung oder einzelne Punkte, passt JustAI das Aufnahmefenster an.
7. **Optionen:** Vergib einen Sitzungsnamen, prüfe die Sprache (Deutsch ist voreingestellt) und entscheide,
   ob JustAI nach der Aufnahme **Sprecher trennen**, **Namen erkennen** und
   **Grammatik korrigieren** soll. Ist die Bundestag-Sprecherbibliothek
   freigegeben, sind die ersten beiden schon eingeschaltet. Unter **Erweiterte Einstellungen** kannst du einen anderen
   Transkriptions-Endpunkt wählen.
8. Klicke auf **Erstellen und planen**.

Die Aufnahme läuft auf dem Server. Du kannst den Browser schließen; kurze
Abbrüche des Streams werden automatisch überbrückt. Sitzungen beginnen oft
etwas später und dauern länger als geplant, deshalb öffnet JustAI das
Aufnahmefenster vor dem angekündigten Beginn und schließt es deutlich nach dem
angekündigten Ende.

Statt einer Bundestagssitzung kannst du in Schritt 4 auch ein **Eigenes
Zeitfenster** wählen (**Zur genauen Uhrzeit** oder **Sobald der Stream live geht**, optional
**Nach Stille beenden**) oder mit **Jetzt starten** sofort beginnen. Bei
**Jetzt starten** nimmt JustAI die gerade laufende Plenarsitzung auf; laufen
mehrere Sitzungen gleichzeitig, zeigt der Assistent sie an.

Eine geplante Aufnahme erscheint als Karte mit Startzeit. Über **Zeitplan
bearbeiten** änderst du Sitzung, Themen oder Zeiten nachträglich.

## Nur ausgewählte Themen aufnehmen {#selected-topics}

Interessieren dich nur einzelne Tagesordnungspunkte, wähle **Nur ausgewählte
Themen** und hake die Punkte an. JustAI

- beginnt kurz vor dem ersten gewählten Punkt,
- erkennt anhand der Ansagen der Sitzungsleitung („Wir kommen zu
  Tagesordnungspunkt 5 …“), wann ein Punkt beginnt und endet,
- pausiert zwischen weit auseinanderliegenden Punkten und
- beendet die Aufnahme nach dem letzten gewählten Punkt.

Transkribiert wird nur in diesen Abschnitten. Die geplanten Zeiten der
Tagesordnung sind Schätzungen; maßgeblich sind die tatsächlichen Ansagen im
Plenum.

## Während der Sitzung: die Themenliste {#topic-list}

In einer Bundestagssitzung zeigt die Seite neben dem Transkript die
**Themen** der Tagesordnung mit ihrem Status:

| Status | Bedeutung |
| --- | --- |
| Geplant | Der Punkt steht noch aus. |
| Zur Aufnahme vorgemerkt | Der Punkt wird aufgenommen, sobald er aufgerufen wird. |
| Thema läuft | Der Punkt wird gerade beraten und transkribiert. |
| Beendet | Der Punkt ist abgeschlossen; sein Transkript ist fertig. |
| Übersprungen | Der Punkt wurde ohne Aufnahme übergangen, z. B. weil er abgesetzt wurde. |
| Nicht aufgenommen | Der Punkt lag außerhalb deiner Auswahl. |

Was du hier tun kannst:

- **Themenwechsel prüfen:** Erkennt JustAI einen Wechsel, erscheint
  **Themenwechsel erkannt** mit dem vermuteten Beginn. Mit **Übernehmen** oder
  **Ablehnen** entscheidest du selbst; ohne Entscheidung übernimmt JustAI den
  Wechsel nach wenigen Minuten.
- **Manuell eingreifen:** Wurde ein Aufruf nicht erkannt, starte den Punkt mit
  **Jetzt starten** und schließe ihn mit **Beenden**.
- **Nachträglich aufnehmen:** Mit **„…“ aufnehmen** nimmst du einen weiteren
  Punkt in die Auswahl auf.
- **Benachrichtigen lassen:** Mit dem Glockensymbol an einem Punkt (**Benachrichtigen, wenn das Thema abgeschlossen ist**) bekommst du
  Bescheid, sobald er abgeschlossen ist (Browser, E-Mail oder Webhook, siehe
  [Profil](/help/user/profile)).
- **Springen:** **Im Transkript zu diesem Thema springen** führt direkt zur
  Stelle.
- **Pro Thema arbeiten:** Jeder abgeschlossene Punkt hat ein eigenes
  Transkript und eine eigene **Zusammenfassung**. Über **Exportieren** lädst du
  **Nur Zusammenfassung** oder **Mit Transkript** herunter.

Fehlt die Tagesordnung (etwa bei einer Aufnahme mit eigenem Zeitfenster), gib
die **Sitzungsnummer** ein und klicke auf **Tagesordnung laden**.

### Rednernamen {#speaker-names}

Die Sitzungsleitung ruft jede Rednerin und jeden Redner namentlich auf („Das
Wort hat die Kollegin Anna Müller für die SPD-Fraktion“). JustAI ordnet alles
bis zur nächsten Wortmeldung der Leitung dieser Person zu. Das Transkript trägt
deshalb schon während der Sitzung echte Namen; nach der Sprechertrennung werden
die erkannten Stimmen ebenso benannt. Falsche Namen korrigierst du mit
**Sprecher umbenennen**.

## Abgleich mit dem amtlichen Protokoll {#protocol}

Sobald der Bundestag das Plenarprotokoll einer aufgezeichneten Sitzung
veröffentlicht, verknüpft JustAI es mit deiner Aufnahme
(**Amtliches Protokoll verknüpft**). Dabei

- übernimmt JustAI die Rednernamen aus dem Protokoll,
- zeigt an, in wie viel Prozent der Wörter dein Transkript vom amtlichen
  Wortlaut abweicht, und
- verlinkt mit **Amtlichen Text öffnen** auf das Original.

Mit **Jetzt prüfen** stößt du den Abgleich von Hand an, etwa wenn das Protokoll
gerade erschienen ist.

## Vergangene Debatten finden {#find-debates}

Im Reiter **Debatten finden** durchsuchst du die veröffentlichten
Plenarprotokolle:

- **Nach Thema oder Redner:** z. B. `Rente`, `Wärmepumpe`, `Faeser`. Die Treffer
  sind einzelne Tagesordnungspunkte mit Datum, Anzahl der Reden und
  Rednerinnen und Rednern. **Punkt öffnen** öffnet genau diesen Punkt.
- **Nach Sitzung:** Sitzungsnummer (`113`), Datum (`27.11.2026`, `2026-11`)
  oder Wörter des Datums (`März 2024`, `Donnerstag`). Über **Wahlperiode**
  wechselst du zu früheren Wahlperioden.

Ein Klick auf eine Sitzung zeigt eine Vorschau mit allen
Tagesordnungspunkten. Von dort öffnest du einzelne Punkte oder mit **Ganze
Sitzung importieren** die komplette Sitzung.

Geöffnete Protokolle werden zu Sitzungen in **Meine Sitzungen**: ein Transkript
mit benannten Rednern, aber ohne Audio. Du kannst sie wie jede Aufnahme
zusammenfassen, im Chat befragen, teilen und exportieren. Bereits importierte
Sitzungen sind als **Importiert** markiert und öffnen sich direkt.

## Kommende Sitzungen {#upcoming}

Der Reiter **Kommende Sitzungen** zeigt die nächsten Sitzungen laut
veröffentlichtem Plan. Klappe eine Sitzung auf, um ihre Tagesordnungspunkte mit
geplanter Uhrzeit zu sehen, und plane sie mit **Aufzeichnen** direkt ein.

## Themen abonnieren {#subscriptions}

Mit einem Themen-Abo nimmt JustAI passende Tagesordnungspunkte kommender
Sitzungen automatisch auf.

1. Öffne eine Bundestagssitzung, die du per Livestream aufgezeichnet hast.
2. Unter der Themenliste findest du **Künftige Sitzungen automatisch aufnehmen**.
   Klicke auf **Themen abonnieren**.
3. Gib einen Namen (z. B. `Bundestag · Digital`) und **Stichwörter** ein, etwa
   `Digital, Haushalt, Rente`. Unter den Stichwörtern siehst du sofort, welche
   kommenden Tagesordnungspunkte passen.
4. Speichere das Abo.

Sobald der Bundestag den Ablauf einer Sitzungswoche veröffentlicht, sucht JustAI
die passenden Punkte (Groß-/Kleinschreibung und Umlaut-Schreibweisen egal) und
plant für jede Sitzung eine Aufnahme **Nur ausgewählte Themen** – mit Stream und
Einstellungen der Sitzung, aus der du das Abo angelegt hast. Geprüft wird etwa
alle 30 Minuten.

Über **Themen-Abos** oben auf der Bundestag-Seite siehst du alle Abos, wann sie
zuletzt geprüft wurden und welche Sitzungen sie bereits geplant haben. Dort
kannst du Abos pausieren oder löschen. Du kannst bis zu 20 Abos anlegen.

## Bundestag im Chat {#chat}

Solange das Modul aktiv ist, kennt auch der [Chat](/help/user/chat) den Bundestag. Du
kannst zum Beispiel fragen:

- „Was steht nächste Woche zum Thema Rente auf der Tagesordnung?“
- „Worüber wurde letzten Freitag im Bundestag debattiert?“
- „Finde Debatten mit Lars Klingbeil zur Schuldenbremse aus diesem Jahr.“
- „Öffne TOP 5 der Sitzung von gestern und fasse die Positionen der Fraktionen
  zusammen.“
- „Nimm in der nächsten Sitzung nur die Punkte zur Digitalisierung auf.“
- „Abonniere das Thema Wohnungsbau.“
- „Welche meiner geplanten Aufnahmen stehen noch aus?“

Aufnahmen und Abos, die du im Chat planst, übernehmen Stream und Einstellungen
deiner letzten Bundestagsaufnahme; ohne frühere Aufnahme verwendet JustAI den
Bundestag-Stream und das Standard-Transkriptionsmodell. Der Chat plant
Aufnahmen nur, wenn du ausdrücklich darum bittest.

## Häufige Fragen {#faq}

**Die Bundestag-Karte fehlt bei den Stream-Quellen.**
Es ist kein Stream-Relay mit Bundestag-Kanälen eingerichtet. Verwende **Eigener
Link** mit der Live-Seite des Bundestags oder wende dich an die
Plattformverwaltung.

**Die Tagesordnung lässt sich nicht laden.**
Für sehr kurzfristige Sitzungen veröffentlicht der Bundestag die Tagesordnung
manchmal spät. Wähle **Ganze Sitzung** oder versuche es später erneut.

**Ein Thema wurde nicht erkannt.**
Starte es in der Themenliste mit **Jetzt starten** und beende es mit
**Beenden**. Die Zuordnung im Transkript passt sich an.

**Muss mein Rechner während der Aufnahme laufen?**
Nein. Livestream-Aufnahmen laufen auf dem JustAI-Server. Nur der Server muss
laufen.
