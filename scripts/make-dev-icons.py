#!/usr/bin/env python3
"""Generate the *dev channel* launcher icons: amber-tinted Orbit mark + DEV band.

Dev and stable install side by side, so they must be visually unmistakable.
Pure stdlib, reusing the PNG helpers from make-android-icons.py.
Run from the repo root:  python3 scripts/make-dev-icons.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module

icons = import_module('make-android-icons')
read_png, resize, circular, write_png = icons.read_png, icons.resize, icons.circular, icons.write_png

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'icons' / 'icon-512.png'
OUT = ROOT / 'native' / 'android' / 'resources-dev'
DENSITIES = icons.DENSITIES

# 3x5 bitmap glyphs for the DEV band.
GLYPHS = {
    'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'],
    'V': ['101', '101', '101', '101', '010'],
}


def tint(px, size):
    """Shift the purple Orbit mark toward amber so dev is obvious at a glance."""
    out = bytearray(px)
    for i in range(0, len(out), 4):
        r, g, b = out[i], out[i + 1], out[i + 2]
        out[i] = min(255, int(r * 1.15 + 40))
        out[i + 1] = min(255, int(g * 0.90 + 25))
        out[i + 2] = int(b * 0.35)
    return out


def dev_band(px, size):
    """Draw a dark band across the lower third with amber 'DEV' letters."""
    out = bytearray(px)
    band_top = int(size * 0.62)
    band_bottom = int(size * 0.90)
    for y in range(band_top, min(band_bottom, size)):
        for x in range(size):
            o = (y * size + x) * 4
            if out[o + 3] == 0:
                continue
            out[o], out[o + 1], out[o + 2] = 24, 20, 12
    text = 'DEV'
    cell = max(1, int(size * 0.045))
    gw, gh = 3 * cell, 5 * cell
    gap = cell
    total = len(text) * gw + (len(text) - 1) * gap
    x0 = (size - total) // 2
    y0 = band_top + ((band_bottom - band_top) - gh) // 2
    for ci, ch in enumerate(text):
        rows = GLYPHS[ch]
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit != '1':
                    continue
                for dy in range(cell):
                    for dx in range(cell):
                        x = x0 + ci * (gw + gap) + rx * cell + dx
                        y = y0 + ry * cell + dy
                        if 0 <= x < size and 0 <= y < size:
                            o = (y * size + x) * 4
                            if out[o + 3]:
                                out[o], out[o + 1], out[o + 2] = 255, 176, 32
    return out


def main():
    w, h, px = read_png(SRC)
    for dpi, size in DENSITIES.items():
        small = dev_band(tint(resize(w, h, px, size), size), size)
        folder = OUT / f'mipmap-{dpi}'
        write_png(folder / 'ic_launcher.png', size, small)
        write_png(folder / 'ic_launcher_round.png', size, circular(size, small))
        print(f'  mipmap-{dpi}: {size}x{size} (dev)')
    # Desktop dev icon.
    big = dev_band(tint(resize(w, h, px, 512), 512), 512)
    write_png(OUT / 'icon-512.png', 512, big)
    print('✔ Dev channel icons generated (amber + DEV band)')


if __name__ == '__main__':
    main()
