#!/usr/bin/env python3
"""
Shared drawing helpers for the CORDA liveries (Pillow + numpy).

NOTE: for the BMW M4 GT3 use make_corda_bmwm4gt3.py, which is aligned to the
official iRacing template. The main() below is the original placeholder-layout
version and writes to preview_layout.png / car_*_bmwm4gt3_placeholder.tga.

Outputs (2048x2048, 24-bit RGB, uncompressed TGA, top-left origin):
  car_corda_bmwm4gt3.tga        paint
  car_spec_corda_bmwm4gt3.tga   spec map (R metallic / G roughness / B clearcoat)
  preview_paint.png             quick-look PNG of the paint
  preview_layout.png            paint + labelled UV region boxes
                                (+ template wireframe if --template is given)

UV LAYOUT
---------
Every panel is drawn in its own upright, unmirrored local space and then
pasted into the UV box listed in REGIONS. To line the livery up with the
official template, open preview_layout.png next to the template (or run with
--template bmwm4gt3_template.png), then edit the boxes / rotations below.
Nothing else in the script needs to change.

  box  = (x0, y0, x1, y1) in texture pixels (after rotation)
  rot  = degrees counter-clockwise applied to the local panel before pasting
  nose = which local edge points to the front of the car (side & top views)
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SIZE = 2048
SS = 2  # supersampling factor for anti-aliased drawing

ANTHRACITE = (24, 27, 32)    # #181B20
PURPLE = (176, 139, 255)     # #B08BFF
GREEN = (76, 201, 138)       # #4CC98A
WHITE = (255, 255, 255)

# --------------------------------------------------------------------------
# UV REGION MAP  (edit these to match bmwm4gt3_template)
# --------------------------------------------------------------------------
REGIONS = {
    # driver (left) side, seen from the left: nose at the LEFT edge
    "left_side":  dict(box=(24, 40, 2024, 520), rot=0, nose="left"),
    # passenger (right) side, seen from the right: nose at the RIGHT edge
    "right_side": dict(box=(24, 1528, 2024, 2008), rot=0, nose="right"),
    # top view: hood -> windscreen -> roof -> rear glass -> boot, nose LEFT
    "top":        dict(box=(180, 580, 1700, 1220), rot=0, nose="left"),
    # front fascia seen head-on (kidney grilles + bumper)
    "front":      dict(box=(24, 1250, 744, 1490), rot=0),
    # rear fascia seen from behind (rear bumper above diffuser)
    "rear":       dict(box=(780, 1250, 1500, 1490), rot=0),
    "mirror_l":   dict(box=(1540, 1250, 1740, 1360), rot=0),  # driver side
    "mirror_r":   dict(box=(1540, 1380, 1740, 1490), rot=0),  # passenger
    "wing_l":     dict(box=(1760, 580, 2024, 880), rot=0),    # outer face
    "wing_r":     dict(box=(1760, 920, 2024, 1220), rot=0),   # outer face
}

# fractions along the top view (0 = nose, 1 = tail)
TOP_ZONES = dict(hood=(0.00, 0.36), screen=(0.36, 0.48), roof=(0.48, 0.72),
                 rear_glass=(0.72, 0.84), boot=(0.84, 1.00))

FONT_CANDIDATES_BOLD = [
    "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf",
    "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
FONT_CANDIDATES_MONO = [
    "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
]


def font(cands, px):
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, int(px * SS))
    return ImageFont.load_default()


def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


# --------------------------------------------------------------------------
# Logo handling
# --------------------------------------------------------------------------
def load_logo(path):
    """Key the logo off its flat dark background -> tight RGBA."""
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    b = 10
    border = np.concatenate([a[:b].reshape(-1, 3), a[-b:].reshape(-1, 3),
                             a[:, :b].reshape(-1, 3), a[:, -b:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    dist = np.linalg.norm(a - bg, axis=2)
    alpha = np.clip((dist - 22.0) / (75.0 - 22.0), 0, 1)
    al = np.maximum(alpha, 1e-3)[..., None]
    fg = np.clip((a - bg * (1 - al)) / al, 0, 255)  # un-mix the background
    rgba = np.dstack([fg, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(rgba, "RGBA")
    ys, xs = np.where(alpha > 0.05)
    pad = 6
    return img.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0),
                     min(xs.max() + pad, img.width), min(ys.max() + pad, img.height)))


def logo_mono_dark(logo):
    """Dark/white version for the green wing endplates (purple -> anthracite)."""
    a = np.asarray(logo).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:]
    whiteness = rgb.min(axis=2, keepdims=True) / 255.0
    t = np.clip((whiteness - 0.45) / 0.30, 0, 1)
    out = np.array(ANTHRACITE, np.float32) * (1 - t) + 255.0 * t
    return Image.fromarray(np.concatenate([out, al], axis=2).astype(np.uint8), "RGBA")


def with_keyline(logo, px, color=ANTHRACITE):
    """Add a thin solid outline behind the logo so it never melts into graphics."""
    from PIL import ImageFilter
    pad = px + 2
    big = Image.new("RGBA", (logo.width + 2 * pad, logo.height + 2 * pad), (0, 0, 0, 0))
    big.alpha_composite(logo, (pad, pad))
    alpha = big.getchannel("A").point(lambda v: 255 if v > 40 else 0)
    alpha = alpha.filter(ImageFilter.MaxFilter(2 * px + 1)).filter(ImageFilter.GaussianBlur(1))
    base = Image.new("RGBA", big.size, color + (0,))
    base.putalpha(alpha)
    base.alpha_composite(big)
    return base


# --------------------------------------------------------------------------
# Panel canvas (drawn at SS x, in 1x "panel pixel" coordinates)
# --------------------------------------------------------------------------
class Panel:
    def __init__(self, w, h, fill=ANTHRACITE):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w * SS, h * SS), fill + (255,))
        self.d = ImageDraw.Draw(self.img)

    def s(self, pts):
        return [(x * SS, y * SS) for x, y in pts]

    def rect(self, x0, y0, x1, y1, fill):
        self.d.rectangle([x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1], fill=fill)

    def poly(self, pts, fill):
        self.d.polygon(self.s(pts), fill=fill)

    def layer(self):
        lay = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        return lay, ImageDraw.Draw(lay)

    def comp(self, lay, mask=None):
        if mask is not None:
            a = np.asarray(lay.getchannel("A")).astype(np.float32)
            m = np.asarray(mask).astype(np.float32) / 255.0
            lay.putalpha(Image.fromarray((a * m).astype(np.uint8)))
        self.img.alpha_composite(lay)

    def paste_center(self, im, cx, cy, width=None, angle=0.0):
        """im is RGBA at any size; width in 1x px; angle CCW degrees."""
        if width is not None:
            hgt = im.height * width / im.width
            im = im.resize((max(1, int(width * SS)), max(1, int(hgt * SS))), Image.LANCZOS)
        if angle:
            im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
        self.img.alpha_composite(im, (int(cx * SS - im.width / 2), int(cy * SS - im.height / 2)))
        return (cx - im.width / SS / 2, cy - im.height / SS / 2,
                cx + im.width / SS / 2, cy + im.height / SS / 2)

    def text_image(self, text, fnt, fill, tracking=0):
        """Tight RGBA image of text with letter spacing (tracking in 1x px)."""
        adv = [fnt.getlength(c) for c in text]
        total = int(sum(adv) + tracking * SS * (len(text) - 1)) + 4
        asc, desc = fnt.getmetrics()
        im = Image.new("RGBA", (total, asc + desc + 4), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        x = 2
        for c, a in zip(text, adv):
            dr.text((x, 2), c, font=fnt, fill=fill)
            x += a + tracking * SS
        bb = im.getbbox()
        return im.crop(bb) if bb else im

    def text(self, text, cx, cy, fnt, fill, tracking=0, angle=0.0):
        im = self.text_image(text, fnt, fill, tracking)
        if angle:
            im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
        self.img.alpha_composite(im, (int(cx * SS - im.width / 2), int(cy * SS - im.height / 2)))

    def done(self):
        return self.img.resize((self.w, self.h), Image.LANCZOS)


# --------------------------------------------------------------------------
# Shared graphic motifs
# --------------------------------------------------------------------------
def crosshair(dr, x, y, size, fill, width=1):
    dr.line([(x - size) * SS, y * SS, (x + size) * SS, y * SS], fill=fill, width=width * SS)
    dr.line([x * SS, (y - size) * SS, x * SS, (y + size) * SS], fill=fill, width=width * SS)


def grid(dr, x0, y0, x1, y1, step, fill, width=1, border=True):
    x = x0
    while x <= x1 + 0.1:
        dr.line([x * SS, y0 * SS, x * SS, y1 * SS], fill=fill, width=width * SS)
        x += step
    y = y0
    while y <= y1 + 0.1:
        dr.line([x0 * SS, y * SS, x1 * SS, y * SS], fill=fill, width=width * SS)
        y += step
    if border:
        dr.rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], outline=fill, width=2 * SS)


def ruler(P, dr, x0, x1, y, step, major_every, fill, fnt, labels=True, start_val=100,
          vertical=False, label_angle=0):
    """Horizontal (or vertical) technical ruler with tick marks."""
    if not vertical:
        dr.line([x0 * SS, y * SS, x1 * SS, y * SS], fill=fill, width=SS)
    else:
        dr.line([y * SS, x0 * SS, y * SS, x1 * SS], fill=fill, width=SS)
    i, pos = 0, x0
    while pos <= x1 + 0.1:
        ln = 12 if i % major_every == 0 else 6
        if not vertical:
            dr.line([pos * SS, y * SS, pos * SS, (y + ln) * SS], fill=fill, width=SS)
        else:
            dr.line([y * SS, pos * SS, (y + ln) * SS, pos * SS], fill=fill, width=SS)
        if labels and i % major_every == 0 and i > 0:
            lab = f"{start_val * (i // major_every):04d}"
            im = P.text_image(lab, fnt, fill)
            if label_angle:
                im = im.rotate(label_angle, expand=True)
            if not vertical:
                P_paste_layer(dr, im, pos, y + ln + 4 + im.height / SS / 2)
            else:
                P_paste_layer(dr, im, y + ln + 4 + im.width / SS / 2, pos)
        pos += step
        i += 1


def P_paste_layer(dr, im, cx, cy):
    """Paste an RGBA image onto the layer behind an ImageDraw object."""
    layer = dr._image
    layer.alpha_composite(im, (int(cx * SS - im.width / 2), int(cy * SS - im.height / 2)))


def pixel_cluster(P, rng, x0, y0, x1, y1, cell, density_fn, color_fn):
    """Grid of square 'digital' cells; density_fn(u,v)->p, color_fn(u,v,r)->rgb|None."""
    gy = y0
    while gy < y1:
        gx = x0
        while gx < x1:
            u = min(max((gx + cell / 2 - x0) / (x1 - x0), 0.0), 1.0)
            v = min(max((gy + cell / 2 - y0) / (y1 - y0), 0.0), 1.0)
            if rng.random() < density_fn(u, v):
                c = color_fn(u, v, rng.random())
                if c is not None:
                    P.rect(gx, gy, gx + cell, gy + cell, c)
            gx += cell
        gy += cell


# --------------------------------------------------------------------------
# Panels
# --------------------------------------------------------------------------
def side_panel(w, h, nose, logo, rng):
    P = Panel(w, h)
    left = nose == "left"
    X = (lambda u: u * w) if left else (lambda u: (1 - u) * w)
    Y = lambda v: v * h
    ub = lambda v: 0.56 + 0.12 * (1 - v)    # leading edge of telemetry band
    ub2 = lambda v: ub(v) + 0.36            # trailing edge (fades before bumper)
    cell = 20

    # 1. purple swoosh rising from the lower door into the band
    P.poly([(X(0.33), Y(0.82)), (X(0.49), Y(0.82)), (X(0.655), Y(0.40)), (X(0.635), Y(0.40))],
           PURPLE)

    # 2. diagonal digital pixel band: purple -> green
    gy = int(0.06 * h)
    while gy + cell <= int(0.82 * h):   # keep the side skirt clean for the URL
        gx = 0
        while gx < w:
            cx, cy = gx + cell / 2, gy + cell / 2
            u = cx / w if left else 1 - cx / w
            v = cy / h
            d, d2 = u - ub(v), u - ub2(v)
            r, r2 = rng.random(), rng.random()
            col = None
            if -0.12 <= d < 0:                       # leading dissolve
                if r < ((d + 0.12) / 0.12) ** 2 * 0.6:
                    col = PURPLE if r2 < 0.8 else GREEN
            elif d >= 0 and d2 <= 0:                 # solid band with dither blend
                if r > 0.03:
                    col = GREEN if r2 < smoothstep(0.07, 0.27, d) else PURPLE
            elif 0 < d2 <= 0.10:                     # trailing dissolve
                if r < (1 - d2 / 0.10) ** 2 * 0.7:
                    col = GREEN
            if col:
                P.rect(gx, gy, gx + cell, gy + cell, col)
            gx += cell
        gy += cell

    # 3. telemetry grid, clipped to the band
    lay, dr = P.layer()
    grid(dr, 0, 0, w, h, 24, (255, 255, 255, 46), border=False)
    mask = Image.new("L", P.img.size, 0)
    ImageDraw.Draw(mask).polygon(P.s([(X(ub(0)), 0), (X(ub2(0)), 0),
                                      (X(ub2(1)), Y(0.82)), (X(ub(1)), Y(0.82))]), fill=255)
    P.comp(lay, mask)

    # 4. telemetry trace + coordinate markers over the band
    lay, dr = P.layer()
    mono = font(FONT_CANDIDATES_MONO, 13)
    pts = []
    for i in range(80):
        u = 0.62 + 0.33 * i / 79
        v = 0.24 + 0.07 * np.sin(i * 0.45) * np.cos(i * 0.13) + 0.02 * np.sin(i * 1.7)
        pts.append((X(u) * SS, Y(v) * SS))
    dr.line(pts, fill=(255, 255, 255, 170), width=2 * SS, joint="curve")
    for (u, v) in [(0.70, 0.55), (0.84, 0.36), (0.93, 0.70), (0.63, 0.16)]:
        crosshair(dr, X(u), Y(v), 10, (255, 255, 255, 210), 1)
        lab = P.text_image(f"X{u:.3f} Y{1 - v:.3f}", mono, (255, 255, 255, 200))
        P_paste_layer(dr, lab, X(u) + (1 if left else -1) * (16 + lab.width / SS / 2), Y(v) - 12)
    P.comp(lay)

    # 5. front-door technical block: grid patch + ruler (like the reference)
    lay, dr = P.layer()
    gx0, gx1 = sorted([X(0.30), X(0.42)])
    grid(dr, gx0, Y(0.08), gx1, Y(0.20), 12, (255, 255, 255, 70))
    rx0, rx1 = sorted([X(0.27), X(0.59)])
    ruler(P, dr, rx0, rx1, Y(0.235), (rx1 - rx0) / 30, 10, (255, 255, 255, 150),
          font(FONT_CANDIDATES_MONO, 12))
    # small marks on the front fender
    for (u, v) in [(0.10, 0.45), (0.16, 0.62)]:
        crosshair(dr, X(u), Y(v), 8, (255, 255, 255, 150))
    lab = P.text_image("SPD  01", mono, (255, 255, 255, 150))
    P_paste_layer(dr, lab, X(0.16), Y(0.68))
    P.comp(lay)

    # 6. main logo across the doors, nose end lifted, never mirrored
    angle = -5.0 if left else 5.0
    P.paste_center(with_keyline(logo, 10), X(0.415), Y(0.50), width=0.33 * w, angle=angle)

    # 7. URL on the lower side skirt
    P.text("CORDARACINGACADEMY.COM", X(0.43), Y(0.915), font(FONT_CANDIDATES_BOLD, 50),
           WHITE + (255,), tracking=1.5)
    return P.done()


def top_panel(w, h, logo, rng):
    P = Panel(w, h)
    X = lambda u: u * w
    Y = lambda v: v * h
    hz0, hz1 = TOP_ZONES["hood"]
    rz0, rz1 = TOP_ZONES["roof"]

    # hood stripes (purple with green pinstripe), mirrored across the centreline
    for side in (-1, 1):
        vc = 0.5 + side * 0.33
        sw, gw, gap = 0.055, 0.016, 0.012   # widths in v units
        v_in, v_out = vc - side * sw / 2, vc + side * sw / 2
        P.poly([(X(0.035), Y(v_out)), (X(0.065), Y(v_in)), (X(hz1 - 0.01), Y(v_in)),
                (X(hz1 - 0.035), Y(v_out))], PURPLE)
        g_in = v_in - side * gap
        g_out = g_in - side * gw
        P.poly([(X(0.09), Y(g_in)), (X(0.10), Y(g_out)), (X(hz1 - 0.005), Y(g_out)),
                (X(hz1 - 0.02), Y(g_in))], GREEN)
        # pixel break-up at the nose end
        for k in range(6):
            u = 0.035 - 0.012 * (k + 1) * rng.random() - 0.004 * k
            v = vc + side * (rng.random() - 0.5) * 0.06
            s = 10 + rng.integers(0, 8)
            P.rect(X(u), Y(v), X(u) + s, Y(v) + s, PURPLE if rng.random() < 0.7 else GREEN)

    # technical grid / ruler tick lines on the hood
    lay, dr = P.layer()
    mono = font(FONT_CANDIDATES_MONO, 12)
    ruler(P, dr, Y(0.24), Y(0.76), X(hz1 - 0.05), (Y(0.76) - Y(0.24)) / 26, 13,
          (255, 255, 255, 140), mono, labels=False, vertical=True)
    dr.line([X(0.02) * SS, Y(0.5) * SS, X(0.075) * SS, Y(0.5) * SS], fill=(255, 255, 255, 130),
            width=SS)
    for i in range(8):
        x = X(0.02) + i * (X(0.075) - X(0.02)) / 7
        dr.line([x * SS, (Y(0.5) - 5) * SS, x * SS, (Y(0.5) + 5) * SS],
                fill=(255, 255, 255, 130), width=SS)
    grid(dr, X(0.28), Y(0.43), X(0.32), Y(0.57), 9, (255, 255, 255, 55))
    for (u, v) in [(0.06, 0.28), (0.06, 0.72), (0.30, 0.30), (0.30, 0.70)]:
        crosshair(dr, X(u), Y(v), 7, (255, 255, 255, 140))
    P.comp(lay)

    # hood logo: top of the lettering faces the windscreen -> reads from the front
    P.paste_center(with_keyline(logo, 8), X(0.185), Y(0.5), width=0.56 * h, angle=-90)

    # roof: subtle digital blocks + centred logo
    pixel_cluster(P, rng, X(rz0 + 0.01), Y(0.06), X(rz1), Y(0.24), 16,
                  lambda u, v: 0.22 * u * (1 - v) + 0.02,
                  lambda u, v, r: PURPLE if r < 0.6 else GREEN)
    pixel_cluster(P, rng, X(rz0 + 0.01), Y(0.76), X(rz1), Y(0.94), 16,
                  lambda u, v: 0.22 * u * v + 0.02,
                  lambda u, v, r: GREEN if r < 0.6 else PURPLE)
    P.paste_center(with_keyline(logo, 8), X((rz0 + rz1) / 2), Y(0.5), width=0.48 * h, angle=-90)

    # boot lid: a few trailing pixels
    bz0, _ = TOP_ZONES["boot"]
    pixel_cluster(P, rng, X(bz0 + 0.01), Y(0.08), X(0.99), Y(0.92), 14,
                  lambda u, v: 0.05 + 0.12 * abs(v - 0.5) * 2,
                  lambda u, v, r: GREEN if r < 0.55 else PURPLE)
    return P.done()


def front_panel(w, h, rng):
    P = Panel(w, h)
    # kidney grille surrounds (outer + inner), purple
    for side in (-1, 1):
        cx = w / 2 + side * 0.083 * w
        gw, gh = 0.135 * w, 0.66 * h
        x0, y0 = cx - gw / 2, 0.10 * h
        P.d.rounded_rectangle([x0 * SS, y0 * SS, (x0 + gw) * SS, (y0 + gh) * SS],
                              radius=int(28 * SS), fill=PURPLE)
        t = 15
        P.d.rounded_rectangle([(x0 + t) * SS, (y0 + t) * SS, (x0 + gw - t) * SS,
                               (y0 + gh - t) * SS], radius=int(16 * SS), fill=ANTHRACITE)

    # sharp glitch accents on the lower bumper corners
    for side in (0, 1):
        x0 = 0 if side == 0 else w * 0.76
        x1 = w * 0.24 if side == 0 else w
        slash = ([(w * 0.03, h * 0.60), (w * 0.10, h * 0.60), (w * 0.21, h), (w * 0.14, h)]
                 if side == 0 else
                 [(w * 0.97, h * 0.60), (w * 0.90, h * 0.60), (w * 0.79, h), (w * 0.86, h)])
        P.poly(slash, PURPLE)
        pixel_cluster(P, rng, x0, h * 0.45, x1, h, 12,
                      (lambda u, v: 0.65 * v * (1 - u) ** 1.2) if side == 0 else
                      (lambda u, v: 0.65 * v * u ** 1.2),
                      lambda u, v, r: PURPLE if r < 0.6 else GREEN)
    return P.done()


def rear_panel(w, h, rng):
    P = Panel(w, h)
    P.text("ZERO GUESSWORK", w / 2, h * 0.52, font(FONT_CANDIDATES_BOLD, 40),
           WHITE + (255,), tracking=6)
    # thin technical rule above the diffuser
    lay, dr = P.layer()
    ruler(P, dr, w * 0.25, w * 0.75, h * 0.70, w * 0.5 / 40, 10, (255, 255, 255, 110),
          font(FONT_CANDIDATES_MONO, 10), labels=False)
    P.comp(lay)
    for side in (0, 1):
        x0, x1 = (0, w * 0.18) if side == 0 else (w * 0.82, w)
        pixel_cluster(P, rng, x0, h * 0.15, x1, h * 0.85, 12,
                      (lambda u, v: 0.45 * (1 - u)) if side == 0 else (lambda u, v: 0.45 * u),
                      lambda u, v, r: GREEN if r < 0.65 else PURPLE)
    return P.done()


def solid_panel(w, h, color):
    return Panel(w, h, color).done()


def endplate_panel(w, h, logo_dark):
    P = Panel(w, h, GREEN)
    P.paste_center(logo_dark, w / 2, h * 0.5, width=0.86 * w)
    return P.done()


# --------------------------------------------------------------------------
# Assembly, spec map, export
# --------------------------------------------------------------------------
def place(canvas, panel_img, reg):
    x0, y0, x1, y1 = reg["box"]
    im = panel_img
    if reg.get("rot"):
        im = im.rotate(reg["rot"], expand=True, resample=Image.BICUBIC)
    if im.size != (x1 - x0, y1 - y0):
        im = im.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    canvas.paste(im.convert("RGB"), (x0, y0))


def local_size(reg):
    x0, y0, x1, y1 = reg["box"]
    w, h = x1 - x0, y1 - y0
    return (h, w) if reg.get("rot", 0) % 180 == 90 else (w, h)


def build_spec(paint):
    a = np.asarray(paint).astype(np.float32)
    base = np.array(ANTHRACITE, np.float32)
    gfx = np.clip(np.linalg.norm(a - base, axis=2) / 80.0, 0, 1)        # any graphic
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1)
    accent = gfx * np.clip((sat - 0.15) / 0.20, 0, 1)                  # purple / green
    R = 20 + (110 - 20) * accent                                         # metallic
    G = 210 - (210 - 75) * gfx                                           # roughness
    B = 180 * gfx                                                        # clearcoat
    return Image.fromarray(np.dstack([R, G, B]).round().astype(np.uint8), "RGB")


def save_tga(img, path):
    img.convert("RGB").save(path, format="TGA", compression=None, orientation=1)
    with open(path, "rb") as f:
        hdr = f.read(18)
    assert hdr[2] == 2, "not uncompressed true-colour"
    assert hdr[16] == 24, "not 24-bit"
    assert hdr[17] & 0x20, "not top-left origin"
    assert int.from_bytes(hdr[12:14], "little") == SIZE
    assert int.from_bytes(hdr[14:16], "little") == SIZE


def layout_preview(paint, template_path=None):
    prev = paint.convert("RGBA")
    if template_path:
        tpl = Image.open(template_path).convert("RGBA").resize((SIZE, SIZE))
        t = np.asarray(tpl).astype(np.float32)
        if t[..., 3].min() < 250:            # transparent wireframe layer
            a = t[..., 3]
        else:                                # opaque: treat dark lines as wireframe
            a = np.clip((128 - t[..., :3].mean(axis=2)) * 2, 0, 255)
        wire = np.zeros_like(t)
        wire[..., 0], wire[..., 1], wire[..., 2], wire[..., 3] = 255, 60, 60, a * 0.9
        prev.alpha_composite(Image.fromarray(wire.astype(np.uint8), "RGBA"))
    d = ImageDraw.Draw(prev)
    f = font(FONT_CANDIDATES_MONO, 14)
    for name, reg in REGIONS.items():
        d.rectangle(reg["box"], outline=(255, 230, 0, 255), width=3)
        d.text((reg["box"][0] + 6, reg["box"][1] + 4), name, fill=(255, 230, 0, 255), font=f)
    return prev.convert("RGB")


def main():
    ap = argparse.ArgumentParser()
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--logo", default=os.path.join(here, "corda_logo.png"))
    ap.add_argument("--template", default=None, help="bmwm4gt3_template.png (preview only)")
    ap.add_argument("--out", default=here)
    ap.add_argument("--seed", type=int, default=44)
    args = ap.parse_args()

    rng = np.random.default_rng(args.seed)
    logo = load_logo(args.logo)
    logo_dark = logo_mono_dark(logo)

    canvas = Image.new("RGB", (SIZE, SIZE), ANTHRACITE)   # 1. base coat everywhere

    builders = {
        "left_side":  lambda w, h: side_panel(w, h, REGIONS["left_side"]["nose"], logo, rng),
        "right_side": lambda w, h: side_panel(w, h, REGIONS["right_side"]["nose"], logo, rng),
        "top":        lambda w, h: top_panel(w, h, logo, rng),
        "front":      lambda w, h: front_panel(w, h, rng),
        "rear":       lambda w, h: rear_panel(w, h, rng),
        "mirror_l":   lambda w, h: solid_panel(w, h, GREEN),
        "mirror_r":   lambda w, h: solid_panel(w, h, PURPLE),
        "wing_l":     lambda w, h: endplate_panel(w, h, logo_dark),
        "wing_r":     lambda w, h: endplate_panel(w, h, logo_dark),
    }
    for name, reg in REGIONS.items():
        w, h = local_size(reg)
        place(canvas, builders[name](w, h), reg)

    spec = build_spec(canvas)

    paint_path = os.path.join(args.out, "car_corda_bmwm4gt3_placeholder.tga")
    spec_path = os.path.join(args.out, "car_spec_corda_bmwm4gt3_placeholder.tga")
    save_tga(canvas, paint_path)          # no wireframe is ever drawn into the paint
    save_tga(spec, spec_path)
    canvas.save(os.path.join(args.out, "preview_paint.png"))
    layout_preview(canvas, args.template).save(os.path.join(args.out, "preview_layout.png"))
    print("wrote", paint_path)
    print("wrote", spec_path)


if __name__ == "__main__":
    main()
