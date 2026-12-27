#!/usr/bin/env python3
"""Pack the street-corner prototype into one offline HTML file."""

from __future__ import annotations

import base64
import json
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
SRC = HERE / "src"
DIST = HERE / "dist"
GAME = ROOT / "ro-survivors-frontend-2026-12-02" / "assets"


def data_uri(raw: bytes, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"


def file_uri(path: Path, mime: str) -> str:
    return data_uri(path.read_bytes(), mime)


def cake_uri() -> str:
    sheet = Image.open(ROOT / "assets-src" / "candy-match3" / "art" / "candies.png")
    crop = sheet.crop((429, 4, 429 + 181, 4 + 200))
    buf = BytesIO()
    crop.save(buf, format="PNG")
    return data_uri(buf.getvalue(), "image/png")


def main() -> None:
    assets = {
        "bg": file_uri(ROOT / "assets-src" / "candy-street" / "night.webp", "image/webp"),
        "dawn": file_uri(ROOT / "assets-src" / "candy-street" / "pre-dawn.webp", "image/webp"),
        "cake": cake_uri(),
        "bgm": file_uri(GAME / "bgm" / "candy_plaza.mp3", "audio/mpeg"),
        "noah": {
            "img": file_uri(GAME / "parts" / "body_noah_bag_m.png", "image/png"),
            "pal": file_uri(GAME / "parts" / "body_noah_bag_m.pal.png", "image/png"),
            "meta": json.loads((GAME / "parts" / "body_noah_bag_m.json").read_text()),
        },
        "rabbit": {
            "img": file_uri(GAME / "parts" / "body_noah_m.png", "image/png"),
            "pal": file_uri(GAME / "parts" / "body_noah_m.pal.png", "image/png"),
            "meta": json.loads((GAME / "parts" / "body_noah_m.json").read_text()),
        },
        "lili": {
            "img": file_uri(GAME / "sprites" / "npc_lili.png", "image/png"),
            "meta": json.loads((GAME / "sprites" / "npc_lili.json").read_text()),
        },
    }
    html = (SRC / "index.html").read_text()
    js = (SRC / "lines.js").read_text() + "\n" + (SRC / "extra-lines.js").read_text() + "\n" + (SRC / "game.js").read_text()
    html = html.replace("__ASSETS_JSON__", json.dumps(assets, ensure_ascii=False))
    html = html.replace("__GAME_JS__", js)
    DIST.mkdir(parents=True, exist_ok=True)
    out = DIST / "street-corner.html"
    out.write_text(html)
    print(f"wrote {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
