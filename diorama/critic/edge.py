#!/usr/bin/env python3
"""10-90% edge width (px) of a luminance step along a vertical or horizontal line.
usage: edge.py img x0 y0 x1 y1   (line endpoints, 1600x1000 coords)"""
import sys, numpy as np
from PIL import Image
f=sys.argv[1]; x0,y0,x1,y1=map(int,sys.argv[2:6])
a=np.asarray(Image.open(f).convert('L')).astype(float)
n=max(abs(x1-x0),abs(y1-y0))+1
xs=np.linspace(x0,x1,n).round().astype(int); ys=np.linspace(y0,y1,n).round().astype(int)
p=a[ys,xs]; p=np.convolve(p,np.ones(3)/3,'same')[1:-1]
lo,hi=np.percentile(p,5),np.percentile(p,95); t10=lo+0.1*(hi-lo); t90=lo+0.9*(hi-lo)
i10=np.argmax(p<t10) if p[0]>p[-1] else np.argmax(p>t10)
i90=np.argmax(p<t90) if p[0]>p[-1] else np.argmax(p>t90)
print('profile', p.round(0).astype(int).tolist()); print('10-90 width px', abs(i10-i90), 'step', round(hi-lo,1))
