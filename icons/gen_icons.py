#!/usr/bin/env python3
"""Generate app icons (pure stdlib, no external deps).

Design: black background, a soft-red "hinomaru" circle, and a column of
light squares on the right hinting at vertical Japanese text columns.
"""
import struct
import zlib
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))

BG = (0, 0, 0)
RED = (226, 59, 59)
LIGHT = (240, 240, 240)


def make_png(size, path):
    w = h = size
    # RGB pixel buffer
    px = bytearray(BG * (w * h))

    def set_px(x, y, c):
        if 0 <= x < w and 0 <= y < h:
            i = (y * w + x) * 3
            px[i] = c[0]
            px[i + 1] = c[1]
            px[i + 2] = c[2]

    # Red circle (hinomaru), slightly left of center
    cx, cy = w * 0.42, h * 0.5
    r = w * 0.30
    r2 = r * r
    for y in range(h):
        dy = y - cy
        for x in range(w):
            dx = x - cx
            if dx * dx + dy * dy <= r2:
                set_px(x, y, RED)

    # Column of light squares on the right (vertical text hint)
    sq = max(2, int(w * 0.055))
    gap = int(sq * 0.7)
    col_x = int(w * 0.74)
    start_y = int(h * 0.18)
    end_y = int(h * 0.82)
    y = start_y
    while y + sq <= end_y:
        for yy in range(y, y + sq):
            for xx in range(col_x, col_x + sq):
                set_px(xx, yy, LIGHT)
        y += sq + gap

    # Encode PNG (filter byte 0 per scanline)
    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)
        raw.extend(px[y * stride:(y + 1) * stride])
    comp = zlib.compress(bytes(raw), 9)

    def chunk(tag, data):
        out = struct.pack(">I", len(data)) + tag + data
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return out + struct.pack(">I", crc)

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    png = sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", comp) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)
    print("wrote", path, len(png), "bytes")


for s in (180, 192, 512):
    make_png(s, os.path.join(HERE, f"icon-{s}.png"))
