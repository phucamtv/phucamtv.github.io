#!/usr/bin/env python3
"""Draws the welcome landscape and the link-preview picture's SVG.

Original line art for Hidden Scrolls: an engraved evening over the hills, a
walled city, an olive tree and a jar of scrolls. Deterministic.

    python3 scripts/hidden-scrolls/art.py
"""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'static/games/hidden-scrolls/art'
W, H = 640, 360
INK, GOLD, FOREST, TEAL, PAPER = '#3b2f1a', '#b9862e', '#2f5a3d', '#2a5b63', '#f3e6c6'
rng = random.Random(7)


def n(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.')


def path(d, stroke=INK, width=1.2, fill='none', extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"{extra}/>'


def ridge(points):
    """A smooth outline through the points, closed down to the bottom edge."""
    d = f'M{n(points[0][0])} {n(points[0][1])}'
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        mx = (x0 + x1) / 2
        d += f'C{n(mx)} {n(y0)} {n(mx)} {n(y1)} {n(x1)} {n(y1)}'
    return d, d + f'V{H}H{n(points[0][0])}Z'


def hill(name, points, fill, hatch, gap, slope, width, opacity):
    line, shape = ridge(points)
    top = min(y for _, y in points)
    strokes = []
    y = top
    while y < H + 40:
        x = -20.0
        while x < W + 20:
            length = rng.uniform(14, 44)
            strokes.append(f'M{n(x)} {n(y + rng.uniform(-1, 1))}q{n(length / 2)} {n(slope + rng.uniform(-1.5, 1.5))} {n(length)} {n(slope * 2)}')
            x += length + rng.uniform(5, 16)
        y += gap
    return (f'<clipPath id="{name}"><path d="{shape}"/></clipPath>' + path(shape, 'none', 0, fill)
            + f'<g clip-path="url(#{name})" opacity="{opacity}">' + path(''.join(strokes), hatch, width) + '</g>'
            + path(line, INK, 1.4))


def sun(cx, cy):
    rays = []
    for i in range(72):
        a = 2 * math.pi * i / 72
        r0, r1 = 46, (150 if i % 2 else 108) + rng.uniform(-10, 10)
        rays.append(f'M{n(cx + r0 * math.cos(a))} {n(cy + r0 * math.sin(a))}L{n(cx + r1 * math.cos(a))} {n(cy + r1 * math.sin(a))}')
    rings = ''.join(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{GOLD}" stroke-width="1"/>' for r in (30, 34, 40))
    return path(''.join(rays), GOLD, 0.9, extra=' opacity=".7"') + f'<circle cx="{cx}" cy="{cy}" r="26" fill="#e8c36a"/>' + rings


def clouds():
    d = ''
    for cx, cy, w in ((96, 62, 70), (520, 48, 90), (432, 92, 46)):
        for k in range(4):
            y = cy + k * 5
            half = w / 2 - k * 7 + rng.uniform(-4, 4)
            d += f'M{n(cx - half)} {n(y)}q{n(half / 2)} -5 {n(half)} 0t{n(half)} 0'
    return path(d, INK, 0.9, extra=' opacity=".45"')


def birds():
    d = ''.join(f'M{x} {y}q4 -5 8 0q4 -5 8 0' for x, y in ((214, 70), (240, 58), (262, 78)))
    return path(d, INK, 1.2)


def city(x, y):
    parts = []
    blocks = ((0, 14, 16), (16, 24, 12), (28, 16, 20), (48, 34, 14), (62, 18, 18), (80, 27, 10), (90, 13, 18))
    for dx, h, w in blocks:
        top = y - h
        crenel = ''.join(f'h{n(w / 5)}v{3 if i % 2 == 0 else -3}' for i in range(5))
        parts.append(path(f'M{x + dx} {y + 6}V{top}{crenel}V{y + 6}Z', INK, 1, '#ead6a6'))
        parts.append(path(''.join(f'M{x + dx + k} {top + 8}v{h - 6}' for k in range(3, int(w) - 1, 4)), INK, 0.5, extra=' opacity=".45"'))
        parts.append(f'<rect x="{n(x + dx + w / 2 - 1.5)}" y="{top + 6}" width="3" height="5" rx="1.5" fill="{INK}"/>')
    parts.append(path(f'M{x + 34} {y + 6}v-7a4 4 0 0 1 8 0v7z', INK, 1, INK))
    return ''.join(parts)


def leaf(x, y, a, size, fill):
    dx, dy = math.cos(a) * size, math.sin(a) * size
    px, py = -dy * 0.3, dx * 0.3
    return (f'<path d="M{n(x)} {n(y)}Q{n(x + dx / 2 + px)} {n(y + dy / 2 + py)} {n(x + dx)} {n(y + dy)}'
            f'Q{n(x + dx / 2 - px)} {n(y + dy / 2 - py)} {n(x)} {n(y)}Z" fill="{fill}" stroke="{INK}" stroke-width=".5"/>')


def olive_tree():
    trunk = ('M62 344C78 318 66 300 78 280C86 266 80 250 66 234C84 242 92 252 96 262C98 244 108 232 126 224'
             'C112 244 108 258 112 274C118 298 104 316 122 346Z')
    out = [path(trunk, INK, 1.4, '#8a6a3c')]
    bark = ''.join(f'M{n(78 + i * 4)} {n(338 - i)}c{n(rng.uniform(-8, 4))} -24 {n(rng.uniform(4, 14))} -40 {n(rng.uniform(-4, 6))} -{n(rng.uniform(52, 70))}' for i in range(8))
    out.append(path(bark, INK, 0.8, extra=' opacity=".75"'))
    for cx, cy, rx, ry, count in ((58, 214, 54, 34, 90), (128, 202, 52, 32, 85), (92, 180, 58, 34, 95), (30, 240, 34, 22, 40), (160, 232, 32, 20, 35)):
        for _ in range(count):
            a, r = rng.uniform(0, 2 * math.pi), math.sqrt(rng.random())
            x, y = cx + math.cos(a) * rx * r, cy + math.sin(a) * ry * r
            fill = rng.choice((FOREST, FOREST, '#3f6d4a', '#6d8a57', '#21472f'))
            out.append(leaf(x, y, rng.uniform(0, 2 * math.pi), rng.uniform(8, 13), fill))
        for _ in range(count // 14):
            out.append(f'<ellipse cx="{n(cx + rng.uniform(-rx, rx) * .7)}" cy="{n(cy + rng.uniform(-ry, ry) * .7)}" rx="2.6" ry="3.4" fill="#4a3a52" stroke="{INK}" stroke-width=".6"/>')
    return ''.join(out)


def scroll(x, y, angle, length):
    return (f'<g transform="translate({x} {y}) rotate({angle})">'
            f'<rect x="-7" y="{-length}" width="14" height="{length}" rx="3" fill="#f7ebcb" stroke="{INK}" stroke-width="1.2"/>'
            + path(f'M-3 {-length + 6}V-4M2 {-length + 9}V-6', INK, 0.6, extra=' opacity=".5"')
            + f'<ellipse cx="0" cy="{-length}" rx="7" ry="3" fill="#dcc48c" stroke="{INK}" stroke-width="1.2"/>'
            + path(f'M-2 {-length}a3 1.4 0 1 0 4 0', INK, 0.8)
            + f'<rect x="-7.5" y="{n(-length * .7)}" width="15" height="5" fill="{TEAL}" stroke="{INK}" stroke-width=".8"/></g>')


def jar():
    body = 'M530 268c-30 14-36 56-8 80h44c28-24 22-66-8-80v-12h-28z'
    out = [scroll(532, 262, -24, 40), scroll(556, 260, 18, 46), scroll(544, 258, -2, 54),
           path(body, INK, 1.6, '#b4713c'), '<clipPath id="jar"><path d="' + body + '"/></clipPath>',
           '<g clip-path="url(#jar)">' + path(''.join(f'M{568 - i} {262 + i * 4}q{n(14 + i / 2)} {n(4)} {n(30)} {n(-6)}' for i in range(24)), INK, 0.8, extra=' opacity=".55"') + '</g>',
           path('M510 298q34 12 68 0M509 306q35 12 70 0', '#f3e0b0', 1.6),
           path('M516 302l6 4 6-4 6 4 6-4 6 4 6-4 6 4 6-4 6 4', INK, 0.8),
           f'<rect x="526" y="254" width="36" height="7" rx="3" fill="#c98a50" stroke="{INK}" stroke-width="1.4"/>',
           scroll(592, 348, 82, 44), scroll(492, 350, -86, 34)]
    return ''.join(out)


def grass():
    d = ''
    for _ in range(170):
        x, y = rng.uniform(8, 632), rng.uniform(322, 354)
        d += f'M{n(x)} {n(y)}q{n(rng.uniform(-3, 3))} -6 {n(rng.uniform(-6, 6))} -{n(rng.uniform(6, 12))}'
    return path(d, INK, 0.8, extra=' opacity=".6"')


def landscape():
    speckle = ''.join(f'M{n(rng.uniform(0, W))} {n(rng.uniform(0, H))}h.8' for _ in range(420))
    return ''.join([
        f'<rect width="{W}" height="{H}" fill="{PAPER}"/>',
        path(speckle, '#8a6a30', 1, extra=' opacity=".35"'),
        sun(330, 132), clouds(), birds(),
        hill('far', [(0, 178), (90, 128), (176, 176), (262, 150), (340, 186), (452, 118), (548, 166), (640, 138)], '#c9d0b8', TEAL, 5, 3, 0.8, 0.75),
        hill('mid', [(0, 232), (110, 196), (232, 228), (360, 208), (470, 180), (560, 214), (640, 200)], '#d9c78f', '#7a5f24', 6, -2, 0.8, 0.7),
        city(418, 184),
        hill('near', [(0, 258), (130, 280), (268, 246), (380, 270), (500, 252), (640, 278)], '#9fae78', FOREST, 6, 2.5, 1, 0.8),
        path('M452 196C420 226 372 228 356 250C338 276 386 290 330 318C296 336 250 340 236 360H336C350 338 408 326 414 298C420 276 376 268 392 250C406 236 444 222 462 196Z', INK, 1, '#ead6a6'),
        hill('front', [(0, 322), (120, 340), (240, 356), (380, 358), (500, 334), (640, 326)], '#6f8a55', '#1f3d2a', 5, -3, 1.1, 0.8),
        olive_tree(), jar(), grass(),
        f'<rect x="6" y="6" width="{W - 12}" height="{H - 12}" fill="none" stroke="{INK}" stroke-width="2"/>',
        f'<rect x="11" y="11" width="{W - 22}" height="{H - 22}" fill="none" stroke="{GOLD}" stroke-width="1"/>',
    ])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    art = landscape()
    (OUT / 'landscape.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">{art}</svg>\n')
    print('landscape.svg', (OUT / 'landscape.svg').stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
