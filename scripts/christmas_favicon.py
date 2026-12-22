#!/usr/bin/env python3
"""Christmas wreath favicon, enlarged for browser tabs, applied sitewide. Idempotent."""
import re
from pathlib import Path
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
VER = "20261223wreath4"
SOURCE = ROOT / "assets" / "pth-logo-christmas-1024.png"
LINKS = (
    f'<link rel="icon" href="/assets/favicon-christmas.ico?v={VER}" sizes="any">'
    f'<link rel="icon" type="image/png" sizes="512x512" href="/assets/favicon-christmas-512.png?v={VER}">'
    f'<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon-christmas.png?v={VER}">'
)
ICON_LINK = re.compile(
    r'<link\b[^>]*\brel="(?:icon|shortcut icon|apple-touch-icon)"[^>]*>\s*', re.I
)

def enlarged_logo() -> Image.Image:
    im = Image.open(SOURCE).convert("RGBA")
    # Scale beyond the canvas and centre-crop so the wreath and bow stay
    # recognisable at 16-32px browser-tab size.
    scaled = im.resize((1152, 1152), Image.LANCZOS)
    left = (1152 - 1024) // 2
    im = scaled.crop((left, left, left + 1024, left + 1024))
    rgb = ImageEnhance.Color(im.convert("RGB")).enhance(1.18)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.06)
    out = rgb.convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out

def main() -> None:
    logo = enlarged_logo()
    logo.resize((512, 512), Image.LANCZOS).save(
        ROOT / "assets" / "favicon-christmas-512.png", optimize=True
    )
    logo.resize((192, 192), Image.LANCZOS).save(
        ROOT / "assets" / "favicon-christmas-192.png", optimize=True
    )
    # Apple touch icons are composited on white by iOS; bake it in.
    apple = Image.new("RGBA", (180, 180), "white")
    apple.alpha_composite(logo.resize((180, 180), Image.LANCZOS))
    apple.convert("RGB").save(
        ROOT / "assets" / "apple-touch-icon-christmas.png", optimize=True
    )
    logo.save(
        ROOT / "assets" / "favicon-christmas.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    changed = 0
    for page in ROOT.rglob("*.html"):
        if page.name.startswith("google") and "site verification" in page.read_text(errors="ignore"):
            continue
        text = page.read_text(errors="ignore")
        if "</head>" not in text:
            continue
        new = ICON_LINK.sub("", text)
        if LINKS not in new:
            new = new.replace("</head>", LINKS + "</head>", 1)
        if new != text:
            page.write_text(new)
            changed += 1
    print(f"favicon_version={VER} pages_updated={changed}")

if __name__ == "__main__":
    main()
