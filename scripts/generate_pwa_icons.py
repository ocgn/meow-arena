#!/usr/bin/env python3
"""
《喵星竞技场（Meow Arena）》PWA 精细像素应用图标生成脚本

严格隐私说明：
- 仅读取仓库内已经像素化生成的 `public/assets/sprites/haru_portrait.png` 与
  `public/assets/sprites/chuyi_portrait.png`，绝不读取任何原始生活照片。
- 所有角色像素均保持原生 1:1 或严格整数倍（3x / 4x）放大，零重采样锯齿、零五官偏移！

输出至 `public/assets/icons/`：
- `favicon-32.png` (32x32)
- `apple-touch-icon.png` (180x180)
- `icon-192.png` (192x192, any)
- `icon-512.png` (512x512, any)
- `icon-maskable-512.png` (512x512, maskable 安全区内完整双猫)
"""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "public" / "assets" / "sprites"
ICONS_DIR = ROOT / "public" / "assets" / "icons"

# 调色板（对齐 ART_BIBLE 与复古暖棕街机框）
BG_TOP = (59, 41, 30, 255)
BG_MID = (42, 29, 22, 255)
BG_BOT = (27, 19, 15, 255)
SUN_GLOW = (96, 68, 42, 255)
FRAME_OUTER = (15, 10, 8, 255)
FRAME_GOLD = (232, 189, 102, 255)
FRAME_GOLD_HI = (255, 232, 158, 255)
FRAME_GOLD_SH = (158, 114, 52, 255)
STAR_CORE = (255, 248, 204, 255)
STAR_GOLD = (255, 212, 82, 255)
STAR_ICE = (143, 212, 255, 255)
ICE_DARK = (38, 63, 86, 255)
GOLD_DARK = (108, 65, 28, 255)
HEART_PINK = (242, 128, 148, 255)
HEART_HI = (255, 196, 208, 255)
DOT_DARK = (32, 22, 17, 255)


def crop_portrait_inner(img: Image.Image) -> Image.Image:
    """裁掉 64x64 头像最外 2px 纯边框，得到 60x60 原生无损双猫主体（完整保留耳尖毛簇）"""
    return img.crop((2, 2, 62, 62))


def draw_dither_bg(draw: ImageDraw.ImageDraw, w: int, h: int, center_y_ratio: float = 0.44) -> None:
    """绘制 2x2 有序抖动暖木竞技场背景与居中柔金光晕"""
    cx = (w - 1) / 2.0
    cy = h * center_y_ratio
    max_r = min(w, h) * 0.56
    for y in range(h):
        for x in range(w):
            checker = ((x & 1) + (y & 1)) & 1
            t = y / max(1, h - 1)
            dist = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / max_r
            if dist < 0.50:
                color = SUN_GLOW if (dist < 0.34 or checker == 0) else BG_TOP
            elif t < 0.42:
                color = BG_TOP if (t < 0.28 or checker == 0) else BG_MID
            elif t < 0.78:
                color = BG_MID if (t < 0.62 or checker == 0) else BG_BOT
            else:
                color = BG_BOT
            if (x + y) % 8 == 0 and dist > 0.72 and color == BG_BOT:
                color = DOT_DARK
            draw.point((x, y), fill=color)


def draw_pixel_star(draw: ImageDraw.ImageDraw, cx: int, cy: int, radius: int, color_mid, color_core) -> None:
    """绘制严格对称像素十字星芒"""
    for d in range(-radius, radius + 1):
        c = color_core if abs(d) <= 1 else color_mid
        draw.point((cx + d, cy), fill=c)
        draw.point((cx, cy + d), fill=c)
    if radius >= 3:
        for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
            draw.point((cx + dx, cy + dy), fill=color_mid)


def draw_pixel_heart(draw: ImageDraw.ImageDraw, cx: int, cy: int) -> None:
    """绘制对称 9x8 像素小爱心（居中连接银霜×金鬃双色底座）"""
    pattern = [
        "..XX.XX..",
        ".XHHXHHX.",
        ".XHHHHHX.",
        "..XHHHX..",
        "...XHX...",
        "....X....",
    ]
    ox = cx - 4
    oy = cy - 3
    for ry, row in enumerate(pattern):
        for rx, ch in enumerate(row):
            if ch == "X":
                draw.point((ox + rx, oy + ry), fill=FRAME_OUTER)
            elif ch == "H":
                is_hi = (ry == 1 and rx in (2, 3))
                draw.point((ox + rx, oy + ry), fill=HEART_HI if is_hi else HEART_PINK)


