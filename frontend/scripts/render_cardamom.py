#!/usr/bin/env python3
"""
Procedural renderer for the cardamom burst section (components/CardamomBurst.vue).

Renders a lit, textured cardamom pod (two halves split along the suture), the
inside of the pod packed with seeds, and individual seed sprites.

    python3 scripts/render_cardamom.py [out_dir]

Needs numpy + Pillow. Output defaults to public/images/cardamom/.
Canvas is 600x1120 px, which maps 1:1 (x2) onto the component's 300x560 layer.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public/images/cardamom'
OUT.mkdir(parents=True, exist_ok=True)

W, H = 600, 1120
CX = 300
Y_TOP, Y_BOT = 70, 1040
LEN = Y_BOT - Y_TOP
R_MAX = 196


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, sy, sx, seed):
    """Smooth value noise in 0..1, feature size (sy, sx) px."""
    rng = np.random.default_rng(seed)
    gh, gw = int(np.ceil(h / sy)) + 3, int(np.ceil(w / sx)) + 3
    g = rng.random((gh, gw)).astype(np.float32)
    im = Image.fromarray(g).resize((int(np.ceil(gw * sx)), int(np.ceil(gh * sy))), Image.BICUBIC)
    return np.clip(np.asarray(im)[:h, :w], 0, 1)


def fbm(h, w, sy, sx, seed, octaves=3):
    out, amp, tot = 0, 1.0, 0
    for o in range(octaves):
        out = out + amp * noise(h, w, max(1, sy / 2**o), max(1, sx / 2**o), seed + o * 17)
        tot += amp
        amp *= 0.5
    return out / tot


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def normalize(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)


# --------------------------------------------------------------------------
# Pod profile
# --------------------------------------------------------------------------
ys = np.arange(H, dtype=np.float32)
t_ = np.clip((ys - Y_TOP) / LEN, 0, 1)
t_eff = t_ ** 0.93
R_1d = R_MAX * np.sin(np.pi * t_eff) ** 0.86
R_1d[(ys < Y_TOP) | (ys > Y_BOT)] = 0
dR_1d = np.gradient(R_1d)


def pod_geometry(scale=1.0):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    R = R_1d[:, None] * scale + 0 * xx
    dR = dR_1d[:, None] * scale + 0 * xx
    dx = xx - CX
    u = np.clip(dx / np.maximum(R, 1e-3), -1, 1)
    phi = np.arcsin(u)
    inside = (R - np.abs(dx)) / np.sqrt(1 + dR**2)  # signed distance-ish for AA
    cover = np.clip(inside + 0.5, 0, 1) * (R > 0.5)
    return yy, xx, R, dR, dx, phi, cover


def shade_pod():
    yy, xx, R, dR, dx, phi, cover = pod_geometry()
    s = phi * R_MAX  # arc length across the surface

    # --- surface perturbation of the normal (ribs, faces, fibres)
    wob = (fbm(H, 1, 180, 1, 5, 2)[:, :1] - 0.5) * 5.0  # ribs meander along the length
    faces = 0.15 * np.cos(3 * phi + 0.5)
    ribs_raw = np.cos(17 * phi + wob + 1.3 * (fbm(H, W, 90, 400, 8, 2) - 0.5))
    ribs = 0.075 * ribs_raw
    # fibres: noise stretched along the pod axis, sampled in unrolled (arc, y) space
    tex = fbm(H, 800, 130, 2.4, 3, 4)
    xi = np.clip((s + 400).astype(int), 0, 799)
    fib = tex[np.arange(H)[:, None], xi]
    fine = (fib - 0.5) * 0.30
    delta = faces + ribs + fine
    phin = phi + delta

    N = np.stack([np.sin(phin), -dR * 1.1, np.cos(phin)], -1)
    N = normalize(N)

    # --- albedo
    mott = fbm(H, 800, 220, 140, 21, 3)[np.arange(H)[:, None], xi]
    patch = fbm(H, 800, 60, 60, 33, 3)[np.arange(H)[:, None], xi]
    base = np.array([134, 162, 74], np.float32)
    lite = np.array([186, 198, 108], np.float32)
    dark = np.array([82, 116, 46], np.float32)
    alb = mix(np.broadcast_to(base, (H, W, 3)).copy(), np.broadcast_to(lite, (H, W, 3)).copy(), smooth(0.35, 0.8, mott) * 0.8)
    alb = mix(alb, np.broadcast_to(dark, (H, W, 3)).copy(), smooth(0.55, 0.9, 1 - mott) * 0.55)
    valley = 0.5 * (1 - ribs_raw)
    alb = mix(alb, np.broadcast_to(dark, (H, W, 3)).copy(), valley * 0.34)
    alb = alb * (0.93 + 0.14 * patch[..., None])
    # dried, straw-coloured ends
    tt = np.clip((yy - Y_TOP) / LEN, 0, 1)
    end = np.maximum(smooth(0.13, 0.0, tt), smooth(0.87, 1.0, tt))
    straw = np.broadcast_to(np.array([156, 140, 80], np.float32), (H, W, 3)).copy()
    alb = mix(alb, straw, end * 0.75)
    # little brown blemishes
    rng = np.random.default_rng(4)
    sp = noise(H, 800, 3, 3, 71)[np.arange(H)[:, None], xi]
    spots = smooth(0.80, 0.9, sp) * smooth(0.3, 0.6, patch)
    alb = mix(alb, np.broadcast_to(np.array([104, 112, 52], np.float32), (H, W, 3)).copy(), spots * 0.25)

    # --- lighting
    Ld = normalize(np.array([-0.55, -0.55, 0.65], np.float32))
    Hv = normalize(Ld + np.array([0, 0, 1], np.float32))
    ndl = N @ Ld
    wrap = np.clip(ndl * 0.78 + 0.22, 0, 1) ** 1.25
    spec = np.clip(N @ Hv, 0, 1)
    spec_c = (spec ** 38) * 0.28 + (spec ** 7) * 0.07
    spec_c *= 0.55 + 0.9 * np.clip(fib, 0, 1)  # broken-up, waxy highlight
    fill = np.clip(N @ normalize(np.array([0.6, 0.35, 0.5], np.float32)), 0, 1) * 0.11
    amb = 0.30
    ndv = np.clip(N[..., 2], 0, 1)
    sss = (1 - ndv) ** 2.0 * 0.20

    col = alb * (amb + wrap * 0.95 + fill)[..., None]
    col += (alb * np.array([1.0, 0.95, 0.5], np.float32)) * sss[..., None] * 0.6
    col += spec_c[..., None] * np.array([255, 250, 225], np.float32)
    col *= (0.55 + 0.45 * np.clip(np.cos(phi), 0, 1) ** 0.5)[..., None]  # edge falloff
    col *= (1 - 0.30 * valley * (1 - wrap))[..., None]

    # --- stalk remnant (top) and nub (bottom)
    rgba = np.zeros((H, W, 4), np.float32)
    rgba[..., :3] = np.clip(col, 0, 255)
    rgba[..., 3] = cover * 255

    def stalk(y0, y1, half, base_col):
        yy2, xx2 = np.mgrid[0:H, 0:W].astype(np.float32)
        d = (xx2 - CX) / half
        m = (np.abs(d) < 1) & (yy2 >= y0) & (yy2 <= y1)
        cyl = np.sqrt(np.clip(1 - d * d, 0, 1))
        tone = (0.55 + 0.6 * cyl * (0.8 - 0.35 * np.clip(d, -1, 1)))[..., None]
        grain = (0.9 + 0.2 * noise(H, W, 40, 1.6, 9))[..., None]
        c = np.array(base_col, np.float32) * tone * grain
        aa = np.clip((1 - np.abs(d)) * half + 0.5, 0, 1) * m
        return c, aa

    c, a = stalk(Y_TOP - 24, Y_TOP + 16, 8, (140, 120, 68))
    rgba[..., :3] = mix(rgba[..., :3], c, a)
    rgba[..., 3] = np.maximum(rgba[..., 3], a * 255)
    c, a = stalk(Y_BOT - 6, Y_BOT + 14, 6, (118, 98, 54))
    rgba[..., :3] = mix(rgba[..., :3], c, a)
    rgba[..., 3] = np.maximum(rgba[..., 3], a * 255)
    return rgba


def seam_x():
    n = (fbm(H, 1, 120, 1, 12, 2)[:, 0] - 0.5) * 10 + (noise(H, 1, 14, 1, 13)[:, 0] - 0.5) * 2.2
    return CX + n


def split_halves(rgba):
    sx = seam_x()
    xx = np.arange(W, dtype=np.float32)[None, :]
    dist = xx - sx[:, None]  # <0 left of seam
    flesh = np.array([226, 232, 184], np.float32)
    halves = []
    for side in (-1, 1):
        d = dist * side  # >0 means "outside this half"
        a = np.clip(0.5 - d, 0, 1)  # coverage of this half
        out = rgba.copy()
        inner = -d  # distance inside this half from the cut
        bevel = smooth(2.2, 0.0, inner) * (inner > -1)
        shade = 0.82 + 0.12 * (side * -1)
        out[..., :3] = mix(out[..., :3], flesh[None, None, :] * shade, bevel * 0.65)
        crease = smooth(6.0, 2.2, inner) * smooth(0, 2.2, inner) * 0.28
        out[..., :3] *= (1 - crease)[..., None]
        out[..., 3] = out[..., 3] * a
        halves.append(out)
    return halves


# --------------------------------------------------------------------------
# Seeds
# --------------------------------------------------------------------------
def render_seed(variant, w=128, h=160):
    rng = np.random.default_rng(100 + variant)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w / 2, h / 2
    # a rounded, three-sided wedge, slightly different each variant
    a, b = w * (0.37 + 0.02 * (variant % 2)), h * (0.38 + 0.015 * (variant % 3))
    ang = np.arctan2((yy - cy) / b, (xx - cx) / a)
    rr = np.sqrt(((xx - cx) / a) ** 2 + ((yy - cy) / b) ** 2)
    shape = 1 + 0.11 * np.cos(3 * ang + variant * 1.1) + 0.07 * np.cos(2 * ang + variant) + 0.04 * np.cos(5 * ang + variant * 2)
    r = rr / shape
    cover = np.clip((1 - r) * a * 0.8 + 0.5, 0, 1)
    z = np.sqrt(np.clip(1 - r**2, 0, 1)) ** 0.8
    # transverse wrinkles + pitting
    wr = np.sin((yy * 0.55) + 3.2 * noise(h, w, 18, 18, 200 + variant) + 1.7 * (xx / w)) * 0.5 + 0.5
    pit = noise(h, w, 3, 3, 300 + variant)
    bump = (wr - 0.5) * 0.22 + (pit - 0.5) * 0.22
    zz = z + bump * z
    gy, gx = np.gradient(zz)
    N = normalize(np.stack([-gx * 3.0, -gy * 3.0, np.ones_like(zz) * 0.55], -1))
    N = normalize(N + np.stack([(xx - cx) / a, (yy - cy) / b, 0 * xx], -1) * 0.55 * np.stack([1 - z, 1 - z, 0 * z], -1) * 0 + np.stack([(xx - cx) / a * 0.55, (yy - cy) / b * 0.55, 0 * xx + 0.0], -1))
    Ld = normalize(np.array([-0.55, -0.6, 0.6], np.float32))
    wrap = np.clip(N @ Ld * 0.85 + 0.15, 0, 1) ** 1.2
    Hv = normalize(Ld + np.array([0, 0, 1], np.float32))
    spec = np.clip(N @ Hv, 0, 1) ** 30 * 0.16
    base = np.array([66, 38, 22], np.float32)
    dk = np.array([26, 15, 9], np.float32)
    lt = np.array([104, 70, 44], np.float32)
    m = fbm(h, w, 20, 20, 400 + variant, 3)
    alb = mix(np.broadcast_to(base, (h, w, 3)).copy(), np.broadcast_to(dk, (h, w, 3)).copy(), smooth(0.4, 0.8, m) * 0.7)
    alb = mix(alb, np.broadcast_to(lt, (h, w, 3)).copy(), smooth(0.55, 0.9, 1 - m) * 0.5 * (1 - wr * 0.6))
    # sticky tan aril residue near one end
    aril = smooth(0.55, 0.95, noise(h, w, 8, 8, 500 + variant)) * smooth(0.2, 1.0, (yy - cy) / b * (1 if variant % 2 else -1))
    alb = mix(alb, np.broadcast_to(np.array([150, 118, 76], np.float32), (h, w, 3)).copy(), aril * 0.4)
    col = alb * (0.30 + wrap * 0.95)[..., None] + spec[..., None] * 255
    col *= (0.6 + 0.4 * z)[..., None]
    out = np.zeros((h, w, 4), np.float32)
    out[..., :3] = np.clip(col, 0, 255)
    out[..., 3] = cover * 255
    return out


def to_img(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


# --------------------------------------------------------------------------
# Inside of the pod, packed with seeds
# --------------------------------------------------------------------------
def render_cavity(seed_sprites):
    yy, xx, R, dR, dx, phi, cover = pod_geometry(0.90)
    s = phi * R_MAX
    xi = np.clip((s + 400).astype(int), 0, 799)
    fib = fbm(H, 800, 110, 3.0, 61, 3)[np.arange(H)[:, None], xi]
    delta = (fib - 0.5) * 0.25 + 0.04 * np.cos(11 * phi)
    N = normalize(np.stack([-np.sin(phi + delta), dR, np.cos(phi + delta)], -1))
    Ld = normalize(np.array([-0.5, -0.6, 0.62], np.float32))
    wrap = np.clip(N @ Ld * 0.8 + 0.2, 0, 1) ** 1.2
    cream = np.array([222, 224, 172], np.float32)
    green = np.array([150, 170, 92], np.float32)
    edge = np.clip(np.abs(phi) / (np.pi / 2), 0, 1)
    alb = mix(np.broadcast_to(cream, (H, W, 3)).copy(), np.broadcast_to(green, (H, W, 3)).copy(), edge**2.2 * 0.8)
    alb *= (0.92 + 0.16 * fib[..., None])
    col = alb * (0.34 + wrap * 0.78)[..., None]
    col *= (1 - 0.55 * smooth(0.55, 1.0, edge))[..., None]  # deep shadow under the rim
    rgba = np.zeros((H, W, 4), np.float32)
    rgba[..., :3] = col
    rgba[..., 3] = cover * 255
    base = to_img(rgba)

    # seed mass: three columns hung off the central placenta
    rng = np.random.default_rng(7)
    items = []
    for row in range(27):
        y = Y_TOP + 110 + row * 33 + rng.uniform(-8, 8)
        Rl = R_1d[int(y)] * 0.9
        if Rl < 60:
            continue
        for col_i, f in enumerate((-0.52, -0.17, 0.2, 0.55)):
            if abs(f) * Rl > Rl - 36:
                continue
            items.append((y + rng.uniform(-14, 14), CX + f * Rl + rng.uniform(-12, 12), rng.integers(0, 4), rng.uniform(0, 360), rng.uniform(0.78, 1.0)))
    items.sort()
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    seeds_layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for (y, x, v, rot, sc) in items:
        sp = seed_sprites[v].rotate(rot, resample=Image.BICUBIC, expand=True)
        size = (int(sp.width * 0.46 * sc), int(sp.height * 0.46 * sc))
        sp = sp.resize(size, Image.LANCZOS)
        pos = (int(x - sp.width / 2), int(y - sp.height / 2))
        sh = Image.new('RGBA', sp.size, (10, 12, 4, 0))
        sh.putalpha(sp.getchannel('A').point(lambda p: int(p * 0.65)))
        shadow.alpha_composite(sh, (pos[0] + 5, pos[1] + 7))
        seeds_layer.alpha_composite(sp, pos)
    shadow = shadow.filter(ImageFilter.GaussianBlur(5))
    clip = base.getchannel('A')
    base.alpha_composite(shadow)
    base.alpha_composite(seeds_layer)
    base.putalpha(clip)
    return base


if __name__ == '__main__':
    print('rendering seeds')
    seeds = [to_img(render_seed(v)) for v in range(4)]
    for i, s in enumerate(seeds):
        s.save(OUT / f'seed-{i}.webp', quality=90, method=6)

    print('rendering pod')
    pod = shade_pod()
    left, right = split_halves(pod)
    to_img(left).save(OUT / 'pod-left.webp', quality=92, method=6)
    to_img(right).save(OUT / 'pod-right.webp', quality=92, method=6)
    whole = Image.alpha_composite(to_img(left), to_img(right))

    print('rendering cavity')
    render_cavity(seeds).save(OUT / 'pod-inside.webp', quality=92, method=6)

    # contact sheet for eyeballing (not shipped): PREVIEW=1 python3 scripts/render_cardamom.py
    import os
    if not os.environ.get('PREVIEW'):
        print('done ->', OUT)
        raise SystemExit
    prev = Image.new('RGBA', (W * 3, H), (28, 74, 42, 255))
    prev.alpha_composite(whole, (0, 0))
    prev.alpha_composite(Image.open(OUT / 'pod-inside.webp').convert('RGBA'), (W, 0))
    for i, s in enumerate(seeds):
        prev.alpha_composite(s, (W * 2 + 20 + (i % 2) * 140, 40 + (i // 2) * 170))
    prev.convert('RGB').save(OUT / '_preview.png')
    print('done ->', OUT)
