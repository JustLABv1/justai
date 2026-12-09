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

## Was der Chat nicht kann {#limits}

Die Git-Tools lesen nur. Sie können keine Issues anlegen, kommentieren, pushen
oder mergen. Sie erreichen nur Repositorys, die dein Token (oder eine geteilte
Verbindung) lesen kann.

Mehr zu geteilten Verbindungen finden Owner und Admins unter
[KI-Modelle und Tools](/help/owner/models-and-tools#git).
