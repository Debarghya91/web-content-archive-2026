#!/usr/bin/env python3
"""Animated Santa GIF v3: shaded Santa waving, snow, twinkle lights, gifts, trees."""
import math, random
from PIL import Image, ImageDraw

S = 960  # supersample canvas, downscaled to 480
FRAMES = 24
random.seed(20261223)
snow = [(random.uniform(0, S), random.uniform(0, S), random.uniform(2, 6), random.uniform(14, 34)) for _ in range(70)]
stars = [(random.uniform(0, S), random.uniform(0, S * 0.55), random.uniform(1.5, 3.5)) for _ in range(70)]


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def frame(f):
    t = f / FRAMES
    img = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(img, "RGBA")
    # sky gradient deep red -> burgundy
    for y in range(S):
        d.line([(0, y), (S, y)], fill=lerp((122, 10, 26), (64, 4, 16), y / S))
    # moon glow
    for r, a in [(150, 26), (115, 40), (88, 255)]:
        d.ellipse([S - 235 - r, 60 - r + 90, S - 235 + r, 60 + r + 90],
                  fill=(255, 244, 200, a) if a < 255 else (255, 248, 214, 255))
    for x, y, r in stars:
        tw = 120 + int(120 * abs(math.sin(t * math.pi * 2 + x)))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 230, tw))
    # distant pine trees
    for cx, h, col in [(70, 300, (18, 62, 40)), (170, 220, (24, 80, 50)), (S - 80, 280, (18, 62, 40)), (S - 185, 200, (24, 80, 50))]:
        for i in range(3):
            w = h * (0.52 - i * 0.13)
            top = S - 130 - h + i * h * 0.26
            d.polygon([(cx - w / 2, top + h * 0.42), (cx + w / 2, top + h * 0.42), (cx, top)], fill=col)
        d.rectangle([cx - 12, S - 140, cx + 12, S - 95], fill=(92, 58, 32))
    # snow ground
    d.ellipse([-220, S - 190, S + 220, S + 160], fill=(250, 251, 255))
    d.ellipse([-260, S - 150, 560, S + 140], fill=(238, 244, 252))

    bounce = math.sin(t * math.pi * 2) * 10
    cx, cy = S // 2, 500 + bounce  # body centre
    # body (red coat with shading)
    d.ellipse([cx - 265, cy - 60, cx + 265, cy + 470], fill=(196, 18, 38))
    d.ellipse([cx - 265, cy - 60, cx + 60, cy + 470], fill=(214, 30, 52))
    d.ellipse([cx - 190, cy + 10, cx + 30, cy + 430], fill=(228, 48, 70))
    # coat fur trim centre
    d.rounded_rectangle([cx - 42, cy + 60, cx + 42, cy + 455], 40, fill=(255, 252, 248))
    # belt + buckle
    d.rectangle([cx - 262, cy + 300, cx + 262, cy + 385], fill=(28, 24, 28))
    d.rounded_rectangle([cx - 78, cy + 292, cx + 78, cy + 393], 16, outline=(245, 197, 66), width=22)
    # left arm holding gift
    d.line([(cx - 215, cy + 90), (cx - 330, cy + 300)], fill=(196, 18, 38), width=118)
    d.ellipse([cx - 392, cy + 255, cx - 272, cy + 375], fill=(255, 252, 248))  # cuff
    # gift box
    gx, gy = cx - 445, cy + 300
    d.rounded_rectangle([gx, gy, gx + 205, gy + 175], 14, fill=(16, 110, 62))
    d.rounded_rectangle([gx, gy, gx + 205, gy + 60], 14, fill=(22, 140, 78))
    d.rectangle([gx + 86, gy, gx + 120, gy + 175], fill=(245, 197, 66))
    d.rectangle([gx, gy + 72, gx + 205, gy + 102], fill=(245, 197, 66))
    d.ellipse([gx + 48, gy - 52, gx + 108, gy + 8], outline=(245, 197, 66), width=16)
    d.ellipse([gx + 98, gy - 52, gx + 158, gy + 8], outline=(245, 197, 66), width=16)
    # waving right arm (rotates)
    ang = math.radians(-38 + 26 * math.sin(t * math.pi * 4))
    sx, sy = cx + 215, cy + 80
    ex, ey = sx + 235 * math.cos(ang), sy + 235 * math.sin(ang) - 120
    d.line([(sx, sy), (ex, ey)], fill=(196, 18, 38), width=118)
    d.ellipse([ex - 62, ey - 62, ex + 62, ey + 62], fill=(255, 252, 248))  # cuff
    hx, hy = ex + 55 * math.cos(ang), ey + 55 * math.sin(ang) - 30
    # glove hand with fingers
    for i, fa in enumerate([-0.55, -0.2, 0.15, 0.5]):
        fx = hx + 88 * math.sin(fa + math.sin(t * math.pi * 4) * 0.25)
        fy = hy - 88 * math.cos(fa)
        d.line([(hx, hy), (fx, fy)], fill=(255, 205, 170), width=34)
        d.ellipse([fx - 18, fy - 18, fx + 18, fy + 18], fill=(255, 205, 170))
    d.ellipse([hx - 58, hy - 58, hx + 58, hy + 66], fill=(255, 214, 182))
    # beard (layered scallops)
    by = cy - 130
    d.ellipse([cx - 250, by - 60, cx + 250, by + 330], fill=(255, 252, 248))
    for i in range(9):
        a = math.pi * (0.08 + i * 0.105)
        bx, byy = cx + 215 * math.cos(a), by + 150 + 150 * math.sin(a)
        r = 62 - abs(i - 4) * 4
        d.ellipse([bx - r, byy - r, bx + r, byy + r], fill=(255, 252, 248))
    for i in range(7):  # beard shading strokes
        x = cx - 150 + i * 50
        d.arc([x - 26, by + 190, x + 26, by + 270], 20, 160, fill=(205, 218, 232), width=7)
    # face
    d.ellipse([cx - 168, by - 215, cx + 168, by + 95], fill=(255, 214, 182))
    d.ellipse([cx - 168, by - 215, cx + 20, by + 95], fill=(255, 224, 196))
    # cheeks, nose, smile, moustache
    d.ellipse([cx - 150, by - 55, cx - 62, by + 12], fill=(248, 150, 150, 190))
    d.ellipse([cx + 62, by - 55, cx + 150, by + 12], fill=(248, 150, 150, 190))
    d.ellipse([cx - 34, by - 72, cx + 34, by - 6], fill=(240, 160, 130))
    d.arc([cx - 62, by - 28, cx + 62, by + 58], 15, 165, fill=(150, 44, 44), width=13)
    d.ellipse([cx - 128, by - 18, cx - 6, by + 52], fill=(255, 252, 248))
    d.ellipse([cx + 6, by - 18, cx + 128, by + 52], fill=(255, 252, 248))
    # eyes (blink)
    blink = 1 if (f % 18) in (16, 17) else 0
    for exx in (cx - 82, cx + 82):
        if blink:
            d.line([(exx - 30, by - 118), (exx + 30, by - 118)], fill=(40, 30, 30), width=11)
        else:
            d.ellipse([exx - 34, by - 152, exx + 34, by - 84], fill=(255, 255, 255))
            d.ellipse([exx - 17, by - 138, exx + 17, by - 98], fill=(52, 36, 28))
            d.ellipse([exx - 6, by - 132, exx + 8, by - 116], fill=(255, 255, 255))
        d.arc([exx - 46, by - 196, exx + 46, by - 140], 200, 340, fill=(255, 252, 248), width=17)
    # hat: floppy cone to the right + fur band + pompom swinging
    sway = math.sin(t * math.pi * 2) * 16
    d.polygon([(cx - 185, by - 185), (cx + 185, by - 185), (cx + 300 + sway, by - 330), (cx + 120, by - 395)], fill=(196, 18, 38))
    d.polygon([(cx - 185, by - 185), (cx + 40, by - 185), (cx + 120, by - 395)], fill=(214, 30, 52))
    d.rounded_rectangle([cx - 205, by - 238, cx + 205, by - 150], 44, fill=(255, 252, 248))
    px, py = cx + 305 + sway, by - 320 + abs(math.sin(t * math.pi * 2)) * 14
    for r in (58, 46):
        d.ellipse([px - r, py - r, px + r, py + r], fill=(255, 252, 248) if r == 58 else (255, 255, 255))
    # string lights across top
    cols = [(255, 209, 102), (94, 234, 160), (125, 211, 252), (249, 168, 212), (252, 165, 165)]
    pts = [(x, 26 + 44 * math.sin(x / S * math.pi * 2.2)) for x in range(0, S + 1, 24)]
    d.line(pts, fill=(30, 40, 34), width=6)
    for i, x in enumerate(range(40, S, 86)):
        y = 26 + 44 * math.sin(x / S * math.pi * 2.2)
        c = cols[i % len(cols)]
        glow = 26 + int(14 * abs(math.sin(t * math.pi * 2 + i * 1.3)))
        d.ellipse([x - glow, y + 8 - glow, x + glow, y + 8 + glow], fill=c + (70,))
        d.ellipse([x - 15, y - 4, x + 15, y + 34], fill=c)
        d.rectangle([x - 7, y - 12, x + 7, y - 2], fill=(60, 60, 60))
    # falling snow
    for x, y, r, sp in snow:
        yy = (y + f * sp) % S
        xx = x + 18 * math.sin(t * math.pi * 2 + y / 90)
        d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=(255, 255, 255, 225))
    return img.resize((300, 300), Image.LANCZOS)


frames = [frame(f).quantize(colors=160, method=Image.MEDIANCUT, dither=Image.NONE) for f in range(FRAMES)]
frames[0].save("assets/santa-christmas-v3.gif", save_all=True, append_images=frames[1:],
               duration=90, loop=0, optimize=True)
print("wrote assets/santa-christmas-v3.gif")
