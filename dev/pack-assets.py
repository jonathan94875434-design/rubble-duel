#!/usr/bin/env python3
"""把 Poly Haven（polyhaven.com，CC0）的照片材質與天空壓成遊戲用的小檔案。平常不用跑；要換素材時才跑一次：
  python3 dev/pack-assets.py <放原始檔的資料夾> [sky | tex | 只重做某幾層，例如 wall brick]
原始檔：<素材>_d.jpg 顏色、_n.jpg 法線（GL）、_a.jpg AO/粗糙/金屬、_h.jpg 高度（都是 1K），<天空>.hdr（2K）。
輸出：
  assets/tex/<層>-c.webp  1024² 顏色
  assets/tex/<層>-g.webp  2048² 灰階，四格：左上 法線x、右上 法線y、左下 粗糙度、右下 高度（灰階壓縮不會糊掉法線）
  assets/sky/<天氣>.webp  2048×512 天空上半球，亮度用 (c/(c+K))^(1/2.2) 壓進 0..1
"""
import os, sys, subprocess, tempfile, json
import numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
S = 1024
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
LUM = np.array([.2126, .7152, .0722])
img = lambda p, m='RGB': np.asarray(Image.open(os.path.join(SRC, p)).convert(m).resize((S, S), Image.LANCZOS), np.float32) / 255

def webp(a, path, q, gray=False):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as t: Image.fromarray(a, 'L' if gray else 'RGB').convert('RGB').save(t.name)
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-sharp_yuv', '-q', str(q), t.name, '-o', path], check=True); os.unlink(t.name)

# 層名: (素材, 目標亮度, 飽和度倍率, 染色, AO 烤進顏色的比例[, 把大塊深淺壓平多少])
MATS = {
  'asphalt': ('asphalt_02', .105, .7, (1.02, 1, .98), .5),
  'dirt': ('gravelly_sand', .17, .8, (.96, 1, 1.02), .6),
  'concrete': ('concrete_wall_008', .30, .7, (1.0, 1, 1.02), .5),
  'brick': ('brick_wall_006', .19, .86, (1.0, 1, 1), .7),
  'wood': ('weathered_brown_planks', .17, .62, (1.02, 1, .96), .6),
  'metal': ('metal_plate_02', .13, .9, (1, 1, 1.03), .5),
  'wall': ('concrete_wall_006', .16, .45, (.99, 1, 1.01), .5, .5),
  'cont': ('container_side', .62, 0, (1, 1, 1), .8),
  'conttop': ('rusty_metal_02', .42, .8, (1, 1, 1), .5),
  'sandstone': ('sandstone_blocks_05', .40, 1.0, (1.04, 1, .86), .7),
  'sand': ('sand_01', .40, .95, (1.05, 1, .90), .5),
  'plaster': ('concrete_wall_007', .50, .8, (1.02, 1, .96), .5),
  'rock': ('rock_face_03', .20, .62, (.96, 1, 1.03), .7),
  'grass': ('leafy_grass', .10, .9, (.82, 1.05, .70), .5),
  'tile': ('large_grey_tiles', .26, .9, (1.02, 1, .97), .6),
  'sheet': ('rusty_corrugated_iron', .13, .85, (1, 1, 1), .6),
  'cliff': ('aerial_rocks_02', .16, .75, (1, 1, 1), .5),
  'meadow': ('aerial_grass_rock', .11, .75, (.92, 1.02, .95), .5),
}
os.makedirs(ROOT + '/tex', exist_ok=True); os.makedirs(ROOT + '/sky', exist_ok=True)

def grade(c, lum, sat, tint):
    y = (c @ LUM)[..., None]; c = (y + (c - y) * sat) * np.array(tint); return np.clip(c * lum / float((c @ LUM).mean()), 0, .95)
