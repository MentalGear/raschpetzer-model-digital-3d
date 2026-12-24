#!/usr/bin/env python3
"""Barrel-banding in the shaft (cut view): luminance profile down the shaft wall strip, per depth row.
usage: bands.py cut.png [x0 x1]   (default strip x 738-752 = left wall inside, avoiding ladder/ropes)
Reports the peak-to-trough amplitude of the ring-period modulation (8-bit) in the compressed zone, and the
ratio vs. fine texture (std of the 5-px high-pass) -> >2 means bands dominate the texture."""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
a=np.asarray(Image.open(sys.argv[1]).convert('L')).astype(float)
x0,x1=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (738,752)
p=np.median(a[300:650,x0:x1],axis=1)
lo=ndi.gaussian_filter1d(p,25); band=ndi.gaussian_filter1d(p,4)-lo; fine=p-ndi.gaussian_filter1d(p,2.5)
print('profile every 6 rows:', p[::6].round().astype(int).tolist())
print(f'band amplitude p95-p5 {np.percentile(band,95)-np.percentile(band,5):.1f}  band std {band.std():.2f}  fine std {fine.std():.2f}  ratio {band.std()/max(fine.std(),1e-3):.2f}')
f=np.abs(np.fft.rfft(band-band.mean())); fr=np.fft.rfftfreq(len(band)); k=np.argmax(f[3:])+3
print(f'dominant period {1/fr[k]:.1f}px')
