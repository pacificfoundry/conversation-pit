#!/usr/bin/env python3
"""Bake a night sky: an all-sky equirectangular image in galactic coordinates
(the Milky Way's plane along the middle, its centre in the middle), for the sky
dome outside the windows.

Usage: python3 scripts/make-sky.py public/sky [eso0932a.jpg]

With a photograph (ESO's Milky Way panorama, ESO/S. Brunier, CC BY 4.0) it
resizes that. Without one it paints a stand-in: stars sampled evenly over the
sphere and crowded toward the galactic plane, the glow of the band brightest at
the bulge, and dust lanes cutting through it.
"""
import os
import sys

import numpy as np
from PIL import Image

F32 = np.float32
OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/sky'
SRC = sys.argv[2] if len(sys.argv) > 2 else None
W, H = 4096, 2048


def spectral(h, w, beta, seed, lo=0.0, hi=None):
    rng = np.random.default_rng(seed)
    spec = np.fft.rfft2(rng.standard_normal((h, w)).astype(F32))
    fy = np.fft.fftfreq(h)[:, None] * h
    fx = np.fft.rfftfreq(w)[None, :] * w
    f = np.sqrt(fx ** 2 + (fy * 2) ** 2)
    f[0, 0] = 1
    amp = f ** (-beta / 2)
    amp[0, 0] = 0
    if lo:
        amp *= 1 - np.exp(-(f / lo) ** 2)
    if hi:
        amp *= np.exp(-(f / hi) ** 2)
    out = np.fft.irfft2(spec * amp, s=(h, w)).astype(F32)
    return (out - out.mean()) / (out.std() + 1e-8)


def blur(a, sigma):
    """Gaussian blur by FFT (periodic), per channel."""
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2)).astype(F32)
    if a.ndim == 2:
        return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w)).astype(F32)
    return np.stack([blur(a[..., c], sigma) for c in range(a.shape[2])], -1)


def paint():
    rng = np.random.default_rng(7)
    lon = (np.arange(W, dtype=F32) + 0.5) / W * 360 - 180          # galactic l, 0 in the middle
    lat = 90 - (np.arange(H, dtype=F32) + 0.5) / H * 180            # galactic b
    L, B = np.meshgrid(lon, lat)
    # Diffuse band: a thin disc, thicker and brighter at the bulge, mottled by star clouds.
    bulge = np.exp(-((L / 22) ** 2 + (B / 11) ** 2))
    thick = 5.5 + 5 * bulge
    disc = np.exp(-(B / thick) ** 2) * (0.35 + 0.65 * np.exp(-(L / 95) ** 2))
    clouds = np.exp(0.55 * spectral(H, W, 2.6, 1, hi=300) + 0.35 * spectral(H, W, 1.6, 2, lo=40, hi=900))
    glow = disc * clouds * 0.42 + bulge * 0.35
    # Dust lanes: dark filaments along the plane; the Great Rift splits the band from the bulge outward.
    lanes = np.clip(spectral(H, W, 2.2, 3, hi=500) * 0.9 + 0.2, 0, None)
    rift = np.exp(-((B - 1.5 * np.sin(np.radians(L) * 1.2)) / 2.2) ** 2) * np.exp(-((L - 25) / 45) ** 2)
    dust = np.clip(np.exp(-(B / 4.5) ** 2) * lanes * 0.75 + rift * 0.85, 0, 0.92)
    warm = np.array([1.0, 0.86, 0.66], F32)
    cool = np.array([0.78, 0.84, 1.0], F32)
    tint = bulge[..., None] * warm + (1 - bulge[..., None]) * cool
    img = glow[..., None] * tint * (1 - dust[..., None])
    # A few rose-coloured nebulae along the plane.
    for _ in range(14):
        l0, b0, r0 = rng.uniform(-150, 150), rng.normal(0, 2.5), rng.uniform(1.2, 3.5)
        neb = np.exp(-(((L - l0) / r0) ** 2 + ((B - b0) / (r0 * 0.7)) ** 2)) * rng.uniform(0.05, 0.14)
        img += neb[..., None] * np.array([1.0, 0.35, 0.45], F32)
    # Stars: uniform over the sphere, then kept with a chance that rises toward the plane.
    n = 260000
    sl = rng.uniform(-180, 180, n).astype(F32)
    sb = np.degrees(np.arcsin(rng.uniform(-1, 1, n))).astype(F32)
    keep = rng.uniform(0, 1, n) < (0.22 + 0.78 * np.exp(-(sb / 12) ** 2) * (0.4 + 0.6 * np.exp(-(sl / 80) ** 2)))
    sl, sb = sl[keep], sb[keep]
    m = len(sl)
    mag = rng.pareto(1.6, m).astype(F32)                 # many faint, few bright
    bright = np.clip(0.05 * (1 + mag) ** 1.6, 0, 6)
    x = ((sl + 180) / 360 * W).astype(int) % W
    y = np.clip(((90 - sb) / 180 * H).astype(int), 0, H - 1)
    # Dust hides stars behind it.
    bright *= 1 - 0.85 * dust[y, x]
    temp = rng.uniform(0, 1, m)
    col = np.where(temp[:, None] < 0.15, [0.75, 0.85, 1.0], np.where(temp[:, None] > 0.85, [1.0, 0.8, 0.6], [1.0, 0.97, 0.92])).astype(F32)
    stars = np.zeros((H, W, 3), F32)
    np.add.at(stars, (y, x), col * bright[:, None])
    # Point spread: a sharp core plus a little halo, wider for the bright ones.
    img += blur(stars, 0.6) * 1.4 + blur(stars, 2.2) * 0.25
    # Airglow at the horizon is added on the dome itself; here, just the night's depth.
    img += np.array([0.006, 0.008, 0.016], F32)
    return np.clip(img, 0, 1) ** (1 / 1.15)


def main():
    os.makedirs(OUT, exist_ok=True)
    if SRC:
        im = Image.open(SRC).convert('RGB')
    else:
        im = Image.fromarray((paint() * 255 + 0.5).astype(np.uint8))
    for label, w in (('hi', 4096), ('lo', 2048)):
        im.resize((w, w // 2), Image.LANCZOS).save(os.path.join(OUT, f'milkyway_{label}.jpg'), quality=88)
    print('wrote', OUT)


main()
