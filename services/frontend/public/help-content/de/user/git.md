# Git-Repositorys

Verbinde GitHub oder GitLab, und der Chat beantwortet Fragen zu deinen
Repositorys: worum es in einem Issue oder Pull Request geht, was sich in einem
Commit geändert hat, wie ein Teil des Codes funktioniert oder was gerade für dich
offen ist.

## Ein Konto verbinden {#connect}

1. Öffne **Workspace-Einstellungen → Tools & Integrationen → Git**.
2. Wähle unter **Meine Git-Konten** **Konto verbinden** und dann GitHub oder
   GitLab (GitLab.com oder ein selbst gehostetes GitLab).
3. Füge ein Zugriffstoken ein. Ein Token mit Lesezugriff genügt: ein GitHub
   Fine-grained Token oder ein GitLab Personal Access Token mit dem Bereich
   `read_api`.
4. Hake bei Bedarf **Token nur für ausgewählte Repositorys nutzen** an
   und wähle sie mit **Aus Token laden** aus.

Das Token wird verschlüsselt gespeichert und nicht wieder angezeigt. Du kannst es
jederzeit ersetzen oder entfernen.

## Mit dem Workspace geteilte Repositorys {#shared}

Owner und Admins können Lesezugriff auf ausgewählte Repositorys mit dem ganzen
Workspace teilen. Du findest sie unter **Mit dem Workspace geteilt** und kannst
sie im Chat ohne eigenes Token nutzen. Das Token siehst du nie. Jede Nutzung
einer geteilten Verbindung wird für Owner und Admins protokolliert.

Können sowohl dein eigenes Konto als auch eine geteilte Verbindung ein
Repository lesen, wird dein eigenes Konto genutzt.

## Repositorys im Chat nutzen {#chat}

- Tippe im Eingabefeld **@** und wähle ein Repository. Der Chat schaut dann
  zuerst in dieses Repository.
- Oder frag einfach, zum Beispiel „Was hat sich diese Woche in example/app
  geändert?“ oder „Welche Pull Requests warten auf mein Review?“. Du kannst auch
  einen Link zu einem Issue, Pull Request, Commit oder einer Datei einfügen.
- Der Chat kann Repositorys auflisten, Issues und Pull/Merge Requests suchen,
  einzelne samt Kommentaren und Änderungen lesen, Commits auflisten, Dateien und
  Ordner lesen und Code durchsuchen.

## Änderungen vornehmen {#changes}

Mit deinem eigenen Konto kann der Chat auch etwas ändern, sobald du es erlaubst:
Öffne das Konto unter **Meine Git-Konten**, wähle **Bearbeiten** und hake
**Änderungen erlauben** an. Das Token braucht dann Schreibzugriff: bei GitHub
Lese- und Schreibzugriff auf Contents, Issues und Pull requests, bei GitLab den
Bereich `api` und mindestens die Rolle Developer.

Der Chat kann dann:

- Issues anlegen und Titel, Beschreibung, Status, Labels, Zuständige,
  Meilenstein und (bei GitLab) Fälligkeitsdatum ändern,
- Reviewer für Pull/Merge Requests anfragen,
- Issues verknüpfen: Parent- und Sub-Issues sowie „blockiert durch“ bei
  GitHub; „verwandt mit“, „blockiert“ und „wird blockiert durch“ bei GitLab,
- Issues und Pull/Merge Requests kommentieren,
- Branches anlegen,
- Dateiänderungen auf einen Branch committen (ein fehlender Branch wird vorher
  angelegt),
- Pull Requests (GitHub) bzw. Merge Requests (GitLab) öffnen.

Vor jeder Änderung zeigt der Chat eine Freigabeanfrage mit allem, was er senden
will. Erst wenn du **Erlauben** wählst, passiert etwas; **Ablehnen** bricht ab.
Jede Änderung wird im Audit-Log festgehalten.

## Was der Chat nicht kann {#limits}

- Er mergt, löscht und force-pusht nie und committet nie auf den
  Standard-Branch. Änderungen am Code landen auf einem neuen Branch und in einem
  Pull/Merge Request.
- Mit dem Workspace geteilte Verbindungen lesen nur. Änderungen laufen immer über
  dein eigenes Konto.
- Er erreicht nur Repositorys, die dein Token (oder eine geteilte Verbindung)
  sehen kann, und nur die ausgewählten, wenn du das Token beschränkt hast.
- Er committet nur Textdateien, höchstens 20 pro Commit.

Mehr zu geteilten Verbindungen finden Owner und Admins unter
[KI-Modelle und Tools](/help/owner/models-and-tools#git).
