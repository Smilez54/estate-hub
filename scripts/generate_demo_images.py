"""Regenerate the illustrated demo images (exteriors, interiors, welcome backdrop)."""

import random
import subprocess
from pathlib import Path

W, H = 1600, 1100
# Writes straight into the folders the app uses. Needs rsvg-convert and ImageMagick.
OUT = Path(__file__).resolve().parent.parent / "backend" / "listings" / "demo_images"
OUT.mkdir(exist_ok=True)

SKIES = {
    "morning": ("#7cc4f5", "#cfeafe", "#fff6d8", "#ffe9a8"),
    "golden": ("#f6b26b", "#fbd38d", "#fde8c8", "#ffd27a"),
    "dusk": ("#2b2d6e", "#7b4f9c", "#f08a5d", "#ffd3a1"),
    "noon": ("#4fa9ec", "#9fd3f7", "#e3f3ff", "#fff3c4"),
}


def defs(sky):
    a, b, c, sun = SKIES[sky]
    return f"""
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="{a}"/><stop offset="0.6" stop-color="{b}"/><stop offset="1" stop-color="{c}"/>
  </linearGradient>
  <radialGradient id="sun"><stop offset="0" stop-color="{sun}"/><stop offset="1" stop-color="{sun}" stop-opacity="0"/></radialGradient>
  <linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cb860"/><stop offset="1" stop-color="#4d8a3a"/></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="0.5" stop-color="#7fb8dd"/><stop offset="1" stop-color="#4a7fa6"/></linearGradient>
  <linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a3"/><stop offset="1" stop-color="#f7b955"/></linearGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.18"/></linearGradient>
  <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa1a8"/><stop offset="1" stop-color="#6b7178"/></linearGradient>
  <filter id="blur"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="drop"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-opacity="0.25"/></filter>
</defs>"""


def sky_layer(sky, sun_xy=(1250, 260)):
    sx, sy = sun_xy
    rnd = random.Random(sky)
    clouds = "".join(
        f'<ellipse cx="{rnd.randint(80, 1500)}" cy="{rnd.randint(90, 330)}" rx="{rnd.randint(90, 180)}" '
        f'ry="{rnd.randint(22, 40)}" fill="#fff" opacity="{0.55 if sky != "dusk" else 0.25}" filter="url(#blur)"/>'
        for _ in range(6)
    )
    return (
        f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
        f'<circle cx="{sx}" cy="{sy}" r="260" fill="url(#sun)" opacity="0.9"/>'
        f'<circle cx="{sx}" cy="{sy}" r="70" fill="{SKIES[sky][3]}" opacity="0.95"/>' + clouds
    )


def hills(color="#9cc98a", y=760):
    return (
        f'<path d="M0 {y} C 300 {y - 90}, 600 {y - 40}, 900 {y - 80} S 1400 {y - 30}, {W} {y - 70} V {H} H 0Z" '
        f'fill="{color}" opacity="0.7"/>'
    )


def ground(y=860, driveway=True):
    s = f'<rect y="{y}" width="{W}" height="{H - y}" fill="url(#lawn)"/>'
    if driveway:
        s += f'<path d="M 980 {y} L 1180 {y} L 1380 {H} L 900 {H}Z" fill="url(#road)" opacity="0.9"/>'
    s += f'<rect y="{H - 60}" width="{W}" height="60" fill="#6b7178"/>'
    s += "".join(f'<rect x="{x}" y="{H - 34}" width="70" height="8" rx="4" fill="#f5f5f4"/>' for x in range(40, W, 160))
    return s