def save(k, c, nx, ny, r, h):
    webp(srgb(c), f'{ROOT}/tex/{k}-c.webp', 82)
    lo, hi = np.percentile(h, .5), np.percentile(h, 99.5); h = np.clip((h - lo) / max(1e-4, hi - lo), 0, 1)
    webp(np.vstack([np.hstack([nx, ny]), np.hstack([r, h])]), f'{ROOT}/tex/{k}-g.webp', 78, True)
    print(k, 'c', os.path.getsize(f'{ROOT}/tex/{k}-c.webp') // 1024, 'KB  g', os.path.getsize(f'{ROOT}/tex/{k}-g.webp') // 1024, 'KB')

def pack_all():
    only = [a for a in sys.argv[2:] if a in MATS]
    for k, (src, lum, sat, tint, ao, *flat) in MATS.items():
        if only and k not in only: continue
        c, n, a, h = lin(img(src + '_d.jpg')), img(src + '_n.jpg'), img(src + '_a.jpg'), img(src + '_h.jpg', 'L')
        if flat:
            b = np.asarray(Image.fromarray((np.tile(c, (3, 3, 1)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)), np.float32)[S:2 * S, S:2 * S] / 255; c = c * (b.mean((0, 1)) / np.clip(b, .01, None)) ** flat[0]
        save(k, grade(c * (1 - ao + ao * a[..., :1]), lum, sat, tint), n[..., 0], n[..., 1], a[..., 1], h)
    if not only or 'sandbag' in only: sandbag()

def sandbag():
    """沙包沒有現成的照片：用麻布照片包在一個個枕頭形狀上"""
    rng = np.random.default_rng(7); R = 7
    t = lambda p, m='RGB': np.tile(np.asarray(Image.open(os.path.join(SRC, p)).convert(m).resize((S // R + 1, S // R + 1), Image.LANCZOS), np.float32) / 255, (R, R) + ((1,) if m == 'RGB' else ()))[:S, :S]
    cl, hn = lin(t('hessian_230_d.jpg')), t('hessian_230_h.jpg', 'L')
    y, x = np.mgrid[0:S, 0:S] / S; nx, ny = 4, 10                                     # 一袋 50 × 20 公分
    def noise(f, seed):
        g = np.random.default_rng(seed).random((f, f)); im = Image.fromarray(np.tile(g, (3, 3)).astype(np.float32)).resize((3 * S, 3 * S), Image.BICUBIC); return np.asarray(im)[S:2 * S, S:2 * S]
    y2 = y + (noise(5, 1) - .5) * .02; row = np.floor(y2 * ny).astype(int); px = x * nx + (row % 2) * .5 + (noise(6, 2) - .5) * .06; col = np.floor(px).astype(int)
    fx, fy = (px - col - .5) * 2, (y2 * ny - row - .5) * 2; idr = rng.random((ny, nx + 1))[row % ny, col % nx]
    d = np.abs(fx) ** 3.4 + np.abs(fy) ** 2.4; pillow = np.sqrt(np.clip(1.06 - d, 0, 1)); fold = noise(18, 3) * .5 + noise(40, 4) * .3
    H = pillow * (.82 + .12 * idr) + fold * .10 * pillow + hn * .03
    m = 1.0 / S * 2; k = .07; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k / (2 * m); gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k / (2 * m); L = np.sqrt(gx ** 2 + gy ** 2 + 1)
    c = cl * (.7 + .5 * idr)[..., None] * (.18 + .82 * np.clip(pillow * 1.25, 0, 1))[..., None] * (.75 + .4 * noise(7, 5))[..., None]
    save('sandbag', grade(c, .20, .8, (1, 1, .97)), -gx / L * .5 + .5, gy / L * .5 + .5, np.full((S, S), .95), H)

# 天氣: (天空, 轉成線性後乘上的倍率)。太陽本體另外用著色器畫，這裡把超亮的部分壓掉
SKIES = {
  'dusk': 'belfast_sunset_puresky', 'golden': 'evening_road_01_puresky', 'noon': 'kloofendal_48d_partly_cloudy_puresky', 'desert': 'kloofendal_43d_clear_puresky',
  'overcast': 'overcast_soil_puresky', 'blue': 'citrus_orchard_road_puresky', 'morning': 'autumn_field_puresky', 'sunset': 'kloppenheim_06_puresky', 'night': 'kloppenheim_02_puresky',
}
def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); s = b[i:j].split(); H, W = int(s[1]), int(s[3]); d = np.frombuffer(b, np.uint8, offset=j + 1); out = np.zeros((H, W, 4), np.uint8); k = 0
    for y in range(H):
        k += 4
        for c in range(4):
            x = 0; row = out[y, :, c]
            while x < W:
                n = int(d[k]); k += 1
                if n > 128: n -= 128; row[x:x + n] = d[k]; k += 1
                else: row[x:x + n] = d[k:k + n]; k += n
                x += n
    e = out[..., 3].astype(np.int32); return (out[..., :3] * np.where(e > 0, np.ldexp(1.0, e - 136), 0.0)[..., None]).astype(np.float32)
def skies():
    info = {}; rng = np.random.default_rng(1)
    for k, src in SKIES.items():
        a = read_hdr(os.path.join(SRC, src + '.hdr')); H, W, _ = a.shape; Y = a @ LUM; yy, xx = np.unravel_index(np.argmax(Y), Y.shape); top = a[:H // 2]
        w = np.cos((.5 - (np.arange(H // 2) + .5) / H) * np.pi)[:, None]; w = np.sin((np.arange(H // 2) + .5) / H * np.pi)[:, None] * np.ones((1, W))
        cl = np.minimum(top, 12 * np.median(Y[:H // 2])); mean = (cl * w[..., None]).sum((0, 1)) / w.sum(); g = 1 / float(mean @ LUM)      # 正規化成「平均亮度 1」
        c = np.clip(top * g, 0, None); K = 1.0; e = (c / (c + K)) ** (1 / 2.2) + (rng.random(c.shape) - .5) / 255
        webp(e, f'{ROOT}/sky/{k}.webp', 88)
        info[k] = {'u': round((xx + .5) / W, 4), 'el': round(90 - (yy + .5) / H * 180, 1), 'mean': (mean * g).round(3).tolist(), 'zen': (top[:H // 14].mean((0, 1)) * g).round(3).tolist(),
                   'hor': (top[int(H * .46):].mean(0) * g)[[int((xx + W * q)) % W for q in (0, .25, .5, .75)]].round(3).tolist()}
        print(k, os.path.getsize(f'{ROOT}/sky/{k}.webp') // 1024, 'KB', json.dumps(info[k]))
if 'sky' not in sys.argv: pack_all()
if len(sys.argv) < 3 or 'sky' in sys.argv: skies()
