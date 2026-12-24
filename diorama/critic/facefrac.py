#!/usr/bin/env python3
"""Fraction of frame covered by the pastel section face (high V, low S, hue 150-230 or cream) vs top scene.
usage: facefrac.py img"""
import sys, numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)/255
mx,mn=a.max(-1),a.min(-1); d=mx-mn+1e-6; r,g,b=a[...,0],a[...,1],a[...,2]
h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60; s=d/np.maximum(mx,1e-6)
pastel=(mx>0.62)&(s<0.30)&(((h>120)&(h<235))|((h>25)&(h<50)&(s<0.22)&(mx>0.78)))
veg=(h>45)&(h<150)&(s>0.3)&(mx<0.62)
print(f'pastel face {pastel.mean():.2f}  vegetation/dark-top {veg.mean():.2f}')
