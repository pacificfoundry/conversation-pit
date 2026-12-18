#!/usr/bin/env python3
"""Bakes the room's surface textures into public/tex/.

Every texture is generated from noise, so the room needs no third-party images
and the look can be retuned here. Each material gets a colour map, a tangent-space
normal map (OpenGL convention, as three.js expects) and, where the finish varies,
a roughness map (grey). All tile seamlessly. Two sizes are written: 2k for
computers ("hi") and half that for phones ("lo").

Usage: python3 scripts/make-textures.py [out-dir]   (needs numpy and Pillow)
"""
import os
import sys

import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'public', 'tex')
F32 = np.float32


# ---------------------------------------------------------------- noise helpers

def spectral(h, w, beta=2.0, ax=1.0, ay=1.0, seed=0, lo=0.0, hi=None):
    """Periodic 1/f^beta noise, unit variance. ax/ay > 1 shorten the noise along
    x/y (so ax=1, ay=8 gives streaks running along y). lo/hi band-limit it, in
    cycles per image."""
    rng = np.random.default_rng(seed)
    spec = np.fft.rfft2(rng.standard_normal((h, w)).astype(F32))
    fy = np.fft.fftfreq(h)[:, None] * h
    fx = np.fft.rfftfreq(w)[None, :] * w
    f = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2)
    f[0, 0] = 1.0
    amp = f ** (-beta / 2)
    amp[0, 0] = 0.0
    if lo:
        amp *= 1.0 - np.exp(-(f / lo) ** 2)
    if hi:
        amp *= np.exp(-(f / hi) ** 2)
    out = np.fft.irfft2(spec * amp, s=(h, w)).astype(F32)
    return (out - out.mean()) / (out.std() + 1e-8)


