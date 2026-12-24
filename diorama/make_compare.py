# contact sheet: our hero / site stills next to reference photos (ref/ is local-only, never published)
import sys, os
from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__))
ours = [("Cycles hero", "render_hero.png"), ("Cycles site detail", "render_site.png"), ("three.js real-time hero", "rt_hero.png")]
refs = [("reference: Miniatur Wunderland (Mitteldeutschland)", "ref/ref1.jpg"),
        ("reference: Miniatur Wunderland (Österreich)", "ref/ref3.jpg"),
        ("reference: Miniatur Wunderland (Patagonien)", "ref/ref5.jpg")]
W = 960
def tile(lbl, p):
    im = Image.open(os.path.join(D, p)).convert("RGB")
    im = im.resize((W, int(im.height * W / im.width)), Image.LANCZOS)
    im = im.crop((0, 0, W, 600)) if im.height > 600 else im
    dr = ImageDraw.Draw(im)
    try: f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
    except Exception: f = ImageFont.load_default()
    dr.rectangle((0, 0, W, 34), fill=(0, 0, 0)); dr.text((10, 5), lbl, fill=(255, 255, 255), font=f)
    return im
L = [tile(*o) for o in ours if os.path.exists(os.path.join(D, o[1]))]
R = [tile(*r) for r in refs]
H = max(sum(i.height for i in L), sum(i.height for i in R))
sheet = Image.new("RGB", (2 * W + 10, H), (30, 30, 30))
y = 0
for i in L: sheet.paste(i, (0, y)); y += i.height
y = 0
for i in R: sheet.paste(i, (W + 10, y)); y += i.height
sheet.save(os.path.join(D, "compare.png"))
print("compare.png", sheet.size)
