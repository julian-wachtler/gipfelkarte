#!/usr/bin/env python3
"""
Erzeugt public/data/far.json – hohe Alpengipfel bis etwa 250 km um Südtirol aus OpenStreetMap,
als Ziele für die „Weiteste Fernsicht“ (welcher ferne Gipfel ist vom Gipfel aus noch zu sehen).

    pip install requests
    python3 scripts/build_far.py
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

from build_data import ROOT, log, num, overpass

OUT_FILE = ROOT / "public" / "data" / "far.json"
FAR_BBOX = "44.9,7.6,48.4,15.4"     # Süd, West, Nord, Ost – Westalpen bis Steiermark, Apennin-Rand bis Bayern
MIN_ELE = 2800                       # niedrigere Gipfel sind auf große Entfernung fast nie über dem Horizont
DEDUP_M = 400                        # gleicher Gipfel doppelt erfasst (z. B. Vor- und Hauptgipfel mit gleichem Namen)


def main() -> None:
    log(f"Lade Alpengipfel ab {MIN_ELE} m aus OpenStreetMap …")
    # Höhe als Textmuster (2800–4999 am Anfang): number() versagt bei Angaben wie "3343 m" oder "3343;3342"
    q = (f'[out:json][timeout:300];node["natural"="peak"]["name"]'
         f'["ele"~"^ *(2[89]|[34][0-9])[0-9]{{2}}([.,; m]|$)"]({FAR_BBOX});out;')
    peaks = []
    for e in overpass(q, timeout=330):
        t = e.get("tags", {})
        ele = num(t.get("ele"))
        if not ele or ele < MIN_ELE or ele > 4900:
            continue
        # Ortsname (Triglav, Punta Penia, Dent d'Hérens) – name:de wäre dort oft veraltet („Terglau“);
        # nur zweisprachige Namen („Ortler - Ortles“, „Punta Gnifetti / Signalkuppe“) auf Deutsch
        name = t["name"]
        if t.get("name:de") and (" - " in name or " / " in name):
            name = t["name:de"]
        peaks.append({"name": name, "it": t.get("name:it", "") if t.get("name:it") != name else "",
                      "lon": round(e["lon"], 5), "lat": round(e["lat"], 5), "ele": round(ele)})
    # höchster zuerst, gleichnamige Nachbarn zusammenfassen
    peaks.sort(key=lambda p: (-p["ele"], p["name"], p["lon"], p["lat"]))
    out: list[dict] = []
    for p in peaks:
        if any(q["name"] == p["name"] and abs(q["lat"] - p["lat"]) * 110540 < DEDUP_M
               and abs(q["lon"] - p["lon"]) * 76000 < DEDUP_M for q in out):
            continue
        out.append(p)
    log(f"  {len(out)} Gipfel")
    if OUT_FILE.exists() and json.loads(OUT_FILE.read_text(encoding="utf-8")).get("peaks") == out:
        log("Keine Änderungen.")
        return
    OUT_FILE.write_text(json.dumps({"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                    "peaks": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log(f"Geschrieben: {OUT_FILE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
