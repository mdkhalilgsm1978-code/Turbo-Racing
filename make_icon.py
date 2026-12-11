#!/usr/bin/env python3
"""Generate the Turbo Racing app icon (all Android mipmap sizes)."""
import os
from PIL import Image, ImageDraw, ImageFont

S = 1024
img = Image.new('RGB', (S, S))
d = ImageDraw.Draw(img, 'RGBA')

# --- Background gradient: deep navy -> racing blue ---
top = (8, 12, 28)
bottom = (18, 66, 160)
for y in range(S):
    t = y / S
    d.line([(0, y), (S, y)], fill=(
        int(top[0] + (bottom[0] - top[0]) * t),
        int(top[1] + (bottom[1] - top[1]) * t),
        int(top[2] + (bottom[2] - top[2]) * t),
    ))

# --- Speed lines (yellow, behind the car) ---
for i, (yy, x0, x1, w) in enumerate([
    (360, 60, 430, 26), (440, 30, 380, 20), (520, 80, 400, 26), (600, 40, 340, 18),
]):
    d.rounded_rectangle([x0, yy, x1, yy + w], radius=w // 2, fill=(255, 214, 10, 235))

# --- Car body (side profile, nose to the right) ---
body = (215, 38, 61)       # crimson
dark = (17, 17, 20)
glass = (16, 21, 31)
# Lower body
d.rounded_rectangle([170, 540, 900, 700], radius=55, fill=body)
# Nose wedge
d.polygon([(760, 545), (905, 610), (905, 700), (740, 700)], fill=body)
# Cabin
d.polygon([(350, 545), (430, 425), (640, 425), (730, 545)], fill=glass)
# Roof stripe
d.polygon([(430, 425), (640, 425), (668, 465), (405, 465)], fill=body)
# White racing stripe along the body
d.rectangle([180, 600, 895, 632], fill=(244, 244, 244))
# Rear spoiler
d.polygon([(185, 470), (330, 445), (340, 480), (195, 505)], fill=dark)
d.rectangle([235, 495, 262, 560], fill=dark)
# Headlight + taillight
d.ellipse([845, 585, 895, 620], fill=(255, 246, 207))
d.rounded_rectangle([172, 585, 215, 618], radius=10, fill=(255, 26, 26))

# --- Wheels ---
for cx in (320, 740):
    d.ellipse([cx - 95, 605, cx + 95, 795], fill=(10, 10, 12))
    d.ellipse([cx - 52, 648, cx + 52, 752], fill=(215, 218, 222))
    d.ellipse([cx - 20, 680, cx + 20, 720], fill=(40, 42, 48))

# --- Checkered flag strip at the bottom ---
strip_y = 872
cell = 64
for row in range(2):
    for col in range(16):
        fill = (15, 15, 18) if (row + col) % 2 == 0 else (245, 245, 245)
        d.rectangle([col * cell, strip_y + row * cell,
                     (col + 1) * cell, strip_y + (row + 1) * cell], fill=fill)

# --- Title text if a bold font is available ---
font = None
for path in [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
]:
    if os.path.exists(path):
        font = ImageFont.truetype(path, 118)
        break
if font:
    d.text((S // 2 + 5, 168), 'TURBO', font=font, anchor='mm', fill=(0, 0, 0, 160))
    d.text((S // 2, 162), 'TURBO', font=font, anchor='mm', fill=(255, 255, 255))
    d.text((S // 2 + 5, 288), 'RACING', font=font, anchor='mm', fill=(0, 0, 0, 160))
    d.text((S // 2, 282), 'RACING', font=font, anchor='mm', fill=(255, 214, 10))

# --- Export all sizes ---
base = os.path.expanduser('~/workspace/turbo-racing/android/app/src/main/res')
sizes = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fg_sizes = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}

def round_crop(im):
    size = im.size[0]
    mask = Image.new('L', (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([0, 0, size, size], fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0))
    out.putalpha(mask)
    return out

for density, px in sizes.items():
    folder = os.path.join(base, f'mipmap-{density}')
    os.makedirs(folder, exist_ok=True)
    icon = img.resize((px, px), Image.LANCZOS)
    icon.save(os.path.join(folder, 'ic_launcher.png'))
    round_crop(icon).save(os.path.join(folder, 'ic_launcher_round.png'))
    fg = img.resize((fg_sizes[density], fg_sizes[density]), Image.LANCZOS)
    fg.save(os.path.join(folder, 'ic_launcher_foreground.png'))

img.resize((512, 512), Image.LANCZOS).save(
    os.path.expanduser('~/workspace/turbo-racing/icon-512.png'))
print('icons written')
