#!/usr/bin/env python3
"""
Erzeugt public/data/places.json – Täler (natural=valley) und Orte (Stadt, Dorf) in Südtirol
aus OpenStreetMap, als Beschriftung für das 3D-Gipfelpanorama.

    pip install requests
    python3 scripts/build_places.py
"""
from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path

from build_data import BBOX, log, overpass

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "public" / "data" / "places.json"


def mid_point(geom: list[dict]) -> tuple[float, float]:
    """Punkt in der Mitte einer Linie (nach Länge), dort steht die Talbeschriftung."""
    if len(geom) == 1:
        return geom[0]["lon"], geom[0]["lat"]
    seg = []
    for a, b in zip(geom, geom[1:]):
        seg.append(math.hypot((b["lon"] - a["lon"]) * math.cos(math.radians(a["lat"])), b["lat"] - a["lat"]))
    half, run = sum(seg) / 2, 0.0
    for (a, b), d in zip(zip(geom, geom[1:]), seg):
        if run + d >= half and d > 0:
            f = (half - run) / d
            return a["lon"] + (b["lon"] - a["lon"]) * f, a["lat"] + (b["lat"] - a["lat"]) * f
        run += d
    return geom[-1]["lon"], geom[-1]["lat"]


def main() -> None:
    log("Lade Täler und Orte aus OpenStreetMap …")
    q = (f'[out:json][timeout:180];(way["natural"="valley"]["name"]({BBOX});'
         f'node["natural"="valley"]["name"]({BBOX});'
         f'node["place"~"^(town|village)$"]["name"]({BBOX}););out geom tags;')
    out = []
    for e in overpass(q):
        t = e.get("tags", {})
        if e["type"] == "way":
            if not e.get("geometry"):
                continue
            lon, lat = mid_point(e["geometry"])
        else:
            lon, lat = e["lon"], e["lat"]
        kind = "valley" if t.get("natural") == "valley" else t["place"]
        out.append({"k": kind, "name": t.get("name:de") or t["name"], "it": t.get("name:it", ""),
                    "lon": round(lon, 5), "lat": round(lat, 5)})
    out.sort(key=lambda p: (p["k"], p["name"], p["lon"], p["lat"]))
    if OUT_FILE.exists() and json.loads(OUT_FILE.read_text(encoding="utf-8")).get("places") == out:
        log("Keine Änderungen.")
        return
    OUT_FILE.write_text(json.dumps({"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                    "places": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {k: sum(p["k"] == k for p in out) for k in ("valley", "town", "village")}
    log(f"{OUT_FILE.relative_to(ROOT)}: {counts}")


if __name__ == "__main__":
    main()
