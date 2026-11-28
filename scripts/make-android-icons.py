#!/usr/bin/env python3
"""Generate Android launcher icons from icons/icon-512.png.

Pure stdlib (zlib + struct) so it runs anywhere, no Pillow required.
Run from the repo root:  python3 scripts/make-android-icons.py
"""
import struct, zlib, math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'icons' / 'icon-512.png'
OUT = ROOT / 'native' / 'android' / 'resources'
DENSITIES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}


def read_png(path):
    data = path.read_bytes()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    pos, idat, w = 8, b'', None
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos + 4])[0]
        typ = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        if typ == b'IHDR':
            w, h, depth, ctype, _, _, interlace = struct.unpack('>IIBBBBB', body)
            assert depth == 8 and ctype == 6 and interlace == 0, 'expected 8-bit RGBA, non-interlaced'
        elif typ == b'IDAT':
            idat += body
        pos += 12 + ln
    raw = zlib.decompress(idat)
    stride = w * 4
    out = bytearray(h * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if ft == 1:
            for i in range(4, stride): line[i] = (line[i] + line[i - 4]) & 255
        elif ft == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                a = line[i - 4] if i >= 4 else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = line[i - 4] if i >= 4 else 0
                b = prev[i]
                c = prev[i - 4] if i >= 4 else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return w, h, out


def resize(w, h, px, size):
    """Box-filter downscale, area averaged."""
    out = bytearray(size * size * 4)
    sx, sy = w / size, h / size
    for y in range(size):
        y0, y1 = int(y * sy), max(int(y * sy) + 1, int((y + 1) * sy))
        for x in range(size):
            x0, x1 = int(x * sx), max(int(x * sx) + 1, int((x + 1) * sx))
            r = g = b = a = n = 0
            for yy in range(y0, min(y1, h)):
                base = yy * w * 4
                for xx in range(x0, min(x1, w)):
                    i = base + xx * 4
                    al = px[i + 3]
                    r += px[i] * al; g += px[i + 1] * al; b += px[i + 2] * al; a += al; n += 1
            o = (y * size + x) * 4
            if a:
                out[o] = r // a; out[o + 1] = g // a; out[o + 2] = b // a
            out[o + 3] = a // n if n else 0
    return out


def circular(size, px):
    out = bytearray(px)
    c = (size - 1) / 2
    rad = size / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c)
            cov = max(0.0, min(1.0, rad - d + 0.5))
            o = (y * size + x) * 4
            out[o:o + 3] = px[o:o + 3]
            out[o + 3] = int(px[o + 3] * cov)
    return out


def write_png(path, size, px):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        raw += px[y * size * 4:(y + 1) * size * 4]
    def chunk(typ, body):
        return struct.pack('>I', len(body)) + typ + body + struct.pack('>I', zlib.crc32(typ + body) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr)
                     + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


def main():
    w, h, px = read_png(SRC)
    for dpi, size in DENSITIES.items():
        small = resize(w, h, px, size)
        folder = OUT / f'mipmap-{dpi}'
        write_png(folder / 'ic_launcher.png', size, small)
        write_png(folder / 'ic_launcher_round.png', size, circular(size, small))
        print(f'  mipmap-{dpi}: {size}x{size}')
    print('✔ Android launcher icons generated from the Orbit icon')


if __name__ == '__main__':
    main()
