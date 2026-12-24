#!/usr/bin/env python3
"""Label legibility: in a box around a label, card luminance (p80) vs ink luminance (p3) and Weber contrast.
usage: labelcontrast.py img x0 y0 x1 y1 [...more boxes]"""
import sys, numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('L')).astype(float)
b=list(map(int,sys.argv[2:]))
for i in range(0,len(b),4):
    x0,y0,x1,y1=b[i:i+4]; c=a[y0:y1,x0:x1]
    bg=np.percentile(c,80); ink=np.percentile(c,3)
    print(f'box {x0},{y0}-{x1},{y1}: card {bg:.0f} ink {ink:.0f}  Weber {(bg-ink)/bg:.2f}')
