#!/usr/bin/env python3
"""
CORDA Racing Academy - iRacing BMW M4 GT3 livery, aligned to the official
iRacing template ("BMW M4 GT3.psd").

Outputs (2048x2048, 24-bit RGB, uncompressed TGA, top-left origin):
  car_corda_bmwm4gt3.tga        paint (no wireframe / mask / mandatory layers)
  car_spec_corda_bmwm4gt3.tga   spec map (R metallic / G roughness / B clearcoat)
  preview_bmw_paint.png         quick look
  preview_bmw_wire.png          paint with the template wireframe overlaid

UV layout read from the template (texture pixels):
  * top view, nose LEFT: front bumper x 0-245 (bumper top faces +x, kidney
    grilles x 52-207 / y 1188-1300 and 1320-1432), hood x 250-880 (vents
    x 367-681), windscreen banner x 890-1000, roof x 1010-1500, boot
    x 1600-1860, rear bumper x 1870-1990 (bumper top faces -x, diffuser +x).
    Car centreline y = 1310; car's left side is toward +y.
  * left (driver) side: x 780-1900, y 1600-2010, upright, nose left.
  * right (passenger) side: x 780-1900, y 600-1010, rotated 180 deg.
  * rear wing endplates: flat plates x 1478-1645 and 1646-1815, y 198-308.
  * mirrors: caps x 1475-1600 / 1600-1712 (y 105-200),
    housings x 1815-1935 / 1935-2048 (y 125-305).

Shared helpers come from make_corda_livery.py in this folder.
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw

from make_corda_livery import (SS, SIZE, ANTHRACITE, PURPLE, GREEN, WHITE,
                               FONT_CANDIDATES_BOLD, FONT_CANDIDATES_MONO, Panel,
                               font, smoothstep, load_logo, logo_mono_dark, with_keyline,
                               grid, crosshair, ruler, P_paste_layer, pixel_cluster,
                               build_spec, save_tga)

CL = 1310  # car centreline (y) in the top view

SIDES = {
    "left":  dict(box=(780, 1600, 1900, 2010), rot=0, nose="left"),
    "right": dict(box=(780, 600, 1900, 1010), rot=180, nose="right"),
}
KIDNEYS = [(52, 1188, 207, 1300), (52, 1320, 207, 1432)]
ENDPLATES = [(1478, 198, 1645, 308), (1646, 198, 1815, 308)]
MIRROR_A = [(1475, 105, 1600, 202), (1815, 125, 1935, 305)]   # cap + housing
MIRROR_B = [(1600, 105, 1712, 202), (1935, 125, 2048, 305)]


class TPanel(Panel):
    """Panel with a transparent background (graphics only)."""
    def __init__(self, w, h):
        super().__init__(w, h)
        self.img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)


# --------------------------------------------------------------------------
# Side panel (local, upright, unmirrored; 1120 x 410)
#   u: 0 = front edge of the door piece .. 1 = rear end
#   v: 0 = top of box (window line) .. 1 = bottom of side skirt
# --------------------------------------------------------------------------
def side_layer(w, h, nose, logo, rng):
    P = TPanel(w, h)
    left = nose == "left"
    X = (lambda u: u * w) if left else (lambda u: (1 - u) * w)
    Y = lambda v: v * h
    uv = lambda pts: [(X(u), Y(v)) for u, v in pts]
    SKIRT = 0.865
    ub = lambda v: 0.53 + 0.10 * (1 - v)   # leading edge of the telemetry band
    cell = 18

    # purple slash rising from the lower door into the band
    P.poly(uv([(0.10, 0.85), (0.40, 0.85), (0.585, 0.30), (0.565, 0.30)]), PURPLE)

    # diagonal digital pixel band, purple -> green, rear half of door to tail
    gy = int(0.22 * h)
    while gy + cell <= int(SKIRT * h):
        gx = 0
        while gx < w:
            cx, cy = gx + cell / 2, gy + cell / 2
            u = cx / w if left else 1 - cx / w
            v = cy / h
            d = u - ub(v)
            r, r2 = rng.random(), rng.random()
            col = None
            if -0.11 <= d < 0:
                if r < ((d + 0.11) / 0.11) ** 2 * 0.6:
                    col = PURPLE if r2 < 0.8 else GREEN
            elif d >= 0:
                if r > 0.04:
                    col = GREEN if r2 < smoothstep(0.06, 0.24, d) else PURPLE
            if col:
                P.rect(gx, gy, gx + cell, gy + cell, col)
            gx += cell
        gy += cell

    # thin white telemetry grid clipped to the band
    lay, dr = P.layer()
    grid(dr, 0, 0, w, h, 22, (255, 255, 255, 50), border=False)
    mask = Image.new("L", P.img.size, 0)
    ImageDraw.Draw(mask).polygon(P.s(uv([(ub(0.22), 0.22), (1, 0.22), (1, SKIRT),
                                         (ub(SKIRT), SKIRT)])), fill=255)
    P.comp(lay, mask)

    # telemetry trace + coordinate markers
    lay, dr = P.layer()
    mono = font(FONT_CANDIDATES_MONO, 12)
    pts = []
    for i in range(90):
        u = 0.62 + 0.36 * i / 89
        v = 0.34 + 0.06 * np.sin(i * 0.42) * np.cos(i * 0.11) + 0.02 * np.sin(i * 1.6)
        pts.append((X(u) * SS, Y(v) * SS))
    dr.line(pts, fill=(255, 255, 255, 170), width=2 * SS, joint="curve")
    for (u, v) in [(0.68, 0.62), (0.86, 0.30), (0.93, 0.74)]:
        crosshair(dr, X(u), Y(v), 9, (255, 255, 255, 210))
        lab = P.text_image(f"X{u:.3f} Y{1 - v:.3f}", mono, (255, 255, 255, 200))
        P_paste_layer(dr, lab, X(u) + (1 if left else -1) * (14 + lab.width / SS / 2), Y(v) - 11)

    # door technical block: grid patch + ruler on the shoulder above the logo
    gx0, gx1 = sorted([X(0.03), X(0.13)])
    grid(dr, gx0, Y(0.25), gx1, Y(0.36), 10, (255, 255, 255, 80))
    rx0, rx1 = sorted([X(0.15), X(0.52)])
    ruler(P, dr, rx0, rx1, Y(0.27), (rx1 - rx0) / 30, 10, (255, 255, 255, 150),
          font(FONT_CANDIDATES_MONO, 11))
    P.comp(lay)

    # main logo across the door, nose end lifted, never mirrored
    angle = -4.0 if left else 4.0
    # between iRacing's door number box (x 838-935) and the side vent (~x 1317)
    P.paste_center(with_keyline(logo, 8), X(0.3125), Y(0.57), width=340, angle=angle)

    # URL on the side skirt
    P.text("CORDARACINGACADEMY.COM", X(0.255), Y(0.932), font(FONT_CANDIDATES_BOLD, 32),
           WHITE + (255,), tracking=1.5)
    return P.done()


# --------------------------------------------------------------------------
# Everything that lives in the top-view / misc area, drawn in texture space
# --------------------------------------------------------------------------
def body_layer(logo, logo_dark, rng, paintable):
    P = TPanel(SIZE, SIZE)

    # --- front bumper: purple kidney surrounds -----------------------------
    for (x0, y0, x1, y1) in KIDNEYS:
        t = 14
        P.d.rounded_rectangle([(x0 - t) * SS, (y0 - t) * SS, (x1 + t) * SS, (y1 + t) * SS],
                              radius=34 * SS, fill=PURPLE)
        P.d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], radius=22 * SS,
                              fill=ANTHRACITE)
    # glitch accents on the lower bumper corners (bumper bottom = small x)
    P.poly([(15, 900), (40, 900), (150, 1060), (125, 1060)], PURPLE)
    P.poly([(15, 1720), (40, 1720), (150, 1560), (125, 1560)], PURPLE)
    pixel_cluster(P, rng, 8, 850, 170, 1100, 12, lambda u, v: 0.55 * (1 - u) * (1 - v) + 0.05,
                  lambda u, v, r: PURPLE if r < 0.6 else GREEN)
    pixel_cluster(P, rng, 8, 1520, 170, 1780, 12, lambda u, v: 0.55 * (1 - u) * v + 0.05,
                  lambda u, v, r: GREEN if r < 0.5 else PURPLE)

    # --- hood --------------------------------------------------------------
    # twin purple/green stripes along the inner edges of the vents
    for s in (-1, 1):
        y_p0, y_p1 = CL + s * 48, CL + s * 70      # purple
        y_g0, y_g1 = CL + s * 38, CL + s * 44      # green pinstripe
        P.poly([(345, y_p1), (370, y_p0), (855, y_p0), (835, y_p1)], PURPLE)
        P.poly([(392, y_g1), (398, y_g0), (850, y_g0), (842, y_g1)], GREEN)
    # front fender tops (outboard of the hood seam), same style as the hood
    for s in (-1, 1):
        p0, p1 = CL + s * 353, CL + s * 375       # purple (y 935-957 / 1663-1685)
        g0, g1 = CL + s * 337, CL + s * 342       # green pinstripe
        P.poly([(375, p1), (395, p0), (740, p0), (722, p1)], PURPLE)
        P.poly([(420, g1), (425, g0), (735, g0), (728, g1)], GREEN)
    lay, dr = P.layer()
    mono = font(FONT_CANDIDATES_MONO, 11)
    ruler(P, dr, CL - 150, CL + 150, 745, 300 / 30, 10, (255, 255, 255, 140), mono,
          labels=False, vertical=True)
    for (x, y) in [(400, CL - 100), (400, CL + 100), (700, CL - 120), (700, CL + 120)]:
        crosshair(dr, x, y, 7, (255, 255, 255, 140))
    P.comp(lay)
    # logo on the hood nose, lettering top toward the windscreen
    P.paste_center(with_keyline(logo, 6), 318, CL, width=330, angle=-90)

    # --- roof --------------------------------------------------------------
    pixel_cluster(P, rng, 1280, 1110, 1490, 1185, 15,
                  lambda u, v: 0.30 * u + 0.03, lambda u, v, r: PURPLE if r < 0.6 else GREEN)
    pixel_cluster(P, rng, 1280, 1435, 1490, 1510, 15,
                  lambda u, v: 0.30 * u + 0.03, lambda u, v, r: GREEN if r < 0.6 else PURPLE)
    P.paste_center(with_keyline(logo, 6), 1255, CL, width=300, angle=-90)
    P.text("CORDARACINGACADEMY.COM", 1165, CL, font(FONT_CANDIDATES_BOLD, 22), WHITE + (255,),
           tracking=1.5, angle=-90)

    # --- boot lid: sparse trailing pixels ----------------------------------
    pixel_cluster(P, rng, 1610, 1160, 1850, 1460, 14,
                  lambda u, v: 0.04 + 0.16 * abs(v - 0.5) * 2,
                  lambda u, v, r: GREEN if r < 0.55 else PURPLE)

    # --- rear bumper text above the diffuser (bumper top faces -x) ----------
    P.text("CORDARACINGACADEMY.COM", 1912, CL, font(FONT_CANDIDATES_BOLD, 21), WHITE + (255,),
           tracking=2, angle=90)

    # --- solid parts (clipped to the paintable area) -----------------------
    solids = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    sd = ImageDraw.Draw(solids)
    for box in MIRROR_A:
        sd.rectangle(box, fill=GREEN + (255,))     # left / driver side (see notes)
    for box in MIRROR_B:
        sd.rectangle(box, fill=PURPLE + (255,))    # right / passenger side
    for box in ENDPLATES:
        sd.rectangle(box, fill=GREEN + (255,))
    a = np.asarray(solids.getchannel("A")).astype(np.float32) * paintable
    solids.putalpha(Image.fromarray(a.astype(np.uint8)))

    out = P.done()
    out.alpha_composite(solids)
    for i, (x0, y0, x1, y1) in enumerate(ENDPLATES):
        lw = int((x1 - x0) * 0.80)
        lg = logo_dark.resize((lw, int(logo_dark.height * lw / logo_dark.width)), Image.LANCZOS)
        if i == 1:   # right-side plate is mapped upside down (checked in the sim)
            lg = lg.rotate(180)
        out.alpha_composite(lg, ((x0 + x1 - lg.width) // 2, (y0 + y1 - lg.height) // 2))
    return out


HOOD_NUMBER_BOX = (642, 1438, 714, 1535)   # iRacing hood block mirrored to the car's left


def number_layer(number):
    """car_num texture: the race number on the hood only (iRacing then skips its own)."""
    P = TPanel(SIZE, SIZE)
    x0, y0, x1, y1 = HOOD_NUMBER_BOX
    f = font(FONT_CANDIDATES_BOLD, 88)
    im = P.text_image(str(number), f, WHITE + (255,), tracking=2)
    # dark outline for legibility
    a = im.getchannel("A")
    from PIL import ImageFilter
    outline = Image.new("RGBA", (im.width + 16, im.height + 16), ANTHRACITE + (0,))
    oa = Image.new("L", outline.size, 0)
    oa.paste(a, (8, 8))
    outline.putalpha(oa.filter(ImageFilter.MaxFilter(9)))
    outline.alpha_composite(im, (8, 8))
    im = outline.rotate(-90, expand=True)           # numeral tops face the windscreen
    scale = min((x1 - x0) * SS / im.width, (y1 - y0) * SS / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    P.img.alpha_composite(im, (int(cx * SS - im.width / 2), int(cy * SS - im.height / 2)))
    return P.done()


def save_tga32(img, path):
    img.convert("RGBA").save(path, format="TGA", compression=None, orientation=1)


def load_paintable(psd_path):
    """Paintable-area mask from the template's 'Mask' layer (transparent = paintable)."""
    from psd_tools import PSDImage
    from scipy import ndimage
    psd = PSDImage.open(psd_path)
    mask = next(l for l in psd.descendants() if l.name == "Mask")
    im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    im.alpha_composite(mask.topil().convert("RGBA"), (mask.left, mask.top))
    paint = np.asarray(im)[..., 3] < 128
    paint = ndimage.binary_dilation(paint, iterations=3)   # small bleed past the edges
    wire = next(l for l in psd.descendants() if l.name == "wire")
    w = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    w.alpha_composite(wire.topil().convert("RGBA"), (wire.left, wire.top))
    return paint.astype(np.float32), w


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--template", default=os.path.join(here, "BMW M4 GT3.psd"))
    ap.add_argument("--logo", default=os.path.join(here, "corda_logo.png"))
    ap.add_argument("--out", default=here)
    ap.add_argument("--swap-mirrors", action="store_true",
                    help="swap the green/purple mirror caps if they show on the wrong sides")
    ap.add_argument("--number", default=None,
                    help="experimental: also write a car_num file with this number on the hood "
                         "(in testing iRacing rendered the whole car black with it, so it is off)")
    ap.add_argument("--seed", type=int, default=44)
    args = ap.parse_args()

    global MIRROR_A, MIRROR_B
    if args.swap_mirrors:
        MIRROR_A, MIRROR_B = MIRROR_B, MIRROR_A

    rng = np.random.default_rng(args.seed)
    logo = load_logo(args.logo)
    logo_dark = logo_mono_dark(logo)
    paintable, wire = load_paintable(args.template)

    canvas = Image.new("RGBA", (SIZE, SIZE), ANTHRACITE + (255,))   # base coat
    for name, reg in SIDES.items():
        x0, y0, x1, y1 = reg["box"]
        layer = side_layer(x1 - x0, y1 - y0, reg["nose"], logo, rng)
        if reg["rot"]:
            layer = layer.rotate(reg["rot"])
        canvas.alpha_composite(layer, (x0, y0))
    canvas.alpha_composite(body_layer(logo, logo_dark, rng, paintable))
    paint = canvas.convert("RGB")

    save_tga(paint, os.path.join(args.out, "car_corda_bmwm4gt3.tga"))
    save_tga(build_spec(paint), os.path.join(args.out, "car_spec_corda_bmwm4gt3.tga"))
    num = number_layer(args.number) if args.number else Image.new("RGBA", (SIZE, SIZE))
    if args.number:
        save_tga32(num, os.path.join(args.out, "car_num_corda_bmwm4gt3.tga"))
    paint.save(os.path.join(args.out, "preview_bmw_paint.png"))
    prev = paint.convert("RGBA")
    prev.alpha_composite(num)
    prev.alpha_composite(wire)
    prev.convert("RGB").save(os.path.join(args.out, "preview_bmw_wire.png"))
    print("wrote car_corda_bmwm4gt3.tga + car_spec_corda_bmwm4gt3.tga")


if __name__ == "__main__":
    main()
