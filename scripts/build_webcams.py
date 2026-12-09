#!/usr/bin/env python3
"""
Erzeugt public/data/webcams.json – Webcams von foto-webcam.eu in und rund um Südtirol.

foto-webcam.eu erlaubt den Abruf der Liste nicht direkt aus dem Browser (kein CORS),
deshalb wird sie hier vorab geladen. Lokal:
    pip install requests
    python3 scripts/build_webcams.py
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "public" / "data" / "webcams.json"
URL = "https://www.foto-webcam.eu/webcam/include/metadata.php"
UA = {"User-Agent": "gipfelkarte-suedtirol/1.0 (github.com/julian-wachtler/gipfelkarte)"}
# Südtirol plus etwa 20 km Rand, damit auch Kameras jenseits der Grenze mit Blick hinein dabei sind
S, W, N, E = 46.03, 10.12, 47.28, 12.75


def main() -> int:
    r = requests.get(URL, headers=UA, timeout=60)
    r.raise_for_status()
    cams = []
    for c in r.json().get("cams", []):
        lat, lon = c.get("latitude"), c.get("longitude")
        if lat is None or lon is None or c.get("hidden") or c.get("offline") or not (S <= lat <= N and W <= lon <= E):
            continue
        cams.append({
            "id": c["id"],
            "name": c.get("name") or c["id"],
            "title": c.get("title") or "",
            "lat": round(lat, 5), "lon": round(lon, 5),
            "ele": c.get("elevation") or 0,
            "dir": c.get("direction"),
            "sector": c.get("sector"),
            "img": c.get("imgurl") or f"https://www.foto-webcam.eu/webcam/{c['id']}/current/400.jpg",
            "link": c.get("link") or f"https://www.foto-webcam.eu/webcam/{c['id']}/",
        })
    cams.sort(key=lambda c: c["id"])
    data = {"cams": cams}
    if OUT_FILE.exists():
        old = json.loads(OUT_FILE.read_text(encoding="utf-8"))
        if old.get("cams") == cams:
            print("Keine Änderungen.")
            return 0
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    out = {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "source": "foto-webcam.eu", **data}
    OUT_FILE.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Geschrieben: {OUT_FILE.name} – {len(cams)} Webcams ({OUT_FILE.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
