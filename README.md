# Kays FitnessApp

Persönliches Trainingstagebuch als installierbare Web-App (PWA). Läuft offline, ohne Konto und ohne Server. Alle Daten liegen im Browser des Geräts (IndexedDB).

## Starten

```bash
npm install
npm run dev        # Entwicklung
npm run build      # fertige App nach dist/
npm run preview    # fertige App lokal ansehen
```

## Auf Android installieren

Eine PWA lässt sich nur über HTTPS installieren. Der Inhalt von `dist/` läuft auf jedem statischen Webspace, auch in einem Unterordner.

Mit GitHub Pages: Projekt in ein Repository auf den Branch `main` pushen und unter *Settings → Pages → Source* „GitHub Actions“ wählen. Der Workflow testet, baut und veröffentlicht die App. Danach die Adresse in Chrome öffnen und *Menü → App installieren* wählen. Die Adresse ist öffentlich und enthält die Gerätefotos aus `public/geraete`, aber keine Trainingsdaten.

Die Daten hängen an der Adresse: Vor einem Umzug unter *Einstellungen → Datensicherung* exportieren und danach importieren.

## Rechenregeln

- **Volumen:** Gewicht × Wiederholungen der erledigten Sätze. Bei einseitigen Übungen zählen links und rechts einzeln, Haltezeiten gar nicht.
- **Trainingsdauer:** Unterbrechungen über 30 Minuten zählen nicht mit. Der Wert ist beim Abschluss änderbar.
- **Steigerungsvorschlag:** erst nach zwei Trainings mit gleichem Gewicht und voller Wiederholungszahl in allen Sätzen, nie bei notierten Beschwerden, unsauberer Technik oder weniger als zwei Wiederholungen Reserve, nie automatisch. Gewichtsschritte und feste Gewichte sind pro Gerät einstellbar.
- **Status:** Geplant, In Bearbeitung, Abgeschlossen, Übersprungen, Ersetzt, Abgebrochen. Nur Abgeschlossenes zählt als erledigt.
- **Ersetzen:** Jede Übung behält ihre eigene Historie, Gewichte werden nie übertragen.
- **Analyse:** Arbeitssätze zählen für die Hauptmuskeln, ohne Mobilität und Cardio. Hinweise auf Ungleichgewichte erscheinen erst ab vier Trainings über zehn Tage.
- **Historie:** Jedes Training speichert eine eigene Kopie von Übungen und Werten. Planänderungen wirken nicht zurück.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/data/seed.ts` | Startvorlage: Geräte, Trainingsplan, Einstellungen |
| `src/data/catalog.ts` | Übungskatalog mit Anleitungen und Alternativen |
| `src/data/migrate.ts` | Umstellung älterer Datenbanken und Sicherungen |
| `src/lib/` | Datenbank, Berechnungen, Analyse, Alternativen, Sicherung |
| `src/stores/` | Daten, laufendes Training, Pausentimer |
| `src/views/`, `src/components/` | Oberfläche |
| `tests/`, `e2e/` | Logiktests (`npm test`), Browsertests (`npm run test:e2e`, benötigt Playwright mit Chromium) |

Ändert sich das Datenschema, `SCHEMA_VERSION` in `src/data/migrate.ts` erhöhen und in `migrate` einen Schritt ergänzen. Derselbe Schritt gilt für Datenbank und Sicherungen. `tests/migration.test.ts` prüft ihn gegen den Stand von Version 1.