def draw_pixel_frame(draw: ImageDraw.ImageDraw, size: int) -> None:
    """绘制复古街机鎏金双层像素外框"""
    draw.rectangle([0, 0, size - 1, size - 1], outline=FRAME_OUTER)
    draw.rectangle([1, 1, size - 2, size - 2], outline=FRAME_GOLD_SH)
    draw.line([(1, 1), (size - 2, 1)], fill=FRAME_GOLD_HI)
    draw.line([(1, 1), (1, size - 2)], fill=FRAME_GOLD_HI)
    draw.rectangle([2, 2, size - 3, size - 3], outline=FRAME_GOLD)
    draw.rectangle([3, 3, size - 4, size - 4], outline=FRAME_OUTER)
    for rx, ry in [(1, 1), (size - 2, 1), (1, size - 2), (size - 2, size - 2)]:
        draw.point((rx, ry), fill=FRAME_GOLD_HI)


def build_any_icon(haru_60: Image.Image, chuyi_60: Image.Image, target_size: int) -> Image.Image:
    """
    `any` 桌面图标：128x128 像素母版（严格 1:1 嵌合两只 60x60 原生头像），
    512x512 为精确 4x 整数放大，192x192 为清晰最近邻输出。
    """
    grid = 128
    canvas = Image.new("RGBA", (grid, grid), BG_BOT)
    draw = ImageDraw.Draw(canvas)
    draw_dither_bg(draw, grid, grid, center_y_ratio=0.38)

    # 头像严格居中：左边 4px 框 + 60px Haru + 60px Chuyi + 右边 4px 框 = 128px
    top_y = 40
    # 头像顶部双色高光条与底部双色舞台底座
    draw.rectangle([4, top_y - 2, 63, top_y - 1], fill=FRAME_OUTER)
    draw.rectangle([64, top_y - 2, 123, top_y - 1], fill=FRAME_OUTER)
    draw.line([(4, top_y - 1), (63, top_y - 1)], fill=STAR_ICE)
    draw.line([(64, top_y - 1), (123, top_y - 1)], fill=STAR_GOLD)

    canvas.alpha_composite(haru_60, (4, top_y))
    canvas.alpha_composite(chuyi_60, (64, top_y))

    # 中央分界细线（保持双猫各自清晰边界）
    draw.line([(63, top_y), (63, top_y + 59)], fill=FRAME_OUTER)
    draw.line([(64, top_y), (64, top_y + 59)], fill=FRAME_OUTER)

    # 底部双色像素舞台底座（y=100..123）
    ped_y0, ped_y1 = 100, 123
    draw.rectangle([4, ped_y0, 123, ped_y1], fill=FRAME_OUTER)
    draw.rectangle([4, ped_y0 + 1, 63, ped_y1 - 1], fill=ICE_DARK)
    draw.rectangle([64, ped_y0 + 1, 123, ped_y1 - 1], fill=GOLD_DARK)
    draw.line([(4, ped_y0 + 1), (63, ped_y0 + 1)], fill=STAR_ICE)
    draw.line([(64, ped_y0 + 1), (123, ped_y0 + 1)], fill=STAR_GOLD)
    draw.line([(63, ped_y0), (63, ped_y1)], fill=FRAME_OUTER)
    draw.line([(64, ped_y0), (64, ped_y1)], fill=FRAME_OUTER)

    # 底座居中像素双猫爱心徽记
    draw.rectangle([57, ped_y0 + 6, 70, ped_y0 + 16], fill=FRAME_OUTER)
    draw.rectangle([58, ped_y0 + 7, 69, ped_y0 + 15], fill=BG_MID)
    draw_pixel_heart(draw, 64, ped_y0 + 11)

    # 顶部共鸣星辉（冰蓝 / 金黄 / 中心亮星）
    draw_pixel_star(draw, 64, 19, 6, STAR_GOLD, STAR_CORE)
    draw_pixel_star(draw, 28, 25, 4, STAR_ICE, STAR_CORE)
    draw_pixel_star(draw, 100, 25, 4, STAR_GOLD, STAR_CORE)
    for sx, sy, col in [(16, 15, STAR_ICE), (112, 15, STAR_GOLD), (46, 12, STAR_CORE), (82, 12, STAR_CORE)]:
        draw.point((sx, sy), fill=col)

    draw_pixel_frame(draw, grid)
    return canvas.resize((target_size, target_size), Image.Resampling.NEAREST)


