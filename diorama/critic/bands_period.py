#!/usr/bin/env python3
"""Periodic banding ('stacked barrels') in the shaft, cut view: normalised autocorrelation of the wall-following
luminance band signal at the ring spacing (default 60 px = 1 m drawn), searched over lags 50-70 px.
Steps from intended geology (strata colour changes, single breakouts) raise variance but not periodicity.
usage: bands_period.py cut.png [y0 y1]    target: peak autocorr < 0.3 (r2 'barrels' reference value printed)"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
rgb=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float); a=rgb.mean(-1)
y0,y1=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (300,650)
R,G,B=rgb[...,0],rgb[...,1],rgb[...,2]; V=rgb.max(-1)
inside=ndi.binary_opening((R>=G-2)&(R-B>=18)&~((V>=192)&(R-B<45)),iterations=1)
p=[]
for y in range(y0,y1):
    row=inside[y]; xl=767
    while xl>650 and row[xl-1:xl-4:-1].any(): xl-=1
    p.append(np.median(a[y,xl+6:xl+20]))
p=np.array(p); band=ndi.gaussian_filter1d(p,4)-ndi.gaussian_filter1d(p,25); band-=band.mean()
ac=np.correlate(band,band,'full')[len(band)-1:]; ac/=ac[0]
lag=50+int(np.argmax(ac[50:71]))
print(f'periodic banding: autocorr peak {ac[lag]:.2f} at lag {lag}px')