def palm(x, base, h=420, lean=1, scale=1.0):
    top_x, top_y = x + 60 * lean * scale, base - h * scale
    trunk = (
        f'<path d="M {x - 10 * scale} {base} Q {x + 30 * lean * scale} {base - h * 0.55 * scale} {top_x} {top_y} '
        f'L {top_x + 14 * scale} {top_y + 6} Q {x + 46 * lean * scale} {base - h * 0.5 * scale} {x + 12 * scale} {base} Z" fill="#8a5a3b"/>'
    )
    fronds = ""
    for ang, length in [(-160, 190), (-120, 210), (-60, 210), (-20, 190), (-90, 150), (150, 150), (30, 150)]:
        import math

        r = math.radians(ang)
        ex, ey = top_x + math.cos(r) * length * scale, top_y + math.sin(r) * length * scale + 40 * scale
        cx, cy = top_x + math.cos(r) * length * 0.5 * scale, top_y + math.sin(r) * length * 0.5 * scale - 40 * scale
        fronds += (
            f'<path d="M {top_x} {top_y} Q {cx} {cy} {ex} {ey} Q {cx + 10} {cy + 30} {top_x} {top_y + 8}Z" '
            f'fill="#2f7d3a" opacity="0.95"/>'
        )
    return trunk + fronds


def bush(x, y, r=60, color="#3f8f46"):
    return (
        f'<g filter="url(#drop)"><circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/>'
        f'<circle cx="{x - r * 0.8}" cy="{y + r * 0.2}" r="{r * 0.7}" fill="{color}"/>'
        f'<circle cx="{x + r * 0.8}" cy="{y + r * 0.25}" r="{r * 0.65}" fill="{color}"/>'
        f'<circle cx="{x - r * 0.2}" cy="{y - r * 0.3}" r="{r * 0.5}" fill="#5aa75f" opacity="0.6"/></g>'
    )


def window(x, y, w, h, lit=False, frame="#ffffff"):
    fill = "url(#lit)" if lit else "url(#glass)"
    return (
        f'<rect x="{x - 6}" y="{y - 6}" width="{w + 12}" height="{h + 12}" rx="4" fill="{frame}"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>'
        f'<path d="M {x} {y + h} L {x + w * 0.55} {y}" stroke="#fff" stroke-opacity="0.35" stroke-width="10"/>'
        f'<rect x="{x + w / 2 - 3}" y="{y}" width="6" height="{h}" fill="{frame}"/>'
    )


def door(x, y, w=110, h=200, color="#6b3f22"):
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{color}"/>'
        f'<rect x="{x + 14}" y="{y + 16}" width="{w - 28}" height="{h * 0.42}" rx="4" fill="#000" opacity="0.12"/>'
        f'<circle cx="{x + w - 22}" cy="{y + h * 0.55}" r="6" fill="#e9c46a"/>'
    )


# ---------- Exterior scenes ----------

def detached_house():
    b = ""
    b += '<g filter="url(#drop)">'
    b += '<rect x="420" y="430" width="680" height="430" fill="#f4efe6"/>'  # main body
    b += '<rect x="420" y="430" width="680" height="430" fill="url(#shade)"/>'
    b += '<polygon points="380,445 760,230 1140,445" fill="#b5523b"/>'  # roof
    b += '<polygon points="380,445 760,230 760,260 420,450" fill="#000" opacity="0.08"/>'
    b += '<rect x="1100" y="560" width="300" height="300" fill="#e9e1d3"/>'  # garage wing
    b += '<polygon points="1080,575 1250,470 1420,575" fill="#a3472f"/>'
    b += '<rect x="1140" y="660" width="220" height="200" fill="#d6cdbd"/>'
    b += "".join(f'<rect x="1140" y="{y}" width="220" height="4" fill="#bfb5a3"/>' for y in range(680, 860, 28))
    b += "</g>"
    b += window(480, 480, 150, 120) + window(890, 480, 150, 120)
    b += window(480, 660, 150, 130, lit=True) + window(890, 660, 150, 130, lit=True)
    b += '<rect x="690" y="600" width="140" height="18" fill="#b5523b"/>' + door(705, 660)
    b += '<rect x="660" y="845" width="200" height="16" fill="#cfc6b5"/>'
    b += bush(470, 850, 55) + bush(1010, 850, 50)
    return b


