"""Crea icon-192.png e icon-512.png (stessa grafica di icon.svg) con Pillow."""
from PIL import Image, ImageDraw, ImageFont
import os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def font(size):
    for name in ("arialbd.ttf", "Arial Bold.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def card(size, fill, text, color, fsize, angle):
    w, h = 224, 320
    img = Image.new("RGBA", (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4, 4, w + 4, h + 4), 24, fill=fill, outline=(0, 0, 0, 40), width=3)
    f = font(fsize)
    bbox = d.textbbox((0, 0), text, font=f)
    if len(text) > 1:
        d.text(((w + 8 - (bbox[2] - bbox[0])) / 2 - bbox[0], (h + 8 - (bbox[3] - bbox[1])) / 2 - bbox[1]), text, font=f, fill=color)
    else:
        d.text((28, 14), text, font=f, fill=color)
    return img.rotate(angle, expand=True, resample=Image.BICUBIC)


def make(px):
    s = 512
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, s, s), 96, fill=(40, 94, 67, 255))
    c1 = card(s, (244, 241, 234, 255), "A", (27, 27, 27, 255), 70, 9)
    img.alpha_composite(c1, (96 - 20, 76 - 10))
    c2 = card(s, (255, 255, 255, 255), "21", (192, 38, 45, 255), 130, -7)
    img.alpha_composite(c2, (192 - 10, 116 - 10))
    return img.resize((px, px), Image.LANCZOS)


for px in (192, 512):
    make(px).save(os.path.join(BASE, "icon-%d.png" % px))
print("icone create")
