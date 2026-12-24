#!/usr/bin/env python3
"""Straightness of shaft / gallery outlines on the cut face (cut view, 1600x1000).
usage: outline.py cut.png [--dump]
Classifies 'opening' pixels (shaft/gallery interior: brown or mid-grey) vs painted face (pastel blue/teal/cream/white),
traces edges, fits a line per edge and reports RMS / max deviation (px) and pick-scale roughness (RMS of residual minus
its 9-px running mean). Scale in the cut view: ~60 px per prototype metre (shaft 1.2 m = 72 px)."""
import sys, numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
R,G,B=a[...,0],a[...,1],a[...,2]; V=a.max(-1)
# interior (warm grey/brown, R>=G, R-B>=18) vs face (blue/teal: R<G; cream/white band & cards: bright)
inside=(R>=G-2)&(R-B>=18)&~((V>=192)&(R-B<45))
from scipy import ndimage as ndi
inside=ndi.binary_opening(inside,iterations=1)
def stats(name,coord,vals):
    coord=np.asarray(coord,float); vals=np.asarray(vals,float)
    if len(vals)<10: print(name,'too few'); return
    p=np.polyfit(coord,vals,1); res=vals-np.polyval(p,coord)
    sm=np.convolve(res,np.ones(9)/9,'same'); fine=res-sm
    print(f'{name:28s} n={len(vals):4d} slope={p[0]:+.3f}  RMS dev {np.sqrt((res**2).mean()):5.2f}px  max {np.abs(res).max():5.1f}px  pick-scale RMS {np.sqrt((fine[4:-4]**2).mean()):4.2f}px')
    return res
def first(row, xs):
    for x in xs:
        if row[x]: return x
    return None
# shaft edges (rows 160..700), search outward from centre x~767
L,R_,ys=[],[],[]
for y in range(160,700):
    row=inside[y]
    # walk from centre outwards until 3 consecutive non-inside pixels
    c=767
    if not row[c-20:c+20].any(): continue
    xl=c
    while xl>650 and row[xl-1:xl-4:-1].any() if xl>4 else False: xl-=1
    xr=c
    while xr<900 and row[xr+1:xr+4].any(): xr+=1
    L.append(xl); R_.append(xr); ys.append(y)
L=np.array(L); R_=np.array(R_); ys=np.array(ys)
print('shaft width px: median %.1f  min %d max %d'%(np.median(R_-L),(R_-L).min(),(R_-L).max()))
stats('shaft left edge',ys,L); stats('shaft right edge',ys,R_)
# split: true-scale top (y<290) vs compressed middle
m=(ys>300)&(ys<650)
stats('shaft left, compressed zone',ys[m],L[m]); stats('shaft right, compressed zone',ys[m],R_[m])
# gallery crown: per column, first inside pixel scanning down from y=695
for nm,x0,x1 in [('west chamber',585,705),('east chamber',735,1000)]:
    xs,tops,bots=[],[],[]
    for x in range(x0,x1):
        col=inside[695:845,x]
        idx=np.flatnonzero(col)
        if len(idx)<20: continue
        xs.append(x); tops.append(695+idx[0]); bots.append(695+idx[-1])
    stats(nm+' crown (top edge)',xs,tops); stats(nm+' floor (bottom edge)',xs,bots)
# gallery ends: per row in 730..820, leftmost inside x of west chamber, rightmost of east chamber
ly,lx,ry,rx=[],[],[],[]
for y in range(735,815):
    row=inside[y]
    w=np.flatnonzero(row[560:720]);  e=np.flatnonzero(row[900:1040])
    if len(w): ly.append(y); lx.append(560+w[0])
    if len(e): ry.append(y); rx.append(900+e[-1])
stats('west end (vertical edge)',ly,lx); stats('east end (vertical edge)',ry,rx)
if '--dump' in sys.argv:
    o=a.copy(); o[inside]=o[inside]*0.5+np.array([255,0,0])*0.5
    Image.fromarray(o.astype(np.uint8)).crop((550,100,1050,860)).save('outline_mask.png')
