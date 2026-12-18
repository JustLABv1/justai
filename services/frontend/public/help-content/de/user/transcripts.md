# Mit Transkripten arbeiten

Ob Live-Sitzung, hochgeladenes Video oder Bundestagssitzung – alle Transkripte
bieten dieselben Werkzeuge.

## Sprecher benennen {#speakers}

Nach der Sprechertrennung heißen die Stimmen zunächst „Sprecher 1“, „Sprecher 2“
usw. Mit **Sprecher umbenennen** gibst du ihnen Namen. Der Name gilt im ganzen
Transkript und in allen Exporten.

Passt die Trennung nicht, kannst du sie mit **Sprecher neu erkennen**
wiederholen. Dabei gehen die bisherigen Sprecher und ihre Namen verloren;
bearbeiteter Text bleibt erhalten.

### Sprecherbibliothek

Die Plattformverwaltung aktiviert die Sprecherbibliothek unter **Plattformsteuerung**.
Workspace-Admins können persönliche und gemeinsame Bibliotheken sowie die
Verwaltung gemeinsamer Proben unter **Workspace-Einstellungen → Verwaltung** freigeben. Die
Bundestag-Bibliothek erscheint nur, wenn dort **Gemeinsame Workspace- und
Bundestagsbibliotheken** eingeschaltet ist.

Schalte bei einer Video- oder Live-Aufnahme **Sprecher trennen** (mit Pyannote)
und **Namen erkennen** ein. Die Einzelheiten öffnest du dort mit
**Anpassen**:
**Bekannte Sprecher erkennen** vergleicht Stimmen nach der Aufnahme mit der
gewählten **Sprecherbibliothek** und schlägt Namen vor. Mit **Eindeutige Treffer
automatisch übernehmen** stehen sichere Namen direkt im Transkript, unsichere
bleiben Vorschläge. Übernommene Namen sehen auch Personen, mit denen du das Transkript teilst.

**Neue Stimmprofile speichern** legt unabhängig davon verschlüsselte Profile
für alle Stimmen mit ausreichender Redezeit an. Prüfe eine Stimme unter
**Sprecher umbenennen** und speichere sie ausdrücklich unter einem Namen.
In gemeinsamen Bibliotheken wird die benannte Probe im Workspace sichtbar.

Öffne **Sprecherbibliothek** und wähle **Sprecher anlegen**. Du kannst Bild,
Organisation, Funktion, alternative Namen, Tags und Notizen hinterlegen.
Im Profil kannst du Hörproben abspielen, eine Audiodatei hochladen oder eine
Stimme aufnehmen. Die Audiodatei wird an den ausgewählten Pyannote-Endpunkt
gesendet. Verwende eine ruhige Aufnahme mit genau einer Stimme.

Beim Benennen im Transkript kannst du ein vorhandenes Profil auswählen und
eine weitere Probe ausdrücklich bestätigen. Gespeichert werden das verschlüsselte
Stimmprofil und bei geeigneter Aufnahme eine verschlüsselte Hörprobe von bis
zu zwölf Sekunden. Bestätigte Proben bleiben beim Löschen des Transkripts
erhalten. Sie laufen nach der eingestellten Frist ab. Das Löschen einer Probe
ändert bereits vergebene Namen nicht.

Unter **Profil verwalten** kannst du Profile verschieben, zusammenführen und
löschen. Beim Zusammenführen bleiben die Angaben des Zielprofils erhalten.
In gemeinsamen Bibliotheken können Mitglieder Profilangaben und bestätigte
Hörproben sehen. Verweise auf Transkripte siehst du nur für eigene Aufnahmen.

Ein Klick auf einen Sprechernamen im Transkript öffnet seine Profilkarte.
JustAI ordnet Sprecher über eine bestätigte Verknüpfung oder über den Namen zu.
Zusätze in Klammern wie „(SPD)“ oder „(Vizepräsidentin)“ und alternative Namen
aus dem Profil werden dabei berücksichtigt. Über die Karte kannst du eine
Zuordnung bestätigen oder lösen und einen Sprecher als Profil anlegen.

#### So kam der Name zustande

Klicke auf einen Sprechernamen. Die Profilkarte zeigt unter **So kam der Name
zustande** alle Quellen und welchen Namen sie genannt haben:

- **Sprecherbibliothek:** Die Stimme ähnelt einer gespeicherten Probe.
- **Transkript:** Jemand stellt sich vor, wird angesprochen oder wird in einer
  Bundestagssitzung von der Sitzungsleitung aufgerufen.
- **Bild:** Der Name ist eingeblendet oder steht am Pult.
- **Plenarprotokoll:** nur bei Bundestagssitzungen, sobald es veröffentlicht ist.
- **Von einer Person festgelegt:** Jemand hat den Sprecher benannt oder den Namen
  bestätigt.