def apartment_tower():
    b = ""
    for x, h, c in [(120, 360, "#c9d3dc"), (260, 260, "#b8c4cf"), (1320, 330, "#c2ccd6"), (1460, 240, "#b0bcc8")]:
        b += f'<rect x="{x}" y="{860 - h}" width="130" height="{h}" fill="{c}" opacity="0.8"/>'
    b += '<g filter="url(#drop)">'
    b += '<rect x="520" y="150" width="560" height="710" fill="#eef1f4"/>'
    b += '<rect x="520" y="150" width="560" height="710" fill="url(#shade)"/>'
    b += '<rect x="500" y="130" width="600" height="30" fill="#2f3e4e"/>'
    b += "</g>"
    rnd = random.Random(3)
    for row in range(8):
        y = 190 + row * 80
        for col in range(4):
            x = 555 + col * 130
            b += f'<rect x="{x}" y="{y}" width="100" height="56" fill="{"url(#lit)" if rnd.random() < 0.25 else "url(#glass)"}"/>'
        b += f'<rect x="540" y="{y + 56}" width="520" height="10" fill="#cbd5df"/>'
        b += f'<rect x="540" y="{y + 40}" width="520" height="3" fill="#94a3b8"/>'
    b += '<rect x="720" y="770" width="160" height="90" fill="url(#glass)"/><rect x="700" y="752" width="200" height="18" fill="#0f766e"/>'
    b += palm(430, 860, 360, lean=-1) + palm(1170, 860, 400, lean=1)
    return b


def terrace_row():
    b = ""
    colors = ["#f1e3cf", "#e6eef2", "#f4dcd2"]
    roofs = ["#7a4a3a", "#4b5d6b", "#8a4f3c"]
    for i in range(3):
        x = 250 + i * 380
        b += f'<g filter="url(#drop)"><rect x="{x}" y="420" width="380" height="440" fill="{colors[i]}"/>'
        b += f'<rect x="{x}" y="420" width="380" height="440" fill="url(#shade)" opacity="0.6"/>'
        b += f'<polygon points="{x - 15},430 {x + 190},300 {x + 395},430" fill="{roofs[i]}"/></g>'
        b += window(x + 45, 470, 120, 110) + window(x + 215, 470, 120, 110, lit=(i == 1))
        b += window(x + 215, 650, 120, 120, lit=(i != 1)) + door(x + 55, 660, 100, 200, ["#0f766e", "#7c2d12", "#1e3a8a"][i])
        b += f'<rect x="{x + 30}" y="640" width="140" height="14" fill="{roofs[i]}"/>'
    b += "".join(bush(x, 860, 40, "#3c8a43") for x in (230, 640, 1020, 1390))
    return b


def modern_duplex():
    b = ""
    b += '<g filter="url(#drop)">'
    b += '<rect x="360" y="520" width="920" height="340" fill="#f5f5f4"/>'  # ground floor
    b += '<rect x="520" y="290" width="760" height="240" fill="#e7e5e4"/>'  # upper floor
    b += '<rect x="500" y="270" width="800" height="26" fill="#292524"/>'
    b += '<rect x="340" y="500" width="960" height="26" fill="#292524"/>'
    b += '<rect x="1060" y="300" width="220" height="560" fill="#57534e"/>'  # stone column
    b += "".join(f'<rect x="1060" y="{y}" width="220" height="3" fill="#44403c"/>' for y in range(330, 860, 40))
    b += "</g>"
    b += '<rect x="560" y="330" width="460" height="170" fill="url(#glass)"/>'
    b += "".join(f'<rect x="{x}" y="330" width="6" height="170" fill="#292524"/>' for x in (710, 860))
    b += '<rect x="400" y="580" width="520" height="280" fill="url(#lit)"/>'
    b += "".join(f'<rect x="{x}" y="580" width="6" height="280" fill="#292524"/>' for x in (530, 660, 790))
    b += '<rect x="520" y="470" width="760" height="10" fill="#a8a29e"/>'  # balcony
    b += '<rect x="520" y="440" width="500" height="4" fill="#78716c"/>'
    b += door(950, 660, 90, 200, "#292524")
    b += '<rect x="80" y="700" width="230" height="160" fill="#e7e5e4"/><rect x="70" y="690" width="250" height="16" fill="#292524"/>'  # BQ
    b += window(120, 740, 70, 60) + door(220, 760, 60, 100, "#57534e")
    b += palm(1400, 870, 420) + bush(360, 860, 45)
    b += '<rect x="360" y="880" width="560" height="30" fill="#7dd3fc" opacity="0.9"/>'  # pool edge
    return b


