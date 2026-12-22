"""Build Clutch's self-contained Frontend Slides deck.

The fixed 1920×1080 viewport CSS comes from frontend-slides (MIT):
https://github.com/zarazhangrui/frontend-slides
"""

from base64 import b64encode
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HERE = Path(__file__).resolve().parent
REFERENCE = HERE / "viewport-base.css"
TEMPLATE = HERE / "clutch-pitch.template.html"
OUTPUT = HERE / "clutch-pitch.html"
PUBLIC_OUTPUT = ROOT / "app/public/clutch-pitch.html"


def data_uri(path: Path, mime: str) -> str:
    return f"data:{mime};base64,{b64encode(path.read_bytes()).decode('ascii')}"


def main() -> None:
    html = TEMPLATE.read_text()
    replacements = {
        "__VIEWPORT_CSS__": REFERENCE.read_text(),
        "__BARTLE_FONT__": data_uri(ROOT / "app/app/fonts/BBHBartle.ttf", "font/ttf"),
        "__OUTFIT_FONT__": data_uri(HERE / "fonts/outfit-latin.woff2", "font/woff2"),
        "__DM_MONO_400__": data_uri(HERE / "fonts/dm-mono-400.woff2", "font/woff2"),
        "__DM_MONO_500__": data_uri(HERE / "fonts/dm-mono-500.woff2", "font/woff2"),
        "__PACK_BLUE__": data_uri(ROOT / "app/public/clutch-art/clutch-pack-blue.png", "image/png"),
        "__PACK_CORAL__": data_uri(ROOT / "app/public/clutch-art/clutch-pack-coral.png", "image/png"),
    }
    for key, value in replacements.items():
        html = html.replace(key, value)
    OUTPUT.write_text(html)
    PUBLIC_OUTPUT.write_text(html)
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size:,} bytes)")
    print(f"Wrote {PUBLIC_OUTPUT}")


if __name__ == "__main__":
    main()