Grüne Quellen haben zum Namen geführt, rote nannten einen anderen. Neutrale haben
nichts gefunden oder waren sich nicht sicher genug. Mit **Übernehmen** verwendest du
den Namen einer anderen Quelle.

JustAI entscheidet so: Nennen zwei Quellen denselben Namen, gilt er als sicher.
Widerspricht eine einzelne Quelle, bleibt der bisherige Name stehen und der Sprecher
trägt **Stimme prüfen** oder **Quellen prüfen**. Ein Klick darauf öffnet die Karte. Kommt
ein Name aus dem Bild, siehst du dort auch das Bild, solange die Aufnahme gespeichert ist. Ist der Name richtig, klicke auf
**Ja, der Name stimmt**; liegt die andere Quelle richtig, dort auf **Übernehmen**.
Danach fragt JustAI nicht mehr. Das Plenarprotokoll hat Vorrang vor
den anderen Quellen: Steht der Name dort, fragt JustAI nicht nach. Einen von einer Person festgelegten Namen ändert JustAI nie. Hat ein
Sprecher noch keinen Namen, aber eine Quelle schlägt einen vor, trägt er
**Namensvorschlag**: In der Karte übernimmst oder verwirfst du ihn. Passen die
Quellen zusammen, steht dort **Stimme passt** oder **Quellen einig**.

Ist **Namen erkennen** eingeschaltet, sucht JustAI nach der Sprechertrennung auch im
Transkript nach Namen. Dafür geht der Text an dein Chat-Modell. Bei
Bundestagssitzungen nutzt es stattdessen die Aufrufe der Sitzungsleitung.

Stimmen Stimme und Plenarprotokoll überein und wurde die Stimmprobe gespeichert,
nimmt JustAI die Probe automatisch in das Profil auf. Das geschieht nur bei guter
Qualität und mit höchstens zehn solchen Proben pro Person und Workspace. So
erkennt die Bibliothek Personen mit jeder Sitzung zuverlässiger.

Mit **Transkripte abgleichen** in der Sprecherbibliothek oder dem
Stimmen-Symbol in der Sprecherliste eines Transkripts vergleichst du gespeicherte
Stimmen erneut mit der Bibliothek, etwa nachdem neue Personen hinzugekommen sind.

#### Historie einer Person

Der Reiter **Historie** im Profil zeigt alle Redebeiträge der Person in
Transkripten, die du lesen kannst: Anzahl, Transkripte, Redezeit und Wörter,
die Redezeit pro Monat und die Themen, zu denen sie gesprochen hat. Mit der
Suche findest du, was sie zu einem Stichwort gesagt hat. Ein Klick auf einen
Beitrag öffnet das Transkript an dieser Stelle. Ein Sprecher zählt zur Person,
wenn er mit dem Profil verknüpft ist oder ihr Name oder Alias passt. Sitzungen
zählen nur einmal, auch wenn es ein Themen-Transkript oder ein verknüpftes
Plenarprotokoll dazu gibt.

Im Chat kannst du nach dem Redearchiv einer Person fragen, etwa „Was hat Bodo
Ramelow zur Rente gesagt?“. JustAI sucht dann in ihren Redebeiträgen.

#### Bundestag-Bibliothek aus der Mediathek

Die Bibliothek **Bundestag** gilt für die ganze Plattform: Alle Workspaces
sehen dieselben Profile und importierten Proben, gespeichert wird jede Rede nur
einmal. Plattform-Admins können **Reden importieren** und Personen anlegen oder
bearbeiten. JustAI lädt dafür neue Einzelreden aus der Mediathek des
Bundestages, wahlweise 20 bis 500 pro Lauf, lässt die ersten zehn Minuten von Pyannote analysieren und
speichert die Stimme des angekündigten Redners unter seinem Namen. Reden unter
45 Sekunden und Reden ohne klar überwiegende Stimme werden übersprungen. Pro
Person werden höchstens fünf Proben gespeichert. Mit **Abbrechen** stoppst du
einen laufenden Import; die gerade analysierte Rede kommt beim nächsten Lauf
wieder dran.

Erreicht deine Installation die Mediathek nicht direkt, holt ein Stream Relay
die Reden: Ist dort eine Mediathek-Quelle eingerichtet, lädt das Relay jede Rede
und schickt JustAI ihre ersten zehn Minuten. Die Liste der Reden liest JustAI
weiter selbst bei `webtv.bundestag.de`.

Mit **Jede Nacht importieren** holt JustAI die neuen Einzelreden automatisch,
zur gewählten Uhrzeit (deutsche Zeit) und bis zur gewählten Anzahl. Der erste
Lauf ist in der Nacht nach dem Einschalten. Läuft gerade ein Import, wartet der
nächtliche Lauf, bis er fertig ist; war JustAI zur Uhrzeit nicht erreichbar,
holt es den Lauf nach. Das Panel zeigt den nächsten Lauf und wie der letzte
ausgegangen ist.

