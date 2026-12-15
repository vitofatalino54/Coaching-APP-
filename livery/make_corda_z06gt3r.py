#!/usr/bin/env python3
"""
CORDA Racing Academy - iRacing Chevrolet Corvette Z06 GT3.R livery, aligned to
the official template ("Chevrolet Corvette Z06 GT3r.psd").

Outputs (2048x2048, 24-bit RGB, uncompressed TGA, top-left origin):
  car_corda_z06gt3r.tga / car_spec_corda_z06gt3r.tga          white body (default)
  car_corda_z06gt3r_dark.tga / car_spec_corda_z06gt3r_dark.tga  --variant dark
  preview_z06[_dark]_wire.png                                  paint + wireframe

UV layout read from the template (texture pixels):
  * top view, nose LEFT, centreline y = 1353: nose/bumper top x 0-320,
    hood panel x 320-600, louvres x 600-680, windscreen banners x 690-840,
    roof x 880-1300, engine cover x 1300-1660.
  * left (driver) side: x 650-2048, y 1640-2030, upright, nose left.
    Door x 660-1240 (iRacing number board x 870-1005), side intake blades
    x 1240-1550, rear arch x 1660-1990, skirt y 1925-2015.
  * right (passenger) side: same, mirrored to y 680-1070 and rotated 180.
  * rear fascia (seen from behind, upright): x 1130-2040, y 0-370,
    diffuser from y ~195.
  * carbon parts (splitter, wing main plane, trim): the template's
    'Parts' layer in the roughness group.
  * mirrors: four pieces x 810-1130, y 0-160 (top row = mirror A).
  * wing endplates: the class-colour pieces next to the rear arches
    (x 1680-1900; y 1770-1910 left, y 800-940 right).

Hood: only the logo's track-curve icon, big; nose: purple/green chevron with
a pixel fade. Mirrors: small CORDA lettering.

Logo: corda_logo_vector.png is the CORDA logo vectorised with Adobe
(corda_logo.svg) and rendered back to 1552x688 (render_svg.js), so its edges
are clean instead of JPEG-soft. Sponsors (sponsors/*.png): FedEx right above
the door number boards, Q8 just in front of them, McDonald's arches on the
roof and the front of the side skirts.
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw

from make_corda_livery import (SS, SIZE, ANTHRACITE, PURPLE, GREEN, WHITE,
                               FONT_CANDIDATES_BOLD, FONT_CANDIDATES_MONO, Panel,
                               font, load_logo, with_keyline, grid, crosshair,
                               P_paste_layer, save_tga)
from make_corda_c8rgte import (BODY_WHITE, logo_on_light, logo_white, bezier, ribbon,
                               waveform, build_spec)

CL = 1353
SIDES = {
    "left":  dict(box=(650, 1640, 2048, 2030), rot=0, nose="left"),
    "right": dict(box=(650, 680, 2048, 1070), rot=180, nose="right"),
}
HOOD_ZONE = (0, 1000, 690, 1720)          # keep the body colour here
TOP_DARK_ZONE = (860, 1040, 1700, 1670)   # roof + engine cover follow the dark panels
REAR_FASCIA = (1130, 0, 2040, 370)
# rear wing endplates: four pieces x 800-1140, y 0-170 (checked in the sim:
# top row = right plate, bottom row = left plate). The class-colour pieces are
# the outer faces: top-left (right plate) and bottom-right (left plate).
ENDPLATES = (800, 0, 1140, 170)
ENDPLATE_OUTER = [(805, 0, 970, 82), (970, 86, 1135, 165)]
# mirrors: the class-colour pieces next to the rear arches
MIRROR_L = (1680, 1770, 1900, 1915)
MIRROR_R = (1680, 795, 1900, 940)


class TPanel(Panel):
    def __init__(self, w, h):
        super().__init__(w, h)
        self.img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)


def wordmark(logo):
    """The 'CORDA / RACING ACADEMY' lettering without the track icon."""
    a = np.asarray(logo)[..., 3] > 30
    cols = a.any(axis=0)
    w = len(cols)
    gap = [x for x in range(int(w * 0.2), int(w * 0.5)) if not cols[x]]
    x0 = gap[-1] + 1 if gap else int(w * 0.36)
    word = logo.crop((x0, 0, w, logo.height))
    return word.crop(word.getbbox())


def icon(logo):
    """The track-curve icon of the logo, without the lettering."""
    a = np.asarray(logo)[..., 3] > 30
    cols = a.any(axis=0)
    w = len(cols)
    gap = [x for x in range(int(w * 0.2), int(w * 0.5)) if not cols[x]]
    x1 = gap[0] if gap else int(w * 0.36)
    ic = logo.crop((0, 0, x1, logo.height))
    return ic.crop(ic.getbbox())


def corda_only(logo):
    """Just the big 'CORDA' lettering (no icon, no 'RACING ACADEMY')."""
    word = wordmark(logo)
    rows = (np.asarray(word)[..., 3] > 30).any(axis=1)
    h = len(rows)
    gap = [y for y in range(int(h * 0.4), int(h * 0.9)) if not rows[y]]
    y1 = gap[0] if gap else int(h * 0.66)
    top = word.crop((0, 0, word.width, y1))
    return top.crop(top.getbbox())


def load_sponsor(path):
    """Sponsor logo -> tight RGBA: keep real transparency, else key the flat background."""
    im = Image.open(path)
    if im.mode == "RGBA" and np.asarray(im)[..., 3].min() < 250:
        return im.crop(im.getbbox())
    return load_logo(path)


def layer_from_psd(psd, name, parent=None):
    for l in psd.descendants():
        if l.is_group() or l.name != name:
            continue
        if parent and (l.parent is None or l.parent.name != parent):
            continue
        im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        im.alpha_composite(l.topil().convert("RGBA"), (l.left, l.top))
        return np.asarray(im)
    raise KeyError(name)


def load_template(path):
    from psd_tools import PSDImage
    from scipy import ndimage
    psd = PSDImage.open(path)
    mask = layer_from_psd(psd, "Mask")
    paintable = ndimage.binary_dilation(mask[..., 3] < 128, iterations=3)
    parts = layer_from_psd(psd, "Parts", "Green Channel Roughness")[..., 3] > 128
    pat = layer_from_psd(psd, "car_pattern_001.tga").astype(np.int32)
    lum = pat[..., :3].mean(axis=2)
    pat_dark = (lum < 70) & (pat[..., 3] > 128)
    # keep the dark *panels* of the sample design, not its sponsor lettering:
    # close + fill holes (white letters on dark panels), then open (drop dark
    # letters on light panels)
    st = ndimage.generate_binary_structure(2, 1)
    pat_dark = ndimage.binary_closing(pat_dark, st, iterations=6)
    pat_dark = ndimage.binary_fill_holes(pat_dark)
    pat_dark = ndimage.binary_opening(pat_dark, st, iterations=10)
    pat_red = (pat[..., 0] > 150) & (pat[..., 1] < 90) & (pat[..., 2] < 90)
    wire = Image.fromarray(layer_from_psd(psd, "Wire"), "RGBA")
    return dict(paintable=paintable, parts=parts, pat_dark=pat_dark, pat_red=pat_red, wire=wire)


def box_mask(box):
    m = np.zeros((SIZE, SIZE), bool)
    x0, y0, x1, y1 = box
    m[y0:y1, x0:x1] = True
    return m


# --------------------------------------------------------------------------
# Side panel (local, upright, unmirrored, 1398 x 390)
#   u = (x - 650) / 1398 (0 = door front, 1 = tail), v = (y - 1640) / 390
# --------------------------------------------------------------------------
def side_layer(w, h, nose, body, logo_body, logo, rng, sp):
    P = TPanel(w, h)
    left = nose == "left"
    X = (lambda u: u * w) if left else (lambda u: (1 - u) * w)
    Y = lambda v: v * h
    uv = lambda pts: [(X(u), Y(v)) for u, v in pts]
    ub = lambda v: 0.62 + 0.07 * (1 - v)     # white -> anthracite, behind the intakes

    if body != ANTHRACITE:
        rear = uv([(ub(0), 0), (1, 0), (1, 1), (ub(1), 1)])
        P.poly(rear, ANTHRACITE)
        P.poly(uv([(ub(0) - 0.005, 0), (ub(0), 0), (ub(1), 1), (ub(1) - 0.005, 1)]), GREEN)
    else:
        rear = uv([(ub(0), 0), (1, 0), (1, 1), (ub(1), 1)])

    # telemetry grid + waveforms on the dark rear quarter
    lay, dr = P.layer()
    grid(dr, 0, 0, w, h, 24, GREEN + (70,), border=False)
    waveform(dr, X, Y, 0.66, 0.99, 0.075, 0.02, 3.0, 0.4, GREEN + (210,), 2)
    mono = font(FONT_CANDIDATES_MONO, 12)
    for (u, v) in []:   # markers dropped: the big rear-quarter logo lives here now
        crosshair(dr, X(u), Y(v), 8, PURPLE + (200,))
        lab = P.text_image(f"T+{u * 10:.2f}s", mono, GREEN + (200,))
        P_paste_layer(dr, lab, X(u) + (1 if left else -1) * (14 + lab.width / SS / 2), Y(v) - 11)
    mask = Image.new("L", P.img.size, 0)
    ImageDraw.Draw(mask).polygon(P.s(rear), fill=255)
    P.comp(lay, mask)

    # two-tone arrow ribbons: door front -> across the door -> into the intake
    ribbon(P, uv(bezier((0.01, 0.66), (0.16, 0.66), (0.30, 0.60), (0.455, 0.28))),
           0.03 * h, 0.12 * h, PURPLE, tip=0.04 * w, tail_cut=0.02 * w)
    ribbon(P, uv(bezier((0.02, 0.74), (0.18, 0.73), (0.33, 0.68), (0.445, 0.50))),
           0.02 * h, 0.06 * h, GREEN, tip=0.03 * w, tail_cut=0.015 * w)
    ribbon(P, uv(bezier((0.05, 0.18), (0.18, 0.17), (0.32, 0.15), (0.47, 0.10))),
           0.012 * h, 0.04 * h, GREEN, tip=0.025 * w, tail_cut=0.01 * w)

    angle = -3.0 if left else 3.0
    # iRacing draws its number board at x 870-1005 = u .157-.254, v .29-.64
    # in races; the door graphics sit around it, as close as they can get:
    # FedEx right above it, Q8 just in front of it, CORDA behind / above the
    # purple ribbon
    P.paste_center(sp["fedex"], X(0.205), Y(0.215), width=150, angle=angle)
    P.paste_center(sp["q8"], X(0.10), Y(0.43), width=125, angle=angle)
    P.paste_center(with_keyline(wordmark(logo_body), 6, body), X(0.325), Y(0.345), width=180,
                   angle=angle)
    # big logo on the dark rear quarter, above the rear wheel
    P.paste_center(with_keyline(logo, 6, ANTHRACITE), X(0.83), Y(0.25), width=320,
                   angle=angle)

    # McDonald's arches on the front of the dark skirt, ahead of the URL
    P.paste_center(sp["mcd"], X(0.205), Y(0.85), width=58, angle=angle)

    # URL on the dark side skirt
    P.text("CORDARACINGACADEMY.COM", X(0.43), Y(0.845), font(FONT_CANDIDATES_BOLD, 30),
           WHITE + (255,), tracking=1.5)
    return P.done()


def top_layer(body, logo_body, logo, rng, sp):
    P = TPanel(SIZE, SIZE)
    # hood: purple + green diagonal stripes framing the hood panel / louvres,
    # sweeping back toward the A-pillars
    for s in (-1, 1):
        y = lambda off: CL + s * off
        P.poly([(250, y(150)), (275, y(150)), (680, y(298)), (680, y(326))], PURPLE)
        P.poly([(300, y(182)), (315, y(182)), (680, y(336)), (680, y(346))], GREEN)
    # hood: only the logo's track-curve icon, big (top toward the windscreen)
    P.paste_center(icon(logo_body), 458, CL, width=255, angle=-90)

    # nose (in front of the hood panel, down to the badge): the purple hood
    # stripes run forward into a chevron pointing at the nose, with a green
    # inner chevron and a digital pixel fade inside it
    for s in (-1, 1):
        P.poly([(108, CL), (134, CL), (275, CL + s * 150), (250, CL + s * 150)], PURPLE)
        P.poly([(160, CL), (172, CL), (282, CL + s * 118), (270, CL + s * 118)], GREEN)
    cell = 13
    for gx in range(176, 330, cell):
        for gy in range(CL - 130, CL + 130, cell):
            cx, cy = gx + cell / 2, gy + cell / 2
            reach = (cx - 172) * 118 / 110 - 8          # inside the green chevron
            if abs(cy - CL) > reach:
                continue
            t = (cx - 176) / 150                        # dense at the tip, fades back
            if rng.random() < 0.55 * (1 - t) ** 1.3:
                P.rect(gx, gy, gx + cell - 2, gy + cell - 2,
                       PURPLE if rng.random() < 0.6 else GREEN)

    # roof (anthracite): centre accents + white-lettered logo
    for s, col in ((-1, PURPLE), (1, GREEN)):
        P.rect(905, CL + s * 150 - 4, 1280, CL + s * 150 + 4, col)
    P.paste_center(logo, 1090, CL, width=250, angle=-90)
    # McDonald's arches on the rear half of the roof
    P.paste_center(sp["mcd"], 1180, CL, width=95, angle=-90)
    P.text("CORDARACINGACADEMY.COM", 1005, CL, font(FONT_CANDIDATES_BOLD, 22), WHITE + (255,),
           tracking=1.5, angle=-90)

    # engine cover: faint telemetry grid + waveform
    lay, dr = P.layer()
    grid(dr, 1330, 1230, 1600, 1480, 22, GREEN + (55,), border=False)
    waveform(dr, lambda u: u, lambda v: v, 1330, 1600, CL, 40, 2.5, 0.8, PURPLE + (170,), 2)
    P.comp(lay)

    # rear fascia: text above the diffuser (fascia is upright, seen from behind)
    # website on the rear wing main plane (the surface iRacing's sample design
    # uses for its wing sponsor: left half of the board, x 715-1375, y 478-632)
    for px in range(60, 20, -1):
        im = P.text_image("CORDARACINGACADEMY.COM", font(FONT_CANDIDATES_BOLD, px),
                          WHITE + (255,), tracking=2)
        if im.width / SS <= 570:
            break
    P.img.alpha_composite(im, (int(1045 * SS - im.width / 2), int(555 * SS - im.height / 2)))
    return P.done()


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--template", default=os.path.join(here, "Chevrolet Corvette Z06 GT3r.psd"))
    ap.add_argument("--logo", default=os.path.join(here, "corda_logo_vector.png"))
    ap.add_argument("--no-sponsors", action="store_true")
    ap.add_argument("--variant", choices=["white", "dark"], default="white")
    ap.add_argument("--swap-mirrors", action="store_true")
    ap.add_argument("--out", default=here)
    ap.add_argument("--seed", type=int, default=3)
    args = ap.parse_args()

    rng = np.random.default_rng(args.seed)
    T = load_template(args.template)
    logo = load_logo(args.logo)
    body = BODY_WHITE if args.variant == "white" else ANTHRACITE
    logo_body = logo_on_light(logo) if args.variant == "white" else logo
    logo_w = logo_white(logo)
    sp = {"fedex": load_sponsor(os.path.join(here, "sponsors", "fedex.png")),
          "mcd": load_sponsor(os.path.join(here, "sponsors", "mcdonalds.png")),
          "q8": load_sponsor(os.path.join(here, "sponsors", "q8.png"))}
    if args.no_sponsors:
        sp = {k: Image.new("RGBA", (4, 4)) for k in sp}

    # 1. base coat + anthracite contrast parts
    rgb = np.zeros((SIZE, SIZE, 3), np.uint8)
    rgb[:] = body
    dark = T["parts"].copy()
    door_l, door_r = box_mask((690, 1690, 1235, 1925)), box_mask((690, 785, 1235, 1020))
    dark |= T["pat_dark"] & ~box_mask(HOOD_ZONE) & ~door_l & ~door_r   # skirts, intake blades, splitter,
    dark |= box_mask(REAR_FASCIA) & T["paintable"]           # roof, engine cover, diffuser
    dark |= box_mask((680, 1100, 850, 1610)) & T["paintable"]  # windscreen banners
    rgb[dark] = ANTHRACITE
    canvas = Image.fromarray(rgb, "RGB").convert("RGBA")

    # 2. sides
    for name, reg in SIDES.items():
        x0, y0, x1, y1 = reg["box"]
        layer = side_layer(x1 - x0, y1 - y0, reg["nose"], body, logo_body, logo, rng, sp)
        if reg["rot"]:
            layer = layer.rotate(reg["rot"])
        canvas.alpha_composite(layer, (x0, y0))

    # 3. hood / roof / rear
    canvas.alpha_composite(top_layer(body, logo_body, logo, rng, sp))

    # 4. mirrors + endplates (after the sides, which would cover the endplates)
    rgb = np.asarray(canvas.convert("RGB")).copy()
    ml, mr = (GREEN, PURPLE) if not args.swap_mirrors else (PURPLE, GREEN)
    rgb[box_mask(MIRROR_L) & T["pat_red"]] = ml          # driver side
    rgb[box_mask(MIRROR_R) & T["pat_red"]] = mr          # passenger side
    rgb[box_mask(ENDPLATES) & T["paintable"]] = PURPLE
    canvas = Image.fromarray(rgb, "RGB").convert("RGBA")

    # small CORDA lettering centred on the big lobe of each mirror; the right
    # mirror's UV is the left one flipped vertically (y' = 2710 - y), so its
    # text is turned 180 degrees to read the right way round from outside
    word = corda_only(logo)
    for (cx, cy), col, rot in (((1770, 1832), ml, 0), ((1770, 2710 - 1832), mr, 180)):
        tc = ANTHRACITE if col == GREEN else WHITE
        lw = 74
        lg = word.resize((lw, max(1, int(word.height * lw / word.width))), Image.LANCZOS)
        lg = Image.merge("RGBA", [Image.new("L", lg.size, c) for c in tc] + [lg.getchannel("A")])
        lg = lg.rotate(rot)
        canvas.alpha_composite(lg, (int(cx - lg.width / 2), int(cy - lg.height / 2)))

    # crisp white CORDA logo on the outer face of each endplate (upright on both:
    # the two outer faces are mirror images in the UV, like the parts themselves)
    for (x0, y0, x1, y1) in ENDPLATE_OUTER:
        lw = int((x1 - x0) * 0.78)
        lg = logo_w.resize((lw, int(logo_w.height * lw / logo_w.width)), Image.LANCZOS)
        canvas.alpha_composite(lg, ((x0 + x1 - lg.width) // 2, (y0 + y1 - lg.height) // 2 - 4))

    paint = canvas.convert("RGB")
    sfx = "" if args.variant == "white" else "_dark"
    save_tga(paint, os.path.join(args.out, f"car_corda_z06gt3r{sfx}.tga"))
    save_tga(build_spec(paint), os.path.join(args.out, f"car_spec_corda_z06gt3r{sfx}.tga"))
    prev = paint.convert("RGBA")
    prev.alpha_composite(T["wire"])
    prev.convert("RGB").save(os.path.join(args.out, f"preview_z06{sfx}_wire.png"))
    print("wrote", f"car_corda_z06gt3r{sfx}.tga", "+ spec")


if __name__ == "__main__":
    main()
