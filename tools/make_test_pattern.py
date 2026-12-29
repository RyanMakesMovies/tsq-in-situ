"""Makes the forced-perspective test clip (needs Pillow + ffmpeg).
Usage: python make_test_pattern.py out.mp4

A box is projected from the sweet spot onto both panels, so it only looks like
a solid, square-cornered box when the viewer stands on that spot."""
import math, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

W, H, LW = 1992, 572, 1176          # combined frame; left panel is 1176 wide
FPS, SECS = 60, 15
EYE = (111.4, 5.5, 73.5)            # must match the sweet spot in app.js (feet)
LEFT_FT, RIGHT_FT, Y0, Y1 = 62, 43, 30, 60

def project(p):
    """3D point -> combined-frame pixel, along the ray from EYE."""
    ex, ey, ez = EYE
    tx = ex / (ex - p[0]) if p[0] < ex else 9
    tz = ez / (ez - p[2]) if p[2] < ez else 9
    t = max(tx, tz)
    x, y, z = (e + t * (q - e) for e, q in zip(EYE, p))
    v = (Y1 - y) / (Y1 - Y0) * H
    if tz >= tx:
        return 0, (x + LEFT_FT) / LEFT_FT * LW, v
    return 1, LW + (-z) / RIGHT_FT * (W - LW), v

def line3(layers, a, b, col, w, n=48):
    prev = None
    for i in range(n + 1):
        k = i / n
        q = project([a[j] + (b[j] - a[j]) * k for j in range(3)])
        if prev:
            for side in {prev[0], q[0]}:
                if prev[0] == q[0]:
                    layers.line([prev[1], prev[2], q[1], q[2]], fill=col, width=w)
        prev = q

def font(s):
    for f in ("arialbd.ttf", "DejaVuSans-Bold.ttf", "Arial Bold.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()

F1, F2 = font(30), font(20)

# Static background: a flat grid behind the corner, square-on to the sweet spot.
# It only reads as straight and evenly spaced from that spot.
bg = Image.new("RGB", (W, H), (10, 16, 52))
d = ImageDraw.Draw(bg)
R = math.hypot(EYE[0], EYE[2])
fx, fz = -EYE[0] / R, -EYE[2] / R
back = lambda s, y: (fx * 40 - fz * s, y, fz * 40 + fx * s)
for k in range(-12, 13):
    line3(d, back(k * 8, 0), back(k * 8, 120), (52, 78, 170), 2, 160)
for k in range(0, 15):
    line3(d, back(-96, k * 8), back(96, k * 8), (52, 78, 170), 2, 160)
for x0, x1, name, px in ((0, LW, "LEFT / 01", "2352 x 1142"), (LW, W, "RIGHT / 02", "1630 x 1142")):
    d.rectangle([x0 + 3, 3, x1 - 4, H - 4], outline=(255, 255, 255), width=5)
    d.text((x0 + 26, 22), name, font=F1, fill="white")
    d.text((x0 + 26, 58), px, font=F2, fill=(170, 190, 255))

ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
    "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv",
    "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", "-colorspace", "bt709",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-g", "30", "-movflags", "+faststart",
    sys.argv[1]], stdin=subprocess.PIPE)

N = FPS * SECS
COLS = [(255, 92, 56), (255, 176, 32), (255, 92, 56), (255, 176, 32), (255, 222, 120)]
for f in range(N):
    u = f / N
    im = bg.copy(); d = ImageDraw.Draw(im)
    # Sync sweep: crosses both panels continuously, three times a loop.
    sx = (u * 3 % 1) * W
    d.rectangle([sx - 5, H - 50, sx + 5, H - 10], fill=(80, 255, 190))
    # Box turning in front of and behind the corner.
    a, r, cy = u * 2 * math.pi, 9, 45 + 1.5 * math.sin(u * 4 * math.pi)
    cx, cz, h = 2, 1, 7
    c = [(cx + r * math.cos(a + i * math.pi / 2), cz + r * math.sin(a + i * math.pi / 2)) for i in range(4)]
    v = [(x, cy + h, z) for x, z in c] + [(x, cy - h, z) for x, z in c]
    faces = [(i, i + 1 & 3, (i + 1 & 3) + 4, i + 4) for i in range(4)] + [(4, 5, 6, 7)]
    dist = lambda q: sum((sum(v[i][j] for i in q) / 4 - EYE[j]) ** 2 for j in range(3))
    for q in sorted(faces, key=dist, reverse=True):
        i = faces.index(q)
        # Outline is subdivided so it bends correctly at the corner.
        poly = []
        for m in range(4):
            A, B = v[q[m]], v[q[(m + 1) % 4]]
            for s in range(24):
                _, X, Y = project([A[j] + (B[j] - A[j]) * s / 24 for j in range(3)])
                poly.append((X, Y))
        d.polygon(poly, fill=COLS[i], outline=(30, 10, 20), width=3)
    t = f"{f // FPS:02d}:{f % FPS:02d}"
    for x1 in (LW, W):
        d.text((x1 - 26, 22), t, font=F1, fill="white", anchor="ra")
    ff.stdin.write(im.tobytes())
ff.stdin.close(); sys.exit(ff.wait())
