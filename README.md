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

- **Volumen:** Gewicht × Wiederholungen der erledigten Sätze. Übungen „je Arm/Seite“ zählen doppelt.
- **Trainingsdauer:** Unterbrechungen über 30 Minuten zählen nicht mit. Der Wert ist beim Abschluss änderbar.
- **Steigerungsvorschlag:** erst nach zwei Trainings mit gleichem Gewicht und voller Wiederholungszahl in allen Sätzen, nie bei notierten Beschwerden, nie automatisch.
- **Historie:** Jedes Training speichert eine eigene Kopie von Übungen und Werten. Planänderungen wirken nicht zurück.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/data/seed.ts` | Startvorlage: Geräte, Übungen, Trainingsplan |
| `src/lib/` | Datenbank mit Migrationen, Berechnungen, Sicherung |
| `src/stores/` | Daten, laufendes Training, Pausentimer |
| `src/views/`, `src/components/` | Oberfläche |
| `tests/`, `e2e/` | Logiktests (`npm test`), Browsertests (`npm run test:e2e`, benötigt Playwright mit Chromium) |

Ändert sich das Datenschema, `DB_VERSION` in `src/lib/db.ts` erhöhen und in `upgrade` einen Schritt ergänzen.
