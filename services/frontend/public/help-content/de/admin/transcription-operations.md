# Transkription betreiben

Dieser Artikel beschreibt, was du in der Oberfläche für einen reibungslosen
Transkriptionsbetrieb tun kannst. Server-Konfiguration (Speicher, S3,
Worker-Anzahl, Stream-Relay-Einrichtung) steht im
[Betriebshandbuch auf GitHub](https://github.com/JustLABv1/justai/blob/main/docs/guide/transcription-and-bundestag.md) (Englisch).

## Benötigte Endpunkte {#endpoints}

| Funktion | Endpunkt |
| --- | --- |
| Live-, Video- und Bundestag-Transkription | Sprachmodell mit Transkriptionsmodell |
| **Sprecher trennen** | Endpunkt vom Typ **Sprechertrennung** (z. B. der mitgelieferte pyannote-Dienst) |
| **Grammatik korrigieren**, Zusammenfassungen, Themenerkennung | Chat-Modell |
| Namen aus Videoeinblendungen | Vision-Modell |

Lege diese Endpunkte global unter **Plattformverwaltung → Endpunkte** an, damit
alle Workspaces sie nutzen können. Fehlt einer, sehen Benutzer im Assistenten
Hinweise wie „Kein Endpunkt für Sprechertrennung konfiguriert“.

> Video-Transkription setzt S3-Speicher voraus. Ist er nicht eingerichtet,
> schlagen Uploads fehl.

## Aufbewahrung, Limits und Speicher {#limits}

Unter **Plattformverwaltung → Transkription** legst du für alle Workspaces fest:

| Einstellung | Standard |
| --- | --- |
| **Aufnahmen behalten**: Audio- und Videodateien werden danach gelöscht, Transkripte bleiben | 30 Tage |
| **Längste Live-Sitzung**: Live-Transkriptionen enden danach automatisch | 8 Stunden |
| **Größter Video-Upload** | 5 GiB |
| **Längstes Video** (höchstens 12 Stunden) | 4 Stunden |
| **Wartezeit bis zum Wiederverbinden**, wenn ein Livestream abbricht | 5 Sekunden |

Lass ein Feld leer, um den Standard zu verwenden. Änderungen gelten für neue
Aufnahmen und Sitzungen; bei mehreren Backend-Replikaten greifen sie innerhalb
von 30 Sekunden. Ein Limit aus der Server-Konfiguration ist mit
**Serverkonfiguration** markiert und lässt sich nur dort ändern.

**Aufnahmespeicher** zeigt, wo Audio- und Videodateien liegen (lokales
Verzeichnis oder S3). Er wird in der Server-Konfiguration festgelegt, weil ein
Umzug die vorhandenen Aufnahmen zurücklassen würde. **Speicher testen** schreibt,
liest und löscht eine kleine Datei; schlägt das fehl, steht der Grund im
Backend-Log.

## Worker überwachen {#workers}

Unter **Plattformverwaltung → Zustand** zeigt **Transkriptions-Worker**:

- die aktuelle Auslastung und ob Kapazität frei ist (**Kapazität verfügbar**,
  **Warteschlange wächst**, **Voll ausgelastet**),
- aktive, abgeschlossene, fehlgeschlagene und abgebrochene Jobs pro Tag,
- verarbeitete Audiominuten sowie durchschnittliche und P95-Wartezeit.

Steigt die Wartezeit dauerhaft, erhöhe die Worker-Kapazität in der
Server-Konfiguration oder skaliere das Backend. **Hintergrund-Worker** zeigt
außerdem, ob alle Hintergrundjobs (Wissen, Transkription, Agenten) regelmäßig
einen Heartbeat senden.

## Bundestag-Streams {#bundestag-streams}

Damit Benutzer Bundestagssitzungen aufnehmen können, muss das Bundestag-Modul in
der [Plattformsteuerung](/help/admin/platform-controls#bundestag) aktiv sein und
das Backend den Livestream erreichen:

- **Direkt:** Benutzer fügen unter **Eigener Link** die Live-Seite des
  Bundestags ein. Das Backend braucht dafür Internetzugang zu bundestag.de und
  den Stream-CDNs.
- **Über ein Stream-Relay** (empfohlen hinter Firewalls): Ist ein Relay mit den
  Quellen `bundestag` bzw. `bundestag-hk<N>` angebunden, sehen Benutzer im
  Assistenten eine Karte **Bundestag**. JustAI wählt den Kanal der Sitzung
  automatisch.

Geplante Aufnahmen und Themen-Abos laufen auf dem Server. Das Backend muss zum
geplanten Zeitpunkt laufen; bei mehreren Replikaten nimmt genau eines die Quelle
auf.

## Wenn Benutzer Probleme melden {#troubleshooting}

| Meldung | Prüfen |
| --- | --- |
| Transkription startet nicht | Ist **Transkription** in der Plattformsteuerung aktiv? Gibt es einen funktionierenden Transkriptions-Endpunkt (**Testen**)? |
| Video hängt in der Warteschlange | Auslastung unter **Zustand → Transkriptions-Worker**. |
| Sprechertrennung schlägt fehl | Sprechertrennungs-Endpunkt testen; bei langen Videos braucht pyannote viel Speicher. |
| Live-Transkript hat Lücken oder Wiederholungen | Zustand der Quelle unter **Dienste → Stream Relays**. Steht dort **Instabil**, das Relay aktualisieren oder die Quelle prüfen. |
| Bundestag-Karte fehlt | Ist ein Stream-Relay mit Bundestag-Quellen angebunden und erreichbar? |
| Tagesordnung lädt nicht | Ausgehender Zugriff des Backends auf bundestag.de. |
