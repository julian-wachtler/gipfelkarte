#!/usr/bin/env python3
"""
Erzeugt public/data/quiz.json – Seen sowie Pässe und Jöcher in Südtirol aus OpenStreetMap,
für die Quiz-Kategorien „Seen“ und „Pässe & Jöcher“.

    pip install requests
    python3 scripts/build_quiz.py
"""
from __future__ import annotations

import json
import math
import re
from datetime import datetime, timezone

from build_data import BBOX, GEO_FILE, ROOT, in_polys, log, num, overpass

OUT_FILE = ROOT / "public" / "data" / "quiz.json"

MIN_LAKE_HA = 0.5                                   # kleinere Gewässer sind meist Tümpel oder Becken
TECHNICAL = re.compile(r"speicher|becken|beregn|lösch|reservoir|bewässer|konsortium|saugstelle|schwimmbad|"
                       r"trinkwasser|beschneiung|auffang|klärteich|fischzucht|vasca|bacino", re.I)
PASS_WORD = re.compile(r"joch|jöchl|pass|sattel|passo|giogo|sella|jú|ju de", re.I)
IT_START = re.compile(r"^(passo|forcella|forc\.|sella|giogo|bocchetta|lago|laghi|bacino|colle|cima)\b", re.I)


def ring_area(pts: list[tuple[float, float]]) -> float:
    """Fläche in m² (Gaußsche Trapezformel auf lokaler Projektion)."""
    k = math.cos(math.radians(pts[0][1])) * 111320
    return abs(sum(x1 * k * y2 * 110540 - x2 * k * y1 * 110540
                   for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


def names(t: dict) -> tuple[str, str, list[str]]:
    """Anzeigename (deutsch), italienischer Name und alle Namen, die im Quiz als richtig gelten.
    OSM führt in Südtirol oft „Deutsch - Italiano“ (manchmal umgekehrt, manchmal ladinisch) im Feld name."""
    raw = t["name"]
    parts = [p.strip() for p in re.split(r"\s+[-–/]\s+", raw) if p.strip()]
    de = t.get("name:de") or next((p for p in parts if not IT_START.match(p)), parts[0])
    it = t.get("name:it") or next((p for p in parts if IT_START.match(p)), "")
    every = {de, it, t.get("name:lld", ""), *parts}
    return de, it if it != de else "", sorted(n for n in every if n)


def main() -> None:
    border = json.loads(GEO_FILE.read_text(encoding="utf-8"))["border"]
    log("Lade Seen, Pässe und Jöcher aus OpenStreetMap …")
    water = '["natural"="water"]["water"~"^(lake|reservoir)$"]["name"]'
    q = (f'[out:json][timeout:180];(way{water}({BBOX});relation{water}({BBOX});'
         f'node["mountain_pass"="yes"]["name"]({BBOX});node["natural"="saddle"]["name"]({BBOX}););out geom tags;')
    lakes, passes = [], []
    for e in overpass(q):
        t = e.get("tags", {})
        if t.get("natural") == "water":
            if e["type"] == "way" and e.get("geometry"):
                pts = [(p["lon"], p["lat"]) for p in e["geometry"]]
                area = ring_area(pts)
                lon, lat = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
            elif e.get("bounds"):                   # Relationen liefert Overpass hier nur mit Umriss-Box
                b = e["bounds"]
                lon, lat = (b["minlon"] + b["maxlon"]) / 2, (b["minlat"] + b["maxlat"]) / 2
                area = 0.5 * (b["maxlon"] - b["minlon"]) * math.cos(math.radians(lat)) * 111320 \
                    * (b["maxlat"] - b["minlat"]) * 110540
            else:
                continue
            if area < MIN_LAKE_HA * 1e4 or TECHNICAL.search(t["name"]) or not in_polys(lon, lat, border):
                continue
            de, it, every = names(t)
            lakes.append({"name": de, "it": it, "names": every, "lon": round(lon, 5), "lat": round(lat, 5),
                          "ha": round(area / 1e4, 1)})
        else:
            if not in_polys(e["lon"], e["lat"], border):
                continue
            if t.get("mountain_pass") != "yes" and not PASS_WORD.search(t["name"]):
                continue                            # Scharten u. ä. nur, wenn als Übergang getaggt
            de, it, every = names(t)
            passes.append({"name": de, "it": it, "names": every, "lon": round(e["lon"], 5),
                           "lat": round(e["lat"], 5), "ele": num(t.get("ele"))})
    for lst in (lakes, passes):
        lst.sort(key=lambda p: (p["name"], p["lon"], p["lat"]))
    data = {"lakes": lakes, "passes": passes}
    if OUT_FILE.exists() and {k: v for k, v in json.loads(OUT_FILE.read_text(encoding="utf-8")).items()
                              if k != "generated"} == data:
        log("Keine Änderungen.")
        return
    OUT_FILE.write_text(json.dumps({"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), **data},
                                   ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log(f"{OUT_FILE.relative_to(ROOT)}: {len(lakes)} Seen, {len(passes)} Pässe/Jöcher")


if __name__ == "__main__":
    main()