def mini_flat():
    b = ""
    b += '<g filter="url(#drop)">'
    b += '<rect x="380" y="520" width="840" height="340" fill="#f3e8d6"/>'
    b += '<rect x="380" y="520" width="840" height="340" fill="url(#shade)" opacity="0.7"/>'
    b += '<polygon points="340,530 800,380 1260,530" fill="#3f6b5c"/>'
    b += "</g>"
    for i, x in enumerate((420, 830)):
        b += window(x + 30, 590, 120, 100, lit=(i == 0)) + door(x + 200, 650, 100, 210, "#0f766e")
        b += f'<rect x="{x}" y="850" width="360" height="14" fill="#d6cbb7"/>'
    b += '<rect x="790" y="530" width="20" height="330" fill="#e2d6c2"/>'
    b += '<rect x="240" y="760" width="12" height="110" fill="#6b7280"/><rect x="200" y="740" width="90" height="30" rx="4" fill="#fafafa"/>'
    b += bush(1300, 850, 55) + palm(250, 870, 330, lean=1, scale=0.9)
    return b


def land_plot():
    b = hills("#9dc48a", 740)
    b += '<path d="M 0 800 L 1600 760 L 1600 1040 L 0 1040Z" fill="#8bbf6a"/>'
    rnd = random.Random(9)
    b += "".join(
        f'<path d="M {x} {y} l -6 -18 M {x} {y} l 0 -22 M {x} {y} l 7 -17" stroke="#5f9a45" stroke-width="3"/>'
        for x, y in ((rnd.randint(0, 1600), rnd.randint(820, 1020)) for _ in range(220))
    )
    # fence posts and wire marking the plot
    posts = [(260, 830), (1360, 800), (1500, 1000), (120, 1030)]
    for i in range(4):
        (x1, y1), (x2, y2) = posts[i], posts[(i + 1) % 4]
        b += f'<line x1="{x1}" y1="{y1 - 50}" x2="{x2}" y2="{y2 - 50}" stroke="#e5e7eb" stroke-width="4"/>'
        b += f'<line x1="{x1}" y1="{y1 - 25}" x2="{x2}" y2="{y2 - 25}" stroke="#e5e7eb" stroke-width="4"/>'
    for x, y in posts:
        b += f'<rect x="{x - 8}" y="{y - 80}" width="16" height="90" fill="#78716c"/><rect x="{x - 8}" y="{y - 80}" width="16" height="14" fill="#ef4444"/>'
    b += palm(1450, 780, 380, lean=-1) + palm(150, 790, 300, lean=1, scale=0.85) + bush(1250, 780, 50)
    b += '<g filter="url(#drop)"><rect x="736" y="690" width="14" height="190" fill="#57534e"/>'
    b += '<rect x="610" y="600" width="270" height="120" rx="8" fill="#0f766e"/></g>'
    b += '<text x="745" y="672" text-anchor="middle" font-family="DejaVu Sans, Arial" font-size="46" font-weight="700" fill="#fff">FOR SALE</text>'
    b += '<text x="745" y="706" text-anchor="middle" font-family="DejaVu Sans, Arial" font-size="24" fill="#ccfbf1">600 sqm · C of O</text>'
    return b


# ---------- Interiors ----------

