#!/usr/bin/env python3
"""Generate PNG icons for the Litra Control Stream Deck plugin."""
import math
import struct
import zlib
import os

BG = (30, 30, 30)
YELLOW = (255, 200, 0)
ORANGE = (255, 100, 50)
GREY = (180, 180, 180)


def make_png(pixels: list[list[tuple[int, int, int]]], size: int) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    raw = b"".join(b"\x00" + bytes(c for px in row for c in px) for row in pixels)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def sun(size: int = 72) -> list[list[tuple[int, int, int]]]:
    cx = cy = (size - 1) / 2
    core_r = size * 0.22
    ray_inner = size * 0.28
    ray_outer = size * 0.44
    ray_half = 0.22  # radians

    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            dx, dy = x - cx, y - cy
            dist = math.hypot(dx, dy)
            lit = dist <= core_r
            if not lit and ray_inner <= dist <= ray_outer:
                a = math.atan2(dy, dx)
                for i in range(8):
                    ra = i * math.pi / 4
                    diff = abs(math.atan2(math.sin(a - ra), math.cos(a - ra)))
                    if diff <= ray_half:
                        lit = True
                        break
            row.append(YELLOW if lit else BG)
        pixels.append(row)
    return pixels


def thermometer(size: int = 72) -> list[list[tuple[int, int, int]]]:
    cx = (size - 1) / 2
    bulb_cy = size * 0.73
    bulb_r = size * 0.16
    tube_hw = size * 0.085
    tube_top = size * 0.13
    fill_top = size * 0.43

    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            dx = x - cx
            in_bulb = math.hypot(dx, y - bulb_cy) <= bulb_r
            in_tube = abs(dx) <= tube_hw and tube_top <= y <= bulb_cy + bulb_r * 0.3
            in_fill = in_bulb or (in_tube and abs(dx) <= tube_hw * 0.55 and y >= fill_top)

            if in_fill:
                row.append(ORANGE)
            elif in_bulb or in_tube:
                row.append(GREY)
            else:
                row.append(BG)
        pixels.append(row)
    return pixels


def plugin_icon(size: int = 72) -> list[list[tuple[int, int, int]]]:
    """Sun + thermometer side by side for the plugin/category icon."""
    cx = cy = (size - 1) / 2
    r = size * 0.32
    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            row.append(YELLOW if math.hypot(x - cx, y - cy) <= r else BG)
        pixels.append(row)
    return pixels


out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "com.martinlabs.litra.sdPlugin", "imgs")
os.makedirs(out, exist_ok=True)

icons = {
    "plugin":      plugin_icon,
    "brightness":  sun,
    "temperature": thermometer,
}

for name, fn in icons.items():
    for size, suffix in [(72, ""), (144, "@2x")]:
        path = os.path.join(out, f"{name}{suffix}.png")
        with open(path, "wb") as f:
            f.write(make_png(fn(size), size))
        print(f"  {path}")

print("Done.")
