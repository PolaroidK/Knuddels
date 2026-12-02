# Architektur

## Technisches Konzept

Michasecke ist für die ES5-Laufzeit von Knuddels modular aufgebaut. `main.js` dient ausschließlich als Composition Root: Es lädt Module, erzeugt Abhängigkeiten und registriert die Plattform-Hooks. Fachlogik, Persistenz, Projektionen, Transport und Clientoberfläche bleiben voneinander getrennt.

```text
Controller -> Use Case -> Domain
                    \-> Repository

Domain-Ergebnis -> Projection -> Transport -> Client
```

Der Client beginnt mit einer kleinen HTML-Shell. State, API-Transport, Navigation, Interaktionen, Templates, Komponenten, Ansichten und Styles liegen in getrennten Modulen. Jede Ansicht fordert nur die Daten an, die sie tatsächlich benötigt; Listen werden begrenzt oder paginiert übertragen.


## Quellen und Auslieferung

Innerhalb der Bereichswurzel `project/michasecke/` liegen Backend und Client unter
`project/src/`, Konfiguration unter `project/config/`, npm-Metadaten unter
`project/`. Temporäre Build- und Prüfkandidaten liegen unter `build/michasecke/`
im Repository-Stamm. `build/michasecke/dist/` bleibt das vollständige erzeugte FTP-Root. Die vorhandenen PNG- und WAV-Assets werden unverändert übernommen.