def blur_x(a, n):
    """Periodic box blur along x, n pixels (for pores and fibres)."""
    k = np.zeros(a.shape[1], F32)
    k[:n] = 1.0 / n
    return np.fft.irfft(np.fft.rfft(a, axis=1) * np.fft.rfft(k)[None, :], n=a.shape[1], axis=1).astype(F32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def hash01(i, seed):
    """Stable pseudo-random value in [0,1) for integer arrays."""
    x = (np.asarray(i, np.int64) * 374761393 + seed * 668265263) & 0xFFFFFFFF
    x = ((x ^ (x >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((x ^ (x >> 16)) & 0xFFFFFF).astype(F32) / float(0x1000000)


def normal_map(height_mm, px_mm, strength=1.0):
    """Tangent-space normals from a height field in millimetres. Rows run down the
    image while v runs up, hence the sign on the y slope."""
    gx = (np.roll(height_mm, -1, 1) - np.roll(height_mm, 1, 1)) / (2 * px_mm)
    gy = (np.roll(height_mm, -1, 0) - np.roll(height_mm, 1, 0)) / (2 * px_mm)
    n = np.stack([-gx * strength, gy * strength, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def save(name, img, size, quality=85):
    """img: float [0,1], HxW (grey) or HxWx3. Writes name_hi.jpg and name_lo.jpg (half size).
    size is the height; a wider image keeps its aspect."""
    a = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a)
    aspect = im.width // im.height
    for label, s in (('hi', size), ('lo', size // 2)):
        out = im if s == im.height else im.resize((s * aspect, s), Image.LANCZOS)
        out.save(os.path.join(OUT, f'{name}_{label}.jpg'), quality=quality, subsampling=0 if quality >= 90 else 2)


def srgb(hexstr):
    return np.array([int(hexstr[i:i + 2], 16) / 255 for i in (1, 3, 5)], F32)


# ---------------------------------------------------------------- wood

def wood(name, size=2048, span_mm=1200, boards=6, ring_mm=4.0, early='#7a5232', late='#3a2212',
         pores=1.0, streaks=0.0, knots=0, batten=None, seed=1, gloss=0.42, length_mm=None, aspect=1):
    """Flat-sawn boards, glued up edge to edge, grain along x.

    Each board is a plane cut through a log at some distance from the pith; the
    growth rings it crosses make the grain, and a slow sway of the log along its
    length bends them into cathedral arches. batten=(width_mm, depth_mm) turns
    the glue lines into Wright's recessed board-and-batten joints.

    length_mm cuts each course into boards of that length, butt-jointed at
    staggered points, each board its own cut of the log (aspect makes the tile
    that many times wider than tall, so a course holds several boards).
    """
    H = size
    W = size * aspect
    px = span_mm / size
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    x_mm, y_mm = x * px, y * px
    bh = H / boards
    course = np.minimum((y // bh).astype(np.int32), boards - 1)
    yb = (y - course * bh) * px                 # mm across this board
    bw_mm = bh * px
    if length_mm:
        # Each course starts its boards at its own offset, so joints never line up.
        nseg = int(round(W * px / length_mm))
        off = hash01(course, seed + 40) * length_mm
        along = (x_mm - off) % (W * px)
        seg = np.minimum((along // length_mm).astype(np.int32), nseg - 1)
        s_mm = along - seg * length_mm          # mm along this board from its end
        b = course * nseg + seg
        span_x = length_mm
    else:
        b = course
        s_mm = x_mm
        span_x = W * px

    # Per-board cut: distance of the face from the pith, where the pith projects
    # across the board, and how the log sways along its length. Boards that butt
    # end to end sway a fraction of a cycle, so their grain does not run on.
    d = 70 + 260 * hash01(b, seed) ** 1.5
    c = (hash01(b, seed + 1) * 1.6 - 0.3) * bw_mm
    if length_mm:
        k = 0.55 + hash01(b, seed + 2) * 1.1
        c = c + (hash01(b, seed + 41) - 0.5) * 0.04 * s_mm   # rings drift across a long board
    else:
        k = 1 + np.floor(hash01(b, seed + 2) * 1.6)
    phase = hash01(b, seed + 3) * 6.283
    th = 6.283 * k * s_mm / span_x + phase
    # A lopsided sway (steep on one side) draws arches rather than closed eyes.
    sway = (10 + 26 * hash01(b, seed + 4)) * (np.sin(th) + 0.4 * np.sin(2 * th + 1.3))
    warp = 3.0 * spectral(H, W, 3.0, seed=seed + 5) + 0.9 * spectral(H, W, 2.2, ax=5.0, ay=1.0, seed=seed + 6, lo=6)
    if knots:
        rk = np.random.default_rng(seed + 7)
        for _ in range(knots):
            kx, ky, kr = rk.uniform(0, W), rk.uniform(0, H), rk.uniform(6, 14) / px
            dx = (x - kx + W / 2) % W - W / 2
            dy = (y - ky + H / 2) % H - H / 2
            g = np.exp(-(dx ** 2 / (kr * 4.5) ** 2 + dy ** 2 / (kr * 1.6) ** 2))
            warp += 26 * g * np.sign(dy + 1e-3)
    r = np.sqrt((yb - c + warp) ** 2 + (d + sway + 0.5 * warp) ** 2)
    rings = r / (ring_mm * (0.75 + 0.5 * hash01(b, seed + 8)))
    # Ring edges are not drawn lines: fibres and pores break them up along the grain.
    rings = rings + 0.06 * spectral(H, W, 1.2, ax=8.0, ay=1.0, seed=seed + 17, lo=30)
    ring_id = np.floor(rings)
    t = rings - ring_id
    # Earlywood light, darkening into latewood, then a sharp edge to the next ring.
    late_amt = smoothstep(0.3, 1.0, t) ** 1.4 * (0.35 + 0.5 * hash01(ring_id.astype(np.int64) + b * 977, seed + 9))

    # Pores: short dark streaks along the grain, denser in the earlywood.
    pn = blur_x(spectral(H, W, 0.2, seed=seed + 10), max(3, int(6 / px)))
    pn = (pn - pn.mean()) / pn.std()
    pore = smoothstep(2.0, 2.9, pn + 0.5 * (1 - late_amt)) * pores

    e, l = srgb(early), srgb(late)
    col = e[None, None] * (1 - late_amt[..., None]) + l[None, None] * late_amt[..., None]
    tone = 1 + 0.06 * spectral(H, W, 3.0, seed=seed + 11) + 0.07 * spectral(H, W, 1.8, ax=10.0, ay=1.0, seed=seed + 18, lo=8) + (hash01(b, seed + 12) - 0.5) * 0.16
    col = col * tone[..., None]
    hue = (hash01(b, seed + 13) - 0.5) * 0.06
    col[..., 0] *= 1 + hue
    col[..., 2] *= 1 - hue
    if streaks:
        st = smoothstep(1.0, 2.4, spectral(H, W, 2.2, ax=10.0, ay=1.0, seed=seed + 14)) * streaks
        col *= (1 - 0.35 * st)[..., None]
    col *= (1 - 0.45 * pore)[..., None]
    fine = spectral(H, W, 0.8, ax=4.0, ay=1.0, seed=seed + 15, lo=200)
    col *= (1 + 0.025 * fine)[..., None]

    hgt = -0.10 * pore + 0.025 * late_amt + 0.004 * fine
    rough = gloss + 0.05 * spectral(H, W, 2.5, seed=seed + 16) + 0.25 * pore - 0.04 * late_amt

    # Joints between boards: a hairline glue line, or a recessed batten.
    edge = np.minimum(yb, bw_mm - yb)          # mm to the nearest board edge
    if batten:
        bwid, bdep = batten
        groove = 1 - smoothstep(bwid / 2 - 0.5, bwid / 2 + 2.5, edge)
        hgt = hgt - bdep * groove
        col *= (1 - 0.45 * groove)[..., None]
        # Eased edges on the boards catch the light.
        ease = smoothstep(bwid / 2 + 2.5, bwid / 2 + 6, edge)
        hgt = hgt - 0.8 * (1 - ease) * (1 - groove)
        rough = rough + 0.2 * groove
    else:
        glue = 1 - smoothstep(0.0, 0.35, edge)
        col *= (1 - 0.18 * glue)[..., None]
        hgt = hgt - 0.05 * glue
    if length_mm:
        # Butt joints: a tight seam with slightly eased ends, a shadow line in the light.
        end = np.minimum(s_mm, length_mm - s_mm)
        butt = 1 - smoothstep(0.2, 1.6, end)
        col *= (1 - 0.55 * butt)[..., None]
        hgt = hgt - 0.9 * butt
        rough = rough + 0.15 * butt

    save(f'{name}_col', col, size)
    save(f'{name}_nrm', normal_map(hgt, px, 1.0), size, 90)
    save(f'{name}_rgh', np.clip(rough, 0.05, 1.0), size, 75)


# ---------------------------------------------------------------- fabric

def corduroy(size=1024, span_mm=100, wales=14, seed=40):
    """Jumbo-wale corduroy (7 mm wales), running up the texture. Grey: tinted by the
    material. No broad mottling: a 10 cm tile would show it repeating."""
    H = W = size
    px = span_mm / size
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    u = (x / W * wales) % 1.0
    ridge = np.sqrt(np.clip(1 - np.abs(2 * u - 1) ** 3, 0, 1))
    fib = spectral(H, W, 0.6, seed=seed, lo=150)
    hgt = 1.6 * ridge + 0.08 * fib
    alb = 0.5 + 0.42 * ridge ** 0.6 + 0.035 * fib
    save('corduroy_col', np.repeat(alb[..., None], 3, -1), size)
    save('corduroy_nrm', normal_map(hgt, px, 0.8), size, 82)


def boucle(size=1024, span_mm=120, seed=50):
    """Nubby boucle on a plain weave, heathered: the pit's upholstery."""
    H = W = size
    px = span_mm / size
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    p = W / 96                                  # 96 threads across, ~1.25 mm each
    weave = 0.5 + 0.5 * np.sin(np.pi * x / p) * np.sin(np.pi * y / p)
    loops = smoothstep(0.6, 1.8, spectral(H, W, 0.4, seed=seed, lo=40, hi=170))
    loops2 = smoothstep(0.9, 2.0, spectral(H, W, 0.4, seed=seed + 1, lo=60, hi=220))
    fib = spectral(H, W, 0.5, seed=seed + 2, lo=250)
    hgt = 0.3 * weave + 1.4 * loops + 0.9 * loops2 + 0.06 * fib
    heather = spectral(H, W, 0.3, seed=seed + 3, lo=120)
    alb = 0.5 + 0.3 * (loops + loops2) * 0.6 + 0.1 * weave + 0.07 * np.tanh(heather) + 0.03 * fib
    alb = np.clip(alb, 0, 1)
    rgb = np.stack([alb * 1.0, alb * 0.97, alb * 0.93], -1)
    fleck = smoothstep(2.3, 2.8, heather)
    rgb = rgb * (1 - 0.35 * fleck)[..., None] + np.array([0.95, 0.9, 0.8], F32) * 0.35 * fleck[..., None]
    save('boucle_col', rgb, size)
    save('boucle_nrm', normal_map(hgt, px, 0.7), size, 82)


def shag(size=1024, span_mm=600, seed=80):
    """Shag pile for shell texturing: a height map (how tall the pile stands at each
    point; each layer of the rug is cut away below its own height) and two colour
    maps, the rug's and the pit's. Strands are yarn tufts that rise from the backing
    and flop over in every direction: tallest at the root, low at the tip."""
    H = W = size
    px = span_mm / size
    rng = np.random.default_rng(seed)
    hgt = np.zeros((H, W), F32)
    sid = np.full((H, W), -1, np.int64)
    tip = np.zeros((H, W), F32)                   # 0 at a tuft's root, 1 at its tip
    n = 14000
    xs, ys = rng.uniform(0, W, n), rng.uniform(0, H, n)
    ang = rng.uniform(0, 2 * np.pi, n)
    # Long, loose tufts of uneven height: a deep shag, not a trimmed pile.
    length = rng.uniform(12, 36, n) / px * 0.6    # tuft reach in pixels
    rad = rng.uniform(2.6, 4.8, n) / px * 0.6     # yarn half-thickness in pixels
    top = 0.32 + 0.68 * rng.uniform(0, 1, n) ** 0.7
    ply = 4.6 / px * 0.6                          # pitch of the yarn's twist, in pixels
    for i in np.argsort(top):                     # draw short tufts first, tall ones over them
        L, r = length[i], rad[i]
        ext = int(L + r + 2)
        gy, gx = np.mgrid[-ext:ext + 1, -ext:ext + 1].astype(F32)
        dx, dy = np.cos(ang[i]), np.sin(ang[i])
        t = np.clip(gx * dx + gy * dy, 0, L)       # position along the tuft
        d = np.hypot(gx - t * dx, gy - t * dy)     # distance from its centre line
        cross = np.clip(1 - (d / r) ** 2, 0, 1) ** 0.5
        prof = 1 - 0.75 * (t / L) ** 1.3
        # Twisted plies: diagonal ridges along the yarn.
        side = (gy * dx - gx * dy) / r
        twist = 0.92 + 0.08 * np.cos(2 * np.pi * t / ply + 2.0 * side)
        h = top[i] * prof * cross * twist
        yy = (np.arange(-ext, ext + 1) + int(ys[i])) % H
        xx = (np.arange(-ext, ext + 1) + int(xs[i])) % W
        cur = hgt[np.ix_(yy, xx)]
        win = h > cur
        cur[win] = h[win]
        hgt[np.ix_(yy, xx)] = cur
        cs = sid[np.ix_(yy, xx)]
        cs[win] = i
        sid[np.ix_(yy, xx)] = cs
        ct = tip[np.ix_(yy, xx)]
        ct[win] = (t / L)[win]
        tip[np.ix_(yy, xx)] = ct
    base = np.clip(hgt, 0, 1)
    for name, tones, backing in (
        ('shag_rug', ['#b5541f', '#c9662a', '#9c4518', '#d9822f', '#a84a1a', '#e09040'], '#3a160a'),
        ('shag_pit', ['#8a3a15', '#7a3010', '#a2461b', '#6e2a0e', '#94401a'], '#2a0e05'),
    ):
        pal = np.array([srgb(c) for c in tones])
        pick = pal[(hash01(np.maximum(sid, 0), 7) * len(pal)).astype(np.int64)]
        # Deep in the pile is in shadow; tips are a touch lighter, worn and sun-faded.
        shade = ((0.38 + 0.62 * base) * (1 + 0.16 * tip))[..., None]
        col = np.where((sid >= 0)[..., None], pick * shade, srgb(backing))
        col *= (1 + 0.06 * spectral(H, W, 0.5, seed=seed + 1, lo=200))[..., None]
        save(f'{name}_col', col, size)
    a = (np.clip(base, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a)
    im.save(os.path.join(OUT, 'shag_hgt_hi.png'), optimize=False)
    im.resize((size // 2, size // 2), Image.LANCZOS).save(os.path.join(OUT, 'shag_hgt_lo.png'), optimize=False)


# ---------------------------------------------------------------- stone and concrete

def segments(total, lo, hi, rng):
    """Lengths summing exactly to total, each roughly in [lo, hi]."""
    out = []
    while sum(out) < total:
        out.append(rng.uniform(lo, hi))
    over = sum(out) - total
    out[-1] -= over
    if out[-1] < lo and len(out) > 1:
        last = out.pop()
        out[-1] += last
    return np.cumsum([0] + out)


def ledgestone(size=2048, span_mm=1200, seed=60):
    """Thin stones laid in long horizontal courses with deep raked joints, after
    Wright's hearths. Tiles both ways: courses and stones wrap around."""
    H = W = size
    px = span_mm / size
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    y_mm, x_mm = y * px, x * px
    rows = segments(span_mm, 25, 95, rng)
    ri = np.clip(np.searchsorted(rows, y_mm[:, 0], side='right') - 1, 0, len(rows) - 2)
    top, bot = rows[ri], rows[ri + 1]
    sid = np.zeros((H, W), np.int64)
    dx_edge = np.zeros((H, W), F32)
    for r in range(len(rows) - 1):
        cols = segments(span_mm, 150, 720, rng)
        off = rng.uniform(0, span_mm)
        mask = ri == r
        xm = (x_mm[mask] - off) % span_mm
        ci = np.clip(np.searchsorted(cols, xm, side='right') - 1, 0, len(cols) - 2)
        sid[mask] = r * 1000 + ci
        dx_edge[mask] = np.minimum(xm - cols[ci], cols[ci + 1] - xm)
    dy_edge = np.minimum(y_mm - top[:, None], bot[:, None] - y_mm)
    # Split stone has ragged edges: the joint line wanders.
    edge = np.minimum(dx_edge, dy_edge) + 2.0 * spectral(H, W, 1.6, seed=seed + 1, lo=25, hi=90)
    joint = 3.0
    face = smoothstep(joint, joint + 1.6, edge)
    bevel = smoothstep(joint, joint + 10 + 8 * hash01(sid, seed + 2), edge)
    proj = 5 + 20 * hash01(sid, seed + 3) ** 2
    strata = spectral(H, W, 2.4, ax=5.0, ay=1.0, seed=seed + 4)
    chip = spectral(H, W, 2.2, seed=seed + 5, lo=20)
    hgt = bevel * (proj + 2.0 * strata + 1.2 * chip) - 16 * (1 - face)

    palette = np.array([srgb(c) for c in ('#a8977d', '#8f7d66', '#b5a184', '#7d6f62', '#9c8468', '#a08a70', '#86766a', '#b39a78')])
    base = palette[(hash01(sid, seed + 6) * len(palette)).astype(np.int64)]
    tone = 1 + 0.09 * strata + 0.05 * chip + 0.12 * (hash01(sid, seed + 7) - 0.5)
    col = base * tone[..., None]
    rust = smoothstep(1.0, 2.2, spectral(H, W, 2.8, seed=seed + 8)) * 0.35
    col = col * (1 - rust[..., None]) + np.array([0.55, 0.36, 0.22], F32) * rust[..., None] * tone[..., None]
    mortar = np.array([0.16, 0.13, 0.11], F32) * (1 + 0.1 * chip[..., None])
    col = col * face[..., None] + mortar * (1 - face[..., None])
    rough = 0.78 + 0.08 * chip - 0.1 * face * hash01(sid, seed + 9) + 0.12 * (1 - face)
    save('ledgestone_col', col, size)
    save('ledgestone_nrm', normal_map(hgt, px, 0.5), size, 85)
    save('ledgestone_rgh', np.clip(rough, 0, 1), size, 75)


def concrete(size=2048, span_mm=2440, seed=70):
    """Wright's Cherokee red floor: integrally coloured concrete, waxed and buffed,
    scored on a four-foot grid."""
    H = W = size
    px = span_mm / size
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    mott = spectral(H, W, 3.2, seed=seed)
    mid = spectral(H, W, 2.0, seed=seed + 1, lo=12)
    # Trowel swirls: domain-warped streaks.
    wx = spectral(H, W, 3.0, seed=seed + 2) * 40
    wy = spectral(H, W, 3.0, seed=seed + 3) * 40
    sw = spectral(H, W, 1.8, ax=3.0, ay=1.0, seed=seed + 4)
    swirl = sw[(y.astype(int) + wy.astype(int)) % H, (x.astype(int) + wx.astype(int)) % W]
    agg = smoothstep(2.6, 3.4, spectral(H, W, 0.1, seed=seed + 5))
    base = srgb('#7d3626')
    col = base * (1 + 0.10 * mott + 0.05 * mid + 0.035 * swirl)[..., None]
    col[..., 1] *= 1 - 0.04 * mott
    col = col * (1 - 0.25 * agg[..., None]) + np.array([0.62, 0.45, 0.38], F32) * 0.25 * agg[..., None]
    # Scored joints every 1220 mm.
    gx = np.minimum((x * px) % 1220, 1220 - (x * px) % 1220)
    gy = np.minimum((y * px) % 1220, 1220 - (y * px) % 1220)
    g = 1 - smoothstep(1.5, 3.5, np.minimum(gx, gy))
    col *= (1 - 0.5 * g)[..., None]
    hgt = -3.0 * g - 0.15 * agg + 0.02 * mid
    rough = 0.32 + 0.1 * swirl + 0.06 * mott + 0.4 * g + 0.2 * agg
    save('concrete_col', col, size)
    save('concrete_nrm', normal_map(hgt, px, 1.0), size, 90)
    save('concrete_rgh', np.clip(rough, 0.05, 1), size, 75)


def slumpblock(size=2048, span_mm=1220, seed=90):
    """Slump block: concrete masonry pressed out of the mould while still wet so its
    faces bulge and its edges sag like adobe brick. The 1970s desert-modern stand-in
    for adobe. Units are 16 x 8 in (406 x 203 mm nominal) in running bond with
    deep raked joints. Tiles both ways (3 units across, 6 courses down)."""
    H = W = size
    px = span_mm / size
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    y_mm, x_mm = y * px, x * px
    course, unit = span_mm / 6.0, span_mm / 3.0
    ri = np.floor(y_mm / course).astype(np.int64)
    off = (ri % 2) * unit / 2  # running bond, half-unit offset
    xu = (x_mm + off) % span_mm
    ci = np.floor(xu / unit).astype(np.int64)
    sid = (ri % 6) * 10 + ci
    u = (xu - ci * unit) / unit            # 0..1 across the unit
    v = (y_mm - ri * course) / course      # 0..1 down the course
    # Each unit sags a little differently: a lumpy, uneven outline.
    wob = spectral(H, W, 2.0, seed=seed + 1, lo=8, hi=60)
    jx, jy = 5.0 / unit, 5.0 / course      # half joint, in unit fractions
    ex = np.minimum(u, 1 - u) * unit
    ey = np.minimum(v, 1 - v) * course
    edge = np.minimum(ex, ey) + 1.6 * wob
    joint = 4.5
    face = smoothstep(joint, joint + 2.5, edge)
    # The slumped face: a broad pillow bulge, sagging lower edge, plus wet-trowel ripples.
    bulge = np.sin(np.clip(u, 0, 1) * np.pi) ** 0.35 * np.sin(np.clip(v, 0, 1) * np.pi) ** 0.6
    sag = smoothstep(0.55, 1.0, v) * (0.6 + 0.8 * hash01(sid, seed + 2))
    ripple = spectral(H, W, 1.8, ax=3.0, ay=1.0, seed=seed + 3, lo=30, hi=400)
    grit = spectral(H, W, 0.6, seed=seed + 4, lo=300)
    pits = smoothstep(2.3, 3.2, spectral(H, W, 0.2, seed=seed + 5))
    roll = smoothstep(joint, joint + 30 + 14 * hash01(sid, seed + 6), edge)
    hgt = roll * (14 * bulge + 5 * sag + 1.4 * ripple + 0.25 * grit - 1.2 * pits) - 14 * (1 - face)

    palette = np.array([srgb(c) for c in ('#b68e68', '#a98262', '#bf9a73', '#9f7a5b', '#b38a63', '#c4a07c', '#a5805f')])
    base = palette[(hash01(sid, seed + 7) * len(palette)).astype(np.int64)]
    mott = spectral(H, W, 2.6, seed=seed + 8)
    tone = 1 + 0.06 * mott + 0.05 * ripple * roll + 0.03 * grit - 0.18 * pits + 0.10 * (hash01(sid, seed + 9) - 0.5)
    # Darker where the face rolls into the joint (it catches less light and more grime).
    tone *= 0.78 + 0.22 * roll
    col = base * tone[..., None]
    soot = smoothstep(0.8, 2.4, spectral(H, W, 3.0, seed=seed + 10)) * 0.12
    col *= (1 - soot)[..., None]
    mortar = srgb('#8c7a66') * (1 + 0.08 * grit[..., None])
    col = col * face[..., None] + mortar * 0.72 * (1 - face[..., None])
    rough = 0.86 + 0.06 * grit + 0.06 * pits - 0.06 * roll * hash01(sid, seed + 11)
    save('slumpblock_col', col, size, 90)
    save('slumpblock_nrm', normal_map(hgt, px, 0.55), size, 85)
    save('slumpblock_rgh', np.clip(rough, 0, 1), size, 75)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[2:])
    jobs = {
        'walnut': lambda: wood('walnut', boards=6, ring_mm=5.5, early='#7a5536', late='#3b2415', pores=1.0, streaks=0.8, seed=8),
        'teak': lambda: wood('teak', boards=5, ring_mm=4.5, early='#a5733f', late='#6b4220', pores=0.8, streaks=0.4, seed=12, gloss=0.38),
        'mahogany': lambda: wood('mahogany', boards=5, ring_mm=2.6, early='#7a3a20', late='#4a1d0c', pores=0.9, seed=17, gloss=0.3),
        # Wall boards: 8 ft (2438 mm) lengths, two to a course in a 4.9 m x 2.4 m tile.
        'cypress': lambda: wood('cypress', size=2048, span_mm=2438, boards=8, ring_mm=5.0, early='#b98552', late='#7a4c26', pores=0.5, knots=9, batten=(22, 10), seed=3, gloss=0.55, length_mm=2438, aspect=2),
        'corduroy': corduroy,
        'boucle': boucle,
        'ledgestone': ledgestone,
        'concrete': concrete,
        'slumpblock': slumpblock,
        'shag': shag,
    }
    for name, job in jobs.items():
        if only and name not in only:
            continue
        job()
        print('made', name)
