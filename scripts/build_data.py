#!/usr/bin/env python3
"""
Erzeugt public/data/peaks.json – alle Gipfel und Hütten Südtirols aus OpenStreetMap,
inklusive Schwierigkeit (SAC-Skala der Wege am Gipfel) und geschätzter Höhe, wo OSM keine hat.

Läuft wöchentlich per GitHub Action (.github/workflows/data.yml) und lokal mit:
    pip install requests pillow
    python3 scripts/build_data.py
"""
from __future__ import annotations

import io
import json
import math
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
GEO_FILE = ROOT / "src" / "data" / "geo.json"
OUT_FILE = ROOT / "public" / "data" / "peaks.json"

BBOX = "46.21,10.38,47.10,12.48"
MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
DEM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
UA = {"User-Agent": "gipfelkarte-suedtirol/1.0 (github.com/julian-wachtler/gipfelkarte)"}

# Schwierigkeit: 1–6 = SAC T1–T6, 7 = Klettersteig, 8 = Weg ohne Bewertung, 0 = kein Weg
SAC = {"hiking": 1, "mountain_hiking": 2, "demanding_mountain_hiking": 3,
       "alpine_hiking": 4, "demanding_alpine_hiking": 5, "difficult_alpine_hiking": 6}


def log(msg: str) -> None:
    print(msg, flush=True)


# ---------------------------------------------------------------- Overpass
def overpass(query: str, timeout: int = 200) -> list[dict]:
    """Fragt die Overpass-Spiegel der Reihe nach ab, mit Wartezeiten bei Überlastung."""
    errors = []
    for attempt, wait in enumerate([0, 30, 90, 180]):
        if wait:
            log(f"  Server ausgelastet – warte {wait} s …")
            time.sleep(wait)
        for url in MIRRORS:
            host = url.split("/")[2]
            try:
                r = requests.post(url, data={"data": query}, headers=UA, timeout=timeout)
                if r.ok and r.text.lstrip().startswith("{"):
                    j = r.json()
                    if j.get("elements") or not j.get("remark"):
                        log(f"  {host}: {len(j['elements'])} Elemente")
                        return j["elements"]
                    errors.append(f"{host}: {j.get('remark')}")
                else:
                    errors.append(f"{host}: HTTP {r.status_code}")
            except requests.RequestException as e:
                errors.append(f"{host}: {e.__class__.__name__}")
        log(f"  Versuch {attempt + 1} fehlgeschlagen: {errors[-len(MIRRORS):]}")
    raise RuntimeError("Overpass nicht erreichbar:\n" + "\n".join(errors))


# ---------------------------------------------------------------- Geometrie
def in_ring(x: float, y: float, ring: list) -> bool:
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def in_polys(x: float, y: float, polys: list) -> bool:
    return any(in_ring(x, y, p[0]) and not any(in_ring(x, y, h) for h in p[1:]) for p in polys)


def dist_m(lon1, lat1, lon2, lat2) -> float:
    return math.hypot((lon2 - lon1) * 111320 * math.cos(math.radians(lat1)), (lat2 - lat1) * 110540)


def num(s) -> int:
    import re
    m = re.search(r"\d+(\.\d+)?", str(s or "").replace(",", "."))
    return round(float(m.group(0))) if m else 0


# ---------------------------------------------------------------- Geländemodell
_tiles: dict = {}


def dem_tile(z: int, x: int, y: int):
    from PIL import Image
    key = (z, x, y)
    if key not in _tiles:
        try:
            r = requests.get(DEM_URL.format(z=z, x=x, y=y), headers=UA, timeout=30)
            r.raise_for_status()
            _tiles[key] = Image.open(io.BytesIO(r.content)).convert("RGB").load()
        except Exception:
            _tiles[key] = None
    return _tiles[key]


def estimate_ele(lon: float, lat: float, z: int = 12) -> int:
    """Höchster Punkt im 5×5-Pixel-Umkreis (Gipfel liegen oft zwischen zwei Pixeln)."""
    n = 2 ** z
    fx = (lon + 180) / 360 * n
    lr = math.radians(lat)
    fy = (1 - math.log(math.tan(lr) + 1 / math.cos(lr)) / math.pi) / 2 * n
    px = dem_tile(z, int(fx), int(fy))
    if px is None:
        return 0
    cx, cy = int((fx % 1) * 256), int((fy % 1) * 256)
    best = 0.0
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            r, g, b = px[min(255, max(0, cx + dx)), min(255, max(0, cy + dy))]
            best = max(best, r * 256 + g + b / 256 - 32768)
    return round(best)


