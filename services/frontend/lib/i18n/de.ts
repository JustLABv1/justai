/** English source messages are stable translation keys. Keep placeholders identical. */
export const de = {
  "The Canvas response was incomplete. Nothing was saved. Try requesting one change or variant at a time.":
    "Die Canvas-Antwort war unvollständig. Es wurde nichts gespeichert. Versuche es mit einer einzelnen Änderung oder Variante.",
  "incomplete canvas revision":
    "Die Canvas-Antwort war unvollständig. Es wurde nichts gespeichert.",
  "Export project": "Projekt exportieren",
  "{instruction} (element “{label}” in “{name}”)":
    "{instruction} (Element „{label}“ in „{name}“)",
  "Download file": "Datei herunterladen",
  "Preview size": "Vorschaugröße",
  Variants: "Varianten",
  "{count} variants": "{count} Varianten",
  "{count} slides": "{count} Folien",
  "Select element": "Element auswählen",
  Mobile: "Smartphone",
  Tablet: "Tablet",
  Desktop: "Desktop",
  "Fit to panel": "An Breite anpassen",
  "Creating preview…": "Vorschau wird erstellt…",
  "No text changes": "Keine Textänderungen",
  "Back to current version": "Zurück zur aktuellen Version",
  "Canvas sync failed": "Synchronisierung fehlgeschlagen",
  "Detach Canvas from chat": "Canvas vom Chat lösen",
  "Compare with": "Vergleichen mit",
  "Revising document…": "Dokument wird überarbeitet…",
  "Canvas sync failed. Export your changes before reopening.":
    "Synchronisierung fehlgeschlagen. Exportiere deine Änderungen vor dem erneuten Öffnen.",
  "Canvas changed on the server. Your local draft is still open; export it before loading the server version.":
    "Das Canvas wurde auf dem Server geändert. Dein lokaler Entwurf ist noch geöffnet. Exportiere ihn, bevor du die Serverversion lädst.",
  "Load server version": "Serverversion laden",
  "Discard local Canvas draft?": "Lokalen Canvas-Entwurf verwerfen?",
  "This replaces the unsynced local history with the server version. Export any changes you want to keep first.":
    "Dadurch wird der nicht synchronisierte lokale Verlauf durch die Serverversion ersetzt. Exportiere vorher alle Änderungen, die du behalten möchtest.",
  "Could not load the server version. Your draft was kept.":
    "Die Serverversion konnte nicht geladen werden. Dein Entwurf wurde behalten.",
  Compare: "Vergleichen",
  "Formatted text": "Formatierter Text",
  "Markdown source": "Markdown-Quelltext",
  Bold: "Fett",
  Italic: "Kursiv",
  Revise: "Überarbeiten",
  "Select a passage to revise": "Wähle einen Abschnitt zur Überarbeitung aus",
  "How should JustAI revise this?": "Wie soll JustAI die Auswahl überarbeiten?",
  "Revision instructions": "Anweisungen zur Überarbeitung",
  "Current version": "Aktuelle Version",
  "Version history": "Versionsverlauf",
  "Suggested revision": "Vorgeschlagene Überarbeitung",
  "Original selection": "Ursprüngliche Auswahl",
  "Browser storage unavailable. Export to keep changes.":
    "Browserspeicher nicht verfügbar. Exportiere das Dokument, um Änderungen zu behalten.",
  "Export Markdown": "Markdown exportieren",
  "Save failed": "Speichern fehlgeschlagen",
  "Saved to personal Knowledge": "Im persönlichen Wissen gespeichert",
  "Revision failed": "Überarbeitung fehlgeschlagen",
  "Open in Canvas": "In Canvas öffnen",
  Suggestion: "Vorschlag",
  "Filter speaker results": "Sprecherergebnisse filtern",
  "No name found": "Kein Name gefunden",
  "Search speakers or names": "Sprecher oder Namen suchen",
  "{value0} matching speakers": "{value0} passende Sprecher",
  "Evidence and details": "Belege und Details",
  "{value0} moments": "{value0} Zeitpunkte",
  "Speaker result pages": "Seiten der Sprecherergebnisse",
  "Full frame": "Vollbild",
  "Sharper crop": "Schärferer Ausschnitt",
  Crop: "Ausschnitt",
  "Search the video": "Video durchsuchen",
  "Read name here": "Namen hier lesen",
  "Read the caption at {value0}. The result is offered for review.":
    "Einblendung bei {value0} lesen. Das Ergebnis wird zur Prüfung vorgeschlagen.",
  "Read printed speaker names across the video, with sharper crops and full-frame fallbacks. Manually named speakers stay unchanged.":
    "Eingeblendete Sprechernamen im Video lesen, bei Bedarf mit schärferen Ausschnitten und vollständigen Bildern. Manuell vergebene Namen bleiben unverändert.",
  "The image budget includes nearby retries, sharper crops and full-frame fallbacks. Each analyzed image uses one model request.":
    "Das Bildbudget umfasst auch benachbarte Zeitpunkte, schärfere Ausschnitte und vollständige Bilder. Jedes analysierte Bild benötigt eine Modellanfrage.",
  "A fixed budget including retries. Selected crops and full-frame fallbacks are sent to this endpoint.":
    "Ein festes Budget einschließlich weiterer Versuche. Ausgewählte Ausschnitte und bei Bedarf vollständige Bilder werden an diesen Endpunkt gesendet.",
  "Selected crops and, when needed, full video frames are sent to the chosen endpoint. This reads printed names; it does not identify faces.":
    "Ausgewählte Ausschnitte und bei Bedarf vollständige Videobilder werden an den gewählten Endpunkt gesendet. Dabei werden eingeblendete Namen gelesen, keine Gesichter erkannt.",
  "Confidence is an evidence score, not a calibrated probability. Repeated crops of one moment count as one observation.":
    "Die Konfidenz bewertet die Belege und ist keine kalibrierte Wahrscheinlichkeit. Mehrere Ausschnitte desselben Zeitpunkts zählen als eine Beobachtung.",
  "Caption text was too uncertain to use. Try reading a clearer moment.":
    "Der eingeblendete Text war nicht sicher lesbar. Versuche einen deutlicheren Zeitpunkt.",
  "The image contains conflicting names. Choose a moment showing one speaker name.":
    "Das Bild enthält widersprüchliche Namen. Wähle einen Zeitpunkt mit einem einzelnen Sprechernamen.",
  "Images could not be read. Check the source video and vision endpoint.":
    "Die Bilder konnten nicht gelesen werden. Prüfe das Quellvideo und den Vision-Endpunkt.",
  "No clear speaker turn was available for sampling.":
    "Es war kein eindeutig zugeordneter Redebeitrag für die Bildauswahl verfügbar.",
  "The image budget was reached before this speaker was sampled. Increase the budget or read a specific moment.":
    "Das Bildbudget wurde erreicht, bevor dieser Sprecher geprüft werden konnte. Erhöhe das Budget oder lies einen bestimmten Zeitpunkt.",
  "Speaker assignments changed during analysis. Run the search again.":
    "Die Sprecherzuordnung hat sich während der Analyse geändert. Starte die Suche erneut.",
  "No readable speaker name caption was found in the sampled images. Try reading a moment where the name is visible.":
    "In den geprüften Bildern wurde kein lesbarer Sprechername gefunden. Versuche einen Zeitpunkt, an dem der Name sichtbar ist.",
  "Full video frame": "Vollständiges Videobild",
  "Sharper speaker caption crop": "Schärferer Ausschnitt der Namenseinblendung",
  "Speaker caption crop": "Ausschnitt der Namenseinblendung",
  "choose a position within a clear unnamed speaker turn":
    "Wähle einen Zeitpunkt innerhalb eines eindeutig zugeordneten Redebeitrags ohne manuell vergebenen Namen.",
  "choose a position within a clear speaker turn":
    "Wähle einen Zeitpunkt innerhalb eines eindeutig zugeordneten Redebeitrags.",
  "no unnamed speakers with a clear speech turn of at least two seconds are available":
    "Es gibt keine unbenannten Sprecher mit einem eindeutig zugeordneten Redebeitrag von mindestens zwei Sekunden.",
  "Confidence unavailable": "Konfidenz nicht verfügbar",
  "Delete transcription?": "Transkription löschen?",
  "The selected transcriptions and their recordings will be permanently deleted.":
    "Die ausgewählten Transkriptionen und ihre Aufnahmen werden dauerhaft gelöscht.",
  "The transcription could not be deleted.":
    "Die Transkription konnte nicht gelöscht werden.",
  "Skip grammar polish": "Grammatikkorrektur überspringen",
  "Grammar polish could not be skipped.":
    "Die Grammatikkorrektur konnte nicht übersprungen werden.",
  "Not found": "Nicht gefunden",
  "Page not found": "Seite nicht gefunden",
  "Check the address or return to your workspace.":
    "Prüfe die Adresse oder kehre zu deinem Workspace zurück.",
  "Backend unreachable": "Backend nicht erreichbar",
  "We can't reach JustAI right now": "JustAI ist gerade nicht erreichbar",
  "The server isn't answering. It may be restarting or your connection dropped. Your work is safe, and we'll reconnect on our own.":
    "Der Server antwortet nicht. Möglicherweise startet er neu oder deine Verbindung ist abgebrochen. Deine Arbeit ist sicher, wir verbinden uns automatisch neu.",
  "Server error": "Serverfehler",
  "Something broke on our side": "Auf unserer Seite ist etwas schiefgelaufen",
  "The server hit an unexpected problem while handling this. It isn't you. Try again in a moment.":
    "Der Server ist dabei auf ein unerwartetes Problem gestoßen. Das liegt nicht an dir. Versuche es gleich noch einmal.",
  "Signed out": "Abgemeldet",
  "Your session has ended": "Deine Sitzung ist abgelaufen",
  "Sign in again to pick up where you left off.":
    "Melde dich erneut an, um dort weiterzumachen, wo du aufgehört hast.",
  "No access": "Kein Zugriff",
  "You don't have access to this": "Du hast darauf keinen Zugriff",
  "Your account isn't allowed to open this page. Ask a workspace admin if you think it should be.":
    "Dein Konto darf diese Seite nicht öffnen. Frage eine Workspace-Administration, falls das nicht stimmt.",
  "Timed out": "Zeitüberschreitung",
  "That took too long": "Das hat zu lange gedauert",
  "The request timed out before it finished. Please try again.":
    "Die Anfrage wurde nicht rechtzeitig abgeschlossen. Bitte versuche es erneut.",
  "Slow down": "Etwas langsamer",
  "Too many requests": "Zu viele Anfragen",
  "You're going faster than we can keep up. Wait a moment, then retry.":
    "Du bist schneller, als wir mitkommen. Warte einen Moment und versuche es dann erneut.",
  "Request problem": "Problem mit der Anfrage",
  "We couldn't complete that request":
    "Wir konnten die Anfrage nicht abschließen",
  "Something about the request wasn't accepted. Go back and try again, or head home.":
    "Die Anfrage wurde nicht akzeptiert. Geh zurück und versuche es erneut oder zur Startseite.",
  Reconnected: "Wieder verbunden",
  "Checking connection…": "Verbindung wird geprüft …",
  "Retrying in {seconds}s": "Neuer Versuch in {seconds} s",
  "Back to workspace": "Zurück zum Workspace",
  "Search Storage": "Speicher durchsuchen",
  "Search workspace Storage for this conversation. Files and / references still work when this is off.":
    "Durchsuche den Workspace-Speicher für diese Unterhaltung. Dateien und /-Verweise funktionieren auch bei deaktivierter Suche.",
  "Available tools": "Verfügbare Tools",
  "JustAI tools": "JustAI-Tools",
  "JustAI help": "JustAI-Hilfe",
  "Open JustAI page": "JustAI-Seite öffnen",
  "Set up live transcription": "Live-Transkription einrichten",
  "Set up video transcription": "Video-Transkription einrichten",
  "Read transcript": "Transkript lesen",
  "Tool activity": "Tool-Aktivität",
  "{count} call": "{count} Aufruf",
  "{count} calls": "{count} Aufrufe",
  "Set up recording": "Aufnahme einrichten",
  "Choose your audio source and settings, then start recording.":
    "Wähle deine Audioquelle und Einstellungen und starte dann die Aufnahme.",
  "Open this page in JustAI.": "Öffne diese Seite in JustAI.",
  Consistency: "Regelmäßigkeit",
  "Capture & agents": "Aufnahmen & Agenten",
  Account: "Konto",
  "Profile sections": "Profilbereiche",
  "{value0} active days out of {value1}": "{value0} aktive Tage von {value1}",
  "actions in the last 90 days": "Aktionen in den letzten 90 Tagen",
  "Select a day to see its activity.":
    "Wähle einen Tag, um seine Aktivität anzusehen.",
  "LiteLLM API key": "LiteLLM-API-Schlüssel",
  "Enter the LiteLLM key without Bearer. Sent as x-litellm-api-key: Bearer <key>.":
    "Den LiteLLM-Schlüssel ohne Bearer eingeben. Wird als x-litellm-api-key: Bearer <key> gesendet.",
  eventId: "Protokolleintrag-ID",
  "{count} recorded event": "{count} erfasstes Ereignis",
  "{count} failed MCP calls": "{count} fehlgeschlagene MCP-Aufrufe",
  "{count} failed MCP call": "{count} fehlgeschlagener MCP-Aufruf",
  "{count} transcriptions": "{count} Transkriptionen",
  "{count} transcription": "{count} Transkription",
  "{count} agent runs": "{count} Agentenausführungen",
  "{count} agent run": "{count} Agentenausführung",
  "{count} active workspaces": "{count} aktive Workspaces",
  "{count} active workspace": "{count} aktiver Workspace",
  "Unknown MCP server": "Unbekannter MCP-Server",
  "Deleted workspace": "Gelöschter Workspace",
  "Deleted user": "Gelöschter Benutzer",
  Activity: "Aktivität",
  approvalId: "Freigabe-ID",
  approved: "Genehmigt",
  finishedAt: "Beendet",
  startedAt: "Gestartet",
  requestId: "Anfrage-ID",
  resourceId: "Ressourcen-ID",
  resourceType: "Ressourcentyp",
  source: "Auslöser",
  durationMs: "Dauer (ms)",
  totalTokens: "Tokens gesamt",
  status: "Status",
  sessionId: "Sitzungs-ID",
  runId: "Ausführungs-ID",
  conversationId: "Unterhaltungs-ID",
  endpointId: "Endpunkt-ID",
  model: "Modell",
  "Directory search failed. Try another search.":
    "Die Verzeichnissuche ist fehlgeschlagen. Versuche eine andere Suche.",
  "Activity could not be loaded.":
    "Die Aktivitäten konnten nicht geladen werden.",
  "Analytics could not be loaded.":
    "Die Analysedaten konnten nicht geladen werden.",
  "Time (UTC)": "Zeit (UTC)",
  "Run record": "Ausführungsdatensatz",
  "Activity includes recorded model requests, MCP events, agent runs, transcription sessions and audit events. Active users performed at least one recorded operation. MCP totals count completed calls once, including failures. Run records show their current outcome; audit events show what was recorded at that time. Charts use UTC days; the timeline uses your local time.":
    "Die Aktivitäten umfassen erfasste Modellanfragen, MCP-Ereignisse, Agentenausführungen, Transkriptionssitzungen und Protokolleinträge. Aktive Benutzer haben mindestens einen erfassten Vorgang ausgeführt. MCP-Summen zählen abgeschlossene Aufrufe einmal, einschließlich Fehlern. Ausführungsdatensätze zeigen ihren aktuellen Status; Protokolleinträge zeigen den damals erfassten Stand. Diagramme verwenden UTC-Tage, der Verlauf deine Ortszeit.",
  "About this data": "Über diese Daten",
  "Clear the user filter to view worker infrastructure metrics.":
    "Setze den Benutzerfilter zurück, um die Worker-Infrastruktur zu sehen.",
  "Usage follows the selected user, workspace and date filters.":
    "Die Nutzung folgt den gewählten Benutzer-, Workspace- und Zeitraumfiltern.",
  "Models & endpoints": "Modelle & Endpunkte",
  "Request outcomes, latency and provider-reported tokens":
    "Anfrageergebnisse, Latenz und vom Anbieter gemeldete Tokens",
  "Model performance": "Modellleistung",
  "{count} recorded events": "{count} erfasste Ereignisse",
  "User / workspace": "Benutzer / Workspace",
  "No activity matches these filters.":
    "Keine Aktivitäten entsprechen diesen Filtern.",
  "Activity is filtered to the selected MCP server.":
    "Die Aktivitäten sind auf den ausgewählten MCP-Server gefiltert.",
  "Export page": "Seite exportieren",
  "All outcomes": "Alle Ergebnisse",
  "All activity": "Alle Aktivitäten",
  "Activity type": "Aktivitätstyp",
  "Search people, tools, models or actions…":
    "Nach Personen, Tools, Modellen oder Aktionen suchen…",
  "Search activity": "Aktivitäten suchen",
  "Unknown tool": "Unbekanntes Tool",
  "Last used": "Zuletzt verwendet",
  Calls: "Aufrufe",
  "Tool / server": "Tool / Server",
  "MCP calls": "MCP-Aufrufe",
  "Top 50 tools by completed calls. Select a server to open its activity.":
    "Die 50 meistgenutzten Tools nach abgeschlossenen Aufrufen. Öffne einen Server, um seine Aktivitäten zu sehen.",
  "Top 50 workspaces by recorded activity":
    "Die 50 aktivsten Workspaces nach erfassten Vorgängen",
  "Top 50 people by recorded activity":
    "Die 50 aktivsten Personen nach erfassten Vorgängen",
  "No completed MCP calls in this period.":
    "Keine abgeschlossenen MCP-Aufrufe in diesem Zeitraum.",
  "No active users in this period.":
    "Keine aktiven Benutzer in diesem Zeitraum.",
  "Completed calls, including failures":
    "Abgeschlossene Aufrufe einschließlich fehlgeschlagener Aufrufe",
  "Most used MCP tools": "Meistgenutzte MCP-Tools",
  "Open a person to inspect their activity":
    "Öffne eine Person, um ihre Aktivitäten zu sehen.",
  "Most active people": "Aktivste Personen",
  "No recorded usage in this period.":
    "Keine erfasste Nutzung in diesem Zeitraum.",
  "Recorded operations in this period": "Erfasste Vorgänge in diesem Zeitraum",
  "Feature adoption": "Funktionsnutzung",
  "Recorded usage by UTC day": "Erfasste Nutzung pro UTC-Tag",
  "Activity over time": "Aktivität im Zeitverlauf",
  "Analytics views": "Analysebereiche",
  requests: "Anfragen",
  "failed MCP calls": "fehlgeschlagene MCP-Aufrufe",
  transcriptions: "Transkriptionen",
  "agent runs": "Agentenausführungen",
  "active workspaces": "aktive Workspaces",
  "MCP tool calls": "MCP-Tool-Aufrufe",
  "Active users": "Aktive Benutzer",
  "Filter workspace": "Nach Workspace filtern",
  "Filter user": "Nach Benutzer filtern",
  "Selected workspace": "Ausgewählter Workspace",
  "Selected user": "Ausgewählter Benutzer",
  "All workspaces": "Alle Workspaces",
  "All users": "Alle Benutzer",
  Administration: "Verwaltung",
  "MCP tools": "MCP-Tools",
  "Model requests": "Modellanfragen",
  Performance: "Leistung",
  "Activity timeline": "Aktivitätsverlauf",
  "MCP usage": "MCP-Nutzung",
  People: "Personen",
  "Usage overview": "Nutzungsübersicht",
  "Audit event": "Protokolleintrag",
  "P95 end-to-end worker time": "P95-Gesamtdauer der Verarbeitung",
  "Average time before work starts":
    "Durchschnittliche Wartezeit vor dem Start",
  "Waiting before a slot opens": "Wartezeit bis ein Platz frei wird",
  "Completed video duration": "Verarbeitete Videodauer",
  "over {count} days": "über {count} Tage",
  "of {count} concurrent slots": "von {count} parallelen Plätzen",
  "Live capacity and video-processing usage over the last {count} days.":
    "Aktuelle Kapazität und Videoverarbeitung der letzten {count} Tage.",
  failures: "Fehler",
  failure: "Fehler",
  "Agent worker": "Agenten-Worker",
  "Transcription worker": "Transkriptions-Worker",
  "RAG worker": "RAG-Worker",
  "{count} configured": "{count} konfiguriert",
  "Awaiting a decision": "Warten auf eine Entscheidung",
  "Currently active": "Aktuell aktiv",
  "Native and remote": "Lokal und remote",
  "Across configured servers": "Über alle konfigurierten Server",
  "Last hour": "Letzte Stunde",
  "Primary application store": "Zentraler Datenspeicher",
  "Last tested": "Zuletzt getestet",
  Information: "Information",
  To: "Bis",
  From: "Von",
  "Average TTFT": "Ø Zeit bis zum ersten Token",
  "P95 latency": "P95-Latenz",
  "Total tokens": "Tokens gesamt",
  "Selected period": "Ausgewählter Zeitraum",
  "Last {count} days": "Letzte {count} Tage",
  "Custom range": "Eigener Zeitraum",
  "Last 5 minutes": "Letzte 5 Minuten",
  "Last 30 minutes": "Letzte 30 Minuten",
  "Last 2 hours": "Letzte 2 Stunden",
  "Last 5 hours": "Letzte 5 Stunden",
  "Last 12 hours": "Letzte 12 Stunden",
  "Last 24 hours": "Letzte 24 Stunden",
  "Date range": "Zeitraum",
  "Allow file, URL, and text attachments.":
    "Datei-, URL- und Textanhänge erlauben.",
  "Allow source upload, indexing, and retrieval.":
    "Hochladen, Indexieren und Abrufen von Quellen erlauben.",
  "Allow MCP discovery, attachment, and execution.":
    "Erkennung, Einbindung und Ausführung von MCP-Tools erlauben.",
  "Allow rooms, capture, and processing.":
    "Räume, Aufnahme und Verarbeitung erlauben.",
  "Allow realtime voice and speech synthesis.":
    "Echtzeit-Sprachgespräche und Sprachausgabe erlauben.",
  "Allow agent runs, delegation, and workflow scheduling.":
    "Agentenausführungen, Delegation und geplante Workflows erlauben.",
  "Allow model requests and text chat.":
    "Modellanfragen und Textchats erlauben.",
  "Allow new password and OIDC provisioning.":
    "Neue Konten per Passwort und OIDC erlauben.",
  "Allow password login and password account creation.":
    "Passwortanmeldung und das Erstellen von Konten mit Passwort erlauben.",
  "Allow existing users to sign in.":
    "Bestehenden Benutzern die Anmeldung erlauben.",
  Attachments: "Anhänge",
  "AI chat": "KI-Chat",
  Signup: "Registrierung",
  "Local password auth": "Passwortanmeldung",
  Login: "Anmeldung",
  "Shown when a feature is unavailable.":
    "Wird angezeigt, wenn eine Funktion nicht verfügbar ist.",
  "Control access to integrations, knowledge, and attachments.":
    "Verwalte den Zugriff auf Integrationen, Wissen und Anhänge.",
  "Choose which AI and processing features are available.":
    "Lege fest, welche KI- und Verarbeitungsfunktionen verfügbar sind.",
  "Control how people sign in and create accounts.":
    "Lege fest, wie sich Personen anmelden und Konten erstellen.",
  "Tools & content": "Tools & Inhalte",
  "AI & processing": "KI & Verarbeitung",
  "Access & registration": "Zugang & Registrierung",
  "No results": "Keine Ergebnisse",
  "Search announcements…": "Ankündigungen suchen…",
  "Search announcements": "Ankündigungen suchen",
  "Search identity providers…": "Identitätsanbieter suchen…",
  "Search identity providers": "Identitätsanbieter suchen",
  "Search MCP servers…": "MCP-Server suchen…",
  "Search MCP servers": "MCP-Server suchen",
  "Endpoint type": "Endpunkttyp",
  "Model selected at request time": "Modell wird bei der Anfrage gewählt",
  "Workspace details": "Workspace-Details",
  "User details": "Benutzerdetails",
  "No device metadata": "Keine Geräteinformationen",
  "Device details": "Gerätedetails",
  "Standard access": "Standardzugriff",
  "Search workspaces…": "Workspaces suchen…",
  "Search users…": "Benutzer suchen…",
  "Requests returned errors during the last 24 hours.":
    "In den letzten 24 Stunden sind bei Anfragen Fehler aufgetreten.",
  "Recent API errors": "Kürzlich aufgetretene API-Fehler",
  "View analytics": "Analyse ansehen",
  "Request activity": "Anfrageverlauf",
  "Manage users": "Benutzer verwalten",
  "View system health": "Systemzustand ansehen",
  "Some systems need attention": "Einige Systeme benötigen Aufmerksamkeit",
  "All systems operational": "Alle Systeme betriebsbereit",
  Management: "Verwaltung",
  "Search members": "Mitglieder suchen",
  "Search by name or email…": "Nach Name oder E-Mail suchen…",
  "Filter by role": "Nach Rolle filtern",
  "All roles": "Alle Rollen",
  "Member pagination": "Mitgliederseiten",
  "{start}–{end} of {total}": "{start}–{end} von {total}",

  "Start a live session to capture a conversation and create a summary.":
    "Starte eine Live-Aufnahme, um ein Gespräch festzuhalten und zusammenzufassen.",
  "All live sessions": "Alle Live-Aufnahmen",
  "Your live sessions": "Deine Live-Aufnahmen",
  "Finishing up…": "Wird fertiggestellt…",
  "Improving transcript…": "Transkript überarbeiten…",
  "Finding speaker names…": "Sprechernamen ermitteln…",
  "Identifying speakers…": "Sprecher erkennen…",
  "Preparing recording…": "Aufnahme vorbereiten…",
  "Trying again…": "Wird erneut versucht…",
  "Waiting to start…": "Wartet auf den Start…",
  "Filter recordings": "Aufnahmen filtern",
  Language: "Sprache",
  "Choose language": "Sprache wählen",
  Successful: "Erfolgreich",
  Errors: "Fehler",
  Cancelled: "Abgebrochen",
  "Input tokens": "Eingabetokens",
  "Output tokens": "Ausgabetokens",
  "Average latency": "Durchschnittliche Latenz",
  "Tool calls": "Tool-Aufrufe",
  "Usage trends": "Nutzungsverlauf",
  "Charts will appear once the platform has recorded chat runs.":
    "Diagramme erscheinen, sobald die Plattform Chat-Ausführungen erfasst hat.",
  "No activity for this period.": "Keine Aktivität in diesem Zeitraum.",
  "Request outcomes": "Anfrageergebnisse",
  "Successful, failed, and cancelled runs by UTC day.":
    "Erfolgreiche, fehlgeschlagene und abgebrochene Ausführungen pro UTC-Tag.",
  "Token consumption": "Tokenverbrauch",
  "Input and output tokens reported by configured providers.":
    "Von den konfigurierten Anbietern gemeldete Eingabe- und Ausgabetokens.",
  "Token telemetry is unavailable for this period.":
    "Für diesen Zeitraum sind keine Tokendaten verfügbar.",
  "Latency and tool calls": "Latenz und Tool-Aufrufe",
  "Average completed-run latency and tool activity by UTC day.":
    "Durchschnittliche Latenz abgeschlossener Ausführungen und Tool-Aktivität pro UTC-Tag.",
  "Last 7 days": "Letzte 7 Tage",
  "Last 30 days": "Letzte 30 Tage",
  "Last 90 days": "Letzte 90 Tage",
  "Last year": "Letztes Jahr",
  "Admin data could not be loaded.":
    "Die Verwaltungsdaten konnten nicht geladen werden.",
  "Workspace operations": "Workspace-Verwaltung",
  "Organization owners and administrators can manage defaults and analytics.":
    "Workspace-Inhaber und Administratoren können Standardeinstellungen und Analysen verwalten.",
  "Loading workspace operations…": "Workspace-Verwaltung wird geladen…",
  "Operations update": "Verwaltungsaktualisierung",
  "New chat defaults": "Standardeinstellungen für neue Chats",
  "These choices are applied when a new conversation is created.":
    "Diese Einstellungen gelten für neu erstellte Unterhaltungen.",
  "Default chat endpoint": "Standard-Chat-Endpunkt",
  "Choose an endpoint": "Endpunkt wählen",
  "Use routing precedence": "Routing-Reihenfolge verwenden",
  "No enabled chat endpoints configured":
    "Keine aktiven Chat-Endpunkte konfiguriert",
  "Default MCP servers": "Standard-MCP-Server",
  "No enabled MCP servers.": "Keine aktiven MCP-Server.",
  "Save defaults": "Standardeinstellungen speichern",
  "Platform defaults": "Plattform-Standardeinstellungen",
  "Fallback endpoint selection for organizations without an explicit default.":
    "Endpunktauswahl für Workspaces ohne eigene Standardeinstellung.",
  "Global chat endpoint": "Globaler Chat-Endpunkt",
  "Use endpoint routing precedence":
    "Routing-Reihenfolge der Endpunkte verwenden",
  "No global chat endpoints configured":
    "Keine globalen Chat-Endpunkte konfiguriert",
  "Save platform default": "Plattform-Standardeinstellung speichern",
  Analytics: "Analysen",
  "Operational and usage metrics from chat runs.":
    "Betriebs- und Nutzungskennzahlen der Chat-Ausführungen.",
  Endpoint: "Endpunkt",
  Model: "Modell",
  Requests: "Anfragen",
  "Avg latency": "Ø Latenz",
  Day: "Tag",
  Success: "Erfolg",
  "Open the tool catalog": "Tool-Katalog öffnen",
  "1 page": "1 Seite",
  "{value0} pages": "{value0} Seiten",
  Redaction: "Schwärzung",
  "Selected passages: {value0}": "Ausgewählte Stellen: {value0}",
  "The PDF keeps the page layout. Text in the exported pages cannot be selected or searched.":
    "Das Seitenlayout bleibt erhalten. Der Text in der exportierten PDF lässt sich weder markieren noch durchsuchen.",
  "Find and redact personal data in documents.":
    "Persönliche Daten in Dokumenten finden und schwärzen.",
  "Redact all matches ({value0})": "Alle Treffer schwärzen ({value0})",
  "Contact details": "Kontaktdaten",
  "The file exceeds 10 MiB.": "Die Datei überschreitet 10 MiB.",
  "The file could not be opened.": "Die Datei konnte nicht geöffnet werden.",
  "The scan could not be completed.":
    "Die Analyse konnte nicht abgeschlossen werden.",
  "Page {value0}": "Seite {value0}",
  "The document could not be exported.":
    "Das Dokument konnte nicht exportiert werden.",
  "the PDF could not be read": "Die PDF konnte nicht gelesen werden.",
  "the PDF has more than 40 pages": "Die PDF hat mehr als 40 Seiten.",
  "the redactions do not match the document":
    "Die Schwärzungen passen nicht zum Dokument.",
  "Reading document…": "Dokument wird gelesen …",
  "Drop a document here": "Dokument hier ablegen",
  "Up to 10 MiB and 20,000 characters · PDF up to 40 pages":
    "Bis zu 10 MiB und 20.000 Zeichen · PDF bis 40 Seiten",
  "Replace file": "Datei ersetzen",
  "AI scanning requires an enabled chat endpoint. Manual redaction is available.":
    "Für die KI-Analyse ist ein aktiver Chat-Endpunkt erforderlich. Manuelle Schwärzungen sind möglich.",
  "Export preview": "Exportvorschau",
  "Document text": "Dokumenttext",
  Findings: "Fundstellen",
  "Redact all matches": "Alle Treffer schwärzen",
  Redact: "Schwärzen",
  "Download TXT": "TXT herunterladen",
  Addresses: "Adressen",
  "Personal identifiers": "Kennnummern",
  "Other personal information": "Weitere personenbezogene Angaben",
  "Added by you": "Von dir ergänzt",
  "Scan again": "Erneut suchen",
  "{value0} of {value1} sections checked":
    "{value0} von {value1} Abschnitten geprüft",
  "Scan progress": "Fortschritt der Suche",
  "Only {value0} of {value1} sections were checked. Scan again to cover the whole document.":
    "Nur {value0} von {value1} Abschnitten wurden geprüft. Starte die Suche erneut, um das ganze Dokument abzudecken.",
  "AI model": "KI-Modell",
  "Find personal data": "Personenbezogene Daten suchen",
  "The document text is sent to the selected model.":
    "Der Dokumenttext wird an das gewählte Modell gesendet.",
  "The model found no personal data.":
    "Das Modell hat keine personenbezogenen Daten gefunden.",
  "Redact more text": "Weiteren Text schwärzen",
  "This text does not appear in the document.":
    "Dieser Text kommt im Dokument nicht vor.",
  "Or select a passage in the document.":
    "Oder markiere eine Stelle im Dokument.",
  "the file contains no readable text":
    "Die Datei enthält keinen lesbaren Text. Bei gescannten PDFs ist eine Textebene erforderlich.",
  "the extracted text exceeds 20,000 characters":
    "Der extrahierte Text überschreitet 20.000 Zeichen.",
  "the selected model endpoint is unavailable":
    "Der gewählte Modell-Endpunkt ist nicht verfügbar.",
  "the model could not analyze this excerpt":
    "Das Modell konnte diesen Abschnitt nicht analysieren.",
  "the model did not return a list of findings":
    "Das Modell hat keine gültige Fundstellenliste geliefert.",
  "a finding did not match the document text":
    "Eine Fundstelle stimmte nicht mit dem Dokumenttext überein.",
  Tools: "Tools",
  "Token usage is unavailable for the selected providers.":
    "Für die ausgewählten Anbieter ist kein Tokenverbrauch verfügbar.",
  "Folders could not be loaded.": "Die Ordner konnten nicht geladen werden.",
  "File could not be saved.": "Die Datei konnte nicht gespeichert werden.",
  "Output files": "Ergebnisdateien",
  "Download files or keep a copy in your knowledge storage.":
    "Lade Dateien herunter oder speichere eine Kopie in deinem Wissensspeicher.",
  Reference: "Referenz",
  File: "Datei",
  "Download failed.": "Download fehlgeschlagen.",
  Download: "Herunterladen",
  "Save to knowledge": "Im Wissen speichern",
  Save: "Speichern",
  "as an original file and index its readable content.":
    "als Originaldatei und indexiere ihren lesbaren Inhalt.",
  "Destination folder": "Zielordner",
  "Personal storage": "Persönlicher Speicher",
  Workspace: "Workspace",
  Private: "Privat",
  "Workspace folders share the saved copy with your workspace. Existing folder permissions apply.":
    "Workspace-Ordner teilen die gespeicherte Kopie mit deinem Workspace. Bestehende Ordnerberechtigungen gelten weiterhin.",
  Cancel: "Abbrechen",
  "Saving…": "Wird gespeichert…",
  "Save file": "Datei speichern",
  Agents: "Agenten",
  Name: "Name",
  Visibility: "Sichtbarkeit",
  Description: "Beschreibung",
  "Deep context": "Tiefer Kontext",
  "Save changes": "Änderungen speichern",
  "Display name": "Anzeigename",
  Password: "Passwort",
  Memory: "Erinnerungen",
  Delete: "Löschen",
  Configure: "Konfigurieren",
  Disabled: "Deaktiviert",
  Settings: "Einstellungen",
  Agent: "Agent",
  "The approval decision could not be saved.":
    "Die Freigabeentscheidung konnte nicht gespeichert werden.",
  "Agent run": "Agenten-Ausführung",
  Completed: "Abgeschlossen",
  Failed: "Fehlgeschlagen",
  "All statuses": "Alle Status",
  Result: "Ergebnis",
  selected: "ausgewählt",
  of: "von",
  "Loading…": "Wird geladen…",
  Retry: "Erneut versuchen",
  Reject: "Ablehnen",
  "Approve exact action": "Genau diese Aktion freigeben",
  "Retry failed. Try again.":
    "Erneuter Versuch fehlgeschlagen. Versuche es noch einmal.",
  "Retrying…": "Neuer Versuch…",
  "The PDF could not be downloaded.":
    "Die PDF konnte nicht heruntergeladen werden.",
  Yes: "Ja",
  No: "Nein",
  "Not executed": "Nicht ausgeführt",
  "Waiting for approval": "Warten auf Freigabe",
  "Running…": "Wird ausgeführt…",
  "more in details": "weitere in den Details",
  Details: "Details",
  "Tool:": "Tool:",
  Parameters: "Parameter",
  "The approval request expired.": "Die Freigabeanfrage ist abgelaufen.",
  "Action needs your approval": "Aktion benötigt deine Freigabe",
  "Allowing…": "Wird erlaubt…",
  Allow: "Erlauben",
  Deny: "Ablehnen",
  "Knowledge search unavailable": "Wissenssuche nicht verfügbar",
  "Analyzing deeper context…": "Tieferer Kontext wird analysiert…",
  "Searching context…": "Kontext wird durchsucht…",
  "The assistant could not complete this response.":
    "Der Assistent konnte diese Antwort nicht abschließen.",
  "Agent action needs approval": "Agentenaktion benötigt eine Freigabe",
  "Open run": "Ausführung öffnen",
  "Exact action hash:": "Hash der konkreten Aktion:",
  Approved: "Freigegeben",
  Rejected: "Abgelehnt",
  ". The durable run will continue or close accordingly.":
    ". Die gespeicherte Ausführung wird entsprechend fortgesetzt oder beendet.",
  Thinking: "Denkt nach",
  "Sources provided": "Bereitgestellte Quellen",
  sources: "Quellen",
  "Structured result is available in this response.":
    "Diese Antwort enthält ein strukturiertes Ergebnis.",
  "Working…": "Wird bearbeitet…",
  "External source": "Externe Quelle",
  "Workspace source": "Workspace-Quelle",
  "Selected source": "Ausgewählte Quelle",
  "Found automatically": "Automatisch gefunden",
  "Linked source": "Verknüpfte Quelle",
  "Source provided to model": "Dem Modell bereitgestellte Quelle",
  "Source ID:": "Quellen-ID:",
  "Location:": "Position:",
  Chunk: "Abschnitt",
  "Ask about this source": "Frage zu dieser Quelle stellen",
  "Pinned conversation": "Angeheftete Unterhaltung",
  "Shared with workspace": "Mit Workspace geteilt",
  "Private conversation": "Private Unterhaltung",
  Unpin: "Loslösen",
  Pin: "Anheften",
  "Move to folder": "In Ordner verschieben",
  "No folder": "Kein Ordner",
  " · Current": " · Aktuell",
  "No folders yet": "Noch keine Ordner",
  Tags: "Tags",
  "No tags yet": "Noch keine Tags",
  "Make private": "Privat machen",
  "Share with workspace": "Mit Workspace teilen",
  Rename: "Umbenennen",
  Restore: "Wiederherstellen",
  Archive: "Archivieren",
  Conversation: "Unterhaltung",
  "Search chat history": "Chatverlauf durchsuchen",
  "Search chats": "Chats durchsuchen",
  "All chats": "Alle Chats",
  "Pinned chats": "Angeheftete Chats",
  "Manage folders & tags": "Ordner & Tags verwalten",
  "Create folder": "Ordner erstellen",
  "Create tag": "Tag erstellen",
  "Manage folders and tags": "Ordner und Tags verwalten",
  "Archived chats": "Archivierte Chats",
  "Load more chats": "Weitere Chats laden",
  "No chats found.": "Keine Chats gefunden.",
  "No chats yet. Start a new chat.":
    "Noch keine Chats. Starte einen neuen Chat.",
  "Rename or delete the labels used to organize your chats.":
    "Benenne die Labels zur Organisation deiner Chats um oder lösche sie.",
  Folders: "Ordner",
  "No folders yet.": "Noch keine Ordner.",
  "No tags yet.": "Noch keine Tags.",
  "The new name will be applied everywhere this label appears.":
    "Der neue Name wird überall übernommen, wo dieses Label verwendet wird.",
  "Folder name": "Ordnername",
  "Tag name": "Tag-Name",
  "Deleting…": "Wird gelöscht…",
  "Rename chat": "Chat umbenennen",
  "Choose a short name that makes this conversation easy to find.":
    "Wähle einen kurzen Namen, mit dem du diese Unterhaltung leicht wiederfindest.",
  "Chat name": "Chatname",
  Create: "Erstellen",
  "Organize chats so they are easier to find later.":
    "Organisiere Chats, damit du sie später leichter wiederfindest.",
  "Project work": "Projektarbeit",
  Important: "Wichtig",
  "Creating…": "Wird erstellt…",
  "Generated image": "Generiertes Bild",
  "Edited image": "Bearbeitetes Bild",
  "The image could not be loaded.": "Das Bild konnte nicht geladen werden.",
  "Generating image…": "Bild wird generiert…",
  "The file could not be loaded.": "Die Datei konnte nicht geladen werden.",
  "The file result is incomplete and does not include a valid download URL.":
    "Das Dateiergebnis ist unvollständig und enthält keine gültige Download-URL.",
  "Unable to load this file:": "Diese Datei konnte nicht geladen werden:",
  "Loading file…": "Datei wird geladen…",
  "Generated file": "Generierte Datei",
  Open: "Öffnen",
  "Search result": "Suchergebnis",
  "Approval needed": "Freigabe nötig",
  Denied: "Abgelehnt",
  Running: "Wird ausgeführt",
  Arguments: "Argumente",
  "Could not load transcription": "Transkription konnte nicht geladen werden",
  "Upload failed": "Upload fehlgeschlagen",
  "Video transcription": "Video-Transkription",
  "Transcript ready. Ask questions, summarize it, or export it in chat.":
    "Das Transkript ist fertig. Stelle Fragen, fasse es zusammen oder exportiere es im Chat.",
  "Choose a video to transcribe. Language is detected automatically unless specified.":
    "Wähle ein Video zum Transkribieren. Ohne Vorgabe wird die Sprache automatisch erkannt.",
  "Video file": "Videodatei",
  "Uploading…": "Wird hochgeladen…",
  "Resume upload": "Upload fortsetzen",
  "Upload and transcribe": "Hochladen und transkribieren",
  "Pause upload": "Upload pausieren",
  "Discuss transcript": "Transkript besprechen",
  "Open transcription workspace": "Transkriptions-Workspace öffnen",
  "Voice unavailable": "Sprachmodus nicht verfügbar",
  "Previous source": "Vorherige Quelle",
  "Next source": "Nächste Quelle",
  "Open source": "Quelle öffnen",
  "Upstream model": "Ursprungsmodell",
  "Max. output": "Max. Ausgabe",
  "Input / 1M tokens": "Eingabe / 1 Mio. Token",
  "Output / 1M tokens": "Ausgabe / 1 Mio. Token",
  "Prompt caching": "Prompt-Cache",
  Vision: "Bilderkennung",
  Reasoning: "Reasoning",
  "In use": "Ausgewählt",
  "Use this model": "Dieses Modell verwenden",
  Maintenance: "Wartung",
  "We’ll be right back": "Wir sind gleich zurück",
  "JustAI is undergoing maintenance. Please check back soon.":
    "JustAI wird gerade gewartet. Bitte schau bald wieder vorbei.",
  "Administrator sign-in": "Anmeldung für Administratoren",
  "Maintenance mode": "Wartungsmodus",
  "Maintenance mode is on. Only platform administrators can use JustAI.":
    "Der Wartungsmodus ist aktiv. Nur Plattform-Administratoren können JustAI nutzen.",
  "Replace JustAI with a maintenance page for everyone except platform administrators.":
    "Zeigt allen außer Plattform-Administratoren eine Wartungsseite statt JustAI.",
  "Show maintenance page": "Wartungsseite anzeigen",
  "On: users see the page below and cannot sign in. You can keep working.":
    "An: Nutzer sehen die Seite unten und können sich nicht anmelden. Du kannst weiterarbeiten.",
  "Off: turning it on publishes the page below, including unsaved changes.":
    "Aus: Beim Einschalten wird die Seite unten veröffentlicht, inklusive ungespeicherter Änderungen.",
  "Also shown to anyone who hits a disabled capability.":
    "Wird auch angezeigt, wenn jemand eine deaktivierte Funktion aufruft.",
  Links: "Links",
  "Add link": "Link hinzufügen",
  "Add a status page, a support address or anything else people should reach while JustAI is down.":
    "Füge eine Statusseite, eine Support-Adresse oder anderes hinzu, das während der Wartung erreichbar sein soll.",
  "Link label": "Linktext",
  "Status page": "Statusseite",
  "Link URL": "Link-URL",
  "Remove link": "Link entfernen",
  "Add a URL for this link.": "Gib eine URL für diesen Link an.",
  "Use an http(s), mailto: or tel: address.":
    "Verwende eine http(s)-, mailto:- oder tel:-Adresse.",
  "Save maintenance page": "Wartungsseite speichern",
  "Maintenance page saved": "Wartungsseite gespeichert",
  "Maintenance mode enabled": "Wartungsmodus aktiviert",
  "Maintenance mode disabled": "Wartungsmodus deaktiviert",
  "Maintenance mode could not be saved":
    "Wartungsmodus konnte nicht gespeichert werden",
  "Approval required": "Freigabe erforderlich",
  "Connecting to voice": "Sprachverbindung wird hergestellt",
  "Voice muted": "Mikrofon stummgeschaltet",
  "Assistant is speaking": "Assistent spricht",
  Listening: "Hört zu",
  "Voice mode": "Sprachmodus",
  "Voice is paused while you review this action.":
    "Der Sprachmodus pausiert, während du diese Aktion prüfst.",
  "Speak naturally. You can interrupt the assistant at any time.":
    "Sprich ganz natürlich. Du kannst den Assistenten jederzeit unterbrechen.",
  "Start a hands-free conversation with JustAI.":
    "Starte eine freihändige Unterhaltung mit JustAI.",
  "Try again": "Erneut versuchen",
  "Back to chat": "Zurück zum Chat",
  Unmute: "Stummschaltung aufheben",
  Mute: "Stummschalten",
  "End voice": "Sprachmodus beenden",
  "Start voice": "Sprachmodus starten",
  "Tool approval required": "Tool-Freigabe erforderlich",
  "Unmute voice": "Mikrofon aktivieren",
  "Mute voice": "Mikrofon stummschalten",
  Connecting: "Verbindung wird hergestellt",
  Muted: "Stummgeschaltet",
  "Voice active": "Sprachmodus aktiv",
  Voice: "Spracheingabe",
  Queued: "In Warteschlange",
  days: "Tage",
  "The file could not be prepared": "Die Datei konnte nicht vorbereitet werden",
  "Previous branch": "Vorherige Variante",
  "Next branch": "Nächste Variante",
  Copied: "Kopiert",
  Preview: "Vorschau",
  "Hide preview": "Vorschau ausblenden",
  "No output": "Keine Ausgabe",
  "Loading Python…": "Python wird geladen…",
  "Runs in an isolated sandbox in your browser.":
    "Läuft in einer isolierten Sandbox in deinem Browser.",
  "The code ran for too long and was stopped.":
    "Der Code lief zu lange und wurde gestoppt.",
  "This is not valid JSON.": "Das ist kein gültiges JSON.",
  "No rows to show.": "Keine Zeilen vorhanden.",
  Fullscreen: "Vollbild",
  "Reset session": "Sitzung zurücksetzen",
  "Fix error": "Fehler beheben",
  Dictate: "Diktieren",
  "Stop dictation": "Diktieren beenden",
  "Show all {value0} lines": "Alle {value0} Zeilen anzeigen",
  "Show less": "Weniger anzeigen",
  "Run code": "Code ausführen",
  "Running code": "Code wird ausgeführt",
  "Finished in {value0} s": "Fertig in {value0} s",
  "Exit code {value0}": "Exit-Code {value0}",
  "The output was shortened.": "Die Ausgabe wurde gekürzt.",
  "Error:": "Fehler:",
  "The following {value0} code failed with an error when run. Please fix it and show the corrected code.":
    "Der folgende {value0}-Code hat beim Ausführen einen Fehler verursacht. Bitte korrigiere ihn und zeige den korrigierten Code.",
  "This chart definition is not valid.":
    "Diese Diagramm-Definition ist ungültig.",
  "Inputs for input() (one line per call)":
    "Eingaben für input() (eine Zeile pro Aufruf)",
  "e.g. 1\n-3\n2": "z. B. 1\n-3\n2",
  "The program asked for more input than provided. Add one line per input() call above.":
    "Das Programm hat mehr Eingaben verlangt als angegeben. Trage oben pro input()-Aufruf eine Zeile ein.",
  Diagram: "Diagramm",
  "The diagram could not be rendered.":
    "Das Diagramm konnte nicht dargestellt werden.",
  Code: "Code",
  "Copy message": "Nachricht kopieren",
  "Edit message": "Nachricht bearbeiten",
  "Regenerate response": "Antwort neu generieren",
  "Stop reading aloud": "Vorlesen beenden",
  "Read response aloud": "Antwort vorlesen",
  "Good response": "Gute Antwort",
  "Poor response": "Schlechte Antwort",
  "Edit message…": "Nachricht bearbeiten…",
  "Cancel edit": "Bearbeitung abbrechen",
  "Save edit": "Bearbeitung speichern",
  "The context could not be removed from this chat.":
    "Der Kontext konnte nicht aus diesem Chat entfernt werden.",
  "The source could not be saved to Knowledge.":
    "Die Quelle konnte nicht im Wissen gespeichert werden.",
  "Attached context": "Angehängter Kontext",
  "Save to Knowledge": "Im Wissen speichern",
  "Searching Storage…": "Speicher wird durchsucht…",
  "Choose a category or type to search Storage.":
    "Wähle eine Kategorie oder tippe, um den Speicher zu durchsuchen.",
  "Already attached": "Bereits angehängt",
  "MCP servers": "MCP-Server",
  "No configured MCP matches your search.":
    "Kein konfigurierter MCP-Server entspricht deiner Suche.",
  "No enabled MCP servers. Configure one to mention it here.":
    "Keine aktiven MCP-Server. Konfiguriere einen, um ihn hier zu erwähnen.",
  "↑↓ navigate": "↑↓ navigieren",
  "↵ select": "↵ auswählen",
  "esc close": "Esc schließen",
  "Conversation navigation": "Unterhaltungsnavigation",
  "assistant response": "Assistentenantwort",
  "your message": "deine Nachricht",
  You: "Du",
  "Response with context or tools": "Antwort mit Kontext oder Tools",
  Message: "Nachricht",
  "Jump to latest message": "Zur neuesten Nachricht springen",
  "Select LLM endpoint and chat model": "LLM-Endpunkt und Chatmodell auswählen",
  Endpoints: "Endpunkte",
  Models: "Modelle",
  "Search models": "Modelle suchen",
  "Quick Search": "Schnellsuche",
  "The logo could not be saved.": "Das Logo konnte nicht gespeichert werden.",
  "Endpoint logo could not be saved":
    "Endpunkt-Logo konnte nicht gespeichert werden",
  "Shown in the model picker. Without a logo, initials are used. PNG, JPEG, GIF, WebP, or ICO · Max 2 MB":
    "Wird in der Modellauswahl angezeigt. Ohne Logo erscheinen die Initialen. PNG, JPEG, GIF, WebP oder ICO · max. 2 MB",
  Logo: "Logo",
  "Retry now": "Jetzt erneut versuchen",
  "Models could not be loaded. Retrying…":
    "Modelle konnten nicht geladen werden. Neuer Versuch…",
  "Discovering models…": "Modelle werden ermittelt…",
  "No matching models.": "Keine passenden Modelle.",
  "No models available. Configure an endpoint in Settings.":
    "Keine Modelle verfügbar. Konfiguriere einen Endpunkt in den Einstellungen.",
  "Select agent": "Agenten auswählen",
  "JustAI default": "JustAI-Standard",
  "Use the normal workspace behavior":
    "Standardverhalten des Workspace verwenden",
  "Remote A2A agent": "Externer A2A-Agent",
  "Create an assistant in the Assistants workspace first.":
    "Erstelle zuerst einen Assistenten im Assistenten-Workspace.",
  "Toggle deep context mode": "Tiefen Kontext umschalten",
  "Searches a broader, more diverse set of passages across your attached repository so JustAI can connect evidence across files.":
    "Durchsucht mehr unterschiedliche Textstellen im angehängten Repository, damit JustAI Belege über Dateien hinweg verknüpfen kann.",
  "Close deep context explanation": "Erklärung zum tiefen Kontext schließen",
  On: "Ein",
  Off: "Aus",
  " · broader retrieval is active for the next question.":
    " · Für die nächste Frage ist die erweiterte Suche aktiv.",
  " · quick retrieval uses a smaller context window.":
    " · Die Schnellsuche verwendet ein kleineres Kontextfenster.",
  "This still uses a relevant sample, not the entire repository.":
    "Dabei wird weiterhin eine relevante Auswahl und nicht das gesamte Repository verwendet.",
  "Open response setup": "Antworteinstellungen öffnen",
  "Agent and context settings": "Agenten- und Kontexteinstellungen",
  "Response setup": "Antworteinstellungen",
  "Configure how JustAI answers this conversation.":
    "Lege fest, wie JustAI in dieser Unterhaltung antwortet.",
  "Locked after the first message": "Nach der ersten Nachricht gesperrt",
  "Choose agent": "Agenten wählen",
  "Back to response setup": "Zurück zu den Antworteinstellungen",
  "Attached · disabled": "Angehängt · deaktiviert",
  "Add to this chat": "Zu diesem Chat hinzufügen",
  "Needs setup": "Einrichtung erforderlich",
  "Storage files": "Gespeicherte Dateien",
  Notes: "Notizen",
  "Transcription rooms": "Transkriptionsräume",
  "The MCP server could not be added to this chat.":
    "Der MCP-Server konnte nicht zu diesem Chat hinzugefügt werden.",
  "The MCP server could not be removed from this chat.":
    "Der MCP-Server konnte nicht aus diesem Chat entfernt werden.",
  "The note could not be added to this chat.":
    "Die Notiz konnte nicht zu diesem Chat hinzugefügt werden.",
  "Remove quote": "Zitat entfernen",
  "Send now": "Jetzt senden",
  "Remove queued message": "Nachricht aus Warteschlange entfernen",
  Adding: "Wird hinzugefügt",
  "Attach a file": "Datei anhängen",
  "Open conversation history": "Unterhaltungsverlauf öffnen",
  "Cancel response": "Antwort abbrechen",
  "Send message": "Nachricht senden",
  Type: "Typ",
  "Type {value0} to permanently delete this workspace and its data.":
    "Gib {value0} ein, um diesen Workspace und seine Daten endgültig zu löschen.",
  "to mention MCPs, or": "zum Erwähnen von MCPs oder",
  "for Storage and context.": "für Speicher und Kontext.",
  Quote: "Zitieren",
  "New conversation": "Neue Unterhaltung",
  "This MCP app is unavailable.": "Diese MCP-App ist nicht verfügbar.",
  "Conversation history could not be loaded.":
    "Der Unterhaltungsverlauf konnte nicht geladen werden.",
  "Loading conversation…": "Unterhaltung wird geladen…",
  "Conversation history could not be loaded":
    "Unterhaltungsverlauf konnte nicht geladen werden",
  "knowledge sources,": "Wissensquellen,",
  "MCP servers,": "MCP-Server,",
  "notes,": "Notizen,",
  "transcription sessions attached.": "Transkriptionssitzungen angehängt.",
  Step: "Schritt",
  Back: "Zurück",
  Continue: "Weiter",
  Personal: "Persönlich",
  Edit: "Bearbeiten",
  Remove: "Entfernen",
  Chat: "Chat",
  "Live transcription": "Live-Transkription",
  Templates: "Vorlagen",
  Storage: "Speicher",
  "New live session": "Neue Live-Sitzung",
  "New video transcription": "Neue Video-Transkription",
  "Chat history": "Chatverlauf",
  "Video transcripts": "Video-Transkripte",
  "Live sessions": "Live-Sitzungen",
  "Search sessions": "Sitzungen suchen",
  "Search videos": "Videos suchen",
  Workspaces: "Workspaces",
  Current: "Aktuell",
  "Manage workspaces": "Workspaces verwalten",
  "Search workspace": "Workspace durchsuchen",
  "Search workspace · ⌘K": "Workspace durchsuchen · ⌘K",
  "Search…": "Suchen…",
  Live: "Live",
  "View all…": "Alle anzeigen…",
  "Workspace settings": "Workspace-Einstellungen",
  "Platform admin": "Plattformverwaltung",
  Profile: "Profil",
  "Sign out": "Abmelden",
  "Access is checked at run time and stays limited to this node.":
    "Der Zugriff wird zur Laufzeit geprüft und bleibt auf diesen Schritt beschränkt.",
  "Agents this agent may hand work to.":
    "Agenten, an die dieser Agent Aufgaben abgeben darf.",
  Basics: "Grundlagen",
  "Complete the assigned task and return a concise result.":
    "Erledige die zugewiesene Aufgabe und gib ein knappes Ergebnis zurück.",
  "Connect an agent that speaks the A2A protocol. Credentials are stored encrypted and never shown in prompts or logs.":
    "Verbinde einen Agenten, der das A2A-Protokoll spricht. Zugangsdaten werden verschlüsselt gespeichert und nie in Prompts oder Logs angezeigt.",
  "More context": "Weiterer Kontext",
  "Runs on JustAI with your models, memory and tools.":
    "Läuft in JustAI mit deinen Modellen, Erinnerungen und Tools.",
  "Save the workflow before running it.":
    "Speichere den Workflow, bevor du ihn ausführst.",
  "{value0} scheduled": "{value0} geplant",
  "Canvas controls": "Steuerung der Arbeitsfläche",
  "Fit everything in view": "Alles einpassen",
  "Lock the canvas": "Arbeitsfläche sperren",
  "Open inspector": "Inspektor öffnen",
  "Zoom in": "Vergrößern",
  "Zoom out": "Verkleinern",
  "Delegates to 1 agent": "Delegiert an 1 Agenten",
  "Delegates to {count} agents": "Delegiert an {count} Agenten",
  "No delegation": "Keine Delegation",
  "All tools": "Alle Tools",
  "Could not load this list.": "Diese Liste konnte nicht geladen werden.",
  "Leave empty to allow every tool of this server.":
    "Leer lassen, um alle Tools dieses Servers zu erlauben.",
  "This server offers no tools.": "Dieser Server bietet keine Tools an.",
  "Tools from {server}": "Tools von {server}",
  "{count} selected": "{count} ausgewählt",
  Repositories: "Repositorys",
  "No repositories": "Keine Repositorys",
  "No repositories in Storage yet.": "Noch keine Repositorys im Speicher.",
  "No notes": "Keine Notizen",
  "No notes yet.": "Noch keine Notizen.",
  "No transcriptions": "Keine Transkriptionen",
  "No transcriptions yet.": "Noch keine Transkriptionen.",
  "Search workflows, run IDs, or results…":
    "Workflows, Ausführungs-IDs oder Ergebnisse suchen…",
  "Workflow settings": "Workflow-Einstellungen",
  "Save this workflow to calculate its next run.":
    "Speichere den Workflow, um die nächste Ausführung zu berechnen.",
  "Every day at {time}": "Täglich um {time}",
  "Every {interval} days at {time}": "Alle {interval} Tage um {time}",
  "Every week on {weekday} at {time}": "Jede Woche am {weekday} um {time}",
  "Every {interval} weeks on {weekday} at {time}":
    "Alle {interval} Wochen am {weekday} um {time}",
  "Every month on day {day} at {time}": "Jeden Monat am {day}. um {time}",
  "Every {interval} months on day {day} at {time}":
    "Alle {interval} Monate am {day}. um {time}",
  "Waiting Approval": "Wartet auf Freigabe",
  "Needs Review": "Prüfung nötig",
  Manual: "Manuell",
  "Save connection": "Verbindung speichern",
  "Daily news briefing": "Täglicher Nachrichtenüberblick",
  "Research brief": "Recherche-Kurzbericht",
  "Meeting actions": "Meeting-Aufgaben",
  "Content review": "Inhaltsprüfung",
  Preferences: "Einstellungen",
  "Seasonal effects": "Jahreszeiten-Effekte",
  "Show seasonal backdrops and weather in the app. Saved in this browser.":
    "Jahreszeitliche Hintergründe und Wetter in der App anzeigen. Wird in diesem Browser gespeichert.",
  Mascot: "Maskottchen",
  "Show Justy in chat, empty states and sign-in. Saved in this browser.":
    "Justy im Chat, in leeren Ansichten und bei der Anmeldung anzeigen. Wird in diesem Browser gespeichert.",
  "Recent chats": "Letzte Chats",
  "New chat": "Neuer Chat",
  "Your conversations will appear here.":
    "Deine Unterhaltungen erscheinen hier.",
  "View all chats": "Alle Chats anzeigen",
  "No videos yet": "Noch keine Videos",
  "No sessions yet": "Noch keine Sitzungen",
  "Upload a video to create one.":
    "Lade ein Video hoch, um eines zu erstellen.",
  "Start listening to create one.":
    "Starte die Aufnahme, um eine zu erstellen.",
  Archived: "Archiviert",
  "completed · grammar failed":
    "abgeschlossen · Grammatikkorrektur fehlgeschlagen",
  "Grammar polish failed": "Grammatikkorrektur fehlgeschlagen",
  Conversations: "Unterhaltungen",
  Knowledge: "Wissen",
  Transcripts: "Transkripte",
  Projects: "Projekte",
  Members: "Mitglieder",
  "Privacy & lifecycle": "Datenschutz & Lebenszyklus",
  "Admin console": "Verwaltungskonsole",
  "Workspace search is unavailable.":
    "Die Workspace-Suche ist nicht verfügbar.",
  "Search conversations, notes, knowledge, transcripts, and projects.":
    "Durchsuche Unterhaltungen, Notizen, Wissen, Transkripte und Projekte.",
  "Universal search": "Globale Suche",
  "Search everything in this workspace…":
    "Alles in diesem Workspace durchsuchen…",
  "Search across chats, notes, knowledge, transcripts, and projects.":
    "Durchsuche Chats, Notizen, Wissen, Transkripte und Projekte.",
  "Open anytime with": "Jederzeit öffnen mit",
  or: "oder",
  Ctrl: "Strg",
  "Searching workspace…": "Workspace wird durchsucht…",
  "No matching workspace content.": "Keine passenden Workspace-Inhalte.",
  Ready: "Bereit",
  Processing: "Wird verarbeitet",
  "The source could not be reindexed.":
    "Die Quelle konnte nicht erneut indexiert werden.",
  "Upload a file": "Datei hochladen",
  "Index a URL": "URL indexieren",
  URL: "URL",
  Showing: "Angezeigt",
  "Indexing…": "Wird indexiert…",
  "This action cannot be undone.":
    "Diese Aktion kann nicht rückgängig gemacht werden.",
  "Knowledge could not be loaded.": "Das Wissen konnte nicht geladen werden.",
  "More Knowledge items could not be loaded.":
    "Weitere Wissenseinträge konnten nicht geladen werden.",
  "The files could not be uploaded.":
    "Die Dateien konnten nicht hochgeladen werden.",
  "The URL could not be indexed.": "Die URL konnte nicht indexiert werden.",
  "The space could not be created.":
    "Der Bereich konnte nicht erstellt werden.",
  "The note could not be created.": "Die Notiz konnte nicht erstellt werden.",
  "The memory could not be saved.":
    "Die Erinnerung konnte nicht gespeichert werden.",
  "The transcript could not be imported.":
    "Das Transkript konnte nicht importiert werden.",
  "The note could not be updated.":
    "Die Notiz konnte nicht aktualisiert werden.",
  "The memory could not be updated.":
    "Die Erinnerung konnte nicht aktualisiert werden.",
  "The item could not be assigned to that space.":
    "Der Eintrag konnte diesem Bereich nicht zugeordnet werden.",
  "The item could not be removed from that space.":
    "Der Eintrag konnte nicht aus diesem Bereich entfernt werden.",
  "The item could not be deleted.": "Der Eintrag konnte nicht gelöscht werden.",
  "The folder could not be deleted.":
    "Der Ordner konnte nicht gelöscht werden.",
  "Upload knowledge file": "Wissensdatei hochladen",
  "Organize files, notes, and transcripts in folders that chats and agent workflows can use as live context.":
    "Organisiere Dateien, Notizen und Transkripte in Ordnern, die Chats und Agenten-Workflows als aktuellen Kontext nutzen können.",
  "Upload file": "Datei hochladen",
  "New folder": "Neuer Ordner",
  "Add knowledge": "Wissen hinzufügen",
  "Knowledge action failed": "Wissensaktion fehlgeschlagen",
  "Knowledge updated": "Wissen aktualisiert",
  "Folder path": "Ordnerpfad",
  "My files": "Meine Dateien",
  "{value0} items": "{value0} Elemente",
  Updated: "Aktualisiert",
  "Start chat": "Chat starten",
  "Search this folder": "Diesen Ordner durchsuchen",
  "Filter by type": "Nach Typ filtern",
  "All types": "Alle Typen",
  "Filter by status": "Nach Status filtern",
  "Filter by ownership": "Nach Eigentümer filtern",
  "All owners": "Alle Eigentümer",
  "Sort knowledge": "Wissen sortieren",
  "Recently updated": "Zuletzt aktualisiert",
  Title: "Titel",
  "Select visible": "Sichtbare auswählen",
  "Delete selected": "Auswahl löschen",
  Clear: "Zurücksetzen",
  "Uploading files…": "Dateien werden hochgeladen…",
  "Drop files here or click to upload":
    "Dateien hier ablegen oder zum Hochladen klicken",
  "PDF, Office, email, OpenDocument and text · 25 MB each":
    "PDF, Office, E-Mail, OpenDocument und Text · je 25 MB",
  "Loading files…": "Dateien werden geladen…",
  "Knowledge could not be loaded completely.":
    "Das Wissen konnte nicht vollständig geladen werden.",
  "No matching files": "Keine passenden Dateien",
  "This folder is empty": "Dieser Ordner ist leer",
  "Upload a file, or right-click here to create a folder.":
    "Lade eine Datei hoch oder klicke mit der rechten Maustaste, um einen Ordner zu erstellen.",
  "New subfolder": "Neuer Unterordner",
  "Delete folder": "Ordner löschen",
  "Open details": "Details öffnen",
  "Upload complete · Waiting to index":
    "Upload abgeschlossen · Wartet auf Indexierung",
  Deselect: "Abwählen",
  Select: "Auswählen",
  "Load more": "Mehr laden",
  Refresh: "Aktualisieren",
  "Inspect and manage this Knowledge item.":
    "Prüfe und verwalte diesen Wissenseintrag.",
  "Close item details": "Eintragsdetails schließen",
  Spaces: "Bereiche",
  "Assign this item to one or more spaces.":
    "Ordne diesen Eintrag einem oder mehreren Bereichen zu.",
  "Add to space": "Zu Bereich hinzufügen",
  "Add to…": "Hinzufügen zu…",
  "Personal library (not assigned)":
    "Persönliche Bibliothek (nicht zugeordnet)",
  "Uploaded source": "Hochgeladene Quelle",
  "Status:": "Status:",
  "Loading item details…": "Eintragsdetails werden geladen…",
  "Download original": "Original herunterladen",
  Reindex: "Neu indexieren",
  "Save memory": "Erinnerung speichern",
  "Use in chats": "In Chats verwenden",
  "Available across your conversations.": "In deinen Unterhaltungen verfügbar.",
  "Use memory in chats": "Erinnerungen in Chats verwenden",
  "Provenance:": "Herkunft:",
  "Transcript passages are searchable with timestamp-aware citations. Open the transcript workspace for the full recording.":
    "Transkriptabschnitte lassen sich mit Zeitstempel-Zitaten durchsuchen. Öffne den Transkript-Workspace für die vollständige Aufnahme.",
  Added: "Hinzugefügt",
  "Select an item": "Eintrag auswählen",
  "Inspect, edit, or manage a Knowledge item here.":
    "Prüfe, bearbeite oder verwalte hier einen Wissenseintrag.",
  "Choose what you want JustAI to remember and make searchable.":
    "Wähle aus, was JustAI behalten und durchsuchbar machen soll.",
  "PDF, CSV, Markdown, text, HTML, or JSON":
    "PDF, CSV, Markdown, Text, HTML oder JSON",
  "Make public documentation searchable":
    "Öffentliche Dokumentation durchsuchbar machen",
  "Write a note": "Notiz schreiben",
  "Keep durable working context close at hand":
    "Dauerhaften Arbeitskontext griffbereit halten",
  "Save a memory": "Erinnerung speichern",
  "A preference or recurring fact used across chats":
    "Eine Präferenz oder wiederkehrende Information für deine Chats",
  "Import a transcript": "Transkript importieren",
  "Store a recorded session in a folder":
    "Eine aufgezeichnete Sitzung in einem Ordner speichern",
  "New storage folder": "Neuer Speicherordner",
  "Create it at the root or inside another folder.":
    "Erstelle ihn auf oberster Ebene oder in einem anderen Ordner.",
  "Could not create folder": "Ordner konnte nicht erstellt werden",
  "e.g. Product launch": "z. B. Produkteinführung",
  "What belongs in this space?": "Was gehört in diesen Bereich?",
  "Parent folder": "Übergeordneter Ordner",
  "Storage root": "Speicher-Hauptverzeichnis",
  "Notes are durable context and can be updated from the inspector.":
    "Notizen sind dauerhafter Kontext und können in der Detailansicht aktualisiert werden.",
  "Could not save note": "Notiz konnte nicht gespeichert werden",
  "Note title": "Notiztitel",
  Content: "Inhalt",
  "What should JustAI know?": "Was sollte JustAI wissen?",
  "Save note": "Notiz speichern",
  "Keep it concise. You can disable or delete it any time.":
    "Halte dich kurz. Du kannst sie jederzeit deaktivieren oder löschen.",
  "Could not save memory": "Erinnerung konnte nicht gespeichert werden",
  "What should JustAI remember?": "Was soll JustAI sich merken?",
  "Import transcript": "Transkript importieren",
  "Choose a recorded session and optionally place it in a Knowledge space.":
    "Wähle eine aufgezeichnete Sitzung und ordne sie bei Bedarf einem Wissensbereich zu.",
  "Could not import transcript": "Transkript konnte nicht importiert werden",
  Transcript: "Transkript",
  "Choose a transcript": "Transkript wählen",
  "(optional)": "(optional)",
  "Personal library": "Persönliche Bibliothek",
  "Importing…": "Wird importiert…",
  "Public HTTP(S) pages are fetched and indexed asynchronously.":
    "Öffentliche HTTP(S)-Seiten werden asynchron abgerufen und indexiert.",
  "Could not index URL": "URL konnte nicht indexiert werden",
  "Display title": "Anzeigetitel",
  Documentation: "Dokumentation",
  "Index URL": "URL indexieren",
  "Delete permanently": "Endgültig löschen",
  "The selected files and knowledge items will be permanently removed.":
    "Die ausgewählten Dateien und Wissenseinträge werden endgültig entfernt.",
  "Delete folder?": "Ordner löschen?",
  "Files in this folder will be kept.":
    "Dateien in diesem Ordner bleiben erhalten.",
  Role: "Rolle",
  "The transcription session could not be updated.":
    "Die Transkriptionssitzung konnte nicht aktualisiert werden.",
  "Account creation is temporarily disabled.":
    "Die Kontoerstellung ist vorübergehend deaktiviert.",
  "Local password authentication is disabled.":
    "Die lokale Passwortanmeldung ist deaktiviert.",
  "Local password authentication is unavailable.":
    "Die lokale Passwortanmeldung ist nicht verfügbar.",
  "Could not authenticate": "Anmeldung fehlgeschlagen",
  "Create your administrator account": "Erstelle dein Administratorkonto",
  "Create your account": "Erstelle dein Konto",
  "Sign in to JustAI": "Bei JustAI anmelden",
  "Next, we’ll configure your workspace, sign-in and AI models.":
    "Als Nächstes richten wir deinen Workspace, die Anmeldung und die KI-Modelle ein.",
  "Set up an account to start working in your workspace.":
    "Erstelle ein Konto, um in deinem Workspace zu arbeiten.",
  "Continue to your workspace.": "Weiter zu deinem Workspace.",
  "Authentication mode": "Anmeldemodus",
  "Sign in": "Anmelden",
  "Create account": "Konto erstellen",
  "Loading sign-in options…": "Anmeldeoptionen werden geladen…",
  Email: "E-Mail",
  "At least 8 characters": "Mindestens 8 Zeichen",
  "Use at least 8 characters.": "Verwende mindestens 8 Zeichen.",
  "Confirm password": "Passwort bestätigen",
  "Administrator fallback": "Administratorzugang",
  "Password sign-in is available here only for platform administrators.":
    "Die Passwortanmeldung steht hier nur Plattformadministratoren zur Verfügung.",
  "Temporarily unavailable": "Vorübergehend nicht verfügbar",
  "Sign in is temporarily disabled for regular users.":
    "Die Anmeldung ist für reguläre Benutzer vorübergehend deaktiviert.",
  "Could not continue": "Vorgang konnte nicht fortgesetzt werden",
  "Create workspace": "Workspace erstellen",
  "Continue to workspace": "Weiter zum Workspace",
  "No sign-in methods available": "Keine Anmeldemethoden verfügbar",
  "Or continue with": "Oder fortfahren mit",
  "Platform administrator? Sign in with a password":
    "Plattformadministrator? Mit Passwort anmelden",
  "Already have an account?": "Du hast bereits ein Konto?",
  "New to JustAI?": "Neu bei JustAI?",
  "Create an account": "Konto erstellen",
  "Continue with SSO": "Mit SSO fortfahren",
  "Continue with OIDC": "Mit OIDC fortfahren",
  "Continue with {name}": "Mit {name} fortfahren",
  "Add MCP server": "MCP-Server hinzufügen",
  "Notes could not be loaded.": "Die Notizen konnten nicht geladen werden.",
  "Untitled note": "Unbenannte Notiz",
  "Note unpinned": "Notiz losgelöst",
  "Note pinned": "Notiz angeheftet",
  "Notes workspace": "Notiz-Workspace",
  "Keep durable working notes, then bring any note back into a chat as context.":
    "Halte Arbeitsnotizen dauerhaft fest und verwende sie später als Kontext im Chat.",
  "New note": "Neue Notiz",
  "Notes action failed": "Notizaktion fehlgeschlagen",
  "Workspace notes": "Workspace-Notizen",
  "Search notes": "Notizen suchen",
  "Loading notes…": "Notizen werden geladen…",
  "Notes could not be loaded:": "Notizen konnten nicht geladen werden:",
  "No notes yet": "Noch keine Notizen",
  "Create a note to start a workspace.": "Erstelle eine Notiz, um loszulegen.",
  "Edit note": "Notiz bearbeiten",
  "Unpin note": "Notiz loslösen",
  "Pin note": "Notiz anheften",
  "Delete note": "Notiz löschen",
  "Note visibility": "Sichtbarkeit der Notiz",
  "Workspace notes can be read and edited by members.":
    "Workspace-Notizen können von Mitgliedern gelesen und bearbeitet werden.",
  "Note content": "Notizinhalt",
  "Write your note… Markdown is supported when you bring it into chat.":
    "Schreibe deine Notiz… Markdown wird beim Einfügen in den Chat unterstützt.",
  characters: "Zeichen",
  "Use in chat": "Im Chat verwenden",
  "Select a note": "Notiz auswählen",
  "Choose a note or create a new one.":
    "Wähle eine Notiz oder erstelle eine neue.",
  "Discard unsaved changes?": "Ungespeicherte Änderungen verwerfen?",
  "Your changes to “": "Deine Änderungen an „",
  "” have not been saved. Switching notes will discard them.":
    "“ wurden nicht gespeichert. Beim Wechseln der Notiz werden sie verworfen.",
  "Keep editing": "Weiter bearbeiten",
  "Discard changes": "Änderungen verwerfen",
  "Start a new note?": "Neue Notiz beginnen?",
  "Save your current note first, or discard the unsaved changes to continue with a new note.":
    "Speichere zuerst deine aktuelle Notiz oder verwirf die ungespeicherten Änderungen, um eine neue Notiz zu beginnen.",
  "Discard and create": "Verwerfen und erstellen",
  "Delete this note?": "Diese Notiz löschen?",
  Welcome: "Willkommen",
  "Sign-in": "Anmeldung",
  "AI models": "KI-Modelle",
  Review: "Überprüfen",
  "Your workspace": "Dein Workspace",
  "Get started": "Loslegen",
  "Setup could not be loaded.": "Die Einrichtung konnte nicht geladen werden.",
  "Enter a workspace name.": "Gib einen Workspace-Namen ein.",
  "Enter your display name.": "Gib deinen Anzeigenamen ein.",
  "Your progress could not be saved.":
    "Dein Fortschritt konnte nicht gespeichert werden.",
  "Setup unavailable": "Einrichtung nicht verfügbar",
  "Loading setup": "Einrichtung wird geladen",
  "Let’s make it yours.": "Richten wir es für dich ein.",
  "Make yourself at home.": "Fühl dich wie zu Hause.",
  "Your workspace, your team, your AI.": "Dein Workspace, dein Team, deine KI.",
  "A quick introduction to your workspace.":
    "Eine kurze Einführung in deinen Workspace.",
  "What we’ll set up": "Das richten wir ein",
  "Name and identity": "Name und Identität",
  "Your profile and access": "Dein Profil und Zugang",
  "OIDC · optional": "OIDC · optional",
  "Provider and model": "Anbieter und Modell",
  "Check and launch": "Prüfen und starten",
  "Progress saved automatically": "Fortschritt wird automatisch gespeichert",
  "Your workspace starts here.": "Dein Workspace beginnt hier.",
  "Make this workspace yours": "Gestalte deinen Workspace",
  "A space for your work": "Ein Ort für deine Arbeit",
  "Choose how your team signs in": "Wähle die Anmeldung für dein Team",
  "Connect your first AI model": "Verbinde dein erstes KI-Modell",
  "Ready for your first conversation": "Bereit für deine erste Unterhaltung",
  "Connect the essentials and you’re ready to go. We’ll guide you through each step; optional settings can wait until later.":
    "Verbinde das Wesentliche und lege los. Wir führen dich durch jeden Schritt; optionale Einstellungen können warten.",
  "Get to know your workspace and make sure you’re ready to start. Your administrator manages sign-in and shared AI models.":
    "Lerne deinen Workspace kennen und bereite alles für den Start vor. Dein Administrator verwaltet die Anmeldung und gemeinsame KI-Modelle.",
  "Create a home for your team": "Schaffe einen Ort für dein Team",
  "Choose how people sign in": "Wähle, wie sich Benutzer anmelden",
  "Bring your preferred AI": "Nutze deine bevorzugte KI",
  "Meet your workspace": "Lerne deinen Workspace kennen",
  "Start your first conversation": "Starte deine erste Unterhaltung",
  "Your administrator account is ready. You can change these settings later in Platform admin.":
    "Dein Administratorkonto ist bereit. Du kannst diese Einstellungen später in der Plattformverwaltung ändern.",
  "This is the shared space created with your administrator account. You can invite your team later in workspace settings.":
    "Dies ist der gemeinsame Bereich deines Administratorkontos. Du kannst dein Team später in den Workspace-Einstellungen einladen.",
  "Workspace name": "Workspace-Name",
  "Choose a name your team will recognize.":
    "Wähle einen Namen, den dein Team wiedererkennt.",
  "This is how your name appears to others. You can change it in your profile.":
    "So sehen andere deinen Namen. Du kannst ihn in deinem Profil ändern.",
  "Local sign-in is already available. Optionally connect your company’s identity provider using OIDC. Add its issuer URL and client credentials, then run the discovery test.":
    "Die lokale Anmeldung ist bereits verfügbar. Verbinde optional den Identitätsanbieter deines Unternehmens über OIDC. Füge die Issuer-URL und Client-Zugangsdaten hinzu und führe den Erkennungstest aus.",
  "You can continue with local sign-in and configure SSO later in Platform admin → Authentication.":
    "Du kannst mit der lokalen Anmeldung fortfahren und SSO später unter Plattformverwaltung → Authentifizierung einrichten.",
  "Connect a hosted provider or your own model server. Choose an LLM endpoint, select a chat model and test the connection. Global endpoints are shared across the installation.":
    "Verbinde einen gehosteten Anbieter oder deinen eigenen Modellserver. Wähle einen LLM-Endpunkt und ein Chatmodell und teste die Verbindung. Globale Endpunkte gelten für die gesamte Installation.",
  "Prefer to configure AI later? Continue to review; chat becomes available once a model is connected.":
    "Du möchtest die KI später einrichten? Fahre mit der Überprüfung fort. Der Chat ist verfügbar, sobald ein Modell verbunden ist.",
  "Your setup at a glance": "Deine Einrichtung auf einen Blick",
  "Signed in as": "Angemeldet als",
  "Local administrator account": "Lokales Administratorkonto",
  " · OIDC not configured": " · OIDC nicht konfiguriert",
  "A chat model is connected. Start a conversation and select your model in the composer.":
    "Ein Chatmodell ist verbunden. Starte eine Unterhaltung und wähle dein Modell im Eingabefeld.",
  "No chat model is configured yet.":
    "Es ist noch kein Chatmodell konfiguriert.",
  "AI still needs a model": "Der KI fehlt noch ein Modell",
  "You can finish setup now and add an endpoint later in Platform admin → Endpoints.":
    "Du kannst die Einrichtung jetzt abschließen und später unter Plattformverwaltung → Endpunkte einen Endpunkt hinzufügen.",
  "Ask your workspace administrator to connect an AI endpoint. You can still explore the workspace.":
    "Bitte deinen Workspace-Administrator, einen KI-Endpunkt zu verbinden. Du kannst den Workspace bereits erkunden.",
  "Manage team access in workspace settings. Return to Platform admin whenever you want to change authentication or shared models.":
    "Verwalte den Teamzugang in den Workspace-Einstellungen. In der Plattformverwaltung kannst du jederzeit die Authentifizierung oder gemeinsame Modelle ändern.",
  "Start with Chat in the sidebar. Your history keeps previous conversations; workspace settings show the shared models and tools available to you.":
    "Beginne mit Chat in der Seitenleiste. Dein Verlauf enthält frühere Unterhaltungen. In den Workspace-Einstellungen findest du die verfügbaren gemeinsamen Modelle und Tools.",
  "Open JustAI": "JustAI öffnen",
  "Finish without AI": "Ohne KI abschließen",
  "Open workspace": "Workspace öffnen",
  "Let’s get started": "Legen wir los",
  Overview: "Übersicht",
  Operations: "Betrieb",
  "Add endpoint": "Endpunkt hinzufügen",
  Access: "Zugriff",
  "Transfer ownership": "Inhaberschaft übertragen",
  "Delete workspace": "Workspace löschen",
  "Your year in JustAI": "Dein Jahr in JustAI",
  "actions across the last 365 days": "Aktionen in den letzten 365 Tagen",
  "active days": "aktive Tage",
  Mon: "Mo",
  Wed: "Mi",
  Fri: "Fr",
  Today: "Heute",
  "Activity over the last year": "Aktivität im letzten Jahr",
  Less: "Weniger",
  More: "Mehr",
  "Profile activity could not be loaded.":
    "Die Profilaktivität konnte nicht geladen werden.",
  "Account security details could not be loaded.":
    "Die Kontosicherheitsdaten konnten nicht geladen werden.",
  "The profile picture could not be uploaded.":
    "Das Profilbild konnte nicht hochgeladen werden.",
  "The profile picture could not be removed.":
    "Das Profilbild konnte nicht entfernt werden.",
  "Display name could not be updated.":
    "Der Anzeigename konnte nicht aktualisiert werden.",
  "Device could not be signed out.":
    "Das Gerät konnte nicht abgemeldet werden.",
  "Other devices could not be signed out.":
    "Andere Geräte konnten nicht abgemeldet werden.",
  "Current streak": "Aktuelle Serie",
  day: "Tag",
  "Longest streak": "Längste Serie",
  "Prompts sent": "Gesendete Prompts",
  "Agent runs": "Agenten-Ausführungen",
  "Productive weekday": "Produktivster Wochentag",
  "Your identity, activity, and creative footprint in JustAI.":
    "Deine Identität, Aktivität und kreativen Spuren in JustAI.",
  "Upload profile picture": "Profilbild hochladen",
  "Save display name": "Anzeigenamen speichern",
  "Cancel editing display name": "Bearbeitung des Anzeigenamens abbrechen",
  "Edit display name": "Anzeigenamen bearbeiten",
  "Platform administrator": "Plattformadministrator",
  "Workspace member": "Workspace-Mitglied",
  "Loading membership details…": "Mitgliedschaftsdetails werden geladen…",
  "Change photo": "Foto ändern",
  "Remove profile picture": "Profilbild entfernen",
  "Preview profile picture": "Profilbildvorschau",
  "The square crop keeps your face centered in account menus and member lists.":
    "Der quadratische Ausschnitt hält dein Gesicht in Kontomenüs und Mitgliederlisten zentriert.",
  "Profile picture preview": "Vorschau des Profilbilds",
  "Use this photo": "Dieses Foto verwenden",
  "Remove photo": "Foto entfernen",
  "Your profile will use initials everywhere until you upload a new picture.":
    "Bis du ein neues Bild hochlädst, werden überall deine Initialen angezeigt.",
  "Remove profile picture?": "Profilbild entfernen?",
  "At a glance": "Auf einen Blick",
  "A few signals from your work across JustAI.":
    "Einige Einblicke in deine Arbeit mit JustAI.",
  conversations: "Unterhaltungen",
  "minutes captured": "aufgezeichnete Minuten",
  "Threads you have started and shaped.":
    "Unterhaltungen, die du begonnen und gestaltet hast.",
  "Time turned into searchable transcripts.":
    "Zeit, die zu durchsuchbaren Transkripten wurde.",
  "Days you made something happen this year.":
    "Tage, an denen du dieses Jahr aktiv warst.",
  "Most-used saved agent by conversation.":
    "Am häufigsten verwendeter gespeicherter Agent nach Unterhaltung.",
  "Model used most often in completed runs.":
    "Am häufigsten verwendetes Modell in abgeschlossenen Ausführungen.",
  "First milestone ahead": "Der erste Meilenstein wartet",
  "Milestones based on your activity this year.":
    "Meilensteine auf Grundlage deiner Aktivität in diesem Jahr.",
  "Account security": "Kontosicherheit",
  "Manage your active devices and connected sign-in methods.":
    "Verwalte aktive Geräte und verknüpfte Anmeldemethoden.",
  "Sessions and devices": "Sitzungen und Geräte",
  "Review devices with access to your account.":
    "Prüfe Geräte mit Zugriff auf dein Konto.",
  "Loading sessions…": "Sitzungen werden geladen…",
  "No active sessions found.": "Keine aktiven Sitzungen gefunden.",
  "This device": "Dieses Gerät",
  "Last active": "Zuletzt aktiv",
  "Sign out other devices": "Andere Geräte abmelden",
  "Linked sign-in methods": "Verknüpfte Anmeldemethoden",
  "Identity providers connected to your account.":
    "Mit deinem Konto verknüpfte Identitätsanbieter.",
  "No external identity providers are linked.":
    "Keine externen Identitätsanbieter verknüpft.",
  Linked: "Verknüpft",
  "Data & privacy": "Daten & Datenschutz",
  "Workspace summary": "Workspace-Zusammenfassung",
  "Review activity, connected capacity, and workspace health.":
    "Überprüfe Aktivität, verbundene Kapazitäten und den Zustand des Workspace.",
  "AI infrastructure": "KI-Infrastruktur",
  "Configure the model providers and transcription services available here.":
    "Konfiguriere die hier verfügbaren Modellanbieter und Transkriptionsdienste.",
  "Index sources that can be attached to conversations and cited in answers.":
    "Indexiere Quellen, die an Unterhaltungen angehängt und in Antworten zitiert werden können.",
  "Connected tools": "Verbundene Tools",
  "Tools & MCP": "Tools & MCP",
  "Manage the remote tools and integrations available to assistants.":
    "Verwalte die externen Tools und Integrationen für Assistenten.",
  "Invite people and manage access for the active workspace.":
    "Lade Personen ein und verwalte den Zugriff auf den aktiven Workspace.",
  "Data controls": "Datenkontrolle",
  "Control retention, cleanup, and exports for your workspace data.":
    "Steuere Aufbewahrung, Bereinigung und Exporte deiner Workspace-Daten.",
  "Set chat defaults and review usage and reliability metrics.":
    "Lege Chat-Standardeinstellungen fest und prüfe Nutzungs- und Zuverlässigkeitskennzahlen.",
  "New workspace": "Neuer Workspace",
  "Add member": "Mitglied hinzufügen",
  "and everything available to its members.":
    "und alles, was seinen Mitgliedern zur Verfügung steht.",
  "Workspace settings sections": "Bereiche der Workspace-Einstellungen",
  "Members could not be loaded.":
    "Die Mitglieder konnten nicht geladen werden.",
  "Could not save changes": "Änderungen konnten nicht gespeichert werden",
  "Member directory": "Mitgliederverzeichnis",
  "People with access to": "Personen mit Zugriff auf",
  "Loading members…": "Mitglieder werden geladen…",
  "No members found.": "Keine Mitglieder gefunden.",
  Joined: "Beigetreten",
  Member: "Mitglied",
  Admin: "Administrator",
  Owner: "Inhaber",
  "Start a separate workspace for another team, project, or environment.":
    "Starte einen eigenen Workspace für ein anderes Team, Projekt oder eine andere Umgebung.",
  "Product team": "Produktteam",
  "Everyone you add will see the workspace’s conversations and shared integrations.":
    "Alle hinzugefügten Personen sehen die Unterhaltungen und geteilten Integrationen des Workspace.",
  "Rename workspace": "Workspace umbenennen",
  "Use a clear name so members can identify this workspace.":
    "Verwende einen eindeutigen Namen, damit Mitglieder diesen Workspace erkennen.",
  "Add workspace member": "Workspace-Mitglied hinzufügen",
  "The person must already have a JustAI account. Invitations by email can be added once mail delivery is configured.":
    "Die Person benötigt bereits ein JustAI-Konto. E-Mail-Einladungen können ergänzt werden, sobald der E-Mail-Versand eingerichtet ist.",
  "Account email": "Konto-E-Mail",
  "Adding…": "Wird hinzugefügt…",
  "Remove member": "Mitglied entfernen",
  "Members will lose access until a platform administrator restores the workspace. Existing data is retained.":
    "Mitglieder verlieren den Zugriff, bis ein Plattformadministrator den Workspace wiederherstellt. Bestehende Daten bleiben erhalten.",
  "You will lose access to this workspace. Existing workspace data remains available to its members.":
    "Du verlierst den Zugriff auf diesen Workspace. Bestehende Daten bleiben für seine Mitglieder verfügbar.",
  "Archive workspace": "Workspace archivieren",
  "Leave workspace": "Workspace verlassen",
  "This permanently removes the workspace and its data. Type the exact workspace name to confirm.":
    "Dies entfernt den Workspace und seine Daten endgültig. Gib zur Bestätigung den genauen Workspace-Namen ein.",
  "Could not open template": "Vorlage konnte nicht geöffnet werden",
  "Could not save template": "Vorlage konnte nicht gespeichert werden",
  "Could not delete template": "Vorlage konnte nicht gelöscht werden",
  "Save a template once, then ask for it by name in any chat. Your templates are private to you in this workspace.":
    "Speichere eine Vorlage und rufe sie in jedem Chat mit ihrem Namen auf. Deine Vorlagen sind in diesem Workspace nur für dich sichtbar.",
  "Add template": "Vorlage hinzufügen",
  "Search templates": "Vorlagen suchen",
  "Search templates…": "Vorlagen suchen…",
  "No matching templates": "Keine passenden Vorlagen",
  "Your reusable templates": "Deine wiederverwendbaren Vorlagen",
  "Upload a report, expense form, letter, spreadsheet, or presentation. Then ask: “Use my expense template with these receipts.”":
    "Lade einen Bericht, ein Ausgabenformular, einen Brief, eine Tabelle oder eine Präsentation hoch. Frage dann: „Verwende meine Ausgabenvorlage mit diesen Belegen.“",
  Revision: "Version",
  Original: "Original",
  "Edit template": "Vorlage bearbeiten",
  "Office and OpenDocument files keep their document structure. PDF forms can be filled; PDFs without form fields are reference material for a new document.":
    "Office- und OpenDocument-Dateien behalten ihre Dokumentstruktur. PDF-Formulare können ausgefüllt werden; PDFs ohne Formularfelder dienen als Referenz für ein neues Dokument.",
  "Travel expenses": "Reisekosten",
  "Replace original (optional)": "Original ersetzen (optional)",
  "Template file": "Vorlagendatei",
  "Up to 8 MB. Word, Excel, PowerPoint, OpenDocument, PDF, Markdown, text, CSV, HTML, JSON and XML. Convert older .doc, .xls, .ppt and .rtf files to a modern Office format first.":
    "Bis zu 8 MB. Word, Excel, PowerPoint, OpenDocument, PDF, Markdown, Text, CSV, HTML, JSON und XML. Konvertiere ältere .doc-, .xls-, .ppt- und .rtf-Dateien zuerst in ein modernes Office-Format.",
  "How to use this template": "So verwendest du diese Vorlage",
  "Describe required information, which fields or cells to fill, and rules the assistant should follow.":
    "Beschreibe die benötigten Informationen, auszufüllende Felder oder Zellen und Regeln für den Assistenten.",
  "Optional placeholders such as": "Optionale Platzhalter wie",
  "are supported. Existing paragraphs, spreadsheet cells and PDF form fields can also be filled without placeholders.":
    "werden unterstützt. Bestehende Absätze, Tabellenzellen und PDF-Formularfelder können auch ohne Platzhalter ausgefüllt werden.",
  "Reference PDF · creates a new document":
    "Referenz-PDF · erstellt ein neues Dokument",
  "Placeholders:": "Platzhalter:",
  "Save template": "Vorlage speichern",
  "The file exceeds 8 MB.": "Die Datei ist größer als 8 MB.",
  "The saved template will be removed. Files already generated from it remain available.":
    "Die gespeicherte Vorlage wird entfernt. Bereits daraus erstellte Dateien bleiben verfügbar.",
  "Delete template": "Vorlage löschen",
  Light: "Hell",
  Dark: "Dunkel",
  System: "System",
  "Choose color theme": "Farbschema wählen",
  Theme: "Farbschema",
  Appearance: "Darstellung",
  "This section could not be loaded.":
    "Dieser Bereich konnte nicht geladen werden.",
  "The JustAI workspace could not be loaded.":
    "Der JustAI-Workspace konnte nicht geladen werden.",
  "The conversation could not be updated.":
    "Die Unterhaltung konnte nicht aktualisiert werden.",
  "The conversation sharing setting could not be updated.":
    "Die Freigabe der Unterhaltung konnte nicht aktualisiert werden.",
  "The conversation could not be deleted.":
    "Die Unterhaltung konnte nicht gelöscht werden.",
  "The transcription session could not be deleted.":
    "Die Transkriptionssitzung konnte nicht gelöscht werden.",
  "Workspace unavailable": "Workspace nicht verfügbar",
  "Some workspace features need attention":
    "Einige Workspace-Funktionen erfordern Aufmerksamkeit",
  "Video transcription is disabled": "Video-Transkription ist deaktiviert",
  "Live transcription is disabled": "Live-Transkription ist deaktiviert",
  "This capability was intentionally disabled by a platform administrator.":
    "Diese Funktion wurde von einem Plattformadministrator deaktiviert.",
  "is disabled": "ist deaktiviert",
  "live transcription": "Live-Transkription",
  "” and its stored data will be permanently removed. This action cannot be undone.":
    "“ und die gespeicherten Daten werden endgültig entfernt. Diese Aktion kann nicht rückgängig gemacht werden.",
  "Loading JustAI…": "JustAI wird geladen…",
  "is currently disabled": "ist derzeit deaktiviert",
  "A platform administrator has intentionally disabled this capability. It will be available again when the platform control is enabled.":
    "Ein Plattformadministrator hat diese Funktion deaktiviert. Sie ist wieder verfügbar, sobald sie in der Plattformverwaltung aktiviert wird.",
  Home: "Startseite",
  Instructions: "Anweisungen",
  "Use endpoint default": "Endpunkt-Standard verwenden",
  "Use memory": "Erinnerungen verwenden",
  Authentication: "Authentifizierung",
  "Client ID": "Client-ID",
  Scopes: "Berechtigungsbereiche",
  "Authorization URL": "Autorisierungs-URL",
  "Token URL": "Token-URL",
  "Connecting…": "Verbindung wird hergestellt…",
  "Starting…": "Wird gestartet…",
  Enabled: "Aktiviert",
  "Not tested": "Nicht getestet",
  "Trusted read-only": "Vertrauenswürdig, nur lesend",
  Source: "Quelle",
  Duration: "Dauer",
  Actions: "Aktionen",
  "Turn transcripts into clear summaries, decisions, and action items.":
    "Verwandle Transkripte in klare Zusammenfassungen, Entscheidungen und Aufgaben.",
  "Explain architecture and implementation details using repository context.":
    "Erkläre Architektur und Implementierungsdetails anhand des Repository-Kontexts.",
  "Produce structured, source-aware briefs from attached material.":
    "Erstelle strukturierte, quellenbasierte Kurzberichte aus angehängtem Material.",
  "Assistant updated": "Assistent aktualisiert",
  "Assistant created": "Assistent erstellt",
  "Saved assistants": "Gespeicherte Assistenten",
  "Save instructions, memory defaults, context behavior, and model preferences for the kinds of work you repeat.":
    "Speichere Anweisungen, Erinnerungs- und Kontexteinstellungen sowie Modellpräferenzen für wiederkehrende Aufgaben.",
  "New assistant": "Neuer Assistent",
  "Assistant action failed": "Assistentenaktion fehlgeschlagen",
  "Start with a focused role": "Beginne mit einer klaren Rolle",
  "These starters are editable. Pick one to make your first saved assistant, or build one from scratch.":
    "Diese Vorlagen sind bearbeitbar. Wähle eine für deinen ersten gespeicherten Assistenten oder beginne von Grund auf.",
  "Memory on": "Erinnerungen aktiv",
  "Deep context default": "Tiefer Kontext als Standard",
  Version: "Version",
  "Ready for new chats": "Bereit für neue Chats",
  "Edit saved assistant": "Gespeicherten Assistenten bearbeiten",
  "New saved assistant": "Neuer gespeicherter Assistent",
  "This configuration is applied when you start a new conversation with the assistant.":
    "Diese Konfiguration gilt, wenn du eine neue Unterhaltung mit dem Assistenten beginnst.",
  "Meeting Editor": "Meeting-Redakteur",
  "What this assistant is best at": "Worin dieser Assistent besonders gut ist",
  "Describe the role, priorities, tone, and boundaries.":
    "Beschreibe Rolle, Prioritäten, Ton und Grenzen.",
  "These instructions are kept on the backend and added to the system context for this assistant.":
    "Diese Anweisungen werden im Backend gespeichert und dem Systemkontext dieses Assistenten hinzugefügt.",
  "Default endpoint": "Standard-Endpunkt",
  "Use workspace default": "Workspace-Standard verwenden",
  "Default model": "Standardmodell",
  "Private · only me": "Privat · nur ich",
  "Workspace · available to members": "Workspace · für Mitglieder verfügbar",
  "Create assistant": "Assistent erstellen",
  "Existing conversations keep their pinned version, but this reusable assistant will no longer be available for new chats.":
    "Bestehende Unterhaltungen behalten ihre festgelegte Version. Dieser wiederverwendbare Assistent steht jedoch nicht mehr für neue Chats zur Verfügung.",
  "Delete assistant": "Assistent löschen",
  Diarization: "Sprechertrennung",
  "Only me": "Nur ich",
  "Transcription model": "Transkriptionsmodell",
  "Provider capabilities could not be loaded.":
    "Die Anbieterfunktionen konnten nicht geladen werden.",
  "Endpoint updated": "Endpunkt aktualisiert",
  "Endpoint connected": "Endpunkt verbunden",
  "Endpoints could not be loaded.":
    "Die Endpunkte konnten nicht geladen werden.",
  "Remove endpoint?": "Endpunkt entfernen?",
  "Remove “": "Entferne „",
  "”? Existing conversations keep their stored messages, but new requests will no longer route here.":
    "“? Bestehende Unterhaltungen behalten ihre Nachrichten, aber neue Anfragen werden nicht mehr hierher geleitet.",
  "Remove endpoint": "Endpunkt entfernen",
  "Locked endpoints are managed by the platform and can only be changed in the Platform Admin catalog.":
    "Gesperrte Endpunkte werden von der Plattform verwaltet und können nur im Katalog der Plattformverwaltung geändert werden.",
  "Open the menu on a row to test, edit, or remove an endpoint.":
    "Öffne das Menü einer Zeile, um einen Endpunkt zu testen, zu bearbeiten oder zu entfernen.",
  "Add AI endpoint": "KI-Endpunkt hinzufügen",
  "Search endpoints": "Endpunkte suchen",
  "Search name, provider, model…": "Name, Anbieter oder Modell suchen…",
  "Filter endpoint type": "Nach Endpunkttyp filtern",
  All: "Alle",
  "Filter endpoint scope": "Nach Endpunktbereich filtern",
  "All scopes": "Alle Bereiche",
  Global: "Global",
  "Filter endpoint status": "Nach Endpunktstatus filtern",
  "Check failed": "Prüfung fehlgeschlagen",
  Healthy: "Funktionsfähig",
  Default: "Standard",
  "No capabilities configured": "Keine Funktionen konfiguriert",
  "Platform catalog": "Plattformkatalog",
  "Managed by platform": "Von Plattform verwaltet",
  Test: "Testen",
  "Test capabilities": "Funktionen testen",
  "Set default": "Als Standard festlegen",
  Disable: "Deaktivieren",
  Enable: "Aktivieren",
  "Endpoint inventory unavailable": "Endpunktübersicht nicht verfügbar",
  "No endpoints yet": "Noch keine Endpunkte",
  "No endpoints match these filters":
    "Keine Endpunkte entsprechen diesen Filtern",
  "JustAI could not load the endpoint catalog. Retry to check again.":
    "JustAI konnte den Endpunktkatalog nicht laden. Versuche es erneut.",
  "Connect a provider to make it available for model routing.":
    "Verbinde einen Anbieter, um ihn für das Modellrouting verfügbar zu machen.",
  "Try a different search or clear the filters.":
    "Versuche eine andere Suche oder setze die Filter zurück.",
  "Add your first": "Füge deinen ersten hinzu:",
  "diarization service": "Sprechertrennungsdienst",
  "model endpoint": "Modell-Endpunkt",
  "Clear filters": "Filter zurücksetzen",
  "Transcripts compared": "Transkripte abgeglichen",
  "{value0} voices recognized in {value1} transcripts.":
    "{value0} Stimmen in {value1} Transkripten erkannt.",
  "Compare your earlier transcripts with the library again":
    "Deine bisherigen Transkripte erneut mit der Bibliothek abgleichen",
  "Compare transcripts": "Transkripte abgleichen",
  "Voices compared": "Stimmen abgeglichen",
  "{value0} voices recognized.": "{value0} Stimmen erkannt.",
  "Compare voices with the speaker library":
    "Stimmen mit der Sprecherbibliothek abgleichen",
  "The Bundestag library is shared by all workspaces and maintained by platform admins. You can link transcript speakers to its profiles.":
    "Die Bundestag-Bibliothek gilt für alle Workspaces und wird von Plattformadmins gepflegt. Du kannst Sprecher aus Transkripten mit ihren Profilen verknüpfen.",
  "Connect and manage the MCP servers JustAI can use in your everyday work.":
    "Verbinde und verwalte die MCP-Server, die JustAI bei deiner täglichen Arbeit verwenden kann.",
  "Speaker separation": "Sprechertrennung",
  "Grammar polish": "Grammatikkorrektur",
  Speakers: "Sprecher",
  "Retry step": "Schritt erneut versuchen",
  "Browser tab audio": "Audio eines Browser-Tabs",
  "Meeting bot": "Meeting-Bot",
  "Automatic language": "Automatische Spracherkennung",
  Stop: "Stoppen",
  segments: "Abschnitte",
  "Search transcript": "Transkript durchsuchen",
  "Speaker name": "Sprechername",
  "Save speaker": "Sprecher speichern",
  Setup: "Einrichtung",
  Options: "Optionen",
  "Live transcription needs attention":
    "Live-Transkription erfordert Aufmerksamkeit",
  Hour: "Stunde",
  "Hour (24-hour)": "Stunde (24-Stunden-Format)",
  Minute: "Minute",
  "Local browser time ·": "Lokale Browserzeit ·",
  "· 24-hour format": "· 24-Stunden-Format",
  "Schedule capture": "Aufnahme planen",
  "JustAI connects automatically at the selected local time.":
    "JustAI verbindet sich automatisch zur ausgewählten lokalen Uhrzeit.",
  "Schedule livestream capture": "Livestream-Aufnahme planen",
  "Start time": "Startzeit",
  "End time": "Endzeit",
  "Without an end time, capture stops when the stream ends. Temporary disconnects are retried for 15 minutes; the eight-hour session limit remains the final safeguard.":
    "Ohne Endzeit endet die Aufnahme mit dem Stream. Bei vorübergehenden Unterbrechungen wird die Verbindung 15 Minuten lang erneut versucht. Die maximale Sitzungsdauer beträgt acht Stunden.",
  Microphone: "Mikrofon",
  "Capture an in-person conversation or your mic.":
    "Nimm ein Gespräch vor Ort oder dein Mikrofon auf.",
  "Browser tab or system": "Browser-Tab oder System",
  "Capture YouTube, TV, a webinar, or another tab.":
    "Nimm YouTube, Fernsehen, ein Webinar oder einen anderen Tab auf.",
  "Livestream link": "Livestream-Link",
  "Paste a livestream webpage or direct stream link.":
    "Füge eine Livestream-Seite oder einen direkten Stream-Link ein.",
  "Receive audio from Zoom, Meet, Teams, or a custom adapter.":
    "Empfange Audio von Zoom, Meet, Teams oder einem eigenen Adapter.",
  "This stream could not be checked.":
    "Dieser Stream konnte nicht geprüft werden.",
  "Checking livestream link…": "Livestream-Link wird geprüft…",
  "This laptop": "Dieser Laptop",
  "Audio input devices could not be listed.":
    "Die Audioeingabegeräte konnten nicht aufgelistet werden.",
  "Audio upload could not be completed.":
    "Der Audio-Upload konnte nicht abgeschlossen werden.",
  "This browser does not support browser tab or system audio capture.":
    "Dieser Browser unterstützt keine Aufnahme von Tab- oder Systemaudio.",
  "This browser does not support microphone capture.":
    "Dieser Browser unterstützt keine Mikrofonaufnahme.",
  "The transcription session could not be loaded.":
    "Die Transkriptionssitzung konnte nicht geladen werden.",
  "The transcription session could not be started.":
    "Die Transkriptionssitzung konnte nicht gestartet werden.",
  "The audio capture could not be started.":
    "Die Audioaufnahme konnte nicht gestartet werden.",
  "The transcription session could not be stopped.":
    "Die Transkriptionssitzung konnte nicht gestoppt werden.",
  "Join requests could not be refreshed.":
    "Die Beitrittsanfragen konnten nicht aktualisiert werden.",
  "The join request could not be updated.":
    "Die Beitrittsanfrage konnte nicht aktualisiert werden.",
  "The speaker name could not be saved.":
    "Der Sprechername konnte nicht gespeichert werden.",
  "The room code could not be copied.":
    "Der Raumcode konnte nicht kopiert werden.",
  "The room link could not be copied.":
    "Der Raumlink konnte nicht kopiert werden.",
  "A room code could not be generated.":
    "Ein Raumcode konnte nicht generiert werden.",
  "The live stream could not be connected.":
    "Der Livestream konnte nicht verbunden werden.",
  "The meeting bot source could not be created.":
    "Die Meeting-Bot-Quelle konnte nicht erstellt werden.",
  "The bot token could not be copied.":
    "Das Bot-Token konnte nicht kopiert werden.",
  "Listen to the room": "Im Raum zuhören",
  "Select a session from the sidebar, or start a new room.":
    "Wähle eine Sitzung in der Seitenleiste oder starte einen neuen Raum.",
  "Start a named session, capture browser audio, or connect an external stream or meeting bot.":
    "Starte eine benannte Sitzung, nimm Browseraudio auf oder verbinde einen externen Stream oder Meeting-Bot.",
  "Choose an audio source and how it is processed.":
    "Wähle eine Audioquelle und ihre Verarbeitung.",
  "Start session": "Sitzung starten",
  "Use browser tab audio": "Audio eines Browser-Tabs verwenden",
  "What do you want to capture?": "Was möchtest du aufnehmen?",
  "Pick the source that already has the audio. You can add more sources after the room is created.":
    "Wähle die Quelle, die bereits das Audio enthält. Nach dem Erstellen des Raums kannst du weitere Quellen hinzufügen.",
  "Audio source": "Audioquelle",
  "Audio stays under your control": "Du behältst die Kontrolle über dein Audio",
  "Browser sources ask for permission only when you start. Direct URLs are encrypted at rest, and meeting bots receive a scoped ingest credential.":
    "Browserquellen fragen erst beim Start nach einer Berechtigung. Direkte URLs werden verschlüsselt gespeichert und Meeting-Bots erhalten begrenzte Zugangsdaten zur Audioübertragung.",
  "Set up": "Einrichten",
  "Choose the microphone this browser should stream.":
    "Wähle das Mikrofon, das dieser Browser übertragen soll.",
  "Choose a tab, window, or screen in the browser picker.":
    "Wähle im Browser einen Tab, ein Fenster oder einen Bildschirm.",
  "Paste a livestream link. JustAI checks the source before you schedule it.":
    "Füge einen Livestream-Link ein. JustAI prüft die Quelle vor der Planung.",
  "Prepare a platform adapter or desktop companion to send meeting audio.":
    "Bereite einen Plattformadapter oder eine Desktop-Begleitapp zur Übertragung des Meeting-Audios vor.",
  "System default microphone": "Standardmikrofon des Systems",
  "Audio inputs": "Audioeingänge",
  "System default": "Systemstandard",
  "Permission is requested only after you press Start session.":
    "Die Berechtigung wird erst angefragt, wenn du „Sitzung starten“ drückst.",
  "Share audio from your browser": "Audio aus deinem Browser teilen",
  "Keep the tab, window, or screen open.":
    "Lass den Tab, das Fenster oder den Bildschirm geöffnet.",
  "Choose it in the native share picker.":
    "Wähle ihn im Freigabedialog des Systems.",
  "Turn on Share audio before confirming.":
    "Aktiviere vor der Bestätigung „Audio teilen“.",
  "Great for livestreams": "Ideal für Livestreams",
  "Open YouTube, a TV livestream, or a webinar in a tab, then share that tab’s audio. JustAI does not need the page URL.":
    "Öffne YouTube, einen TV-Livestream oder ein Webinar in einem Tab und teile dessen Audio. JustAI benötigt die Seiten-URL nicht.",
  "Source name": "Quellenname",
  "Paste a livestream webpage or a direct audio/video link. JustAI checks whether automatic capture is supported.":
    "Füge eine Livestream-Seite oder einen direkten Audio-/Videolink ein. JustAI prüft, ob eine automatische Aufnahme unterstützt wird.",
  "Meeting platform": "Meeting-Plattform",
  "Choose a platform": "Plattform wählen",
  "Adapter type": "Adaptertyp",
  "Custom / desktop adapter": "Eigener / Desktop-Adapter",
  "Meeting URL": "Meeting-URL",
  "Stored encrypted for your adapter. JustAI will not sign in to a third-party meeting for you.":
    "Wird für deinen Adapter verschlüsselt gespeichert. JustAI meldet sich nicht für dich bei einem externen Meeting an.",
  "Choose options": "Optionen wählen",
  "The defaults work for most sessions.":
    "Die Standardeinstellungen passen für die meisten Sitzungen.",
  "Session name": "Sitzungsname",
  "Separate speakers": "Sprecher trennen",
  "No speaker separation endpoint is configured.":
    "Kein Endpunkt für Sprechertrennung konfiguriert.",
  "Polish grammar": "Grammatik korrigieren",
  "Makes the text easier to read. The original wording stays available.":
    "Macht den Text besser lesbar. Der genaue Wortlaut bleibt erhalten.",
  "Shows who is talking.": "Zeigt, wer gerade spricht.",
  "Shows who is talking. Also saves the audio, encrypted.":
    "Zeigt, wer gerade spricht. Dafür wird der Ton verschlüsselt gespeichert.",
  "Recognize names": "Namen erkennen",
  "Only stores new voiceprints.": "Speichert nur neue Stimmprofile.",
  Picture: "Bild",
  "Set by a person": "Von einer Person festgelegt",
  "Led to the name": "Führte zum Namen",
  "Gave another name": "Nannte einen anderen Namen",
  "Not certain enough": "Nicht sicher genug",
  "How the name was found": "So kam der Name zustande",
  Use: "Übernehmen",
  "No name yet": "Noch kein Name",
  "A person set this name.": "Eine Person hat diesen Namen festgelegt.",
  "Is the name right?": "Stimmt der Name?",
  "Yes, the name is right": "Ja, der Name stimmt",
  "The plenary protocol settles the name.":
    "Das Plenarprotokoll entscheidet über den Namen.",
  "{value0} sources give the same name.":
    "{value0} Quellen nennen denselben Namen.",
  "One source gave this name.": "Eine Quelle hat diesen Namen genannt.",
  "It was not recorded where this name comes from.":
    "Woher dieser Name kommt, wurde nicht gespeichert.",
  "No source is certain enough. Choose a name if it is right.":
    "Keine Quelle ist sicher genug. Übernimm einen Namen, wenn er stimmt.",
  "No source found a name.": "Keine Quelle hat einen Namen gefunden.",
  "Another source disagrees.": "Eine andere Quelle widerspricht.",
  "From known voices, names shown on screen and what is said. Uncertain matches stay suggestions.":
    "Anhand bekannter Stimmen, eingeblendeter Namen und des Gesagten. Unsichere Treffer bleiben Vorschläge.",
  "From known voices and what is said. Uncertain matches stay suggestions.":
    "Anhand bekannter Stimmen und des Gesagten. Unsichere Treffer bleiben Vorschläge.",
  "From names shown on screen and what is said. Uncertain matches stay suggestions.":
    "Anhand eingeblendeter Namen und des Gesagten. Unsichere Treffer bleiben Vorschläge.",
  "No chat endpoint is configured.": "Kein Chat-Endpunkt konfiguriert.",
  "Record source audio": "Quellaudio aufzeichnen",
  "Encrypted, source-separated tracks. Default retention: 30 days.":
    "Verschlüsselte, nach Quellen getrennte Spuren. Standardaufbewahrung: 30 Tage.",
  "Advanced settings": "Erweiterte Einstellungen",
  "Transcription endpoint": "Transkriptions-Endpunkt",
  "Select a transcription endpoint": "Transkriptions-Endpunkt wählen",
  "Transcription providers": "Transkriptionsanbieter",
  "Speaker separation after capture": "Sprechertrennung nach der Aufnahme",
  "No speaker separation": "Keine Sprechertrennung",
  "Optional speaker separation": "Optionale Sprechertrennung",
  "Speaker providers": "Anbieter für Sprechertrennung",
  "Runs for each agenda topic shortly after it ends, otherwise after capture ends. Audio recording is required and enabled automatically.":
    "Läuft für jedes Thema der Tagesordnung kurz nach seinem Ende, sonst nach der Aufnahme. Die erforderliche Audioaufzeichnung wird automatisch aktiviert.",
  "Keep verbatim transcript": "Wortgetreues Transkript beibehalten",
  "Optional grammar polish": "Optionale Grammatikkorrektur",
  "Writing providers": "Schreibanbieter",
  "Runs automatically after speaker separation, when capture ends.":
    "Wird nach Aufnahmeende automatisch im Anschluss an die Sprechertrennung ausgeführt.",
  "What happens next": "Was als Nächstes passiert",
  "The browser opens its native share picker. Choose the tab or window and enable Share audio.":
    "Der Browser öffnet seinen Freigabedialog. Wähle den Tab oder das Fenster und aktiviere „Audio teilen“.",
  "The room starts first, then JustAI shows a one-time ingest token for your adapter. It does not automatically join the third-party meeting.":
    "Zuerst wird der Raum gestartet. Anschließend zeigt JustAI einmalig ein Übertragungstoken für deinen Adapter. Es tritt dem externen Meeting nicht automatisch bei.",
  "JustAI starts the decoder and reconnects automatically when the authorized live source or provider briefly drops.":
    "JustAI startet den Decoder und verbindet sich bei kurzen Unterbrechungen der autorisierten Livequelle oder des Anbieters automatisch erneut.",
  "The browser asks for microphone permission, then audio begins flowing into the room.":
    "Der Browser fragt nach der Mikrofonberechtigung. Anschließend wird Audio in den Raum übertragen.",
  "Capture a live stream": "Livestream aufnehmen",
  "Paste a public livestream link. JustAI finds supported streams and captures them automatically, without an open browser.":
    "Füge einen öffentlichen Livestream-Link ein. JustAI findet unterstützte Streams und nimmt sie automatisch ohne geöffneten Browser auf.",
  "Paste a livestream webpage or direct stream link. The link is stored encrypted and checked again when capture starts.":
    "Füge eine Livestream-Seite oder einen direkten Stream-Link ein. Der Link wird verschlüsselt gespeichert und beim Aufnahmestart erneut geprüft.",
  "Schedule stream": "Stream planen",
  "Connect stream": "Stream verbinden",
  "Connect a meeting bot": "Meeting-Bot verbinden",
  "Create a source credential for a platform adapter or desktop companion. JustAI handles transcription after the adapter sends its meeting audio.":
    "Erstelle Zugangsdaten für einen Plattformadapter oder eine Desktop-Begleitapp. JustAI transkribiert das vom Adapter gesendete Meeting-Audio.",
  "Ingest token": "Übertragungstoken",
  "This is shown once. Store it in the adapter’s secret manager.":
    "Wird nur einmal angezeigt. Speichere es im Geheimnisspeicher des Adapters.",
  "Copy bot ingest token": "Bot-Übertragungstoken kopieren",
  "Adapter setup": "Adapter-Einrichtung",
  "Give the adapter the ingest token above. It will exchange it for a short-lived connection and begin sending meeting audio.":
    "Übergib dem Adapter das obige Übertragungstoken. Er tauscht es gegen eine kurzlebige Verbindung und beginnt, Meeting-Audio zu senden.",
  "Advanced protocol details": "Erweiterte Protokolldetails",
  Done: "Fertig",
  "Saved encrypted for the adapter configuration; JustAI does not automatically sign in to third-party meetings.":
    "Für die Adapterkonfiguration verschlüsselt gespeichert. JustAI meldet sich nicht automatisch bei externen Meetings an.",
  "Create bot source": "Bot-Quelle erstellen",
  "Join this room": "Diesem Raum beitreten",
  "Share this persistent link. The microphone connects only after you approve the request here.":
    "Teile diesen dauerhaften Link. Das Mikrofon verbindet sich erst nach deiner Freigabe hier.",
  "Copy room link": "Raumlink kopieren",
  "New code": "Neuer Code",
  "Copy room code": "Raumcode kopieren",
  "Newest first": "Neueste zuerst",
  "By name": "Nach Name",
  "Choose Pyannote and enable voiceprint storage when creating a recording. Name speakers in the transcript.":
    "Wähle beim Erstellen einer Aufnahme Pyannote aus und aktiviere „Neue Stimmprofile speichern“. Die Namen vergibst du anschließend im Transkript.",
  "No voiceprints yet": "Noch keine Stimmprofile",
  "No speakers found": "Keine Sprecher gefunden",
  "Manage voiceprints for future recordings.":
    "Verwalte Stimmprofile für die Sprechererkennung in künftigen Aufnahmen.",
  "New speaker": "Sprecher anlegen",
  "Select existing speaker": "Vorhandenen Sprecher auswählen",
  "Speaker library": "Sprecherbibliothek",
  "Speaker library unavailable.": "Sprecherbibliothek nicht verfügbar.",
  "Voice match": "Stimmvorschlag",
  "Enable speaker library": "Sprecherbibliothek aktivieren",
  "Configure voice matching for all workspaces. Shortening retention also removes older samples.":
    "Stimmabgleich für alle Workspaces konfigurieren. Eine kürzere Aufbewahrungsfrist löscht auch bereits vorhandene ältere Proben.",
  "Only explicitly named samples are shared. Shared libraries stay within this workspace.":
    "Nur ausdrücklich benannte Proben werden innerhalb dieses Workspaces geteilt.",
  "Minimum speech duration (seconds)": "Mindestsprechdauer in Sekunden",
  "Suggestion threshold": "Schwellenwert für Vorschläge",
  "Automatic assignment threshold": "Schwellenwert für automatische Zuordnung",
  "Retention (days)": "Aufbewahrungsdauer in Tagen",
  "Similarity ranges from 0.01 to 1. Automatic assignment requires at least the suggestion threshold.":
    "Die Ähnlichkeit liegt zwischen 0,01 und 1. Der Wert für automatische Zuordnung muss mindestens so hoch sein wie der für Vorschläge.",
  "Allow voice recognition": "Stimmerkennung erlauben",
  "Allow new voiceprints": "Speicherung neuer Stimmprofile erlauben",
  "Personal libraries": "Persönliche Bibliotheken",
  "Shared workspace and Bundestag libraries":
    "Gemeinsame Workspace- und Bundestagsbibliotheken",
  "Let members manage shared samples":
    "Mitglieder dürfen gemeinsame Proben verwalten",
  "Disabled by the platform administrator.":
    "In der Plattformverwaltung deaktiviert.",
  "Check the values and thresholds.": "Bitte Werte und Schwellenwerte prüfen.",
  "Could not save settings.": "Einstellungen konnten nicht gespeichert werden.",
  Saving: "Wird gespeichert",
  Saved: "Gespeichert",
  "Recognize known speakers": "Bekannte Sprecher erkennen",
  "Compares voices with the speaker library and suggests names.":
    "Vergleicht Stimmen mit der Sprecherbibliothek und schlägt Namen vor.",
  "Apply clear matches automatically":
    "Eindeutige Treffer automatisch übernehmen",
  "Uncertain matches stay suggestions.":
    "Unsichere Treffer bleiben Vorschläge.",
  "Store new voiceprints": "Neue Stimmprofile speichern",
  "Encrypted, for every voice with enough speech. Add names later in the transcript.":
    "Verschlüsselt, für jede Stimme mit genug Redezeit. Namen ergänzt du später im Transkript.",
  "Speaker libraries are disabled for this workspace.":
    "Für diesen Workspace sind keine Sprecherbibliotheken freigeschaltet.",
  "Search speakers": "Sprecher suchen",
  "Enable storage during transcription, then name a sample using Rename speaker.":
    "Aktiviere beim Erstellen der Aufnahme die Speicherung und benenne die Probe im Transkript unter „Sprecher umbenennen“.",
  "Unnamed speaker": "Unbenannter Sprecher",
  "Sample saved": "Probe gespeichert",
  "Saving adds the name to the selected library immediately.":
    "Speichern fügt den Namen sofort zur ausgewählten Bibliothek hinzu.",
  "No new sample available.": "Keine neue Stimmprobe verfügbar.",
  "Manage saved voices": "Gespeicherte Stimmen verwalten",
  "Save voiceprint under this name": "Stimme unter diesem Namen speichern",
  "Saved samples": "Gespeicherte Proben",
  "Permanently delete this voiceprint?":
    "Dieses Stimmprofil endgültig löschen?",
  "Rename speaker": "Sprecher umbenennen",
  "This name is used throughout the finished transcript and its exports.":
    "Dieser Name wird im gesamten fertigen Transkript und seinen Exporten verwendet.",
  "Save name": "Namen speichern",
  "Verification failed.": "Überprüfung fehlgeschlagen.",
  "Relevant tools can now be surfaced automatically.":
    "Relevante Tools können jetzt automatisch angeboten werden.",
  "Add it to a chat when you want to use its tools.":
    "Füge ihn zu einem Chat hinzu, um seine Tools zu verwenden.",
  "Could not save MCP server. Check the backend and endpoint.":
    "Der MCP-Server konnte nicht gespeichert werden. Prüfe Backend und Endpunkt.",
  "The MCP server could not be updated.":
    "Der MCP-Server konnte nicht aktualisiert werden.",
  "Discovering tools…": "Tools werden ermittelt…",
  "MCP tool discovery failed. Check the endpoint and auth token.":
    "MCP-Tool-Erkennung fehlgeschlagen. Prüfe Endpunkt und Authentifizierungstoken.",
  "Testing connection…": "Verbindung wird getestet…",
  "The MCP server could not be removed.":
    "Der MCP-Server konnte nicht entfernt werden.",
  "MCP servers could not be loaded.":
    "Die MCP-Server konnten nicht geladen werden.",
  "Platform-managed MCP servers": "Von der Plattform verwaltete MCP-Server",
  "These servers are inherited by this workspace and can only be changed from the Platform Admin catalog.":
    "Diese Server werden vom Workspace übernommen und können nur im Katalog der Plattformverwaltung geändert werden.",
  "Platform-managed": "Von Plattform verwaltet",
  "Available automatically": "Automatisch verfügbar",
  "Credential stored": "Zugangsdaten gespeichert",
  "OAuth expired": "OAuth abgelaufen",
  "OAuth expiring soon": "OAuth läuft bald ab",
  "OAuth active": "OAuth aktiv",
  "OAuth connected": "OAuth verbunden",
  "OAuth not authorized": "OAuth nicht autorisiert",
  "Approval gated": "Freigabe erforderlich",
  "Protocol:": "Protokoll:",
  "Last test:": "Letzter Test:",
  "No tools discovered yet": "Noch keine Tools erkannt",
  "MCP action failed:": "MCP-Aktion fehlgeschlagen:",
  "Discover tools": "Tools ermitteln",
  "Test connection": "Verbindung testen",
  "Reconnect OAuth": "OAuth erneut verbinden",
  Authorize: "Autorisieren",
  "Edit server": "Server bearbeiten",
  "Remove read-only trust": "Vertrauen für Lesezugriff entfernen",
  "Trust read-only tools": "Tools mit Lesezugriff vertrauen",
  "Require manual attachment": "Manuelles Anhängen erfordern",
  "Make available automatically": "Automatisch verfügbar machen",
  "MCP server inventory unavailable": "MCP-Serverübersicht nicht verfügbar",
  "No MCP servers connected": "Keine MCP-Server verbunden",
  "JustAI could not load the MCP server catalog. Retry to check again.":
    "JustAI konnte den MCP-Serverkatalog nicht laden. Versuche es erneut.",
  "Add a remote server over Streamable HTTP or legacy HTTP+SSE. JustAI does not run arbitrary stdio processes from the web app.":
    "Füge einen externen Server über Streamable HTTP oder das ältere HTTP+SSE hinzu. JustAI führt keine beliebigen stdio-Prozesse aus der Web-App aus.",
  "Add a server": "Server hinzufügen",
  "Remove MCP server?": "MCP-Server entfernen?",
  "”? Existing conversations keep their messages, but this server and its tools will no longer be available for new calls.":
    "“? Bestehende Unterhaltungen behalten ihre Nachrichten. Dieser Server und seine Tools stehen jedoch nicht mehr für neue Aufrufe zur Verfügung.",
  "Remove server": "Server entfernen",
  "Edit MCP server": "MCP-Server bearbeiten",
  "Use the server's remote HTTP endpoint. Local stdio processes stay outside this web service boundary.":
    "Verwende den externen HTTP-Endpunkt des Servers. Lokale stdio-Prozesse bleiben außerhalb dieses Webdienstes.",
  "Selected MCP logo preview": "Vorschau des ausgewählten MCP-Logos",
  "Current logo": "Aktuelles Logo",
  "No logo selected": "Kein Logo ausgewählt",
  "PNG, JPEG, GIF, WebP, or ICO · Max 2 MB · optimized on upload":
    "PNG, JPEG, GIF, WebP oder ICO · Max. 2 MB · wird beim Upload optimiert",
  "Replace logo": "Logo ersetzen",
  "Choose logo": "Logo wählen",
  "Remove logo": "Logo entfernen",
  "Endpoint URL": "Endpunkt-URL",
  "Streamable HTTP is preferred; legacy HTTP+SSE is supported by the backend client.":
    "Streamable HTTP wird bevorzugt. Das ältere HTTP+SSE wird vom Backend-Client unterstützt.",
  "No auth": "Keine Authentifizierung",
  "Bearer token": "Bearer-Token",
  "No credential is sent to this server.":
    "An diesen Server werden keine Zugangsdaten gesendet.",
  "Sign in with the provider after saving; JustAI manages the access and refresh tokens.":
    "Melde dich nach dem Speichern beim Anbieter an. JustAI verwaltet Zugriffs- und Aktualisierungstokens.",
  "Auto-discovered from the server": "Automatisch vom Server ermittelt",
  "PKCE, resource indicators, metadata discovery, and encrypted token storage are handled by the backend. Manual URLs are an advanced compatibility override.":
    "PKCE, Ressourcenindikatoren, Metadatenerkennung und verschlüsselte Tokenspeicherung übernimmt das Backend. Manuelle URLs dienen als erweiterte Kompatibilitätseinstellung.",
  "Access token (optional)": "Zugriffstoken (optional)",
  "Leave blank to authorize after saving":
    "Leer lassen, um nach dem Speichern zu autorisieren",
  "Paste the token from your MCP provider":
    "Token deines MCP-Anbieters einfügen",
  "Leave blank to keep the stored token, or authorize again after saving.":
    "Leer lassen, um das gespeicherte Token beizubehalten, oder nach dem Speichern erneut autorisieren.",
  "Leave blank to authorize after saving.":
    "Leer lassen, um nach dem Speichern zu autorisieren.",
  "Leave blank to keep the stored token.":
    "Leer lassen, um das gespeicherte Token beizubehalten.",
  "Stored encrypted by JustAI.": "Von JustAI verschlüsselt gespeichert.",
  "Allowlisted tools": "Zugelassene Tools",
  "Comma-separated. Leave empty to inspect all discovered tools, subject to approval policy.":
    "Kommagetrennt. Leer lassen, um alle erkannten Tools gemäß Freigaberichtlinie zu prüfen.",
  "Let JustAI surface a small set of relevant tools without adding this server to every chat. Automatically selected calls always require approval.":
    "JustAI kann eine kleine Auswahl relevanter Tools anbieten, ohne diesen Server jedem Chat hinzuzufügen. Automatisch ausgewählte Aufrufe erfordern immer eine Freigabe.",
  "Privacy settings could not be loaded.":
    "Die Datenschutzeinstellungen konnten nicht geladen werden.",
  "Privacy settings unavailable": "Datenschutzeinstellungen nicht verfügbar",
  "Privacy action failed": "Datenschutzaktion fehlgeschlagen",
  "Choose how long your personal data in this workspace remains. A value of 0 means JustAI never removes it automatically.":
    "Lege fest, wie lange deine persönlichen Daten in diesem Workspace bleiben. Bei 0 entfernt JustAI sie nie automatisch.",
  "Save before running cleanup. It uses the last saved values.":
    "Speichere vor der Bereinigung. Sie verwendet die zuletzt gespeicherten Werte.",
  "Run cleanup now": "Jetzt bereinigen",
  Retention: "Aufbewahrung",
  "Delete archived chats after this many days.":
    "Archivierte Chats nach dieser Anzahl von Tagen löschen.",
  "Archived conversations": "Archivierte Unterhaltungen",
  "Remove your uploaded and imported knowledge sources.":
    "Hochgeladene und importierte Wissensquellen entfernen.",
  "Personal knowledge": "Persönliches Wissen",
  "Remove completed or failed transcript sessions and recordings.":
    "Abgeschlossene oder fehlgeschlagene Transkriptionssitzungen und Aufnahmen entfernen.",
  "Completed transcripts": "Abgeschlossene Transkripte",
  "Download conversations, messages, notes, memories, projects, and personal source metadata as JSON. Binary files, recordings, and message attachments are not included.":
    "Lade Unterhaltungen, Nachrichten, Notizen, Erinnerungen, Projekte und persönliche Quellenmetadaten als JSON herunter. Binärdateien, Aufnahmen und Nachrichtenanhänge sind nicht enthalten.",
  "Export your data": "Deine Daten exportieren",
  "Exports are generated on demand and are not stored by JustAI after the response completes.":
    "Exporte werden bei Bedarf erstellt und nach Abschluss der Antwort nicht von JustAI gespeichert.",
  "Data export": "Datenexport",
  "Preparing export…": "Export wird vorbereitet…",
  "Download data export": "Datenexport herunterladen",
  "Run retention cleanup now?": "Aufbewahrungsbereinigung jetzt ausführen?",
  "Data older than your retention limits will be permanently removed. Review the values above before continuing.":
    "Daten, die älter als deine Aufbewahrungsfristen sind, werden endgültig entfernt. Prüfe die obigen Werte, bevor du fortfährst.",
  "Run cleanup": "Bereinigung ausführen",
  "Waiting to start": "Wartet auf Start",
  "Skipping speaker separation": "Sprechertrennung wird übersprungen",
  "Combining transcript blocks": "Transkriptblöcke werden zusammengeführt",
  "messages ·": "Nachrichten ·",
  Polished: "Überarbeitet",
  "No matching lines": "Keine passenden Zeilen",
  "Try another word or clear the transcript search.":
    "Versuche ein anderes Wort oder setze die Transkriptsuche zurück.",
  "Clear search": "Suche zurücksetzen",
  "Waiting for the first slice": "Wartet auf den ersten Abschnitt",
  "Workers are transcribing in parallel. Preview lines will appear as output arrives.":
    "Worker transkribieren parallel. Vorschauzeilen erscheinen, sobald Ergebnisse eintreffen.",
  "No transcript yet": "Noch kein Transkript",
  "The transcript will appear here after video processing starts.":
    "Das Transkript erscheint hier nach Beginn der Videoverarbeitung.",
  "Speaker summary": "Sprecherübersicht",
  "1 speaker": "1 Sprecher",
  segment: "Abschnitt",
  "Source video": "Quellvideo",
  "The video will be available here once the upload has finished.":
    "Das Video steht hier nach Abschluss des Uploads zur Verfügung.",
  "Click a transcript line to seek":
    "Klicke auf eine Transkriptzeile, um zur Stelle zu springen",
  "Playback unavailable": "Wiedergabe nicht verfügbar",
  "Refresh link": "Link aktualisieren",
  "Transcript settings and coverage": "Transkripteinstellungen und Abdeckung",
  Messages: "Nachrichten",
  Grammar: "Grammatik",
  "The video transcription could not be loaded.":
    "Die Video-Transkription konnte nicht geladen werden.",
  "The video upload failed.": "Der Video-Upload ist fehlgeschlagen.",
  "The video upload could not be cancelled.":
    "Der Video-Upload konnte nicht abgebrochen werden.",
  "This processing step could not be retried.":
    "Dieser Verarbeitungsschritt konnte nicht erneut versucht werden.",
  "Speaker separation could not be skipped.":
    "Die Sprechertrennung konnte nicht übersprungen werden.",
  "Correct agenda item": "Tagesordnungspunkt korrigieren",
  "{value0} from {value1}": "{value0} ab {value1}",
  "{value0} from {value1} to {value2}": "{value0} von {value1} bis {value2}",
  "Speaker separation could not be started.":
    "Die Sprechertrennung konnte nicht gestartet werden.",
  "Speakers of this topic could not be separated":
    "Die Sprecher dieses Themas konnten nicht getrennt werden",
  "Separating the speakers of this topic":
    "Die Sprecher dieses Themas werden getrennt",
  "Until then, the whole topic is listed as one voice.":
    "Bis dahin wird das ganze Thema als eine Stimme angezeigt.",
  "Speakers are not separated yet": "Die Sprecher sind noch nicht getrennt",
  "Speakers are not separated for an edited transcript":
    "Bei einem bearbeiteten Transkript werden die Sprecher nicht getrennt",
  "This transcript was changed by hand, so speaker separation no longer replaces its speakers.":
    "Dieses Transkript wurde von Hand geändert, deshalb ersetzt die Sprechertrennung seine Sprecher nicht mehr.",
  "The speakers of this topic are separated shortly after it ends. Until then, the whole topic is listed as one voice.":
    "Die Sprecher dieses Themas werden kurz nach seinem Ende getrennt. Bis dahin wird das ganze Thema als eine Stimme angezeigt.",
  "The speaker separation was interrupted.":
    "Die Sprechertrennung wurde unterbrochen.",
  "The speaker separation of the sitting failed.":
    "Die Sprechertrennung der Sitzung ist fehlgeschlagen.",
  "The video playback link could not be refreshed.":
    "Der Link zur Videowiedergabe konnte nicht aktualisiert werden.",
  "Cancel upload": "Upload abbrechen",
  "Cancel transcription": "Transkription abbrechen",
  "Video transcription needs attention":
    "Video-Transkription erfordert Aufmerksamkeit",
  "Transcribe a video": "Video transkribieren",
  "Upload a prerecorded video and receive a timestamped transcript. Processing continues in the background.":
    "Lade ein aufgezeichnetes Video hoch und erhalte ein Transkript mit Zeitstempeln. Die Verarbeitung läuft im Hintergrund weiter.",
  "New video": "Neues Video",
  "Uploaded by": "Hochgeladen von",
  "Transcript display mode": "Transkriptanzeige",
  Verbatim: "Wortgetreu",
  "detected. Rename speakers and play a short sample from their first detected line.":
    "erkannt. Benenne Sprecher um und spiele eine kurze Hörprobe ihrer ersten erkannten Zeile ab.",
  "Stop sample": "Hörprobe stoppen",
  "Play speaker sample": "Sprecher-Hörprobe abspielen",
  "Samples play for up to 8 seconds in the source video.":
    "Hörproben werden bis zu 8 Sekunden im Quellvideo abgespielt.",
  "Samples become available when source video playback is ready.":
    "Hörproben sind verfügbar, sobald das Quellvideo abgespielt werden kann.",
  "Processing failed": "Verarbeitung fehlgeschlagen",
  "Upload complete": "Upload abgeschlossen",
  "Processing cancelled": "Verarbeitung abgebrochen",
  "Upload paused": "Upload pausiert",
  "Queue processing": "Verarbeitung einreihen",
  "Retry processing": "Verarbeitung erneut versuchen",
  "This upload is paused. Select the original video file to resume it.":
    "Dieser Upload ist pausiert. Wähle die ursprüngliche Videodatei, um ihn fortzusetzen.",
  "Select original video file": "Ursprüngliche Videodatei auswählen",
  "Upload a recording and choose how it is processed.":
    "Lade eine Aufnahme hoch und wähle ihre Verarbeitung.",
  Recording: "Aufnahme",
  "Preparing upload…": "Upload wird vorbereitet…",
  "Start upload": "Upload starten",
  "Choose a recording": "Aufnahme wählen",
  "Meetings, interviews, lectures — start with your video.":
    "Meetings, Interviews, Vorlesungen – beginne mit deinem Video.",
  "MP4, MOV, MKV, WebM and more": "MP4, MOV, MKV, WebM und mehr",
  "The defaults work for most recordings.":
    "Die Standardeinstellungen passen für die meisten Aufnahmen.",
  "Choose the ASR model used for the timestamped transcript.":
    "Wähle das Spracherkennungsmodell für das Transkript mit Zeitstempeln.",
  "Keep one transcript stream": "Einen Transkriptstrom beibehalten",
  "Diarization providers": "Anbieter für Sprechertrennung",
  "Separate speakers in the transcript when a diarization endpoint is available.":
    "Trennt Sprecher im Transkript, wenn ein Endpunkt zur Sprechertrennung verfügbar ist.",
  "Choose the diarization model used to identify speakers.":
    "Wähle das Modell zur Sprechererkennung.",
  "Speaker separation model": "Modell zur Sprechertrennung",
  "Grammar polishing": "Grammatikkorrektur",
  "Chat providers": "Chatanbieter",
  "The original ASR output stays available under Verbatim.":
    "Die ursprüngliche Spracherkennung bleibt unter „Wortgetreu“ verfügbar.",
  "Choose the chat model used to polish the transcript.":
    "Wähle das Chatmodell zur Überarbeitung des Transkripts.",
  "Grammar model": "Grammatikmodell",
  "This name is shown for every transcript line attributed to this speaker.":
    "Dieser Name wird bei jeder Transkriptzeile dieses Sprechers angezeigt.",
  "Cancel this video?": "Dieses Video abbrechen?",
  "This stops the upload and cancels transcription. A completed upload is retained so you can still view the source or retry it.":
    "Dies stoppt den Upload und bricht die Transkription ab. Ein abgeschlossener Upload bleibt erhalten, damit du die Quelle ansehen oder es erneut versuchen kannst.",
  "Keep processing": "Verarbeitung fortsetzen",
  "Skip speaker separation?": "Sprechertrennung überspringen?",
  "The transcript and timestamps will be kept, but this video will not receive automatic speaker labels.":
    "Transkript und Zeitstempel bleiben erhalten. Dieses Video erhält jedoch keine automatischen Sprecherkennzeichnungen.",
  "Keep speaker separation": "Sprechertrennung beibehalten",
  "Skip separation": "Trennung überspringen",
  "Live transcript preview": "Live-Transkriptvorschau",
  "Recent output from active workers. The final fused transcript will replace this preview.":
    "Aktuelle Ausgabe aktiver Worker. Das endgültige zusammengeführte Transkript ersetzt diese Vorschau.",
  "Loading available models…": "Verfügbare Modelle werden geladen…",
  "Endpoint default": "Endpunkt-Standard",
  "Processing completed with warnings":
    "Verarbeitung mit Warnungen abgeschlossen",
  "Processing complete": "Verarbeitung abgeschlossen",
  "Processing stopped": "Verarbeitung gestoppt",
  "Preparing audio": "Audio wird vorbereitet",
  "Transcribing your recording": "Deine Aufnahme wird transkribiert",
  "Queued for transcription": "Wartet auf Transkription",
  "Preparing video": "Video wird vorbereitet",
  "Skipping…": "Wird übersprungen…",
  "Skip speaker separation": "Sprechertrennung überspringen",
  "View partial transcript": "Teiltranskript anzeigen",
  "Collapse video processing pipeline": "Videoverarbeitung einklappen",
  "Expand video processing pipeline": "Videoverarbeitung ausklappen",
  "Hide output": "Ausgabe ausblenden",
  "Step output": "Schrittergebnis",
  "Video upload progress": "Video-Uploadfortschritt",
  "Video processing pipeline": "Videoverarbeitung",
  Realtime: "Echtzeit",
  "Native and connected agents": "Native und verbundene Agenten",
  "Rooms and transcripts": "Räume und Transkripte",
  "Upload and transcribe videos": "Videos hochladen und transkribieren",
  "Reusable document templates": "Wiederverwendbare Dokumentvorlagen",
  "Folders, files, and transcripts": "Ordner, Dateien und Transkripte",
  "Manage MCP connections and tools": "MCP-Verbindungen und Tools verwalten",
  "Start a new conversation": "Neue Unterhaltung starten",
  "Create a live transcription room": "Live-Transkriptionsraum erstellen",
  "Upload and transcribe a video": "Video hochladen und transkribieren",
  Capture: "Aufnehmen",
  Yesterday: "Gestern",
  "Previous 7 days": "Letzte 7 Tage",
  "Previous 30 days": "Letzte 30 Tage",
  Older: "Älter",
  "Let specialist agents analyze one storage folder, then synthesize a daily brief.":
    "Lass spezialisierte Agenten einen Speicherordner analysieren und einen täglichen Kurzbericht erstellen.",
  "Research a question, then synthesize the findings.":
    "Recherchiere eine Frage und fasse die Ergebnisse zusammen.",
  "Turn a transcript into decisions and next steps.":
    "Verwandle ein Transkript in Entscheidungen und nächste Schritte.",
  "Review source material, then produce an editorial pass.":
    "Prüfe Quellmaterial und erstelle eine redaktionelle Überarbeitung.",
  "Parallel political and economic analysis of the latest files in a storage folder.":
    "Parallele politische und wirtschaftliche Analyse der neuesten Dateien eines Speicherordners.",
  "Extract decisions, owners, and next steps from a transcript.":
    "Extrahiere Entscheidungen, Verantwortliche und nächste Schritte aus einem Transkript.",
  "Review source material and turn the findings into an editorial pass.":
    "Prüfe Quellmaterial und überarbeite es anhand der Ergebnisse redaktionell.",
  "Research a question, then synthesize a source-aware brief.":
    "Recherchiere eine Frage und erstelle einen quellenbasierten Kurzbericht.",
  "Automatic for trusted read-only":
    "Automatisch bei vertrauenswürdigem Lesezugriff",
  "Always review": "Immer prüfen",
  "Workspace shared": "Im Workspace geteilt",
  "Workspace connection": "Workspace-Verbindung",
  "Private connection": "Private Verbindung",
  "The agent workspace could not be loaded.":
    "Der Agenten-Workspace konnte nicht geladen werden.",
  "Native agent updated": "Nativer Agent aktualisiert",
  "Native agent created": "Nativer Agent erstellt",
  "Agent Card discovery failed.": "Agent-Card-Erkennung fehlgeschlagen.",
  "Remote agent updated": "Externer Agent aktualisiert",
  "Remote agent connected": "Externer Agent verbunden",
  "Workflow validation failed.": "Workflow-Validierung fehlgeschlagen.",
  "The workflow could not be saved.":
    "Der Workflow konnte nicht gespeichert werden.",
  "Agent deleted": "Agent gelöscht",
  "Connection removed": "Verbindung entfernt",
  "Workflow deleted": "Workflow gelöscht",
  "Agent could not be deleted": "Agent konnte nicht gelöscht werden",
  "Connection could not be removed": "Verbindung konnte nicht entfernt werden",
  "Workflow could not be deleted": "Workflow konnte nicht gelöscht werden",
  "The agent could not be deleted.": "Der Agent konnte nicht gelöscht werden.",
  "The connection could not be removed.":
    "Die Verbindung konnte nicht entfernt werden.",
  "The workflow could not be deleted.":
    "Der Workflow konnte nicht gelöscht werden.",
  "Agents are disabled": "Agenten sind deaktiviert",
  "The platform administrator disabled new agent runs and scheduling. Existing agents, workflows, and run history remain inspectable.":
    "Der Plattformadministrator hat neue Agenten-Ausführungen und Zeitpläne deaktiviert. Bestehende Agenten, Workflows und der Ausführungsverlauf bleiben einsehbar.",
  "Agent workspace": "Agenten-Workspace",
  "Manage your team of agents, design workflows, and monitor execution.":
    "Verwalte dein Agententeam, gestalte Workflows und überwache die Ausführung.",
  "Connect remote": "Externen Agenten verbinden",
  "New native agent": "Neuer nativer Agent",
  "New workflow": "Neuer Workflow",
  "Agent workspace needs attention":
    "Agenten-Workspace erfordert Aufmerksamkeit",
  "Agent workspace sections": "Bereiche des Agenten-Workspace",
  Workflows: "Workflows",
  Runs: "Ausführungen",
  "Loading agents…": "Agenten werden geladen…",
  "Edit native agent": "Nativen Agenten bearbeiten",
  "Create native agent": "Nativen Agenten erstellen",
  "Native agents use JustAI’s configured model, memory, MCP permissions, and conversation runtime.":
    "Native Agenten verwenden das konfigurierte JustAI-Modell, Erinnerungen, MCP-Berechtigungen und die Unterhaltungslaufzeit.",
  "Could not save native agent":
    "Nativer Agent konnte nicht gespeichert werden",
  "Research lead": "Rechercheleitung",
  "What this agent is good at": "Worin dieser Agent gut ist",
  "Act as a careful research editor…":
    "Arbeite als sorgfältiger Recherche-Redakteur…",
  "These instructions are versioned. Existing conversations keep their pinned version.":
    "Diese Anweisungen sind versioniert. Bestehende Unterhaltungen behalten ihre festgelegte Version.",
  "Chat endpoint": "Chat-Endpunkt",
  "Workspace default": "Workspace-Standard",
  "Model override": "Abweichendes Modell",
  "Include the user’s approved persistent preferences.":
    "Beziehe die vom Benutzer freigegebenen dauerhaften Präferenzen ein.",
  "Use deep context": "Tiefen Kontext verwenden",
  "Use attached workspace context when available.":
    "Verwende angehängten Workspace-Kontext, falls verfügbar.",
  "Delegation allowlist": "Zugelassene Delegationsziele",
  "Only these agents may be selected by":
    "Nur diese Agenten dürfen ausgewählt werden durch",
  "Create another agent to enable delegation.":
    "Erstelle einen weiteren Agenten, um Delegation zu ermöglichen.",
  "Create agent": "Agent erstellen",
  "Configure A2A agent": "A2A-Agent konfigurieren",
  "Connect an A2A agent": "A2A-Agent verbinden",
  "JustAI makes outbound A2A 1.0 HTTP+JSON/SSE calls. Credentials are encrypted and never included in cards, prompts, logs, or audit details.":
    "JustAI sendet ausgehende A2A-1.0-Aufrufe über HTTP+JSON/SSE. Zugangsdaten werden verschlüsselt und nie in Cards, Prompts, Logs oder Prüfdetails aufgenommen.",
  "Could not save remote agent":
    "Externer Agent konnte nicht gespeichert werden",
  "Vendor research agent": "Externer Recherche-Agent",
  "Connection scope": "Verbindungsbereich",
  "Workspace agents require a workspace connection. Shared connections are managed by owners and admins.":
    "Workspace-Agenten benötigen eine Workspace-Verbindung. Gemeinsame Verbindungen werden von Inhabern und Administratoren verwaltet.",
  "A2A endpoint URL": "A2A-Endpunkt-URL",
  "Discovering…": "Wird ermittelt…",
  Discover: "Ermitteln",
  "Private network targets are controlled by the backend safe-dial policy.":
    "Ziele in privaten Netzwerken unterliegen der Richtlinie für sichere Verbindungen des Backends.",
  "No authentication": "Keine Authentifizierung",
  "API key": "API-Schlüssel",
  "HTTP Basic / auth header": "HTTP Basic / Authentifizierungsheader",
  "mTLS certificate": "mTLS-Zertifikat",
  Username: "Benutzername",
  "Client secret": "Client-Secret",
  "Client certificate": "Client-Zertifikat",
  "Private key": "Privater Schlüssel",
  "Trust read-only operations": "Leseoperationen vertrauen",
  "Only enable this for a connection you control. Otherwise remote runs pause for approval.":
    "Aktiviere dies nur für eine Verbindung unter deiner Kontrolle. Andernfalls pausieren externe Ausführungen zur Freigabe.",
  "Save encrypted connection": "Verbindung verschlüsselt speichern",
  "Run workflow": "Workflow ausführen",
  "Provide the values declared by this workflow. They are captured with the immutable run snapshot and passed only to mapped nodes.":
    "Gib die für diesen Workflow definierten Werte an. Sie werden im unveränderlichen Ausführungsabbild erfasst und nur zugeordneten Knoten übergeben.",
  "Enter a value": "Wert eingeben",
  "This workflow has no declared inputs. Add a “Workflow input” binding to a node if the run should accept a value.":
    "Dieser Workflow hat keine definierten Eingaben. Füge einem Knoten eine „Workflow-Eingabe“ hinzu, wenn die Ausführung einen Wert annehmen soll.",
  "Start run": "Ausführung starten",
  "Existing conversations keep their pinned agent version. New runs will no longer be able to select this agent.":
    "Bestehende Unterhaltungen behalten ihre festgelegte Agentenversion. Neue Ausführungen können diesen Agenten nicht mehr auswählen.",
  "Remote agents using this connection may stop working. This cannot be undone.":
    "Externe Agenten mit dieser Verbindung funktionieren möglicherweise nicht mehr. Dies kann nicht rückgängig gemacht werden.",
  "Existing runs stay inspectable, but this workflow will no longer be available for new runs or schedules.":
    "Bestehende Ausführungen bleiben einsehbar. Dieser Workflow steht jedoch nicht mehr für neue Ausführungen oder Zeitpläne zur Verfügung.",
  "Remove connection": "Verbindung entfernen",
  "Delete agent": "Agent löschen",
  "Delete workflow": "Workflow löschen",
  "Agent directory": "Agentenverzeichnis",
  "Reusable specialists and connected remote agents.":
    "Wiederverwendbare Spezialisten und verbundene externe Agenten.",
  "Search agents": "Agenten suchen",
  "Search agents…": "Agenten suchen…",
  "No agents match your search.": "Keine Agenten entsprechen deiner Suche.",
  "Connected A2A agent": "Verbundener A2A-Agent",
  "Native JustAI agent": "Nativer JustAI-Agent",
  Native: "Nativ",
  "Credential saved": "Zugangsdaten gespeichert",
  "Credential missing": "Zugangsdaten fehlen",
  "JustAI runtime": "JustAI-Laufzeit",
  "Can delegate to": "Kann delegieren an",
  "allowlisted agent": "zugelassener Agent",
  "No delegation targets configured.": "Keine Delegationsziele konfiguriert.",
  "No agents yet": "Noch keine Agenten",
  "Create a native specialist or connect an A2A agent. Both can be selected in chat and placed in workflows.":
    "Erstelle einen nativen Spezialisten oder verbinde einen A2A-Agenten. Beide können im Chat ausgewählt und in Workflows verwendet werden.",
  Connections: "Verbindungen",
  "Encrypted remote access shared by the workspace or kept personal.":
    "Verschlüsselter externer Zugang, gemeinsam im Workspace oder persönlich.",
  configured: "konfiguriert",
  "Needs attention": "Erfordert Aufmerksamkeit",
  Tested: "Getestet",
  "No remote connections configured.":
    "Keine externen Verbindungen konfiguriert.",
  "Workflow library": "Workflow-Bibliothek",
  "Reusable workflows for your team. Select a workflow to open the builder.":
    "Wiederverwendbare Workflows für dein Team. Wähle einen Workflow, um den Editor zu öffnen.",
  "Search workflows": "Workflows suchen",
  "Search workflows…": "Workflows suchen…",
  "nodes ·": "Knoten ·",
  "Next run:": "Nächste Ausführung:",
  "No saved workflows.": "Keine gespeicherten Workflows.",
  "Start from a template": "Mit einer Vorlage beginnen",
  "Design the flow, configure each step, then validate and run.":
    "Gestalte den Ablauf, konfiguriere jeden Schritt, validiere ihn und starte die Ausführung.",
  "Exit full screen editor": "Vollbildeditor schließen",
  "Open full screen editor": "Vollbildeditor öffnen",
  "Exit full screen": "Vollbild beenden",
  "Full screen": "Vollbild",
  "Validating…": "Wird validiert…",
  Validate: "Validieren",
  Run: "Ausführen",
  "Workflow needs attention": "Workflow erfordert Aufmerksamkeit",
  "Workflow ready": "Workflow bereit",
  "Workflow setup": "Workflow-Einrichtung",
  "Workflow editor sections": "Bereiche des Workflow-Editors",
  Build: "Erstellen",
  Schedule: "Zeitplan",
  "Execution graph": "Ausführungsgraph",
  "Drag nodes; connect bottom handles to top handles.":
    "Ziehe Knoten und verbinde untere Anschlüsse mit oberen Anschlüssen.",
  "Auto layout": "Automatisch anordnen",
  "Agent node": "Agentenknoten",
  "Connect nodes using the handles on the canvas.":
    "Verbinde Knoten über die Anschlüsse auf der Arbeitsfläche.",
  "Research then synthesize": "Recherchieren und zusammenfassen",
  "Enter a name so this workflow can be saved and found later.":
    "Gib einen Namen ein, damit dieser Workflow gespeichert und später gefunden werden kann.",
  Timezone: "Zeitzone",
  "What this workflow produces": "Was dieser Workflow erzeugt",
  "Create a custom workflow": "Eigenen Workflow erstellen",
  "Start with a node, add a second agent, connect them, and run a parallel or fan-in graph with durable progress.":
    "Beginne mit einem Knoten, füge einen zweiten Agenten hinzu und verbinde sie. Starte einen parallelen oder zusammenführenden Graphen mit dauerhaft gespeichertem Fortschritt.",
  "Select a node to configure its agent, context, and safety policy.":
    "Wähle einen Knoten, um Agent, Kontext und Sicherheitsrichtlinie zu konfigurieren.",
  "Node configuration": "Knotenkonfiguration",
  "Remove selected node": "Ausgewählten Knoten entfernen",
  "Select an agent": "Agenten auswählen",
  Instruction: "Anweisung",
  "Output format": "Ausgabeformat",
  "Response only": "Nur Antwort",
  "The final response is saved as a downloadable file. Agents can also create files when instructed.":
    "Die endgültige Antwort wird als herunterladbare Datei gespeichert. Agenten können auf Anweisung auch Dateien erstellen.",
  "Safety & execution": "Sicherheit & Ausführung",
  Approval: "Freigabe",
  "Auto trusted read-only":
    "Vertrauenswürdigen Lesezugriff automatisch erlauben",
  "Max attempts": "Maximale Versuche",
  "Node timeout (seconds)": "Knoten-Zeitlimit (Sekunden)",
  "Input & output mappings": "Eingabe- & Ausgabezuordnungen",
  "Input and output mappings": "Eingabe- und Ausgabezuordnungen",
  "Give this node named values from the workflow run or a connected previous node.":
    "Übergib diesem Knoten benannte Werte aus der Workflow-Ausführung oder einem verbundenen Vorgängerknoten.",
  "Add mapping": "Zuordnung hinzufügen",
  "Previous output": "Vorherige Ausgabe",
  "Workflow input": "Workflow-Eingabe",
  "Previous node": "Vorheriger Knoten",
  "Choose a connected node": "Verbundenen Knoten wählen",
  "Output path (optional)": "Ausgabepfad (optional)",
  "No mappings yet. Nodes receive the workflow context by default.":
    "Noch keine Zuordnungen. Knoten erhalten standardmäßig den Workflow-Kontext.",
  "Context & permissions": "Kontext & Berechtigungen",
  "These agents may be selected by this node when it delegates work.":
    "Diese Agenten darf der Knoten bei der Delegation von Aufgaben auswählen.",
  "Add another agent to enable delegation.":
    "Füge einen weiteren Agenten hinzu, um Delegation zu ermöglichen.",
  "MCP grants": "MCP-Berechtigungen",
  "Only selected servers and tools enter this node’s immutable context scope.":
    "Nur ausgewählte Server und Tools werden in den unveränderlichen Kontextbereich dieses Knotens aufgenommen.",
  "No MCP servers connected.": "Keine MCP-Server verbunden.",
  "Storage folder grants": "Speicherordner-Berechtigungen",
  "Every run reads the current contents of the selected folder and all of its subfolders. The resolved files are frozen in the run snapshot for auditability.":
    "Jede Ausführung liest den aktuellen Inhalt des ausgewählten Ordners und aller Unterordner. Die ermittelten Dateien werden zur Nachvollziehbarkeit im Ausführungsabbild festgehalten.",
  "Create a folder in Storage first.":
    "Erstelle zuerst einen Ordner im Speicher.",
  "Individual file grants": "Einzeldatei-Berechtigungen",
  "No knowledge sources available.": "Keine Wissensquellen verfügbar.",
  "Additional context references": "Zusätzliche Kontextreferenzen",
  "Optional comma-separated IDs or tool names. Access is evaluated at run time and remains scoped to this node.":
    "Optionale kommagetrennte IDs oder Tool-Namen. Der Zugriff wird zur Laufzeit geprüft und bleibt auf diesen Knoten beschränkt.",
  "Repository IDs": "Repository-IDs",
  "Note IDs": "Notiz-IDs",
  "Transcription session IDs": "Transkriptionssitzungs-IDs",
  "MCP tool names": "MCP-Tool-Namen",
  "Daily, weekly, and monthly recurrence use the workflow timezone.":
    "Tägliche, wöchentliche und monatliche Wiederholungen verwenden die Workflow-Zeitzone.",
  "Enable schedule": "Zeitplan aktivieren",
  Recurrence: "Wiederholung",
  "Manual only": "Nur manuell",
  Daily: "Täglich",
  Weekly: "Wöchentlich",
  Monthly: "Monatlich",
  Every: "Alle",
  Weekday: "Wochentag",
  "Day of month": "Tag des Monats",
  Time: "Uhrzeit",
  "The run could not be loaded.": "Die Ausführung konnte nicht geladen werden.",
  "The run could not be cancelled.":
    "Die Ausführung konnte nicht abgebrochen werden.",
  "The run could not be retried.":
    "Die Ausführung konnte nicht erneut gestartet werden.",
  "Older runs could not be loaded.":
    "Ältere Ausführungen konnten nicht geladen werden.",
  "Chat delegation": "Chat-Delegation",
  "Loaded runs": "Geladene Ausführungen",
  "In progress": "In Bearbeitung",
  "Run history": "Ausführungsverlauf",
  "Track execution, investigate failures, and review approvals.":
    "Verfolge Ausführungen, untersuche Fehler und prüfe Freigaben.",
  "Search runs": "Ausführungen suchen",
  "Filter run status": "Nach Ausführungsstatus filtern",
  "Workflow / run": "Workflow / Ausführung",
  Status: "Status",
  Started: "Gestartet",
  "Cancel this run before deleting it":
    "Brich diese Ausführung vor dem Löschen ab",
  "Delete run": "Ausführung löschen",
  "Run history pagination": "Seitennavigation des Ausführungsverlaufs",
  "· 25 per page": "· 25 pro Seite",
  Previous: "Zurück",
  Page: "Seite",
  Next: "Weiter",
  "Load older runs": "Ältere Ausführungen laden",
  "No runs match your search.": "Keine Ausführungen entsprechen deiner Suche.",
  "Run details": "Ausführungsdetails",
  "Execution, results, and approvals. Your place in the run history is preserved.":
    "Ausführung, Ergebnisse und Freigaben. Deine Position im Ausführungsverlauf bleibt erhalten.",
  "Loading run details…": "Ausführungsdetails werden geladen…",
  "Delete this run?": "Diese Ausführung löschen?",
  "This permanently removes the run, its execution events, approvals, and generated artifacts. This cannot be undone.":
    "Dies entfernt die Ausführung, ihre Ereignisse, Freigaben und erzeugten Artefakte endgültig. Dies kann nicht rückgängig gemacht werden.",
  "No runs yet": "Noch keine Ausführungen",
  "Run a workflow or delegate from chat and progress will appear here.":
    "Starte einen Workflow oder delegiere aus dem Chat. Der Fortschritt erscheint hier.",
  "Run summary": "Ausführungsübersicht",
  "Nodes successful": "Erfolgreiche Knoten",
  Health: "Zustand",
  "All successful": "Alle erfolgreich",
  "Approvals required": "Freigaben erforderlich",
  "The action hash is checked server-side before the decision is accepted.":
    "Der Aktionshash wird serverseitig geprüft, bevor die Entscheidung angenommen wird.",
  "Node status": "Knotenstatus",
  "Outcome and duration for every task in this run.":
    "Ergebnis und Dauer jeder Aufgabe dieser Ausführung.",
  "Final result": "Endergebnis",
  "The final result will appear here when the workflow completes.":
    "Das Endergebnis erscheint hier, sobald der Workflow abgeschlossen ist.",
  "Flow and execution details": "Ablauf- und Ausführungsdetails",
  "Inspect the workflow graph, prompts, intermediate responses, and raw values.":
    "Prüfe Workflow-Graph, Prompts, Zwischenantworten und Rohwerte.",
  "Activity log": "Aktivitätsprotokoll",
  "Run input": "Ausführungseingabe",
  Response: "Antwort",
  "Live response": "Live-Antwort",
  "Agent is working…": "Agent arbeitet…",
  "This agent did not return a response.":
    "Dieser Agent hat keine Antwort zurückgegeben.",
  "activity events": "Aktivitätsereignisse",
  attempt: "Versuch",
  "· remote task attached": "· externe Aufgabe angehängt",
  "Execution details": "Ausführungsdetails",
  Input: "Eingabe",
  Output: "Ausgabe",
  "Remote task": "Externe Aufgabe",
  Finished: "Beendet",
  "Run error": "Ausführungsfehler",
  "Agent activity": "Agentenaktivität",
  "Durable events replayed from this run, including progress and failures.":
    "Gespeicherte Ereignisse dieser Ausführung einschließlich Fortschritt und Fehlern.",
  "Response generated": "Antwort generiert",
  "View event payload": "Ereignisdaten anzeigen",
  "No persisted activity events are available for this run yet.":
    "Für diese Ausführung sind noch keine gespeicherten Aktivitätsereignisse verfügbar.",
  "· attempt": "· Versuch",
  "Not started": "Nicht gestartet",
  "Remote task:": "Externe Aufgabe:",
  "Agent sent a progress update.":
    "Agent hat eine Fortschrittsmeldung gesendet.",
  "Event recorded.": "Ereignis erfasst.",
  Expires: "Läuft ab",
  "Open chat": "Chat öffnen",
  "Give assistants recurring work.": "Gib Assistenten wiederkehrende Aufgaben.",
  "Schedule a focused task, choose the assistant and restrict exactly which integrations it may use.":
    "Plane eine klar umrissene Aufgabe, wähle den Assistenten und begrenze genau, welche Integrationen er verwenden darf.",
  "New automation": "Neue Automatisierung",
  "Integration writes always require review. Only explicitly trusted read-only connections can run without a confirmation.":
    "Schreibzugriffe auf Integrationen müssen immer geprüft werden. Nur ausdrücklich vertrauenswürdige Verbindungen mit Lesezugriff können ohne Bestätigung ausgeführt werden.",
  "Nothing scheduled yet": "Noch nichts geplant",
  "Create a recurring research brief, issue triage or follow-up – with a small, intentional MCP scope.":
    "Erstelle einen wiederkehrenden Recherchebericht, eine Ticketprüfung oder eine Nachverfolgung mit gezielt begrenztem MCP-Zugriff.",
  "Create your first automation": "Erste Automatisierung erstellen",
  "No integrations selected": "Keine Integrationen ausgewählt",
  "Review needed": "Prüfung erforderlich",
  "Run now": "Jetzt ausführen",
  "Keep the task narrow. Scheduled work only sees the integrations you select here.":
    "Begrenze die Aufgabe. Geplante Arbeit hat nur Zugriff auf die hier ausgewählten Integrationen.",
  "Weekly issue triage": "Wöchentliche Ticketprüfung",
  Task: "Aufgabe",
  "Review new issues, identify duplicates and prepare a concise summary.":
    "Prüfe neue Tickets, erkenne Duplikate und erstelle eine kurze Zusammenfassung.",
  Assistant: "Assistent",
  "Default assistant": "Standardassistent",
  "Custom timezone": "Eigene Zeitzone",
  " (local)": " (lokal)",
  "Custom timezone…": "Eigene Zeitzone…",
  "e.g. Australia/Sydney": "z. B. Australia/Sydney",
  "All scheduled runs use this timezone.":
    "Alle geplanten Ausführungen verwenden diese Zeitzone.",
  "Connected integrations": "Verbundene Integrationen",
  "Only connected servers are available. Select the minimum access this task needs.":
    "Nur verbundene Server sind verfügbar. Wähle nur die für diese Aufgabe erforderlichen Zugriffe.",
  "Read-only": "Nur lesend",
  "Review required": "Prüfung erforderlich",
  "Connect GitHub, GitLab or another MCP server first.":
    "Verbinde zuerst GitHub, GitLab oder einen anderen MCP-Server.",
  "Execution safeguard": "Ausführungssicherung",
  "Review before integration actions": "Vor Integrationsaktionen prüfen",
  "Auto-run read-only integrations":
    "Integrationen mit Lesezugriff automatisch ausführen",
  "Create automation": "Automatisierung erstellen",
  "Scheduled runs and their history will remain visible, but this automation will no longer run. This action cannot be undone.":
    "Geplante Ausführungen und ihr Verlauf bleiben sichtbar. Diese Automatisierung wird jedoch nicht mehr ausgeführt. Dies kann nicht rückgängig gemacht werden.",
  "Delete automation": "Automatisierung löschen",
  "Repeat every": "Wiederholen alle",
  "Repeat interval": "Wiederholungsintervall",
  "Repeat unit": "Wiederholungseinheit",
  weeks: "Wochen",
  months: "Monate",
  "on the first day": "am ersten Tag",
  "starting today": "ab heute",
  "Run time": "Ausführungszeit",
  "JustAI is working": "JustAI arbeitet",
  "JustAI response complete": "JustAI-Antwort fertig",
  "Choose a lane": "Bereich wählen",
  "Tell JustAI what this endpoint is for.":
    "Lege fest, wofür JustAI diesen Endpunkt verwenden soll.",
  "Connect provider": "Anbieter verbinden",
  "Add the URL, scope, and credential.":
    "Füge URL, Geltungsbereich und Zugangsdaten hinzu.",
  "Configure models": "Modelle konfigurieren",
  "Map only the models and capabilities you need.":
    "Ordne nur die benötigten Modelle und Funktionen zu.",
  "Set behavior": "Verhalten festlegen",
  "Choose runtime limits and routing defaults.":
    "Wähle Laufzeitgrenzen und Routing-Standardeinstellungen.",
  "Verify & review": "Prüfen & überprüfen",
  "Check the provider before saving.": "Prüfe den Anbieter vor dem Speichern.",
  "The provider could not be verified.":
    "Der Anbieter konnte nicht überprüft werden.",
  "Verification failed. Review the connection or explicitly continue without verification.":
    "Überprüfung fehlgeschlagen. Prüfe die Verbindung oder fahre ausdrücklich ohne Überprüfung fort.",
  "Check the connection before saving this endpoint.":
    "Prüfe die Verbindung, bevor du diesen Endpunkt speicherst.",
  "Edit endpoint": "Endpunkt bearbeiten",
  "Add an endpoint": "Endpunkt hinzufügen",
  "Editing existing": "Bestehenden bearbeiten",
  "New endpoint": "Neuer Endpunkt",
  "Update the connection, model mappings, runtime behavior, or defaults. The endpoint lane and visibility stay fixed.":
    "Aktualisiere Verbindung, Modellzuordnungen, Laufzeitverhalten oder Standardeinstellungen. Endpunktbereich und Sichtbarkeit bleiben festgelegt.",
  "Follow the setup from connection to verification. Every endpoint option is visible in the step where it belongs.":
    "Folge der Einrichtung von der Verbindung bis zur Überprüfung. Jede Endpunktoption erscheint im passenden Schritt.",
  "Endpoint setup steps": "Schritte der Endpunkteinrichtung",
  "Check this step": "Diesen Schritt prüfen",
  "Save endpoint": "Endpunkt speichern",
  "What are you connecting?": "Was möchtest du verbinden?",
  "Pick the primary job for this endpoint. The same provider can be saved in both lanes when it serves both jobs.":
    "Wähle die Hauptaufgabe dieses Endpunkts. Ein Anbieter kann in beiden Bereichen gespeichert werden, wenn er beide Aufgaben erfüllt.",
  "Chat, vision, embeddings, image generation, transcription, TTS, and optional diarization.":
    "Chat, Bildverständnis, Embeddings, Bildgenerierung, Transkription, Sprachausgabe und optionale Sprechertrennung.",
  "Speaker identification for transcription pipelines, with optional chat on providers that support it.":
    "Sprechererkennung für Transkriptionsabläufe, mit optionalem Chat bei unterstützten Anbietern.",
  "Capabilities stay flexible": "Funktionen bleiben flexibel",
  "This label controls setup and inventory. Runtime routing still follows the capabilities you enable, so one endpoint can appear in both views.":
    "Diese Bezeichnung steuert Einrichtung und Übersicht. Das Routing folgt weiterhin den aktivierten Funktionen, sodass ein Endpunkt in beiden Ansichten erscheinen kann.",
  "Endpoint type is fixed after creation so existing routing remains predictable.":
    "Der Endpunkttyp bleibt nach der Erstellung festgelegt, damit bestehendes Routing vorhersehbar bleibt.",
  "Connect the provider": "Anbieter verbinden",
  "Add the service address, authentication, and visibility. Route overrides are shown explicitly below for gateways and versioned APIs.":
    "Füge Dienstadresse, Authentifizierung und Sichtbarkeit hinzu. Abweichende Routen für Gateways und versionierte APIs werden unten ausdrücklich angezeigt.",
  "Connection details": "Verbindungsdetails",
  "This service will be used for speaker labeling.":
    "Dieser Dienst wird zur Sprecherkennzeichnung verwendet.",
  "This provider will be used for model-backed AI features.":
    "Dieser Anbieter wird für modellbasierte KI-Funktionen verwendet.",
  "Speaker service": "Sprecherdienst",
  "Team GPT": "Team-GPT",
  Provider: "Anbieter",
  "Global (platform admin)": "Global (Plattformverwaltung)",
  "Choose who can use this endpoint. Its scope cannot be changed after creation.":
    "Wähle, wer diesen Endpunkt verwenden darf. Der Geltungsbereich kann nach der Erstellung nicht geändert werden.",
  "Scope ID": "Bereichs-ID",
  "Organization or user UUID": "Organisations- oder Benutzer-UUID",
  "An endpoint's scope is fixed after creation.":
    "Der Geltungsbereich eines Endpunkts bleibt nach seiner Erstellung festgelegt.",
  "Platform administrators can assign this endpoint to a specific organization or user.":
    "Plattformadministratoren können diesen Endpunkt einer bestimmten Organisation oder einem Benutzer zuweisen.",
  "Base URL": "Basis-URL",
  "is the suggested default; local services and gateways can use their own URL.":
    "ist der vorgeschlagene Standard. Lokale Dienste und Gateways können eine eigene URL verwenden.",
  "API key or token": "API-Schlüssel oder Token",
  "Stored encrypted by JustAI": "Von JustAI verschlüsselt gespeichert",
  "Leave empty for local runtimes. When editing, an empty field keeps the stored credential.":
    "Für lokale Laufzeiten leer lassen. Beim Bearbeiten behält ein leeres Feld die gespeicherten Zugangsdaten bei.",
  "API routing": "API-Routing",
  "Optional overrides for custom gateways, proxy paths, and providers that require an API version.":
    "Optionale Anpassungen für eigene Gateways, Proxy-Pfade und Anbieter, die eine API-Version erfordern.",
  "API path (optional)": "API-Pfad (optional)",
  "Override the provider's default route.":
    "Die Standardroute des Anbieters überschreiben.",
  "API version (optional)": "API-Version (optional)",
  "Sent to providers that require a version header.":
    "Wird an Anbieter gesendet, die einen Versionsheader erfordern.",
  "Configure the diarization service": "Sprechertrennungsdienst konfigurieren",
  "Configure models and capabilities": "Modelle und Funktionen konfigurieren",
  "Choose the speaker-labeling model and decide whether this same endpoint should also handle chat.":
    "Wähle das Modell zur Sprecherkennzeichnung und entscheide, ob dieser Endpunkt auch Chat verarbeiten soll.",
  "Chat is the primary LLM capability. Add optional model mappings only when this provider will serve those jobs.":
    "Chat ist die Hauptfunktion des LLM. Ergänze optionale Modellzuordnungen nur, wenn dieser Anbieter diese Aufgaben übernehmen soll.",
  "Diarization model": "Sprechertrennungsmodell",
  "Used to identify anonymous speakers in transcription workflows.":
    "Zur Erkennung anonymer Sprecher in Transkriptionsabläufen.",
  "Model or service identifier": "Modell- oder Dienstkennung",
  "Pyannote services can leave this empty when the service selects its own loaded pipeline.":
    "Bei Pyannote-Diensten kann dies leer bleiben, wenn der Dienst seine geladene Pipeline selbst auswählt.",
  "Also use this endpoint for chat": "Diesen Endpunkt auch für Chat verwenden",
  "Save it in both the diarization and LLM inventory views.":
    "In der Sprechertrennungs- und LLM-Übersicht speichern.",
  "Chat model (optional)": "Chatmodell (optional)",
  "Optional chat capability for a dual-purpose endpoint.":
    "Optionale Chatfunktion für einen Endpunkt mit zwei Aufgaben.",
  "Chat model": "Chatmodell",
  "This is the model JustAI uses for chat by default. You can enter it manually or choose from the provider catalog after verification.":
    "Dieses Modell verwendet JustAI standardmäßig für Chat. Gib es manuell ein oder wähle es nach der Überprüfung aus dem Anbieterkatalog.",
  "Default chat model": "Standard-Chatmodell",
  "Model discovery happens in the final verification step.":
    "Die Modellerkennung erfolgt im letzten Überprüfungsschritt.",
  "Optional capabilities": "Optionale Funktionen",
  "These stay off until you map a model or explicitly enable the capability.":
    "Diese bleiben deaktiviert, bis du ein Modell zuordnest oder die Funktion ausdrücklich aktivierst.",
  "Vision / image input": "Bildverständnis / Bildeingabe",
  "Allow image messages for a vision-capable model.":
    "Bildnachrichten für ein Modell mit Bildverständnis erlauben.",
  "Vision model (optional)": "Modell für Bildverständnis (optional)",
  "Reuse chat model": "Chatmodell wiederverwenden",
  "Embedding model": "Embedding-Modell",
  "Needed when this endpoint should power knowledge search.":
    "Erforderlich, wenn dieser Endpunkt die Wissenssuche ermöglichen soll.",
  "Image generation model": "Bildgenerierungsmodell",
  "Used by Image Studio for generation and editing.":
    "Wird vom Bildstudio zum Generieren und Bearbeiten verwendet.",
  "Realtime transcription": "Echtzeit-Transkription",
  "Native provider WebSocket.": "Nativer WebSocket des Anbieters.",
  "Chunked HTTP transcription": "Abschnittsweise HTTP-Transkription",
  "Rolling Whisper windows.": "Fortlaufende Whisper-Zeitfenster.",
  "Speaker diarization": "Sprechertrennung",
  "Identify anonymous speakers alongside transcription.":
    "Anonyme Sprecher während der Transkription erkennen.",
  "Speech model": "Sprachmodell",
  "Tool calling": "Tool-Aufrufe",
  "Allow approved MCP actions for chat requests.":
    "Freigegebene MCP-Aktionen für Chatanfragen erlauben.",
  "No optional capabilities available": "Keine optionalen Funktionen verfügbar",
  "This provider exposes chat only. You can still verify and save the endpoint with its primary chat model.":
    "Dieser Anbieter unterstützt nur Chat. Du kannst den Endpunkt mit seinem primären Chatmodell trotzdem prüfen und speichern.",
  "Set runtime behavior": "Laufzeitverhalten festlegen",
  "Decide how long JustAI should wait, how chat requests behave, and whether this endpoint participates in routing.":
    "Lege fest, wie lange JustAI wartet, wie Chatanfragen verarbeitet werden und ob dieser Endpunkt am Routing teilnimmt.",
  "Runtime limits": "Laufzeitgrenzen",
  "These values apply whenever JustAI routes a request to this endpoint.":
    "Diese Werte gelten für jede Anfrage, die JustAI an diesen Endpunkt weiterleitet.",
  "Timeout (seconds)": "Zeitlimit (Sekunden)",
  "Maximum wait for one full-video diarization. 1,800 seconds is the default.":
    "Maximale Wartezeit für die Sprechertrennung eines vollständigen Videos. Standard: 1.800 Sekunden.",
  "Maximum wait for a single provider request.":
    "Maximale Wartezeit für eine einzelne Anbieteranfrage.",
  "Max output tokens": "Maximale Ausgabetokens",
  "Suggested values": "Vorgeschlagene Werte",
  "{count} · recommended": "{count} · empfohlen",
  "The most a single answer may use: about {words} words here. Thinking counts too.":
    "So viel darf eine einzelne Antwort höchstens verbrauchen, hier etwa {words} Wörter. Auch das Nachdenken zählt mit.",
  "This model writes at most {limit} tokens.":
    "Dieses Modell schreibt höchstens {limit} Tokens.",
  "This model writes at most {limit} tokens. The provider may refuse requests with a higher value.":
    "Dieses Modell schreibt höchstens {limit} Tokens. Mit einem höheren Wert lehnt der Anbieter Anfragen möglicherweise ab.",
  "This model has {context} tokens for question and answer together.":
    "Dieses Modell hat {context} Tokens für Frage und Antwort zusammen.",
  "This model has {context} tokens for question and answer together. The provider may refuse requests with this value.":
    "Dieses Modell hat {context} Tokens für Frage und Antwort zusammen. Mit diesem Wert lehnt der Anbieter Anfragen möglicherweise ab.",
  "Long answers may stop midway. A model that thinks first can use up the limit before it answers.":
    "Lange Antworten können mittendrin abbrechen. Ein Modell, das erst nachdenkt, kann das Limit schon vor der Antwort aufbrauchen.",
  Temperature: "Temperatur",
  "Lower values make chat responses more predictable.":
    "Niedrigere Werte machen Chatantworten vorhersehbarer.",
  "Availability and defaults": "Verfügbarkeit und Standardeinstellungen",
  "Control whether routing can use this endpoint and which chat endpoint new sessions select by default. If no enabled chat endpoint exists in this scope, JustAI promotes the first one automatically.":
    "Steuere, ob das Routing diesen Endpunkt verwenden darf und welchen Chat-Endpunkt neue Sitzungen standardmäßig wählen. Gibt es in diesem Bereich keinen aktiven Chat-Endpunkt, legt JustAI den ersten automatisch als Standard fest.",
  "Allow this endpoint to be selected by routing.":
    "Diesen Endpunkt für das Routing verfügbar machen.",
  "Enable this endpoint before making it the default.":
    "Aktiviere diesen Endpunkt, bevor du ihn als Standard festlegst.",
  "Use for new chat sessions.": "Für neue Chatsitzungen verwenden.",
  "Enable chat in the previous step before making this the default.":
    "Aktiviere im vorherigen Schritt Chat, bevor du diesen Endpunkt als Standard festlegst.",
  "Chat is not enabled": "Chat ist nicht aktiviert",
  "This endpoint can still serve its selected capabilities, but it will not be used for new chat sessions.":
    "Dieser Endpunkt kann seine ausgewählten Funktionen weiterhin bereitstellen, wird jedoch nicht für neue Chatsitzungen verwendet.",
  "Replace stored credential": "Gespeicherte Zugangsdaten ersetzen",
  "New credential entered": "Neue Zugangsdaten eingegeben",
  "Keep stored credential": "Gespeicherte Zugangsdaten beibehalten",
  "No credential (local or no auth)":
    "Keine Zugangsdaten (lokal oder ohne Authentifizierung)",
  "Verify and review": "Prüfen und überprüfen",
  "JustAI will run a safe provider check without saving the endpoint or its credential.":
    "JustAI führt eine sichere Anbieterprüfung aus, ohne den Endpunkt oder seine Zugangsdaten zu speichern.",
  "Endpoint could not be saved": "Endpunkt konnte nicht gespeichert werden",
  "Setup needs attention": "Einrichtung erfordert Aufmerksamkeit",
  "Setup summary": "Einrichtungsübersicht",
  "Confirm the values that will be saved.":
    "Bestätige die zu speichernden Werte.",
  Connection: "Verbindung",
  Lane: "Bereich",
  "API path": "API-Pfad",
  "API version": "API-Version",
  Credential: "Zugangsdaten",
  "Models and capabilities": "Modelle und Funktionen",
  "Primary model": "Primäres Modell",
  "Vision model": "Modell für Bildverständnis",
  "Image model": "Bildmodell",
  "Enabled capabilities": "Aktivierte Funktionen",
  "No capabilities selected.": "Keine Funktionen ausgewählt.",
  "Runtime and routing": "Laufzeit und Routing",
  Timeout: "Zeitlimit",
  "Max output": "Maximale Ausgabe",
  "No — may be auto-selected if none exists":
    "Nein – kann automatisch gewählt werden, wenn kein Standard vorhanden ist",
  "No — endpoint is disabled": "Nein – Endpunkt ist deaktiviert",
  "No — chat is disabled": "Nein – Chat ist deaktiviert",
  "Connection check": "Verbindungsprüfung",
  "Model discovery is attempted where the provider exposes a safe catalog.":
    "Die Modellerkennung wird versucht, wenn der Anbieter einen sicheren Katalog bereitstellt.",
  "Provider verified": "Anbieter überprüft",
  "Setup changed after verification": "Einrichtung nach Überprüfung geändert",
  "Check the connection again to verify the updated provider or model settings.":
    "Prüfe die Verbindung erneut, um die aktualisierten Anbieter- oder Modelleinstellungen zu überprüfen.",
  "Verification needs attention": "Überprüfung erfordert Aufmerksamkeit",
  "Checking provider and looking for models…":
    "Anbieter wird geprüft und nach Modellen gesucht…",
  "Check the connection to unlock saving. This does not persist a draft or expose the credential.":
    "Prüfe die Verbindung, um das Speichern freizuschalten. Dabei wird kein Entwurf gespeichert und es werden keine Zugangsdaten offengelegt.",
  "Checking…": "Wird geprüft…",
  "Check again": "Erneut prüfen",
  "Check connection": "Verbindung prüfen",
  "Continue without verification": "Ohne Überprüfung fortfahren",
  "Verification was skipped by choice. Saving will use the connection exactly as entered.":
    "Die Überprüfung wurde bewusst übersprungen. Die Verbindung wird genau wie eingegeben gespeichert.",
  "The image could not be created.": "Das Bild konnte nicht erstellt werden.",
  "Open image studio": "Bildstudio öffnen",
  "Image studio": "Bildstudio",
  "Image Studio": "Bildstudio",
  "Generate a new image or upload one to make a focused edit.":
    "Generiere ein neues Bild oder lade eines zur gezielten Bearbeitung hoch.",
  "No image endpoint configured": "Kein Bild-Endpunkt konfiguriert",
  "Add an OpenAI-compatible endpoint with the image-generation capability in Settings → Endpoints.":
    "Füge unter Einstellungen → Endpunkte einen OpenAI-kompatiblen Endpunkt mit Bildgenerierung hinzu.",
  "Image action failed": "Bildaktion fehlgeschlagen",
  "Image operation": "Bildaktion",
  Generate: "Generieren",
  "Describe the image, composition, style, and any important constraints.":
    "Beschreibe Bild, Komposition, Stil und wichtige Vorgaben.",
  "Source image": "Ausgangsbild",
  "PNG, JPEG, or WebP up to 15 MB.": "PNG, JPEG oder WebP bis zu 15 MB.",
  "Image endpoint": "Bild-Endpunkt",
  Prompt: "Prompt",
  "Remove the background and add…": "Entferne den Hintergrund und füge hinzu…",
  "A cinematic…": "Eine filmische…",
  Close: "Schließen",
  "Edit image": "Bild bearbeiten",
  "Generate image": "Bild generieren",
  "URL source": "URL-Quelle",
  "Uploaded file": "Hochgeladene Datei",
  "Upload failed. Check the backend and try again.":
    "Upload fehlgeschlagen. Prüfe das Backend und versuche es erneut.",
  "URL indexing failed. Check the backend and try again.":
    "URL-Indexierung fehlgeschlagen. Prüfe das Backend und versuche es erneut.",
  "The source could not be removed.":
    "Die Quelle konnte nicht entfernt werden.",
  "Knowledge pipeline": "Wissensverarbeitung",
  "Indexed sources": "Indexierte Quellen",
  Scope: "Geltungsbereich",
  "Your knowledge base is empty": "Deine Wissensbasis ist leer",
  "Start with a project brief, a runbook, or a public documentation URL.":
    "Beginne mit einer Projektbeschreibung, einer Betriebsanleitung oder einer öffentlichen Dokumentations-URL.",
  Sources: "Quellen",
  "Search and manage the files available for retrieval. Ready sources are indexed automatically.":
    "Durchsuche und verwalte die für die Suche verfügbaren Dateien. Bereite Quellen werden automatisch indexiert.",
  "Search files or paths": "Dateien oder Pfade suchen",
  "Search knowledge sources": "Wissensquellen suchen",
  "No sources found": "Keine Quellen gefunden",
  "Try a different file name, path, or status filter.":
    "Versuche einen anderen Dateinamen, Pfad oder Statusfilter.",
  "Previous page": "Vorherige Seite",
  "Next page": "Nächste Seite",
  "JustAI fetches public HTTP(S) content and blocks private or loopback targets by default.":
    "JustAI ruft öffentliche HTTP(S)-Inhalte ab und blockiert standardmäßig private oder lokale Ziele.",
  "Source title": "Quellentitel",
  "Product docs": "Produktdokumentation",
  "Reindex manually when the source changes.":
    "Bei Änderungen der Quelle manuell neu indexieren.",
  Organization: "Organisation",
  "Remove knowledge source?": "Wissensquelle entfernen?",
  "” from Knowledge? Existing messages keep their stored citations, but this source will no longer be available for new retrievals.":
    "“ aus dem Wissen entfernen? Bestehende Nachrichten behalten ihre gespeicherten Zitate. Diese Quelle ist jedoch nicht mehr für neue Suchen verfügbar.",
  "Remove source": "Quelle entfernen",
  "Settings could not be saved.":
    "Die Einstellungen konnten nicht gespeichert werden.",
  "Processing settings": "Verarbeitungseinstellungen",
  "After capture ends": "Nach Aufnahmeende",
  "Recognize speakers first, then polish the transcript automatically.":
    "Erkenne zuerst Sprecher und überarbeite anschließend das Transkript automatisch.",
  "Audio recording is automatically enabled for speaker separation.":
    "Die Audioaufzeichnung wird für die Sprechertrennung automatisch aktiviert.",
  "Save settings": "Einstellungen speichern",
  "Processing could not be updated.":
    "Die Verarbeitung konnte nicht aktualisiert werden.",
  Polish: "Überarbeiten",
  "Transcript post-processing": "Transkript-Nachbearbeitung",
  "Transcript processing complete": "Transkriptverarbeitung abgeschlossen",
  "Transcript processing needs attention":
    "Transkriptverarbeitung erfordert Aufmerksamkeit",
  "Preparing your final transcript":
    "Dein fertiges Transkript wird vorbereitet",
  "Your transcript remains available below.":
    "Dein Transkript bleibt unten verfügbar.",
  Waiting: "Wartet",
  "Waiting for the audio recording to finish saving.":
    "Wartet auf den Abschluss der Speicherung der Audioaufnahme.",
  Skip: "Überspringen",
  "speaker separation": "Sprechertrennung",
  "Microphone room": "Mikrofonraum",
  "Live stream": "Livestream",
  Scheduled: "Geplant",
  Share: "Teilen",
  "Cancel schedule": "Planung abbrechen",
  Selected: "ausgewählt",
  "No topic selected yet": "Noch kein Thema ausgewählt",
  "First topic": "Erstes Thema",
  "From {value0}": "Ab {value0}",
  "From {value0} · until {value1} at the latest":
    "Ab {value0} · spätestens bis {value1}",
  "Pauses between topics and waits if the sitting runs late. You can close your browser; changes to the Bundestag plan are applied automatically.":
    "Pausiert zwischen den Themen und wartet, wenn die Sitzung länger dauert. Du kannst den Browser schließen; Änderungen am Bundestagsplan werden automatisch übernommen.",
  "{value0} of {value1} topics selected":
    "{value0} von {value1} Themen ausgewählt",
  "Cancel scheduled capture?": "Geplante Aufnahme abbrechen?",
  "The stream will no longer start automatically at the scheduled time.":
    "Der Stream wird nicht mehr automatisch zur geplanten Zeit gestartet.",
  "Keep scheduled": "Zeitplan beibehalten",
  "Cancel capture": "Aufnahme abbrechen",
  "Scheduled capture": "Geplante Aufnahme",
  "JustAI will capture the stream automatically. You can close your browser.":
    "JustAI nimmt den Stream automatisch auf. Du kannst deinen Browser schließen.",
  "Starts ·": "Start ·",
  "Ends ·": "Ende ·",
  "Stops when the stream ends.": "Endet mit dem Stream.",
  "Times shown in": "Zeiten in",
  ". The JustAI server must remain running.":
    ". Der JustAI-Server muss weiterlaufen.",
  "The transcript will appear here when capture starts.":
    "Das Transkript erscheint hier nach Aufnahmestart.",
  Syncing: "Wird synchronisiert",
  "Hosted by": "Gehostet von",
  "1 source": "1 Quelle",
  "Start source": "Quelle starten",
  "Resume session": "Sitzung fortsetzen",
  "Pause session": "Sitzung pausieren",
  "End session": "Sitzung beenden",
  "End this transcription?": "Diese Transkription beenden?",
  "The live feed will stop for everyone. The transcript collected so far will be kept.":
    "Die Liveübertragung endet für alle. Das bisher erfasste Transkript bleibt erhalten.",
  "Keep session live": "Sitzung weiterlaufen lassen",
  "More session actions": "Weitere Sitzungsaktionen",
  "Live conversation": "Live-Unterhaltung",
  "Waiting for topic": "Wartet auf Themenbeginn",
  "Planned for {value0} (Berlin time)":
    "Geplant für {value0} Uhr (Berliner Zeit)",
  "Paused between topics": "Pause zwischen den Themen",
  "Jump to latest": "Zur aktuellen Stelle",
  "Transcription begins when a selected topic is called.":
    "Die Transkription beginnt, sobald ein ausgewähltes Thema aufgerufen wird.",
  "Scheduled topic monitoring": "Warten auf Themenbeginn",
  "Load the Bundestag agenda to follow individual topics live.":
    "Lade die Tagesordnung, um einzelne Themen live zu verfolgen.",
  "Load agenda": "Tagesordnung laden",
  "Show stream details": "Streamdetails anzeigen",
  "Focus view": "Fokusansicht",
  "Stream details": "Streamdetails",
  "Waiting for a selected topic":
    "Warten auf den Aufruf eines ausgewählten Themas",
  "Transcript in progress": "Transkript wird erstellt",
  "Someone is speaking": "Jemand spricht",
  "Audio flowing": "Audio wird übertragen",
  "Listening for the first words": "Wartet auf die ersten Worte",
  "When someone in the room speaks, their words will appear here in real time.":
    "Wenn jemand im Raum spricht, erscheinen die Worte hier in Echtzeit.",
  "Audio detected": "Audio erkannt",
  "Room is quiet": "Raum ist still",
  Speaker: "Sprecher",
  "In this room": "In diesem Raum",
  "Speaking now": "Spricht gerade",
  "waiting to join": "wartet auf Beitritt",
  "Refresh join requests": "Beitrittsanfragen aktualisieren",
  Accept: "Annehmen",
  Connected: "Verbunden",
  "Audio level": "Audiopegel",
  Active: "Aktiv",
  Quiet: "Still",
  "Room health": "Raumzustand",
  Good: "Gut",
  "Connection status and signal level are measured separately.":
    "Verbindungsstatus und Signalpegel werden getrennt gemessen.",
  "Signal level": "Signalpegel",
  "Share transcription room": "Transkriptionsraum teilen",
  "Start audio capture": "Audioaufnahme starten",
  "Start audio": "Audio starten",
  "Resume listening": "Zuhören fortsetzen",
  "Pause listening": "Zuhören pausieren",
  Resume: "Fortsetzen",
  Pause: "Pausieren",
  "Stop transcription session": "Transkriptionssitzung stoppen",
  "Room orbit": "Raumorbit",
  "Click a speaker to inspect its source, audio level, and label.":
    "Klicke auf einen Sprecher, um Quelle, Audiopegel und Bezeichnung zu prüfen.",
  "Recording on": "Aufzeichnung aktiv",
  "Recording off": "Aufzeichnung inaktiv",
  "Speaker orbit": "Sprecherorbit",
  "Room view": "Raumansicht",
  "Anonymous speaker labels are editable":
    "Anonyme Sprecherbezeichnungen sind bearbeitbar",
  "Sources are ready; labels arrive after diarization":
    "Quellen sind bereit; Bezeichnungen folgen nach der Sprechertrennung",
  "Waiting for audio": "Wartet auf Audio",
  "Viewer mode · live room feed": "Zuschauermodus · Liveübertragung",
  "Room audio": "Raumaudio",
  Speaking: "Spricht",
  Paused: "Pausiert",
  "The selected circle follows this capture source.":
    "Der ausgewählte Kreis folgt dieser Aufnahmequelle.",
  "The orb follows the loudest connected audio source.":
    "Die Kugel folgt der lautesten verbundenen Audioquelle.",
  "Edit speaker details": "Sprecherdetails bearbeiten",
  "Join requests": "Beitrittsanfragen",
  "Approve another audio source.": "Gib eine weitere Audioquelle frei.",
  "Live pipeline diagnostics.": "Diagnose der Liveverarbeitung.",
  Confidence: "Konfidenz",
  "Capture sources": "Aufnahmequellen",
  "Each audio source stays source-separated.":
    "Jede Audioquelle bleibt separat.",
  "No audio sources have joined yet.": "Noch keine Audioquellen beigetreten.",
  "Audio tracks": "Audiospuren",
  "Source recordings remain available until retention expires.":
    "Quellaufnahmen bleiben bis zum Ablauf der Aufbewahrungsfrist verfügbar.",
  "Audio could not be loaded.": "Das Audio konnte nicht geladen werden.",
  "Loading audio…": "Audio wird geladen…",
  "JustAI is listening": "JustAI hört zu",
  "Transcription paused": "Transkription pausiert",
  "Capture paused": "Aufnahme pausiert",
  "No matching transcript segments.": "Keine passenden Transkriptabschnitte.",
  "Scroll to latest transcript": "Zum neuesten Transkript scrollen",
  "Speaker details": "Sprecherdetails",
  "Review the speaker match, rename it, or trace it back to the capture source.":
    "Prüfe die Sprecherzuordnung, benenne sie um oder verfolge sie zur Aufnahmequelle zurück.",
  "Last spoke": "Zuletzt gesprochen",
  Words: "Wörter",
  "% audio level": "% Audiopegel",
  "This name is shown across the live transcript for this room.":
    "Dieser Name wird im gesamten Live-Transkript dieses Raums angezeigt.",
  "The shared tab or screen is the source. Include audio when you choose it, then keep that tab active while JustAI listens.":
    "Der geteilte Tab oder Bildschirm ist die Quelle. Aktiviere beim Auswählen die Audiofreigabe und halte den Tab aktiv, während JustAI zuhört.",
  "Browser audio": "Browseraudio",
  "JustAI decodes the remote stream on the server and keeps the transcription pipeline alive through short reconnects.":
    "JustAI dekodiert den externen Stream auf dem Server und hält die Transkriptionsverarbeitung bei kurzen Neuverbindungen aufrecht.",
  "A meeting adapter sends audio into this session. This view keeps the call connection and incoming audio visible together.":
    "Ein Meeting-Adapter sendet Audio in diese Sitzung. Diese Ansicht zeigt Anrufverbindung und eingehendes Audio gemeinsam.",
  "audio level": "Audiopegel",
  Path: "Pfad",
  "Pipeline health": "Verarbeitungszustand",
  "Live source diagnostics.": "Diagnose der Livequelle.",
  "Meeting transcription": "Meeting-Transkription",
  Granted: "Erlaubt",
  Receiving: "Empfängt",
  "Not receiving": "Kein Empfang",
  "Receiving audio": "Empfängt Audio",
  "Waiting for bot": "Wartet auf Bot",
  "Connection path": "Verbindungspfad",
  "Audio stays in the browser capture session.":
    "Audio bleibt in der Aufnahmesitzung des Browsers.",
  "The source transport stays separate from the transcript.":
    "Die Quellenübertragung bleibt vom Transkript getrennt.",
  Complete: "Vollständig",
  Stopped: "Gestoppt",
  Reconnecting: "Verbindung wird erneut hergestellt",
  "Ready to capture": "Bereit zur Aufnahme",
  "Waiting for source": "Wartet auf Quelle",
  "Remote stream decoder": "Decoder für externe Streams",
  "Memories could not be loaded.":
    "Die Erinnerungen konnten nicht geladen werden.",
  "The memory could not be deleted.":
    "Die Erinnerung konnte nicht gelöscht werden.",
  "Memories could not be updated.":
    "Die Erinnerungen konnten nicht aktualisiert werden.",
  "Persistent memory": "Dauerhafte Erinnerungen",
  "Save stable preferences and facts you want JustAI to use in future chats. You can disable or remove any memory at any time.":
    "Speichere dauerhafte Präferenzen und Fakten für künftige Chats mit JustAI. Du kannst jede Erinnerung jederzeit deaktivieren oder entfernen.",
  "Enable all": "Alle aktivieren",
  "Disable all": "Alle deaktivieren",
  "Memory action failed": "Erinnerungsaktion fehlgeschlagen",
  "Add a memory": "Erinnerung hinzufügen",
  "Keep it concise, for example: “I prefer concise answers in German.”":
    "Halte dich kurz, zum Beispiel: „Ich bevorzuge kurze Antworten auf Deutsch.“",
  "Loading memories…": "Erinnerungen werden geladen…",
  "No memories saved": "Keine Erinnerungen gespeichert",
  "Add a preference or recurring detail and it will be available in later chats.":
    "Füge eine Präferenz oder wiederkehrende Information hinzu, die in späteren Chats verfügbar sein soll.",
  "Delete memory": "Erinnerung löschen",
  "Delete this memory?": "Diese Erinnerung löschen?",
  "JustAI will stop using this information in future conversations. This cannot be undone.":
    "JustAI verwendet diese Information nicht mehr in künftigen Unterhaltungen. Dies kann nicht rückgängig gemacht werden.",
  "Loading platform overview…": "Plattformübersicht wird geladen…",
  "Attention required": "Aufmerksamkeit erforderlich",
  "Derived from current service health, failures, and platform controls.":
    "Abgeleitet aus aktuellem Dienstzustand, Fehlern und Plattformsteuerung.",
  "Everything looks healthy": "Alles funktioniert ordnungsgemäß",
  "No current configuration or service issues need attention.":
    "Derzeit erfordern keine Konfigurations- oder Dienstprobleme Aufmerksamkeit.",
  "Platform health": "Plattformzustand",
  "Runtime status for the core platform dependencies.":
    "Laufzeitstatus der zentralen Plattformabhängigkeiten.",
  Operational: "Betriebsbereit",
  Degraded: "Beeinträchtigt",
  Issue: "Problem",
  "Top endpoint activity": "Meistgenutzte Endpunkte",
  "Highest request volume in the selected period.":
    "Höchstes Anfragevolumen im ausgewählten Zeitraum.",
  "No endpoint activity yet.": "Noch keine Endpunktaktivität.",
  "Recent admin activity": "Letzte Verwaltungsaktivität",
  "Latest platform mutations recorded in the audit trail.":
    "Die neuesten im Prüfprotokoll erfassten Plattformänderungen.",
  "View audit": "Prüfprotokoll anzeigen",
  "No admin activity recorded yet.": "Noch keine Verwaltungsaktivität erfasst.",
  Users: "Benutzer",
  "Platform controls": "Plattformsteuerung",
  Announcements: "Ankündigungen",
  Audit: "Prüfprotokoll",
  Configuration: "Konfiguration",
  Observability: "Überwachung",
  "Add provider": "Anbieter hinzufügen",
  "Add announcement": "Ankündigung hinzufügen",
  "Platform administrator access required":
    "Plattformadministratorzugriff erforderlich",
  "This area is restricted to platform administrators.":
    "Dieser Bereich ist Plattformadministratoren vorbehalten.",
  "Global controls for JustAI users, workspaces, integrations, and reliability.":
    "Globale Steuerung für JustAI-Benutzer, Workspaces, Integrationen und Zuverlässigkeit.",
  "Refresh admin data": "Verwaltungsdaten aktualisieren",
  "Platform administration": "Plattformverwaltung",
  "Admin request failed": "Verwaltungsanfrage fehlgeschlagen",
  Suspended: "Gesperrt",
  "Global and scoped MCP servers": "Globale und bereichsspezifische MCP-Server",
  "Switches are saved as soon as they change. Existing sessions remain valid when login is disabled.":
    "Schalter werden bei jeder Änderung sofort gespeichert. Bestehende Sitzungen bleiben gültig, wenn die Anmeldung deaktiviert wird.",
  "Shown with a 503 response while a capability is disabled.":
    "Wird mit einer 503-Antwort angezeigt, solange eine Funktion deaktiviert ist.",
  "Save maintenance message": "Wartungsnachricht speichern",
  "Maintenance message": "Wartungsnachricht",
  "Visible to anyone who hits a disabled capability.":
    "Für alle sichtbar, die eine deaktivierte Funktion aufrufen.",
  "We’re performing maintenance…": "Wir führen Wartungsarbeiten durch…",
  Demote: "Herabstufen",
  Promote: "Befördern",
  Suspend: "Sperren",
  Unsuspend: "Entsperren",
  "Suspending this user revokes their current access and prevents new sign-ins until they are unsuspended.":
    "Die Sperrung entzieht diesem Benutzer den aktuellen Zugriff und verhindert neue Anmeldungen bis zur Entsperrung.",
  "This user will be able to sign in and use their workspaces again.":
    "Dieser Benutzer kann sich wieder anmelden und seine Workspaces verwenden.",
  "User details could not be loaded.":
    "Die Benutzerdetails konnten nicht geladen werden.",
  "Session could not be revoked.":
    "Die Sitzung konnte nicht widerrufen werden.",
  "User could not be deleted.": "Der Benutzer konnte nicht gelöscht werden.",
  "Search, inspect, suspend, revoke sessions, and manage platform administrator access.":
    "Suche und prüfe Benutzer, sperre Konten, widerrufe Sitzungen und verwalte Plattformadministratorzugriff.",
  User: "Benutzer",
  "platform admin": "Plattformadministrator",
  "Demote admin": "Administrator herabstufen",
  "Promote admin": "Zum Administrator befördern",
  "Revoke sessions": "Sitzungen widerrufen",
  "Delete user": "Benutzer löschen",
  "No users match this search.": "Keine Benutzer entsprechen dieser Suche.",
  "Loading user details…": "Benutzerdetails werden geladen…",
  None: "Keine",
  Sessions: "Sitzungen",
  Revoked: "Widerrufen",
  "Last seen": "Zuletzt gesehen",
  "Revoke this session": "Diese Sitzung widerrufen",
  "Revoking…": "Wird widerrufen…",
  Revoke: "Widerrufen",
  "No sessions found.": "Keine Sitzungen gefunden.",
  "Permanently delete user": "Benutzer endgültig löschen",
  "Type DELETE to confirm": "Zur Bestätigung DELETE eingeben",
  "Revoke active sessions": "Aktive Sitzungen widerrufen",
  "Sessions could not be revoked.":
    "Die Sitzungen konnten nicht widerrufen werden.",
  "Restoring this workspace makes its resources available to members again.":
    "Die Wiederherstellung macht die Ressourcen dieses Workspace wieder für Mitglieder verfügbar.",
  "Archiving this workspace hides it from normal use until an administrator restores it.":
    "Die Archivierung blendet diesen Workspace aus, bis ein Administrator ihn wiederherstellt.",
  "Suspending this workspace blocks member access and active work until it is unsuspended.":
    "Die Sperrung blockiert Mitgliederzugriff und aktive Arbeit bis zur Entsperrung.",
  "Members will be able to access this workspace again.":
    "Mitglieder können wieder auf diesen Workspace zugreifen.",
  "Workspace details could not be loaded.":
    "Die Workspace-Details konnten nicht geladen werden.",
  "Archive, suspend, inspect, transfer, or delete organization-owned resources.":
    "Archiviere, sperre, prüfe, übertrage oder lösche Ressourcen der Organisation.",
  "No workspaces match this search.":
    "Keine Workspaces entsprechen dieser Suche.",
  "Knowledge sources": "Wissensquellen",
  Transcriptions: "Transkriptionen",
  "Transfer workspace ownership": "Workspace-Inhaberschaft übertragen",
  "Enter the user ID of the new owner for":
    "Gib die Benutzer-ID des neuen Inhabers ein für",
  "New owner user ID": "Benutzer-ID des neuen Inhabers",
  "User ID": "Benutzer-ID",
  "Ownership could not be transferred.":
    "Die Inhaberschaft konnte nicht übertragen werden.",
  "Permanently delete workspace": "Workspace endgültig löschen",
  "Type workspace name to confirm":
    "Zur Bestätigung den Workspace-Namen eingeben",
  "Workspace could not be deleted.":
    "Der Workspace konnte nicht gelöscht werden.",
  "MCP server": "MCP-Server",
  "Uploading logo…": "Logo wird hochgeladen…",
  "Shared catalog resources are visible to eligible workspaces and remain mutable here only.":
    "Gemeinsame Katalogressourcen sind für berechtigte Workspaces sichtbar und können nur hier geändert werden.",
  "Provider / URL": "Anbieter / URL",
  State: "Zustand",
  Platform: "Plattform",
  "Disabling…": "Wird deaktiviert…",
  "Enabling…": "Wird aktiviert…",
  "Testing endpoint…": "Endpunkt wird getestet…",
  "Test endpoint": "Endpunkt testen",
  "Test server": "Server testen",
  "Set logo": "Logo festlegen",
  "No resources found.": "Keine Ressourcen gefunden.",
  Add: "Hinzufügen",
  "Register a resource in the shared platform catalog or assign it to a specific scope.":
    "Registriere eine Ressource im gemeinsamen Plattformkatalog oder weise sie einem bestimmten Bereich zu.",
  "Production LLM": "Produktions-LLM",
  "Knowledge tools": "Wissenstools",
  "Logo (optional)": "Logo (optional)",
  "Logo selected": "Logo ausgewählt",
  "OpenAI-compatible": "OpenAI-kompatibel",
  "JustAI demo": "JustAI-Demo",
  "Stored encrypted on the backend": "Im Backend verschlüsselt gespeichert",
  "MCP endpoint URL": "MCP-Endpunkt-URL",
  "OAuth client ID": "OAuth-Client-ID",
  "Authorization URL (optional)": "Autorisierungs-URL (optional)",
  "Token URL (optional)": "Token-URL (optional)",
  "OAuth scopes (optional)": "OAuth-Berechtigungsbereiche (optional)",
  Unavailable: "Nicht verfügbar",
  Unknown: "Unbekannt",
  "Service health": "Dienstzustand",
  "Runtime checks for the platform services and background workers.":
    "Laufzeitprüfungen für Plattformdienste und Hintergrund-Worker.",
  "Loading health checks…": "Zustandsprüfungen werden geladen…",
  "Checked at": "Geprüft am",
  "PostgreSQL connectivity and readiness.":
    "PostgreSQL-Verbindung und Betriebsbereitschaft.",
  Database: "Datenbank",
  "Configured model endpoints and recent request failures.":
    "Konfigurierte Modell-Endpunkte und letzte Anfragefehler.",
  Providers: "Anbieter",
  "Recent failures": "Letzte Fehler",
  "Connected tool servers and MCP execution.":
    "Verbundene Tool-Server und MCP-Ausführung.",
  Failures: "Fehler",
  "Agent execution, durable runs, and approval backlog.":
    "Agentenausführung, gespeicherte Ausführungen und offene Freigaben.",
  Configured: "Konfiguriert",
  Approvals: "Freigaben",
  Tasks: "Aufgaben",
  Routines: "Routinen",
  "Background jobs that keep retrieval and transcription moving.":
    "Hintergrundaufgaben für Suche und Transkription.",
  Workers: "Worker",
  Online: "Online",
  Offline: "Offline",
  "Heartbeat diagnostics": "Heartbeat-Diagnose",
  "Awaiting heartbeat": "Wartet auf Heartbeat",
  "Recent service failures": "Letzte Dienstfehler",
  "Filter request volume, latency, usage, and tool calls across the platform.":
    "Filtere Anfragevolumen, Latenz, Nutzung und Tool-Aufrufe auf der gesamten Plattform.",
  "Analytics days": "Analysetage",
  "Days (1–365)": "Tage (1–365)",
  "Analytics from": "Analyse ab",
  "From (YYYY-MM-DD)": "Von (JJJJ-MM-TT)",
  "Analytics to": "Analyse bis",
  "To (YYYY-MM-DD)": "Bis (JJJJ-MM-TT)",
  "Analytics organization": "Analyseorganisation",
  "Organization ID": "Organisations-ID",
  "Analytics endpoint": "Analyse-Endpunkt",
  "Endpoint ID": "Endpunkt-ID",
  "Analytics model": "Analysemodell",
  "Analytics status": "Analysestatus",
  "Requires action": "Aktion erforderlich",
  Error: "Fehler",
  Incomplete: "Unvollständig",
  "Apply filters": "Filter anwenden",
  "Endpoint and model breakdown": "Aufschlüsselung nach Endpunkt und Modell",
  "No runs match these filters.":
    "Keine Ausführungen entsprechen diesen Filtern.",
  "Daily activity": "Tägliche Aktivität",
  "Request volume, outcomes, latency, and tool calls by UTC day.":
    "Anfragevolumen, Ergebnisse, Latenz und Tool-Aufrufe pro UTC-Tag.",
  Date: "Datum",
  "No daily activity for this range.":
    "Keine tägliche Aktivität in diesem Zeitraum.",
  "Audit trail": "Prüfprotokoll",
  "Administrative mutations are recorded without credentials or tokens.":
    "Administrative Änderungen werden ohne Zugangsdaten oder Tokens erfasst.",
  "Audit search": "Prüfprotokoll durchsuchen",
  "Search actions or details": "Aktionen oder Details suchen",
  "Hide filters": "Filter ausblenden",
  "More filters": "Weitere Filter",
  "Audit action": "Protokollaktion",
  Action: "Aktion",
  "Audit resource type": "Protokoll-Ressourcentyp",
  "Resource type": "Ressourcentyp",
  "Audit actor": "Protokollakteur",
  "Actor user ID": "Benutzer-ID des Akteurs",
  "Audit organization": "Protokollorganisation",
  "Audit from": "Protokoll ab",
  "Audit to": "Protokoll bis",
  "No audit events found.": "Keine Prüfereignisse gefunden.",
  Actor: "Akteur",
  Outcome: "Ergebnis",
  "Request ID": "Anfrage-ID",
  "IP address": "IP-Adresse",
  "User agent": "User-Agent",
  "Announcements could not be loaded.":
    "Die Ankündigungen konnten nicht geladen werden.",
  "Announcement updated": "Ankündigung aktualisiert",
  "Announcement published": "Ankündigung veröffentlicht",
  "Announcement request failed": "Ankündigungsanfrage fehlgeschlagen",
  "Global announcements": "Globale Ankündigungen",
  "Scheduled messages appear above login, workspace, administration, and public pages. Higher priority messages appear first.":
    "Geplante Nachrichten erscheinen über Anmeldung, Workspace, Verwaltung und öffentlichen Seiten. Nachrichten mit höherer Priorität stehen zuerst.",
  "Loading announcements…": "Ankündigungen werden geladen…",
  "No announcements configured.": "Keine Ankündigungen konfiguriert.",
  Priority: "Priorität",
  Dismissible: "Ausblendbar",
  "No end": "Kein Ende",
  Link: "Link",
  "Edit announcement": "Ankündigung bearbeiten",
  "Choose when the message is active and how it should appear to users.":
    "Wähle, wann die Nachricht aktiv ist und wie sie Benutzern angezeigt wird.",
  "Could not save announcement": "Ankündigung konnte nicht gespeichert werden",
  "Scheduled maintenance begins at 22:00 UTC.":
    "Geplante Wartung beginnt um 22:00 UTC.",
  Severity: "Schweregrad",
  Info: "Information",
  Warning: "Warnung",
  Danger: "Gefahr",
  "Optional link": "Optionaler Link",
  "Starts at": "Beginnt am",
  "Ends at (optional)": "Endet am (optional)",
  "Announcement enabled": "Ankündigung aktiviert",
  "Only enabled announcements inside the time window are public.":
    "Nur aktivierte Ankündigungen innerhalb des Zeitfensters sind öffentlich.",
  "Allow dismissal": "Ausblenden erlauben",
  "Users can hide this announcement in their current browser.":
    "Benutzer können diese Ankündigung in ihrem aktuellen Browser ausblenden.",
  "Allow announcement dismissal": "Ausblenden der Ankündigung erlauben",
  "Save announcement": "Ankündigung speichern",
  "Delete this announcement?": "Diese Ankündigung löschen?",
  "It will disappear from every JustAI surface immediately. This cannot be undone.":
    "Sie verschwindet sofort aus allen JustAI-Ansichten. Dies kann nicht rückgängig gemacht werden.",
  "Delete announcement": "Ankündigung löschen",
  "Providers could not be loaded.":
    "Die Anbieter konnten nicht geladen werden.",
  "Identity provider updated": "Identitätsanbieter aktualisiert",
  "Identity provider added": "Identitätsanbieter hinzugefügt",
  "Authentication request failed": "Authentifizierungsanfrage fehlgeschlagen",
  "OIDC providers": "OIDC-Anbieter",
  "Platform-wide identity providers shown on the login page. Provider secrets are encrypted and never returned to the browser.":
    "Plattformweite Identitätsanbieter auf der Anmeldeseite. Client-Secrets werden verschlüsselt und nie an den Browser zurückgegeben.",
  "Add identity provider": "Identitätsanbieter hinzufügen",
  "Refresh OIDC providers": "OIDC-Anbieter aktualisieren",
  "Loading providers…": "Anbieter werden geladen…",
  "No OIDC providers configured.": "Keine OIDC-Anbieter konfiguriert.",
  "Secret configured": "Client-Secret hinterlegt",
  "Edit OIDC provider": "OIDC-Anbieter bearbeiten",
  "Add OIDC provider": "OIDC-Anbieter hinzufügen",
  "Use the issuer URL from the provider’s OpenID Connect discovery configuration.":
    "Verwende die Issuer-URL aus der OpenID-Connect-Erkennungskonfiguration des Anbieters.",
  "Could not save provider": "Anbieter konnte nicht gespeichert werden",
  "Company SSO": "Unternehmens-SSO",
  Slug: "Kurzkennung",
  "Issuer URL": "Issuer-URL",
  "Leave blank to preserve": "Leer lassen zum Beibehalten",
  Required: "Erforderlich",
  "Redirect URL": "Weiterleitungs-URL",
  "Register this exact callback URL with this identity provider.":
    "Registriere genau diese Callback-URL bei diesem Identitätsanbieter.",
  "Provider enabled": "Anbieter aktiviert",
  "Show this provider on the login page.":
    "Diesen Anbieter auf der Anmeldeseite anzeigen.",
  "Save provider": "Anbieter speichern",
  "Users will no longer be able to sign in with this provider. Existing JustAI sessions are not revoked.":
    "Benutzer können sich nicht mehr über diesen Anbieter anmelden. Bestehende JustAI-Sitzungen werden nicht widerrufen.",
  "Delete provider": "Anbieter löschen",
  "Platform announcement": "Plattformankündigung",
  "Learn more": "Mehr erfahren",
  "Dismiss announcement": "Ankündigung ausblenden",
  "Transcription workers": "Transkriptions-Worker",
  "Loading worker consumption…": "Worker-Auslastung wird geladen…",
  "Worker telemetry will appear when the platform responds.":
    "Worker-Daten erscheinen, sobald die Plattform antwortet.",
  "Queue building": "Warteschlange wächst",
  "At capacity": "Voll ausgelastet",
  "Capacity available": "Kapazität verfügbar",
  "Live capacity and video-processing usage over the last":
    "Live-Kapazität und Videoverarbeitungsnutzung der letzten",
  "Live worker consumption": "Live-Worker-Auslastung",
  "video jobs": "Videoaufträge",
  "Live transcription worker utilization":
    "Live-Auslastung der Transkriptions-Worker",
  "% utilized": "% ausgelastet",
  "queued ·": "in Warteschlange ·",
  "slice workers active": "Abschnitts-Worker aktiv",
  "Active jobs": "Aktive Aufträge",
  "Completed jobs": "Abgeschlossene Aufträge",
  "Audio processed": "Verarbeitetes Audio",
  "P95 queue wait": "P95-Wartezeit",
  "What adding workers changes": "Was zusätzliche Worker bewirken",
  "Each additional capacity slot allows one more video to transcribe at the same time. It increases throughput and shortens queues, but also increases CPU, memory, provider requests, and potentially cost. The":
    "Jeder zusätzliche Kapazitätsplatz ermöglicht die gleichzeitige Transkription eines weiteren Videos. Das erhöht den Durchsatz und verkürzt Warteschlangen, erhöht aber auch CPU- und Speicherbedarf, Anbieteranfragen und möglicherweise Kosten. Die",
  "slice workers shown here control parallel work inside each video; capacity controls how many videos can run together. Change":
    "hier gezeigten Abschnitts-Worker steuern die parallele Verarbeitung innerhalb eines Videos. Die Kapazität steuert die Anzahl gleichzeitiger Videos. Ändere",
  "in the backend configuration to add slots.":
    "in der Backend-Konfiguration, um Plätze hinzuzufügen.",
  "Average queue wait": "Durchschnittliche Wartezeit",
  "P95 processing time": "P95-Verarbeitungszeit",
  "UTC day": "UTC-Tag",
  Jobs: "Aufträge",
  "No video transcription jobs in this period.":
    "Keine Video-Transkriptionsaufträge in diesem Zeitraum.",
  "Connection degraded": "Verbindung beeinträchtigt",
  Disconnected: "Getrennt",
  "Dropping audio": "Audioverluste",
  "Audio delayed": "Audio verzögert",
  "Audio good": "Audio gut",
  "Signal level is separate": "Signalpegel wird separat gemessen",
  "Possible transcript gap near": "Mögliche Transkriptlücke bei",
  "Could not load name caption analysis.":
    "Die Namenseinblendungsanalyse konnte nicht geladen werden.",
  "Names from video captions": "Namen aus Videoeinblendungen",
  "Match printed name captions to speaker turns.":
    "Ordne eingeblendete Namen den Sprecherbeiträgen zu.",
  "View analysis": "Analyse anzeigen",
  "Review captions": "Einblendungen prüfen",
  "Read name captions": "Namenseinblendungen lesen",
  "Queued · waiting for an analysis worker":
    "In Warteschlange · wartet auf Analyse-Worker",
  "Name caption analysis": "Namenseinblendungsanalyse",
  "Analysis requires a completed video with an available source file.":
    "Die Analyse erfordert ein abgeschlossenes Video mit verfügbarer Quelldatei.",
  "Read speaker name captions": "Sprechernamen aus Einblendungen lesen",
  "Read visible text in the lower half of selected video frames and match it to audio speaker labels. Manually named speakers stay unchanged.":
    "Lies sichtbaren Text in der unteren Hälfte ausgewählter Videobilder und ordne ihn Audiosprechern zu. Manuell benannte Sprecher bleiben unverändert.",
  "Reading name captions": "Namenseinblendungen werden gelesen",
  "Caption analysis complete": "Einblendungsanalyse abgeschlossen",
  "Analysis cancelled": "Analyse abgebrochen",
  "Analysis failed": "Analyse fehlgeschlagen",
  "Cancel analysis": "Analyse abbrechen",
  "images analyzed": "Bilder analysiert",
  "You can leave this page. Analysis continues in the background.":
    "Du kannst diese Seite verlassen. Die Analyse läuft im Hintergrund weiter.",
  "No reliable name captions were found. Existing speaker names remain unchanged.":
    "Keine verlässlichen Namenseinblendungen gefunden. Bestehende Sprechernamen bleiben unverändert.",
  "Automatically applied": "Automatisch übernommen",
  Outdated: "Veraltet",
  "{value0} names belong to speakers that no longer exist in this recording, for example because the transcript was rebuilt. Start a new analysis to assign them.":
    "{value0} Namen gehören zu Sprechern, die es in dieser Aufnahme nicht mehr gibt, etwa weil das Transkript neu aufgebaut wurde. Starte eine neue Analyse, um sie zuzuordnen.",
  "Conflicting captions · review before accepting":
    "Widersprüchliche Einblendungen · vor dem Übernehmen prüfen",
  "Suggestion · accept or dismiss in the speaker list":
    "Vorschlag · in der Sprecherliste annehmen oder verwerfen",
  "Vision endpoint": "Endpunkt für Bildverständnis",
  "Loading endpoints…": "Endpunkte werden geladen…",
  "Select a vision endpoint": "Endpunkt für Bildverständnis wählen",
  "Configure an enabled endpoint with vision capability in Settings → Endpoints to read video images.":
    "Konfiguriere unter Einstellungen → Endpunkte einen aktiven Endpunkt mit Bildverständnis, um Videobilder zu lesen.",
  "Maximum images": "Maximale Bilderanzahl",
  "12 images": "12 Bilder",
  "24 images": "24 Bilder",
  "48 images": "48 Bilder",
  "Up to four images per unnamed speaker. The budget stays fixed for long videos; each image uses one model request.":
    "Bis zu vier Bilder pro unbenanntem Sprecher. Das Budget bleibt auch bei langen Videos fest. Jedes Bild benötigt eine Modellanfrage.",
  "Apply consistent matches automatically":
    "Eindeutige Zuordnungen automatisch übernehmen",
  "Requires at least three matching images across two speech turns, with no conflicting name.":
    "Erfordert mindestens drei übereinstimmende Bilder aus zwei Redebeiträgen ohne widersprüchlichen Namen.",
  "Selected frame crops are sent to the chosen endpoint when you start. This reads printed names; it does not identify faces.":
    "Ausgewählte Bildausschnitte werden beim Start an den gewählten Endpunkt gesendet. Dabei werden eingeblendete Namen gelesen und keine Gesichter identifiziert.",
  "Start new analysis": "Neue Analyse starten",
  "Start caption analysis": "Einblendungsanalyse starten",
  "Caption evidence ·": "Belege für Einblendungen ·",
  "Loading evidence image…": "Belegbild wird geladen…",
  "Go to this moment in video": "Zu dieser Stelle im Video springen",
  "The host declined this microphone.":
    "Der Gastgeber hat dieses Mikrofon abgelehnt.",
  "This join request expired.": "Diese Beitrittsanfrage ist abgelaufen.",
  "The microphone could not be connected.":
    "Das Mikrofon konnte nicht verbunden werden.",
  "The join request could not be checked.":
    "Die Beitrittsanfrage konnte nicht geprüft werden.",
  "The room code could not be accepted.":
    "Der Raumcode konnte nicht akzeptiert werden.",
  "The microphone could not be started.":
    "Das Mikrofon konnte nicht gestartet werden.",
  "Microphone connected": "Mikrofon verbunden",
  "Join live transcription": "Live-Transkription beitreten",
  "Choose a unique microphone name. The host must approve the connection before any audio is sent.":
    "Wähle einen eindeutigen Mikrofonnamen. Der Gastgeber muss die Verbindung freigeben, bevor Audio gesendet wird.",
  "Could not join": "Beitritt fehlgeschlagen",
  "Room code": "Raumcode",
  "8 characters": "8 Zeichen",
  "The room link keeps this code in the address bar for refreshes.":
    "Der Raumlink behält diesen Code beim Neuladen in der Adresszeile.",
  "Microphone name": "Mikrofonname",
  "Conference room mic": "Konferenzraum-Mikrofon",
  "This name must be unique in the room and appears beside your transcript.":
    "Dieser Name muss im Raum eindeutig sein und erscheint neben deinem Transkript.",
  "Requesting…": "Wird angefragt…",
  "Request to join": "Beitritt anfragen",
  "Waiting for host approval": "Wartet auf Freigabe des Gastgebers",
  "No microphone audio is sent yet. This page will reconnect after approval.":
    "Es wird noch kein Mikrofon-Audio gesendet. Diese Seite verbindet sich nach der Freigabe erneut.",
  "Connecting microphone…": "Mikrofon wird verbunden…",
  "Microphone paused": "Mikrofon pausiert",
  "You remain in the room and can restart capture at any time.":
    "Du bleibst im Raum und kannst die Aufnahme jederzeit neu starten.",
  "Start microphone": "Mikrofon starten",
  "% · audio is live": "% · Audio wird live übertragen",
  "Approved by the session host": "Vom Sitzungsgastgeber freigegeben",
  "Keep this window open while speaking":
    "Lass dieses Fenster beim Sprechen geöffnet",
  "Stop microphone": "Mikrofon stoppen",
  "Live transcription room": "Live-Transkriptionsraum",
  "microphones connected": "Mikrofone verbunden",
  "Reconnecting…": "Verbindung wird erneut hergestellt…",
  "Room feed live": "Raumübertragung live",
  "Pause microphone": "Mikrofon pausieren",
  "Leave room": "Raum verlassen",
  "New messages stay grouped by speaker and include room time.":
    "Neue Nachrichten bleiben nach Sprecher gruppiert und enthalten die Raumzeit.",
  "segments ·": "Abschnitte ·",
  "Live transcription messages": "Live-Transkriptionsnachrichten",
  "Waiting for the first spoken message…":
    "Wartet auf den ersten gesprochenen Beitrag…",
  "Everyone connected to the live feed.":
    "Alle mit der Liveübertragung verbundenen Personen.",
  "Your microphone": "Dein Mikrofon",
  "Pausing capture keeps you in the room and preserves the live feed.":
    "Beim Pausieren der Aufnahme bleibst du im Raum und behältst die Liveübertragung.",
  "Your audio is being sent after host approval.":
    "Dein Audio wird nach Freigabe des Gastgebers gesendet.",
  "Your audio is paused; you can still see the room.":
    "Dein Audio ist pausiert. Du kannst den Raum weiterhin sehen.",
  Filters: "Filter",
  "Scroll to end": "Zum Ende scrollen",
  "Scroll to start": "Zum Anfang scrollen",
  Sidebar: "Seitenleiste",
  "Displays the mobile sidebar.": "Zeigt die mobile Seitenleiste.",
  "Toggle Sidebar": "Seitenleiste umschalten",
  Loading: "Wird geladen",
  "Close toast": "Benachrichtigung schließen",
  Used: "Verwendet",
  "Review this MCP request before it runs.":
    "Prüfe diese MCP-Anfrage vor ihrer Ausführung.",
  "Submitting…": "Wird übermittelt…",
  "Read printed names after speaker separation. This selection is remembered for future uploads.":
    "Liest eingeblendete Namen nach der Sprechertrennung. Diese Auswahl wird für künftige Uploads gespeichert.",
  "Enable speaker separation to match names to voices.":
    "Aktiviere die Sprechertrennung, um Namen den Stimmen zuzuordnen.",
  "Configure an enabled vision endpoint to use this step.":
    "Konfiguriere einen aktiven Endpunkt mit Bildverständnis für diesen Schritt.",
  "Name caption endpoint": "Endpunkt für Namenseinblendungen",
  "Name caption model": "Modell für Namenseinblendungen",
  "Maximum caption images": "Maximale Einblendungsbilder",
  "A fixed budget, including for long videos. Selected lower-third images are sent to this endpoint.":
    "Ein festes Budget, auch für lange Videos. Ausgewählte Bilder mit Bauchbinden werden an diesen Endpunkt gesendet.",
  "Apply consistent names automatically":
    "Eindeutige Namen automatisch übernehmen",
  "Requires three matching images across two speech turns. Other matches remain suggestions.":
    "Erfordert drei übereinstimmende Bilder aus zwei Redebeiträgen. Andere Zuordnungen bleiben Vorschläge.",
  "Uploading your recording": "Deine Aufnahme wird hochgeladen",
  "Incoming transcript": "Eingehendes Transkript",
  "Detected speakers": "Erkannte Sprecher",
  "Corrected transcript": "Korrigiertes Transkript",
  "Preparing the result": "Ergebnis wird vorbereitet",
  "Current step output": "Ergebnis des aktuellen Schritts",
  "Processing needs attention": "Verarbeitung erfordert Aufmerksamkeit",
  "Your video is queued. Processing will start automatically.":
    "Dein Video ist in der Warteschlange. Die Verarbeitung startet automatisch.",
  "MB uploaded": "MB hochgeladen",
  "Corrected paragraphs will appear when they are available.":
    "Korrigierte Absätze erscheinen, sobald sie verfügbar sind.",
  "Text blocks will appear here as they arrive.":
    "Textblöcke erscheinen hier, sobald sie eintreffen.",
  "No speaker assignments are available. Retry or continue without speaker separation.":
    "Keine Sprecherzuordnungen verfügbar. Versuche es erneut oder fahre ohne Sprechertrennung fort.",
  "Speaker assignments will appear when recognition finishes.":
    "Sprecherzuordnungen erscheinen nach Abschluss der Erkennung.",
  "transcript segments and": "Transkriptabschnitte und",
  "speakers. Saving the transcript for review and export.":
    "Sprecher. Das Transkript wird zur Prüfung und zum Export gespeichert.",
  "Preview · text and speaker assignments may still change.":
    "Vorschau · Text und Sprecherzuordnungen können sich noch ändern.",
  Upload: "Hochladen",
  "Your video is being transferred. Transcription starts once the upload is complete.":
    "Dein Video wird übertragen. Die Transkription startet nach Abschluss des Uploads.",
  Transcribe: "Transkribieren",
  "Turning speech into text": "Sprache wird in Text umgewandelt",
  "We're transcribing your recording. Available text appears below as it arrives.":
    "Wir transkribieren deine Aufnahme. Verfügbarer Text erscheint unten, sobald er eintrifft.",
  "Identifying speakers": "Sprecher werden erkannt",
  "We're comparing voices and assigning transcript passages to the same speaker.":
    "Wir vergleichen Stimmen und ordnen Transkriptabschnitte demselben Sprecher zu.",
  Names: "Namen",
  "Reading speaker name captions":
    "Sprechernamen werden aus Einblendungen gelesen",
  "We're reading printed names and matching them to voices. Uncertain matches remain suggestions.":
    "Wir lesen eingeblendete Namen und ordnen sie Stimmen zu. Unsichere Zuordnungen bleiben Vorschläge.",
  "Polishing your transcript": "Dein Transkript wird überarbeitet",
  "We're improving punctuation and readability. Corrected passages appear below.":
    "Wir verbessern Zeichensetzung und Lesbarkeit. Korrigierte Abschnitte erscheinen unten.",
  "Save transcript": "Transkript speichern",
  "Saving your transcript": "Dein Transkript wird gespeichert",
  "The processing steps are finished. We're preparing your transcript for review and export.":
    "Die Verarbeitungsschritte sind abgeschlossen. Wir bereiten dein Transkript zur Prüfung und zum Export vor.",
  Transcription: "Transkription",
  "Transcription cancelled": "Transkription abgebrochen",
  "Your transcript is ready": "Dein Transkript ist fertig",
  "Waiting to start transcription": "Wartet auf Transkriptionsstart",
  "Preparing your audio": "Dein Audio wird vorbereitet",
  "Your progress is saved. Retry speaker separation or skip it to continue.":
    "Dein Fortschritt ist gespeichert. Versuche die Sprechertrennung erneut oder überspringe sie, um fortzufahren.",
  "Your progress is saved. Retry the failed step to continue.":
    "Dein Fortschritt ist gespeichert. Wiederhole den fehlgeschlagenen Schritt, um fortzufahren.",
  "Any transcript already created is still available.":
    "Ein bereits erstelltes Transkript bleibt verfügbar.",
  "Your transcript is available for review and export.":
    "Dein Transkript steht zur Prüfung und zum Export bereit.",
  "Your upload is complete. Processing starts automatically when a worker is available.":
    "Dein Upload ist abgeschlossen. Die Verarbeitung startet automatisch, sobald ein Worker verfügbar ist.",
  "We're continuing with your transcript without speaker separation.":
    "Wir setzen die Verarbeitung deines Transkripts ohne Sprechertrennung fort.",
  "We're extracting audio and preparing it for transcription.":
    "Wir extrahieren Audio und bereiten es für die Transkription vor.",
  "We're merging the transcribed blocks and resolving overlapping passages.":
    "Wir führen die transkribierten Blöcke zusammen und lösen überlappende Abschnitte auf.",
  "Transcription progress": "Transkriptionsfortschritt",
  Skipped: "Übersprungen",
  Pending: "Ausstehend",
  "Processing paused": "Verarbeitung pausiert",
  "Finishing up": "Wird abgeschlossen",
  Retrying: "Neuer Versuch",
  "Current step ·": "Aktueller Schritt ·",
  "Next: save your transcript for review":
    "Als Nächstes: Transkript zur Prüfung speichern",
  "Your transcript will open when it is ready.":
    "Dein Transkript wird geöffnet, sobald es fertig ist.",
  "Keep this page open until the upload is complete.":
    "Lass diese Seite geöffnet, bis der Upload abgeschlossen ist.",
  "Any available transcript is saved. You can return to it later.":
    "Jedes verfügbare Transkript wird gespeichert. Du kannst später darauf zurückkommen.",
  "Your transcript is saved and ready to use.":
    "Dein Transkript ist gespeichert und einsatzbereit.",
  "Your upload is complete. You can leave this page; processing continues in the background.":
    "Dein Upload ist abgeschlossen. Du kannst diese Seite verlassen. Die Verarbeitung läuft im Hintergrund weiter.",
  "Auto (transcript language)": "Automatisch (Transkriptsprache)",
  German: "Deutsch",
  French: "Französisch",
  Spanish: "Spanisch",
  Italian: "Italienisch",
  Portuguese: "Portugiesisch",
  Dutch: "Niederländisch",
  Ukrainian: "Ukrainisch",
  Turkish: "Türkisch",
  Arabic: "Arabisch",
  Japanese: "Japanisch",
  Korean: "Koreanisch",
  Chinese: "Chinesisch",
  "The paragraph could not be saved.":
    "Der Absatz konnte nicht gespeichert werden.",
  "Speaker assignment failed.": "Sprecherzuordnung fehlgeschlagen.",
  "The annotation could not be saved.":
    "Die Anmerkung konnte nicht gespeichert werden.",
  "The annotation could not be deleted.":
    "Die Anmerkung konnte nicht gelöscht werden.",
  "The speakers could not be identified.":
    "Die Sprecher konnten nicht erkannt werden.",
  "The suggestion could not be saved.":
    "Der Vorschlag konnte nicht gespeichert werden.",
  "The speakers could not be merged.":
    "Die Sprecher konnten nicht zusammengeführt werden.",
  "Grammar polish could not be generated.":
    "Die Grammatikkorrektur konnte nicht erstellt werden.",
  "AI insights could not be generated.":
    "Die KI-Auswertung konnte nicht erstellt werden.",
  "Workflows could not be loaded.":
    "Die Workflows konnten nicht geladen werden.",
  "The workflow could not be started.":
    "Der Workflow konnte nicht gestartet werden.",
  "A chat could not be started from this transcript.":
    "Aus diesem Transkript konnte kein Chat gestartet werden.",
  "Insights export failed.": "Export der Auswertung fehlgeschlagen.",
  "The transcript export failed.": "Der Transkriptexport ist fehlgeschlagen.",
  "Transcript workspace sections": "Bereiche des Transkript-Workspace",
  Summary: "Zusammenfassung",
  "Starting chat…": "Chat wird gestartet…",
  "Transcript details": "Transkriptdetails",
  Export: "Exportieren",
  "Export transcript": "Transkript exportieren",
  "Choose a file format for your transcript.":
    "Wähle ein Dateiformat für dein Transkript.",
  "File format": "Dateiformat",
  "Plain text": "Klartext",
  "Subtitles (.srt)": "Untertitel (.srt)",
  "Export format": "Exportformat",
  "Include AI summary": "KI-Zusammenfassung einschließen",
  "Includes AI insights when available.":
    "Enthält die KI-Auswertung, falls verfügbar.",
  "Generate a summary first to include it in your export.":
    "Erstelle zuerst eine Zusammenfassung, um sie in deinen Export aufzunehmen.",
  "Preparing…": "Wird vorbereitet…",
  "Following playback": "Folgt der Wiedergabe",
  Edited: "Bearbeitet",
  "Transcript version": "Transkriptversion",
  "Version:": "Version:",
  "Done editing": "Bearbeitung abschließen",
  "Transcript tools": "Transkript-Tools",
  "Show filters": "Filter anzeigen",
  "Polishing…": "Wird überarbeitet…",
  "Re-polish transcript": "Transkript erneut überarbeiten",
  "Polish transcript": "Transkript überarbeiten",
  "All speakers": "Alle Sprecher",
  "Filter by speaker": "Nach Sprecher filtern",
  "Review flags": "Prüfmarkierungen",
  "Filters active": "Filter aktiv",
  "Previous search match": "Vorheriger Suchtreffer",
  "Next search match": "Nächster Suchtreffer",
  "lines selected": "Zeilen ausgewählt",
  "Assign speaker": "Sprecher zuordnen",
  "Edit a paragraph at a time. Timestamps and speaker assignments stay with the original audio segments.":
    "Bearbeite jeweils einen Absatz. Zeitstempel und Sprecherzuordnungen bleiben bei den ursprünglichen Audioabschnitten.",
  "Save paragraph": "Absatz speichern",
  "No lines need review": "Keine Zeilen erfordern eine Prüfung",
  "Try clearing a filter or turn off Review flags.":
    "Setze einen Filter zurück oder deaktiviere die Prüfmarkierungen.",
  "Add bookmark": "Lesezeichen hinzufügen",
  "Add comment": "Kommentar hinzufügen",
  "Bookmarks & comments": "Lesezeichen & Kommentare",
  "Keep review notes attached to exact transcript moments.":
    "Verknüpfe Prüfnotizen mit genauen Stellen im Transkript.",
  Bookmark: "Lesezeichen",
  Comment: "Kommentar",
  "Copy timestamp link": "Zeitstempel-Link kopieren",
  "Bookmark a line or add a comment while reviewing.":
    "Setze beim Prüfen ein Lesezeichen oder füge einen Kommentar hinzu.",
  "AI insights": "KI-Auswertung",
  "Use in workflow": "In Workflow verwenden",
  "Export insights": "Auswertung exportieren",
  "Writing…": "Wird geschrieben…",
  Regenerate: "Neu generieren",
  "Summary, chapters, topics, and action items from the transcript.":
    "Zusammenfassung, Kapitel, Themen und Aufgaben aus dem Transkript.",
  "Output language": "Ausgabesprache",
  "AI insight output language": "Ausgabesprache der KI-Auswertung",
  "Regenerate to apply": "Zum Anwenden neu generieren",
  "chapter timestamp": "Kapitelzeitstempel",
  "hidden because it fell outside the video duration.":
    "ausgeblendet, da der Zeitstempel außerhalb der Videodauer lag.",
  Chapters: "Kapitel",
  Topics: "Themen",
  "Action items": "Aufgaben",
  "Copy action items": "Aufgaben kopieren",
  Copy: "Kopieren",
  "Generate insights when the transcript is ready.":
    "Erstelle eine Auswertung, sobald das Transkript fertig ist.",
  "Identify speaker names with AI": "Sprechernamen mit KI erkennen",
  "Configure a grammar/chat endpoint to identify speakers":
    "Konfiguriere einen Grammatik-/Chat-Endpunkt zur Sprechererkennung",
  "Merge speakers": "Sprecher zusammenführen",
  "detected. Rename speakers, play samples, or merge duplicate labels.":
    "erkannt. Benenne Sprecher um, spiele Hörproben ab oder führe doppelte Bezeichnungen zusammen.",
  Maybe: "Vielleicht",
  "Dismiss suggestion": "Vorschlag verwerfen",
  "Speaker assignment changes are preserved separately from the original transcript text.":
    "Änderungen an Sprecherzuordnungen werden getrennt vom ursprünglichen Transkripttext gespeichert.",
  "Speaker tools": "Sprecher-Tools",
  "Speaker separation has not produced any labels for this transcript.":
    "Die Sprechertrennung hat für dieses Transkript keine Bezeichnungen erzeugt.",
  "You can still review, edit, and export the transcript without speaker assignments.":
    "Du kannst das Transkript auch ohne Sprecherzuordnungen prüfen, bearbeiten und exportieren.",
  "Source audio": "Quellaudio",
  "Transcript only": "Nur Transkript",
  "Recorded source audio": "Aufgezeichnetes Quellaudio",
  "No recording attached": "Keine Aufnahme angehängt",
  "No source media attached": "Keine Quellmedien angehängt",
  "Select source recording": "Quellaufnahme auswählen",
  "Select recording": "Aufnahme auswählen",
  "Loading the recording…": "Aufnahme wird geladen…",
  "Record source audio to enable playback.":
    "Zeichne Quellaudio auf, um die Wiedergabe zu ermöglichen.",
  "This session has no recording. The transcript remains fully editable and exportable.":
    "Diese Sitzung hat keine Aufnahme. Das Transkript bleibt vollständig bearbeitbar und exportierbar.",
  Available: "Verfügbar",
  "Not requested": "Nicht angefragt",
  "Use transcript insights in a workflow":
    "Transkriptauswertung in einem Workflow verwenden",
  "Choose a saved workflow and review its inputs. The run receives this transcript, its summary, topics, chapters, and action items.":
    "Wähle einen gespeicherten Workflow und prüfe seine Eingaben. Die Ausführung erhält dieses Transkript mit Zusammenfassung, Themen, Kapiteln und Aufgaben.",
  "Loading workflows…": "Workflows werden geladen…",
  "No saved workflows are available. Create one in":
    "Keine gespeicherten Workflows verfügbar. Erstelle einen unter",
  "Agent workflows": "Agenten-Workflows",
  Workflow: "Workflow",
  "Choose a workflow": "Workflow wählen",
  "This workflow has no named input fields. It receives the structured transcript context directly.":
    "Dieser Workflow hat keine benannten Eingabefelder. Er erhält den strukturierten Transkriptkontext direkt.",
  "The transcript exceeds": "Das Transkript überschreitet",
  "characters. The run includes the opening excerpt and all generated insights.":
    "Zeichen. Die Ausführung enthält den Anfangsausschnitt und alle erstellten Auswertungen.",
  "Workspace members can inspect this workflow run and its input.":
    "Workspace-Mitglieder können diese Workflow-Ausführung und ihre Eingaben einsehen.",
  "Workflow started.": "Workflow gestartet.",
  "Start workflow": "Workflow starten",
  "This note stays linked to": "Diese Notiz bleibt verknüpft mit",
  "the selected moment": "der ausgewählten Stelle",
  "in the": "im",
  "Optional note": "Optionale Notiz",
  "What should be reviewed here?": "Was sollte hier geprüft werden?",
  "Identify speaker names": "Sprechernamen erkennen",
  "The AI looks for introductions and direct address in the transcript. Confident names are applied, uncertain ones are shown as suggestions. Names you set yourself are never changed.":
    "Die KI sucht im Transkript nach Vorstellungen und direkter Ansprache. Sichere Namen werden übernommen, unsichere als Vorschläge angezeigt. Selbst gesetzte Namen werden nie geändert.",
  "Participants (optional)": "Teilnehmer (optional)",
  "Anna Schmidt, Project lead": "Anna Schmidt, Projektleitung",
  "Ben Weber, Developer": "Ben Weber, Entwicklung",
  "One person per line, optionally followed by a comma and a role. Without a list only names spoken in the transcript are used.":
    "Eine Person pro Zeile, optional mit Komma und Rolle. Ohne Liste werden nur im Transkript genannte Namen verwendet.",
  Identify: "Erkennen",
  "All lines assigned to the source speaker will be moved to the target. Their transcript text is unchanged.":
    "Alle Zeilen des Quellsprechers werden dem Zielsprecher zugeordnet. Der Transkripttext bleibt unverändert.",
  "Merge this speaker": "Diesen Sprecher zusammenführen",
  "Keep this speaker": "Diesen Sprecher beibehalten",
  Target: "Ziel",
  "Writing AI insights": "KI-Auswertung wird erstellt",
  "Reading the full transcript and organizing the key moments.":
    "Das vollständige Transkript wird gelesen und die wichtigsten Momente werden geordnet.",
  "Live preview · lines may be refined when overlapping slices are fused.":
    "Live-Vorschau · Zeilen können beim Zusammenführen überlappender Abschnitte noch angepasst werden.",
  "Web search failed.": "Die Websuche ist fehlgeschlagen.",
  "This URL could not be browsed.": "Diese URL konnte nicht abgerufen werden.",
  "The URL could not be attached.": "Die URL konnte nicht angehängt werden.",
  "Search the web": "Im Web suchen",
  "Web search and browsing": "Websuche und Seitenabruf",
  "Search the public web, preview a page, or attach it as durable chat context.":
    "Durchsuche das öffentliche Web, sieh eine Seitenvorschau an oder hänge sie als dauerhaften Chatkontext an.",
  "Web action failed": "Webaktion fehlgeschlagen",
  "Web search query": "Websuchanfrage",
  "Search the web…": "Im Web suchen…",
  Search: "Suchen",
  "URL to browse": "Abzurufende URL",
  "Or browse a URL directly, e.g. https://example.com":
    "Oder direkt eine URL abrufen, z. B. https://example.com",
  "Browse URL": "URL abrufen",
  "Search results will appear here.": "Suchergebnisse erscheinen hier.",
  "Preview page": "Seitenvorschau",
  "Attach to chat": "An Chat anhängen",
  "Page preview": "Seitenvorschau",
  "Attach preview to chat": "Vorschau an Chat anhängen",
  "Attach page to chat": "Seite an Chat anhängen",
  "Open preview in a new tab": "Vorschau in neuem Tab öffnen",
  "Open page": "Seite öffnen",
  "Select Preview on a result to read a safe text extraction.":
    "Wähle bei einem Ergebnis die Vorschau, um eine sichere Textextraktion zu lesen.",
  "Conversation context could not be loaded.":
    "Der Unterhaltungskontext konnte nicht geladen werden.",
  "Project context could not be updated.":
    "Der Projektkontext konnte nicht aktualisiert werden.",
  "The project could not be created.":
    "Das Projekt konnte nicht erstellt werden.",
  "Context could not be updated.":
    "Der Kontext konnte nicht aktualisiert werden.",
  "Context could not be pinned.": "Der Kontext konnte nicht angeheftet werden.",
  "Conversation context": "Unterhaltungskontext",
  Context: "Kontext",
  "Hide context inspector": "Kontextansicht ausblenden",
  "Loading attached context…": "Angehängter Kontext wird geladen…",
  "Project context": "Projektkontext",
  Attached: "Angehängt",
  Optional: "Optional",
  "A project brief follows this conversation and keeps responses aligned across turns.":
    "Eine Projektbeschreibung begleitet diese Unterhaltung und sorgt für konsistente Antworten.",
  "Members can use the attached brief.":
    "Mitglieder können die angehängte Beschreibung verwenden.",
  "No project": "Kein Projekt",
  " · Workspace": " · Workspace",
  "Create project": "Projekt erstellen",
  "Chat context": "Chatkontext",
  "this message ·": "diese Nachricht ·",
  "Keep in conversation context": "Im Unterhaltungskontext behalten",
  Attach: "Anhängen",
  "Manage knowledge": "Wissen verwalten",
  "Empty note": "Leere Notiz",
  Detach: "Ablösen",
  "Open notes": "Notizen öffnen",
  "Organization-default MCP servers are attached to new chats automatically. Other connected servers stay opt-in for this conversation. Tool calls and their bounded results stay attached to the relevant chat turn.":
    "Standard-MCP-Server der Organisation werden neuen Chats automatisch angehängt. Andere verbundene Server bleiben für diese Unterhaltung optional. Tool-Aufrufe und ihre begrenzten Ergebnisse bleiben dem jeweiligen Chatbeitrag zugeordnet.",
  "Inspect MCP": "MCP prüfen",
  "Open live transcription": "Live-Transkription öffnen",
  "Create project context": "Projektkontext erstellen",
  "Save a short brief that is automatically included whenever this project is attached to a conversation.":
    "Speichere eine kurze Beschreibung, die automatisch eingefügt wird, wenn dieses Projekt an eine Unterhaltung angehängt wird.",
  "Project name": "Projektname",
  "Project brief": "Projektbeschreibung",
  "Goals, terminology, constraints, and decisions…":
    "Ziele, Begriffe, Vorgaben und Entscheidungen…",
  "Private project": "Privates Projekt",
  "Workspace project": "Workspace-Projekt",
  "Knowledge sources stay available to add across new chats.":
    "Wissensquellen bleiben zum Hinzufügen in neuen Chats verfügbar.",
  "Attach Knowledge sources, Notes, MCP servers, and transcription sessions to this conversation.":
    "Hänge Wissensquellen, Notizen, MCP-Server und Transkriptionssitzungen an diese Unterhaltung an.",
  "Activity rhythm": "Aktivitätsrhythmus",
  "Workspace runs over the last 90 days.":
    "Workspace-Ausführungen der letzten 90 Tage.",
  "AI runs · 90d": "KI-Ausführungen · 90 Tage",
  "Success rate": "Erfolgsquote",
  "Current workspace": "Aktueller Workspace",
  "Workspace stack": "Workspace-Ausstattung",
  "Connected capacity at a glance.": "Verbundene Kapazität auf einen Blick.",
  "Endpoints enabled": "Aktive Endpunkte",
  "MCP servers enabled": "Aktive MCP-Server",
  "Successful runs": "Erfolgreiche Ausführungen",
  "Workspace lifecycle": "Workspace-Lebenszyklus",
  "Set up the speaker library, or archive, leave, or permanently remove this workspace.":
    "Richte die Sprecherbibliothek ein oder archiviere, verlasse oder lösche diesen Workspace.",
  "Archive, leave, or permanently remove this workspace.":
    "Archiviere, verlasse oder entferne diesen Workspace endgültig.",
  "Archiving hides the workspace without deleting its content. Permanent deletion cannot be undone.":
    "Die Archivierung blendet den Workspace aus, ohne Inhalte zu löschen. Eine endgültige Löschung kann nicht rückgängig gemacht werden.",
  "Hi, what do you need today?": "Hallo, was brauchst du heute?",
  "What would you like to explore?": "Was möchtest du erkunden?",
  "Let's turn your ideas into a plan.":
    "Machen wir aus deinen Ideen einen Plan.",
  "Need a summary? Just ask.":
    "Brauchst du eine Zusammenfassung? Frag einfach.",
  "What can I help you create?": "Was möchtest du mit meiner Hilfe erstellen?",
  English: "Englisch",
  "Delete {value0}?": "{value0} löschen?",
  "Remove the {value0} connection?": "Die Verbindung {value0} entfernen?",
  "Delete {value0}": "{value0} löschen",
  "Enable {value0}": "{value0} aktivieren",
  "Test {value0}": "{value0} testen",
  "Connections ({value0})": "Verbindungen ({value0})",
  "Remove connection {value0} to {value1}":
    "Verbindung von {value0} zu {value1} entfernen",
  "Remove {value0} mapping": "Zuordnung {value0} entfernen",
  "Delete {value0} run": "Ausführung {value0} löschen",
  "{value0} failed": "{value0} fehlgeschlagen",
  "{value0} activities ({value1} raw events) for troubleshooting and audit.":
    "{value0} Aktivitäten ({value1} Rohereignisse) zur Fehleranalyse und Prüfung.",
  "{value0} streaming chunks combined · {value1} characters":
    "{value0} Streaming-Abschnitte zusammengeführt · {value1} Zeichen",
  "{value0} preview": "Vorschau von {value0}",
  "Uploading {value0}": "{value0} wird hochgeladen",
  "Remove {value0}": "{value0} entfernen",
  "Retry {value0}": "{value0} erneut versuchen",
  "{value0} actions need approval": "{value0} Aktionen benötigen eine Freigabe",
  "Allow {value0}": "{value0} erlauben",
  "Query: {value0}": "Anfrage: {value0}",
  " · expires {value0}": " · läuft ab am {value0}",
  "Open {value0}": "{value0} öffnen",
  "Actions for {value0}": "Aktionen für {value0}",
  "Edit folder {value0}": "Ordner {value0} bearbeiten",
  "Delete folder {value0}": "Ordner {value0} löschen",
  "Edit tag {value0}": "Tag {value0} bearbeiten",
  "Delete tag {value0}": "Tag {value0} löschen",
  "Chats in “{value0}” will become unfiled.":
    "Chats in „{value0}“ werden keinem Ordner mehr zugeordnet.",
  "The “{value0}” tag will be removed from all chats.":
    "Das Tag „{value0}“ wird aus allen Chats entfernt.",
  "Open {value0} in a new tab": "{value0} in einem neuen Tab öffnen",
  "Download {value0}": "{value0} herunterladen",
  "Uploading {value0}%": "{value0}% hochgeladen",
  "Resume with {value0}": "Mit {value0} fortsetzen",
  "Edit {value0}": "{value0} bearbeiten",
  "Delete “{value0}”?": "„{value0}“ löschen?",
  "{value0} chunks": "{value0} Abschnitte",
  "Save {value0} to Knowledge": "{value0} im Wissen speichern",
  "Remove {value0} from this chat": "{value0} aus diesem Chat entfernen",
  "Jump to {value0} {value1}": "Zu {value0} {value1} springen",
  "Models for {value0}": "Modelle für {value0}",
  "Remove {value0} from favorites": "{value0} aus Favoriten entfernen",
  "Add {value0} to favorites": "{value0} zu Favoriten hinzufügen",
  "Endpoint setup progress: step {value0} of {value1}":
    "Fortschritt der Endpunkteinrichtung: Schritt {value0} von {value1}",
  " Examples: {value0}.": " Beispiele: {value0}.",
  "{value0} models available from the latest check.":
    "{value0} Modelle aus der letzten Prüfung verfügbar.",
  "Capabilities: {value0}": "Funktionen: {value0}",
  "{value0} for {value1}": "{value0} für {value1}",
  "Select workspace ({value0})": "Workspace auswählen ({value0})",
  "Select workspace · {value0}": "Workspace auswählen · {value0}",
  "{value0} · Disabled by platform administrator":
    "{value0} · Vom Plattformadministrator deaktiviert",
  "Hide {value0}": "{value0} ausblenden",
  "Show {value0}": "{value0} anzeigen",
  "{value0} account menu": "Kontomenü von {value0}",
  "{value0} · Account menu": "{value0} · Kontomenü",
  "{value0}'s profile picture": "Profilbild von {value0}",
  "Reindex {value0}": "{value0} neu indexieren",
  "{value0} library items": "{value0} Bibliothekseinträge",
  "Indexing{value0}": "Wird indexiert{value0}",
  "Remove from {value0}": "Aus {value0} entfernen",
  "“{value0}” will be deleted. Files are kept in My files, and subfolders move up one level.":
    "„{value0}“ wird gelöscht. Dateien bleiben unter „Meine Dateien“ erhalten und Unterordner werden eine Ebene nach oben verschoben.",
  "Recognizing speakers · {value0} speaker labels available":
    "Sprecher werden erkannt · {value0} Sprecherbezeichnungen verfügbar",
  "Polishing transcript · {value0} of {value1} text blocks ready":
    "Transkript wird überarbeitet · {value0} von {value1} Textblöcken fertig",
  "{value0} in room": "{value0} im Raum",
  "{value0} is ready. The transcript starts as soon as audio arrives.":
    "{value0} ist bereit. Das Transkript beginnt, sobald Audio eintrifft.",
  "{value0} people in the room": "{value0} Personen im Raum",
  "Accept {value0}": "{value0} annehmen",
  "Reject {value0}": "{value0} ablehnen",
  "{value0} is dominant": "{value0} ist dominant",
  "{value0}% local audio level · source-separated audio":
    "{value0}% lokaler Audiopegel · nach Quellen getrenntes Audio",
  "Approve {value0}": "{value0} freigeben",
  "Deny {value0}": "{value0} ablehnen",
  "Until {value0}": "Bis {value0}",
  "{value0}% audio level": "{value0}% Audiopegel",
  "{value0} is speaking": "{value0} spricht",
  "Open details for {value0}": "Details für {value0} öffnen",
  "Collapse {value0}": "{value0} einklappen",
  "Expand {value0}": "{value0} ausklappen",
  "Search {value0}": "{value0} durchsuchen",
  "{value0} source view": "Quellenansicht für {value0}",
  "{value0}% audio level waveform": "Wellenform mit {value0}% Audiopegel",
  "{value0}: select date and time": "{value0}: Datum und Uhrzeit auswählen",
  "{value0} · Stream found. JustAI captures it on the server; your browser can be closed.":
    "{value0} · Stream gefunden. JustAI nimmt ihn auf dem Server auf. Du kannst deinen Browser schließen.",
  "Microphone {value0}": "Mikrofon {value0}",
  "{value0} discovered tools": "{value0} erkannte Tools",
  "{value0} allowlisted tools": "{value0} zugelassene Tools",
  "Stop action for {value0}": "Aktion für {value0} stoppen",
  "{value0} memory": "{value0} Erinnerungen",
  "“{value0}” will be permanently removed. This action cannot be undone.":
    "„{value0}“ wird endgültig entfernt. Diese Aktion kann nicht rückgängig gemacht werden.",
  "Welcome, {value0}.": "Willkommen, {value0}.",
  "You’re signed in as {value0}{value1}.":
    "Du bist als {value0}{value1} angemeldet.",
  " and have {value0} access to this workspace":
    " und hast {value0}-Zugriff auf diesen Workspace",
  " · {value0} OIDC provider(s) enabled": " · {value0} OIDC-Anbieter aktiviert",
  "{value0} of {value1} enabled": "{value0} von {value1} aktiviert",
  "{value0} active runs · {value1} approvals":
    "{value0} aktive Ausführungen · {value1} Freigaben",
  "{value0} status": "Status von {value0}",
  "This also deletes {value0} owned workspace(s). Type DELETE to continue.":
    "Dies löscht auch {value0} eigene Workspaces. Gib zum Fortfahren DELETE ein.",
  "This permanently removes {value0}. Type DELETE to continue.":
    "Dies entfernt {value0} endgültig. Gib zum Fortfahren DELETE ein.",
  "Choose logo for {value0}": "Logo für {value0} wählen",
  "Permanently delete {value0}? Type DELETE to confirm. This cannot be undone.":
    "{value0} endgültig löschen? Gib zur Bestätigung DELETE ein. Dies kann nicht rückgängig gemacht werden.",
  "this {value0}": "diese Ressource ({value0})",
  "{value0}s since heartbeat": "{value0}s seit Heartbeat",
  "{value0} provider {value1} recorded in the last hour.":
    "Beim Anbieter erfasst in der letzten Stunde: {value0} {value1}.",
  "{value0} MCP {value1} reported.": "MCP-Meldungen: {value0} {value1}.",
  "Delete announcement: {value0}": "Ankündigung löschen: {value0}",
  " · tested {value0}": " · getestet am {value0}",
  "{value0} actions on {value1}": "{value0} Aktionen am {value1}",
  "Account created {value0}": "Konto erstellt am {value0}",
  "Role for {value0}": "Rolle für {value0}",
  "Remove {value0}?": "{value0} entfernen?",
  "This person will lose access to {value0}. Their existing workspace data remains available to the workspace.":
    "Diese Person verliert den Zugriff auf {value0}. Ihre bestehenden Workspace-Daten bleiben im Workspace verfügbar.",
  "Transfer ownership to {value0}?": "Inhaberschaft an {value0} übertragen?",
  "You will become an admin of {value0}. {value1} will become the new owner.":
    "Du wirst Administrator von {value0}. {value1} wird neuer Inhaber.",
  "Archive {value0}?": "{value0} archivieren?",
  "Leave {value0}?": "{value0} verlassen?",
  "Reading name captions · {value0} of {value1} images analyzed":
    "Namenseinblendungen werden gelesen · {value0} von {value1} Bildern analysiert",
  " · {value0} could not be read": " · {value0} konnten nicht gelesen werden",
  "Video caption at {value0}: {value1}":
    "Videoeinblendung bei {value0}: {value1}",
  "{value0} document targets": "{value0} Dokumentziele",
  "{value0} steps": "{value0} Schritte",
  "Step {value0} of {value1}: {value2}":
    "Schritt {value0} von {value1}: {value2}",
  "You are sending audio to {value0}. Keep this tab open.":
    "Du sendest Audio an {value0}. Lass diesen Tab geöffnet.",
  "{value0} / {value1} blocks processed":
    "{value0} / {value1} Blöcke verarbeitet",
  "{value0} speakers": "{value0} Sprecher",
  "{value0} text blocks": "{value0} Textblöcke",
  "Position {value0} in the queue. Processing starts when a worker is available.":
    "Position {value0} in der Warteschlange. Die Verarbeitung startet, sobald ein Worker verfügbar ist.",
  "Step {value0} of {value1} · {value2}":
    "Schritt {value0} von {value1} · {value2}",
  "{value0} progress": "Fortschritt: {value0}",
  " · {value0} elapsed": " · {value0} vergangen",
  "Next: {value0}": "Als Nächstes: {value0}",
  " · {value0} live preview lines": " · {value0} Live-Vorschauzeilen",
  " · {value0} matches": " · {value0} Treffer",
  "Select paragraph at {value0}": "Absatz bei {value0} auswählen",
  "Edit paragraph at {value0}": "Absatz bei {value0} bearbeiten",
  "Jump to {value0}": "Zu {value0} springen",
  "Rename {value0}": "{value0} umbenennen",
  "Accept name {value0}": "Namen {value0} übernehmen",
  "Stop sample for {value0}": "Hörprobe für {value0} stoppen",
  "Play sample for {value0}": "Hörprobe für {value0} abspielen",
  "{value0} · Click or drop to replace":
    "{value0} · Zum Ersetzen klicken oder Datei ablegen",
  "{value0} needs attention": "{value0} erfordert Aufmerksamkeit",
  "Preview {value0}": "Vorschau von {value0}",
  "Attach {value0} to chat": "{value0} an Chat anhängen",
  "Keep {value0} in conversation context":
    "{value0} im Unterhaltungskontext behalten",
  "{value0} runs on {value1}": "{value0} Ausführungen am {value1}",
  "Workspace defaults saved.": "Workspace-Standardeinstellungen gespeichert.",
  "Workspace defaults saved": "Workspace-Standardeinstellungen gespeichert",
  "Workspace defaults could not be saved":
    "Workspace-Standardeinstellungen konnten nicht gespeichert werden",
  "Defaults could not be saved.":
    "Standardeinstellungen konnten nicht gespeichert werden.",
  "Platform defaults saved.": "Plattform-Standardeinstellungen gespeichert.",
  "Platform defaults saved": "Plattform-Standardeinstellungen gespeichert",
  "Platform defaults could not be saved":
    "Plattform-Standardeinstellungen konnten nicht gespeichert werden",
  "Platform defaults could not be saved.":
    "Plattform-Standardeinstellungen konnten nicht gespeichert werden.",
  "Markdown file": "Markdown-Datei",
  "Plain text file": "Klartextdatei",
  "Name and instructions are required for a native agent.":
    "Name und Anweisungen sind für einen nativen Agenten erforderlich.",
  "Native agent could not be saved":
    "Nativer Agent konnte nicht gespeichert werden",
  "The native agent could not be saved.":
    "Der native Agent konnte nicht gespeichert werden.",
  "Give the remote agent a name and endpoint URL.":
    "Gib dem externen Agenten einen Namen und eine Endpunkt-URL.",
  "Workspace agents require a workspace connection.":
    "Workspace-Agenten benötigen eine Workspace-Verbindung.",
  "Remote agent could not be connected":
    "Externer Agent konnte nicht verbunden werden",
  "The remote agent could not be connected.":
    "Der externe Agent konnte nicht verbunden werden.",
  "Connection test passed": "Verbindungstest erfolgreich",
  "Connection test failed": "Verbindungstest fehlgeschlagen",
  "The connection test failed.": "Der Verbindungstest ist fehlgeschlagen.",
  "Connection could not be updated":
    "Verbindung konnte nicht aktualisiert werden",
  "The connection could not be updated.":
    "Die Verbindung konnte nicht aktualisiert werden.",
  "Workflow could not be started": "Workflow konnte nicht gestartet werden",
  "Run deleted": "Ausführung gelöscht",
  "Run could not be deleted": "Ausführung konnte nicht gelöscht werden",
  "The run could not be deleted.":
    "Die Ausführung konnte nicht gelöscht werden.",
  "Worker claimed the run and started execution.":
    "Ein Worker hat den Auftrag übernommen und die Ausführung gestartet.",
  "Agent started processing this node.":
    "Der Agent hat die Verarbeitung dieses Knotens gestartet.",
  "The exact requested action was approved.":
    "Die konkret angefragte Aktion wurde freigegeben.",
  "The requested action was rejected.":
    "Die angefragte Aktion wurde abgelehnt.",
  "The approval expired before the action was approved.":
    "Die Freigabe ist abgelaufen, bevor die Aktion freigegeben wurde.",
  "Cancellation was requested.": "Der Abbruch wurde angefordert.",
  Image: "Bild",
  "Ready to send": "Bereit zum Senden",
  "See details": "Details anzeigen",
  "Web search": "Websuche",
  "Create PDF": "PDF erstellen",
  "Find templates": "Vorlagen suchen",
  "Read template": "Vorlage lesen",
  "Fill template": "Vorlage ausfüllen",
  "List attachments": "Anhänge auflisten",
  "Read attachment": "Anhang lesen",
  "Create file": "Datei erstellen",
  "Give this assistant a name.": "Gib diesem Assistenten einen Namen.",
  "Assistant could not be saved": "Assistent konnte nicht gespeichert werden",
  "The assistant could not be saved.":
    "Der Assistent konnte nicht gespeichert werden.",
  "Assistant deleted": "Assistent gelöscht",
  "Assistant could not be deleted": "Assistent konnte nicht gelöscht werden",
  "The assistant could not be deleted.":
    "Der Assistent konnte nicht gelöscht werden.",
  "Automation created": "Automatisierung erstellt",
  "Automation could not be saved":
    "Automatisierung konnte nicht gespeichert werden",
  "Automation could not be saved.":
    "Automatisierung konnte nicht gespeichert werden.",
  "Automation could not be updated":
    "Automatisierung konnte nicht aktualisiert werden",
  "Automation could not be updated.":
    "Automatisierung konnte nicht aktualisiert werden.",
  "Automation deleted": "Automatisierung gelöscht",
  "Automation could not be deleted":
    "Automatisierung konnte nicht gelöscht werden",
  "Automation could not be deleted.":
    "Automatisierung konnte nicht gelöscht werden.",
  "Automation started": "Automatisierung gestartet",
  "Automation could not start": "Automatisierung konnte nicht gestartet werden",
  "Automation could not start.":
    "Automatisierung konnte nicht gestartet werden.",
  "Run history could not be loaded":
    "Ausführungsverlauf konnte nicht geladen werden",
  "Run history could not be loaded.":
    "Ausführungsverlauf konnte nicht geladen werden.",
  "Searching sources": "Quellen werden durchsucht",
  "Creating image": "Bild wird erstellt",
  "Creating file": "Datei wird erstellt",
  "Writing answer": "Antwort wird geschrieben",
  "Planning a helpful answer": "Eine hilfreiche Antwort wird geplant",
  "Understanding your request": "Deine Anfrage wird analysiert",
  "The endpoint could not be saved.":
    "Der Endpunkt konnte nicht gespeichert werden.",
  "Endpoint checks completed": "Endpunktprüfungen abgeschlossen",
  "Endpoint checks found issues": "Endpunktprüfungen haben Probleme gefunden",
  "Endpoint test failed": "Endpunkttest fehlgeschlagen",
  "Endpoint removed": "Endpunkt entfernt",
  "Endpoint could not be removed": "Endpunkt konnte nicht entfernt werden",
  "The endpoint could not be removed.":
    "Der Endpunkt konnte nicht entfernt werden.",
  "Endpoint could not be updated": "Endpunkt konnte nicht aktualisiert werden",
  "The endpoint could not be updated.":
    "Der Endpunkt konnte nicht aktualisiert werden.",
  "Default endpoint updated": "Standard-Endpunkt aktualisiert",
  "Default endpoint could not be changed":
    "Standard-Endpunkt konnte nicht geändert werden",
  "The default endpoint could not be changed.":
    "Der Standard-Endpunkt konnte nicht geändert werden.",
  "Configure an enabled image-generation endpoint in Settings first.":
    "Konfiguriere zuerst einen aktiven Bildgenerierungs-Endpunkt in den Einstellungen.",
  "Choose an image to edit.": "Wähle ein Bild zum Bearbeiten.",
  "Choose a PNG, JPEG, or WebP image.": "Wähle ein PNG-, JPEG- oder WebP-Bild.",
  "Images are limited to 15 MB.": "Bilder sind auf 15 MB begrenzt.",
  "Knowledge status refresh failed. Retry when the backend is available.":
    "Aktualisierung des Wissensstatus fehlgeschlagen. Versuche es erneut, sobald das Backend verfügbar ist.",
  "Each file is limited to 25 MB.": "Jede Datei ist auf 25 MB begrenzt.",
  "Unsupported attachment. Use PDF, Office, OpenDocument, email, or a text-based format.":
    "Nicht unterstützter Anhang. Verwende PDF, Office, OpenDocument, E-Mail oder ein textbasiertes Format.",
  "Enter a valid public http(s) URL.":
    "Gib eine gültige öffentliche HTTP(S)-URL ein.",
  "URL queued for indexing. Private network targets are blocked by the backend.":
    "URL zur Indexierung eingereiht. Private Netzwerkziele werden vom Backend blockiert.",
  Indexing: "Wird indexiert",
  "URL queued for indexing.": "URL zur Indexierung eingereiht.",
  "Note added to Knowledge.": "Notiz zum Wissen hinzugefügt.",
  "Memory saved and available across chats.":
    "Erinnerung gespeichert und in deinen Chats verfügbar.",
  "Transcript added to Knowledge.": "Transkript zum Wissen hinzugefügt.",
  "Note updated.": "Notiz aktualisiert.",
  "Reindexing started.": "Neuindexierung gestartet.",
  "Memory updated.": "Erinnerung aktualisiert.",
  "Item added to the space.": "Eintrag zum Bereich hinzugefügt.",
  "Some selected items could not be deleted. Reload and try again.":
    "Einige ausgewählte Einträge konnten nicht gelöscht werden. Lade neu und versuche es erneut.",
  "JustAI ingress": "JustAI-Audioeingang",
  "Shared audio track": "Geteilte Audiospur",
  "Custom adapter": "Eigener Adapter",
  "Meeting adapter": "Meeting-Adapter",
  "Select date and time": "Datum und Uhrzeit auswählen",
  "Received an invalid event from the transcription server.":
    "Ungültiges Ereignis vom Transkriptionsserver empfangen.",
  "The live transcription connection could not be established.":
    "Die Live-Transkriptionsverbindung konnte nicht hergestellt werden.",
  "The live transcription connection dropped; reconnecting…":
    "Die Live-Transkriptionsverbindung wurde unterbrochen; erneute Verbindung…",
  "Browser tab or system audio capture ended.":
    "Die Aufnahme von Browser-Tab- oder Systemaudio wurde beendet.",
  "Received an invalid capture event from the transcription server.":
    "Ungültiges Aufnahmeereignis vom Transkriptionsserver empfangen.",
  "The audio capture connection could not be established.":
    "Die Audioaufnahmeverbindung konnte nicht hergestellt werden.",
  "The audio capture connection dropped. Restart audio to reconnect.":
    "Die Audioaufnahmeverbindung wurde unterbrochen. Starte Audio neu, um dich erneut zu verbinden.",
  "Add a stream or meeting bot source to this room first.":
    "Füge diesem Raum zuerst einen Stream oder eine Meeting-Bot-Quelle hinzu.",
  "A speaker name is required.": "Ein Sprechername ist erforderlich.",
  "Passwords do not match.": "Die Passwörter stimmen nicht überein.",
  "OAuth authorization needs attention":
    "OAuth-Autorisierung erfordert Aufmerksamkeit",
  "Note created": "Notiz erstellt",
  "Note could not be created": "Notiz konnte nicht erstellt werden",
  "Note saved": "Notiz gespeichert",
  "Note could not be saved": "Notiz konnte nicht gespeichert werden",
  "The note could not be saved.": "Die Notiz konnte nicht gespeichert werden.",
  "Note could not be updated": "Notiz konnte nicht aktualisiert werden",
  "Note deleted": "Notiz gelöscht",
  "Note could not be deleted": "Notiz konnte nicht gelöscht werden",
  "The note could not be deleted.": "Die Notiz konnte nicht gelöscht werden.",
  "Note could not be added to chat":
    "Notiz konnte nicht zum Chat hinzugefügt werden",
  "The note could not be added to chat.":
    "Die Notiz konnte nicht zum Chat hinzugefügt werden.",
  "Maintenance message saved": "Wartungsnachricht gespeichert",
  "Maintenance message could not be saved":
    "Wartungsnachricht konnte nicht gespeichert werden",
  "Platform settings could not be saved.":
    "Die Plattformeinstellungen konnten nicht gespeichert werden.",
  "Platform control could not be updated":
    "Plattformsteuerung konnte nicht aktualisiert werden",
  "The control could not be updated.":
    "Die Steuerung konnte nicht aktualisiert werden.",
  "User updated": "Benutzer aktualisiert",
  "User could not be updated": "Benutzer konnte nicht aktualisiert werden",
  "User could not be updated.": "Benutzer konnte nicht aktualisiert werden.",
  "Workspace updated": "Workspace aktualisiert",
  "Workspace could not be updated":
    "Workspace konnte nicht aktualisiert werden",
  "Workspace could not be updated.":
    "Workspace konnte nicht aktualisiert werden.",
  "Session revoked": "Sitzung widerrufen",
  "The action could not be completed.":
    "Die Aktion konnte nicht abgeschlossen werden.",
  "The resource could not be created.":
    "Die Ressource konnte nicht erstellt werden.",
  "No additional details.": "Keine weiteren Details.",
  Expired: "Abgelaufen",
  "Announcement message is required.":
    "Eine Ankündigungsnachricht ist erforderlich.",
  "Priority must be a whole number.":
    "Die Priorität muss eine ganze Zahl sein.",
  "A valid start time is required.": "Eine gültige Startzeit ist erforderlich.",
  "The end time must be after the start time.":
    "Die Endzeit muss nach der Startzeit liegen.",
  "Announcement could not be saved":
    "Ankündigung konnte nicht gespeichert werden",
  "Announcement could not be saved.":
    "Ankündigung konnte nicht gespeichert werden.",
  "Announcement removed": "Ankündigung entfernt",
  "Announcement could not be deleted":
    "Ankündigung konnte nicht gelöscht werden",
  "Announcement could not be deleted.":
    "Ankündigung konnte nicht gelöscht werden.",
  "Display name, slug, issuer, client ID, and redirect URL are required.":
    "Anzeigename, Kurzkennung, Issuer, Client-ID und Weiterleitungs-URL sind erforderlich.",
  "A client secret is required for a new provider.":
    "Für einen neuen Anbieter ist ein Client-Secret erforderlich.",
  "Identity provider could not be saved":
    "Identitätsanbieter konnte nicht gespeichert werden",
  "Provider could not be saved.": "Anbieter konnte nicht gespeichert werden.",
  "OIDC discovery succeeded": "OIDC-Erkennung erfolgreich",
  "OIDC discovery failed": "OIDC-Erkennung fehlgeschlagen",
  "OIDC discovery failed.": "OIDC-Erkennung fehlgeschlagen.",
  "Identity provider removed": "Identitätsanbieter entfernt",
  "Identity provider could not be deleted":
    "Identitätsanbieter konnte nicht gelöscht werden",
  "Provider could not be deleted.": "Anbieter konnte nicht gelöscht werden.",
  "Privacy settings saved. The retention worker will apply them automatically.":
    "Datenschutzeinstellungen gespeichert. Der Aufbewahrungs-Worker wendet sie automatisch an.",
  "Privacy settings saved": "Datenschutzeinstellungen gespeichert",
  "Privacy settings could not be saved":
    "Datenschutzeinstellungen konnten nicht gespeichert werden",
  "Privacy settings could not be saved.":
    "Datenschutzeinstellungen konnten nicht gespeichert werden.",
  "Your data export is ready.": "Dein Datenexport ist fertig.",
  "Data export ready": "Datenexport fertig",
  "Data export failed": "Datenexport fehlgeschlagen",
  "The data export failed.": "Der Datenexport ist fehlgeschlagen.",
  "Retention cleanup complete": "Aufbewahrungsbereinigung abgeschlossen",
  "Cleanup could not be completed":
    "Bereinigung konnte nicht abgeschlossen werden",
  "Cleanup could not be completed.":
    "Bereinigung konnte nicht abgeschlossen werden.",
  "Apple mobile device": "Mobiles Apple-Gerät",
  "Android device": "Android-Gerät",
  "Mac browser": "Mac-Browser",
  "Windows browser": "Windows-Browser",
  "Linux browser": "Linux-Browser",
  "Unknown device": "Unbekanntes Gerät",
  "Profile pictures are limited to 2 MB.":
    "Profilbilder sind auf 2 MB begrenzt.",
  "Choose a PNG, JPEG, GIF, or WebP image.":
    "Wähle ein PNG-, JPEG-, GIF- oder WebP-Bild.",
  "Profile picture updated.": "Profilbild aktualisiert.",
  "Profile picture removed.": "Profilbild entfernt.",
  "Display name is required.": "Ein Anzeigename ist erforderlich.",
  "Display name updated.": "Anzeigename aktualisiert.",
  "Device signed out.": "Gerät abgemeldet.",
  "Other devices have been signed out.": "Andere Geräte wurden abgemeldet.",
  "Workspace created": "Workspace erstellt",
  "Workspace could not be created": "Workspace konnte nicht erstellt werden",
  "The workspace could not be created.":
    "Der Workspace konnte nicht erstellt werden.",
  "Workspace renamed": "Workspace umbenannt",
  "Workspace could not be renamed": "Workspace konnte nicht umbenannt werden",
  "The workspace could not be renamed.":
    "Der Workspace konnte nicht umbenannt werden.",
  "Member added": "Mitglied hinzugefügt",
  "Member could not be added": "Mitglied konnte nicht hinzugefügt werden",
  "The member could not be added.":
    "Das Mitglied konnte nicht hinzugefügt werden.",
  "Member role could not be updated":
    "Mitgliederrolle konnte nicht aktualisiert werden",
  "The member role could not be updated.":
    "Die Mitgliederrolle konnte nicht aktualisiert werden.",
  "Ownership transferred": "Inhaberschaft übertragen",
  "Ownership could not be transferred":
    "Inhaberschaft konnte nicht übertragen werden",
  "The workspace ownership could not be transferred.":
    "Die Workspace-Inhaberschaft konnte nicht übertragen werden.",
  "Member removed": "Mitglied entfernt",
  "Member could not be removed": "Mitglied konnte nicht entfernt werden",
  "The member could not be removed.":
    "Das Mitglied konnte nicht entfernt werden.",
  "Workspace archived": "Workspace archiviert",
  "Workspace could not be archived": "Workspace konnte nicht archiviert werden",
  "The workspace could not be archived.":
    "Der Workspace konnte nicht archiviert werden.",
  "You left the workspace": "Du hast den Workspace verlassen",
  "Could not leave workspace": "Workspace konnte nicht verlassen werden",
  "You could not leave this workspace.":
    "Du konntest diesen Workspace nicht verlassen.",
  "Workspace deleted": "Workspace gelöscht",
  "Workspace could not be deleted": "Workspace konnte nicht gelöscht werden",
  "The workspace could not be deleted.":
    "Der Workspace konnte nicht gelöscht werden.",
  "The room sent an invalid event.":
    "Der Raum hat ein ungültiges Ereignis gesendet.",
  "The room connection failed; reconnecting…":
    "Die Raumverbindung ist fehlgeschlagen; erneute Verbindung…",
  "The room connection closed; reconnecting…":
    "Die Raumverbindung wurde geschlossen; erneute Verbindung…",
  "Choose a video file first.": "Wähle zuerst eine Videodatei.",
  "Select an available vision endpoint and model for speaker name captions.":
    "Wähle einen verfügbaren Endpunkt mit Bildverständnis und ein Modell für Sprechernameneinblendungen.",
  "Speaker names": "Sprechernamen",
  Finalization: "Abschluss",
  "Verbatim only": "Nur wortgetreu",
  "timing unavailable": "Zeitangaben nicht verfügbar",
  "<1s speaking": "<1s gesprochen",
  "Enter a complete http:// or https:// URL.":
    "Gib eine vollständige HTTP://- oder HTTPS://-URL ein.",
  "Enter a project name.": "Gib einen Projektnamen ein.",
  "Configure {workspace} and everything available to its members.":
    "Konfiguriere {workspace} und alles, was seinen Mitgliedern zur Verfügung steht.",
  "your active workspace": "deinen aktiven Workspace",
  "{count} of {total}": "{count} von {total}",
  results: "Ergebnisse",
  minutes: "Minuten",
  Monday: "Montag",
  Tuesday: "Dienstag",
  Wednesday: "Mittwoch",
  Thursday: "Donnerstag",
  Friday: "Freitag",
  Saturday: "Samstag",
  Sunday: "Sonntag",
  "{count} item": "{count} Eintrag",
  "{count} items": "{count} Einträge",
  "{count} model discovered from the provider.":
    "{count} Modell beim Anbieter erkannt.",
  "{count} models discovered from the provider.":
    "{count} Modelle beim Anbieter erkannt.",
  "Delete {count} selected item?": "{count} ausgewählten Eintrag löschen?",
  "Delete {count} selected items?": "{count} ausgewählte Einträge löschen?",
  users: "Benutzer",
  workspaces: "Workspaces",
  runs: "Ausführungen",
  member: "Mitglied",
  members: "Mitglieder",
  "Choose a file format and customize the exported content.":
    "Wähle ein Dateiformat und passe den exportierten Inhalt an.",
  "Summary export options": "Optionen für den Zusammenfassungsexport",
  "Bold speaker names": "Sprechernamen fett darstellen",
  "These options only affect the downloaded file. Speaker emphasis applies to names at the start of summary paragraphs.":
    "Diese Optionen gelten nur für die heruntergeladene Datei. Sprechernamen am Anfang von Zusammenfassungsabsätzen werden hervorgehoben.",
  "Apply saved standard": "Gespeicherten Standard anwenden",
  "Choose which transcript passages the AI may use. Excluded passages are never sent for this summary generation.":
    "Wähle die Transkriptpassagen, die die KI verwenden darf. Ausgeschlossene Passagen werden für diese Zusammenfassung nicht an die KI gesendet.",
  Contribution: "Beitrag",
  "Customize summary": "Zusammenfassung anpassen",
  "Default file format": "Standarddateiformat",
  "Exclude all": "Alle ausschließen",
  "Exclude matching passages": "Gefundene Passagen ausschließen",
  "Exclude selected transcript lines":
    "Ausgewählte Transkriptzeilen ausschließen",
  "Find transcript passages": "Transkriptpassagen suchen",
  "For example: omit small talk, focus on decisions, use concise paragraphs, and preserve disagreements.":
    "Zum Beispiel: Smalltalk weglassen, Entscheidungen hervorheben, kurze Absätze verwenden und unterschiedliche Positionen beibehalten.",
  "From (seconds)": "Von (Sekunden)",
  "To (seconds)": "Bis (Sekunden)",
  "Generate summary": "Zusammenfassung erstellen",
  "Generation replaces the shared summary, chapters, topics, and action items. The original transcript is preserved.":
    "Die Erstellung ersetzt die gemeinsame Zusammenfassung, Kapitel, Themen und Aufgaben. Das ursprüngliche Transkript bleibt erhalten.",
  "Include all": "Alle einschließen",
  "Include matching passages": "Gefundene Passagen einschließen",
  "Include at least one contribution, chapter, topic, or action item to export.":
    "Schließe mindestens einen Beitrag, ein Kapitel, ein Thema oder eine Aufgabe für den Export ein.",
  "Instructions apply when generating a summary. Regenerate to apply changes to an existing summary.":
    "Anweisungen gelten bei der Erstellung. Erstelle die Zusammenfassung neu, um Änderungen auf eine bestehende Zusammenfassung anzuwenden.",
  "My summary standard": "Mein Zusammenfassungsstandard",
  "Remove individual contributions or edit their wording. Changes apply only to this export.":
    "Entferne einzelne Beiträge oder bearbeite ihre Formulierung. Änderungen gelten nur für diesen Export.",
  "Reset standard": "Standard zurücksetzen",
  "Restore original content": "Ursprünglichen Inhalt wiederherstellen",
  "Review and edit export content": "Exportinhalt prüfen und bearbeiten",
  "Save instructions, sections, speaker formatting, and file format as your personal default for all transcriptions. Passage selections and content edits are specific to this transcription.":
    "Speichere Anweisungen, Abschnitte, Sprecherformatierung und Dateiformat als persönlichen Standard für alle Transkriptionen. Passagenauswahl und Inhaltsänderungen gelten nur für diese Transkription.",
  "Standard name": "Name des Standards",
  "Summary instructions": "Anweisungen für die Zusammenfassung",
  "passages included": "Passagen eingeschlossen",
  "Save as my standard": "Als meinen Standard speichern",
  "Your standard will apply to future summaries and exports across devices.":
    "Dein Standard gilt geräteübergreifend für zukünftige Zusammenfassungen und Exporte.",
  "Saved standard applied.": "Gespeicherter Standard angewendet.",
  "Standard reset.": "Standard zurückgesetzt.",
  "Could not load summary standard.":
    "Der Zusammenfassungsstandard konnte nicht geladen werden.",
  "Could not save summary standard.":
    "Der Zusammenfassungsstandard konnte nicht gespeichert werden.",
  "Could not reset summary standard.":
    "Der Zusammenfassungsstandard konnte nicht zurückgesetzt werden.",
  "{value0} transcript passages excluded from this summary.":
    "{value0} Transkriptpassagen sind von dieser Zusammenfassung ausgeschlossen.",
  "Download summary": "Zusammenfassung herunterladen",
  "Download transcript": "Transkript herunterladen",
  "Keep what matters. Edit or leave out anything before downloading.":
    "Alles Wichtige auf einen Blick. Bearbeite den Text oder lass einzelne Stellen weg.",
  "Download options": "Download anpassen",
  "Add summary to transcript": "Zusammenfassung hinzufügen",
  "Include in document": "Das kommt in die Datei",
  "Your document": "Dein Dokument",
  "Highlight speaker names": "Sprechernamen hervorheben",
  "Available in PDF, Word, and Markdown.":
    "Für PDF, Word und Markdown verfügbar.",
  "Make it yours": "So, wie du es brauchst",
  "Your choices can be remembered for next time.":
    "Du kannst deine Auswahl für zukünftige Exporte speichern.",
  "Use my saved choices": "Gespeicherte Auswahl verwenden",
  "Remember for next time": "Für nächste Exporte merken",
  "Keep at least one part to download.":
    "Wähle mindestens einen Inhalt für deine Datei aus.",
  "Your transcript is ready to download.": "Dein Transkript ist bereit.",
  "The original text stays unchanged.":
    "Der ursprüngliche Text bleibt erhalten.",
  "Edit paragraph": "Absatz bearbeiten",
  "Leave out": "Weglassen",
  "Left out": "Weggelassen",
  "Leave out paragraph {value0}": "Absatz {value0} weglassen",
  "Restore paragraph {value0}": "Absatz {value0} zurückholen",
  "Leave out {value0}": "{value0} weglassen",
  "Restore {value0}": "{value0} zurückholen",
  "Choose what to include above.": "Wähle oben aus, was in deine Datei soll.",
  "{value0} items left out": "{value0} Stellen weggelassen",
  "Text edited": "Text bearbeitet",
  "Undo all changes": "Alle Änderungen verwerfen",
  "How should your summary read?": "Wie soll deine Zusammenfassung klingen?",
  "For example: keep it brief, focus on decisions, and leave out small talk.":
    "Zum Beispiel: kurz und knapp, Entscheidungen hervorheben und Smalltalk weglassen.",
  "Remember writing style": "Schreibstil merken",
  "Use saved style": "Gespeicherten Stil verwenden",
  "Saved for your next summaries.":
    "Für deine nächsten Zusammenfassungen gespeichert.",
  "Create your summary": "Deine Zusammenfassung erstellen",
  "Choose what matters and leave out the rest.":
    "Wähle aus, was wichtig ist, und lass den Rest weg.",
  "Search the conversation": "Gespräch durchsuchen",
  "Find specific passages": "Bestimmte Stellen finden",
  "Enter a time like 2:30, with the end after the start.":
    "Gib eine Zeit wie 2:30 ein. Das Ende muss nach dem Anfang liegen.",
  "Team template": "Team-Vorlage",
  "Without a template": "Ohne Vorlage",
  "New template": "Neue Vorlage",
  "Create your own": "Eigene Vorlage erstellen",
  "Edit team template": "Team-Vorlage bearbeiten",
  "Copy team template": "Team-Vorlage kopieren",
  "New team template": "Neue Team-Vorlage",
  "Review the suggested rule": "Regelvorschlag prüfen",
  "Template name": "Name der Vorlage",
  "For example: Plenary debate": "Zum Beispiel: Plenardebatte",
  "What should the summary focus on?":
    "Worauf soll die Zusammenfassung eingehen?",
  "What should be left out?": "Was soll weggelassen werden?",
  "For example: Leave out purely organizational openings and closings. Keep substantive statements, including from the chair.":
    "Zum Beispiel: Rein organisatorische Eröffnungen und Abschlüsse weglassen. Inhaltliche Aussagen behalten, auch vom Sitzungsleiter.",
  "Shared with your team. Changes below apply only to this summary.":
    "Gemeinsam im Team nutzbar. Änderungen unten gelten nur für diese Zusammenfassung.",
  "Start with a plenary debate, customer conversation, project meeting, or interview template.":
    "Starte mit einer Vorlage für Plenardebatten, Kundengespräche, Projektbesprechungen oder Interviews.",
  "Your team can reuse this template. Existing summaries stay unchanged.":
    "Dein Team kann diese Vorlage wiederverwenden. Bestehende Zusammenfassungen bleiben unverändert.",
  "Check the proposed rule carefully. It is only shared with the team when you save.":
    "Prüfe den Regelvorschlag. Erst beim Speichern wird er für das Team übernommen.",
  "File and appearance": "Datei und Darstellung",
  "Save for team": "Für das Team speichern",
  "Delete for the whole team?": "Für das ganze Team löschen?",
  "{value0} (copy)": "{value0} (Kopie)",
  "Template: {value0}": "Vorlage: {value0}",
  "{value0} contributions left out · Review":
    "{value0} Beiträge weggelassen · Prüfen",
  "These passages matched the template rules. Restore a passage to include it when creating the summary again.":
    "Diese Stellen entsprechen den Regeln der Vorlage. Hole eine Stelle zurück, um sie bei der nächsten Erstellung aufzunehmen.",
  "Restore contribution {value0}": "Beitrag {value0} zurückholen",
  "Include in summary": "In Zusammenfassung aufnehmen",
  "Will be included next time": "Wird beim nächsten Mal aufgenommen",
  "{value0} passages will be included even if a template rule matches. Create the summary again to apply this.":
    "{value0} Stellen werden trotz passender Vorlagenregel berücksichtigt. Erstelle die Zusammenfassung dafür neu.",
  "Leave out similar contributions in future": "Ähnliches künftig weglassen",
  "Suggesting…": "Vorschlag wird erstellt…",
  "My team's summary": "Zusammenfassung für mein Team",
  "Could not suggest a rule.": "Es konnte keine Regel vorgeschlagen werden.",
  "Could not remember the selected template.":
    "Die gewählte Vorlage konnte nicht gemerkt werden.",
  "Could not save the team template.":
    "Die Team-Vorlage konnte nicht gespeichert werden.",
  "Could not delete the team template.":
    "Die Team-Vorlage konnte nicht gelöscht werden.",
  "The template can leave out matching contributions. You can review them after generation.":
    "Die Vorlage kann passende Beiträge zusätzlich weglassen. Du kannst sie danach prüfen.",
  "Plenary debate – substantive report": "Plenardebatte – inhaltlicher Bericht",
  "Report political positions, arguments, proposals, and disagreements neutrally and attribute them to the speakers. Preserve distinct positions and substantive contributions.":
    "Berichte neutral über politische Positionen, Argumente, Vorschläge und Kontroversen. Ordne Aussagen den Sprechern zu und bewahre unterschiedliche Positionen sowie inhaltliche Beiträge.",
  "Leave out purely organizational contributions: opening the sitting, greetings, speaking-time announcements, handing over the floor, procedural interruptions, adjournments, and closing the sitting. Keep all substantive statements, arguments, decisions, and disagreements, including those from the chair. Never exclude a speaker as a whole or a fixed opening or closing time range. Keep mixed or uncertain passages.":
    "Lass rein organisatorische Beiträge weg: Sitzungseröffnung, Begrüßungen, Redezeitankündigungen, Wortübergaben, organisatorische Unterbrechungen, Vertagungen und Sitzungsschluss. Bewahre alle inhaltlichen Aussagen, Argumente, Entscheidungen und Kontroversen, auch vom Sitzungsleiter. Schließe niemals einen Sprecher pauschal oder einen festen Zeitraum am Anfang oder Ende aus. Behalte gemischte oder unklare Passagen.",
  "Customer conversation": "Kundengespräch",
  "Focus on customer needs, objections, commitments, and agreed next steps. Attribute statements to their speakers.":
    "Konzentriere dich auf Kundenbedürfnisse, Einwände, Zusagen und vereinbarte nächste Schritte. Ordne Aussagen den Sprechern zu.",
  "Leave out purely social greetings, small talk, and technical connection checks. Preserve any customer needs, objections, promises, or relevant context, including in mixed passages.":
    "Lass rein soziale Begrüßungen, Smalltalk und technische Verbindungsprüfungen weg. Bewahre Kundenbedürfnisse, Einwände, Zusagen und relevanten Kontext, auch in gemischten Passagen.",
  "Project meeting": "Projektbesprechung",
  "Focus on decisions, open questions, risks, responsibilities, and next steps. Preserve disagreements and unresolved issues.":
    "Konzentriere dich auf Entscheidungen, offene Fragen, Risiken, Verantwortlichkeiten und nächste Schritte. Bewahre unterschiedliche Standpunkte und ungeklärte Punkte.",
  "Leave out purely social greetings and technical connection checks. Keep substantive updates, decisions, dependencies, risks, and disagreements. Keep mixed or uncertain passages.":
    "Lass rein soziale Begrüßungen und technische Verbindungsprüfungen weg. Behalte inhaltliche Neuigkeiten, Entscheidungen, Abhängigkeiten, Risiken und unterschiedliche Standpunkte. Behalte gemischte oder unklare Passagen.",
  Interview: "Interview",
  "Preserve the interviewee's statements, reasoning, and relevant questions. Attribute opinions and preserve important qualifications.":
    "Bewahre Aussagen und Begründungen der befragten Person sowie relevante Fragen. Ordne Meinungen zu und erhalte wichtige Einschränkungen.",
  "Leave out purely organizational recording arrangements and connection checks. Preserve statements, reasoning, meaningful questions, and substantive context, including in mixed passages.":
    "Lass rein organisatorische Aufnahmeabsprachen und Verbindungsprüfungen weg. Behalte Aussagen, Begründungen, relevante Fragen und inhaltlichen Kontext, auch in gemischten Passagen.",
  "choose at least one summary section":
    "Wähle mindestens einen Inhalt für die Zusammenfassung aus.",
  "unsupported template export format":
    "Wähle ein unterstütztes Dateiformat aus.",
  "provide a template name (up to 120 bytes), instructions (up to 4000 bytes), and rules (up to 6000 bytes)":
    "Gib der Vorlage einen kurzen Namen und kürze gegebenenfalls die Anweisungen oder Regeln.",
  "reopen the template before saving changes":
    "Öffne die Vorlage erneut, bevor du Änderungen speicherst.",
  "the template changed or you cannot edit it; reload and try again":
    "Die Vorlage wurde geändert oder du darfst sie nicht bearbeiten. Lade sie neu und versuche es erneut.",
  "summary template not found": "Die Team-Vorlage wurde nicht gefunden.",
  "the rules would leave no content; adjust the rules or restore a passage":
    "Die Regeln würden alle Inhalte ausschließen. Passe sie an oder hole eine Stelle zurück.",
  "Choose a template. We will take care of the rest.":
    "Wähle eine Vorlage. Den Rest übernehmen wir.",
  "Adjust for this summary": "Für diese Zusammenfassung anpassen",
  "Choose specific passages": "Einzelne Stellen auswählen",
  "{value0} left out": "{value0} weggelassen",
  "The whole conversation is used by default. Only change this if you want to leave out a specific passage yourself.":
    "Standardmäßig wird das ganze Gespräch berücksichtigt. Hier kannst du bei Bedarf einzelne Stellen selbst weglassen.",
  "Use the checked passages": "Markierte Stellen berücksichtigen",
  "Speaker {value0}": "Sprecher {value0}",
  "Uses your team's saved choices.":
    "Verwendet die gespeicherten Vorgaben deines Teams.",
  "You can also create a template for your team.":
    "Du kannst auch eine Vorlage für dein Team anlegen.",
  "Keep at least one passage to create a summary.":
    "Wähle mindestens eine Stelle für die Zusammenfassung aus.",
  "Ask about this": "Fragen stellen",
  "More actions": "Weitere Aktionen",
  "Adjust summary": "Zusammenfassung anpassen",
  "Show recording": "Aufnahme anzeigen",
  "Hide recording": "Aufnahme ausblenden",
  "Browse chapters": "Kapitel ansehen",
  "Topics at a glance": "Themen auf einen Blick",
  "Previous summary": "Bisherige Zusammenfassung",
  "Your summary is taking shape…": "Deine Zusammenfassung entsteht…",
  "We are reading the conversation and gathering the key points.":
    "Wir lesen das Gespräch und sammeln die wichtigsten Aussagen.",
  "The summary could not be created.":
    "Die Zusammenfassung konnte nicht erstellt werden.",
  "Show details": "Details anzeigen",
  "Some chapter times are unavailable.":
    "Für einige Kapitel sind keine Zeitangaben verfügbar.",
  "The important points, in one place": "Das Wichtigste auf einen Blick",
  "Turn this conversation into a clear report you can read and share.":
    "Erstelle einen übersichtlichen Bericht aus diesem Gespräch – zum Nachlesen und Weitergeben.",
  "1 contribution left out · Review": "1 Beitrag weggelassen · Prüfen",
  "{value0} passages left out by you": "{value0} Stellen von dir weggelassen",
  "Add recording": "Aufnahme hinzufügen",
  "Marked as done": "Als erledigt markiert",
  "Select all on this page": "Alle auf dieser Seite auswählen",
  "{value0} selected": "{value0} ausgewählt",
  "Cancel selection": "Auswahl beenden",
  "Bulk actions": "Sammelaktionen",
  "Not done": "Nicht erledigt",
  "Mark as done": "Als erledigt markieren",
  Reopen: "Wieder öffnen",
  "The status could not be saved.":
    "Der Status konnte nicht gespeichert werden.",
  Reopened: "Wieder geöffnet",
  "Uploaded by {value0}": "Hochgeladen von {value0}",
  "Text version": "Textfassung",
  "As spoken": "Wie gesprochen",
  "Cleaned up": "Sprachlich überarbeitet",
  "My edits": "Meine Änderungen",
  "Unknown speaker": "Unbekannter Sprecher",
  "{value0} matches": "{value0} Treffer",
  "Your transcript is on its way": "Dein Transkript entsteht",
  "Text appears here as the recording is transcribed.":
    "Der Text erscheint hier, während die Aufnahme transkribiert wird.",
  "Text is appearing live. Small corrections may follow.":
    "Der Text erscheint live. Kleine Korrekturen können noch folgen.",
  Suggested: "Vorgeschlagen",
  "{value0} speaking time": "{value0} Redezeit",
  "{value0} voices in this recording": "{value0} Stimmen in dieser Aufnahme",
  "Edit the text below. Your recording stays unchanged.":
    "Bearbeite den Text. Deine Aufnahme bleibt unverändert.",
  "There are no speaker names yet.":
    "Es sind noch keine Sprechernamen vorhanden.",
  "You can still read, edit, and download the conversation.":
    "Du kannst das Gespräch trotzdem lesen, bearbeiten und herunterladen.",
  "Recording {value0}": "Aufnahme {value0}",
  "Copy link to this moment": "Link zu dieser Stelle kopieren",
  "Your recordings": "Deine Aufnahmen",
  "Pick up where you left off, or add a new recording.":
    "Öffne eine Aufnahme oder füge eine neue hinzu.",
  "Search recordings": "Aufnahmen durchsuchen",
  "{value0} recordings": "{value0} Aufnahmen",
  "1 recording": "1 Aufnahme",
  "Your recordings could not be loaded.":
    "Deine Aufnahmen konnten nicht geladen werden.",
  "Loading recordings…": "Aufnahmen werden geladen…",
  "Transcribing…": "Wird transkribiert…",
  "With summary": "Mit Zusammenfassung",
  "View recording": "Aufnahme öffnen",
  "Recording pages": "Seiten der Aufnahmen",
  "{value0}–{value1} of {value2}": "{value0}–{value1} von {value2}",
  "Page {value0} of {value1}": "Seite {value0} von {value1}",
  "No recordings found": "Keine Aufnahmen gefunden",
  "Your first recording starts here": "Hier beginnt deine erste Aufnahme",
  "Try a different name or clear the search.":
    "Versuche einen anderen Namen oder lösche die Suche.",
  "Add a video to turn it into text and a summary you can share.":
    "Lade ein Video hoch und erhalte den Text und eine Zusammenfassung zum Weitergeben.",
  "Back to recordings": "Zurück zu den Aufnahmen",
  "Opening recording…": "Aufnahme wird geöffnet…",
  "All recordings": "Alle Aufnahmen",
  "search is limited to 200 characters":
    "Die Suche darf höchstens 200 Zeichen enthalten.",
  "Usage and limits": "Nutzung und Limits",
  "Tokens each member used this month. A limit stops new answers once it is reached, until the month resets.":
    "Tokens, die jedes Mitglied in diesem Monat verbraucht hat. Ist ein Limit erreicht, gibt es bis zum Monatswechsel keine neuen Antworten.",
  "Default monthly limit per member": "Standard-Monatslimit pro Mitglied",
  "Applies to everyone without a personal limit. Leave empty or enter 0 for no limit.":
    "Gilt für alle ohne persönliches Limit. Leer lassen oder 0 eingeben für kein Limit.",
  "No limit": "Kein Limit",
  tokens: "Tokens",
  "Members this month": "Mitglieder in diesem Monat",
  "Loading usage…": "Nutzung wird geladen…",
  personal: "persönlich",
  "Used of the monthly limit": "Vom Monatslimit verbraucht",
  "Set limit": "Limit festlegen",
  "Monthly limit": "Monatslimit",
  "Custom limit": "Eigenes Limit",
  "Monthly limit in tokens": "Monatslimit in Tokens",
  "Enter the limit as a whole number of tokens.":
    "Das Limit als ganze Zahl von Tokens eingeben.",
  "Usage could not be loaded.": "Die Nutzung konnte nicht geladen werden.",
  "The limit could not be saved.": "Das Limit konnte nicht gespeichert werden.",
  "Monthly usage": "Monatliche Nutzung",
  "This month": "Diesen Monat",
  "Resets on {value0}.": "Wird am {value0} zurückgesetzt.",
  "Start with": "Beginne mit",
  "Waiting for the model…": "Warte auf das Modell…",
  "Writing the answer…": "Antwort wird geschrieben…",
  "Add files": "Dateien hinzufügen",
  Dismiss: "Schließen",
  "No matching Storage files.": "Keine passenden Speicherdateien.",
  "No Storage files, notes or transcriptions to reference yet.":
    "Noch keine Speicherdateien, Notizen oder Transkriptionen zum Verweisen.",
  "Monthly usage limit reached": "Monatliches Nutzungslimit erreicht",
  "You have used your token budget for this month. It resets on {value0}, or a workspace admin can raise it.":
    "Du hast dein Token-Budget für diesen Monat aufgebraucht. Es wird am {value0} zurückgesetzt, oder ein Workspace-Admin kann es erhöhen.",
  "You have used your token budget for this month.":
    "Du hast dein Token-Budget für diesen Monat aufgebraucht.",
  "Monthly usage limit reached. Answers resume on {value0}.":
    "Monatliches Nutzungslimit erreicht. Antworten sind ab dem {value0} wieder möglich.",
  "Something went wrong.": "Etwas ist schiefgelaufen.",
  "The model is at capacity right now. Please wait a moment and try again.":
    "Das Modell ist gerade ausgelastet. Bitte warte einen Moment und versuche es erneut.",
  Usage: "Nutzung",
  "Tokens your conversations used, counted per month.":
    "Tokens, die deine Unterhaltungen verbraucht haben, pro Monat gezählt.",
  "Tokens this month": "Tokens in diesem Monat",
  "Requests this month": "Anfragen in diesem Monat",
  "Active days (last 30)": "Aktive Tage (letzte 30)",
  "of {value0} · resets on {value1}":
    "von {value0} · wird am {value1} zurückgesetzt",
  "No limit · resets on {value0}":
    "Kein Limit · wird am {value0} zurückgesetzt",
  "No usage in the last 30 days.": "Keine Nutzung in den letzten 30 Tagen.",
  "Tokens per day, last 30 days": "Tokens pro Tag, letzte 30 Tage",
  "Tokens per day": "Tokens pro Tag",
  "Usage this month": "Nutzung in diesem Monat",
  "{value0} remote": "{value0} remote",
  "Reusable multi-step runs": "Wiederverwendbare mehrstufige Abläufe",
  "{value0} running": "{value0} laufend",
  Remote: "Remote",
  "Filter agents by kind": "Agenten nach Art filtern",
  "Reusable workflow": "Wiederverwendbarer Workflow",
  "Open builder": "Builder öffnen",
  "Pick a ready-made graph and adjust it in the builder.":
    "Wähle einen fertigen Ablauf und passe ihn im Builder an.",
  nodes: "Knoten",
  "More actions for {value0}": "Weitere Aktionen für {value0}",
  "Add agent node": "Agentenknoten hinzufügen",
  Draft: "Entwurf",
  "Edit workflow": "Workflow bearbeiten",
  "Focus on the graph": "Auf den Graphen fokussieren",
  "No agent selected": "Kein Agent ausgewählt",
  "Show panels": "Panels anzeigen",
  "Workflow inspector": "Workflow-Inspektor",
  "Workflow tools": "Workflow-Werkzeuge",
  Inspector: "Inspektor",
  "Open conversation": "Unterhaltung öffnen",
  "Resize side panel": "Seitenleiste in der Größe ändern",
  "Hide video": "Video ausblenden",
  "Show video": "Video einblenden",
  Play: "Abspielen",
  "Summary actions": "Zusammenfassungsaktionen",
  "Audio playback": "Audiowiedergabe",
  "Download as {value0}": "Als {value0} herunterladen",
  "There is no summary yet.": "Es gibt noch keine Zusammenfassung.",
  "The main text of the summary.": "Der Haupttext der Zusammenfassung.",
  "Sections with their own short summary.":
    "Abschnitte mit eigener Kurzfassung.",
  "The subjects that came up.": "Die besprochenen Themen.",
  "Tasks and decisions to follow up.":
    "Aufgaben und Entscheidungen zum Nachverfolgen.",
  "Summary overview": "Überblick",
  "New transcription": "Neue Transkription",
  Replace: "Ersetzen",
  "Remove video": "Video entfernen",
  "Drop your video here or click to browse":
    "Zieh dein Video hierher oder klicke zum Auswählen",
  "Choose a video to continue.": "Wähle ein Video, um fortzufahren.",
  "Select a transcription endpoint.": "Wähle einen Transkriptions-Endpunkt.",
  "Start transcription": "Transkription starten",
  "You can follow the progress on the next page.":
    "Den Fortschritt siehst du auf der nächsten Seite.",
  "Your video is sent securely.": "Dein Video wird sicher übertragen.",
  "Who is talking is labelled in the text.":
    "Wer spricht, wird im Text gekennzeichnet.",
  "Wording is cleaned up; the original stays.":
    "Formulierungen werden geglättet; das Original bleibt erhalten.",
  "Create one once the transcript is ready.":
    "Erstelle sie, sobald das Transkript fertig ist.",
  "No endpoint selected": "Kein Endpunkt ausgewählt",
  "Detect automatically": "Automatisch erkennen",
  "{value0} / {value1} MB uploaded": "{value0} / {value1} MB hochgeladen",
  "{value0} / {value1} audio blocks transcribed":
    "{value0} / {value1} Audioblöcke transkribiert",
  "{value0} / {value1} caption images analyzed":
    "{value0} / {value1} Einblendungsbilder analysiert",
  "{value0} / {value1} text blocks polished":
    "{value0} / {value1} Textblöcke geglättet",
  "Waiting for caption analysis · {value0} images selected":
    "Warte auf die Einblendungsanalyse · {value0} Bilder ausgewählt",
  "{value0} s": "{value0} s",
  "{value0} min": "{value0} Min.",
  "{value0} h {value1} min": "{value0} Std. {value1} Min.",
  "{value0} elapsed": "{value0} vergangen",
  "about {value0} left": "noch etwa {value0}",
  "Estimating the remaining time…": "Restzeit wird geschätzt …",
  "{value0} in progress": "{value0} läuft",
  "under 1 s": "unter 1 s",
  "{value0} min {value1} s": "{value0} Min. {value1} s",
  "Step {value0} of {value1}": "Schritt {value0} von {value1}",
  Discard: "Verwerfen",
  "No file chosen": "Keine Datei ausgewählt",
  "Current original": "Aktuelles Original",
  "Word, Excel, PowerPoint, PDF and more":
    "Word, Excel, PowerPoint, PDF und mehr",
  "Remove file": "Datei entfernen",
  "Choose file": "Datei auswählen",
  "File or URL": "Datei oder URL",
  Note: "Notiz",
  "Select {value0}": "{value0} auswählen",
  "Clear selection": "Auswahl aufheben",
  "Remove yourself from this workspace.": "Entferne dich aus diesem Workspace.",
  "Hide this workspace without deleting its content.":
    "Blendet diesen Workspace aus, ohne seine Inhalte zu löschen.",
  "Permanently remove it and its content. This cannot be undone.":
    "Entfernt ihn und seine Inhalte endgültig. Das kann nicht rückgängig gemacht werden.",
  "Save server": "Server speichern",
  "{value0} endpoints · {value1} active": "{value0} Endpunkte · {value1} aktiv",
  "Tested {value0}": "Getestet am {value0}",
  Images: "Bilder",
  Speech: "Sprache",
  Multimodal: "Multimodal",
  "Endpoint pagination": "Endpunkt-Seitennavigation",
  "Text-to-speech": "Sprachausgabe",
  Own: "Eigene",
  "Check & save": "Prüfen & speichern",
  "What do you want to connect?": "Was möchtest du verbinden?",
  "Where is it, and who may use it?": "Wo läuft es, und wer darf es nutzen?",
  "Check the connection, then save.": "Verbindung prüfen, dann speichern.",
  "Language model": "Sprachmodell",
  "Chat, vision, embeddings, images, transcription and speech.":
    "Chat, Bildverständnis, Embeddings, Bilder, Transkription und Sprache.",
  "Tells speakers apart in transcriptions.":
    "Unterscheidet Sprecher in Transkriptionen.",
  "Logo, routing, models, timeouts and defaults.":
    "Logo, Routing, Modelle, Zeitlimits und Standards.",
  Behavior: "Verhalten",
  "Save anyway": "Trotzdem speichern",
  "Choose the model used for chat.": "Wähle das Modell für Chats.",
  "A dedicated pyannote.audio speaker-diarization service.":
    "Ein eigener pyannote.audio-Dienst zur Sprechertrennung.",
  "Selected at request time": "Wird bei der Anfrage ausgewählt",
  "Service-selected pipeline": "Wird vom Dienst ausgewählt",
  "Saving checks the connection first. You can also test it here.":
    "Beim Speichern wird die Verbindung zuerst geprüft. Du kannst sie auch hier testen.",
  "LiteLLM, vLLM, LM Studio, OpenRouter, or another gateway.":
    "LiteLLM, vLLM, LM Studio, OpenRouter oder ein anderes Gateway.",
  "Verification skipped": "Überprüfung übersprungen",
  "You can save this endpoint without a successful preflight. JustAI will use the saved connection as configured.":
    "Du kannst diesen Endpunkt ohne erfolgreiche Verbindungsprüfung speichern. JustAI verwendet die Verbindung wie eingerichtet.",
  "Optional capabilities, API routing and runtime limits.":
    "Optionale Funktionen, API-Routing und Laufzeitgrenzen.",
  "Choose discovered model": "Erkanntes Modell auswählen",
  "Browse models": "Modelle durchsuchen",
  "Choose whether this endpoint is available and used by default for new chats.":
    "Lege fest, ob dieser Endpunkt verfügbar ist und standardmäßig für neue Chats verwendet wird.",
  "{count} of {total} servers": "{count} von {total} Servern",
  "{count} tools": "{count} Tools",
  "Manual attachment": "Manuell hinzufügen",
  "Authorization needed": "Anmeldung erforderlich",
  "Discovered tools": "Erkannte Tools",
  "Hide tools": "Tools ausblenden",
  "View tools": "Tools ansehen",
  "Last tested {value0}": "Zuletzt getestet: {value0}",
  "No matching MCP servers": "Keine passenden MCP-Server",
  "Try another search or reset the filters.":
    "Versuche eine andere Suche oder setze die Filter zurück.",
  "Connect a remote MCP server to bring its tools into your chats.":
    "Verbinde einen MCP-Server, um seine Tools in deinen Chats zu verwenden.",
  "Platform-managed servers can only be edited in the platform catalog.":
    "Von der Plattform verwaltete Server können nur im Plattformkatalog bearbeitet werden.",
  "Connect a remote server and choose how its tools are available in your workspace.":
    "Verbinde einen Server und lege fest, wie seine Tools in deinem Workspace verfügbar sind.",
  "Tool access": "Tool-Zugriff",
  "OAuth overrides": "OAuth-Anpassungen",
  "Usually discovered automatically. Change only when your provider requires it.":
    "Wird normalerweise automatisch erkannt. Nur ändern, wenn dein Anbieter es erfordert.",
  "Suggest relevant tools in chats. Calls still require approval.":
    "Passende Tools in Chats vorschlagen. Aufrufe erfordern weiterhin eine Freigabe.",
  "Paste the remote MCP URL provided by your service.":
    "Füge die MCP-URL deines Anbieters ein.",
  "Connect server": "Server verbinden",
  "{count} tools discovered.": "{count} Tools erkannt.",
  "{value0} responded successfully.": "{value0} hat erfolgreich geantwortet.",
  "Connection verified. {count} tools discovered.":
    "Verbindung geprüft. {count} Tools erkannt.",
  "The server was saved, but verification needs attention.":
    "Der Server wurde gespeichert, aber die Verbindung konnte nicht bestätigt werden.",
  "Authorize OAuth to verify the connection.":
    "Melde dich per OAuth an, um die Verbindung zu prüfen.",
  "{value0} was saved.": "{value0} wurde gespeichert.",
  "Allowed tools (optional)": "Erlaubte Tools (optional)",
  "Denied tools (optional)": "Gesperrte Tools (optional)",
  "Enter tool names separated by commas. These tools are hidden and blocked for everyone, even if they are listed under allowed tools.":
    "Tool-Namen durch Kommas trennen. Diese Tools werden für alle ausgeblendet und blockiert, auch wenn sie unter erlaubten Tools stehen.",
  "Enter tool names separated by commas. Leave empty to allow all tools under the approval policy.":
    "Tool-Namen durch Kommas trennen. Leer lassen, um alle Tools gemäß den Freigaberegeln zu erlauben.",
  "Only fill these in if automatic sign-in setup fails.":
    "Nur ausfüllen, wenn die automatische Einrichtung der Anmeldung fehlschlägt.",
  "Monthly token allowance": "Monatliches Token-Budget",
  "Applies to members without a personal limit.":
    "Gilt für Mitglieder ohne persönliches Limit.",
  "Leave empty or enter 0 for no limit.":
    "Leer lassen oder 0 eingeben für kein Limit.",
  "Save default": "Standard speichern",
  "Usage resets each month. Members at their limit cannot start new answers.":
    "Die Nutzung wird monatlich zurückgesetzt. Bei erreichtem Limit sind keine neuen Antworten möglich.",
  "{count} members": "{count} Mitglieder",
  "{count} member": "{count} Mitglied",
  "No member usage yet this month.":
    "Noch keine Mitgliedernutzung in diesem Monat.",
  "Monthly tokens": "Monatliche Tokens",
  "Monthly limit reached": "Monatslimit erreicht",
  "Personal setting": "Persönliche Einstellung",
  "Set limit for {value0}": "Limit für {value0} festlegen",
  "This member has no monthly token cap.":
    "Für dieses Mitglied gilt kein monatliches Token-Limit.",
  "Set a monthly token allowance for this member.":
    "Ein monatliches Token-Budget für dieses Mitglied festlegen.",
  "Default limit saved.": "Standardlimit gespeichert.",
  "Member limit saved.": "Mitgliedslimit gespeichert.",
  "You have unsaved changes.": "Du hast ungespeicherte Änderungen.",
  "Saved retention settings are applied automatically.":
    "Gespeicherte Aufbewahrungsregeln werden automatisch angewendet.",
  "Download a copy of your personal data as JSON.":
    "Lade eine Kopie deiner persönlichen Daten als JSON herunter.",
  "Clean up old data": "Alte Daten bereinigen",
  "Apply your saved retention settings now.":
    "Wende deine gespeicherten Aufbewahrungsregeln jetzt an.",
  "Data older than your saved retention limits will be permanently removed. Data with a retention of 0 is kept.":
    "Daten, die älter als die gespeicherten Aufbewahrungsfristen sind, werden dauerhaft entfernt. Daten mit einer Frist von 0 bleiben erhalten.",
  "Cleanup complete: {conversations} archived chats, {knowledge} knowledge sources, and {transcripts} transcripts removed.":
    "Bereinigung abgeschlossen: {conversations} archivierte Chats, {knowledge} Wissensquellen und {transcripts} Transkripte entfernt.",
  "Updated {value0}": "Aktualisiert: {value0}",
  "Last 30 days · daily requests": "Letzte 30 Tage · tägliche Anfragen",
  "Daily platform requests over the last 30 days":
    "Tägliche Plattformanfragen der letzten 30 Tage",
  "Platform inventory": "Plattformbestand",
  "Manage people, workspaces and connections.":
    "Personen, Workspaces und Verbindungen verwalten.",
  "Manage accounts and access across the platform.":
    "Konten und Zugriffsrechte auf der gesamten Plattform verwalten.",
  "Changing platform administrator access affects every workspace and platform control.":
    "Änderungen am Plattformadministratorzugriff betreffen alle Workspaces und die gesamte Plattformverwaltung.",
  "{count} user": "{count} Person",
  "{count} users": "{count} Personen",
  "Workspace directory": "Workspace-Verzeichnis",
  "Manage workspaces, members and access across the platform.":
    "Workspaces, Mitglieder und Zugriffsrechte auf der gesamten Plattform verwalten.",
  "{count} workspace": "{count} Workspace",
  "{count} workspaces": "{count} Workspaces",
  "A workspace or user ID is required for this scope.":
    "Für diesen Bereich ist eine Workspace- oder Benutzer-ID erforderlich.",
  "Assign this server to a specific workspace or user.":
    "Diesen Server einem bestimmten Workspace oder Benutzer zuweisen.",
  "Type the server name to confirm": "Zur Bestätigung den Servernamen eingeben",
  "OAuth authorization is managed from the owning workspace or personal account.":
    "Die OAuth-Autorisierung wird im zugehörigen Workspace oder persönlichen Konto verwaltet.",
  "Feature changes are saved automatically and apply across the platform.":
    "Funktionsänderungen werden automatisch gespeichert und gelten für die gesamte Plattform.",
  "Manage OpenID Connect providers for platform sign-in.":
    "OpenID-Connect-Anbieter für die Plattformanmeldung verwalten.",
  "Provider details": "Anbieterdetails",
  "Client credentials": "Client-Zugangsdaten",
  "Sign-in configuration": "Anmeldekonfiguration",
  "Leave blank to preserve the existing client secret.":
    "Leer lassen, um das vorhandene Client-Secret beizubehalten.",
  "Manage platform messages and their publishing schedule.":
    "Plattformmeldungen und deren Veröffentlichungszeitplan verwalten.",
  "Message & appearance": "Nachricht und Darstellung",
  "Times are shown in your local time zone.":
    "Die Zeiten werden in deiner lokalen Zeitzone angezeigt.",
  "Your announcement will appear here.":
    "Deine Ankündigung wird hier angezeigt.",
  "Worker instances and the time since their last reported heartbeat.":
    "Worker-Instanzen und die Zeit seit ihrem letzten gemeldeten Heartbeat.",
  "Worker instances": "Worker-Instanzen",
  "Heartbeat received": "Heartbeat empfangen",
  "Last heartbeat": "Letzter Heartbeat",
  "Worker type": "Worker-Typ",
  "{healthy} healthy \u00b7 {unhealthy} need attention":
    "{healthy} funktionsfähig · {unhealthy} mit Handlungsbedarf",
  "Stale heartbeat": "Heartbeat veraltet",
  "Audit log": "Audit-Protokoll",
  "Inspect recorded platform actions and their request details.":
    "Aufgezeichnete Plattformaktionen und die zugehörigen Anfragedetails prüfen.",
  "Event metadata": "Ereignis-Metadaten",
  "Select date": "Datum auswählen",
  "All actions": "Alle Aktionen",
  "All resource types": "Alle Ressourcentypen",
  "Filter options could not be loaded.":
    "Filteroptionen konnten nicht geladen werden.",
  "Favorite agent": "Bevorzugter Agent",
  "Favorite model": "Bevorzugtes Modell",
  Milestones: "Meilensteine",
  "No favorite agent yet": "Noch kein bevorzugter Agent",
  "No model preference yet": "Noch kein bevorzugtes Modell",
  "Choose the language used throughout JustAI.":
    "Wähle die Sprache für die gesamte JustAI-Oberfläche.",
  "Hello, {name}": "Hallo, {name}",
  "Start my first chat": "Meinen ersten Chat starten",
  "Hi, I’m Justy!": "Hi, ich bin Justy!",
  "I’ll show you around JustAI. We can develop ideas, explore documents and summarize meetings together.":
    "Ich zeige dir, wie du dich in JustAI zurechtfindest. Gemeinsam können wir Ideen entwickeln, Dokumente analysieren und Meetings zusammenfassen.",
  "All set, {value0}!": "Alles bereit, {value0}!",
  "Hey {name}, I’m Justy!": "Hey {name}, ich bin Justy!",
  "Help me design an agent. Ask me about its task, tools and permissions first.":
    "Hilf mir, einen Agenten zu entwerfen. Frag mich zuerst nach seinen Aufgaben, Werkzeugen und Berechtigungen.",
  "Help me organize my knowledge base. Ask me what documents I work with.":
    "Hilf mir, meine Wissensdatenbank zu strukturieren. Frag mich zuerst, mit welchen Dokumenten ich arbeite.",
  "Help me plan a meeting transcript with decisions and action items.":
    "Hilf mir, ein Besprechungsprotokoll mit Entscheidungen und Aufgaben vorzubereiten.",
  "Help me turn a recording into a concise summary with timestamps.":
    "Hilf mir, eine Aufnahme kurz und mit Zeitmarken zusammenzufassen.",
  "Help me improve a prompt. Ask me about my goal and the desired format.":
    "Hilf mir, einen Prompt zu verbessern. Frag mich nach meinem Ziel und dem gewünschten Format.",
  "Help me write a reusable prompt with placeholders.":
    "Hilf mir, einen wiederverwendbaren Prompt mit Platzhaltern zu schreiben.",
  "Help me create a reusable document template.":
    "Hilf mir, eine wiederverwendbare Dokumentvorlage zu erstellen.",
  "Follow the pointer": "Mauszeiger folgen",
  "Reduce animations": "Animationen reduzieren",
  "Sleep after inactivity": "Schlafmodus bei Inaktivität",
  "React to audio levels": "Auf Audiopegel reagieren",
  "Interactive welcome": "Interaktive Begrüßung",
  "Little surprises": "Kleine Überraschungen",
  "Your first agent is ready!": "Dein erster Agent ist fertig!",
  "You have seen all my tours. Now you know your way around!":
    "Du hast alle meine Touren geschafft. Jetzt kennst du dich aus!",
  "Agent tasks and approvals": "Agentenaufgaben und Freigaben",
  "Error messages": "Fehlermeldungen",
  Ocean: "Ozean",
  Aurora: "Aurora",
  Lavender: "Lavendel",
  Sunset: "Sonnenuntergang",
  "Custom color": "Eigene Farbe",
  "Choose custom color": "Eigene Farbe wählen",
  "Saturation and brightness": "Sättigung und Helligkeit",
  "Pick a colour from the screen": "Farbe vom Bildschirm aufnehmen",
  Hue: "Farbton",
  "Color format": "Farbformat",
  Saturation: "Sättigung",
  Brightness: "Helligkeit",
  "Live preview": "Live-Vorschau",
  "Next animation": "Nächste Animation",
  "Your transcript is ready.": "Dein Transkript ist fertig.",
  "Enlarged preview with simulated audio.":
    "Vergrößerte Vorschau mit simuliertem Audiopegel.",
  Sleeping: "Schläft",
  "Justy Studio": "Justy-Studio",
  "Saved automatically for your account in this browser.":
    "Wird in diesem Browser automatisch für dein Konto gespeichert.",
  "Show Justy": "Justy anzeigen",
  Color: "Farbe",
  "Glow intensity": "Leuchtintensität",
  "Floating size": "Größe des schwebenden Justy",
  Small: "Klein",
  Large: "Groß",
  Position: "Position",
  "Bottom left": "Unten links",
  "Bottom right": "Unten rechts",
  Personality: "Persönlichkeit",
  Reserved: "Zurückhaltend",
  Balanced: "Ausgeglichen",
  Lively: "Lebendig",
  "Justy hides when idle and appears for activities and notices.":
    "Justy erscheint bei Aktivitäten und Hinweisen und zieht sich in Ruhephasen zurück.",
  "More movement and a smile when you hover.":
    "Justy bewegt sich mehr und lächelt, wenn du mit der Maus über ihn fährst.",
  "Gentle motion and a curious glance when you hover.":
    "Justy schwebt sanft und schaut neugierig, wenn du mit der Maus über ihn fährst.",
  "Speech bubbles": "Sprechblasen",
  "These settings only affect Justy. Your notification inbox stays unchanged.":
    "Diese Einstellungen gelten nur für Justy. Alle Meldungen bleiben in der Benachrichtigungszentrale verfügbar.",
  "Show proactive hints": "Proaktive Hinweise anzeigen",
  "Display duration": "Anzeigedauer",
  "Reset Justy to defaults": "Justy auf Standard zurücksetzen",
  "Ask Justy": "Justy fragen",
  "How do I get started with {topic} in JustAI?":
    "Wie nutze ich in JustAI den Bereich „{topic}“?",
  "Draft a question in a new chat": "Frage im neuen Chat vorbereiten",
  "No matching articles.": "Keine passenden Artikel gefunden.",
  "Meet Justy": "Justy kennenlernen",
  "Try my animations": "Animationen ausprobieren",
  "See how I change when we work together.":
    "Probier aus, wie ich auf dich reagiere.",
  "When I look up, I’m thinking through your question.":
    "Wenn ich nach oben schaue, denke ich über deine Frage nach.",
  "When you dictate, I glow turquoise.":
    "Wenn du diktierst, leuchte ich türkis.",
  "My eyes move when I read aloud.": "Beim Vorlesen bewegen sich meine Augen.",
  "Let’s chat": "Los geht’s",
  "Hello there": "Hallo",
  "Welcome back, {name}": "Willkommen zurück, {name}",
  "What shall we work on, {name}?": "Was gehen wir heute an, {name}?",
  "What’s on your mind, {name}?": "Was beschäftigt dich, {name}?",
  "Ready for your next idea, {name}?": "Bereit für deine nächste Idee, {name}?",
  "Good morning, {name}": "Guten Morgen, {name}",
  "Good afternoon, {name}": "Guten Tag, {name}",
  "Good evening, {name}": "Guten Abend, {name}",
  "Your name": "Dein Name",
  "Setup steps": "Einrichtungsschritte",
  "See where you’re working, check your access and choose the name others will see.":
    "Lerne deinen Workspace kennen, prüfe deine Zugriffsrechte und wähle deinen Anzeigenamen.",
  "Find the models your administrator has made available and learn where your chat history lives.":
    "Entdecke die bereitgestellten Modelle und erfahre, wo du deinen Chatverlauf findest.",
  "Name your workspace. Invite people and organize shared resources whenever you’re ready.":
    "Gib deinem Workspace einen Namen. Lade später weitere Personen ein und organisiere gemeinsame Ressourcen.",
  "Use existing accounts or connect your company’s identity provider with OIDC. You can do this later.":
    "Nutze vorhandene Konten oder verbinde den Identitätsanbieter deines Unternehmens über OIDC. Das kannst du auch später einrichten.",
  "Connect a hosted provider or your own model server, choose a model and test the connection.":
    "Verbinde einen gehosteten Anbieter oder deinen eigenen Modellserver, wähle ein Modell und prüfe die Verbindung.",
  "Your account": "Dein Konto",
  " and have {role} access to this workspace":
    " und hast als {role} Zugriff auf diesen Workspace",
  "JustAI connects automatically at the selected local time, or when the broadcast goes live.":
    "JustAI verbindet sich automatisch zur gewählten Ortszeit oder sobald die Sendung live geht.",
  "Bundestag session": "Bundestagssitzung",
  "Choose a session": "Sitzung wählen",
  "No session – choose times manually": "Keine Sitzung – Zeiten manuell wählen",
  "The session plan is published by the Bundestag. JustAI watches from shortly before the announced start until well after the announced end.":
    "Der Sitzungsplan wird vom Bundestag veröffentlicht. JustAI beobachtet den Stream von kurz vor dem angekündigten Beginn bis deutlich nach dem angekündigten Ende.",
  Start: "Start",
  "At the exact time": "Zur genauen Uhrzeit",
  "When the stream goes live": "Sobald der Stream live geht",
  "JustAI listens from the start of the window and begins capturing as soon as it hears speech, so a changed broadcast plan does not matter. Music and silence are ignored.":
    "JustAI hört ab Beginn des Zeitfensters zu und startet die Aufnahme, sobald Sprache zu hören ist. Ein geänderter Sendeplan spielt so keine Rolle. Musik und Stille werden ignoriert.",
  "Capture starts at exactly this time, even if the broadcaster changed its plan.":
    "Die Aufnahme startet genau zu dieser Zeit, auch wenn der Sender seinen Plan geändert hat.",
  "Watching since": "Beobachtet seit",
  "Watch from": "Beobachten ab",
  "Watch until": "Beobachten bis",
  "Stop after silence": "Nach Stille beenden",
  "Only at the end of the window": "Nur am Ende des Zeitfensters",
  "After {value0} minutes without speech": "Nach {value0} Minuten ohne Sprache",
  "Ends the capture when the programme returns to music or silence, for example after a session. Breaks shorter than this keep the capture running.":
    "Beendet die Aufnahme, wenn das Programm zu Musik oder Stille zurückkehrt, zum Beispiel nach einer Sitzung. Kürzere Pausen lassen die Aufnahme weiterlaufen.",
  "Follow schedule changes": "Terminänderungen folgen",
  "JustAI re-checks the published plan and moves the window if the session is rescheduled. If the session disappears from the plan you get a warning.":
    "JustAI prüft den veröffentlichten Plan regelmäßig erneut und verschiebt das Zeitfenster, wenn die Sitzung verlegt wird. Verschwindet die Sitzung aus dem Plan, erhältst du eine Warnung.",
  "If nothing is heard before the window ends you get a warning on the session. Temporary disconnects are retried for 15 minutes; the eight-hour session limit remains the final safeguard.":
    "Wird vor Ende des Zeitfensters nichts gehört, erhältst du eine Warnung an der Sitzung. Kurze Verbindungsabbrüche werden 15 Minuten lang erneut versucht; das Sitzungslimit von acht Stunden bleibt die letzte Absicherung.",
  "Edit schedule": "Zeitplan bearbeiten",
  "JustAI is already watching for the broadcast. You can still change when it stops looking.":
    "JustAI wartet bereits auf die Sendung. Du kannst noch ändern, wann das Beobachten endet.",
  "Use this when the broadcaster changed its plan. Nothing is lost; the capture simply follows the new times.":
    "Nutze das, wenn der Sender seinen Plan geändert hat. Es geht nichts verloren; die Aufnahme folgt einfach den neuen Zeiten.",
  "Save schedule": "Zeitplan speichern",
  "The stream relay sources could not be loaded.":
    "Die Quellen des Stream-Relays konnten nicht geladen werden.",
  "Starts on demand": "Startet bei Bedarf",
  "Stream relay sources": "Stream-Relay-Quellen",
  "Pick a source offered by your stream relay, or paste a link below. Green: live, amber: starts when needed, grey: offline.":
    "Wähle eine Quelle deines Stream-Relays oder füge unten einen Link ein. Grün: live, gelb: startet bei Bedarf, grau: offline.",
  "Some relays could not be reached: {value0}":
    "Einige Relays waren nicht erreichbar: {value0}",
  "Watching since ·": "Beobachtet seit ·",
  "Watches from ·": "Beobachtet ab ·",
  "Listening now. Capture begins as soon as speech is heard.":
    "Hört jetzt zu. Die Aufnahme beginnt, sobald Sprache zu hören ist.",
  "Capture begins when the stream goes live, not at a fixed time.":
    "Die Aufnahme beginnt, wenn der Stream live geht, nicht zu einer festen Zeit.",
  "Watching for the broadcast": "Wartet auf die Sendung",
  "Capture started at the planned time because speech could not be confirmed. Check the transcript.":
    "Die Aufnahme wurde zur geplanten Zeit gestartet, weil Sprache nicht bestätigt werden konnte. Prüfe das Transkript.",
  "The livestream has been unreachable for a while; JustAI keeps trying until the watch window ends.":
    "Der Livestream ist seit einiger Zeit nicht erreichbar; JustAI versucht es weiter, bis das Beobachtungsfenster endet.",
  "No live speech was detected before the watch window ended, so nothing was captured. Check the broadcaster's schedule and create a new capture.":
    "Vor Ende des Beobachtungsfensters wurde keine Live-Sprache erkannt, daher wurde nichts aufgenommen. Prüfe den Sendeplan und lege eine neue Aufnahme an.",
  "This session is no longer listed in the Bundestag plan. It may have been cancelled or renamed; check the schedule.":
    "Diese Sitzung steht nicht mehr im Bundestagsplan. Sie wurde möglicherweise abgesagt oder umbenannt; prüfe den Zeitplan.",
  "Schedule updated from the Bundestag plan: {value0} starts {value1} (Berlin time).":
    "Zeitplan aus dem Bundestagsplan aktualisiert: {value0} beginnt {value1} (Berliner Zeit).",
  "Capture ended automatically: no speech was heard for {value0} minutes.":
    "Die Aufnahme wurde automatisch beendet: {value0} Minuten lang war keine Sprache zu hören.",
  "Choose a start time.": "Wähle eine Startzeit.",
  "A watch window needs an end time. Choose when JustAI should stop watching for the broadcast.":
    "Ein Beobachtungsfenster braucht eine Endzeit. Wähle, wann JustAI aufhören soll, auf die Sendung zu warten.",
  "The action failed.": "Die Aktion ist fehlgeschlagen.",
  "The agenda items could not be loaded.":
    "Die Tagesordnungspunkte konnten nicht geladen werden.",
  Planned: "Geplant",
  "{value0} of {value1} finished": "{value0} von {value1} abgeschlossen",
  "“{value0}” is finished. The transcript is ready.":
    "„{value0}“ ist abgeschlossen. Das Transkript liegt vor.",
  "Load the agenda items of a Bundestag sitting. JustAI then recognises each item from the chair’s announcements and makes its transcript available as soon as it is finished.":
    "Lade die Tagesordnungspunkte einer Bundestagssitzung. JustAI erkennt dann jeden Punkt an den Ansagen der Präsidentin und stellt sein Transkript bereit, sobald er abgeschlossen ist.",
  "Sitting number": "Sitzungsnummer",
  "e.g. 110": "z. B. 110",
  "Load agenda items": "Tagesordnungspunkte laden",
  "Remove from my topics": "Aus meinen Themen entfernen",
  "Mark as my topic": "Als mein Thema markieren",
  planned: "geplant",
  "Use if the announcement was not recognised.":
    "Nutze das, wenn die Ansage nicht erkannt wurde.",
  "Start now": "Jetzt starten",
  Finish: "Beenden",
  "The transcript could not be loaded.":
    "Das Transkript konnte nicht geladen werden.",
  "The summary could not be started.":
    "Die Zusammenfassung konnte nicht gestartet werden.",
  "This topic is still running. The transcript updates while it goes on.":
    "Dieses Thema läuft noch. Das Transkript aktualisiert sich, solange es andauert.",
  "This topic is finished.": "Dieses Thema ist abgeschlossen.",
  "The summary is being written…": "Die Zusammenfassung wird erstellt…",
  "The summary failed.": "Die Zusammenfassung ist fehlgeschlagen.",
  "Copying is not available here.": "Kopieren ist hier nicht verfügbar.",
  "The download failed.": "Der Download ist fehlgeschlagen.",
  "Summarise again": "Erneut zusammenfassen",
  Summarise: "Zusammenfassen",
  "Track topics": "Themen mitschneiden",
  "JustAI recognises each agenda item from the chair’s announcements. A topic’s transcript is ready as soon as that topic is finished, while the sitting goes on.":
    "JustAI erkennt jeden Tagesordnungspunkt an den Ansagen der Präsidentin. Das Transkript eines Themas liegt vor, sobald dieses Thema abgeschlossen ist, während die Sitzung weiterläuft.",
  "The agenda items of the sitting could not be loaded. You can load them again from the topics list.":
    "Die Tagesordnungspunkte der Sitzung konnten nicht geladen werden. Du kannst sie in der Themenliste erneut laden.",
  "Whole sitting": "Ganze Sitzung",
  "Only selected topics": "Nur ausgewählte Themen",
  over: "vorbei",
  "planned time passed, may still be running late":
    "Planzeit vorbei, kann bei Verzug noch kommen",
  "The whole sitting is transcribed. Each topic is ready as soon as it is finished.":
    "Die ganze Sitzung wird transkribiert. Jedes Thema liegt vor, sobald es abgeschlossen ist.",
  "Only your topics are transcribed: JustAI starts {value0} minutes before the first one, pauses between them and ends after the last. This saves transcription time.":
    "Nur deine Themen werden transkribiert: JustAI startet {value0} Minuten vor dem ersten, pausiert dazwischen und endet nach dem letzten. Das spart Transkriptionszeit.",
  "Loading the agenda…": "Tagesordnung wird geladen…",
  "No agenda items are published for this sitting yet.":
    "Für diese Sitzung sind noch keine Tagesordnungspunkte veröffentlicht.",
  "{value0} topics selected. Capture starts around {value1}; planned times often slip, JustAI adjusts to the delay it observes.":
    "{value0} Themen ausgewählt. Die Aufnahme beginnt gegen {value1}; geplante Zeiten verschieben sich oft, JustAI passt sich der beobachteten Verspätung an.",
  "Choose at least one topic.": "Wähle mindestens ein Thema.",
  "A selected topic was called up before the capture window began, so it was not recorded. The capture continues with the remaining topics.":
    "Ein ausgewähltes Thema wurde aufgerufen, bevor das Aufnahmefenster begann, und wurde daher nicht aufgenommen. Die Aufnahme läuft mit den übrigen Themen weiter.",
  "The sitting was closed, so the capture has ended.":
    "Die Sitzung wurde geschlossen, daher wurde die Aufnahme beendet.",
  "All selected topics are finished. The capture has ended.":
    "Alle ausgewählten Themen sind abgeschlossen. Die Aufnahme wurde beendet.",
  "Paused until {value0} (Berlin time), shortly before the next selected topic: {value1}.":
    "Pausiert bis {value0} Uhr (Berliner Zeit), kurz vor dem nächsten ausgewählten Thema: {value1}.",
  "{value0}: select date": "{value0}: Datum auswählen",
  "{value0}: time (HH:MM)": "{value0}: Uhrzeit (HH:MM)",
  "Times in your browser time zone ({value0}), 24-hour format.":
    "Zeiten in der Zeitzone deines Browsers ({value0}), 24-Stunden-Format.",
  "Choose a sitting.": "Wähle eine Sitzung.",
  "Capture starts right away.": "Die Aufnahme beginnt sofort.",
  "Only the {value0} selected topics of sitting {value1}: JustAI starts shortly before the first one, pauses in between and ends after the last.":
    "Nur die {value0} ausgewählten Themen der {value1}. Sitzung: JustAI startet kurz vor dem ersten, pausiert dazwischen und endet nach dem letzten.",
  "JustAI watches from {value0} to {value1} and starts as soon as someone speaks.":
    "JustAI beobachtet von {value0} bis {value1} und startet, sobald gesprochen wird.",
  "Each topic is ready as soon as it is finished.":
    "Jedes Thema steht bereit, sobald es abgeschlossen ist.",
  "Schedule changes are followed.": "Planänderungen werden übernommen.",
  "Capture ends when the window closes.":
    "Die Aufnahme endet mit dem Zeitfenster.",
  "Capture ends after {value0} minutes without speech.":
    "Die Aufnahme endet nach {value0} Minuten ohne Sprache.",
  "Capture starts at {value0}.": "Die Aufnahme beginnt um {value0}.",
  "It ends at {value0}.": "Sie endet um {value0}.",
  "It ends when the stream ends.": "Sie endet, wenn der Stream endet.",
  "A livestream webpage or a direct audio/video link. It is stored encrypted.":
    "Eine Livestream-Webseite oder ein direkter Audio-/Video-Link. Er wird verschlüsselt gespeichert.",
  "Loading stream sources…": "Streamquellen werden geladen…",
  "Stream source": "Streamquelle",
  "Stream relay": "Stream-Relay",
  "Own link": "Eigener Link",
  "A webpage or direct stream": "Webseite oder direkter Stream",
  "JustAI listens from the start of the window and begins capturing as soon as it hears speech. Music and silence are ignored.":
    "JustAI hört ab Beginn des Zeitfensters mit und startet die Aufnahme, sobald gesprochen wird. Musik und Stille werden ignoriert.",
  "Ends the capture when the programme returns to music or silence. Shorter breaks keep it running.":
    "Beendet die Aufnahme, wenn wieder Musik oder Stille läuft. Kürzere Pausen laufen weiter.",
  "JustAI re-checks the published plan and moves the window if the sitting is rescheduled.":
    "JustAI prüft den veröffentlichten Plan regelmäßig und verschiebt das Zeitfenster, wenn die Sitzung verlegt wird.",
  "Capture begins when you start the session.":
    "Die Aufnahme beginnt, sobald du die Sitzung startest.",
  "Bundestag sitting": "Bundestagssitzung",
  "Follows the published plan, whole or by topic.":
    "Folgt dem veröffentlichten Plan, ganz oder nach Themen.",
  "Own time window": "Eigenes Zeitfenster",
  "A fixed time, or watch for the broadcast.":
    "Feste Uhrzeit oder auf die Übertragung warten.",
  "When should JustAI capture?": "Wann soll JustAI aufnehmen?",
  "Checking for a published session plan…":
    "Suche nach einem veröffentlichten Sitzungsplan…",
  Sitting: "Sitzung",
  "Choose a sitting": "Sitzung auswählen",
  "Channel {value0}": "Kanal {value0}",
  Bundestag: "Bundestag",
  "Channels {value0} · matched to the sitting":
    "Kanäle {value0} · passend zur Sitzung",
  "JustAI picks the broadcast channel from the sitting you choose in the next step.":
    "JustAI wählt den Übertragungskanal anhand der Sitzung, die du im nächsten Schritt auswählst.",
  "On air now: {value0} (channel {value1}).":
    "Gerade läuft: {value0} (Kanal {value1}).",
  "Several sittings are on air now: {value0}.":
    "Gerade laufen mehrere Sitzungen: {value0}.",
  "No sitting is on air right now.": "Gerade läuft keine Sitzung.",
  "JustAI records {value0} on channel {value1}, the sitting on air now.":
    "JustAI nimmt {value0} auf Kanal {value1} auf, die Sitzung, die gerade läuft.",
  "Several sittings are on air now, so JustAI cannot tell which one you mean. Choose “Bundestag sitting” to pick one.":
    "Gerade laufen mehrere Sitzungen, JustAI weiß daher nicht, welche gemeint ist. Wähle „Bundestagssitzung“, um eine auszuwählen.",
  "No sitting is on air right now. Choose “Bundestag sitting” to record one when it starts.":
    "Gerade läuft keine Sitzung. Wähle „Bundestagssitzung“, um eine ab ihrem Beginn aufzunehmen.",
  "{value0} is on air on channel {value1}, which the stream relay does not provide. Add the relay source bundestag-hk{value1} or choose a sitting.":
    "{value0} läuft auf Kanal {value1}, den das Stream-Relay nicht anbietet. Richte die Relay-Quelle bundestag-hk{value1} ein oder wähle eine Sitzung.",
  "not on this relay": "nicht im Relay",
  "This sitting is broadcast on channel {value0}, which the stream relay does not provide. Add the relay source bundestag-hk{value0} or choose another sitting.":
    "Diese Sitzung läuft auf Kanal {value0}, den das Stream-Relay nicht anbietet. Richte die Relay-Quelle bundestag-hk{value0} ein oder wähle eine andere Sitzung.",
  "What should be captured?": "Was soll aufgenommen werden?",
  Adjust: "Anpassen",
  "If nothing is heard you get a warning on the session. Disconnects are retried for 15 minutes; the eight-hour session limit is the final safeguard.":
    "Wird nichts gehört, bekommst du eine Warnung an der Sitzung. Verbindungsabbrüche werden 15 Minuten lang neu versucht; das Limit von acht Stunden pro Sitzung ist die letzte Absicherung.",
  "Create and schedule": "Erstellen und planen",
  "When and what should JustAI capture?": "Wann und was soll JustAI aufnehmen?",
  "Pick a relay source or paste a livestream link. JustAI checks it right away.":
    "Wähle eine Relay-Quelle oder füge einen Livestream-Link ein. JustAI prüft ihn sofort.",
  "Captured on the server; your browser can be closed. Short drops are reconnected automatically.":
    "Wird auf dem Server aufgenommen; dein Browser kann geschlossen werden. Kurze Abbrüche werden automatisch neu verbunden.",
  Change: "Ändern",
  Stream: "Stream",
  "When & what": "Wann & was",
  "Only the selected topic of sitting {value1}: JustAI starts shortly before it and ends after it.":
    "Nur das ausgewählte Thema der {value1}. Sitzung: JustAI startet kurz davor und endet danach.",
  "1 topic selected. Capture starts around {value1}; planned times often slip, JustAI adjusts to the delay it observes.":
    "1 Thema ausgewählt. Die Aufnahme beginnt gegen {value1}; geplante Zeiten verschieben sich oft, JustAI passt sich der beobachteten Verspätung an.",
  "Listening for the broadcast": "Wartet auf die Übertragung",
  "Starts {value0}": "Beginnt {value0}",
  "Starts in {value0}": "Beginnt in {value0}",
  "Watches from {value0}; capture begins when speech is heard.":
    "Beobachtet ab {value0}; die Aufnahme beginnt, sobald gesprochen wird.",
  "{value0}, shortly before the first selected topic.":
    "{value0}, kurz vor dem ersten ausgewählten Thema.",
  "Selected topics": "Ausgewählte Themen",
  moved: "verschoben",
  "Pauses between topics and ends after the last one. If the sitting runs late, JustAI waits longer; at the latest it stops at {value0}. Change the selection with the checkboxes in the topics list.":
    "Pausiert zwischen den Themen und endet nach dem letzten. Läuft die Sitzung länger, wartet JustAI mit; spätestens um {value0} ist Schluss. Die Auswahl änderst du mit den Häkchen in der Themenliste.",
  "Ends at the latest {value0}.": "Endet spätestens {value0}.",
  "The Bundestag plan moved {value0} agenda items.":
    "Der Bundestag hat {value0} Tagesordnungspunkte verschoben.",
  "JustAI regularly checks the Bundestag plan and follows changes.":
    "JustAI prüft den Plan des Bundestags regelmäßig und übernimmt Änderungen.",
  "The JustAI server must remain running.":
    "Der JustAI-Server muss weiterlaufen.",
  "Collapse agenda": "Tagesordnung einklappen",
  "Expand agenda": "Tagesordnung ausklappen",
  "Next selected topic": "Nächstes ausgewähltes Thema",
  "Current topic": "Aktuelles Thema",
  "Go to current topic": "Zum laufenden TOP",
  "Now in the plenary · Not being recorded":
    "Läuft gerade im Plenum · wird nicht aufgenommen",
  "Recording in progress": "Aufnahme läuft",
  "Schedule changed": "Verschoben",
  "Topic in progress": "Thema läuft",
  "Selected for recording": "Zur Aufnahme vorgemerkt",
  "Whole sitting is recorded": "Ganze Sitzung wird aufgenommen",
  "{value0} topics are recorded": "{value0} Themen werden aufgenommen",
  "Matches your topic subscriptions": "Passt zu deinen Themen-Abos",
  "Matches your subscription {value0}": "Passt zu deinem Abo {value0}",
  "Open recording": "Aufnahme öffnen",
  "Plenary protocol": "Plenarprotokoll",
  "Live recording": "Live-Aufnahme",
  "{value0} versions": "{value0} Fassungen",
  "Show versions": "Fassungen anzeigen",
  "Hide versions": "Fassungen ausblenden",
  "1 topic": "1 Thema",
  "{value0} topics": "{value0} Themen",
  Now: "Jetzt",
  "Record the whole sitting": "Ganze Sitzung aufnehmen",
  "Do not record this topic": "Thema nicht aufnehmen",
  "Record this topic": "Thema aufnehmen",
  "moved, previously {value0}": "verschoben, vorher {value0}",
  "The Bundestag plan changed: capture now starts at {value0} (Berlin time).":
    "Der Plan des Bundestags hat sich geändert: Die Aufnahme beginnt jetzt am {value0} Uhr (Berliner Zeit).",
  "Record “{value0}”": "„{value0}“ aufnehmen",
  "Do not notify me when this topic is finished":
    "Nicht benachrichtigen, wenn das Thema abgeschlossen ist",
  "Notify me when this topic is finished":
    "Benachrichtigen, wenn das Thema abgeschlossen ist",
  "Not selected": "Nicht ausgewählt",
  "Invite participants": "Teilnehmende einladen",
  "Export topics": "Themen exportieren",
  "Subscribe to topics": "Themen abonnieren",
  "The subscription could not be saved.":
    "Das Abo konnte nicht gespeichert werden.",
  "JustAI checks the Bundestag plan every 30 minutes. For each upcoming sitting with matching agenda items it schedules its own capture of only those items, with the settings and stream of this session.":
    "JustAI prüft den Ablaufplan des Bundestags alle 30 Minuten. Für jede kommende Sitzung mit passenden Tagesordnungspunkten plant es eine eigene Aufnahme nur dieser Punkte – mit den Einstellungen und dem Stream dieser Sitzung.",
  "Subscribed. Scheduled captures appear in your live sessions; you can manage subscriptions there.":
    "Abonniert. Geplante Aufnahmen erscheinen in deinen Live-Sitzungen; dort kannst du die Abos auch verwalten.",
  Keywords: "Stichwörter",
  "e.g. Digital, Haushalt, Rente": "z. B. Digital, Haushalt, Rente",
  "Separate keywords with commas. An agenda item matches when its title contains one of them.":
    "Stichwörter mit Komma trennen. Ein Tagesordnungspunkt passt, wenn sein Titel eines davon enthält.",
  "e.g. Bundestag · Digital": "z. B. Bundestag · Digital",
  "Upcoming matches": "Kommende Treffer",
  "Checking the Bundestag plan…": "Ablaufplan des Bundestags wird geprüft…",
  "No agenda item in the published plan matches yet. The subscription keeps checking when new sitting weeks are published.":
    "Im veröffentlichten Plan passt noch kein Tagesordnungspunkt. Das Abo prüft weiter, sobald neue Sitzungswochen veröffentlicht werden.",
  "{value0}. sitting": "{value0}. Sitzung",
  Subscribe: "Abonnieren",
  "Topic subscriptions": "Themen-Abos",
  "The subscriptions could not be loaded.":
    "Die Abos konnten nicht geladen werden.",
  "Each subscription schedules a capture of the matching agenda items for every upcoming Bundestag sitting. Create one from the topics of a Bundestag session.":
    "Jedes Abo plant für jede kommende Bundestagssitzung eine Aufnahme der passenden Tagesordnungspunkte. Neue Abos legst du in der Themenliste einer Bundestagssitzung an.",
  "No subscriptions yet. Open a Bundestag session and choose “Subscribe to topics” in its topic list.":
    "Noch keine Abos. Öffne eine Bundestagssitzung und wähle in der Themenliste „Themen abonnieren“.",
  "Subscription active": "Abo aktiv",
  "Delete subscription": "Abo löschen",
  "Paused. No new captures are scheduled.":
    "Pausiert. Es werden keine neuen Aufnahmen geplant.",
  "Last checked {value0}": "Zuletzt geprüft {value0}",
  "Not checked yet": "Noch nicht geprüft",
  "Open session": "Sitzung öffnen",
  "Session deleted": "Sitzung gelöscht",
  "Summary only": "Nur Zusammenfassung",
  "With transcript": "Mit Transkript",
  "This link is incomplete. Ask for a new read-only link.":
    "Dieser Link ist unvollständig. Bitte um einen neuen Link zum Mitlesen.",
  "Read-only view": "Nur zum Mitlesen",
  "The stream has been interrupted since {value0}. The transcript continues when it is back.":
    "Der Stream ist seit {value0} unterbrochen. Das Transkript geht weiter, sobald er zurück ist.",
  "Follow live": "Live folgen",
  "The capture starts {value0}.": "Die Aufnahme beginnt {value0}.",
  "The transcript appears here as soon as someone speaks.":
    "Das Transkript erscheint hier, sobald jemand spricht.",
  "Agenda items": "Tagesordnungspunkte",
  "Not recorded": "Nicht aufgenommen",
  Notifications: "Benachrichtigungen",
  "Notifications, {value0} unread": "Benachrichtigungen, {value0} ungelesen",
  "Finished topics and transcripts, problems during your transcriptions, and reminders you asked the assistant for.":
    "Fertige Themen und Transkripte, Probleme bei deinen Transkriptionen und Erinnerungen, um die du den Assistenten gebeten hast.",
  "Recent notifications": "Letzte Benachrichtigungen",
  Recent: "Zuletzt",
  "Mark all as read": "Alle als gelesen markieren",
  "No notifications yet.": "Noch keine Benachrichtigungen.",
  unread: "ungelesen",
  "Notification settings": "Benachrichtigungseinstellungen",
  "Browser notifications": "Browser-Benachrichtigungen",
  "This browser cannot show push notifications. On an iPhone, add JustAI to the home screen first.":
    "Dieser Browser kann keine Push-Benachrichtigungen anzeigen. Auf dem iPhone füge JustAI zuerst zum Home-Bildschirm hinzu.",
  "Blocked in this browser. Allow notifications for this site in the browser settings.":
    "In diesem Browser blockiert. Erlaube Benachrichtigungen für diese Seite in den Browser-Einstellungen.",
  "Shown even when JustAI is closed, on this device.":
    "Erscheinen auf diesem Gerät, auch wenn JustAI geschlossen ist.",
  "Browser notifications could not be turned on.":
    "Browser-Benachrichtigungen konnten nicht eingeschaltet werden.",
  "This server does not send e-mail yet.":
    "Auf diesem Server ist noch kein E-Mail-Versand eingerichtet.",
  "Sent to the address of your account.": "Geht an die Adresse deines Kontos.",
  "The bell in the sidebar always lists your notifications. You can turn them off for a single live transcript in its topic list.":
    "Die Glocke in der Seitenleiste zeigt deine Benachrichtigungen immer an. Für ein einzelnes Live-Transkript kannst du sie in seiner Themenliste ausschalten.",
  "Test notification": "Testbenachrichtigung",
  "Sends a message through every channel that is turned on, to check that it arrives.":
    "Schickt eine Nachricht über jeden eingeschalteten Weg, damit du prüfen kannst, ob sie ankommt.",
  "Send a test": "Test senden",
  "Sent to {value0} browser(s).": "An {value0} Browser gesendet.",
  "E-mail sent.": "E-Mail gesendet.",
  "E-mail failed: {value0}": "E-Mail fehlgeschlagen: {value0}",
  "Turn on browser, e-mail or webhook notifications first.":
    "Schalte zuerst Browser-, E-Mail- oder Webhook-Benachrichtigungen ein.",
  "Notifications for this transcript are off":
    "Benachrichtigungen für dieses Transkript sind aus",
  "Notifications for this transcript are on":
    "Benachrichtigungen für dieses Transkript sind an",
  "E-mail": "E-Mail",
  "E-mail settings could not be loaded.":
    "Die E-Mail-Einstellungen konnten nicht geladen werden.",
  "E-mail settings saved.": "E-Mail-Einstellungen gespeichert.",
  "E-mail settings could not be saved.":
    "Die E-Mail-Einstellungen konnten nicht gespeichert werden.",
  "Check the values and try again.":
    "Prüfe die Angaben und versuche es erneut.",
  "Test e-mail sent to {value0}.": "Test-E-Mail an {value0} gesendet.",
  "The test e-mail failed.": "Die Test-E-Mail ist fehlgeschlagen.",
  "Outgoing e-mail": "Ausgehende E-Mails",
  "JustAI sends notifications by e-mail through this SMTP server, for example when a shared live transcript or one of its topics is finished.":
    "Über diesen SMTP-Server verschickt JustAI Benachrichtigungen per E-Mail, zum Beispiel wenn ein geteiltes Live-Transkript oder eines seiner Themen fertig ist.",
  "Set by the server configuration (config.yaml or JUSTAI_SMTP_* variables). Change it there; it takes precedence over this page.":
    "Durch die Serverkonfiguration festgelegt (config.yaml oder JUSTAI_SMTP_*-Variablen). Änderungen bitte dort vornehmen; sie haben Vorrang vor dieser Seite.",
  "Send e-mail": "E-Mails verschicken",
  "When off, notifications appear in the app and by browser push only.":
    "Ausgeschaltet erscheinen Benachrichtigungen nur in der App und als Browser-Push.",
  "SMTP server": "SMTP-Server",
  Port: "Port",
  Encryption: "Verschlüsselung",
  "STARTTLS (port 587)": "STARTTLS (Port 587)",
  "TLS (port 465)": "TLS (Port 465)",
  "Keep the stored password": "Gespeichertes Passwort behalten",
  "Remove the stored password": "Gespeichertes Passwort entfernen",
  Sender: "Absender",
  "Test failed": "Test fehlgeschlagen",
  "Test passed": "Test erfolgreich",
  "The test goes to the e-mail address of your account.":
    "Der Test geht an die E-Mail-Adresse deines Kontos.",
  "Send test e-mail": "Test-E-Mail senden",
  "Public address": "Öffentliche Adresse",
  "Links in e-mails and push notifications point here. Use the address people open JustAI with.":
    "Links in E-Mails und Push-Benachrichtigungen zeigen hierhin. Trage die Adresse ein, unter der JustAI aufgerufen wird.",
  "Set by the server configuration (JUSTAI_PUBLIC_URL).":
    "Durch die Serverkonfiguration festgelegt (JUSTAI_PUBLIC_URL).",
  "Empty uses {value0}.": "Leer wird {value0} verwendet.",
  Address: "Adresse",
  "Try again.": "Versuche es erneut.",
  "Record coming sittings automatically":
    "Künftige Sitzungen automatisch aufnehmen",
  "Subscribe to keywords such as “Digital”. JustAI plans matching topics of coming sittings and records them.":
    "Abonniere Stichwörter wie „Digitales“. JustAI plant passende Themen kommender Sitzungen ein und nimmt sie auf.",
  "Notifications for this transcript":
    "Benachrichtigungen für dieses Transkript",
  "JustAI tells you when a recorded topic is finished and when the whole transcript is done. Everyone it is shared with decides this for themselves.":
    "JustAI sagt dir Bescheid, sobald ein aufgenommenes Thema fertig ist und wenn das ganze Transkript abgeschlossen ist. Alle, mit denen es geteilt ist, entscheiden das für sich selbst.",
  "Notify me": "Mich benachrichtigen",
  "Browser and e-mail are set in your profile.":
    "Browser und E-Mail stellst du in deinem Profil ein.",
  "Set reminder": "Erinnerung stellen",
  "List reminders": "Erinnerungen anzeigen",
  "Cancel reminder": "Erinnerung löschen",
  "Sent to {value0} webhook(s).": "An {value0} Webhook(s) gesendet.",
  "JSON (signed)": "JSON (signiert)",
  "In Slack, add the Incoming Webhooks app to a channel and copy its URL (https://hooks.slack.com/…).":
    "Füge in Slack einem Kanal die App „Incoming Webhooks“ hinzu und kopiere ihre URL (https://hooks.slack.com/…).",
  "In a Teams channel, open Workflows, choose “Post to a channel when a webhook request is received” and copy the URL.":
    "Öffne in einem Teams-Kanal „Workflows“, wähle „Bei Empfang einer Webhookanforderung in einem Kanal posten“ und kopiere die URL.",
  "In Discord, open the channel settings, Integrations, Webhooks, create one and copy its URL.":
    "Öffne in Discord die Kanaleinstellungen, dann Integrationen und Webhooks, lege einen an und kopiere seine URL.",
  "JustAI posts JSON to this address. Each request is signed: X-JustAI-Signature is sha256= followed by the HMAC-SHA256 of “timestamp.body” with your secret, and X-JustAI-Timestamp holds the timestamp.":
    "JustAI schickt JSON an diese Adresse. Jede Anfrage ist signiert: X-JustAI-Signature enthält sha256= und den HMAC-SHA256 von „Zeitstempel.Body“ mit deinem Geheimnis, X-JustAI-Timestamp den Zeitstempel.",
  "The webhook could not be changed.":
    "Der Webhook konnte nicht geändert werden.",
  "Test sent to “{value0}”.": "Test an „{value0}“ gesendet.",
  "The test failed.": "Der Test ist fehlgeschlagen.",
  "The webhook could not be removed.":
    "Der Webhook konnte nicht entfernt werden.",
  "Turned off after repeated errors: {value0}":
    "Nach wiederholten Fehlern ausgeschaltet: {value0}",
  "Last delivery failed: {value0}":
    "Letzte Zustellung fehlgeschlagen: {value0}",
  "Last delivered {value0}": "Zuletzt zugestellt {value0}",
  "Not used yet": "Noch nicht verwendet",
  Webhooks: "Webhooks",
  "Sends your notifications to other tools: Slack, Mattermost, Microsoft Teams, Discord, Telegram, or as signed JSON to your own systems.":
    "Schickt deine Benachrichtigungen an andere Dienste: Slack, Mattermost, Microsoft Teams, Discord, Telegram oder als signiertes JSON an eigene Systeme.",
  "In Mattermost, open Integrations, Incoming Webhooks, add one for a channel and copy its URL (https://your-server/hooks/…).":
    "Öffne in Mattermost „Integrationen“ und dann „Eingehende Webhooks“, lege einen für einen Kanal an und kopiere seine URL (https://dein-server/hooks/…).",
  "Add webhook": "Webhook hinzufügen",
  "No webhooks yet.": "Noch keine Webhooks.",
  "Send a test to “{value0}”": "Test an „{value0}“ senden",
  "Remove “{value0}”": "„{value0}“ entfernen",
  "“{value0}” on": "„{value0}“ an",
  "Notifications will no longer be sent to this address.":
    "An diese Adresse werden keine Benachrichtigungen mehr gesendet.",
  "Remove “{value0}”?": "„{value0}“ entfernen?",
  "Copy the signing secret": "Signatur-Geheimnis kopieren",
  "Your system checks each request with this secret. It is shown only now.":
    "Dein System prüft jede Anfrage mit diesem Geheimnis. Es wird nur jetzt angezeigt.",
  "JustAI sends each of your notifications to this address.":
    "JustAI schickt jede deiner Benachrichtigungen an diese Adresse.",
  Service: "Dienst",
  "Webhook URL": "Webhook-URL",
  "Waiting for my approval": "Wartet auf meine Freigabe",
  "So an action does not expire unnoticed.":
    "Damit eine Aktion nicht unbemerkt abläuft.",
  "Run failed": "Lauf fehlgeschlagen",
  "With the error message.": "Mit der Fehlermeldung.",
  "Run completed": "Lauf abgeschlossen",
  "With a short summary of the result.":
    "Mit einer kurzen Zusammenfassung des Ergebnisses.",
  "The notification setting could not be saved.":
    "Die Benachrichtigungseinstellung konnte nicht gespeichert werden.",
  "Tell me about runs of this workflow. Agents can also notify you themselves when their instructions ask for it, for example “tell me only if a new bill on digital policy appears”.":
    "Benachrichtige mich über Läufe dieses Workflows. Agents können dich auch selbst benachrichtigen, wenn ihre Anweisung das verlangt, zum Beispiel „melde dich nur, wenn ein neuer Gesetzentwurf zur Digitalpolitik auftaucht“.",
  "Send notification": "Benachrichtigung senden",
  "Explore JustAI": "Entdecken",
  "Skip tour": "Tour überspringen",
  "Continue: {value0}": "Weiter: {value0}",
  "What JustAI can do": "Was JustAI kann",
  "Here’s what JustAI can do": "Das kann JustAI für dich tun",
  "JustAI and what it brings together": "JustAI und was es zusammenbringt",
  "For example": "Zum Beispiel",
  "“{value0}”": "„{value0}“",
  "Where would you like to start?": "Womit möchtest du anfangen?",
  "Ask your first question": "Stell deine erste Frage",
  "Open a chat and try one of the examples.":
    "Öffne einen Chat und probier eines der Beispiele aus.",
  "Start a live transcription": "Starte eine Live-Transkription",
  "A meeting, a call or a livestream.":
    "Ein Meeting, ein Anruf oder ein Livestream.",
  "Build your first agent": "Richte deinen ersten Agent ein",
  "Let recurring work run by itself.":
    "Lass wiederkehrende Arbeit von allein laufen.",
  "Choose how you are notified": "Leg fest, wie du benachrichtigt wirst",
  "Browser, e-mail or your team chat.": "Browser, E-Mail oder euer Team-Chat.",
  "Chat with AI": "Chat mit KI",
  "Ask, write, analyse": "Fragen, schreiben, auswerten",
  "Ask questions, draft texts and work through documents. JustAI searches the web, reads attachments, creates images, PDFs and files, and runs code for calculations and charts.":
    "Stell Fragen, entwirf Texte und arbeite Dokumente durch. JustAI sucht im Web, liest Anhänge, erstellt Bilder, PDFs und Dateien und führt Code für Berechnungen und Diagramme aus.",
  "Summarise this PDF in five points":
    "Fass dieses PDF in fünf Punkten zusammen",
  "Search the web for the latest news on the topic":
    "Such im Web nach den neuesten Nachrichten zum Thema",
  "Turn this table into a chart": "Mach aus dieser Tabelle ein Diagramm",
  "Meetings and livestreams": "Meetings und Livestreams",
  "Transcribe meetings, calls and livestreams as they happen, with speakers. For Bundestag debates JustAI follows the agenda, records only the topics you pick and gives each one its own transcript.":
    "Transkribiere Meetings, Anrufe und Livestreams in Echtzeit, mit Sprechern. Bei Bundestagsdebatten folgt JustAI der Tagesordnung, nimmt nur deine Themen auf und gibt jedem ein eigenes Transkript.",
  "Record only the topics on digital policy":
    "Nimm nur die Themen zur Digitalpolitik auf",
  "Share the transcript with my team while it runs":
    "Teile das Transkript schon während der Aufnahme mit meinem Team",
  "Summarise each agenda item when it ends":
    "Fass jeden Tagesordnungspunkt zusammen, sobald er endet",
  "Upload and evaluate": "Hochladen und auswerten",
  "Upload a recording and get a transcript with speakers, chapters and a summary. Correct names, then export it as a document.":
    "Lade eine Aufnahme hoch und bekomme ein Transkript mit Sprechern, Kapiteln und Zusammenfassung. Korrigiere Namen und exportiere es als Dokument.",
  "Name the speakers in this interview":
    "Benenne die Sprecher in diesem Interview",
  "Write minutes of this meeting recording":
    "Schreib ein Protokoll zu dieser Meeting-Aufnahme",
  "Export the transcript as a Word file":
    "Exportiere das Transkript als Word-Datei",
  "Agents and workflows": "Agents und Workflows",
  "Work that runs by itself": "Arbeit, die von allein läuft",
  "Build agents for recurring work and chain them into workflows that run on a schedule. Actions with consequences wait for your approval.":
    "Richte Agents für wiederkehrende Arbeit ein und verbinde sie zu Workflows, die nach Zeitplan laufen. Folgenreiche Aktionen warten auf deine Freigabe.",
  "Every morning, check new documents and brief me":
    "Prüf jeden Morgen neue Dokumente und brief mich",
  "Research, then let a second agent write the report":
    "Recherchiere, dann schreibt ein zweiter Agent den Bericht",
  "Ask me before anything is sent": "Frag mich, bevor etwas verschickt wird",
  "Storage and knowledge": "Speicher und Wissen",
  "Your files, searchable": "Deine Dateien, durchsuchbar",
  "Keep files and notes in your storage and in shared knowledge spaces. JustAI finds the right passages and cites them in its answers.":
    "Bewahre Dateien und Notizen in deinem Speicher und in geteilten Wissensräumen auf. JustAI findet die passenden Stellen und zitiert sie in seinen Antworten.",
  "Answer from our handbook only": "Antworte nur aus unserem Handbuch",
  "Which contract mentions the notice period?":
    "In welchem Vertrag steht die Kündigungsfrist?",
  "Compare these two drafts": "Vergleich diese beiden Entwürfe",
  "Notifications and reminders": "Benachrichtigungen und Erinnerungen",
  "Stay informed": "Auf dem Laufenden bleiben",
  "Hear when a transcript or topic is finished, a run needs you or something goes wrong: in the app, as browser push, by e-mail or in Slack, Teams, Mattermost and Discord. Or just ask JustAI to remind you.":
    "Erfahre, wenn ein Transkript oder Thema fertig ist, ein Lauf dich braucht oder etwas schiefgeht: in der App, als Browser-Push, per E-Mail oder in Slack, Teams, Mattermost und Discord. Oder bitte JustAI einfach, dich zu erinnern.",
  "Remind me in 20 minutes to call back":
    "Erinnere mich in 20 Minuten an den Rückruf",
  "Tell me tomorrow at 9 about the deadline":
    "Sag mir morgen um 9 wegen der Frist Bescheid",
  "Notify me when the debate on the budget is over":
    "Sag mir Bescheid, wenn die Haushaltsdebatte vorbei ist",
  "Ask AI": "KI fragen",
  "Ask AI about this transcript": "KI zu diesem Transkript fragen",
  "Reads this transcript as it stands, also while it is still running.":
    "Liest das Transkript auf aktuellem Stand mit, auch während es noch läuft.",
  "Open in chat": "Im Chat öffnen",
  "The chat could not be opened.": "Der Chat konnte nicht geöffnet werden.",
  "Change topic selection": "Themenauswahl ändern",
  "Name speaker": "Sprecher benennen",
  "Search speaker library": "Sprecherbibliothek durchsuchen",
  "Search speeches": "Redebeiträge durchsuchen",
  "Correct transcript": "Transkript korrigieren",
  "Topic change detected": "Themenwechsel erkannt",
  "“{value0}” probably began at {value1}.":
    "„{value0}“ hat vermutlich bei {value1} begonnen.",
  "JustAI applies this in {value0} min unless you decide.":
    "JustAI übernimmt das in {value0} Min., wenn du nicht entscheidest.",
  "JustAI applies this now.": "JustAI übernimmt das jetzt.",
  "Accept change": "Übernehmen",
  "Reject change": "Ablehnen",
  "Running now": "Läuft gerade",
  "Finished · summary available": "Beendet · Zusammenfassung verfügbar",
  "planned {value0}": "geplant {value0}",
  "Connection problem, retrying…": "Verbindungsproblem, neuer Versuch…",
  "Share transcript": "Transkript teilen",
  "People with access": "Personen mit Zugriff",
  "Workspace member email": "E-Mail-Adresse eines Workspace-Mitglieds",
  "Can view": "Kann mitlesen",
  "Remove access for {value0}": "Zugriff für {value0} entfernen",
  "Could not remove access.": "Zugriff konnte nicht entfernt werden.",
  "Anyone with the link can read": "Alle mit Link können mitlesen",
  "Open invitation email": "Einladung im E-Mail-Programm öffnen",
  "Copy member link": "Mitgliederlink kopieren",
  "Access granted": "Zugriff erteilt",
  "Grant access": "Freigeben",
  "Copy link": "Link kopieren",
  "Grant read access": "Lesezugriff erteilen",
  "Could not load sharing settings.": "Freigaben konnten nicht geladen werden.",
  "Could not grant access. Check that all addresses belong to active workspace members.":
    "Freigabe fehlgeschlagen. Prüfe, ob alle Adressen zu aktiven Workspace-Mitgliedern gehören.",
  "Read-only link": "Link zum Mitlesen",
  "The link could not be loaded.": "Der Link konnte nicht geladen werden.",
  "The link could not be created.": "Der Link konnte nicht erstellt werden.",
  "The link could not be turned off.":
    "Der Link konnte nicht deaktiviert werden.",
  "Anyone with this link can follow the transcript, the speakers and the agenda items live, without an account. They cannot change anything.":
    "Wer diesen Link hat, kann Transkript, Sprecher und Tagesordnungspunkte live mitlesen – ohne Konto. Ändern kann man nichts.",
  "Created {value0}": "Erstellt {value0}",
  "There is no read-only link for this session yet.":
    "Für diese Sitzung gibt es noch keinen Link zum Mitlesen.",
  "Turn off": "Deaktivieren",
  "New link": "Neuer Link",
  "Create link": "Link erstellen",
  "Reconnecting to the stream": "Stream wird erneut verbunden",
  "JustAI is trying to reconnect.":
    "JustAI versucht, die Verbindung wiederherzustellen.",
  "Total downtime: {value0}": "Gesamte Ausfallzeit: {value0}",
  "1 interruption": "1 Unterbrechung",
  "{value0} interruptions": "{value0} Unterbrechungen",
  "{value0} downtime": "{value0} Ausfallzeit",
  "Interruption details": "Zeitpunkte der Unterbrechungen",
  "Some earlier interruptions only have a total duration.":
    "Für frühere Unterbrechungen ist teilweise nur die Gesamtdauer gespeichert.",
  "Stream interrupted since {value0}": "Stream unterbrochen seit {value0}",
  "JustAI keeps reconnecting. If the stream does not come back within 15 minutes, the capture ends.":
    "JustAI verbindet sich immer wieder neu. Kommt der Stream nicht innerhalb von 15 Minuten zurück, endet die Aufnahme.",
  "Capture failed": "Aufnahme fehlgeschlagen",
  "The stream could not be captured.":
    "Der Stream konnte nicht aufgenommen werden.",
  "About {value0} minutes are missing from the transcript where the stream was down.":
    "Wo der Stream weg war, fehlen im Transkript etwa {value0} Minuten.",
  "The stream dropped once": "Der Stream war einmal unterbrochen",
  "The stream dropped {value0} times":
    "Der Stream war {value0}-mal unterbrochen",
  "Stream interrupted": "Stream unterbrochen",
  "Ended early": "Vorzeitig beendet",
  "Dropped once": "1× unterbrochen",
  "Dropped {value0} times": "{value0}× unterbrochen",
  "Capture stopped: the stream did not come back within {value0} minutes.":
    "Aufnahme beendet: Der Stream kam nicht innerhalb von {value0} Minuten zurück.",
  "Capture stopped: the livestream page could not be resolved.":
    "Aufnahme beendet: Die Livestream-Seite konnte nicht aufgelöst werden.",
  "The Bundestag plan could not be loaded.":
    "Der Ablaufplan des Bundestags konnte nicht geladen werden.",
  Backup: "Backup",
  "All data on this instance is deleted and replaced by the backup. Everyone is signed out, including you. Stop transcriptions and agent runs first.":
    "Alle Daten dieser Instanz werden gelöscht und durch das Backup ersetzt. Alle werden abgemeldet, auch du. Beende vorher laufende Transkriptionen und Agentenläufe.",
  "Always included": "Immer enthalten",
  "Backup information could not be loaded.":
    "Die Backup-Informationen konnten nicht geladen werden.",
  "Backup information unavailable": "Backup-Informationen nicht verfügbar",
  "Before you restore": "Vor der Wiederherstellung",
  "Checking every table and file in the backup. Large backups take a few minutes.":
    "Jede Tabelle und Datei im Backup wird geprüft. Große Backups brauchen einige Minuten.",
  "Checking relationships": "Verknüpfungen werden geprüft",
  Checking: "Wird geprüft",
  "Choose a JustAI backup archive (.zip).":
    "Wähle ein JustAI-Backup-Archiv (.zip) aus.",
  "Copying stored files": "Gespeicherte Dateien werden kopiert",
  "Create backup": "Backup erstellen",
  Created: "Erstellt",
  "Download backup": "Backup herunterladen",
  "Download the whole instance as one ZIP archive: every workspace, user, chat, knowledge source, transcript, and setting.":
    "Lade die gesamte Instanz als ZIP-Archiv herunter: alle Workspaces, Benutzer, Chats, Wissensquellen, Transkripte und Einstellungen.",
  "Every current workspace, user, and chat is replaced":
    "Alle aktuellen Workspaces, Benutzer und Chats werden ersetzt",
  "Go to sign-in": "Zur Anmeldung",
  "Include stored files": "Gespeicherte Dateien einschließen",
  Invalid: "Ungültig",
  "Keep this page open. Your session ends when the database is replaced; progress stays visible here.":
    "Lass diese Seite geöffnet. Deine Sitzung endet, sobald die Datenbank ersetzt wird; der Fortschritt bleibt hier sichtbar.",
  "Not included": "Nicht enthalten",
  "Older JustAI version": "Ältere JustAI-Version",
  "Ready to restore": "Bereit zur Wiederherstellung",
  "Recordings and uploaded videos.": "Aufnahmen und hochgeladene Videos.",
  "Recordings and uploaded videos: {count} files, {size}. Turn this off for a small database-only backup when the file storage is backed up separately.":
    "Aufnahmen und hochgeladene Videos: {count} Dateien, {size}. Schalte dies aus für ein kleines Backup nur der Datenbank, wenn der Dateispeicher separat gesichert wird.",
  "Replace all data on this instance with a backup. The backup is uploaded and checked first; nothing changes until you confirm.":
    "Ersetze alle Daten dieser Instanz durch ein Backup. Das Backup wird zuerst hochgeladen und geprüft; bis zu deiner Bestätigung ändert sich nichts.",
  "Restart the JustAI backend so background workers load the restored data, then sign in with an account from the backup.":
    "Starte das JustAI-Backend neu, damit die Hintergrunddienste die wiederhergestellten Daten laden, und melde dich dann mit einem Konto aus dem Backup an.",
  "Restore backup": "Backup wiederherstellen",
  "Restore complete": "Wiederherstellung abgeschlossen",
  "Restore failed": "Wiederherstellung fehlgeschlagen",
  "Restore progress": "Fortschritt der Wiederherstellung",
  Restored: "Wiederhergestellt",
  "Restoring database": "Datenbank wird wiederhergestellt",
  Restoring: "Wird wiederhergestellt",
  "Same as this instance": "Wie diese Instanz",
  "Sessions and one-time sign-in tokens are left out. Credentials stay encrypted: restoring needs the same JUSTAI_ENCRYPTION_KEY.":
    "Sitzungen und einmalige Anmelde-Tokens werden nicht gesichert. Zugangsdaten bleiben verschlüsselt: Für die Wiederherstellung wird derselbe JUSTAI_ENCRYPTION_KEY benötigt.",
  "Some stored files could not be listed. Check the storage configuration before relying on this backup.":
    "Einige gespeicherte Dateien konnten nicht aufgelistet werden. Prüfe die Speicherkonfiguration, bevor du dich auf dieses Backup verlässt.",
  "Stored files": "Gespeicherte Dateien",
  "Table {table} no longer exists; its {rows} rows are skipped.":
    "Die Tabelle {table} existiert nicht mehr; ihre {rows} Zeilen werden übersprungen.",
  "Table {table}: columns {columns} no longer exist and are skipped.":
    "Tabelle {table}: Die Spalten {columns} existieren nicht mehr und werden übersprungen.",
  "The backup check could not be followed.":
    "Die Prüfung des Backups konnte nicht verfolgt werden.",
  "The backup contains no stored files. Recordings and uploaded videos must already exist in this instance's storage, or they will be missing.":
    "Das Backup enthält keine gespeicherten Dateien. Aufnahmen und hochgeladene Videos müssen bereits im Speicher dieser Instanz vorhanden sein, sonst fehlen sie.",
  "The backup could not be uploaded.":
    "Das Backup konnte nicht hochgeladen werden.",
  "The backup was created by an older JustAI version ({count} newer migrations here). Columns added since then get their defaults; data conversions from those upgrades are not repeated.":
    "Das Backup wurde mit einer älteren JustAI-Version erstellt (hier {count} neuere Migrationen). Seitdem hinzugekommene Spalten erhalten ihre Standardwerte; Datenumwandlungen aus diesen Updates werden nicht wiederholt.",
  "The last attempt failed": "Der letzte Versuch ist fehlgeschlagen",
  "The restore could not be started.":
    "Die Wiederherstellung konnte nicht gestartet werden.",
  "The staged backup could not be discarded.":
    "Das hochgeladene Backup konnte nicht verworfen werden.",
  "This backup cannot be restored":
    "Dieses Backup kann nicht wiederhergestellt werden",
  "This instance uses a different encryption key. Stored provider credentials, MCP secrets, and recordings from the backup cannot be decrypted until JUSTAI_ENCRYPTION_KEY matches the original instance.":
    "Diese Instanz verwendet einen anderen Verschlüsselungsschlüssel. Gespeicherte Provider-Zugangsdaten, MCP-Geheimnisse und Aufnahmen aus dem Backup lassen sich erst entschlüsseln, wenn JUSTAI_ENCRYPTION_KEY mit der ursprünglichen Instanz übereinstimmt.",
  "Type {word} to confirm": "Zur Bestätigung {word} eingeben",
  "Upload backup": "Backup hochladen",
  "Upload progress": "Upload-Fortschritt",
  "Uploading {done} of {total}": "{done} von {total} hochgeladen",
  Uploading: "Wird hochgeladen",
  "{count} files, {size}": "{count} Dateien, {size}",
  "{done} of {total} files ({size})": "{done} von {total} Dateien ({size})",
  "{done} of {total} rows": "{done} von {total} Zeilen",
  "{size} in {tables} tables, about {rows} rows":
    "{size} in {tables} Tabellen, etwa {rows} Zeilen",
  "{tables} tables, {rows} rows": "{tables} Tabellen, {rows} Zeilen",
  "This is a different file. Choose {name} ({size}) to continue, or discard the paused upload.":
    "Das ist eine andere Datei. Wähle {name} ({size}) aus, um fortzufahren, oder verwirf den pausierten Upload.",
  "The paused upload no longer exists. Upload the backup again.":
    "Der pausierte Upload existiert nicht mehr. Lade das Backup erneut hoch.",
  "The backend no longer has the uploaded part. Upload the backup again.":
    "Das Backend hat den hochgeladenen Teil nicht mehr. Lade das Backup erneut hoch.",
  "The server returned an unexpected response. Check the reverse proxy configuration.":
    "Der Server hat eine unerwartete Antwort gesendet. Prüfe die Konfiguration des Reverse-Proxys.",
  "The server rejected the upload because the chunk is too large. Allow at least 16 MB per request in the reverse proxy.":
    "Der Server hat den Upload abgelehnt, weil das Teilstück zu groß ist. Erlaube im Reverse-Proxy mindestens 16 MB pro Anfrage.",
  "The upload paused at {done} of {total}: {reason} Choose the same file to continue.":
    "Der Upload wurde bei {done} von {total} angehalten: {reason} Wähle dieselbe Datei aus, um fortzufahren.",
  "Continue upload": "Upload fortsetzen",
  "Paused at {done} of {total}. Choose the same file to continue; the uploaded part is kept for 24 hours.":
    "Bei {done} von {total} pausiert. Wähle dieselbe Datei aus, um fortzufahren; der hochgeladene Teil bleibt 24 Stunden erhalten.",
  Applied: "Übernommen",
  "Read name at {value0}": "Namen bei {value0} lesen",
  "Reads the printed name caption at this moment and a few seconds after it.":
    "Liest die eingeblendete Namenszeile an dieser Stelle und wenige Sekunden danach.",
  "Search the whole video instead": "Stattdessen das ganze Video durchsuchen",
  "Caption: “{value0}”": "Einblendung: „{value0}“",
  "A single readable caption stays a suggestion for you to confirm. Names are applied automatically only after several matching captions.":
    "Eine einzelne lesbare Einblendung bleibt ein Vorschlag zum Bestätigen. Automatisch übernommen werden Namen erst nach mehreren übereinstimmenden Einblendungen.",
  "configure an enabled chat endpoint in Settings → Endpoints to use AI features":
    "Richte unter Einstellungen → Endpunkte einen aktiven Chat-Endpunkt ein, um KI-Funktionen zu nutzen.",
  "several speakers overlap at this position; choose a moment where only one person speaks":
    "An dieser Stelle sprechen mehrere Personen gleichzeitig. Wähle einen Moment, in dem nur eine Person spricht.",
  "no speech assigned to a speaker at this position; choose a moment while the person is speaking":
    "An dieser Stelle ist keine Rede einem Sprecher zugeordnet. Wähle einen Moment, in dem die Person spricht.",
  "this speaker already has a manually assigned name; rename them in the speaker list instead":
    "Dieser Sprecher hat bereits einen manuell vergebenen Namen. Ändere ihn stattdessen in der Sprecherliste.",
  "The bot could not join the meeting: {value0}":
    "Der Bot konnte der Besprechung nicht beitreten: {value0}",
  "unknown error": "unbekannter Fehler",
  "Join the meeting automatically": "Bot tritt der Besprechung automatisch bei",
  "JustAI’s bot joins as a visible guest and transcribes what the other participants say. Use it only with the organizer’s consent.":
    "Der JustAI-Bot tritt als sichtbarer Gast bei und transkribiert, was die anderen Teilnehmenden sagen. Nur mit Zustimmung der Organisation verwenden.",
  "Meeting ID": "Meeting-ID",
  Passcode: "Kenncode",
  "Only passed to the bot for joining; not stored.":
    "Wird nur zum Beitreten an den Bot übergeben und nicht gespeichert.",
  "The bot opens this link to join the meeting.":
    "Über diesen Link tritt der Bot der Besprechung bei.",
  "Bot could not join": "Bot konnte nicht beitreten",
  "Bot is joining": "Bot tritt bei",
  "Joining the meeting": "Tritt der Besprechung bei",
  "In the meeting": "In der Besprechung",
  "Left the meeting": "Hat die Besprechung verlassen",
  "Separate speakers again": "Sprecher neu erkennen",
  "Separate speakers again?": "Sprecher neu erkennen?",
  "The speakers are recognized again from the recording. The current speakers and the names given to them are removed; edited text stays.":
    "Die Sprecher werden aus der Aufnahme neu erkannt. Die bisherigen Sprecher und ihre vergebenen Namen werden entfernt; bearbeiteter Text bleibt erhalten.",
  "Speakers are being recognized…": "Sprecher werden erkannt…",
  "Telling the voices in the recording apart":
    "Stimmen in der Aufnahme werden getrennt",
  "{value0} of {value1} text blocks ready":
    "{value0} von {value1} Textblöcken fertig",
  "The transcript is saved. Retry the step or skip it to finish.":
    "Das Transkript ist gespeichert. Versuche den Schritt erneut oder überspringe ihn, um abzuschließen.",
  "The transcript is ready to read and edit while this runs in the background.":
    "Du kannst das Transkript schon lesen und bearbeiten, während das im Hintergrund läuft.",
  "Speaker separation did not finish":
    "Die Sprechertrennung wurde nicht abgeschlossen",
  "This step did not finish": "Dieser Schritt wurde nicht abgeschlossen",
  "Meeting {value0}": "Besprechung {value0}",
  "The room starts first, then JustAI's bot joins the meeting as a visible guest and transcribes what the others say.":
    "Zuerst wird der Raum gestartet. Danach tritt der JustAI-Bot der Besprechung als sichtbarer Gast bei und transkribiert, was die anderen sagen.",
  "Live now": "Läuft gerade",
  "Earlier this week": "Diese Woche",
  "Kind of session": "Art der Sitzung",
  Meetings: "Besprechungen",
  Livestreams: "Livestreams",
  "Only open": "Nur offene",
  "{value0} of {value1} topics": "{value0} von {value1} Themen",
  "Post-processing…": "Wird nachbearbeitet…",
  "Speakers not recognized": "Sprecher nicht erkannt",
  "Polishing failed": "Überarbeitung fehlgeschlagen",
  "The list of protocols could not be loaded.":
    "Die Liste der Protokolle konnte nicht geladen werden.",
  "The sitting could not be imported.":
    "Die Sitzung konnte nicht importiert werden.",
  "The protocol of this sitting could not be loaded.":
    "Das Protokoll dieser Sitzung konnte nicht geladen werden.",
  "Electoral term": "Wahlperiode",
  "{value0}. term": "{value0}. WP",
  "Find a sitting": "Sitzung suchen",
  "Loading the published protocols…":
    "Veröffentlichte Protokolle werden geladen…",
  "No published protocol matches.": "Kein veröffentlichtes Protokoll passt.",
  "Published protocols": "Veröffentlichte Protokolle",
  Imported: "Importiert",
  "All sittings": "Alle Sitzungen",
  "Open sitting": "Sitzung öffnen",
  "Import whole sitting": "Ganze Sitzung importieren",
  "Reading the protocol…": "Protokoll wird gelesen…",
  "{value0} agenda items": "{value0} Tagesordnungspunkte",
  "Plenary protocol {value0}": "Plenarprotokoll {value0}",
  "{value0} speeches": "{value0} Reden",
  "Open item": "Punkt öffnen",
  "The protocol is the edited official record. It has no timestamps, so times in the transcript are estimated from the length of each passage.":
    "Das Protokoll ist der redigierte amtliche Bericht. Es enthält keine Zeitmarken, deshalb sind die Zeiten im Transkript aus der Länge der Abschnitte geschätzt.",
  "Topic, speaker, number or date": "Thema, Redner, Nummer oder Datum",
  "The search failed.": "Die Suche ist fehlgeschlagen.",
  "Searching past debates…": "Frühere Debatten werden durchsucht…",
  "No past debate matches.": "Keine frühere Debatte passt.",
  "Past debates": "Frühere Debatten",
  "{value0} of {value1} sittings can be searched so far. JustAI adds the others in the background.":
    "Bisher sind {value0} von {value1} Sitzungen durchsuchbar. JustAI ergänzt die übrigen im Hintergrund.",
  "Earlier debates": "Frühere Debatten",
  "No earlier debate in the published protocols matches.":
    "Keine frühere Debatte in den veröffentlichten Protokollen passt.",
  "The protocol could not be checked.":
    "Das Protokoll konnte nicht geprüft werden.",
  "Official protocol linked": "Amtliches Protokoll verknüpft",
  "{value0} speaker names taken over": "{value0} Rednernamen übernommen",
  "transcript differs from the official text in {value0} of words":
    "Mitschrift weicht in {value0} der Wörter vom amtlichen Text ab",
  "{value0} is linked, but the transcript could not be matched to its text, so names and times were not taken over.":
    "{value0} ist verknüpft, aber die Mitschrift ließ sich dem Text nicht zuordnen. Namen und Zeiten wurden daher nicht übernommen.",
  "Official protocol": "Amtliches Protokoll",
  "Import official protocol": "Amtliches Protokoll importieren",
  "The official text for this topic could not be found.":
    "Der amtliche Text zu diesem Thema konnte nicht gefunden werden.",
  "{value0} could not be read.": "{value0} konnte nicht gelesen werden.",
  "{value0} is not published yet. It usually follows a day or two after the sitting; JustAI links it automatically, names the speakers from it and moves the official text onto this recording's times.":
    "{value0} ist noch nicht veröffentlicht. Es erscheint meist ein bis zwei Tage nach der Sitzung. JustAI verknüpft es dann automatisch, übernimmt daraus die Rednernamen und legt den amtlichen Text auf die Zeiten dieser Aufnahme.",
  "The protocol smooths slips of the tongue and filler words, so part of the difference is intended. Measured over {value0} words.":
    "Das Protokoll glättet Versprecher und Füllwörter, ein Teil der Abweichung ist also gewollt. Gemessen über {value0} Wörter.",
  "Open official text": "Amtlichen Text öffnen",
  "Check now": "Jetzt prüfen",
  "Jump to this topic in the transcript":
    "Im Transkript zu diesem Thema springen",
  "Show {value0} topic transcripts": "{value0} Themen-Transkripte anzeigen",
  "Hide topic transcripts": "Themen-Transkripte ausblenden",
  "Topic of {value0}": "Thema aus {value0}",
  "Debates, sittings and topics": "Debatten, Sitzungen und Themen",
  "Record a sitting": "Sitzung aufzeichnen",
  "Coming sittings": "Kommende Sitzungen",
  "Loading the plan…": "Plan wird geladen…",
  "The plan of the coming sittings could not be loaded.":
    "Der Plan der kommenden Sitzungen konnte nicht geladen werden.",
  "No sitting is planned at the moment.": "Derzeit ist keine Sitzung geplant.",
  Record: "Aufzeichnen",
  "My sittings": "Meine Sitzungen",
  "Search debates": "Debatten durchsuchen",
  Debates: "Debatten",
  Sittings: "Sitzungen",
  "Bundestag debates": "Bundestag-Debatten",
  "Optional modules": "Optionale Module",
  "Features for particular uses. They are off until you turn them on.":
    "Funktionen für bestimmte Einsatzzwecke. Sie sind aus, bis du sie einschaltest.",
  "Past sittings from the official plenary protocols, debate search, matching recorded sittings with their protocols, and topic subscriptions. Fetches public data from bundestag.de while enabled.":
    "Vergangene Sitzungen aus den amtlichen Plenarprotokollen, Debattensuche, Abgleich aufgezeichneter Sitzungen mit ihrem Protokoll und Themen-Abos. Ruft öffentliche Daten von bundestag.de ab, solange eingeschaltet.",
  "All Bundestag sittings": "Alle Bundestag-Sitzungen",
  "Bundestag sittings": "Bundestag-Sitzungen",
  "{value0} Bundestag sittings are in their own area now, with the debate search and the coming sittings.":
    "{value0} Bundestag-Sitzungen findest du jetzt in einem eigenen Bereich, zusammen mit der Debattensuche und den kommenden Sitzungen.",
  "Your sittings with their topics, past debates from the official protocols, and the coming sittings.":
    "Deine Sitzungen mit ihren Themen, frühere Debatten aus den amtlichen Protokollen und die kommenden Sitzungen.",
  "Find debates": "Debatten finden",
  "No Bundestag sitting yet": "Noch keine Bundestag-Sitzung",
  "Open a past sitting from its protocol under “Find debates”, or record a coming one.":
    "Öffne unter „Debatten finden“ eine vergangene Sitzung aus ihrem Protokoll oder zeichne eine kommende auf.",
  "Coming Bundestag sittings": "Kommende Bundestag-Sitzungen",
  "Search Bundestag debates": "Bundestag-Debatten suchen",
  "Read sitting agenda": "Tagesordnung lesen",
  "Open debate": "Debatte öffnen",
  "Plan Bundestag recording": "Bundestag-Aufnahme planen",
  "List topic subscriptions": "Themen-Abos anzeigen",
  "List my sittings": "Meine Sitzungen anzeigen",
  "Open transcript": "Transkript öffnen",
  "Open planned recording": "Geplante Aufnahme öffnen",
  "Add a transcription model": "Transkriptionsmodell hinzufügen",
  "Recordings need a model that turns speech into text. Add one under AI models, or ask your administrator.":
    "Aufnahmen brauchen ein Modell, das Sprache in Text umwandelt. Füge eines unter KI-Modelle hinzu oder frag deine Administration.",
  "ChatGPT plan": "ChatGPT-Abo",
  "Let people connect their own ChatGPT plan as a personal model endpoint through Sign in with ChatGPT. Turning this off stops all ChatGPT endpoints without deleting them.":
    "Erlaubt, das eigene ChatGPT-Abo über „Mit ChatGPT anmelden“ als persönlichen Modell-Endpunkt zu verbinden. Beim Ausschalten werden alle ChatGPT-Endpunkte gestoppt, aber nicht gelöscht.",
  "Sign in with ChatGPT before continuing.":
    "Melde dich mit ChatGPT an, bevor du fortfährst.",
  "New ChatGPT sign-in": "Neue ChatGPT-Anmeldung",
  "Keep ChatGPT sign-in": "ChatGPT-Anmeldung beibehalten",
  "The ChatGPT sign-in failed.": "Die ChatGPT-Anmeldung ist fehlgeschlagen.",
  "ChatGPT sign-in": "ChatGPT-Anmeldung",
  "Sign in with ChatGPT": "Mit ChatGPT anmelden",
  "Approve the sign-in in the new tab.":
    "Bestätige die Anmeldung im neuen Tab.",
  "Open again": "Erneut öffnen",
  "Address after the sign-in": "Adresse nach der Anmeldung",
  "Import a sign-in from another app":
    "Anmeldung aus einer anderen App importieren",
  "ChatGPT sign-in record": "ChatGPT-Anmeldedatensatz",
  "Model & save": "Modell & Speichern",
  "Which service do you want to connect?":
    "Welchen Dienst möchtest du verbinden?",
  "How does JustAI reach it, and who may use it?":
    "Wie erreicht JustAI ihn, und wer darf ihn nutzen?",
  "Choose the model, check the connection, then save.":
    "Wähle das Modell, prüfe die Verbindung und speichere.",
  "Connected · {count} models found": "Verbunden · {count} Modelle gefunden",
  "You can pick one of the models in the next step.":
    "Im nächsten Schritt kannst du eines der Modelle auswählen.",
  "Optional now: JustAI also checks it when you continue.":
    "Jetzt optional – JustAI prüft sie auch, wenn du fortfährst.",
  "Change it only for a proxy or a regional address.":
    "Nur für einen Proxy oder eine regionale Adresse ändern.",
  "Where JustAI reaches the service, for example {example}.":
    "Wo JustAI den Dienst erreicht, zum Beispiel {example}.",
  "Shown in the model picker. Click the icon to upload your own logo (PNG, JPEG, GIF, WebP or ICO, max. 2 MB).":
    "Wird in der Modellauswahl angezeigt. Klicke auf das Symbol, um ein eigenes Logo hochzuladen (PNG, JPEG, GIF, WebP oder ICO, max. 2 MB).",
  "API key or token (optional)": "API-Schlüssel oder Token (optional)",
  "Leave empty to keep the stored key.":
    "Leer lassen, um den gespeicherten Schlüssel zu behalten.",
  "Stored encrypted; it is never shown again.":
    "Wird verschlüsselt gespeichert und nie wieder angezeigt.",
  "Leave empty for local runtimes without authentication.":
    "Für lokale Laufzeiten ohne Anmeldung leer lassen.",
  "Create an API key": "API-Schlüssel erstellen",
  "Who can use it?": "Wer darf ihn nutzen?",
  "A personal endpoint for your own chats.":
    "Ein persönlicher Endpunkt für deine eigenen Chats.",
  "Everyone in this workspace can use it.":
    "Alle in diesem Workspace können ihn nutzen.",
  "This cannot be changed after the endpoint is created.":
    "Das lässt sich nach dem Anlegen nicht mehr ändern.",
  "GPT models, images, transcription and speech through the OpenAI API.":
    "GPT-Modelle, Bilder, Transkription und Sprachausgabe über die OpenAI-API.",
  "Gemini models through the Google AI API.":
    "Gemini-Modelle über die Google-AI-API.",
  "Claude models through the Anthropic API.":
    "Claude-Modelle über die Anthropic-API.",
  "Models running locally in Ollama, including embeddings.":
    "Lokal in Ollama laufende Modelle, auch für Embeddings.",
  "A local response stream for exploring the UI.":
    "Ein lokaler Antwort-Stream zum Ausprobieren der Oberfläche.",
  "Pyannote (self-hosted)": "Pyannote (selbst gehostet)",
  "Test now": "Jetzt testen",
  "Signed in as {email}": "Angemeldet als {email}",
  "Signed in with ChatGPT": "Mit ChatGPT angemeldet",
  "Connected to ChatGPT": "Mit ChatGPT verbunden",
  "Connect your ChatGPT account": "ChatGPT-Konto verbinden",
  "Save the endpoint to keep this sign-in.":
    "Speichere den Endpunkt, um die Anmeldung zu übernehmen.",
  "Sign in again only to switch accounts or renew it.":
    "Nur erneut anmelden, um das Konto zu wechseln oder die Anmeldung zu erneuern.",
  "Uses your plan instead of an API key.":
    "Nutzt dein Abo statt eines API-Schlüssels.",
  "Sign in again": "Erneut anmelden",
  "The tab then says the connection was refused. That is fine: OpenAI may only send the sign-in back to 127.0.0.1, where nothing runs, but the code JustAI needs is in that page's address.":
    "Danach meldet der Tab, dass die Verbindung abgelehnt wurde. Das passt so: OpenAI darf die Anmeldung nur an 127.0.0.1 zurückschicken, wo nichts läuft – der Code, den JustAI braucht, steht aber in der Adresse dieser Seite.",
  "Copy the complete address from the address bar of that tab and paste it here:":
    "Kopiere die komplette Adresse aus der Adresszeile dieses Tabs und füge sie hier ein:",
  "This is not the right address. It starts with http://127.0.0.1:1455/auth/callback and contains code= and state=.":
    "Das ist nicht die richtige Adresse. Sie beginnt mit http://127.0.0.1:1455/auth/callback und enthält code= und state=.",
  "No address bar in that window? Copy the sign-in link, open it in a normal browser tab and continue there.":
    "Keine Adresszeile in dem Fenster? Kopiere den Anmeldelink, öffne ihn in einem normalen Browser-Tab und mach dort weiter.",
  "Copy sign-in link": "Anmeldelink kopieren",
  "7 days": "7 Tage",
  "30 days": "30 Tage",
  "Limit reached": "Limit erreicht",
  "Usage limit reached {time}.": "Nutzungslimit erreicht am {time}.",
  "OpenAI does not say when it resets; the marker clears after the next request that goes through.":
    "OpenAI verrät nicht, wann es zurückgesetzt wird; die Markierung verschwindet nach der nächsten erfolgreichen Anfrage.",
  "Usage in ChatGPT": "Nutzung in ChatGPT",
  "Tokens JustAI used of your plan":
    "Von JustAI verbrauchte Tokens deines Abos",
  "{input} in ({cached} cached) · {output} out · {requests} requests":
    "{input} Eingabe ({cached} aus dem Cache) · {output} Ausgabe · {requests} Anfragen",
  "{count} req.": "{count} Anfr.",
  "Copying failed. Use “Open again” and copy the link there.":
    "Kopieren fehlgeschlagen. Nutze „Erneut öffnen“ und kopiere den Link dort.",
  "JustAI renews it at once and manages it from then on; stop using it in the other app.":
    "JustAI erneuert sie sofort und verwaltet sie ab dann selbst – nutze sie nicht mehr in der anderen App.",
  Import: "Importieren",
  "Your own ChatGPT plan instead of an API key: chat, images and tools, only for you.":
    "Dein eigenes ChatGPT-Abo statt eines API-Schlüssels: Chat, Bilder und Tools – nur für dich.",
  "How the endpoint is called in JustAI.": "Wie der Endpunkt in JustAI heißt.",
  "How JustAI reaches the service.": "Wie JustAI den Dienst erreicht.",
  "Click the icon to use your own logo.":
    "Klicke auf das Symbol, um ein eigenes Logo zu verwenden.",
  "Available across the platform.": "Auf der ganzen Plattform verfügbar.",
  "No model chosen yet": "Noch kein Modell gewählt",
  "Pick the model below, then save.":
    "Wähle unten das Modell und speichere dann.",
  Monitoring: "Überwachung",
  "People & access": "Personen & Zugriff",
  "AI & integrations": "KI & Integrationen",
  "AI & tools": "KI & Tools",
  "Platform activity, alerts, and inventory at a glance.":
    "Plattformaktivität, Warnungen und Bestand auf einen Blick.",
  "Status of the database, providers, MCP servers, and agents.":
    "Zustand von Datenbank, Anbietern, MCP-Servern und Agenten.",
  "Requests, usage, and reliability across all workspaces.":
    "Anfragen, Nutzung und Zuverlässigkeit über alle Workspaces.",
  "Who changed what, and when.": "Wer hat was wann geändert.",
  "Find people, change their roles, and suspend accounts.":
    "Personen finden, Rollen ändern und Konten sperren.",
  "Every workspace on the platform and its members.":
    "Alle Workspaces der Plattform und ihre Mitglieder.",
  "Sign-in methods and single sign-on providers.":
    "Anmeldemethoden und Single-Sign-on-Anbieter.",
  "Model providers available to every workspace.":
    "Modellanbieter, die allen Workspaces zur Verfügung stehen.",
  "Tool servers available to every workspace.":
    "Tool-Server, die allen Workspaces zur Verfügung stehen.",
  "Turn features on or off and manage maintenance mode.":
    "Funktionen ein- und ausschalten und den Wartungsmodus verwalten.",
  "Outgoing mail server for invitations and notifications.":
    "Ausgangsserver für Einladungen und Benachrichtigungen.",
  "Messages shown to people across the platform.":
    "Hinweise, die auf der ganzen Plattform angezeigt werden.",
  "Export and restore platform data.":
    "Plattformdaten exportieren und wiederherstellen.",
  Chart: "Diagramm",
  "Week of {value0}": "Woche ab {value0}",
  pp: "Pp.",
  "Compared with the first half of the period":
    "Verglichen mit der ersten Hälfte des Zeitraums",
  "Database unavailable": "Datenbank nicht erreichbar",
  "The platform cannot confirm database connectivity.":
    "Die Plattform kann die Datenbankverbindung nicht bestätigen.",
  "RAG worker is offline": "RAG-Worker ist offline",
  "Knowledge indexing and retrieval jobs may be delayed.":
    "Indexierung und Abruf von Wissen können sich verzögern.",
  "Transcription worker is offline": "Transkriptions-Worker ist offline",
  "Live and video transcription processing may be unavailable.":
    "Live- und Video-Transkription sind möglicherweise nicht verfügbar.",
  "Agent worker is offline": "Agenten-Worker ist offline",
  "Scheduled workflows and queued agent runs may be delayed.":
    "Geplante Workflows und wartende Agentenläufe können sich verzögern.",
  "Transcription capacity is saturated":
    "Transkriptionskapazität ist ausgelastet",
  "All video worker slots are occupied; new videos are waiting in the queue.":
    "Alle Video-Worker sind belegt; neue Videos warten in der Warteschlange.",
  "No enabled model endpoints": "Keine aktiven Modell-Endpunkte",
  "New AI requests have no enabled provider available for routing.":
    "Für neue KI-Anfragen steht kein aktiver Anbieter zur Verfügung.",
  "Provider failures detected": "Anbieterfehler erkannt",
  "One or more model requests failed in the last hour.":
    "In der letzten Stunde sind Modellanfragen fehlgeschlagen.",
  "MCP failures detected": "MCP-Fehler erkannt",
  "One or more configured MCP servers reported a recent error.":
    "Mindestens ein MCP-Server hat kürzlich einen Fehler gemeldet.",
  "AI chat is disabled": "KI-Chat ist deaktiviert",
  "Model requests are currently blocked by platform controls.":
    "Modellanfragen sind derzeit über die Plattformsteuerung gesperrt.",
  "Login is disabled": "Anmeldung ist deaktiviert",
  "Existing sessions may continue, but new sign-ins are blocked.":
    "Bestehende Sitzungen laufen weiter, neue Anmeldungen sind gesperrt.",
  "System status": "Systemstatus",
  Services: "Dienste",
  "{count} failure in the last hour": "{count} Fehler in der letzten Stunde",
  "{count} failures in the last hour": "{count} Fehler in der letzten Stunde",
  "{count} failure": "{count} Fehler",
  "{count} failures": "{count} Fehler",
  "{count} active runs": "{count} aktive Ausführungen",
  "{count} pending approvals": "{count} offene Freigaben",
  "Background workers": "Hintergrund-Worker",
  "Jobs that keep retrieval, transcription and agents moving.":
    "Aufgaben für Suche, Transkription und Agenten.",
  "{count} instance": "{count} Instanz",
  "{count} instances": "{count} Instanzen",
  "last heartbeat {value0}": "letzter Heartbeat {value0}",
  "Agent unavailable": "Agent nicht verfügbar",
  Approve: "Freigeben",
  Delegation: "Delegation",
  "Delete task": "Aufgabe löschen",
  "Delete this task?": "Diese Aufgabe löschen?",
  "Every recorded event of this run, for troubleshooting and audit.":
    "Alle aufgezeichneten Ereignisse dieses Laufs, für Fehlersuche und Nachvollziehbarkeit.",
  "Expires {value0}": "Läuft ab {value0}",
  "Filter tasks": "Aufgaben filtern",
  "Load older tasks": "Ältere Aufgaben laden",
  "Loading task…": "Aufgabe wird geladen…",
  "No tasks match this view.": "Keine Aufgaben in dieser Ansicht.",
  "No tasks yet": "Noch keine Aufgaben",
  "Nothing runs until you approve.":
    "Nichts wird ausgeführt, bevor du freigibst.",
  "Run a routine or delegate from chat and its progress will appear here.":
    "Starte eine Routine oder delegiere aus dem Chat, dann erscheint der Fortschritt hier.",
  "Run a tool": "Tool ausführen",
  "Run tool {value0}": "Tool {value0} ausführen",
  "Search tasks": "Aufgaben durchsuchen",
  "Search tasks…": "Aufgaben durchsuchen…",
  "Start agent step": "Agent-Schritt starten",
  Steps: "Schritte",
  "Steps, approvals and the result of this task.":
    "Schritte, Freigaben und Ergebnis dieser Aufgabe.",
  "Task details": "Aufgabendetails",
  "Task pagination": "Seiten der Aufgabenliste",
  "The result will appear here when the run completes.":
    "Das Ergebnis erscheint hier, sobald der Lauf fertig ist.",
  "Waiting for you": "Wartet auf dich",
  "attempt {value0}": "Versuch {value0}",
  "{value0} of {value1} done": "{value0} von {value1} fertig",
  "{value0} tool calls": "{value0} Tool-Aufrufe",
  "{value0} · {value1} tool calls": "{value0} · {value1} Tool-Aufrufe",
  "Loading approvals…": "Freigaben werden geladen…",
  Move: "Wechseln",
  "No decisions yet.": "Noch keine Entscheidungen.",
  "Nothing waiting for you": "Nichts wartet auf dich",
  "Open task": "Aufgabe öffnen",
  Resolved: "Erledigt",
  "When an agent needs your OK before it acts, the request appears here.":
    "Wenn ein Agent vor einer Aktion dein OK braucht, erscheint die Anfrage hier.",
  "{value0} pending": "{value0} offen",
  "Run again": "Erneut ausführen",
  "{value0} events": "{value0} Ereignisse",
  "{value0} of {value1} on schedule":
    "{value0} von {value1} nach Zeitplan aktiv",
  "Workflows you start yourself or on a schedule.":
    "Workflows, die du selbst oder nach Zeitplan startest.",
  "Search routines": "Routinen durchsuchen",
  "Search routines…": "Routinen durchsuchen…",
  "New routine": "Neue Routine",
  "No routines yet. Create one, or start from a template below.":
    "Noch keine Routinen. Lege eine an oder starte unten mit einer Vorlage.",
  "No routines match your search.": "Keine Routine passt zu deiner Suche.",
  "Next run {value0}": "Nächster Lauf {value0}",
  "1 step": "1 Schritt",
  "Run {value0} on schedule": "{value0} nach Zeitplan ausführen",
  "Last run {value0}": "Letzter Lauf {value0}",
  "Not run yet": "Noch nicht ausgeführt",
  "Recent runs": "Letzte Läufe",
  "Routine could not be resumed": "Routine konnte nicht fortgesetzt werden",
  "Routine could not be paused": "Routine konnte nicht pausiert werden",
  "The schedule could not be changed.":
    "Der Zeitplan konnte nicht geändert werden.",
  "All changes saved": "Alle Änderungen gespeichert",
  "Answers every request to this agent":
    "Beantwortet jede Anfrage an diesen Agenten",
  "Leave empty to use the endpoint's default model":
    "Leer lassen, um das Standardmodell des Endpunkts zu nutzen",
  "Name and instructions are required.":
    "Name und Anweisungen sind erforderlich.",
  "New agent": "Neuer Agent",
  "Run test": "Test starten",
  "Save version": "Version speichern",
  "Selected endpoint": "Ausgewählter Endpunkt",
  "Tests use the saved version. Save to test your changes.":
    "Tests nutzen die gespeicherte Version. Speichere, um deine Änderungen zu testen.",
  "Tests version {value0}. Tools that change data still ask first.":
    "Testet Version {value0}. Tools, die Daten ändern, fragen weiterhin vorher nach.",
  "The run appears here, step by step, as soon as it starts.":
    "Der Lauf erscheint hier Schritt für Schritt, sobald er startet.",
  "Try it on a task": "An einer Aufgabe ausprobieren",
  "Unsaved changes": "Ungespeicherte Änderungen",
  "What should {value0} do?": "Was soll {value0} tun?",
  "Who can use and run this agent":
    "Wer diesen Agenten nutzen und ausführen darf",
  "{value0} of {value1} on": "{value0} von {value1} an",
  "Test run could not be started": "Testlauf konnte nicht gestartet werden",
  "The test run could not be started.":
    "Der Testlauf konnte nicht gestartet werden.",
  "Test run could not be updated": "Testlauf konnte nicht aktualisiert werden",
  "The test run could not be updated.":
    "Der Testlauf konnte nicht aktualisiert werden.",
  Research: "Recherche",
  Writing: "Schreiben",
  "Research assistant": "Rechercheassistent",
  "Investigates a question in your workspace and answers with sources.":
    "Recherchiert eine Frage in deinem Workspace und antwortet mit Quellen.",
  "Data analyst": "Datenanalyst",
  "Reads tables and exports, explains trends and outliers.":
    "Liest Tabellen und Exporte, erklärt Trends und Ausreißer.",
  "Meeting summarizer": "Meeting-Zusammenfasser",
  "Turns a transcript into decisions, owners and next steps.":
    "Macht aus einem Transkript Entscheidungen, Zuständige und nächste Schritte.",
  "Meeting prep": "Meeting-Vorbereitung",
  "Briefs you on a topic and its history before a meeting.":
    "Bereitet dich vor einem Meeting auf ein Thema und seine Vorgeschichte vor.",
  Editor: "Lektor",
  "Tightens drafts for clarity and tone without changing facts.":
    "Schärft Entwürfe in Klarheit und Ton, ohne Fakten zu ändern.",
  Translator: "Übersetzer",
  "Translates between German and English and keeps the formatting.":
    "Übersetzt zwischen Deutsch und Englisch und behält die Formatierung bei.",
  "Request triage": "Anfragen-Triage",
  "Sorts incoming requests and drafts a first reply.":
    "Sortiert eingehende Anfragen und entwirft eine erste Antwort.",
  "Status reporter": "Statusbericht",
  "Writes a weekly status update from notes and transcripts.":
    "Schreibt aus Notizen und Transkripten ein wöchentliches Status-Update.",
  "Agent templates": "Agenten-Vorlagen",
  "Routine templates": "Routinen-Vorlagen",
  "Ready-made agents to start from. Adjust them before saving.":
    "Fertige Agenten als Ausgangspunkt. Passe sie vor dem Speichern an.",
  "Ready-made routines. Pick agents and a schedule, then save.":
    "Fertige Routinen. Wähle Agenten und einen Zeitplan, dann speichern.",
  "No templates match your search.": "Keine Vorlage passt zu deiner Suche.",
  "Meeting action plan": "Maßnahmenplan aus Meetings",
  "Not saved yet": "Noch nicht gespeichert",
  "Describe a task": "Aufgabe beschreiben",
  "Describe a task…": "Beschreibe eine Aufgabe…",
  "Task could not be started": "Aufgabe konnte nicht gestartet werden",
  "The task could not be started.":
    "Die Aufgabe konnte nicht gestartet werden.",
  "{value0} steps in parallel": "{value0} Schritte parallel",
  "{value0} of {value1} returned": "{value0} von {value1} zurück",
  "{value0} tools": "{value0} Tools",
  "Personal server: only for private agents":
    "Persönlicher Server: nur für private Agenten",
  "The agent can use these tools in tasks, tests, delegations and routines. Anything that changes data waits for your approval first.":
    "Der Agent kann diese Tools in Aufgaben, Tests, Delegationen und Routinen nutzen. Alles, was Daten verändert, wartet vorher auf deine Freigabe.",
  "Connect an MCP server in the settings to give agents tools.":
    "Verbinde in den Einstellungen einen MCP-Server, um Agenten Tools zu geben.",
  "Create a bot with @BotFather and copy its token. Send your bot a message, then open https://api.telegram.org/bot<token>/getUpdates and copy chat.id. For a group or channel, add the bot there first.":
    "Lege mit @BotFather einen Bot an und kopiere seinen Token. Schreib deinem Bot eine Nachricht, öffne dann https://api.telegram.org/bot<token>/getUpdates und kopiere chat.id. Für eine Gruppe oder einen Kanal füge den Bot dort zuerst hinzu.",
  "Bot token": "Bot-Token",
  "Chat ID": "Chat-ID",
  "Stored encrypted and never shown again.":
    "Wird verschlüsselt gespeichert und nicht wieder angezeigt.",
  "e.g. 123456789 or @mychannel": "z. B. 123456789 oder @meinkanal",
  Help: "Hilfe",
  "Help for this page": "Hilfe zu dieser Seite",
  "Guides for everything you can do in JustAI, for your role.":
    "Anleitungen zu allem, was du in JustAI tun kannst – passend zu deiner Rolle.",
  "All help topics": "Alle Hilfethemen",
  "Search help": "Hilfe durchsuchen",
  "Search help, e.g. Git, tokens or speakers":
    "Hilfe durchsuchen, z. B. Git, Token oder Sprecher",
  "No help topic matches “{value0}”.": "Kein Hilfethema passt zu „{value0}“.",
  "{value0} matching help topics": "{value0} passende Hilfethemen",
  "Searching…": "Wird gesucht…",
  "Help topics": "Hilfethemen",
  "More help topics": "Weitere Hilfethemen",
  "This help topic is not available for your role.":
    "Dieses Hilfethema ist für deine Rolle nicht verfügbar.",
  "This help topic does not exist.": "Dieses Hilfethema gibt es nicht.",
  "This help topic could not be loaded.":
    "Dieses Hilfethema konnte nicht geladen werden.",
  "On this page": "Auf dieser Seite",
  "Help topic": "Hilfethema",
  "Using JustAI": "JustAI nutzen",
  "Chat, Git, transcription, the Bundestag, storage and agents.":
    "Chat, Git, Transkription, Bundestag, Speicher und Agenten.",
  "Managing a workspace": "Einen Workspace verwalten",
  "Members, AI models, tools, defaults and limits.":
    "Mitglieder, KI-Modelle, Tools, Standards und Limits.",
  "Running the platform": "Die Plattform betreiben",
  "Users, sign-in, platform controls, monitoring and backup.":
    "Benutzer, Anmeldung, Plattformsteuerung, Überwachung und Backup.",
  "Getting started": "Erste Schritte",
  "Signing in, navigation, workspaces and roles.":
    "Anmelden, Navigation, Workspaces und Rollen.",
  "Record sittings, capture selected topics, find past debates and subscribe to topics.":
    "Sitzungen aufzeichnen, ausgewählte Themen mitschneiden, vergangene Debatten finden und Themen abonnieren.",
  "Microphone, browser tab, livestream or meeting bot.":
    "Mikrofon, Browser-Tab, Livestream oder Meeting-Bot.",
  "Upload recordings and have them transcribed.":
    "Aufnahmen hochladen und transkribieren lassen.",
  "Working with transcripts": "Mit Transkripten arbeiten",
  "Speakers, summaries, asking the AI, sharing and exporting.":
    "Sprecher, Zusammenfassungen, KI-Fragen, Teilen und Exportieren.",
  "Models, attachments, tools, web search, image studio and voice.":
    "Modelle, Anhänge, Tools, Websuche, Bildstudio und Spracheingabe.",
  "Storage, knowledge and templates": "Speicher, Wissen und Vorlagen",
  "Store files, cite them in the chat and fill document templates.":
    "Dateien ablegen, im Chat zitieren und Dokumentvorlagen ausfüllen.",
  "Tasks, approvals and routines.": "Aufgaben, Freigaben und Routinen.",
  "Profile, notifications and privacy":
    "Profil, Benachrichtigungen und Datenschutz",
  "Notifications, devices, retention and data export.":
    "Benachrichtigungen, Geräte, Aufbewahrung und Datenexport.",
  "Overview for workspace owners": "Überblick für Workspace-Inhaber",
  "Owner and admin rights, and a checklist for a new workspace.":
    "Rechte von Inhabern und Administratoren und eine Checkliste für neue Workspaces.",
  "Workspace and members": "Workspace und Mitglieder",
  "Create and name workspaces, add members and assign roles.":
    "Workspaces anlegen und benennen, Mitglieder hinzufügen und Rollen vergeben.",
  "AI models and tools": "KI-Modelle und Tools",
  "Endpoints, MCP servers and shared Git repositories for the workspace.":
    "Endpunkte, MCP-Server und geteilte Git-Repositorys für den Workspace.",
  "Connect GitHub or GitLab and ask the chat about repositories, issues, pull requests and code.":
    "GitHub oder GitLab verbinden und den Chat zu Repositorys, Issues, Pull Requests und Code befragen.",
  "Defaults, usage and limits": "Standards, Nutzung und Limits",
  "Chat defaults, analytics and monthly token limits.":
    "Chat-Standards, Analysen und monatliche Token-Limits.",
  "Data and lifecycle": "Daten und Lebenszyklus",
  "Retention, archiving, transferring and deleting.":
    "Aufbewahrung, Archivieren, Übertragen und Löschen.",
  "Overview for platform admins": "Überblick für die Plattformverwaltung",
  "Structure of the platform admin, roles and a checklist.":
    "Aufbau der Plattformverwaltung, Rollen und eine Checkliste.",
  "Users and workspaces": "Benutzer und Workspaces",
  "Accounts, platform admins, sessions and workspaces.":
    "Konten, Plattformadministratoren, Sitzungen und Workspaces.",
  "Sign-in and e-mail": "Anmeldung und E-Mail",
  "Password sign-in, OIDC single sign-on and SMTP.":
    "Passwortanmeldung, OIDC-Single-Sign-on und SMTP.",
  "Features, optional modules, maintenance mode and announcements.":
    "Funktionen, optionale Module, Wartungsmodus und Ankündigungen.",
  "AI models and integrations": "KI-Modelle und Integrationen",
  "Global endpoints, global MCP servers and platform defaults.":
    "Globale Endpunkte, globale MCP-Server und Plattform-Standards.",
  "Running transcription": "Transkription betreiben",
  "Endpoints, workers, Bundestag streams and troubleshooting.":
    "Endpunkte, Worker, Bundestag-Streams und Fehlersuche.",
  "Monitoring and backup": "Überwachung und Backup",
  "Health, analytics, audit, backup and restore.":
    "Zustand, Analysen, Prüfprotokoll, Backup und Wiederherstellung.",
  API: "API",
  Example: "Beispiel",
  "No expiry": "Kein Ablauf",
  "90 days": "90 Tage",
  "1 year": "1 Jahr",
  "API access": "API-Zugang",
  "Let people create personal API tokens and use the OpenAI-compatible API from scripts and tools. Requests count toward their usage limits. Turning this off stops all tokens without deleting them.":
    "Erlaubt persönliche API-Tokens und die OpenAI-kompatible API für Skripte und Tools. Anfragen zählen zu den Nutzungslimits. Ausschalten stoppt alle Tokens, ohne sie zu löschen.",
  "Copying failed. Select the text and copy it manually.":
    "Kopieren fehlgeschlagen. Markiere den Text und kopiere ihn von Hand.",
  "API tokens could not be loaded.": "API-Tokens konnten nicht geladen werden.",
  "The API token could not be created.":
    "Das API-Token konnte nicht erstellt werden.",
  "API token revoked.": "API-Token widerrufen.",
  "The API token could not be revoked.":
    "Das API-Token konnte nicht widerrufen werden.",
  "API access is not enabled on this platform. A platform administrator can turn it on under Platform admin → Controls.":
    "Der API-Zugang ist auf dieser Plattform nicht aktiviert. Ein Plattform-Admin kann ihn unter Plattform-Admin → Steuerung einschalten.",
  "OpenAI-compatible API": "OpenAI-kompatible API",
  "Use JustAI from scripts, IDE plugins and tools such as n8n that speak the OpenAI API. Requests run as you, use your workspace's models and count toward your usage.":
    "Nutze JustAI aus Skripten, IDE-Plugins und Tools wie n8n, die die OpenAI-API sprechen. Anfragen laufen unter deinem Konto, nutzen die Modelle deines Workspaces und zählen zu deiner Nutzung.",
  "Copy base URL": "Basis-URL kopieren",
  "Copy example": "Beispiel kopieren",
  "Use the model “default” for your workspace's default model, or pick one from GET /models. Tool calling is not available through the API.":
    "Mit dem Modell „default“ nutzt du das Standardmodell deines Workspaces, alle anderen findest du über GET /models. Tool-Aufrufe sind über die API nicht verfügbar.",
  "API tokens": "API-Tokens",
  "A token works like your password for the API. Each token belongs to one workspace.":
    "Ein Token wirkt für die API wie dein Passwort. Jedes Token gehört zu genau einem Workspace.",
  "You have no API tokens yet.": "Du hast noch keine API-Tokens.",
  "Last used {value0}": "Zuletzt genutzt am {value0}",
  "Never used": "Noch nie genutzt",
  "Create token": "Token erstellen",
  "Copy your API token": "API-Token kopieren",
  "This is the only time the token is shown. Store it somewhere safe, such as a password manager or your tool's credential store.":
    "Das Token wird nur jetzt angezeigt. Bewahre es sicher auf, etwa in einem Passwort-Manager oder im Zugangsdaten-Speicher deines Tools.",
  "Copy token": "Token kopieren",
  "Create API token": "API-Token erstellen",
  "The token can use the models of {value0}.":
    "Das Token kann die Modelle von {value0} nutzen.",
  "For example n8n or VS Code": "Zum Beispiel n8n oder VS Code",
  "Expires after": "Läuft ab nach",
  "Tools that use “{value0}” lose access immediately. This cannot be undone.":
    "Tools, die „{value0}“ nutzen, verlieren sofort den Zugriff. Das lässt sich nicht rückgängig machen.",
  "Revoke API token?": "API-Token widerrufen?",
  "Personal API tokens and the OpenAI-compatible API.":
    "Persönliche API-Tokens und die OpenAI-kompatible API.",
  "Every active session for {value0} will need to sign in again, and their API tokens stop working.":
    "Alle aktiven Sitzungen von {value0} müssen sich neu anmelden, und die API-Tokens hören auf zu funktionieren.",
  "No requests in the last 30 days": "Keine Anfragen in den letzten 30 Tagen",
  "{value0} requests": "{value0} Anfragen",
  "{value0} tokens": "{value0} Tokens",
  "{value0} errors": "{value0} Fehler",
  "(30 days)": "(30 Tage)",
  Tokens: "Tokens",
  "{value0}% of requests": "{value0} % der Anfragen",
  "No model requests yet.": "Noch keine Modellanfragen.",
  Clients: "Clients",
  "Addresses and programs that used the token":
    "Adressen und Programme, die das Token genutzt haben",
  "The token has not been used yet.": "Das Token wurde noch nicht genutzt.",
  "Unknown address": "Unbekannte Adresse",
  "last {value0}": "zuletzt {value0}",
  "Usage log": "Nutzungsprotokoll",
  "Every request with this token, including refused ones. Kept for {value0} days.":
    "Jede Anfrage mit diesem Token, auch abgelehnte. Wird {value0} Tage aufbewahrt.",
  "No requests recorded.": "Keine Anfragen protokolliert.",
  Request: "Anfrage",
  stream: "Stream",
  "Load older requests": "Ältere Anfragen laden",
  History: "Verlauf",
  "When the token was created and revoked, and by whom":
    "Wann das Token erstellt und widerrufen wurde und von wem",
  "by the owner": "durch den Inhaber",
  "by {value0} (platform admin)": "durch {value0} (Plattform-Admin)",
  "an administrator": "einen Admin",
  "Unknown client": "Unbekannter Client",
  "Revoked by an administrator": "Von einem Admin widerrufen",
  "Revoked {value0}": "Widerrufen am {value0}",
  "Revoked tokens ({value0})": "Widerrufene Tokens ({value0})",
  "API access is turned off under Platform controls. Tokens are kept but cannot be used, and nobody can create new ones.":
    "Der API-Zugang ist unter Plattformsteuerung ausgeschaltet. Tokens bleiben erhalten, funktionieren aber nicht, und niemand kann neue erstellen.",
  "{value0} people": "{value0} Personen",
  "Active tokens": "Aktive Tokens",
  "Personal tokens for the OpenAI-compatible API, with their owner, workspace and usage.":
    "Persönliche Tokens für die OpenAI-kompatible API mit Inhaber, Workspace und Nutzung.",
  "Search API tokens": "API-Tokens durchsuchen",
  "Search by token, person or workspace…":
    "Nach Token, Person oder Workspace suchen…",
  "No API tokens found.": "Keine API-Tokens gefunden.",
  "“{value0}” of {value1} stops working immediately. The owner sees that an administrator revoked it.":
    "„{value0}“ von {value1} funktioniert sofort nicht mehr. Der Inhaber sieht, dass ein Admin es widerrufen hat.",
  "Personal API tokens, their usage, and revoking them.":
    "Persönliche API-Tokens, ihre Nutzung und Widerruf.",
  "What's new": "Neuigkeiten",
  "What's new, {value0} unread": "Neuigkeiten, {value0} ungelesen",
  "New features and improvements in JustAI.":
    "Neue Funktionen und Verbesserungen in JustAI.",
  "Nothing new right now.": "Gerade gibt es nichts Neues.",
  "For administrators": "Für Administratoren",
  "Use JustAI from your own tools": "JustAI aus eigenen Tools nutzen",
  "Create a personal API token in your profile and connect scripts, n8n or any OpenAI-compatible app to the AI models of your workspace. You can see each token's usage there too.":
    "Erstelle in deinem Profil ein persönliches API-Token und verbinde Skripte, n8n oder jede OpenAI-kompatible App mit den KI-Modellen deines Workspaces. Dort siehst du auch, wie jedes Token genutzt wird.",
  "Create an API token": "API-Token erstellen",
  "API access for your platform": "API-Zugang für deine Plattform",
  "Users can connect their own tools through an OpenAI-compatible API with personal tokens. It is off until you turn on API access in the platform controls; afterwards you can see and revoke every token under API tokens.":
    "Nutzer können eigene Tools über eine OpenAI-kompatible API mit persönlichen Tokens anbinden. Sie ist aus, bis du den API-Zugang unter Plattformsteuerung einschaltest; danach siehst du unter API-Tokens jedes Token und kannst es widerrufen.",
  "Open platform controls": "Plattformsteuerung öffnen",
  "Help inside JustAI": "Hilfe direkt in JustAI",
  "Guides for everything you can do, for your role, are now in the left bar under Help. On many pages, the question mark at the top right opens the matching article.":
    "Anleitungen zu allem, was du in JustAI tun kannst – passend zu deiner Rolle – findest du jetzt in der linken Leiste unter Hilfe. Auf vielen Seiten führt dich das Fragezeichen oben rechts direkt zum passenden Artikel.",
  "Open help": "Hilfe öffnen",
  New: "Neu",
  Git: "Git",
  "Connect GitHub or GitLab, including a self-hosted GitLab, and ask the chat about your repositories, issues, pull requests, commits and code. The chat only reads, unless you allow changes for an account.":
    "Verbinde GitHub oder GitLab – auch ein selbst gehostetes GitLab – und frag den Chat nach deinen Repositorys, Issues, Pull Requests, Commits und deinem Code. Der Chat liest nur, außer du erlaubst Änderungen für ein Konto.",
  "The token is checked with the host and stored encrypted. The chat only reads, unless you allow changes below.":
    "Das Token wird beim Anbieter geprüft und verschlüsselt gespeichert. Der Chat liest nur, außer du erlaubst unten Änderungen.",
  "Allow changes": "Änderungen erlauben",
  "The chat may create and update issues, comment, create branches, commit files and open pull or merge requests. You approve every change in the chat first. It never merges, deletes or commits to the default branch.":
    "Der Chat darf Issues anlegen und bearbeiten, kommentieren, Branches anlegen, Dateien committen und Pull bzw. Merge Requests öffnen. Jede Änderung gibst du vorher im Chat frei. Er mergt, löscht und committet nie auf den Standard-Branch.",
  "The token needs read and write access to Contents, Issues and Pull requests.":
    "Das Token braucht Lese- und Schreibzugriff auf Contents, Issues und Pull requests.",
  "The token needs the api scope and at least the Developer role.":
    "Das Token braucht den Bereich api und mindestens die Rolle Developer.",
  "Shared connections only read. Members make changes with their own Git account.":
    "Geteilte Verbindungen lesen nur. Mitglieder ändern etwas mit ihrem eigenen Git-Konto.",
  "Changes allowed": "Änderungen erlaubt",
  "List Git repositories": "Git-Repositorys auflisten",
  "Search issues and pull requests": "Issues und Pull Requests suchen",
  "Read issue or pull request": "Issue oder Pull Request lesen",
  "List commits": "Commits auflisten",
  "Read commit": "Commit lesen",
  "Read repository file": "Datei im Repository lesen",
  "Search code": "Code durchsuchen",
  "Create issue": "Issue anlegen",
  "Comment on issue or pull request": "Issue oder Pull Request kommentieren",
  "Update issue or pull request": "Issue oder Pull Request ändern",
  "Create branch": "Branch anlegen",
  "Commit files": "Dateien committen",
  "Open pull or merge request": "Pull bzw. Merge Request öffnen",
  "Link issues": "Issues verknüpfen",
  "Your Git repositories in the chat": "Deine Git-Repositorys im Chat",
  "Connect GitHub or GitLab": "GitHub oder GitLab verbinden",
  "Connect GitHub or GitLab, including your own GitLab, and ask the chat about issues, merge requests, commits and code. Type @ to pick a repository. If you allow it, the chat can also create issues, comment, commit to a new branch and open merge requests, each after your approval.":
    "Verbinde GitHub oder GitLab – auch dein eigenes GitLab – und frag den Chat nach Issues, Merge Requests, Commits und Code. Mit @ wählst du ein Repository aus. Wenn du es erlaubst, kann der Chat auch Issues anlegen, kommentieren, auf einen neuen Branch committen und Merge Requests öffnen – jeweils nach deiner Freigabe.",
  "No Git account is connected yet.": "Noch kein Git-Konto verbunden.",
  "Connect account": "Konto verbinden",
  "Connect a Git account": "Git-Konto verbinden",
  "GitLab address": "GitLab-Adresse",
  "Leave empty for gitlab.com. For your own GitLab enter its https address.":
    "Für gitlab.com leer lassen. Für dein eigenes GitLab die https-Adresse eintragen.",
  "Access token": "Zugriffstoken",
  "Create a fine-grained token under GitHub → Settings → Developer settings with read-only access to Contents, Issues, Pull requests and Metadata for the repositories you want to use.":
    "Erstelle unter GitHub → Settings → Developer settings ein Fine-grained Token mit Lesezugriff auf Contents, Issues, Pull requests und Metadata für die gewünschten Repositorys.",
  "Create a personal access token under GitLab → Preferences → Access tokens with the read_api scope.":
    "Erstelle unter GitLab → Einstellungen → Zugriffstokens ein persönliches Zugriffstoken mit dem Bereich read_api.",
  "Name (optional)": "Name (optional)",
  "For example Company GitLab": "Zum Beispiel Firmen-GitLab",
  Connect: "Verbinden",
  "Connected as {value0}.": "Verbunden als {value0}.",
  "Git connections could not be loaded.":
    "Die Git-Verbindungen konnten nicht geladen werden.",
  "The chat can no longer read “{value0}”. The token is deleted from JustAI; revoke it at the provider too if you no longer need it.":
    "Der Chat kann „{value0}“ dann nicht mehr lesen. Das Token wird aus JustAI gelöscht; widerrufe es auch beim Anbieter, wenn du es nicht mehr brauchst.",
  "+{value0} more": "+{value0} weitere",
  "Add a repository by name": "Repository per Name hinzufügen",
  "All repositories the token can see":
    "Alle Repositorys, die das Token sehen kann",
  "Edit Git connection": "Git-Verbindung bearbeiten",
  "Every member can then ask the chat about the repositories you choose here, and only about those. Members never see the token.":
    "Alle Mitglieder können den Chat dann zu den hier gewählten Repositorys befragen – und nur zu diesen. Das Token sehen Mitglieder nie.",
  "Filter repositories": "Repositorys filtern",
  "Git connection removed.": "Git-Verbindung entfernt.",
  "Git connection saved.": "Git-Verbindung gespeichert.",
  "Leave empty to keep the current token.":
    "Leer lassen, um das bisherige Token zu behalten.",
  "Load from token": "Aus Token laden",
  "New access token (optional)": "Neues Zugriffstoken (optional)",
  "No Git connection is shared with this workspace yet.":
    "Mit diesem Workspace ist noch keine Git-Verbindung geteilt.",
  "Nobody has used it yet.": "Noch niemand hat sie genutzt.",
  "Nobody in the workspace can read the repositories of “{value0}” through it any more. The token is deleted from JustAI; revoke it at the provider too if you no longer need it.":
    "Niemand im Workspace kann die Repositorys von „{value0}“ dann noch darüber lesen. Das Token wird aus JustAI gelöscht; widerrufe es auch beim Anbieter, wenn du es nicht mehr brauchst.",
  "Only the repositories selected here are shared, even if the token can see more.":
    "Geteilt werden nur die hier gewählten Repositorys, auch wenn das Token mehr sieht.",
  "Only use this token for selected repositories":
    "Token nur für ausgewählte Repositorys nutzen",
  "Remove Git connection?": "Git-Verbindung entfernen?",
  "Share a Git connection": "Git-Verbindung teilen",
  "Share connection": "Verbindung teilen",
  "Share read access to selected repositories with everyone in this workspace, for example with a project access token. The chat can only read the repositories listed on a connection, members never see the token, and every use is logged.":
    "Teile Lesezugriff auf ausgewählte Repositorys mit allen in diesem Workspace, zum Beispiel über ein Projekt-Zugriffstoken. Der Chat kann nur die Repositorys lesen, die an einer Verbindung eingetragen sind, Mitglieder sehen das Token nie, und jede Nutzung wird protokolliert.",
  "The chat can read every repository the token can see.":
    "Der Chat kann jedes Repository lesen, das das Token sehen kann.",
  "The token cannot see any repositories.":
    "Das Token sieht keine Repositorys.",
  "Usage of {value0}": "Nutzung von {value0}",
  "Use a fine-grained token limited to the repositories you share, with read-only access to Contents, Issues, Pull requests and Metadata.":
    "Nutze ein Fine-grained Token, das auf die geteilten Repositorys beschränkt ist, mit Lesezugriff auf Contents, Issues, Pull requests und Metadata.",
  "Use a project or group access token with the Reporter role and the read_api scope.":
    "Nutze ein Projekt- oder Gruppen-Zugriffstoken mit der Rolle Reporter und dem Bereich read_api.",
  "Who used this shared connection. Kept for {value0} days.":
    "Wer diese geteilte Verbindung genutzt hat. Wird {value0} Tage aufbewahrt.",
  "Workspace admins share these repositories with everyone in the workspace. You can use them in the chat without your own token.":
    "Workspace-Admins teilen diese Repositorys mit allen im Workspace. Du kannst sie im Chat ohne eigenes Token nutzen.",
  "owner/name or group/project": "owner/name oder group/project",
  "The Git connection could not be saved.":
    "Die Git-Verbindung konnte nicht gespeichert werden.",
  "The Git connection could not be removed.":
    "Die Git-Verbindung konnte nicht entfernt werden.",
  "The repositories could not be loaded.":
    "Die Repositorys konnten nicht geladen werden.",
  "Ask the chat about your repositories": "Frag den Chat zu deinen Repositorys",
  "Connect GitHub and GitLab for the chat":
    "GitHub und GitLab für den Chat verbinden",
  "Connect GitHub or GitLab…": "GitHub oder GitLab verbinden…",
  "Git repositories": "Git-Repositorys",
  "MCP servers and Git repositories that give the chat and assistants their tools.":
    "MCP-Server und Git-Repositorys, die Chat und Assistenten ihre Tools geben.",
  "My Git accounts": "Meine Git-Konten",
  "No Git connection is shared with this workspace yet. Workspace owners and admins can share one.":
    "Mit diesem Workspace ist noch keine Git-Verbindung geteilt. Owner und Admins des Workspaces können eine teilen.",
  "No MCP server or repository matches your search.":
    "Kein MCP-Server und kein Repository passt zu deiner Suche.",
  "Shared with the workspace": "Mit dem Workspace geteilt",
  "Tools & integrations": "Tools & Integrationen",
  "Tools and repositories": "Tools und Repositorys",
  "{value0} · shared by the workspace": "{value0} · vom Workspace geteilt",
  "Track {value0}": "Spur {value0}",
  "Raw transcript": "Rohtext",
  "Polished text": "Korrigierter Text",
  Audio: "Audio",
  "Transcribed text": "Transkribierter Text",
  "Transcript preview": "Transkript-Vorschau",
  "Speaker ?": "Sprecher ?",
  "Playback position": "Wiedergabeposition",
  "Add to favorites": "Als Favorit markieren",
  "Remove from favorites": "Aus Favoriten entfernen",
  "Playback speed": "Wiedergabegeschwindigkeit",
  "Every step has run. Skipped steps are marked; the transcript holds the results.":
    "Alle Schritte sind durchgelaufen. Übersprungene Schritte sind markiert, die Ergebnisse stehen im Transkript.",
  "Printed names in the video are matched to the voices.":
    "Eingeblendete Namen im Video werden den Stimmen zugeordnet.",
  "Read the speaker names shown on screen after speaker separation. Works for TV livestreams captured through a stream relay with images.":
    "Liest nach der Sprechertrennung die im Bild gezeigten Namen. Funktioniert bei TV-Livestreams, die über ein Stream-Relay mit Bildern aufgenommen werden.",
  "MCP servers, Git repositories and Mattermost that give the chat and assistants their tools.":
    "MCP-Server, Git-Repositorys und Mattermost, die Chat und Assistenten ihre Tools geben.",
  Mattermost: "Mattermost",
  "Let the chat post messages to Mattermost":
    "Den Chat Nachrichten an Mattermost senden lassen",
  "List Mattermost channels": "Mattermost-Kanäle auflisten",
  "Send Mattermost message": "Mattermost-Nachricht senden",
  "reply in thread": "Antwort im Thread",
  "My Mattermost accounts": "Meine Mattermost-Konten",
  "Connect Mattermost and ask the chat to post a message for you: to a channel, as a direct message or as a reply in a thread. You see every message and approve it in the chat before it is sent.":
    "Verbinde Mattermost und lass den Chat Nachrichten für dich posten: in einen Kanal, als Direktnachricht oder als Antwort in einem Thread. Du siehst jede Nachricht und gibst sie im Chat frei, bevor sie gesendet wird.",
  "No Mattermost account is connected yet.":
    "Noch kein Mattermost-Konto verbunden.",
  "Connect a Mattermost account": "Mattermost-Konto verbinden",
  "Edit Mattermost connection": "Mattermost-Verbindung bearbeiten",
  "The token is checked with the server and stored encrypted. The chat posts as this account, and only after you approve each message.":
    "Das Token wird beim Server geprüft und verschlüsselt gespeichert. Der Chat postet als dieses Konto – und erst, nachdem du jede Nachricht freigegeben hast.",
  "Server address": "Serveradresse",
  "Leave empty to keep the current token. A new token must belong to the same account.":
    "Leer lassen, um das bisherige Token zu behalten. Ein neues Token muss zum selben Konto gehören.",
  "Create a personal access token in Mattermost under Profile → Security → Personal access tokens, or use a bot account's token. If the option is missing, a system admin has to enable personal access tokens.":
    "Erstelle in Mattermost unter Profil → Sicherheit → Persönliche Zugriffstoken ein Token oder nutze das Token eines Bot-Kontos. Fehlt die Option, muss ein Systemadmin persönliche Zugriffstoken erst aktivieren.",
  "For example Team chat": "Zum Beispiel Team-Chat",
  "Mattermost connection saved.": "Mattermost-Verbindung gespeichert.",
  "Mattermost connection removed.": "Mattermost-Verbindung entfernt.",
  "Mattermost connections could not be loaded.":
    "Die Mattermost-Verbindungen konnten nicht geladen werden.",
  "The Mattermost connection could not be saved.":
    "Die Mattermost-Verbindung konnte nicht gespeichert werden.",
  "The Mattermost connection could not be removed.":
    "Die Mattermost-Verbindung konnte nicht entfernt werden.",
  "Remove Mattermost connection?": "Mattermost-Verbindung entfernen?",
  "The chat can no longer post as “{value0}”. The token is deleted from JustAI; revoke it in Mattermost too if you no longer need it.":
    "Der Chat kann dann nicht mehr als „{value0}“ posten. Das Token wird aus JustAI gelöscht; widerrufe es auch in Mattermost, wenn du es nicht mehr brauchst.",
  "Connect Mattermost and let the chat post to channels, direct messages and threads after your approval.":
    "Mattermost verbinden und den Chat nach deiner Freigabe in Kanäle, Direktnachrichten und Threads posten lassen.",
  "Send Mattermost messages from the chat":
    "Mattermost-Nachrichten aus dem Chat senden",
  "Connect your Mattermost account and ask the chat to post a summary, an update or an answer to a channel, a person or a thread. You read and approve every message before it is sent.":
    "Verbinde dein Mattermost-Konto und lass den Chat eine Zusammenfassung, ein Update oder eine Antwort in einen Kanal, an eine Person oder in einen Thread posten. Du liest jede Nachricht und gibst sie frei, bevor sie gesendet wird.",
  "Connect Mattermost": "Mattermost verbinden",
  "AI suggestion accepted": "KI-Vorschlag angenommen",
  "AI suggestion applied automatically": "KI-Vorschlag automatisch übernommen",
  "AI suggestion rejected": "KI-Vorschlag abgelehnt",
  "All selected topics are finished":
    "Alle ausgewählten Themen sind abgeschlossen",
  "Before: {value0}": "Vorher: {value0}",
  "Capture ended": "Aufnahme beendet",
  "Capture resumed": "Aufnahme fortgesetzt",
  "Capture scheduled for {value0}": "Aufnahme geplant für {value0}",
  "Capture set up to start right away":
    "Aufnahme zum sofortigen Start eingerichtet",
  "Capture started": "Aufnahme gestartet",
  "Connection restored": "Verbindung wiederhergestellt",
  "Connection to the stream lost": "Verbindung zum Stream verloren",
  "Corrected afterwards: {value0} began {value1}":
    "Nachträglich korrigiert: {value0} begann {value1}",
  "Created by the topic subscription {value0}":
    "Angelegt durch das Themen-Abo {value0}",
  "Imported from the plenary protocol": "Aus dem Plenarprotokoll importiert",
  "It was called up before the capture began.":
    "Es wurde aufgerufen, bevor die Aufnahme begann.",
  "It was not called up before the capture ended.":
    "Es wurde nicht aufgerufen, bevor die Aufnahme endete.",
  "Linked with the plenary protocol": "Mit dem Plenarprotokoll verknüpft",
  "Loading the log…": "Protokoll wird geladen …",
  Log: "Protokoll",
  "Next selected topic: {value0}": "Nächstes ausgewähltes Thema: {value0}",
  "Nothing has been logged yet. Transcriptions created before the log was introduced have no entries.":
    "Noch nichts protokolliert. Transkriptionen, die vor Einführung des Protokolls angelegt wurden, haben keine Einträge.",
  "Only selected topics: {value0}": "Nur ausgewählte Themen: {value0}",
  "Paused until {value0}": "Pausiert bis {value0}",
  "Selection changed: capture now starts at {value0}":
    "Auswahl geändert: Aufnahme startet jetzt um {value0}",
  "The AI suspects {value0} began {value1}":
    "Die KI vermutet, dass {value0} {value1} begann",
  "The call was found in {value0}.": "Der Aufruf wurde in {value0} gefunden.",
  "The log could not be loaded.": "Das Protokoll konnte nicht geladen werden.",
  "The plan changed: capture now starts at {value0}":
    "Der Ablauf hat sich geändert: Aufnahme startet jetzt um {value0}",
  "Transcription created": "Transkription angelegt",
  "Waiting for the broadcast to begin": "Warte auf den Beginn der Übertragung",
  "What happened in this transcription: when it was set up and started, which topics were recognised, and what changed.":
    "Was in dieser Transkription passiert ist: wann sie angelegt und gestartet wurde, welche Themen erkannt wurden und was sich geändert hat.",
  "all selected topics are finished":
    "alle ausgewählten Themen sind abgeschlossen",
  "at {value0} in the transcript": "bei {value0} im Transkript",
  "by {value0}": "von {value0}",
  "ended by hand": "manuell beendet",
  "in the chat": "im Chat",
  "it was selected": "es war ausgewählt",
  "no more speech was heard": "keine Sprache mehr zu hören war",
  "recognised by the AI": "von der KI erkannt",
  "recognised from the chair's announcement":
    "aus der Ansage des Präsidiums erkannt",
  "started by hand": "manuell gestartet",
  "taken over from the renumbered item": "vom umnummerierten Punkt übernommen",
  "the capture ended": "die Aufnahme endete",
  "the next item was called up": "der nächste Punkt wurde aufgerufen",
  "the planned end was reached": "das geplante Ende erreicht wurde",
  "the sitting was closed": "die Sitzung geschlossen wurde",
  "the stream did not come back": "der Stream nicht zurückkam",
  "the stream ended": "der Stream endete",
  "{value0} called up": "{value0} aufgerufen",
  "{value0} finished": "{value0} abgeschlossen",
  "{value0} is no longer on the plan": "{value0} steht nicht mehr im Ablauf",
  "{value0} missed": "{value0} verpasst",
  "{value0} moved in the plan": "{value0} im Ablauf verschoben",
  "{value0} no longer selected": "{value0} nicht mehr ausgewählt",
  "{value0} selected for recording": "{value0} zur Aufnahme ausgewählt",
  "{value0} speakers named from the protocol":
    "{value0} Redner aus dem Protokoll benannt",
  "It was called up while the capture was running, but the call was not recognised.":
    "Es wurde während der Aufnahme aufgerufen, aber der Aufruf wurde nicht erkannt.",
  "A selected topic was called up while the capture was running, but the call was not recognised, so it was not recorded. The capture continues with the remaining topics.":
    "Ein ausgewähltes Thema wurde während der Aufnahme aufgerufen, aber der Aufruf wurde nicht erkannt. Es wurde deshalb nicht aufgenommen. Die Aufnahme läuft mit den übrigen Themen weiter.",
  "recognised from the chair's announcement over several lines":
    "aus der Ansage des Präsidiums über mehrere Zeilen erkannt",
  "{value0} recovered afterwards": "{value0} nachträglich gerettet",
  "Its call was found later in the speech heard outside the selected topics; {value0} lines were added to the transcript.":
    "Der Aufruf wurde später im Text außerhalb der ausgewählten Themen gefunden; {value0} Zeilen wurden ins Transkript übernommen.",
  "Call heard, but the number is not an open item of the plan":
    "Aufruf gehört, aber die Nummer ist kein offener Punkt im Ablauf",
  "Call of {value0} heard, but the sitting is already past it; checking the title read out next":
    "Aufruf von {value0} gehört, aber die Sitzung ist schon darüber hinaus – der danach verlesene Titel wird geprüft",
  "an earlier item": "einem früheren Punkt",
  "Call heard, but no item could be matched":
    "Aufruf gehört, aber keinem Punkt zuzuordnen",
  "Capture resumed because a topic was started by hand":
    "Aufnahme fortgesetzt, weil ein Thema von Hand gestartet wurde",
  Plenary: "Plenum",
  "since {value0}": "seit {value0}",
  "In the plenary": "Im Plenum",
  "No call recognised yet": "Noch kein Aufruf erkannt",
  "On schedule": "Im Zeitplan",
  "{value0} min behind the plan": "{value0} Min. hinter dem Plan",
  "{value0} min ahead of the plan": "{value0} Min. vor dem Plan",
  "Next selected": "Nächstes ausgewählt",
  "expected around {value0}": "voraussichtlich gegen {value0}",
  "planned for {value0}": "geplant für {value0}",
  "The sitting runs {value0} min late, so expected around {value1}":
    "Die Sitzung liegt {value0} Min. zurück, daher voraussichtlich gegen {value1}",
  "Sitting schedule": "Sitzungsverlauf",
  "Not known until an item is called":
    "Erst bekannt, wenn ein Punkt aufgerufen wird",
  Agenda: "Tagesordnung",
  "running now": "läuft gerade",
  finished: "abgeschlossen",
  passed: "vorbei",
  Passed: "Vorbei",
  "Back to now": "Zurück zur aktuellen Stelle",
  "Click a topic for details and actions":
    "Thema anklicken für Details und Aktionen",
  "Running since {value0}": "Läuft seit {value0}",
  "Finished · not recorded": "Beendet · nicht aufgenommen",
  "planned {value0}–{value1}": "geplant {value0}–{value1}",
  "Do not record": "Nicht aufnehmen",
  Missed: "Verpasst",
  "Expected start": "Voraussichtlicher Beginn",
  "Transcript ready": "Transkript bereit",
  "Can edit": "Kann bearbeiten",
  "Read everything, including topic transcripts":
    "Alles lesen, auch die Themen-Transkripte",
  "Also correct lines, speakers and agenda items":
    "Zusätzlich Zeilen, Sprecher und Tagesordnungspunkte korrigieren",
  "Remove access": "Zugriff entfernen",
  "Could not invite. Check the addresses.":
    "Einladen fehlgeschlagen. Bitte die Adressen prüfen.",
  "Email address, also outside the workspace":
    "E-Mail-Adresse, auch außerhalb des Workspaces",
  "Everyone in {value0}": "Alle in {value0}",
  "Only you and the people listed below":
    "Nur du und die unten aufgeführten Personen",
  "Every member can read and correct it":
    "Alle Mitglieder können es lesen und korrigieren",
  "Every member can read everything": "Alle Mitglieder können alles lesen",
  "Invited, no account yet": "Eingeladen, noch kein Konto",
  "Outside the workspace": "Außerhalb des Workspaces",
  "Could not change the role.": "Die Rolle konnte nicht geändert werden.",
  "Could not change the workspace access.":
    "Der Workspace-Zugriff konnte nicht geändert werden.",
  "Inviting…": "Wird eingeladen…",
  Invited: "Eingeladen",
  Invite: "Einladen",
  "Shared by {value0} · can edit": "Geteilt von {value0} · kann bearbeiten",
  "Shared by {value0} · read only": "Geteilt von {value0} · nur lesen",
  "Share with the workspace": "Mit dem Workspace teilen",
  "Everyone in the workspace can read it. You can change this and invite others under Share.":
    "Alle im Workspace können es lesen. Unter „Teilen“ kannst du das ändern und weitere Personen einladen.",
  "Only you, and the people you invite under Share.":
    "Nur du und die Personen, die du unter „Teilen“ einlädst.",
  "Shared by {value0}": "Geteilt von {value0}",
  "Before the recording started": "Vor Aufnahmebeginn",
  "After the recording ended": "Nach Aufnahmeende",
  "1 topic recorded": "1 Thema aufgezeichnet",
  "{value0} topics recorded": "{value0} Themen aufgezeichnet",
  "No agenda item was recognised in this transcript.":
    "In diesem Transkript wurde kein Tagesordnungspunkt erkannt.",
  "Other agenda items ({value0})": "Weitere Tagesordnungspunkte ({value0})",
  // Prompt library
  "1 blank is still open. Send again to send the message as it is.":
    "1 Lücke ist noch offen. Sende erneut, um die Nachricht so zu senden.",
  "{value0} blanks are still open. Send again to send the message as it is.":
    "{value0} Lücken sind noch offen. Sende erneut, um die Nachricht so zu senden.",
  "1 blank to fill in · Tab selects it":
    "1 Lücke auszufüllen · Tab wählt sie aus",
  "{value0} blanks to fill in · Tab jumps to the next one":
    "{value0} Lücken auszufüllen · Tab springt zur nächsten",
  "Prompt library": "Prompt-Bibliothek",
  "Save prompts, fill in blanks and share them with your workspace.":
    "Prompts speichern, Lücken ausfüllen und mit dem Workspace teilen.",
  "Save prompts you use often and type / in any chat to insert one. Add blanks like {{language}} to fill in each time, and share good prompts with your workspace.":
    "Speichere Prompts, die du oft verwendest, und tippe in einem Chat /, um einen einzufügen. Füge Lücken wie {{language}} hinzu, die du jedes Mal ausfüllst, und teile gute Prompts mit deinem Workspace.",
  "Open prompts": "Prompts öffnen",
  "Could not save prompt": "Der Prompt konnte nicht gespeichert werden",
  "Edit prompt": "Prompt bearbeiten",
  "New prompt": "Neuer Prompt",
  "Type / in any chat to use it. Write {value0} where something changes each time; you fill it in when you use the prompt.":
    "Tippe in einem Chat / ein, um ihn zu verwenden. Schreibe {value0} an die Stellen, die sich jedes Mal ändern; du füllst sie beim Verwenden aus.",
  blank: "Lücke",
  "Summarize as action items": "Als Aufgabenliste zusammenfassen",
  "Summarize the following text as a list of action items with owners and due dates. Write in {value0}.":
    "Fasse den folgenden Text als Liste von Aufgaben mit Verantwortlichen und Fristen zusammen. Schreibe auf {value0}.",
  language: "Sprache",
  "Blanks to fill in: {value0}": "Auszufüllende Lücken: {value0}",
  "No blanks. The prompt is inserted as it is.":
    "Keine Lücken. Der Prompt wird unverändert eingefügt.",
  "Description (optional)": "Beschreibung (optional)",
  "When to use it, shown in the list":
    "Wofür er gedacht ist, wird in der Liste angezeigt",
  "Everyone in this workspace can use it. Workspace admins can also edit or remove it.":
    "Alle in diesem Workspace können ihn verwenden. Workspace-Admins können ihn auch bearbeiten oder entfernen.",
  "Only the owner can change who sees this prompt.":
    "Nur der Eigentümer kann ändern, wer diesen Prompt sieht.",
  "Save prompt": "Prompt speichern",
  "Could not copy to the clipboard":
    "Konnte nicht in die Zwischenablage kopiert werden",
  "Could not delete prompt": "Der Prompt konnte nicht gelöscht werden",
  Prompts: "Prompts",
  "Saved prompts for any chat": "Gespeicherte Prompts für jeden Chat",
  "Save prompts you use often and insert them in any chat by typing /. Share the good ones with your workspace.":
    "Speichere Prompts, die du oft verwendest, und füge sie in jedem Chat mit / ein. Teile die guten mit deinem Workspace.",
  Mine: "Meine",
  Shared: "Geteilt",
  "Search prompts": "Prompts durchsuchen",
  "Search prompts…": "Prompts durchsuchen…",
  "No matching prompts": "Keine passenden Prompts",
  "Your prompt library": "Deine Prompt-Bibliothek",
  "Try a different word or clear the search.":
    "Versuche ein anderes Wort oder leere die Suche.",
  "Save a prompt once instead of copying it from your notes every time. In a chat, type / and pick it from the list.":
    "Speichere einen Prompt einmal, statt ihn jedes Mal aus deinen Notizen zu kopieren. Tippe im Chat / ein und wähle ihn aus der Liste.",
  "Copy text": "Text kopieren",
  copy: "Kopie",
  Duplicate: "Duplizieren",
  "1 blank": "1 Lücke",
  "{value0} blanks": "{value0} Lücken",
  "Use in new chat": "In neuem Chat verwenden",
  "Delete prompt": "Prompt löschen",
  "The prompt will be removed for everyone in this workspace. Chats that used it are not changed.":
    "Der Prompt wird für alle in diesem Workspace entfernt. Chats, in denen er verwendet wurde, bleiben unverändert.",
  "The prompt will be removed. Chats that used it are not changed.":
    "Der Prompt wird entfernt. Chats, in denen er verwendet wurde, bleiben unverändert.",
  "Shared prompt": "Geteilter Prompt",
  "Saved prompt": "Gespeicherter Prompt",
  "No matching prompts or Storage files.":
    "Keine passenden Prompts oder gespeicherten Dateien.",
  "Prompts and Storage files": "Prompts und gespeicherte Dateien",
  "Save message as prompt": "Nachricht als Prompt speichern",
  "Manage prompts": "Prompts verwalten",
  "for prompts, Storage and context.": "für Prompts, Speicher und Kontext.",
  "Topic finished": "Thema beendet",
  "Cut audio": "Audio ausschneiden",
  "Name speakers": "Sprecher benennen",
  "Waiting for the last lines of the topic":
    "Warten auf die letzten Zeilen des Themas",
  "Cutting the topic from the recording of the sitting":
    "Das Thema wird aus der Aufnahme der Sitzung ausgeschnitten",
  "Telling the voices in the topic apart":
    "Die Stimmen im Thema werden unterschieden",
  "Placing voices on the lines and naming them from the announcements":
    "Stimmen werden den Zeilen zugeordnet und anhand der Ansagen benannt",
  "The whole sitting is being separated": "Die ganze Sitzung wird getrennt",
  "Speaker separation of this topic": "Sprechertrennung dieses Themas",
  "The transcript is saved. Try again to separate the speakers.":
    "Das Transkript ist gespeichert. Versuche die Sprechertrennung erneut.",
  "The speakers of this topic are not separated on their own.":
    "Die Sprecher dieses Themas werden nicht einzeln getrennt.",
  "The speakers of this topic are not separated on their own":
    "Die Sprecher dieses Themas werden nicht einzeln getrennt",
  "The whole sitting is being separated by speaker. This topic takes over its voices.":
    "Die ganze Sitzung wird nach Sprechern getrennt. Dieses Thema übernimmt ihre Stimmen.",
  "The speakers of this topic are separated with the sitting once capture ends. You can start it now instead.":
    "Die Sprecher dieses Themas werden mit der Sitzung getrennt, sobald die Aufnahme endet. Du kannst die Trennung auch jetzt starten.",
  "Until the speakers are separated, the whole topic is listed as one voice.":
    "Bis die Sprecher getrennt sind, wird das ganze Thema als eine Stimme angezeigt.",
  "Separate speakers now": "Sprecher jetzt trennen",
  "The post-processing tab shows which step failed and lets you try again.":
    "Im Reiter Nachbearbeitung siehst du, welcher Schritt fehlgeschlagen ist, und kannst es erneut versuchen.",
  "Until then, the whole topic is listed as one voice. The post-processing tab shows each step.":
    "Bis dahin wird das ganze Thema als eine Stimme angezeigt. Im Reiter Nachbearbeitung siehst du jeden Schritt.",
  "The topic is too short to tell voices apart.":
    "Das Thema ist zu kurz, um Stimmen zu unterscheiden.",
  "The topic was recorded from several sources. Its speakers are separated with the whole sitting once capture ends.":
    "Das Thema wurde aus mehreren Quellen aufgenommen. Seine Sprecher werden mit der ganzen Sitzung getrennt, sobald die Aufnahme endet.",
  "There is no audio recording of this topic to separate speakers from.":
    "Für dieses Thema gibt es keine Audioaufnahme, aus der die Sprecher getrennt werden können.",
  "Only partly recorded": "Nur teilweise aufgenommen",
  "This topic was not selected for recording. The transcript only holds what was recorded while a selected topic still counted as running.":
    "Dieses Thema war nicht für die Aufnahme ausgewählt. Das Transkript enthält nur, was aufgenommen wurde, solange noch ein ausgewähltes Thema als laufend galt.",
  "because it was started or confirmed by hand":
    "weil es von Hand gestartet oder bestätigt wurde",
  "The topic could not be moved.": "Das Thema konnte nicht verschoben werden.",
  "Correct this line": "Diese Zeile korrigieren",
  "Topic begins here": "Thema beginnt hier",
  "“{value0}” ends here": "„{value0}“ endet hier",
  "Speaker from here…": "Sprecher ab hier …",
  "New speaker…": "Neuer Sprecher …",
  "Name of the new speaker": "Name des neuen Sprechers",
  "Gives every line from {value0} on to one speaker, for a name that stuck to the following lines.":
    "Ordnet jede Zeile ab {value0} einem Sprecher zu, etwa wenn ein Name an den folgenden Zeilen hängen geblieben ist.",
  "Speaker from here": "Sprecher ab hier",
  "Who spoke": "Wer gesprochen hat",
  "Only up to the end of this topic ({value0})":
    "Nur bis zum Ende dieses Themas ({value0})",
  "Only lines now given to {value0}":
    "Nur Zeilen, die jetzt {value0} zugeordnet sind",
  "{value0} lines changed.": "{value0} Zeilen geändert.",
  "The speaker separation could not be started.":
    "Die Sprechertrennung konnte nicht gestartet werden.",
  "Separates the speakers of “{value0}” again. Say how many people spoke when the last run found too few or too many. Names you gave by hand are kept.":
    "Trennt die Sprecher von „{value0}“ erneut. Gib an, wie viele Personen gesprochen haben, wenn der letzte Lauf zu wenige oder zu viele gefunden hat. Von Hand vergebene Namen bleiben erhalten.",
  "At least": "Mindestens",
  "At most": "Höchstens",
  speakers: "Sprecher",
  "The recording could not be searched.":
    "Die Aufnahme konnte nicht durchsucht werden.",
  "Calls of “{value0}” in the transcript and in the speech kept outside the selected topics. Pick the one where it began.":
    "Aufrufe von „{value0}“ im Transkript und in der Rede, die außerhalb der ausgewählten Themen aufbewahrt wurde. Wähle den Aufruf, mit dem es begann.",
  "Search the recording": "Aufnahme durchsuchen",
  "No call of this item was found. If you know where it began, use “Topic begins here” on that line.":
    "Kein Aufruf dieses Punkts gefunden. Wenn du weißt, wo er begann, nutze „Thema beginnt hier“ an dieser Zeile.",
  "Not in the transcript yet; its lines are added back.":
    "Noch nicht im Transkript; die Zeilen werden wieder aufgenommen.",
  "Begins here": "Beginnt hier",
  "Repeated lines could not be found.":
    "Wiederholte Zeilen konnten nicht gesucht werden.",
  "The lines could not be changed.":
    "Die Zeilen konnten nicht geändert werden.",
  "Lines that say again, within a few seconds, what was just said: the audio was decoded twice. Hidden lines can be brought back.":
    "Zeilen, die wenige Sekunden später wiederholen, was gerade gesagt wurde: Der Ton wurde doppelt verarbeitet. Ausgeblendete Zeilen lassen sich zurückholen.",
  "Repeated lines": "Wiederholte Zeilen",
  "No repeated lines found.": "Keine wiederholten Zeilen gefunden.",
  "Said just before: „{value0}“": "Kurz davor gesagt: „{value0}“",
  "{value0} lines are hidden as repeats.":
    "{value0} Zeilen sind als Wiederholung ausgeblendet.",
  "Bring all back": "Alle zurückholen",
  "Hide {value0} lines": "{value0} Zeilen ausblenden",
  "{value0} items put right.": "{value0} Punkte korrigiert.",
  "Nothing needed putting right.": "Es musste nichts korrigiert werden.",
  "The repair failed.": "Die Reparatur ist fehlgeschlagen.",
  Repair: "Reparieren",
  "Close topics still running": "Noch laufende Themen schließen",
  "Reset hanging speaker separations":
    "Hängende Sprechertrennungen zurücksetzen",
  "Find repeated lines…": "Wiederholte Zeilen finden …",
  "Switch topics automatically": "Themen automatisch wechseln",
  "Propose, I confirm": "Vorschlagen, ich bestätige",
  "Switch topics by hand": "Themen von Hand wechseln",
  "The setting could not be saved.":
    "Die Einstellung konnte nicht gespeichert werden.",
  "Topic detection": "Themenerkennung",
  "You work on this transcription with support access until {value0}. Its owner sees your changes in the log.":
    "Du bearbeitest diese Transkription mit Support-Zugriff bis {value0}. Der Inhaber sieht deine Änderungen im Protokoll.",
  "End support access": "Support-Zugriff beenden",
  "{value0} was called up {value1}; waiting for confirmation":
    "{value0} wurde {value1} aufgerufen; wartet auf Bestätigung",
  "{value0} corrected by hand": "{value0} von Hand korrigiert",
  "now {value0}–{value1}": "jetzt {value0}–{value1}",
  "now from {value0}": "jetzt ab {value0}",
  "found in the recording": "in der Aufnahme gefunden",
  "from the chat": "aus dem Chat",
  "Topics still running were closed": "Noch laufende Themen wurden geschlossen",
  "Hanging speaker separations were reset":
    "Hängende Sprechertrennungen wurden zurückgesetzt",
  Repaired: "Repariert",
  "{value0} changed": "{value0} geändert",
  "Support access ended": "Support-Zugriff beendet",
  "A workspace admin works on this transcription":
    "Ein Workspace-Admin bearbeitet diese Transkription",
  "until {value0}": "bis {value0}",
  "{value0} hidden repeated lines brought back":
    "{value0} ausgeblendete wiederholte Zeilen zurückgeholt",
  "{value0} repeated lines hidden": "{value0} wiederholte Zeilen ausgeblendet",
  "Topic detection: {value0}": "Themenerkennung: {value0}",
  "Search the recording…": "Aufnahme durchsuchen …",
  "Separate speakers again…": "Sprecher erneut trennen …",
  "Nothing changes until you decide.":
    "Bis du entscheidest, ändert sich nichts.",
  "Items still open": "Punkte noch offen",
  "Speaker separation failed": "Sprechertrennung fehlgeschlagen",
  "Speaker separation stuck": "Sprechertrennung hängt",
  "Capture aborted": "Aufnahme abgebrochen",
  "Transcriptions could not be loaded.":
    "Transkriptionen konnten nicht geladen werden.",
  "Transcription support": "Transkriptions-Support",
  "Members' transcriptions that need a hand. With support access you can put one right for two hours; its owner sees that in the log.":
    "Transkriptionen von Mitgliedern, die Hilfe brauchen. Mit Support-Zugriff kannst du eine davon zwei Stunden lang korrigieren; der Inhaber sieht das im Protokoll.",
  "Only with problems": "Nur mit Problemen",
  "No transcription needs a hand right now.":
    "Gerade braucht keine Transkription Hilfe.",
  Problems: "Probleme",
  "Untitled transcription": "Unbenannte Transkription",
  "Support access": "Support-Zugriff",
  "Support access could not be granted.":
    "Support-Zugriff konnte nicht gewährt werden.",
  "You can edit “{value0}” for two hours. The reason is written to its log, where {value1} sees it, and to the audit trail.":
    "Du kannst „{value0}“ zwei Stunden lang bearbeiten. Der Grund wird in ihr Protokoll geschrieben, wo {value1} ihn sieht, und ins Audit-Log.",
  "its owner": "der Inhaber",
  "Why do you need to work on it?": "Warum musst du daran arbeiten?",
  "e.g. Item 27 did not end; asked by the owner":
    "z. B. TOP 27 wurde nicht beendet; auf Bitte des Inhabers",
  "Grant and open": "Gewähren und öffnen",
  "The changes could not be loaded.":
    "Die Änderungen konnten nicht geladen werden.",
  "No speaker": "Kein Sprecher",
  "{value0} lines put back. {value1} were changed again since and keep their later change.":
    "{value0} Zeilen zurückgesetzt. {value1} wurden seitdem erneut geändert und behalten diese spätere Änderung.",
  "{value0} lines put back.": "{value0} Zeilen zurückgesetzt.",
  "The change could not be undone.":
    "Die Änderung konnte nicht rückgängig gemacht werden.",
  "Corrections to lines of this transcript, newest first. Undoing one leaves lines changed again since as they are.":
    "Korrekturen an Zeilen dieses Transkripts, die neuesten zuerst. Beim Rückgängigmachen bleiben Zeilen, die seitdem erneut geändert wurden, unverändert.",
  "Change history": "Änderungsverlauf",
  "Change history…": "Änderungsverlauf…",
  "No line has been corrected yet.": "Es wurde noch keine Zeile korrigiert.",
  "{value0} → {value1}": "{value0} → {value1}",
  "{value0} lines": "{value0} Zeilen",
  "at {value0}": "bei {value0}",
  "undone by {value0}": "rückgängig gemacht von {value0}",
  Undo: "Rückgängig",
  "Show in topics": "In den Themen zeigen",
  "Enter or ↓ for the next match, ↑ for the previous one":
    "Enter oder ↓ für den nächsten Treffer, ↑ für den vorherigen",
  Everything: "Alles",
  "A time range": "Zeitraum",
  "Some speakers": "Sprecher",
  "Single passages": "Einzelne Stellen",
  "Three choices, all optional. The defaults work well.":
    "Drei Entscheidungen, alle optional. Die Voreinstellungen passen meistens.",
  Template: "Vorlage",
  Standard: "Standard",
  "A balanced summary with chapters, topics and next steps.":
    "Eine ausgewogene Zusammenfassung mit Kapiteln, Themen und nächsten Schritten.",
  "What should it cover?": "Was soll sie abdecken?",
  "{value0} of {value1} lines": "{value0} von {value1} Zeilen",
  to: "bis",
  End: "Ende",
  "Anything to keep in mind?": "Worauf soll die KI achten?",
  "Rules on what to leave out (on)": "Regeln zum Weglassen (aktiv)",
  "Rules on what to leave out": "Regeln zum Weglassen",
  "Replaces the current summary. The transcript stays as it is.":
    "Ersetzt die bisherige Zusammenfassung. Das Transkript bleibt unverändert.",
  "Create summary": "Zusammenfassung erstellen",
  "Reading part {value0} of {value1}": "Lese Teil {value0} von {value1}",
  "Reading the conversation": "Lese das Gespräch",
  "Writing your summary": "Schreibe deine Zusammenfassung",
  "Applying your rules on what to leave out":
    "Wende deine Regeln zum Weglassen an",
  "Getting ready": "Bereite vor",
  "Bringing all parts together": "Führe alle Teile zusammen",
  "Found so far": "Bisher gefunden",
  "{value0} lines left out by your rules.":
    "{value0} Zeilen nach deinen Regeln weggelassen.",
  "Keep it brief.": "Halte es kurz.",
  "Focus on decisions and next steps.":
    "Konzentriere dich auf Entscheidungen und nächste Schritte.",
  "Use bullet points.": "Nutze Stichpunkte.",
  "Quote the key statements.": "Zitiere die wichtigsten Aussagen.",
  "Name who said what.": "Nenne, wer was gesagt hat.",
  Detail: "Angabe",
  Pseudonymize: "Pseudonymisieren",
  Pseudonymization: "Pseudonymisierung",
  "pseudonymization-key.json": "pseudonymisierungs-schluessel.json",
  "PDF, scan or photo, DOCX, TXT, Markdown or CSV":
    "PDF, Scan oder Foto, DOCX, TXT, Markdown oder CSV",
  "Restore names in a text": "Namen in einem Text wiederherstellen",
  "Load the key of an earlier pseudonymization and paste the answer you got for it.":
    "Lade den Schlüssel einer früheren Pseudonymisierung und füge die Antwort ein, die du dazu erhalten hast.",
  "Text recognized on {value0} of {value1} pages":
    "Text auf {value0} von {value1} Seiten erkannt",
  OCR: "OCR",
  "Read the page images instead of the PDF's text layer, for example when the text layer is broken.":
    "Liest die Seitenbilder statt der Textebene der PDF, etwa wenn die Textebene fehlerhaft ist.",
  "Recognize text": "Text erkennen",
  "Recognizing text…": "Text wird erkannt …",
  "Download key": "Schlüssel herunterladen",
  Placeholders: "Platzhalter",
  "Paste what a model answered about the pseudonymized text. The names are put back in your browser only.":
    "Füge ein, was ein Modell zum pseudonymisierten Text geantwortet hat. Die Namen werden nur in deinem Browser wieder eingesetzt.",
  "The text of {value0} pages was recognized from the image. Recognition can misread words, so check the pages yourself as well.":
    "Auf {value0} Seiten wurde der Text aus dem Bild erkannt. Dabei können Wörter falsch gelesen werden – prüfe die Seiten deshalb auch selbst.",
  "Pseudonymize more text": "Weiteren Text pseudonymisieren",
  "Pseudonymize all matches": "Alle Treffer pseudonymisieren",
  "Pseudonymize all matches ({value0})":
    "Alle Treffer pseudonymisieren ({value0})",
  "Document comparison": "Dokumentvergleich",
  "Text recognition": "Texterkennung",
  "Turn scans and photos of documents into text.":
    "Scans und Fotos von Dokumenten in Text umwandeln.",
  "Replace personal data with placeholders and restore it in answers later.":
    "Persönliche Daten durch Platzhalter ersetzen und später in Antworten wiederherstellen.",
  "See what changed between two versions and have it summarized.":
    "Sehen, was sich zwischen zwei Fassungen geändert hat, und es zusammenfassen lassen.",
  Person: "Person",
  Contact: "Kontakt",
  Identifier: "Kennung",
  "The changes could not be summarized.":
    "Die Änderungen konnten nicht zusammengefasst werden.",
  "Comparison: {value0} → {value1}": "Vergleich: {value0} → {value1}",
  "Words added: {value0} · Words removed: {value1} · Changes: {value2}":
    "Wörter hinzugefügt: {value0} · Wörter entfernt: {value1} · Änderungen: {value2}",
  Changes: "Änderungen",
  Presentation: "Präsentation",
  "Canvas tools": "Canvas-Werkzeuge",
  Slides: "Folien",
  "Continue editing": "Weiter bearbeiten",
  Removed: "Entfernt",
  Replaced: "Ersetzt",
  "document-comparison.md": "dokumentvergleich.md",
  "Original version": "Ursprüngliche Fassung",
  "Revised version": "Neue Fassung",
  "{value0} words": "{value0} Wörter",
  "Up to 10 MiB and 150,000 characters": "Bis zu 10 MiB und 150.000 Zeichen",
  "The comparison runs in your browser. Neither document is stored.":
    "Der Vergleich läuft in deinem Browser. Keines der Dokumente wird gespeichert.",
  "Full text": "Ganzer Text",
  "Download report": "Bericht herunterladen",
  Comparison: "Vergleich",
  "Previous change": "Vorherige Änderung",
  "Next change": "Nächste Änderung",
  "Other documents": "Andere Dokumente",
  "The texts of both versions are the same.":
    "Die Texte beider Fassungen sind gleich.",
  "Some pages were recognized from images. Misread words can show up as changes.":
    "Einige Seiten wurden aus Bildern erkannt. Falsch gelesene Wörter können als Änderungen erscheinen.",
  "Summarize again": "Erneut zusammenfassen",
  "Summaries require an enabled chat endpoint.":
    "Für Zusammenfassungen ist ein aktiver Chat-Endpunkt erforderlich.",
  "There is nothing to summarize.": "Es gibt nichts zusammenzufassen.",
  "Summarizing changes…": "Änderungen werden zusammengefasst …",
  "Summarize changes": "Änderungen zusammenfassen",
  "The changes and a few words around each are sent to the selected model.":
    "Die Änderungen und jeweils einige Wörter davor und danach werden an das ausgewählte Modell gesendet.",
  "{value0} unchanged characters": "{value0} unveränderte Zeichen",
  "Drop a scan or photo here": "Scan oder Foto hier ablegen",
  "PDF, PNG, JPG, WebP or TIFF": "PDF, PNG, JPG, WebP oder TIFF",
  "Up to 10 MiB · up to 40 scanned pages":
    "Bis zu 10 MiB · bis zu 40 gescannte Seiten",
  "Also recognize pages that already contain text":
    "Auch Seiten erkennen, die schon Text enthalten",
  "Text recognition runs on the JustAI server. Neither the file nor the text is stored.":
    "Die Texterkennung läuft auf dem JustAI-Server. Weder die Datei noch der Text werden gespeichert.",
  "Other document": "Anderes Dokument",
  "Recognition can misread words, especially in handwriting, tables and poor scans. Check the text before you rely on it.":
    "Bei der Erkennung können Wörter falsch gelesen werden, vor allem bei Handschrift, Tabellen und schlechten Scans. Prüfe den Text, bevor du dich darauf verlässt.",
  "No text on this page.": "Kein Text auf dieser Seite.",
  "Copied to the clipboard.": "In die Zwischenablage kopiert.",
  "The text could not be copied.": "Der Text konnte nicht kopiert werden.",
  "Recognizing scanned pages. This can take a minute.":
    "Gescannte Seiten werden erkannt. Das kann eine Minute dauern.",
  "This is not a pseudonymization key.":
    "Das ist kein Pseudonymisierungs-Schlüssel.",
  "Load another key": "Anderen Schlüssel laden",
  "Load key file": "Schlüsseldatei laden",
  "{value0} · {value1} placeholders": "{value0} · {value1} Platzhalter",
  "Text with placeholders": "Text mit Platzhaltern",
  "Paste a text with placeholders, such as a model's answer.":
    "Füge einen Text mit Platzhaltern ein, etwa die Antwort eines Modells.",
  "Load the key file first.": "Lade zuerst die Schlüsseldatei.",
  "1 placeholder restored": "1 Platzhalter wiederhergestellt",
  "{value0} placeholders restored": "{value0} Platzhalter wiederhergestellt",
  "use a PDF, image, DOCX, TXT, Markdown or CSV file":
    "Verwende eine PDF, ein Bild, DOCX, TXT, Markdown oder CSV.",
  "more than 40 pages need text recognition":
    "Bei mehr als 40 Seiten müsste der Text erkannt werden.",
  "the document contains no text and text recognition is unavailable":
    "Das Dokument enthält keinen Text, und die Texterkennung ist nicht verfügbar.",
  "the image is too large": "Das Bild ist zu groß.",
  "the document could not be read": "Das Dokument konnte nicht gelesen werden.",
  "reading the document took too long":
    "Das Lesen des Dokuments hat zu lange gedauert.",
  "the extracted text exceeds 150,000 characters":
    "Der ausgelesene Text überschreitet 150.000 Zeichen.",
  "the PDF has more than 150 pages": "Die PDF hat mehr als 150 Seiten.",
  "a list of changes and a model endpoint are required":
    "Eine Liste der Änderungen und ein Modell-Endpunkt sind erforderlich.",
  "the model could not summarize the changes":
    "Das Modell konnte die Änderungen nicht zusammenfassen.",
  "the model returned no summary":
    "Das Modell hat keine Zusammenfassung geliefert.",
  "the PDF has no pages": "Die PDF hat keine Seiten.",
  "Redact, pseudonymize, compare and recognize the text of documents.":
    "Dokumente schwärzen, pseudonymisieren, vergleichen und ihren Text erkennen.",
  "redacted-document": "geschwaerztes-dokument",
  "pseudonymized-document": "pseudonymisiertes-dokument",
  "1 passage was not found in the Word file, for example because it is split by a field or a text box. Check the document.":
    "1 Stelle wurde in der Word-Datei nicht gefunden, etwa weil ein Feld oder ein Textfeld sie teilt. Prüfe das Dokument.",
  "{value0} passages were not found in the Word file, for example because they are split by a field or a text box. Check the document.":
    "{value0} Stellen wurden in der Word-Datei nicht gefunden, etwa weil ein Feld oder ein Textfeld sie teilt. Prüfe das Dokument.",
  "The PDF keeps the page layout and shows the placeholders where the passages were. Text in the exported pages cannot be selected or searched.":
    "Das Seitenlayout bleibt erhalten, und die Platzhalter stehen dort, wo die Stellen waren. Der Text in der exportierten PDF lässt sich weder markieren noch durchsuchen.",
  "The Word document keeps its formatting. Comments, tracked changes and document properties are removed. Pictures in the document are not checked.":
    "Das Word-Dokument behält seine Formatierung. Kommentare, Änderungsverfolgung und Dokumenteigenschaften werden entfernt. Bilder im Dokument werden nicht geprüft.",
  "The export keeps the file format ({value0}).":
    "Der Export behält das Dateiformat ({value0}).",
  "Keep the key separately: it turns the placeholders back into names.":
    "Bewahre den Schlüssel getrennt auf: Mit ihm werden aus den Platzhaltern wieder Namen.",
  "{value0}-searchable.pdf": "{value0}-durchsuchbar.pdf",
  "The pages look like the original, and their text can be searched and copied.":
    "Die Seiten sehen aus wie das Original, und ihr Text lässt sich durchsuchen und kopieren.",
  "Download searchable PDF": "Durchsuchbare PDF herunterladen",
  "a DOCX upload is required": "Eine DOCX-Datei ist erforderlich.",
  "the DOCX file could not be read":
    "Die DOCX-Datei konnte nicht gelesen werden.",
  "use a PDF or an image": "Verwende eine PDF oder ein Bild.",
  "Work on documents without storing them: find personal data, compare versions and read scans.":
    "Bearbeite Dokumente, ohne dass sie gespeichert werden: Finde persönliche Daten, vergleiche Fassungen und lies Scans aus.",
  "PDF, scan, DOCX, text": "PDF, Scan, DOCX, Text",
  "Two versions, any format": "Zwei Fassungen, beliebiges Format",
  "PDF, scan, photo": "PDF, Scan, Foto",
  "AI optional": "KI optional",
  "Without an AI model": "Ohne KI-Modell",
  "Copy details": "Details kopieren",
  "Error details": "Fehlerdetails",
  "Recognise voices across your transcripts":
    "Stimmen in deinen Transkripten wiedererkennen",
  "The speaker library remembers voices: save a person once and JustAI suggests or fills in their name in later video and live transcripts. A person's History shows everything they said in transcripts you can read, and you can ask the chat about it.":
    "Die Sprecherbibliothek merkt sich Stimmen: Lege eine Person einmal an, und JustAI schlägt ihren Namen in späteren Video- und Live-Transkripten vor oder trägt ihn ein. Die Historie einer Person zeigt alles, was sie in Transkripten gesagt hat, die du lesen kannst, und du kannst den Chat danach fragen.",
  "Open speaker library": "Sprecherbibliothek öffnen",
  "Speaker library for your platform": "Sprecherbibliothek für deine Plattform",
  "Recurring voices can be recognised in transcripts with Pyannote. It is off until you turn it on in the platform controls. The Bundestag library is shared by all workspaces: import speeches from the Bundestag Mediathek once or every night, and calibrate the thresholds there.":
    "Wiederkehrende Stimmen lassen sich mit Pyannote in Transkripten erkennen. Die Funktion ist aus, bis du sie in der Plattformsteuerung einschaltest. Die Bundestag-Bibliothek teilen sich alle Workspaces: Importiere dort Reden aus der Bundestag-Mediathek einmalig oder jede Nacht und kalibriere die Schwellen.",
  "Code runner": "Code Runner",
  "Code runner, meeting bot and stream relay connections.":
    "Verbindungen zu Code Runner, Meeting-Bot und Stream Relays.",
  "Runs Python for the run_code chat tool in an isolated sandbox. Without it, the tool is not offered.":
    "Führt Python für das Chat-Tool run_code in einer isolierten Sandbox aus. Ohne ihn wird das Tool nicht angeboten.",
  "Joins online meetings automatically and sends their audio to live transcription. Without it, meetings can only be recorded by sharing a tab.":
    "Tritt Online-Meetings automatisch bei und schickt ihren Ton an die Live-Transkription. Ohne ihn lassen sich Meetings nur über eine geteilte Registerkarte aufnehmen.",
  "Service token": "Dienst-Token",
  "Services could not be loaded.": "Die Dienste konnten nicht geladen werden.",
  "Set by the server configuration (config.yaml or {value0}). Change it there; it takes precedence over this page.":
    "Von der Serverkonfiguration festgelegt (config.yaml oder {value0}). Ändere es dort; die Konfiguration hat Vorrang vor dieser Seite.",
  "The same token the service is started with, at least 16 characters.":
    "Dasselbe Token, mit dem der Dienst gestartet wird, mindestens 16 Zeichen.",
  "Use this service": "Diesen Dienst verwenden",
  "{value0} could not be saved.": "{value0} konnte nicht gespeichert werden.",
  "{value0} is reachable.": "{value0} ist erreichbar.",
  "{value0} saved.": "{value0} gespeichert.",
  "Add relay": "Relay hinzufügen",
  "Add stream relay": "Stream Relay hinzufügen",
  "At least 32 characters. It is stored encrypted.":
    "Mindestens 32 Zeichen. Es wird verschlüsselt gespeichert.",
  "Delete relay": "Relay löschen",
  "Edit stream relay": "Stream Relay bearbeiten",
  "Live transcriptions that record from this relay stop receiving audio.":
    "Live-Transkriptionen, die über dieses Relay aufnehmen, erhalten dann keinen Ton mehr.",
  "No stream relay is set up.": "Es ist kein Stream Relay eingerichtet.",
  "Record livestreams and Bundestag speeches through a relay outside your network. Sources of every relay appear when a live transcription is created.":
    "Nimm Livestreams und Bundestagsreden über ein Relay außerhalb deines Netzes auf. Die Quellen aller Relays erscheinen beim Anlegen einer Live-Transkription.",
  "Relay token": "Relay-Token",
  "Server configuration": "Serverkonfiguration",
  "Shown in the source picker": "Wird in der Quellenauswahl angezeigt",
  "Stream relay deleted.": "Stream Relay gelöscht.",
  "Stream relay saved.": "Stream Relay gespeichert.",
  "Stream relays": "Stream Relays",
  "Stream relays could not be loaded.":
    "Die Stream Relays konnten nicht geladen werden.",
  "The stream relay could not be deleted.":
    "Das Stream Relay konnte nicht gelöscht werden.",
  "The stream relay could not be saved.":
    "Das Stream Relay konnte nicht gespeichert werden.",
  "Use the relay's HTTPS address without a path and the token it was started with.":
    "Gib die HTTPS-Adresse des Relays ohne Pfad und das Token an, mit dem es gestartet wurde.",
  "Use this relay": "Dieses Relay verwenden",
  "{value0} is reachable and offers {value1} sources.":
    "{value0} ist erreichbar und bietet {value1} Quellen an.",
  "{value0} of at most {value1} relays in use. Relays from the server configuration take precedence.":
    "{value0} von höchstens {value1} Relays in Verwendung. Relays aus der Serverkonfiguration haben Vorrang.",
  "The stream was unstable during this capture. The transcript can have gaps or repetitions.":
    "Der Stream war während dieser Aufnahme instabil. Das Transkript kann Lücken oder Wiederholungen haben.",
  "The relay cannot be reached right now.":
    "Das Relay ist gerade nicht erreichbar.",
  "Update this relay to see how its sources are doing.":
    "Aktualisiere dieses Relay, um den Zustand seiner Quellen zu sehen.",
  Starting: "Startet",
  "On air": "Läuft",
  Unstable: "Instabil",
  "No audio": "Kein Ton",
  "Audio repeats": "Ton wiederholt sich",
  "Audio is missing": "Ton fehlt",
  "1 interruption in 10 minutes": "1 Abbruch in 10 Minuten",
  "{value0} interruptions in 10 minutes": "{value0} Abbrüche in 10 Minuten",
  "Last audio {value0}": "Letzter Ton {value0}",
  "Set in the server configuration": "In der Serverkonfiguration festgelegt",
  "Retention, limits and recording storage.":
    "Aufbewahrung, Limits und Aufnahmespeicher.",
  "Transcription settings could not be loaded.":
    "Die Transkriptionseinstellungen konnten nicht geladen werden.",
  "Keep recordings": "Aufnahmen behalten",
  "Audio and video files are deleted after this time. Transcripts are kept.":
    "Audio- und Videodateien werden danach gelöscht. Transkripte bleiben erhalten.",
  "Longest live session": "Längste Live-Sitzung",
  "Live transcriptions stop automatically after this time.":
    "Live-Transkriptionen enden danach automatisch.",
  "Largest video upload": "Größter Video-Upload",
  "Larger video and audio files are refused before the upload.":
    "Größere Video- und Audiodateien werden vor dem Upload abgelehnt.",
  "Longest video": "Längstes Video",
  "Longer videos are not transcribed.":
    "Längere Videos werden nicht transkribiert.",
  "Stream reconnect delay": "Wartezeit bis zum Wiederverbinden",
  "How long a live stream transcription waits before it reconnects after the stream drops.":
    "So lange wartet eine Livestream-Transkription, bevor sie sich nach einem Abbruch neu verbindet.",
  hours: "Stunden",
  seconds: "Sekunden",
  GiB: "GiB",
  "{value0} is out of range.":
    "{value0} liegt außerhalb des erlaubten Bereichs.",
  "Enter a value between {value0} and {value1}.":
    "Gib einen Wert zwischen {value0} und {value1} ein.",
  "Transcription limits saved.": "Transkriptionslimits gespeichert.",
  "Transcription limits could not be saved.":
    "Die Transkriptionslimits konnten nicht gespeichert werden.",
  "Retention and limits": "Aufbewahrung und Limits",
  "Apply to every workspace. Leave a field empty to use the default.":
    "Gelten für alle Workspaces. Lass ein Feld leer, um den Standard zu verwenden.",
  "Set by {value0}; change it there.":
    "Festgelegt durch {value0}; ändere es dort.",
  "Use the default": "Standard verwenden",
  "Changes apply to new recordings and sessions.":
    "Änderungen gelten für neue Aufnahmen und Sitzungen.",
  "AWS default": "AWS-Standard",
  "Processing endpoint": "Verarbeitungs-Endpunkt",
  Region: "Region",
  Bucket: "Bucket",
  "Local directory": "Lokales Verzeichnis",
  "The storage works.": "Der Speicher funktioniert.",
  "The storage test failed.": "Der Speichertest ist fehlgeschlagen.",
  "Recording storage": "Aufnahmespeicher",
  "Where audio and video files are kept. Set in the server configuration, because moving it would leave existing recordings behind.":
    "Hier liegen Audio- und Videodateien. Er wird in der Serverkonfiguration festgelegt, weil ein Umzug die vorhandenen Aufnahmen zurücklassen würde.",
  "The test writes, reads and deletes a small file.":
    "Der Test schreibt, liest und löscht eine kleine Datei.",
  "Test storage": "Speicher testen",
  "Setup code": "Setup-Code",
  "Enter the setup code from the backend log.":
    "Gib den Setup-Code aus dem Backend-Log ein.",
  "The backend prints it to its log when it starts. Only whoever enters it becomes the platform administrator.":
    "Das Backend schreibt ihn beim Start in sein Log. Nur wer ihn eingibt, wird Plattform-Administrator.",
  "The setup code is missing or wrong. It is printed in the backend log.":
    "Der Setup-Code fehlt oder ist falsch. Er steht im Backend-Log.",
  "JustAI is already set up. Reload the page and sign in.":
    "JustAI ist bereits eingerichtet. Lade die Seite neu und melde dich an.",
  "Invitations · optional": "Einladungen · optional",
  "Helper services · optional": "Hilfsdienste · optional",
  "Send e-mail from JustAI": "E-Mails aus JustAI senden",
  "Connect optional services": "Optionale Dienste anbinden",
  "JustAI sends invitations, password resets and notifications by e-mail. Enter your mail server and send a test message.":
    "JustAI verschickt Einladungen, Passwort-Links und Benachrichtigungen per E-Mail. Trage deinen Mailserver ein und sende eine Testnachricht.",
  "Without e-mail, share invitation links yourself. You can set it up later in Platform admin → E-mail.":
    "Ohne E-Mail teilst du Einladungslinks selbst. Du kannst sie später unter Plattformverwaltung → E-Mail einrichten.",
  "Connect the helper services you run next to JustAI: the code runner for Python in chat, the meeting bot for online meetings and stream relays for livestreams behind a firewall.":
    "Binde die Hilfsdienste an, die du neben JustAI betreibst: den Code-Runner für Python im Chat, den Meeting-Bot für Online-Meetings und Stream-Relays für Livestreams hinter einer Firewall.",
  "Skip what you don’t run. Retention, upload limits and recording storage are under Platform admin → Transcription.":
    "Überspringe, was du nicht betreibst. Aufbewahrung, Upload-Limits und Aufnahmespeicher findest du unter Plattformverwaltung → Transkription.",
  "What takes up space, and files that can be cleaned up.":
    "Was Platz belegt und welche Dateien aufgeräumt werden können.",
  "Health, analytics, audit, storage, backup and restore.":
    "Zustand, Analysen, Prüfprotokoll, Speicher, Backup und Wiederherstellung.",
  "See and clean up your storage": "Speicher einsehen und aufräumen",
  "The new Storage page shows how much space recordings, videos and the database take up, per workspace too. It finds files left behind by deleted transcriptions and removes them when you say so.":
    "Die neue Seite „Speicher“ zeigt, wie viel Platz Aufnahmen, Videos und die Datenbank belegen, auch je Workspace. Sie findet Dateien, die von gelöschten Transkriptionen übrig sind, und entfernt sie, wenn du es willst.",
  "Open storage": "Speicher öffnen",
  "Audio recordings": "Tonaufnahmen",
  "Uploaded videos": "Hochgeladene Videos",
  "Temporary processing files": "Temporäre Verarbeitungsdateien",
  "Unfinished uploads": "Abgebrochene Uploads",
  "Not created by JustAI": "Nicht von JustAI angelegt",
  "Generated files and templates": "Erzeugte Dateien und Vorlagen",
  Chats: "Chats",
  "Audit and request logs": "Prüf- und Anfrageprotokolle",
  "Everything else": "Alles Übrige",
  "{count} file": "{count} Datei",
  "{count} files": "{count} Dateien",
  "Storage information could not be loaded.":
    "Die Speicherinformationen konnten nicht geladen werden.",
  "The storage could not be checked.":
    "Der Speicher konnte nicht geprüft werden.",
  "The cleanup could not be started.":
    "Das Aufräumen konnte nicht gestartet werden.",
  "Removing files…": "Dateien werden entfernt…",
  "Checking the storage…": "Speicher wird geprüft…",
  "Checked {value0}. Repeats every day.":
    "Geprüft: {value0}. Wiederholt sich täglich.",
  "The last check failed. The backend log has the details.":
    "Die letzte Prüfung ist fehlgeschlagen. Details stehen im Backend-Log.",
  "Not all files could be listed, so the numbers are incomplete. Check the storage connection under Transcription.":
    "Nicht alle Dateien konnten aufgelistet werden, die Zahlen sind daher unvollständig. Prüfe die Speicherverbindung unter „Transkription“.",
  "Files without a transcription": "Dateien ohne Transkription",
  "Stored files no longer belong to anything and can be cleaned up.":
    "Gespeicherte Dateien gehören zu nichts mehr und können aufgeräumt werden.",
  "They are left behind when a transcription, user or workspace was deleted but its files were not. Nothing in JustAI uses them.":
    "Sie bleiben übrig, wenn eine Transkription, ein Benutzer oder ein Workspace gelöscht wurde, die Dateien aber nicht. JustAI verwendet sie nirgends mehr.",
  "Nothing to clean up.": "Nichts aufzuräumen.",
  "Size unknown": "Größe unbekannt",
  "Show the {value0} largest": "Die {value0} größten anzeigen",
  "Show files": "Dateien anzeigen",
  "Last cleanup {value0}: {value1} freed.":
    "Zuletzt aufgeräumt am {value0}: {value1} freigegeben.",
  "{value0} could not be removed.": "{value0} konnten nicht entfernt werden.",
  "Files from the last 24 hours are never removed, as they may still be in use.":
    "Dateien der letzten 24 Stunden werden nie entfernt, da sie noch in Gebrauch sein können.",
  "Clean up {value0}": "{value0} aufräumen",
  "Clean up": "Aufräumen",
  "{value0} of {value1} free on the disk":
    "{value0} von {value1} auf dem Datenträger frei",
  "Recordings and videos by workspace": "Aufnahmen und Videos je Workspace",
  "All files without a transcription are permanently deleted. If another JustAI installation uses the same bucket or directory, its files also appear here: do not continue in that case.":
    "Alle Dateien ohne Transkription werden endgültig gelöscht. Nutzt eine andere JustAI-Installation denselben Bucket oder dasselbe Verzeichnis, erscheinen auch deren Dateien hier: Fahre dann nicht fort.",
  "Delete these files?": "Diese Dateien löschen?",
  "No files stored.": "Keine Dateien gespeichert.",
  "View picture": "Bild ansehen",
  "The picture is no longer available.": "Das Bild ist nicht mehr verfügbar.",
  "Picture with the name caption: {value0}":
    "Bild mit der Namenseinblendung: {value0}",
  "Enlarge picture": "Bild vergrößern",
  "Name in the picture": "Name im Bild",
  "Previous picture": "Vorheriges Bild",
  "Next picture": "Nächstes Bild",
  "Connect an AI provider": "KI-Anbieter verbinden",
  "Create your first agent": "Ersten Agenten erstellen",
  Outfit: "Outfit",
  Automatic: "Automatisch",
  "No outfit": "Ohne Outfit",
  Winter: "Winter",
  Spring: "Frühling",
  Easter: "Ostern",
  Summer: "Sommer",
  Autumn: "Herbst",
  Halloween: "Halloween",
  Christmas: "Weihnachten",
  "New Year’s Eve": "Silvester",
  "Seasonal effects are off, so Justy wears no outfit automatically.":
    "Die Jahreszeiten-Effekte sind aus, deshalb trägt Justy automatisch kein Outfit.",
  "Automatic follows the seasons and holidays. While listening, Justy wears headphones instead.":
    "Automatisch richtet sich nach Jahreszeit und Feiertagen. Beim Zuhören trägt Justy stattdessen Kopfhörer.",
  "Shall I show you how?": "Soll ich’s dir zeigen?",
  "Let me show you": "Ich zeig’s dir",
  "Let Justy show you": "Von Justy zeigen lassen",
  "End tour": "Tour beenden",
  "Start again": "Neu starten",
  "Your turn: click the highlighted button.":
    "Du bist dran: Klick auf den markierten Button.",
  "That was the tour. Click me whenever you want to see it again.":
    "Das war die Tour. Klick mich an, wenn du sie noch einmal sehen willst.",
  "I can't find the next step here. It may be on another page, or not available to you.":
    "Ich finde den nächsten Schritt hier nicht. Vielleicht ist er auf einer anderen Seite oder für dich nicht verfügbar.",
  "One moment, I'm looking for the right spot …":
    "Einen Moment, ich suche die richtige Stelle …",
  "AI models live here. Click “Add endpoint” to connect a new one.":
    "Hier findest du alle KI-Modelle. Klick auf „Endpunkt hinzufügen“, um ein neues zu verbinden.",
  "Choose what you are connecting and which provider it comes from.":
    "Wähle, was du verbinden möchtest und von welchem Anbieter es kommt.",
  "Got your provider? Then continue to the connection.":
    "Anbieter gefunden? Dann weiter zur Verbindung.",
  "Give the connection a name and enter the access details. Keys are stored encrypted.":
    "Gib der Verbindung einen Namen und trag die Zugangsdaten ein. Schlüssel werden verschlüsselt gespeichert.",
  "When you continue, JustAI checks whether the provider can be reached.":
    "Beim Weitergehen prüft JustAI, ob der Anbieter erreichbar ist.",
  "Pick the models above, then save. After that the endpoint is ready for chats.":
    "Wähle oben die Modelle aus und speichere. Danach kannst du den Endpunkt nutzen.",
  "This is where your agents live. Click here to create a new one.":
    "Hier wohnen deine Agenten. Klick hier, um einen neuen zu erstellen.",
  "Give your agent a name that tells you what it is for.":
    "Gib deinem Agenten einen Namen, der sagt, wofür er da ist.",
  "Most important: describe its task, its tone and what it must not do.":
    "Das Wichtigste: Beschreib seine Aufgabe, seinen Ton und was er nicht tun darf.",
  "Choose the model it works with. The workspace default is a good start.":
    "Wähle das Modell, mit dem er arbeitet. Der Workspace-Standard ist ein guter Anfang.",
  "With a name and instructions filled in, you can create your agent here.":
    "Sobald Name und Anweisungen ausgefüllt sind, kannst du deinen Agenten hier erstellen.",
  "Every recording starts here. Click “New live session”.":
    "Hier beginnt jede Aufnahme. Klick auf „Neue Live-Sitzung“.",
  "What should I listen to? For a conversation in the room, choose the microphone.":
    "Was soll mitgeschrieben werden? Für ein Gespräch im Raum wählst du das Mikrofon.",
  "Continue to set up the source.": "Weiter geht’s zum Einrichten der Quelle.",
  "Check the settings of your source. Nothing is recorded yet.":
    "Prüf die Einstellungen deiner Quelle. Es wird noch nichts aufgenommen.",
  "All set? Then continue.": "Alles eingestellt? Dann weiter.",
  "Choose when to record the stream, then continue.":
    "Wähle, wann der Stream aufgenommen wird, und geh dann weiter.",
  "The recording only begins when you click here. The button stays locked while no transcription endpoint is available.":
    "Erst mit diesem Klick beginnt die Aufnahme. Ohne verfügbaren Transkriptions-Endpunkt bleibt der Button gesperrt.",
  "Get more out of a transcript": "Transkript auswerten",
  "Record a Bundestag sitting": "Bundestagssitzung aufzeichnen",
  "Subscribe to Bundestag topics": "Bundestag-Themen abonnieren",
  "Add a speaker": "Sprecher hinzufügen",
  "Your recordings live here. Click “Add recording” to upload a new one.":
    "Hier findest du deine Aufnahmen. Klick auf „Aufnahme hinzufügen“, um eine neue hochzuladen.",
  "Choose your video, or drop it right here.":
    "Wähle dein Video aus oder zieh es direkt hierher.",
  "JustAI can separate speakers and recognize their names. The defaults work for most recordings.":
    "JustAI kann Sprecher trennen und ihre Namen erkennen. Die Voreinstellungen passen für die meisten Aufnahmen.",
  "With a video chosen, the upload starts here. The button stays locked while no transcription endpoint is available.":
    "Sobald ein Video gewählt ist, startest du hier den Upload. Ohne verfügbaren Transkriptions-Endpunkt bleibt der Button gesperrt.",
  "Open a finished transcript.": "Öffne ein fertiges Transkript.",
  "Who said what? Open the speakers here.":
    "Wer hat was gesagt? Öffne hier die Sprecher.",
  "Check the speakers and give them their real names. The names then appear everywhere in the transcript.":
    "Prüf die Sprecher und gib ihnen ihre echten Namen. Sie erscheinen dann überall im Transkript.",
  "Now open the summary.": "Öffne jetzt die Zusammenfassung.",
  "Create a summary here or adjust the one you have. You choose what goes into it.":
    "Erstelle hier eine Zusammenfassung oder passe die vorhandene an. Du entscheidest, was hineinkommt.",
  "And this is where you download the transcript, with the summary if you like.":
    "Und hier lädst du das Transkript herunter, auf Wunsch mit Zusammenfassung.",
  "This tour needs a finished transcript. Transcribe a recording first, or choose another one from the list.":
    "Für diese Tour brauchst du ein fertiges Transkript. Transkribiere zuerst eine Aufnahme oder wähle eine andere aus der Liste.",
  "JustAI can follow a sitting on its own. Click “Record a sitting”.":
    "JustAI kann eine Sitzung selbstständig aufzeichnen. Klick auf „Sitzung aufzeichnen“.",
  "Choose the livestream as the source for a sitting.":
    "Wähle für eine Sitzung den Livestream als Quelle.",
  "Continue to choose the stream.": "Weiter geht’s zur Auswahl des Streams.",
  "Pick the Bundestag stream or paste its link. JustAI checks it right away.":
    "Wähle den Bundestag-Stream oder füge seinen Link ein. JustAI prüft ihn sofort.",
  "Stream ready? Then continue.": "Stream bereit? Dann weiter.",
  "Choose the Bundestag sitting. You can record all of it or tick only the topics you care about.":
    "Wähle die Bundestagssitzung. Du kannst sie ganz aufnehmen oder nur die Themen anhaken, die dich interessieren.",
  "Continue to the last options.": "Weiter zu den letzten Optionen.",
  "Create the session here. JustAI records on the server, so you can close the browser.":
    "Erstelle die Sitzung hier. JustAI nimmt auf dem Server auf, du kannst den Browser also schließen.",
  "A subscription takes its stream and settings from a sitting. Open one you recorded from the livestream.":
    "Ein Abo übernimmt Stream und Einstellungen einer Sitzung. Öffne eine, die du per Livestream aufgezeichnet hast.",
  "Open the topics of the sitting.": "Öffne die Themen der Sitzung.",
  "Here JustAI can record matching topics of coming sittings for you.":
    "Hier kann JustAI passende Themen kommender Sitzungen für dich aufnehmen.",
  "Enter your keywords, separated by commas. Below you see which coming topics match.":
    "Gib deine Stichwörter mit Kommas getrennt ein. Darunter siehst du, welche kommenden Themen passen.",
  "Subscribe here. JustAI then plans the matching recordings on its own.":
    "Hier schließt du das Abo ab. JustAI plant passende Aufnahmen dann von selbst.",
  "A subscription starts from a sitting that you recorded from the livestream. Record one first, or open another one.":
    "Ein Abo legst du aus einer Sitzung an, die du per Livestream aufgezeichnet hast. Zeichne zuerst eine auf oder öffne eine andere.",
  "The library recognizes voices in later recordings. Click “New speaker”.":
    "Mit der Bibliothek erkennt JustAI Stimmen in späteren Aufnahmen. Klick auf „Sprecher anlegen“.",
  "Enter the name that should appear in transcripts. The other details are optional.":
    "Gib den Namen ein, der in Transkripten erscheinen soll. Alle weiteren Angaben sind freiwillig.",
  "Save the profile. The voice sample comes next.":
    "Speichere das Profil. Danach kommt die Hörprobe.",
  "Open the profile that should get a voice sample.":
    "Öffne das Profil, das eine Hörprobe bekommen soll.",
  "Upload or record a clear sample with only this voice. Please ask the person for consent first.":
    "Lade eine klare Aufnahme mit nur dieser Stimme hoch oder nimm sie auf. Hol dir vorher das Einverständnis der Person.",
  "I can't find this here. You may not be allowed to edit this library. Your workspace admins can change that.":
    "Das finde ich hier nicht. Vielleicht darfst du diese Bibliothek nicht bearbeiten. Deine Workspace-Admins können das ändern.",
  "Set up a live transcription": "Live-Transkription starten",
  "Not available here": "Hier nicht verfügbar",
  "Thinking time": "Denktiefe",
  Fast: "Schnell",
  Thorough: "Gründlich",
  "Click for automatic": "Klick für Automatisch",
  "Thought process": "Gedankengang",
  "Temporary chat": "Temporärer Chat",
  "Export chat": "Chat exportieren",
  "Temporary chat: not in your history, no memories, and deleted when you leave it.":
    "Temporärer Chat: nicht im Verlauf, ohne Erinnerungen und gelöscht, sobald du ihn verlässt.",
  "Summarizing older messages…": "Ältere Nachrichten werden zusammengefasst…",
  "{value0} older messages summarized":
    "{value0} ältere Nachrichten zusammengefasst",
  "The model reads a summary instead of these messages. Your chat stays complete.":
    "Das Modell liest statt dieser Nachrichten eine Zusammenfassung. Dein Chat bleibt vollständig.",
  "Older messages could not be summarized. This answer only considers the latest ones.":
    "Ältere Nachrichten konnten nicht zusammengefasst werden. Diese Antwort berücksichtigt nur die neuesten.",
  "The chat could not be exported.": "Der Chat konnte nicht exportiert werden.",
  "The chat could not be exported as a PDF. Try Markdown instead.":
    "Der Chat konnte nicht als PDF exportiert werden. Versuch es mit Markdown.",
  "More control over your chats": "Mehr Kontrolle über deine Chats",
  "Long chats keep their thread because older messages are summarized. Watch the model think and choose how long it does, start a temporary chat that is not kept, and export a chat as Markdown or PDF.":
    "Lange Chats behalten den Faden, weil ältere Nachrichten zusammengefasst werden. Sieh dem Modell beim Denken zu und wähle, wie gründlich es das tut, starte einen temporären Chat, der nicht aufbewahrt wird, und exportiere Chats als Markdown oder PDF.",
  "Voice devices": "Sprachgeräte",
  "Talk to JustAI through a smart speaker.":
    "Mit JustAI über einen smarten Lautsprecher sprechen.",
  "Talk to JustAI through a smart speaker":
    "Mit JustAI über einen smarten Lautsprecher sprechen",
  "Connect a voice device with the code on its screen. It answers with your models and tools, and you choose its voice and language in your profile.":
    "Verbinde ein Sprachgerät mit dem Code auf seinem Bildschirm. Es antwortet mit deinen Modellen und Tools; Stimme und Sprache wählst du im Profil.",
  "Add a voice device": "Sprachgerät hinzufügen",
  Answers: "Antworten",
  "Speech recognition": "Spracherkennung",
  "Speech output": "Sprachausgabe",
  "Voice devices could not be loaded.":
    "Sprachgeräte konnten nicht geladen werden.",
  "Voice device connected.": "Sprachgerät verbunden.",
  "Voice device saved.": "Sprachgerät gespeichert.",
  "Voice device removed.": "Sprachgerät entfernt.",
  "The voice device could not be added.":
    "Das Sprachgerät konnte nicht hinzugefügt werden.",
  "The voice device could not be saved.":
    "Das Sprachgerät konnte nicht gespeichert werden.",
  "The voice device could not be removed.":
    "Das Sprachgerät konnte nicht entfernt werden.",
  "Talk to JustAI through a smart speaker. A device answers as you, in the workspace it was added in, and its chats appear in your history.":
    "Sprich mit JustAI über einen smarten Lautsprecher. Ein Gerät antwortet in deinem Namen in dem Workspace, in dem du es hinzugefügt hast. Seine Chats erscheinen in deinem Verlauf.",
  "You have no voice devices in this workspace yet.":
    "Du hast in diesem Workspace noch keine Sprachgeräte.",
  "Not connected yet": "Noch nicht verbunden",
  "Add device": "Gerät hinzufügen",
  "Copy the device token": "Geräte-Token kopieren",
  "This is the only time the token is shown. Enter it on the device.":
    "Das Token wird nur dieses eine Mal angezeigt. Gib es auf dem Gerät ein.",
  "Add voice device": "Sprachgerät hinzufügen",
  "For devices that cannot show a code. You get a token to enter on the device.":
    "Für Geräte, die keinen Code anzeigen können. Du bekommst ein Token, das du auf dem Gerät eingibst.",
  "The device shows a code when it is ready to be connected. Only enter codes from a device in front of you.":
    "Das Gerät zeigt einen Code, sobald es verbunden werden kann. Gib nur Codes von einem Gerät ein, das vor dir steht.",
  "Code on the device": "Code auf dem Gerät",
  "For example Kitchen": "Zum Beispiel Küche",
  "Use a code instead": "Stattdessen Code verwenden",
  "Use a token instead": "Stattdessen Token verwenden",
  "Voice device settings": "Einstellungen des Sprachgeräts",
  "Changes apply from the next time you talk to the device.":
    "Änderungen gelten, sobald du das nächste Mal mit dem Gerät sprichst.",
  "Spoken language": "Gesprochene Sprache",
  "For example: We live in Hamburg.": "Zum Beispiel: Wir wohnen in Hamburg.",
  "Check the wake word twice": "Aktivierungswort doppelt prüfen",
  "JustAI listens to the wake word again and ignores conversations that only sounded like it.":
    "JustAI hört sich das Aktivierungswort noch einmal an und ignoriert Gespräche, die nur so klangen.",
  "Keep listening after an answer": "Nach einer Antwort weiter zuhören",
  "Ask a follow-up question without saying the wake word again.":
    "Stelle eine Anschlussfrage, ohne das Aktivierungswort zu wiederholen.",
  "Speak reminders": "Erinnerungen aussprechen",
  "The device announces your reminders when they are due, until somebody confirms them.":
    "Das Gerät sagt deine Erinnerungen an, wenn sie fällig sind, bis jemand sie bestätigt.",
  "Known voices": "Bekannte Stimmen",
  "Voice devices can tell who is speaking and keep people’s chats apart. JustAI keeps an encrypted voiceprint for this, no recordings.":
    "Sprachgeräte können erkennen, wer spricht, und trennen die Chats der Personen. JustAI speichert dafür einen verschlüsselten Stimmabdruck, keine Aufnahmen.",
  "No voice is known yet. Say “Learn my voice” to a device to start.":
    "Noch ist keine Stimme bekannt. Sag zu einem Gerät „Lerne meine Stimme“, um zu beginnen.",
  "Not finished yet": "Noch nicht fertig",
  "Learnt on {value0}": "Gelernt am {value0}",
  "Delete the voice of {value0}": "Stimme von {value0} löschen",
  "Voice deleted.": "Stimme gelöscht.",
  "The voice could not be deleted.": "Die Stimme konnte nicht gelöscht werden.",
  "Your voice devices no longer recognise {value0}. The voice can be learnt again at any time.":
    "Deine Sprachgeräte erkennen {value0} nicht mehr. Die Stimme lässt sich jederzeit neu lernen.",
  "Delete voice?": "Stimme löschen?",
  "Voice devices at home": "Sprachgeräte im Haushalt",
  "Voice devices now speak your reminders, send answers to your phone and can tell who is talking once they have learnt a voice.":
    "Sprachgeräte sagen jetzt deine Erinnerungen an, schicken Antworten aufs Handy und erkennen, wer spricht, sobald sie eine Stimme gelernt haben.",
  "Open voice devices": "Sprachgeräte öffnen",
  "“{value0}” can no longer talk to JustAI until you add it again. Its chats are kept.":
    "„{value0}“ kann nicht mehr mit JustAI sprechen, bis du es wieder hinzufügst. Die Chats bleiben erhalten.",
  "Remove voice device?": "Sprachgerät entfernen?",
  "The code is wrong or has expired. Check the code on the device.":
    "Der Code ist falsch oder abgelaufen. Prüfe den Code auf dem Gerät.",
  "Speaking voice": "Stimme",
} as const