def interior(kind):
    b = '<rect width="1600" height="1100" fill="#efe8dd"/>'
    b += '<rect y="760" width="1600" height="340" fill="#b88a5a"/>'
    b += "".join(f'<rect x="{x}" y="760" width="4" height="340" fill="#a47748"/>' for x in range(0, 1600, 160))
    b += '<rect y="750" width="1600" height="14" fill="#fff"/>'
    # big window with daylight
    b += '<rect x="980" y="140" width="480" height="520" fill="#fff"/><rect x="1000" y="160" width="440" height="480" fill="url(#sky)"/>'
    b += '<rect x="1215" y="160" width="10" height="480" fill="#fff"/><rect x="1000" y="395" width="440" height="10" fill="#fff"/>'
    b += '<polygon points="1000,640 1440,640 1300,1100 700,1100" fill="#fff" opacity="0.18"/>'
    if kind == "living":
        b += '<rect x="230" y="210" width="300" height="200" fill="#0f766e"/><rect x="250" y="230" width="260" height="160" fill="#5eead4" opacity="0.5"/>'
        b += '<circle cx="380" cy="310" r="50" fill="#fde68a" opacity="0.8"/>'
        b += '<g filter="url(#drop)"><rect x="140" y="560" width="720" height="200" rx="40" fill="#475569"/>'
        b += '<rect x="170" y="490" width="660" height="130" rx="40" fill="#64748b"/>'
        b += '<rect x="200" y="600" width="290" height="80" rx="20" fill="#7c8ba1"/><rect x="510" y="600" width="290" height="80" rx="20" fill="#7c8ba1"/></g>'
        b += '<rect x="260" y="540" width="110" height="90" rx="18" fill="#f59e0b"/><rect x="640" y="540" width="110" height="90" rx="18" fill="#0f766e"/>'
        b += '<ellipse cx="560" cy="920" rx="380" ry="70" fill="#e7dccb"/>'
        b += '<g filter="url(#drop)"><rect x="420" y="820" width="300" height="30" rx="10" fill="#57534e"/></g>'
        b += '<rect x="900" y="560" width="14" height="200" fill="#57534e"/><ellipse cx="907" cy="540" rx="60" ry="40" fill="#fde68a"/>'
    elif kind == "bedroom":
        b += '<rect x="170" y="200" width="250" height="320" fill="#d6c7b1"/><rect x="460" y="200" width="250" height="320" fill="#c7b59c"/>'
        b += '<g filter="url(#drop)"><rect x="120" y="440" width="760" height="210" rx="16" fill="#78716c"/>'
        b += '<rect x="140" y="580" width="720" height="190" rx="20" fill="#f5f5f4"/>'
        b += '<rect x="140" y="660" width="720" height="110" rx="20" fill="#0f766e"/></g>'
        b += '<rect x="190" y="520" width="220" height="90" rx="30" fill="#fff"/><rect x="590" y="520" width="220" height="90" rx="30" fill="#fff"/>'
        b += '<rect x="900" y="620" width="120" height="140" rx="8" fill="#a8a29e"/><ellipse cx="960" cy="560" rx="50" ry="50" fill="#fde68a" opacity="0.9"/><rect x="954" y="580" width="12" height="40" fill="#57534e"/>'
    else:  # kitchen
        b += '<g filter="url(#drop)"><rect x="80" y="160" width="800" height="200" fill="#f5f5f4"/>'
        b += "".join(f'<rect x="{x}" y="170" width="190" height="180" rx="6" fill="#e7e5e4"/>' for x in (95, 295, 495, 695))
        b += '<rect x="80" y="500" width="860" height="260" fill="#0f766e"/>'
        b += "".join(f'<rect x="{x}" y="530" width="190" height="210" rx="6" fill="#0d9488"/>' for x in (100, 310, 520, 730))
        b += '<rect x="60" y="470" width="900" height="36" fill="#e7e5e4"/></g>'
        b += '<rect x="80" y="360" width="860" height="110" fill="#fafaf9"/>'
        b += "".join(f'<rect x="{x}" y="360" width="2" height="110" fill="#e7e5e4"/>' for x in range(80, 940, 40))
        b += '<g filter="url(#drop)"><rect x="400" y="800" width="520" height="40" fill="#e7e5e4"/><rect x="420" y="840" width="480" height="160" fill="#57534e"/></g>'
        b += "".join(f'<circle cx="{x}" cy="760" r="34" fill="#f59e0b"/><rect x="{x - 4}" y="780" width="8" height="200" fill="#292524"/>' for x in (500, 660, 820))
        b += '<ellipse cx="300" cy="455" rx="70" ry="20" fill="#a8a29e"/><rect x="560" y="400" width="80" height="70" rx="8" fill="#292524"/>'
    return b


