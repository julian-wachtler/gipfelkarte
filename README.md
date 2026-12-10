# Gipfelkarte Südtirol

Interaktive 3D-Karte aller Gipfel Südtirols: Filter nach Höhe, Tal, Schwierigkeit, Lawinengefahr und Schnee, Aufstiege mit Gehzeit, Gipfelwetter, Gipfelbuch, Sonne & Schatten im Zeitraffer, weiteste Fernsicht vom Gipfel und ein Kamera-Gipfelsucher.

**Live:** https://julian-wachtler.github.io/gipfelkarte/

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173, auch im WLAN erreichbar
npm run build      # fertige Seite in dist/
```

Kamera, GPS und Kompass funktionieren nur über https oder `localhost`. Zum Testen am Handy also die Live-Seite verwenden.

## Daten

```bash
pip install requests pillow
npm run data       # = python3 scripts/build_data.py → public/data/peaks.json
```

Die GitHub Action **Daten aktualisieren** läuft jeden Montag und committet neue Daten. Danach baut **Deploy** die Seite neu. Ohne `peaks.json` lädt die Seite die Daten live aus Overpass (Ersatz: Wikidata).

| Was | Quelle | Wann |
|---|---|---|
| Gipfel, Hütten, Schwierigkeit | OpenStreetMap über Overpass | wöchentlich vorab |
| Aufstiege und Wegenetz | OpenStreetMap über Overpass | live je Gipfel |
| Landesgrenze, Gemeinden, Täler | ISTAT/openpolis → `src/data/geo.json` | fest |
| Lawinengefahr | Euregio-Lawinenreport (CAAMLv6) | live |
| Webcams | foto-webcam.eu → `public/data/webcams.json` (`npm run webcams`) | bei Bedarf |
| Täler & Orte (Panorama) | OpenStreetMap → `public/data/places.json` (`npm run places`) | wöchentlich vorab |
| Seen, Pässe & Jöcher (Quiz) | OpenStreetMap → `public/data/quiz.json` (`npm run quiz`) | wöchentlich vorab |
| Alpengipfel ab 2.800 m (Fernsicht) | OpenStreetMap → `public/data/far.json` (`npm run far`) | wöchentlich vorab |
| Klimawerte für Tourentage | Open-Meteo-Archiv | live |
| Schnee, Gipfelwetter | Open-Meteo | live |
| Regenradar (letzte 2 Stunden) | RainViewer | live |
| Satellitenbild der letzten 7 Tage | NASA EOSDIS GIBS (VIIRS) | live |
| 3D-Gelände | Mapterhorn | live |
| Höhen für Berechnungen (Sichtlinien, Schatten, Fernsicht) | AWS Terrain Tiles (Terrarium) | live |
| Orthofoto 2023, Relief 0,5 m | Land Südtirol, CC0 | live |
| Kartenstil | OpenFreeMap | live |

## Aufbau

```
index.html            Markup
src/main.js           Einstieg, ruft die init()-Funktionen auf
src/config.js         URLs, Farben, Skalen
src/state.js          gemeinsamer Zustand (S), Filter (ui), Gipfelbuch
src/map.js            Karte, Ebenen, Färbung, Filterlogik
src/list.js           Gipfelliste und Zähler
src/card.js           Gipfel-Details und Wetter
src/routes.js         Aufstiege: Routing auf dem OSM-Wegenetz, Gehzeit nach DIN 33466
src/ar.js             Kamera-Gipfelsucher mit Horizont und Sichtbarkeitstest
src/dem.js            Geländemodell-Kacheln (Höhenabfragen)
src/sunshade.js       Sonne & Schatten: Zeitregler, Schattenebene, Sonnenzeiten am Punkt
src/farview.js        Weiteste Fernsicht vom Gipfel
src/radar.js          Regenradar: Niederschlag der letzten 2 Stunden zum Abspielen
src/wxtab.js          Haupt-Tab „Wetter“: schaltet zwischen Regenradar, Satellitenbild und Sonne & Schatten um
src/orbit.js          Satellitenbild von heute (NASA), letzte 7 Tage zum Durchblättern
src/terrainworker.js  Web Worker: Schattenkacheln, Sonnenzeiten, Fernsicht aus dem Geländemodell
src/geo.js            Punkt-in-Polygon, Gemeinde- und Talzuordnung
src/mobile.js         Bottom-Sheets, Snap-Punkte, Aktionsknöpfe
src/controls.js       Filter- und Knopf-Verdrahtung
src/data/*.js         Gipfel, Schwierigkeit, Lawinen, Schnee
src/styles/*.css      Styles; mobile.css kommt zuletzt
scripts/build_data.py Datenpipeline
```

## GitHub Pages einrichten (einmalig)

Unter **Settings → Pages → Source** „**GitHub Actions**“ auswählen. Jeder Push auf `main` veröffentlicht die Seite dann automatisch.

## Hinweis

Schwierigkeit, Gehzeiten, Schnee und Lawinenstufen dienen nur der Orientierung. Vor jeder Tour offizielle Quellen prüfen (avalanche.report, Wetterdienst, AVS).
