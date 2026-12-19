"""Measure renders against the painted references.

    python3 scripts/match.py <shotDir>          compare <shotDir>/ref1.png ref2.png ref4.png to the refs
    python3 scripts/match.py --ramp             print each reference's own 7-step colour ramp

For each pair it prints colour by value band (hue / sat / val of the darkest 15%, middle 20%,
lightest 15%), value spread, stroke direction (horizontal vs vertical edge energy), mottle
(how much mid-scale tone variation sits inside the masses) and a colour-distribution distance,
then writes <shotDir>/compare-<ref>.png: reference | render, each with its ramp and value
histogram underneath.
"""
import sys, os, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
REFDIR = os.path.join(HERE, '..', 'public', 'refs')

# grass-only regions as fractions (x0, y0, x1, y1): reference image, then our render of that view
REFS = {
    'ref1': ('ref1-forest.webp', (0.12, 0.42, 0.98, 0.97), (0.0, 0.42, 1.0, 1.0)),
    'ref2': ('ref2-hill.png', (0.0, 0.70, 1.0, 1.0), (0.0, 0.62, 1.0, 1.0)),
    'ref4': ('ref4-field.webp', (0.22, 0.45, 0.98, 0.86), (0.1, 0.2, 0.9, 0.95)),
}


def load(path, box):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    return im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))


def to_hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn + 1e-9
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / (mx + 1e-9), 0)
    return np.stack([h, s, mx], -1)


def grass_mask(hsv):
    # drop backdrop/sky teal (hue > 178 and saturated) and near-greys (props, clouds)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    return ~((h > 178) & (h < 260) & (s > 0.3)) & (s > 0.12)


def stats(im):
    a = np.asarray(im).astype(float) / 255
    hsv = to_hsv(a)
    m = grass_mask(hsv)
    px, hv = a[m], hsv[m]
    v = hv[:, 2]
    lum = a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11
    lo, hi = np.percentile(v, 15), np.percentile(v, 85)
    band = lambda sel: (np.median(hv[sel, 0]), np.median(hv[sel, 1]), np.median(hv[sel, 2]))
    mid = (v > np.percentile(v, 40)) & (v < np.percentile(v, 60))
    # edge energy normalised to a 720px-tall image so resolutions compare
    k = im.height / 720
    gx = np.abs(np.diff(lum, axis=1)).mean() * k
    gy = np.abs(np.diff(lum, axis=0)).mean() * k
    # mottle: tone variation between ~1.5% and ~6% of the frame height
    L = Image.fromarray((lum * 255).astype(np.uint8))
    b1 = np.asarray(L.filter(ImageFilter.GaussianBlur(im.height * 0.015))).astype(float) / 255
    b2 = np.asarray(L.filter(ImageFilter.GaussianBlur(im.height * 0.06))).astype(float) / 255
    mottle = np.abs(b1 - b2)[m].mean()
    # blade noise: tone variation at single-blade scale relative to mass scale. High = every blade
    # reads on its own; the painted references sit around 0.2-0.25
    b0 = np.asarray(L.filter(ImageFilter.GaussianBlur(max(1, im.height * 0.003)))).astype(float) / 255
    blade = np.abs(lum - b0)[m].mean() / max(1e-6, np.abs(b1 - b2)[m].mean() + np.abs(b0 - b1)[m].mean())
    # 2D hue/value histogram for a distribution distance
    H, _, _ = np.histogram2d(hv[:, 0], hv[:, 2], bins=[24, 16], range=[[40, 200], [0, 1]])
    H = H / H.sum()
    S, _ = np.histogram(hv[:, 1], bins=16, range=(0, 1))
    S = S / S.sum()
    order = np.argsort(px[:, 0] * 0.3 + px[:, 1] * 0.59 + px[:, 2] * 0.11)
    # smoother ramp: median colour of each luminance seventh
    ramp = [np.median(px[order[int(i / 7 * len(order)):int((i + 1) / 7 * len(order))]], axis=0) for i in range(7)]
    return dict(dark=band(v < lo), mid=band(mid), light=band(v > hi), p5=np.percentile(v, 5), p50=np.median(v),
                p95=np.percentile(v, 95), sathist=S, blade=blade, gx=gx, gy=gy, mottle=mottle, hist=H, ramp=ramp, v=v, cover=m.mean())


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in c)


