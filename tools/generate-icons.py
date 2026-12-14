#!/usr/bin/env python3
"""Generate placeholder app icons (solid brand-green PNGs).

Run once before the first deploy:  python3 tools/generate-icons.py
Replace the generated files in public/icons/ with your real logo
(192x192 and 512x512 PNG), or upload logos later from admin Settings.
"""
import os
import struct
import zlib


def png(size, rgb):
    raw = b"".join(b"\x00" + bytes(rgb) * size for _ in range(size))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def main():
    out = os.path.join(os.path.dirname(__file__), "..", "public", "icons")
    os.makedirs(out, exist_ok=True)
    for name, size, rgb in [
        ("icon-192.png", 192, (10, 125, 51)),
        ("icon-512.png", 512, (10, 125, 51)),
        ("admin-192.png", 192, (7, 94, 39)),
        ("admin-512.png", 512, (7, 94, 39)),
    ]:
        with open(os.path.join(out, name), "wb") as f:
            f.write(png(size, rgb))
        print("wrote", os.path.join("public/icons", name))


if __name__ == "__main__":
    main()