def welcome_backdrop():
    w, h = 2400, 1400
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
    s += """<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1f3a"/>
    <stop offset="0.55" stop-color="#3b2f6b"/><stop offset="0.8" stop-color="#d9735a"/><stop offset="1" stop-color="#f6b27a"/></linearGradient>
    <linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a5c"/><stop offset="1" stop-color="#0b1426"/></linearGradient>
    <filter id="g"><feGaussianBlur stdDeviation="3"/></filter></defs>"""
    s += f'<rect width="{w}" height="{h}" fill="url(#s)"/>'
    rnd = random.Random(42)
    s += "".join(f'<circle cx="{rnd.randint(0, w)}" cy="{rnd.randint(0, 500)}" r="{rnd.choice([1, 1.5, 2])}" fill="#fff" opacity="{rnd.uniform(0.3, 0.9):.2f}"/>' for _ in range(160))
    horizon = 1000
    x = 0
    while x < w:
        bw = rnd.randint(70, 190)
        bh = rnd.randint(180, 620) if 500 < x < 1900 else rnd.randint(120, 360)
        shade = rnd.choice(["#141c33", "#18213b", "#1d2744", "#111a2e"])
        s += f'<rect x="{x}" y="{horizon - bh}" width="{bw}" height="{bh}" fill="{shade}"/>'
        for wy in range(horizon - bh + 24, horizon - 20, 34):
            for wx in range(x + 14, x + bw - 18, 28):
                if rnd.random() < 0.35:
                    s += f'<rect x="{wx}" y="{wy}" width="12" height="16" fill="#ffd58a" opacity="{rnd.uniform(0.5, 1):.2f}"/>'
        x += bw + rnd.randint(0, 12)
    s += f'<rect y="{horizon}" width="{w}" height="{h - horizon}" fill="url(#w)"/>'
    s += "".join(
        f'<rect x="{rnd.randint(0, w)}" y="{rnd.randint(horizon + 10, h)}" width="{rnd.randint(40, 160)}" height="3" fill="#ffd58a" opacity="{rnd.uniform(0.1, 0.4):.2f}" filter="url(#g)"/>'
        for _ in range(140)
    )
    s += "</svg>"
    return s, w


def render(name, body, sky="morning", width=W):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{defs(sky)}{body}</svg>'
    save(name, svg, width)


def save(name, svg, width):
    src = OUT / f"{name}.svg"
    src.write_text(svg)
    png = OUT / f"{name}.png"
    subprocess.run(["rsvg-convert", "-w", str(width), str(src), "-o", str(png)], check=True)
    subprocess.run(["convert", str(png), "-quality", "84", "-strip", str(OUT / f"{name}.jpg")], check=True)
    png.unlink()
    src.unlink()


HILLS = {'apartment_tower': ('#a8c5b5', 760), 'terrace_row': ('#a7cf94', 770), 'modern_duplex': ('#b4d3a1', 760), 'mini_flat': ('#a3c98f', 770)}

SCENES = {
    "detached-house": (detached_house, "morning", (1300, 220), 860),
    "apartment-tower": (apartment_tower, "noon", (1350, 180), 860),
    "terrace-row": (terrace_row, "golden", (1350, 300), 860),
    "modern-duplex": (modern_duplex, "dusk", (300, 380), 860),
    "mini-flat": (mini_flat, "morning", (1200, 240), 860),
    "land-plot": (land_plot, "golden", (1250, 280), None),
    "apartment-dusk": (apartment_tower, "dusk", (300, 360), 860),
    "studio-golden": (mini_flat, "golden", (1250, 300), 860),
}

for name, (fn, sky, sun, ground_y) in SCENES.items():
    hill = HILLS.get(fn.__name__, ("#9cc98a", 760))
    body = sky_layer(sky, sun) + (hills(hill[0], hill[1]) if ground_y else "")
    scene = fn()
    if ground_y:
        body += ground(ground_y, driveway=fn is detached_house)
    body += scene
    render(name, body, sky)

for kind in ("living", "bedroom", "kitchen"):
    render(f"interior-{kind}", interior(kind), "noon")

svg, w = welcome_backdrop()
save("welcome", svg, 2000)
# The welcome backdrop belongs to the frontend.
(OUT / "welcome.jpg").replace(OUT.parent.parent.parent / "frontend" / "public" / "welcome.jpg")
print(sorted(p.name for p in OUT.iterdir()))