def panel(im, st, W=520):
    im = im.resize((W, int(im.height * W / im.width)))
    out = Image.new('RGB', (W, im.height + 70), (24, 24, 24))
    out.paste(im, (0, 0))
    d = ImageDraw.Draw(out)
    sw = W // 7
    for i, c in enumerate(st['ramp']):
        d.rectangle([i * sw, im.height + 4, (i + 1) * sw - 2, im.height + 30], fill=tuple(int(x * 255) for x in c))
    hist, _ = np.histogram(st['v'], bins=64, range=(0, 1))
    hist = hist / hist.max()
    for i, hval in enumerate(hist):
        x = int(i * W / 64)
        d.rectangle([x, im.height + 68 - int(hval * 34), x + W // 64 - 1, im.height + 68], fill=(200, 200, 190))
    return out


def compare(shotdir):
    rows = []
    for key, (f, rbox, sbox) in REFS.items():
        shot = os.path.join(shotdir, key + '.png')
        if not os.path.exists(shot):
            continue
        ri, si = load(os.path.join(REFDIR, f), rbox), load(shot, sbox)
        # compare at the reference's resolution: the references are small compressed frames, so a
        # crisp 1080p render would otherwise read as noisier than it looks at the same size
        si = si.resize((max(1, round(si.width * ri.height / si.height)), ri.height), Image.LANCZOS)
        r, s = stats(ri), stats(si)
        # 0 identical .. 1 disjoint: hue/value layout weighted 0.7, saturation 0.3 (same as fit.mjs)
        dist = 0.35 * np.abs(r['hist'] - s['hist']).sum() + 0.15 * np.abs(r['sathist'] - s['sathist']).sum()
        print(f'\n== {key}  colour-distribution distance {dist:.3f}   (0 = same, 1 = disjoint)')
        print(f'{"":10s}{"reference":>26s}{"render":>26s}')
        for b in ('dark', 'mid', 'light'):
            fr = '%4.0f° %.2f %.2f' % r[b]
            fs = '%4.0f° %.2f %.2f' % s[b]
            print(f'{b + " h/s/v":10s}{fr:>26s}{fs:>26s}   Δh {s[b][0] - r[b][0]:+4.0f} Δs {s[b][1] - r[b][1]:+.2f} Δv {s[b][2] - r[b][2]:+.2f}')
        for name, kk in (('val p5', 'p5'), ('val p50', 'p50'), ('val p95', 'p95'), ('edge x', 'gx'), ('edge y', 'gy'), ('mottle', 'mottle'), ('blade noise', 'blade')):
            print(f'{name:12s}{r[kk]:24.3f}{s[kk]:26.3f}   Δ {s[kk] - r[kk]:+.3f}')
        print(f'{"x/y ratio":10s}{r["gx"] / r["gy"]:26.2f}{s["gx"] / s["gy"]:26.2f}')
        print('ramp ref  ', ' '.join(hexc(c) for c in r['ramp']))
        print('ramp ours ', ' '.join(hexc(c) for c in s['ramp']))
        a, b = panel(ri, r), panel(si, s)
        H = max(a.height, b.height)
        out = Image.new('RGB', (a.width + b.width + 8, H), (24, 24, 24))
        out.paste(a, (0, 0))
        out.paste(b, (a.width + 8, 0))
        out.save(os.path.join(shotdir, f'compare-{key}.png'))
        rows.append((key, dist))
    if rows:
        print('\nsummary distance', '  '.join(f'{k} {d:.3f}' for k, d in rows), f'  mean {np.mean([d for _, d in rows]):.3f}')


def export():
    # reference histograms for the in-browser fitter (scripts/fit.mjs)
    import json
    out = {}
    for key, (f, rbox, sbox) in REFS.items():
        st = stats(load(os.path.join(REFDIR, f), rbox))
        out[key] = dict(hist=[round(float(x), 6) for x in st['hist'].ravel()], sat=[round(float(x), 6) for x in st['sathist']], box=sbox,
                        p5=st['p5'], p50=st['p50'], p95=st['p95'], mottle=st['mottle'])
    json.dump(out, open(os.path.join(HERE, 'refstats.json'), 'w'))
    print('wrote scripts/refstats.json')


if __name__ == '__main__':
    if sys.argv[1:] == ['--export']:
        export()
    elif sys.argv[1:] == ['--ramp']:
        allpx = []
        for key, (f, rbox, _) in REFS.items():
            st = stats(load(os.path.join(REFDIR, f), rbox))
            print(key, ' '.join(hexc(c) for c in st['ramp']), f' val {st["p5"]:.2f}-{st["p95"]:.2f}')
    else:
        compare(sys.argv[1])