Alle anderen können Sprecher aus ihren Transkripten mit diesen Profilen
verknüpfen. Proben, die dabei aus einem eigenen Transkript entstehen, bleiben
im eigenen Workspace.

Plattform-Admins finden unter **Plattformsteuerung → Sprecherbibliothek** die
**Kalibrierung**. Sie vergleicht jede Bundestag-Probe mit allen anderen, zeigt,
wie oft die richtige Person erkannt würde, und schlägt Schwellenwerte für
Vorschläge und automatische Zuordnung vor. Einen Vorschlag gibt es erst ab
Proben von 10 Personen und 30 Proben insgesamt. Übernommene Werte gelten erst
nach dem Speichern.

## Zusammenfassen {#summary}

Klicke auf **Zusammenfassung erstellen**. Die Zusammenfassung enthält einen
Überblick, **Kapitel** mit eigenen Kurzfassungen, **Themen auf einen Blick** und
**Aufgaben** (Entscheidungen und To-dos).

### Team-Vorlagen {#summary-templates}

Unter **Team-Vorlage** wählst du, wie zusammengefasst wird – oder **Ohne
Vorlage**. Mit **Neue Vorlage** legst du eine eigene an, ausgehend von Beispielen
wie Plenardebatte, Kundengespräch, Projektbesprechung oder Interview. Eine Vorlage
legt fest:

- **Worauf soll die Zusammenfassung eingehen?**
- **Was soll weggelassen werden?** – z. B. Begrüßungen, Redezeit-Hinweise oder
  rein organisatorische Ansagen der Sitzungsleitung.
- **Datei und Darstellung** für den Download.

Änderungen im Dialog gelten nur für dieses Transkript. Erst **Für das Team
speichern** ändert die gemeinsame Vorlage. Vorlagen bearbeiten können ihre
Ersteller sowie Inhaber und Administratoren des Workspaces; alle anderen
können eine Kopie anlegen.

### Weggelassene Beiträge prüfen

Hat eine Vorlage Beiträge ausgeschlossen, zeigt die Zusammenfassung z. B.
„3 Beiträge weggelassen · Prüfen“. Dort siehst du jeden weggelassenen Beitrag mit
Begründung und kannst ihn mit **Beitrag zurückholen** wieder aufnehmen. Das
Originaltranskript bleibt immer vollständig.

## Die KI zum Transkript fragen {#ask-ai}

Mit **KI fragen** öffnet sich neben dem Transkript ein Chat, der das Transkript
kennt. Frag zum Beispiel:

- „Welche Positionen haben die Fraktionen zu diesem Gesetz vertreten?“
- „Was hat Frau Müller zur Finanzierung gesagt? Mit Zeitangabe.“
- „Formuliere eine Pressemitteilung aus den Ergebnissen.“

Mit **Im Chat öffnen** führst du das Gespräch als normale Unterhaltung im
[Chat](/help/user/chat) fort.

## Teilen {#share}

Über **Teilen** öffnest du **Transkript teilen**:

- **Mit Workspace-Mitgliedern:** Gib die E-Mail-Adresse eines Mitglieds ein und
  klicke auf **Freigeben**. Unter **Personen mit Zugriff** siehst und entfernst
  du Freigaben.
- **Link zum Mitlesen:** Mit **Link erstellen** entsteht ein Link, mit dem jeder
  das Transkript lesen kann – auch während einer laufenden Live-Sitzung. Mit
  **Deaktivieren** machst du den Link ungültig, mit **Neuer Link** ersetzt du ihn.

## Exportieren {#export}

Über **Exportieren** lädst du das Transkript herunter. Wähle das **Dateiformat**
– PDF, Word, Markdown, **Klartext**, **Untertitel (.srt)**, WebVTT oder JSON. Bei PDF, Word, Markdown und Klartext
entscheidest du außerdem, welche Teile der Zusammenfassung hinein sollen
(Überblick, Kapitel, Themen, Aufgaben). Weitere Optionen:

- **Sprechernamen hervorheben** (PDF, Word, Markdown)
- Absätze vor dem Download bearbeiten oder **Weglassen** – das Original bleibt
  unverändert.
- **Für nächste Exporte merken** speichert deine Auswahl.

Bei Bundestagssitzungen kannst du auch einzelne Themen exportieren, siehe
[Bundestag](/help/user/bundestag#topic-list).

## Ordnung halten

Erledigte Sitzungen markierst du mit **Als erledigt markieren**. Über das Menü
in der Seitenleiste kannst du Sitzungen archivieren, wiederherstellen oder
löschen. Transkripte findest du außerdem im **Speicher**.
