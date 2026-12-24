#!/usr/bin/env python3
"""Side-by-side crops engine | Cycles at identical pixel boxes (same cameras).

usage: python3 crops.py <round_dir>
Writes critic/<round>_crop_<name>.png (engine left, Cycles right, 2x nearest upscale).
Boxes are in 1600x1000 coordinates; edit CROPS to add more.
"""
import sys, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRIT = os.path.join(ROOT, 'critic')
CROPS = {
    'hero_mouth':   ('hero', (520, 160, 960, 400)),   # windlass, figures, spoil ring
    'hero_trees':   ('hero', (860, 0, 1340, 260)),     # foliage, grass
    'hero_gallery': ('hero', (580, 700, 870, 870)),    # gallery cut-out, lamp
    'hero_section': ('hero', (1050, 450, 1300, 650)),  # section paint
    'hero_plinth':  ('hero', (400, 780, 1300, 1000)),  # plinth, plaque
    'cut_gallery':  ('cut', (560, 700, 1030, 850)),
    'cut_table':    ('cut', (0, 560, 330, 1000)),      # table, cast shadow
    'cut_ruler':    ('cut', (220, 270, 420, 850)),
    'close_drum':   ('close', (300, 330, 1120, 700)),  # windlass drum, rope, basket
    'close_spoil':  ('close', (1000, 250, 1600, 650)),
    'close_collar': ('close', (420, 540, 1260, 1000)),
}


def main():
    rd = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'engine/round_0'))
    tag = os.path.basename(rd.rstrip('/'))
    sel = sys.argv[2:] or list(CROPS)
    for name in sel:
        view, box = CROPS[name]
        e = Image.open(os.path.join(rd, f'{view}.png')).convert('RGB').crop(box)
        c = Image.open(os.path.join(ROOT, f'render_{view}.png')).convert('RGB').crop(box)
        s = 2 if (box[2] - box[0]) <= 500 else 1
        e = e.resize((e.width * s, e.height * s), Image.NEAREST)
        c = c.resize((c.width * s, c.height * s), Image.NEAREST)
        out = Image.new('RGB', (e.width * 2 + 8, e.height + 18), (255, 255, 255))
        out.paste(e, (0, 18)); out.paste(c, (e.width + 8, 18))
        d = ImageDraw.Draw(out)
        d.text((4, 3), f'ENGINE {tag}', fill=(200, 0, 0)); d.text((e.width + 12, 3), 'CYCLES', fill=(0, 0, 200))
        out.save(os.path.join(CRIT, f'{tag}_crop_{name}.png'))
        print('wrote', f'{tag}_crop_{name}.png', out.size)


if __name__ == '__main__':
    main()
