#!/usr/bin/env python3
"""
CORDA Racing Academy - iRacing Chevrolet Corvette C8.R GTE livery generator.

Outputs (2048x2048, 24-bit RGB, uncompressed TGA, top-left origin):
  car_corda_c8rgte.tga         paint
  car_spec_corda_c8rgte.tga    spec map (R metallic / G roughness / B clearcoat)
  preview_c8r_paint.png        quick look
  preview_c8r_layout.png       paint + labelled UV boxes (+ template wireframe
                               with --template c8rgte_template.png)

Variants:
  --variant white (default)  white #F4F6F8 front/mid body, anthracite rear,
                             skirts, splitter and roof (the written spec)
  --variant dark             all-anthracite body like the reference photo

As with the BMW script, every panel is drawn upright and unmirrored, then
pasted into the UV box in REGIONS. Edit REGIONS to match the template.
Shared drawing helpers come from make_corda_livery.py in this folder.
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw

from make_corda_livery import (SS, SIZE, ANTHRACITE, PURPLE, GREEN, WHITE,
                               FONT_CANDIDATES_BOLD, FONT_CANDIDATES_MONO, Panel,
                               font, load_logo, with_keyline, grid, crosshair,
                               P_paste_layer, pixel_cluster, place, local_size, save_tga)

BODY_WHITE = (244, 246, 248)   # #F4F6F8

# --------------------------------------------------------------------------
# UV REGION MAP  (placeholder: edit to match c8rgte_template)
# --------------------------------------------------------------------------
REGIONS = {
    "left_side":  dict(box=(24, 40, 2024, 520), rot=0, nose="left"),     # driver side
    "right_side": dict(box=(24, 1528, 2024, 2008), rot=0, nose="right"), # passenger
    "top":        dict(box=(180, 580, 1700, 1220), rot=0, nose="left"),
    "front":      dict(box=(24, 1250, 744, 1490), rot=0),
    "rear":       dict(box=(780, 1250, 1500, 1490), rot=0),
    "mirror_l":   dict(box=(1540, 1250, 1740, 1360), rot=0),
    "mirror_r":   dict(box=(1540, 1380, 1740, 1490), rot=0),
    "wing_main":  dict(box=(1760, 1250, 2024, 1490), rot=0),
    "wing_l":     dict(box=(1760, 580, 2024, 880), rot=0),   # outer face
    "wing_r":     dict(box=(1760, 920, 2024, 1220), rot=0),  # outer face
}

# top view, 0 = nose .. 1 = tail (mid-engine layout)
TOP_ZONES = dict(hood=(0.00, 0.30), screen=(0.30, 0.42), roof=(0.42, 0.60),
                 engine=(0.60, 0.90), tail=(0.90, 1.00))

SKIRT_V = 0.85   # side skirt starts at this fraction of the side panel height


# --------------------------------------------------------------------------
# Logo variants
# --------------------------------------------------------------------------
def _recolor(logo, fn):
    a = np.asarray(logo).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:]
    out = fn(rgb)
    return Image.fromarray(np.concatenate([out, al], axis=2).clip(0, 255).astype(np.uint8), "RGBA")


def logo_on_light(logo):
    """White lettering -> anthracite so the logo reads on a white body."""
    def fn(rgb):
        t = np.clip((rgb.min(axis=2, keepdims=True) / 255.0 - 0.45) / 0.30, 0, 1)
        return rgb * (1 - t) + np.array(ANTHRACITE, np.float32) * t
    return _recolor(logo, fn)


def logo_white(logo):
    return _recolor(logo, lambda rgb: np.full_like(rgb, 255.0))


# --------------------------------------------------------------------------
# Geometry helpers
# --------------------------------------------------------------------------
def bezier(p0, p1, p2, p3, n=80):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = map(np.array, (p0, p1, p2, p3))
    return ((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1
            + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3)


def ribbon(P, pts, w0, w1, color, tip=0.0, tail_cut=0.0):
    """Filled ribbon along pts (Nx2, 1x px) with width w0->w1, optional arrow tip
    and a slanted tail cut (tail_cut px shifts the top edge start backwards)."""
    pts = np.asarray(pts, np.float64)
    tang = np.gradient(pts, axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    nrm = np.stack([-tang[:, 1], tang[:, 0]], axis=1)
    wid = np.linspace(w0, w1, len(pts))[:, None] / 2
    top, bot = pts + nrm * wid, pts - nrm * wid
    top[0] += tang[0] * tail_cut
    poly = list(map(tuple, top))
    if tip:
        poly.append(tuple(pts[-1] + tang[-1] * tip))
    poly += list(map(tuple, bot[::-1]))
    P.poly(poly, color)


def waveform(dr, X, Y, u0, u1, v0, amp, freq, phase, color, width=2):
    pts = []
    for i in range(140):
        u = u0 + (u1 - u0) * i / 139
        v = v0 + amp * (np.sin(freq * i / 139 * 2 * np.pi + phase)
                        + 0.35 * np.sin(3.1 * freq * i / 139 * 2 * np.pi + 2 * phase))
        pts.append((X(u) * SS, Y(v) * SS))
    dr.line(pts, fill=color, width=width * SS, joint="curve")


# --------------------------------------------------------------------------
# Panels
# --------------------------------------------------------------------------
def side_panel(w, h, nose, body, logo_body, logo, rng):
    P = Panel(w, h, body)
    left = nose == "left"
    X = (lambda u: u * w) if left else (lambda u: (1 - u) * w)
    Y = lambda v: v * h
    uv = lambda pts: [(X(u), Y(v)) for u, v in pts]
    ub = lambda v: 0.66 + 0.07 * (1 - v)       # diagonal white -> anthracite edge

    # 1. anthracite rear quarter (diagonal behind the intake) + side skirt
    rear_poly = uv([(ub(0), 0), (1.0, 0), (1.0, 1), (ub(1), 1)])
    P.poly(rear_poly, ANTHRACITE)
    P.rect(0, Y(SKIRT_V), w, h, ANTHRACITE)
    # green pinline along the diagonal edge
    P.poly(uv([(ub(0) - 0.006, 0), (ub(0), 0), (ub(SKIRT_V), SKIRT_V),
               (ub(SKIRT_V) - 0.006, SKIRT_V)]), GREEN)

    # 2. telemetry grid + waveforms on the dark rear quarter
    lay, dr = P.layer()
    grid(dr, 0, 0, w, h, 26, GREEN + (70,), border=False)
    waveform(dr, X, Y, 0.70, 0.99, 0.30, 0.05, 3.0, 0.4, GREEN + (200,), 2)
    waveform(dr, X, Y, 0.70, 0.99, 0.52, 0.04, 4.5, 1.7, PURPLE + (200,), 2)
    waveform(dr, X, Y, 0.70, 0.99, 0.70, 0.03, 6.0, 2.9, GREEN + (120,), 1)
    mono = font(FONT_CANDIDATES_MONO, 12)
    for (u, v) in [(0.80, 0.18), (0.92, 0.44), (0.84, 0.62)]:
        crosshair(dr, X(u), Y(v), 8, PURPLE + (200,))
        lab = P.text_image(f"T+{u * 10:.2f}s", mono, GREEN + (200,))
        P_paste_layer(dr, lab, X(u) + (1 if left else -1) * (14 + lab.width / SS / 2), Y(v) - 11)
    mask = Image.new("L", P.img.size, 0)
    ImageDraw.Draw(mask).polygon(P.s(rear_poly), fill=255)
    P.comp(lay, mask)

    # 3. two-tone arrow ribbons: front arch -> across the door -> side intake
    purple_path = bezier((0.10, 0.74), (0.34, 0.75), (0.52, 0.70), (0.655, 0.38))
    ribbon(P, uv(purple_path), 0.035 * h, 0.13 * h, PURPLE, tip=0.05 * w, tail_cut=0.03 * w)
    green_path = bezier((0.14, 0.81), (0.38, 0.80), (0.56, 0.76), (0.645, 0.56))
    ribbon(P, uv(green_path), 0.02 * h, 0.06 * h, GREEN, tip=0.035 * w, tail_cut=0.02 * w)
    upper_path = bezier((0.24, 0.30), (0.40, 0.27), (0.54, 0.22), (0.66, 0.12))
    ribbon(P, uv(upper_path), 0.012 * h, 0.05 * h, GREEN, tip=0.03 * w, tail_cut=0.015 * w)
    upper2 = bezier((0.36, 0.36), (0.48, 0.33), (0.58, 0.28), (0.685, 0.18))
    ribbon(P, uv(upper2), 0.01 * h, 0.04 * h, PURPLE, tip=0.025 * w, tail_cut=0.012 * w)

    # 4. main logo across the door centre, nose end lifted, never mirrored
    angle = -4.0 if left else 4.0
    keyc = body
    P.paste_center(with_keyline(logo_body, 8, keyc), X(0.43), Y(0.55), width=0.31 * w, angle=angle)

    # 5. URL on the dark side skirt
    P.text("CORDARACINGACADEMY.COM", X(0.42), Y((SKIRT_V + 1) / 2), font(FONT_CANDIDATES_BOLD, 44),
           WHITE + (255,), tracking=1.5)
    return P.done()


def top_panel(w, h, body, logo_body, logo, rng):
    P = Panel(w, h, body)
    X = lambda u: u * w
    Y = lambda v: v * h
    hz0, hz1 = TOP_ZONES["hood"]
    rz0, rz1 = TOP_ZONES["roof"]
    ez0, _ = TOP_ZONES["engine"]

    # dark roof, engine cover and tail (screen area is glass, left as body colour)
    P.rect(X(rz0), 0, w, h, ANTHRACITE)

    # hood: purple + green diagonal stripes framing the vents, out to the A-pillars
    for side in (-1, 1):
        def V(v):  # mirror across the centreline
            return Y(0.5 + side * (v - 0.5))
        P.poly([(X(0.03), V(0.40)), (X(0.06), V(0.37)), (X(hz1), V(0.12)),
                (X(hz1), V(0.19))], PURPLE)
        P.poly([(X(0.06), V(0.43)), (X(0.08), V(0.415)), (X(hz1), V(0.21)),
                (X(hz1), V(0.24))], GREEN)
    # hood logo: lettering top faces the windscreen -> reads from the front
    P.paste_center(with_keyline(logo_body, 6, body), X(0.20), Y(0.5), width=0.30 * h, angle=-90)

    # roof: purple/green centre accents + white-lettered logo
    for side in (-1, 1):
        P.rect(X(rz0 + 0.01), Y(0.5) + side * 0.17 * h - 4, X(rz1 - 0.01),
               Y(0.5) + side * 0.17 * h + 4, PURPLE if side < 0 else GREEN)
    P.paste_center(logo, X((rz0 + rz1) / 2), Y(0.5), width=0.30 * h, angle=-90)

    # engine cover: faint telemetry grid + waveform
    lay, dr = P.layer()
    grid(dr, X(ez0 + 0.02), Y(0.12), X(0.98), Y(0.88), 26, GREEN + (55,), border=False)
    waveform(dr, X, Y, ez0 + 0.02, 0.98, 0.5, 0.06, 2.5, 0.8, PURPLE + (170,), 2)
    P.comp(lay)
    return P.done()


def front_panel(w, h, body, rng):
    P = Panel(w, h, body)
    P.rect(0, h * 0.74, w, h, ANTHRACITE)                       # splitter
    for side in (0, 1):                                          # corner slashes
        if side == 0:
            P.poly([(w * 0.02, h * 0.18), (w * 0.08, h * 0.18), (w * 0.20, h * 0.74),
                    (w * 0.14, h * 0.74)], PURPLE)
            P.poly([(w * 0.10, h * 0.18), (w * 0.125, h * 0.18), (w * 0.245, h * 0.74),
                    (w * 0.22, h * 0.74)], GREEN)
        else:
            P.poly([(w * 0.98, h * 0.18), (w * 0.92, h * 0.18), (w * 0.80, h * 0.74),
                    (w * 0.86, h * 0.74)], PURPLE)
            P.poly([(w * 0.90, h * 0.18), (w * 0.875, h * 0.18), (w * 0.755, h * 0.74),
                    (w * 0.78, h * 0.74)], GREEN)
    return P.done()


def rear_panel(w, h, rng):
    P = Panel(w, h, ANTHRACITE)
    lay, dr = P.layer()
    grid(dr, 0, 0, w, h, 22, GREEN + (45,), border=False)
    P.comp(lay)
    P.text("DATA-DRIVEN PERFORMANCE", w / 2, h * 0.50, font(FONT_CANDIDATES_BOLD, 34),
           WHITE + (255,), tracking=4)
    P.rect(w * 0.20, h * 0.66, w * 0.50, h * 0.66 + 5, PURPLE)
    P.rect(w * 0.50, h * 0.66, w * 0.80, h * 0.66 + 5, GREEN)
    return P.done()


def solid(w, h, color):
    return Panel(w, h, color).done()


def endplate(w, h, logo_w):
    P = Panel(w, h, PURPLE)
    P.paste_center(logo_w, w / 2, h / 2, width=0.86 * w)
    return P.done()


# --------------------------------------------------------------------------
# Spec map
# --------------------------------------------------------------------------
def build_spec(paint):
    """White body: 25/65/190 | purple+green: 115/65/190 | anthracite: 25/210/0."""
    a = np.asarray(paint).astype(np.float32)
    mx, mn = a.max(axis=2), a.min(axis=2)
    chroma = (mx - mn) / 255.0          # purple ~0.45, green ~0.49, greys < 0.04
    accent = np.clip((chroma - 0.10) / 0.15, 0, 1)
    lum = a.mean(axis=2) / 255.0
    lw, ld = np.mean(BODY_WHITE) / 255.0, np.mean(ANTHRACITE) / 255.0
    dark = np.clip((lw - lum) / (lw - ld), 0, 1) * (1 - accent)
    R = 25 + 90 * accent
    G = 65 + 145 * dark
    B = 190 * (1 - dark)
    return Image.fromarray(np.dstack([R, G, B]).round().astype(np.uint8), "RGB")


def layout_preview(paint, template_path=None):
    prev = paint.convert("RGBA")
    if template_path:
        t = np.asarray(Image.open(template_path).convert("RGBA").resize((SIZE, SIZE))).astype(np.float32)
        a = t[..., 3] if t[..., 3].min() < 250 else np.clip((128 - t[..., :3].mean(axis=2)) * 2, 0, 255)
        wire = np.zeros_like(t)
        wire[..., 0], wire[..., 1], wire[..., 2], wire[..., 3] = 255, 40, 40, a * 0.9
        prev.alpha_composite(Image.fromarray(wire.astype(np.uint8), "RGBA"))
    d = ImageDraw.Draw(prev)
    f = font(FONT_CANDIDATES_MONO, 14)
    for name, reg in REGIONS.items():
        d.rectangle(reg["box"], outline=(255, 200, 0, 255), width=3)
        d.text((reg["box"][0] + 6, reg["box"][1] + 4), name, fill=(255, 140, 0, 255), font=f)
    return prev.convert("RGB")


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--logo", default=os.path.join(here, "corda_logo.png"))
    ap.add_argument("--template", default=None, help="c8rgte_template.png (preview only)")
    ap.add_argument("--variant", choices=["white", "dark"], default="white")
    ap.add_argument("--out", default=here)
    ap.add_argument("--seed", type=int, default=3)
    args = ap.parse_args()

    rng = np.random.default_rng(args.seed)
    logo = load_logo(args.logo)
    body = BODY_WHITE if args.variant == "white" else ANTHRACITE
    logo_body = logo_on_light(logo) if args.variant == "white" else logo
    logo_w = logo_white(logo)

    canvas = Image.new("RGB", (SIZE, SIZE), body)   # base coat everywhere
    b = {
        "left_side":  lambda w, h: side_panel(w, h, "left", body, logo_body, logo, rng),
        "right_side": lambda w, h: side_panel(w, h, "right", body, logo_body, logo, rng),
        "top":        lambda w, h: top_panel(w, h, body, logo_body, logo, rng),
        "front":      lambda w, h: front_panel(w, h, body, rng),
        "rear":       lambda w, h: rear_panel(w, h, rng),
        "mirror_l":   lambda w, h: solid(w, h, GREEN),
        "mirror_r":   lambda w, h: solid(w, h, PURPLE),
        "wing_main":  lambda w, h: solid(w, h, ANTHRACITE),
        "wing_l":     lambda w, h: endplate(w, h, logo_w),
        "wing_r":     lambda w, h: endplate(w, h, logo_w),
    }
    for name, reg in REGIONS.items():
        w, h = local_size(reg)
        place(canvas, b[name](w, h), reg)

    suffix = "" if args.variant == "white" else "_dark"
    paint_path = os.path.join(args.out, f"car_corda_c8rgte{suffix}.tga")
    spec_path = os.path.join(args.out, f"car_spec_corda_c8rgte{suffix}.tga")
    save_tga(canvas, paint_path)
    save_tga(build_spec(canvas), spec_path)
    canvas.save(os.path.join(args.out, f"preview_c8r{suffix}_paint.png"))
    layout_preview(canvas, args.template).save(os.path.join(args.out, f"preview_c8r{suffix}_layout.png"))
    print("wrote", paint_path)
    print("wrote", spec_path)


if __name__ == "__main__":
    main()
