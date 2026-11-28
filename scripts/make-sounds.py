#!/usr/bin/env python3
"""Generate the 10 built-in Orbit notification sounds as small WAV files.

Pure stdlib so it runs in CI without audio dependencies. Files are intentionally
short and quiet (they are alerts, not ringtones) and 16-bit mono 22050 Hz.
Run from the repo root:  python3 scripts/make-sounds.py
"""
import math, struct, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RATE = 22050

# name, [(freq, start, dur)], timbre, total length
# timbre: 'sine' soft, 'bell' decaying harmonics, 'pluck' fast decay, 'chirp' sweep
SOUNDS = {
    'chime':      dict(notes=[(880, 0.00, 0.16), (1318, 0.11, 0.26)], timbre='bell', length=0.45),
    'ping':       dict(notes=[(1046, 0.00, 0.22)], timbre='bell', length=0.30),
    'drop':       dict(notes=[(660, 0.00, 0.12), (990, 0.08, 0.18)], timbre='sine', length=0.32),
    'bell':       dict(notes=[(784, 0.00, 0.55)], timbre='bell', length=0.65),
    'soft':       dict(notes=[(523, 0.00, 0.30)], timbre='sine', length=0.40),
    'double':     dict(notes=[(880, 0.00, 0.10), (880, 0.16, 0.10)], timbre='pluck', length=0.34),
    'rise':       dict(notes=[(523, 0.00, 0.12), (659, 0.10, 0.12), (784, 0.20, 0.22)], timbre='sine', length=0.48),
    'marimba':    dict(notes=[(659, 0.00, 0.14), (988, 0.10, 0.24)], timbre='pluck', length=0.44),
    'pulse':      dict(notes=[(440, 0.00, 0.09), (440, 0.13, 0.09), (440, 0.26, 0.09)], timbre='pluck', length=0.42),
    'sweep':      dict(notes=[(600, 0.00, 0.34)], timbre='chirp', length=0.42),
}


def envelope(t, dur, timbre):
    attack = 0.008
    if t < attack:
        return t / attack
    x = (t - attack) / max(1e-6, dur - attack)
    if timbre == 'pluck':
        return math.exp(-6.0 * x)
    if timbre == 'bell':
        return math.exp(-3.2 * x)
    return max(0.0, 1.0 - x) ** 1.4  # sine: smooth fade


def sample(freq, t, timbre):
    if timbre == 'chirp':
        f = freq * (1.0 + 0.9 * t)
        return math.sin(2 * math.pi * f * t)
    v = math.sin(2 * math.pi * freq * t)
    if timbre == 'bell':
        v += 0.35 * math.sin(2 * math.pi * freq * 2.01 * t)
        v += 0.16 * math.sin(2 * math.pi * freq * 3.02 * t)
    elif timbre == 'pluck':
        v += 0.22 * math.sin(2 * math.pi * freq * 2 * t)
    return v


def render(spec):
    n = int(spec['length'] * RATE)
    buf = [0.0] * n
    for freq, start, dur in spec['notes']:
        s0 = int(start * RATE)
        s1 = min(n, s0 + int(dur * RATE))
        for i in range(s0, s1):
            t = (i - s0) / RATE
            buf[i] += sample(freq, t, spec['timbre']) * envelope(t, dur, spec['timbre'])
    peak = max(1e-6, max(abs(v) for v in buf))
    gain = 0.62 / peak  # headroom; alerts should never be startling
    frames = bytearray()
    for v in buf:
        frames += struct.pack('<h', int(max(-1.0, min(1.0, v * gain)) * 32767))
    return bytes(frames)


def main():
    import json
    latest = json.loads((ROOT / 'versions.json').read_text())['latest']
    out = ROOT / 'releases' / latest / 'sounds'
    out.mkdir(parents=True, exist_ok=True)
    for name, spec in SOUNDS.items():
        data = render(spec)
        path = out / f'{name}.wav'
        with wave.open(str(path), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
            w.writeframes(data)
        print(f'  {name}.wav  {len(data)//1024} KB  {spec["length"]}s')
    print(f'✔ {len(SOUNDS)} notification sounds generated')


if __name__ == '__main__':
    main()