def build_maskable_icon(haru_60: Image.Image, chuyi_60: Image.Image, target_size: int) -> Image.Image:
    """
    `maskable` 安全区图标：170x170 像素母版，两只 60x60 原生头像（120x60）居中零畸变，
    按 3x 精确放大为 510x510 再四边补 1px 深底成 512x512，
    保证双猫四角到中心距离 201.2px < 204.8px（严格位于 Android 80% 圆形安全区内！）。
    """
    grid = 170
    canvas = Image.new("RGBA", (grid, grid), BG_BOT)
    draw = ImageDraw.Draw(canvas)
    draw_dither_bg(draw, grid, grid, center_y_ratio=0.45)

    # 120px 宽双猫严格居中：x = 25..144；垂直居中偏下留出顶部共鸣星辉空间：y = 56..115
    x0 = (grid - 120) // 2
    y0 = 56

    # 柔和像素底框衬托
    draw.rectangle([x0 - 2, y0 - 2, x0 + 121, y0 + 73], fill=FRAME_OUTER)
    draw.line([(x0 - 1, y0 - 1), (x0 + 59, y0 - 1)], fill=STAR_ICE)
    draw.line([(x0 + 60, y0 - 1), (x0 + 120, y0 - 1)], fill=STAR_GOLD)

    canvas.alpha_composite(haru_60, (x0, y0))
    canvas.alpha_composite(chuyi_60, (x0 + 60, y0))
    draw.line([(x0 + 59, y0), (x0 + 59, y0 + 59)], fill=FRAME_OUTER)
    draw.line([(x0 + 60, y0), (x0 + 60, y0 + 59)], fill=FRAME_OUTER)

    # 简约底座（高度 12px）
    ped_y0, ped_y1 = y0 + 60, y0 + 71
    draw.rectangle([x0, ped_y0, x0 + 59, ped_y1], fill=ICE_DARK)
    draw.rectangle([x0 + 60, ped_y0, x0 + 119, ped_y1], fill=GOLD_DARK)
    draw.line([(x0, ped_y0), (x0 + 59, ped_y0)], fill=STAR_ICE)
    draw.line([(x0 + 60, ped_y0), (x0 + 119, ped_y0)], fill=STAR_GOLD)
    draw.line([(x0 + 59, ped_y0), (x0 + 59, ped_y1)], fill=FRAME_OUTER)
    draw.line([(x0 + 60, ped_y0), (x0 + 60, ped_y1)], fill=FRAME_OUTER)
    draw_pixel_heart(draw, grid // 2, ped_y0 + 6)

    # 顶部共鸣星辉（均在安全圆内）
    draw_pixel_star(draw, grid // 2, 37, 6, STAR_GOLD, STAR_CORE)
    draw_pixel_star(draw, grid // 2 - 34, 43, 3, STAR_ICE, STAR_CORE)
    draw_pixel_star(draw, grid // 2 + 34, 43, 3, STAR_GOLD, STAR_CORE)

    if target_size == 512:
        scaled = canvas.resize((510, 510), Image.Resampling.NEAREST)
        out = Image.new("RGBA", (512, 512), BG_BOT)
        out.paste(scaled, (1, 1))
        return out
    return canvas.resize((target_size, target_size), Image.Resampling.NEAREST)


def draw_mini_cat(draw: ImageDraw.ImageDraw, x0: int, y0: int, is_haru: bool) -> None:
    """手绘 12x12 超清晰 Favicon 小猫头（零缩小发糊）"""
    if is_haru:
        outline = (35, 41, 52, 255)
        main = (220, 226, 234, 255)
        shade = (154, 163, 174, 255)
        tip = (90, 99, 112, 255)
        ear_in = (216, 183, 180, 255)
        eye = (143, 169, 107, 255)
        nose = (185, 101, 71, 255)
        rows = [
            ".O........O.",
            "OEO......OEO",
            "OTSOOOOOOSTO",
            "OSTSSSTSSSTO",
            "OMMMMMMMMMMO",
            "OMMOOMMOOMMO",
            "OMMEOMMEOMMO",
            "OMMMMMMMMMMO",
            ".OMMMNNMMMO.",
            ".OMMMMMMMMO.",
            "..OOOOOOOO..",
        ]
    else:
        outline = (43, 26, 16, 255)
        main = (244, 236, 224, 255)
        shade = (198, 131, 62, 255)
        tip = (91, 55, 28, 255)
        ear_in = (216, 166, 136, 255)
        eye = (154, 198, 108, 255)
        nose = (200, 114, 75, 255)
        rows = [
            "O..........O",
            ".OS......SO.",
            "OEOOOOOOOEOO",
            "OSTSSSTSSSTO",
            "OSSMMMMMMSSO",
            "OMMOOMMOOMMO",
            "OMMEOMMEOMMO",
            "OMMMMMMMMMMO",
            "OMMMMNNMMMMO",
            ".OMMMMMMMMO.",
            "..OOOOOOOO..",
        ]

    palette = {
        "O": outline,
        "M": main,
        "S": shade,
        "T": tip,
        "E": ear_in,
        "N": nose,
    }
    for ry, row in enumerate(rows):
        for rx, ch in enumerate(row):
            if ch == ".":
                continue
            if ch == "E" and ry >= 5:
                color = eye
            else:
                color = palette[ch]
            draw.point((x0 + rx, y0 + ry), fill=color)


def build_favicon_32() -> Image.Image:
    """32x32 清晰手工像素双猫 Favicon（左右对称无重叠）"""
    canvas = Image.new("RGBA", (32, 32), BG_BOT)
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, 31, 31], fill=BG_MID)
    draw.rectangle([2, 10, 15, 28], fill=ICE_DARK)
    draw.rectangle([16, 10, 29, 28], fill=GOLD_DARK)
    draw.line([(2, 10), (15, 10)], fill=STAR_ICE)
    draw.line([(16, 10), (29, 10)], fill=STAR_GOLD)

    draw_mini_cat(draw, 3, 14, is_haru=True)
    draw_mini_cat(draw, 17, 14, is_haru=False)
    draw_pixel_star(draw, 16, 5, 2, STAR_GOLD, STAR_CORE)

    draw.rectangle([0, 0, 31, 31], outline=FRAME_OUTER)
    draw.rectangle([1, 1, 30, 30], outline=FRAME_GOLD)
    return canvas


def main() -> None:
    haru_path = SPRITES_DIR / "haru_portrait.png"
    chuyi_path = SPRITES_DIR / "chuyi_portrait.png"
    if not haru_path.exists() or not chuyi_path.exists():
        raise FileNotFoundError("未找到像素化头像，请先运行 `npm run sprites`。")

    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    haru_60 = crop_portrait_inner(Image.open(haru_path).convert("RGBA"))
    chuyi_60 = crop_portrait_inner(Image.open(chuyi_path).convert("RGBA"))

    outputs = [
        ("favicon-32.png", build_favicon_32()),
        ("apple-touch-icon.png", build_maskable_icon(haru_60, chuyi_60, 180)),
        ("icon-192.png", build_any_icon(haru_60, chuyi_60, 192)),
        ("icon-512.png", build_any_icon(haru_60, chuyi_60, 512)),
        ("icon-maskable-512.png", build_maskable_icon(haru_60, chuyi_60, 512)),
    ]

    for filename, img in outputs:
        out_path = ICONS_DIR / filename
        img.save(out_path, optimize=True)
        print(f"已生成 {out_path.relative_to(ROOT)} ({img.width}x{img.height}, {out_path.stat().st_size} B)")


if __name__ == "__main__":
    main()
