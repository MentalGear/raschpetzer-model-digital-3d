#!/usr/bin/env python3
"""r5: banding measured on a strip that FOLLOWS the shaft's left wall (left edge + 6..20 px), so a wandering
outline does not put the rim/face into the fixed strip of bands.py. Same band/fine definitions as bands.py.
usage: bands_follow.py cut.png"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
rgb = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float); a = rgb.mean(-1)
R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]; V = rgb.max(-1)
inside = ndi.binary_opening((R >= G - 2) & (R - B >= 18) & ~((V >= 192) & (R - B < 45)), iterations=1)
p = []
for y in range(300, 650):
    row = inside[y]; xl = 767
    while xl > 650 and row[xl - 1:xl - 4:-1].any(): xl -= 1
    p.append(np.median(a[y, xl + 6:xl + 20]))
p = np.array(p); lo = ndi.gaussian_filter1d(p, 25); band = ndi.gaussian_filter1d(p, 4) - lo; fine = p - ndi.gaussian_filter1d(p, 2.5)
print(f'wall-following strip: band std {band.std():.2f}  fine std {fine.std():.2f}  ratio {band.std() / max(fine.std(), 1e-3):.2f}')
