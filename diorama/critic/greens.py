#!/usr/bin/env python3
"""Stats of vegetation pixels (hue 45-150deg, S>0.35) and section-face pixels. usage: greens.py round_dir"""
import sys, os, numpy as np
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def hsv(f):
    a=np.asarray(Image.open(f).convert('RGB').resize((1280,800))).astype(float)/255
    mx,mn=a.max(-1),a.min(-1); d=mx-mn+1e-6; r,g,b=a[...,0],a[...,1],a[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    return h,np.where(mx>0,d/np.maximum(mx,1e-6),0),mx,a
rd=sys.argv[1]
fs=[(f'ref{i}',f'{ROOT}/ref/ref{i}.jpg') for i in range(1,6)]+[(f'cyc_{v}',f'{ROOT}/render_{v}.png') for v in ['hero','close']]+[(f'eng_{v}',f'{rd}/{v}.png') for v in ['hero','close']]
for n,f in fs:
    h,s,v,a=hsv(f); m=(h>45)&(h<150)&(s>0.35)&(v>0.08)
    L=a@[.2126,.7152,.0722]
    print(f'{n:10s} green frac {m.mean():.2f}  hue {h[m].mean():5.1f}  sat {s[m].mean():.2f}  val {v[m].mean():.2f}  lum-std-in-green {L[m].std():.3f}')