# ---------------------------------------------------------------- Hauptteil
def main() -> int:
    geo = json.loads(GEO_FILE.read_text(encoding="utf-8"))
    buf = geo["buf"]

    log("1/3 Gipfel und Hütten …")
    el = overpass(f'[out:json][timeout:180];(node["natural"="peak"]({BBOX});'
                  f'node["tourism"="alpine_hut"]({BBOX});way["tourism"="alpine_hut"]({BBOX}););out center tags;')
    peaks, huts = [], []
    for e in el:
        t = e.get("tags", {})
        lat = e.get("lat", e.get("center", {}).get("lat"))
        lon = e.get("lon", e.get("center", {}).get("lon"))
        if lat is None or not in_polys(lon, lat, buf):
            continue
        name = t.get("name:de") or t.get("name") or ""
        if t.get("natural") == "peak":
            p = {"id": f"n{e['id']}", "name": name, "ele": num(t.get("ele")),
                 "lat": round(lat, 6), "lon": round(lon, 6)}
            if t.get("name:it") and t["name:it"] != name:
                p["it"] = t["name:it"]
            if t.get("wikipedia"):
                p["wiki"] = t["wikipedia"]
            peaks.append(p)
        else:
            huts.append({"name": name or "Hütte", "ele": num(t.get("ele")),
                         "lat": round(lat, 6), "lon": round(lon, 6)})
    log(f"  {len(peaks)} Gipfel, {len(huts)} Hütten in Südtirol")

    missing = [p for p in peaks if not p["ele"]]
    log(f"2/3 Schätze {len(missing)} fehlende Höhen aus dem Geländemodell …")
    for p in missing:
        p["ele"] = estimate_ele(p["lon"], p["lat"])
        p["est"] = True
    peaks = [p for p in peaks if p["ele"] > 0]

    log("3/3 Schwierigkeit aus den Wegen am Gipfel …")
    el = overpass(f'[out:json][timeout:180];node["natural"="peak"]({BBOX})->.p;'
                  f'way(around.p:100)["highway"~"^(path|footway|track|via_ferrata|steps|bridleway)$"]->.w;'
                  f'.w out body;node(w.w)(around.p:100);out skel;')
    near = {e["id"]: e for e in el if e["type"] == "node"}
    G = 0.003
    grid: dict = {}
    for p in peaks:
        grid.setdefault((math.floor(p["lon"] / G), math.floor(p["lat"] / G)), []).append(p)

    def easy(r: int) -> float:          # für "leichtester Zustieg"
        return 4.5 if r == 7 else 9 if r == 8 else r

    best: dict = {}
    for w in el:
        if w["type"] != "way":
            continue
        t = w.get("tags", {})
        if t.get("highway") == "via_ferrata" or t.get("via_ferrata_scale"):
            r = 7
        elif t.get("sac_scale") in SAC:
            r = SAC[t["sac_scale"]]
        else:
            r = 1 if t.get("highway") in ("track", "footway", "steps", "bridleway") else 8
        for nid in w.get("nodes", []):
            nd = near.get(nid)
            if not nd:
                continue
            gx, gy = math.floor(nd["lon"] / G), math.floor(nd["lat"] / G)
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    for p in grid.get((gx + a, gy + b), []):
                        if dist_m(p["lon"], p["lat"], nd["lon"], nd["lat"]) <= 100 and (
                                p["id"] not in best or easy(r) < easy(best[p["id"]])):
                            best[p["id"]] = r
    for p in peaks:
        p["d"] = best.get(p["id"], 0)

    peaks.sort(key=lambda p: -p["ele"])
    data = {"peaks": peaks, "huts": huts}
    if OUT_FILE.exists():
        old = json.loads(OUT_FILE.read_text(encoding="utf-8"))
        if {"peaks": old.get("peaks"), "huts": old.get("huts")} == data:
            log("Keine Änderungen.")
            return 0
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    out = {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "source": "© OpenStreetMap-Mitwirkende (ODbL)", **data}
    OUT_FILE.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log(f"Geschrieben: {OUT_FILE.name} ({OUT_FILE.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
