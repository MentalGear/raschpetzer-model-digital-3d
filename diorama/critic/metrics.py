#!/usr/bin/env python3
"""Image metrics for the diorama critique. Reusable per round.

usage: python3 metrics.py <round_dir>   (e.g. ../engine/round_0)
Compares the round's hero/cut/close.png against Cycles render_*.png and ref/ref1-5.jpg.
Prints a table and writes <critic>/metrics_<round>.json.
"""
import sys, json, os, glob
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRIT = os.path.join(ROOT, 'critic')


def load(p, w=1280):
    im = Image.open(p).convert('RGB')
    if im.width != w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def sat(a):
    mx, mn = a.max(-1), a.min(-1)
    return np.where(mx > 1e-3, (mx - mn) / np.maximum(mx, 1e-3), 0)


def metrics(a):
    L = lum(a)
    S = sat(a)
    # sharpness on a grain-suppressed copy (grain adds a flat Laplacian floor of ~7 units):
    Ls = ndi.gaussian_filter(L, 1.0)
    lap = ndi.laplace(Ls) * 4.0
    H = L.shape[0]
    nb = 8
    bands = [float(lap[i * H // nb:(i + 1) * H // nb].var() * 1e4) for i in range(nb)]
    # fine detail: high-pass energy (L - gauss(1.2))
    hp = np.abs(L - ndi.gaussian_filter(L, 1.2))
    # local std 5x5
    m = ndi.uniform_filter(L, 5); m2 = ndi.uniform_filter(L * L, 5)
    lstd = np.sqrt(np.maximum(m2 - m * m, 0))
    # focal band = band with max Laplacian variance
    fb = int(np.argmax(bands))
    sl = slice(fb * H // nb, (fb + 1) * H // nb)
    # noise estimate (Immerkaer) on flattest 20% of pixels
    k = np.array([[1, -2, 1], [-2, 4, -2], [1, -2, 1]], np.float32)
    nconv = np.abs(ndi.convolve(L, k))
    flatmask = lstd < np.percentile(lstd, 20)
    sigma_n = float(np.sqrt(np.pi / 2) / 6 * nconv[flatmask].mean())
    # local contrast (shadow/AO proxy): std of L - blur(L, 15) (mid-frequency)
    mid = L - ndi.gaussian_filter(L, 12)
    return dict(
        L_mean=float(L.mean()), L_p2=float(np.percentile(L, 2)), L_p98=float(np.percentile(L, 98)),
        rms_contrast=float(L.std()),
        S_mean=float(S.mean()), S_p90=float(np.percentile(S, 90)),
        dark_frac=float((L < 0.12).mean()),
        lapvar_bands=[round(b, 2) for b in bands],
        dof_ratio=float(max(bands) / max(min(bands), 1e-6)),
        focal_band=fb,
        hf_focal=float(hp[sl].mean() * 1000),
        texture_cov_focal=float((lstd[sl] > 0.02).mean()),
        flat_frac=float((lstd < 0.004).mean()),
        noise_sigma=sigma_n * 255,
        midfreq_contrast=float(mid.std()),
    )


def fmt(d):
    return (f"L {d['L_mean']:.2f} [{d['L_p2']:.2f}-{d['L_p98']:.2f}] rms {d['rms_contrast']:.3f} | "
            f"S {d['S_mean']:.2f}/p90 {d['S_p90']:.2f} | dark {d['dark_frac']:.3f} | "
            f"DOF ratio {d['dof_ratio']:.1f} fb{d['focal_band']} | HF {d['hf_focal']:.1f} texcov {d['texture_cov_focal']:.2f} "
            f"flat {d['flat_frac']:.2f} | noise {d['noise_sigma']:.2f} | midC {d['midfreq_contrast']:.3f}")


def main():
    rd = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'engine/round_0'))
    out = {}
    rows = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'ref/ref[1-5].jpg'))):
        rows.append(('ref/' + os.path.basename(p), metrics(load(p))))
    for v in ['hero', 'cut', 'close']:
        rows.append((f'cycles/{v}', metrics(load(os.path.join(ROOT, f'render_{v}.png')))))
        p = os.path.join(rd, f'{v}.png')
        if os.path.exists(p):
            rows.append((f'engine/{v}', metrics(load(p))))
    for n, d in rows:
        print(f"{n:14s} {fmt(d)}")
        print(f"{'':14s} lapvar bands {d['lapvar_bands']}")
        out[n] = d
    refs = [d for n, d in rows if n.startswith('ref/')]
    avg = {k: float(np.mean([r[k] for r in refs])) for k in refs[0] if not isinstance(refs[0][k], list)}
    print('ref mean      ', {k: round(v, 3) for k, v in avg.items()})
    out['ref_mean'] = avg
    tag = os.path.basename(rd.rstrip('/'))
    json.dump(out, open(os.path.join(CRIT, f'metrics_{tag}.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
