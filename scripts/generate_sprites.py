# -*- coding: utf-8 -*-
"""
《喵星竞技场（Meow Arena）》精细像素精灵表与头像生成管线

- 100% 程序化与像素级手工造型定义，严禁读取或嵌入任何外部原始照片。
- 严格遵循 docs/ART_BIBLE.md 中的色板、尺寸、选择性深色轮廓线与 2×2 抖动规范。
- 输出到 public/assets/sprites/，并支持通过参数将 4x 放大预览图输出到指定目录以便人工目检。
"""

from __future__ import annotations

import math
import os
import sys
from typing import Callable, Iterable, Optional, Sequence, Tuple

from PIL import Image

RGBA = Tuple[int, int, int, int]
Point = Tuple[float, float]

# 2x2 Bayer 有序抖动矩阵（归一化到 0..1 区间边界）
BAYER_2X2 = (
    (0.125, 0.625),
    (0.875, 0.375),
)


def hex_rgba(h: str, a: int = 255) -> RGBA:
    """将十六进制颜色字符串转换为 RGBA 元组。"""
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# -------------------- 色板定义（与 docs/ART_BIBLE.md 同步） --------------------

HARU = {
    "outline": hex_rgba("#232934"),
    "outline_hi": hex_rgba("#384152"),
    "white_hi": hex_rgba("#F2F4F7"),
    "white": hex_rgba("#DCE2EA"),
    "silver_lt": hex_rgba("#B8C1CC"),
    "silver": hex_rgba("#9AA3AE"),
    "charcoal": hex_rgba("#6E7782"),
    "charcoal_dk": hex_rgba("#4A525D"),
    "paw_dk": hex_rgba("#282E38"),
    "paw_deep": hex_rgba("#1B2028"),
    "ear_pink": hex_rgba("#D8B7B4"),
    "ear_pink_dk": hex_rgba("#B48F8E"),
    "eye_hi": hex_rgba("#B4C886"),
    "eye": hex_rgba("#8FA96B"),
    "eye_dk": hex_rgba("#5C7044"),
    "liner": hex_rgba("#1A1E24"),
    "pupil": hex_rgba("#14171C"),
    "nose": hex_rgba("#B96547"),
    "nose_hi": hex_rgba("#D48365"),
    "glint": hex_rgba("#FFFFFF"),
    "fx_hi": hex_rgba("#FFFFFF"),
    "fx": hex_rgba("#DCE8F7"),
    "fx_dk": hex_rgba("#8EA6C2"),
    "cheek": hex_rgba("#E4D8DB"),
}

CHUYI = {
    "outline": hex_rgba("#2B1A10"),
    "outline_hi": hex_rgba("#4D311E"),
    "cream_hi": hex_rgba("#FAF5EC"),
    "cream": hex_rgba("#F4ECE0"),
    "cream_sh": hex_rgba("#DFCBB0"),
    "cream_dk": hex_rgba("#C4AC8E"),
    "gold_hi": hex_rgba("#E6B873"),
    "gold": hex_rgba("#C6833E"),
    "amber_dk": hex_rgba("#A36129"),
    "tabby": hex_rgba("#5B371C"),
    "tabby_dk": hex_rgba("#332114"),
    "tuft": hex_rgba("#24160D"),
    "ear_pink": hex_rgba("#D9AA9E"),
    "ear_pink_dk": hex_rgba("#B58074"),
    "eye_hi": hex_rgba("#C4E38E"),
    "eye": hex_rgba("#9AC66C"),
    "eye_dk": hex_rgba("#5E8540"),
    "liner": hex_rgba("#1F1611"),
    "pupil": hex_rgba("#14120F"),
    "nose": hex_rgba("#C8724B"),
    "nose_hi": hex_rgba("#E0946E"),
    "mouth_dk": hex_rgba("#6E2836"),
    "tongue": hex_rgba("#D97882"),
    "tongue_hi": hex_rgba("#F0A1A8"),
    "fang": hex_rgba("#FFFDF7"),
    "glint": hex_rgba("#FFFFFF"),
}


# -------------------- 像素画布基础工具 --------------------

class PixelCanvas:
    """支持像素级绘制、有序抖动填充、选择性深色轮廓线与阴影合成的画布。"""

    def __init__(self, w: int, h: int):
        self.w = w
        self.h = h
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.img.load()

    def set(self, x: int, y: int, c: RGBA) -> None:
        ix, iy = int(round(x)), int(round(y))
        if 0 <= ix < self.w and 0 <= iy < self.h and c[3] > 0:
            self.px[ix, iy] = c

    def get(self, x: int, y: int) -> RGBA:
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return (0, 0, 0, 0)

    def clear_px(self, x: int, y: int) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = (0, 0, 0, 0)

    def dither(self, x: int, y: int, t: float, c_a: RGBA, c_b: RGBA) -> RGBA:
        """按 2×2 Bayer 抖动阈值在两色之间自然过渡（t=0 全 c_a，t=1 全 c_b）。"""
        threshold = BAYER_2X2[y & 1][x & 1]
        return c_b if t > threshold else c_a

    def fill_ellipse(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        shader: Callable[[int, int, float, float], Optional[RGBA]],
        rot: float = 0.0,
    ) -> None:
        """绘制带自定义逐像素着色器的椭圆。shader 接收 (x, y, nx, ny)。"""
        cos_r = math.cos(-rot)
        sin_r = math.sin(-rot)
        pad = int(max(rx, ry)) + 2
        x0 = max(0, int(math.floor(cx - pad)))
        x1 = min(self.w - 1, int(math.ceil(cx + pad)))
        y0 = max(0, int(math.floor(cy - pad)))
        y1 = min(self.h - 1, int(math.ceil(cy + pad)))
        rx2 = max(rx, 0.5)
        ry2 = max(ry, 0.5)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                dx = x - cx
                dy = y - cy
                lx = dx * cos_r - dy * sin_r
                ly = dx * sin_r + dy * cos_r
                nx = lx / rx2
                ny = ly / ry2
                if nx * nx + ny * ny <= 1.0:
                    c = shader(x, y, nx, ny)
                    if c is not None:
                        self.set(x, y, c)

    def fill_capsule(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        r: float,
        shader: Callable[[int, int, float, float], Optional[RGBA]],
    ) -> None:
        """绘制带自定义着色器的胶囊线段（用于尾巴、四肢、耳簇与毛发束）。"""
        min_x = max(0, int(math.floor(min(x0, x1) - r - 1)))
        max_x = min(self.w - 1, int(math.ceil(max(x0, x1) + r + 1)))
        min_y = max(0, int(math.floor(min(y0, y1) - r - 1)))
        max_y = min(self.h - 1, int(math.ceil(max(y0, y1) + r + 1)))
        vx, vy = x1 - x0, y1 - y0
        vv = vx * vx + vy * vy
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                if vv < 1e-6:
                    t = 0.0
                    px_c, py_c = x0, y0
                else:
                    t = max(0.0, min(1.0, ((x - x0) * vx + (y - y0) * vy) / vv))
                    px_c = x0 + t * vx
                    py_c = y0 + t * vy
                d = math.hypot(x - px_c, y - py_c)
                if d <= r:
                    c = shader(x, y, t, d / max(r, 0.5))
                    if c is not None:
                        self.set(x, y, c)

    def fill_poly(
        self,
        pts: Sequence[Point],
        shader: Callable[[int, int], Optional[RGBA]],
    ) -> None:
        """扫描线填充多边形（用于耳朵、鬃毛簇、纸箱切面等）。"""
        ys = [p[1] for p in pts]
        xs = [p[0] for p in pts]
        y0 = max(0, int(math.floor(min(ys))))
        y1 = min(self.h - 1, int(math.ceil(max(ys))))
        x0 = max(0, int(math.floor(min(xs))))
        x1 = min(self.w - 1, int(math.ceil(max(xs))))
        n = len(pts)
        for y in range(y0, y1 + 1):
            py = y + 0.1
            for x in range(x0, x1 + 1):
                px = x + 0.1
                inside = False
                j = n - 1
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > py) != (yj > py)) and (
                        px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi
                    ):
                        inside = not inside
                    j = i
                if inside:
                    c = shader(x, y)
                    if c is not None:
                        self.set(x, y, c)

    def draw_line(self, x0: int, y0: int, x1: int, y1: int, c: RGBA) -> None:
        """Bresenham 整数像素直线。"""
        dx = abs(x1 - x0)
        dy = -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        x, y = x0, y0
        while True:
            self.set(x, y, c)
            if x == x1 and y == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x += sx
            if e2 <= dx:
                err += dx
                y += sy

    def fill_rect(self, x: int, y: int, w: int, h: int, c: RGBA) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, c)

    def apply_outline(self, dark: RGBA, light: Optional[RGBA] = None, skip_colors: Iterable[RGBA] = ()) -> None:
        """
        对所有不透明像素的 4 邻接透明像素添加选择性深色轮廓线。
        若提供 light，则顶部轮廓自动提亮一阶，增强体积感。
        """
        skip = set(skip_colors)
        src = self.img.copy().load()
        for y in range(self.h):
            for x in range(self.w):
                if src[x, y][3] > 0:
                    continue
                has_below = y + 1 < self.h and src[x, y + 1][3] > 0 and src[x, y + 1] not in skip
                has_above = y - 1 >= 0 and src[x, y - 1][3] > 0 and src[x, y - 1] not in skip
                has_left = x - 1 >= 0 and src[x - 1, y][3] > 0 and src[x - 1, y] not in skip
                has_right = x + 1 < self.w and src[x + 1, y][3] > 0 and src[x + 1, y] not in skip
                if has_below or has_above or has_left or has_right:
                    if light is not None and has_below and not has_above and not has_left and not has_right:
                        self.px[x, y] = light
                    else:
                        self.px[x, y] = dark

    def composite_over(self, other: "PixelCanvas", ox: int = 0, oy: int = 0) -> None:
        self.img.alpha_composite(other.img, (ox, oy))
        self.px = self.img.load()


def draw_curve_tail(
    cv: PixelCanvas,
    pts: Sequence[Point],
    r_start: float,
    r_end: float,
    shader: Callable[[int, int, float, float], Optional[RGBA]],
) -> None:
    """沿折线路径绘制渐变粗细的蓬松尾巴。"""
    total = max(1, len(pts) - 1)
    for i in range(total):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        t0 = i / total
        t1 = (i + 1) / total
        r = r_start * (1 - (t0 + t1) * 0.5) + r_end * ((t0 + t1) * 0.5)
        cv.fill_capsule(
            x0,
            y0,
            x1,
            y1,
            r,
            lambda x, y, seg_t, dr, _t0=t0, _t1=t1: shader(
                x, y, _t0 + (_t1 - _t0) * seg_t, dr
            ),
        )


# -------------------- 主角 1：Haru（48×48 银渐层英短） --------------------

def draw_haru_frame(pose: str, frame: int) -> Image.Image:
    """绘制 Haru 单帧 48×48 像素精灵（默认朝右 3/4 视角，脚底基准 y≈42）。"""
    cv = PixelCanvas(48, 48)
    P = HARU

    # 基础呼吸与姿态位移参数
    body_ox, body_oy = 0, 0
    head_ox, head_oy = 0, 0
    body_rx, body_ry = 9.5, 6.8
    body_rot = 0.0
    head_rx, head_ry = 9.2, 8.2
    ear_tilt = 0.0
    blink = False
    squint = False
    happy = False
    hurt_stage = -1  # 0 惊慌受击, 1 腾空后仰, 2 踉跄缓气
    victory_stage = -1  # 0 左爪踩奶, 1 右爪踩奶, 2 呼噜微笑
    blush = False
    show_hind_kick = False
    slam_pose = False
    charge_mode = 0  # 1/2 蓄力蹲伏聚气, 3/4 破甲重击爆发
    slash_dir = 0  # 1 左爪前伸, 2 右爪上挑
    tail_wave = 0.0

    # 四肢偏移：(back_l, back_r, front_l, front_r) -> (dx, dy)
    bl, br, fl, fr = (0, 0), (0, 0), (0, 0), (0, 0)

    if pose == "idle":
        bob = (0, 1, 1, 0)[frame % 4]
        body_oy += bob
        head_oy += bob
        tail_wave = (0, 1.5, 0, -1.5)[frame % 4]
        if frame % 4 == 3:
            blink = True
    elif pose == "run":
        phase = frame % 6
        stride = (-4, -2, 2, 4, 2, -2)[phase]
        lift = (0, -2, -1, 0, -2, -1)[phase]
        body_oy += (0, -2, -1, 0, -2, -1)[phase]
        head_oy += (0, -2, -1, 0, -2, -1)[phase] + 1
        head_ox += 2
        body_rx = 10.6
        body_ry = 6.2
        body_rot = (-0.08, -0.04, 0.06, 0.08, 0.03, -0.05)[phase]
        ear_tilt = 1.2
        tail_wave = math.sin(phase * 1.05) * 2.5
        bl = (-stride, -max(0, -lift))
        br = (stride, 0 if lift == 0 else -1)
        fl = (stride, -max(0, lift + 1))
        fr = (-stride, -1)
    elif pose == "attack":
        if frame in (0, 1):
            # 第一段：前爪银光横扫
            head_ox += 2 + frame
            body_ox += 1 + frame
            body_oy += 0
            fl = (6 + frame * 2, -4)
            fr = (-1, 0)
            bl = (-3, 0)
            slash_dir = 1
            ear_tilt = 0.8
        elif frame in (2, 3):
            # 第二段：另一前爪反手连斩
            head_ox += 3
            body_ox += 2
            body_oy += -1
            fr = (7 + (frame - 2) * 2, -6)
            fl = (0, 1)
            br = (-3, 0)
            slash_dir = 2
            ear_tilt = 1.2
        else:
            # 第三段招牌技：双黑后爪凌空蹬踢！（致敬标志性黑爪垫）
            show_hind_kick = True
            body_ox -= 2
            body_oy -= 4
            head_ox -= 5
            head_oy -= 3
            body_rot = -0.35
            ear_tilt = 1.8
            tail_wave = -3.0
    elif pose == "dodge":
        # 敦实银球压缩前扑滚翻感
        t = frame % 4
        body_rx = 11.2 if t in (1, 2) else 9.8
        body_ry = 5.4 if t in (1, 2) else 6.0
        body_oy += 2 if t in (1, 2) else 0
        head_ox += 3
        head_oy += 3
        ear_tilt = 2.6
        bl = (-5, -2)
        br = (-3, -3)
        fl = (5, -2)
        fr = (4, -1)
        tail_wave = -2.0
    elif pose == "ult":
        if frame == 0:
            # 蓄力深蹲
            body_oy += 2
            head_oy += 3
            body_ry = 6.0
            ear_tilt = 2.2
            squint = True
        elif frame == 1:
            # 跃起蓄势露出双黑后爪
            body_oy -= 7
            head_oy -= 8
            show_hind_kick = True
            body_rot = -0.25
        else:
            # 重爪震地定格！双黑爪重踏 + 银霜怒目
            slam_pose = True
            body_oy += 2
            head_oy += 2
            body_rx = 11.2
            body_ry = 6.0
            fl = (4, 1)
            fr = (7, 1)
            bl = (-5, 1)
            br = (-2, 1)
            ear_tilt = 1.5
    elif pose == "hurt":
        if frame < 3:
            # 0 击中惊慌挤压 / 1 腾空后仰炸毛 / 2 落地踉跄委屈缓气
            hurt_stage = frame
            squint = True
            ear_tilt = (3.8, 3.3, 2.5)[frame]
            body_ox -= (1, 1, 0)[frame]
            head_ox -= (2, 2, 1)[frame]
            body_oy += (2, -3, 1)[frame]
            head_oy += (2, -3, 2)[frame]
            body_rx = (10.4, 9.0, 9.8)[frame]
            body_ry = (5.8, 7.2, 6.2)[frame]
            body_rot = (-0.12, -0.22, -0.05)[frame]
            fl = (3, -3) if frame == 0 else ((4, -4) if frame == 1 else (1, 0))
            fr = (5, -2) if frame == 0 else ((6, -3) if frame == 1 else (2, 0))
            bl = (-3, 0) if frame != 1 else (-2, -2)
            br = (-1, 0) if frame != 1 else (0, -3)
            tail_wave = (2.8, 2.4, -2.5)[frame]
            blush = frame == 2
        else:
            # frame 3-5：胜利乖巧坐姿 · 软萌交替踩奶撒娇与呼噜微笑循环
            victory_stage = frame - 3
            happy = True
            blush = True
            body_rx = (8.4, 8.8, 8.6)[victory_stage]
            body_ry = (8.2, 7.8, 8.1)[victory_stage]
            body_oy += (-1, 0, -1)[victory_stage]
            head_oy += (-3, -2, -2)[victory_stage]
            head_ox += (-1, 0, 1)[victory_stage]
            ear_tilt = (0.0, 0.5, -0.3)[victory_stage]
            tail_wave = (-1.6, 2.2, 0.8)[victory_stage]
            if victory_stage == 0:
                # 左前爪软萌抬起踩奶，右爪稳按
                fl = (1, -4)
                fr = (3, 0)
            elif victory_stage == 1:
                # 右前爪交替抬起踩奶，左爪稳按
                fl = (-1, 0)
                fr = (4, -4)
            else:
                # 双前爪团坐呼噜微蹭
                fl = (0, -1)
                fr = (3, -1)
    elif pose == "charge":
        if frame in (0, 1):
            # 蓄力蹲伏聚气：敦实压低重心，微抬后腿露出深炭黑爪垫蓄银光
            charge_mode = frame + 1
            body_oy += 2 + frame
            head_oy += 3 + frame
            body_rx = 10.6 + frame * 0.5
            body_ry = 5.6 - frame * 0.3
            head_ox -= 1
            ear_tilt = 1.6 + frame * 0.6
            tail_wave = -2.2 if frame == 0 else -3.6
            fl = (3, 1)
            fr = (5, 1)
            bl = (-4, 0)
            br = (-2, 0)
            if frame == 1:
                squint = True
        else:
            # 爆发帧：超级银霜双黑爪破甲重踢！
            charge_mode = frame + 1
            show_hind_kick = True
            body_ox += 2 if frame == 2 else 1
            body_oy -= 5 if frame == 2 else 3
            head_ox -= 4
            head_oy -= 4 if frame == 2 else 2
            body_rot = -0.38 if frame == 2 else -0.26
            ear_tilt = 1.8
            tail_wave = -4.2

    # 1) 蓬松粗圆尾（银灰渐变至深炭灰尾尖）
    tail_base_x = 12 + body_ox
    tail_base_y = 32 + body_oy
    if show_hind_kick:
        tail_pts = [
            (tail_base_x - 2, tail_base_y),
            (tail_base_x - 6, tail_base_y + 1),
            (tail_base_x - 9, tail_base_y - 2 + tail_wave),
            (tail_base_x - 8, tail_base_y - 7 + tail_wave),
        ]
    else:
        tail_pts = [
            (tail_base_x, tail_base_y),
            (tail_base_x - 5, tail_base_y - 2 + tail_wave * 0.3),
            (tail_base_x - 8, tail_base_y - 8 + tail_wave * 0.7),
            (tail_base_x - 6, tail_base_y - 13 + tail_wave),
        ]

    def tail_shader(x: int, y: int, t: float, dr: float) -> RGBA:
        # 尾尖明显加深为标志性炭灰，背面偏深、腹面银白
        if t > 0.74:
            return cv.dither(x, y, (t - 0.74) / 0.26, P["charcoal"], P["charcoal_dk"])
        if dr > 0.62:
            return P["charcoal"]
        return cv.dither(x, y, t * 0.8 + dr * 0.3, P["silver_lt"], P["silver"])

    draw_curve_tail(cv, tail_pts, 3.6, 3.2, tail_shader)

    # 2) 后侧远端腿（暗一阶）
    def leg_far_shader(x: int, y: int, t: float, dr: float) -> RGBA:
        # 后腿带深灰环纹与深炭黑脚底
        if t > 0.78:
            return P["paw_dk"]
        if 0.38 < t < 0.56:
            return P["silver"]
        return cv.dither(x, y, dr * 0.7, P["white"], P["silver_lt"])

    if not show_hind_kick:
        # 远端后腿
        cv.fill_capsule(17 + body_ox, 33 + body_oy, 17 + body_ox + br[0], 41 + body_oy + br[1], 2.8, leg_far_shader)
        # 远端前腿（银白带灰环）
        cv.fill_capsule(28 + body_ox, 33 + body_oy, 28 + body_ox + fr[0], 41 + body_oy + fr[1], 2.7,
                        lambda x, y, t, dr: P["silver"] if 0.35 < t < 0.52 else cv.dither(x, y, t * 0.5, P["white"], P["silver_lt"]))

    # 3) 敦实圆润躯干（背部银灰/炭灰毛尖抖动，胸腹洁净银白）
    bx = 22 + body_ox
    by = 31 + body_oy

    def body_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
        # 背部毛尖深灰渐变 + 胸腹纯白
        back_factor = (-ny * 0.9 - nx * 0.35 + 0.15)
        if back_factor > 0.52:
            return cv.dither(x, y, (back_factor - 0.52) / 0.45, P["charcoal"], P["charcoal_dk"])
        if back_factor > 0.12:
            return cv.dither(x, y, (back_factor - 0.12) / 0.40, P["silver"], P["charcoal"])
        if back_factor > -0.18:
            return cv.dither(x, y, (back_factor + 0.18) / 0.30, P["white"], P["silver_lt"])
        # 洁净银白胸腹
        return cv.dither(x, y, max(0.0, ny - 0.3) * 0.8, P["white_hi"], P["white"])

    cv.fill_ellipse(bx, by, body_rx, body_ry, body_shader, rot=body_rot)

    # 4) 前侧近端腿 & Haru 标志性深炭黑后爪垫
    if show_hind_kick:
        # 双后爪高踢向右侧！超大突出深炭黑爪垫 + 肉垫细节
        for idx, (kx, ky, rad) in enumerate(((30, 29, 3.6), (34, 34, 4.0))):
            def kick_leg_shader(x: int, y: int, t: float, dr: float) -> RGBA:
                if t > 0.72:
                    return P["paw_deep"] if dr > 0.55 else P["paw_dk"]
                return cv.dither(x, y, t * 0.85, P["white"], P["silver"])
            cv.fill_capsule(20 + body_ox, 31 + body_oy + idx * 2, kx + body_ox, ky + body_oy, 2.7, kick_leg_shader)
            # 标志性圆圆黑脚底与三颗清晰灰白轮廓肉垫高光点
            cv.fill_ellipse(kx + body_ox + 1.5, ky + body_oy, rad, rad * 0.92,
                            lambda x, y, nx, ny: P["paw_dk"] if nx * nx + ny * ny < 0.72 else P["paw_deep"])
            cv.set(kx + body_ox + 1, ky + body_oy - 2, P["silver"])
            cv.set(kx + body_ox + 3, ky + body_oy - 1, P["silver"])
            cv.set(kx + body_ox + 3, ky + body_oy + 2, P["silver"])
            cv.set(kx + body_ox + 1, ky + body_oy + 1, P["charcoal"])
            cv.set(kx + body_ox + 2, ky + body_oy + 1, P["charcoal"])
    else:
        # 近端后腿（带标志性炭黑后爪底面）
        cv.fill_capsule(14 + body_ox, 32 + body_oy, 14 + body_ox + bl[0], 41 + body_oy + bl[1], 3.0,
                        lambda x, y, t, dr: P["paw_deep"] if t > 0.84 else (P["paw_dk"] if t > 0.68 else (P["charcoal"] if 0.36 < t < 0.50 else cv.dither(x, y, dr * 0.5, P["white"], P["silver_lt"]))))
        # 脚趾底缘深炭黑点缀
        cv.fill_ellipse(15 + body_ox + bl[0], 42 + body_oy + bl[1], 2.8, 1.5, lambda x, y, nx, ny: P["paw_deep"])
        # 近端前腿（银白带两道浅灰环纹）
        cv.fill_capsule(24 + body_ox, 33 + body_oy, 25 + body_ox + fl[0], 41 + body_oy + fl[1], 2.8,
                        lambda x, y, t, dr: P["silver"] if (0.30 < t < 0.44 or 0.58 < t < 0.68) else cv.dither(x, y, t * 0.4, P["white_hi"], P["white"]))
        # 小圆前爪
        cv.fill_ellipse(26 + body_ox + fl[0], 41.5 + body_oy + fl[1], 2.8, 1.6, lambda x, y, nx, ny: P["white_hi"] if ny < 0 else P["silver_lt"])
        # 踩奶抬起前爪时露出一点软萌粉肉垫
        if victory_stage == 0:
            cv.set(27 + body_ox + fl[0], 42 + body_oy + fl[1], hex_rgba("#EE9EB0"))
            cv.set(26 + body_ox + fl[0], 42 + body_oy + fl[1], hex_rgba("#F7BCC8"))
        elif victory_stage == 1:
            cv.set(29 + body_ox + fr[0], 42 + body_oy + fr[1], hex_rgba("#EE9EB0"))
            cv.set(28 + body_ox + fr[0], 42 + body_oy + fr[1], hex_rgba("#F7BCC8"))

    # 5) 头部（圆润发腮英短大脸！）
    hx = 26 + head_ox
    hy = 20 + head_oy

    # 后耳（远端）
    e_back = [
        (hx + 2, hy - 5),
        (hx + 4, hy - 12 + ear_tilt),
        (hx + 8, hy - 5),
    ]
    cv.fill_poly(e_back, lambda x, y: P["charcoal_dk"] if y < hy - 9 + ear_tilt else P["silver"])
    cv.set(hx + 5, hy - 8 + ear_tilt, P["ear_pink_dk"])
    cv.set(hx + 5, hy - 7 + ear_tilt, P["ear_pink_dk"])

    # 前耳（近端）——胜利坐姿时微收 1px 呈现英短圆润乖巧耳型
    ear_h_mod = 1.0 if victory_stage >= 0 else 0.0
    e_front = [
        (hx - 7, hy - 5),
        (hx - 7 - ear_tilt * 0.9, hy - 12 + ear_h_mod + ear_tilt * 1.1),
        (hx - 1, hy - 6),
    ]
    cv.fill_poly(e_front, lambda x, y: P["charcoal_dk"] if y < hy - 9 + ear_tilt else P["silver"])
    cv.fill_poly(
        [
            (hx - 6, hy - 6),
            (hx - 6 - ear_tilt * 0.4, hy - 10 + ear_tilt),
            (hx - 2.8, hy - 6.5),
        ],
        lambda x, y: P["ear_pink"] if x > hx - 5 else P["ear_pink_dk"],
    )

    # 圆润发腮脸庞（额顶与脸颊带银灰毛尖，下巴/嘴套/胸前洁白）
    def head_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
        # 下腮明显发腮加宽感
        if ny > 0.25 and nx > -0.25:
            return cv.dither(x, y, max(0.0, ny - 0.55) * 0.7, P["white_hi"], P["white"])
        top_shade = (-ny * 0.85 - nx * 0.25)
        if top_shade > 0.62:
            return cv.dither(x, y, (top_shade - 0.62) / 0.35, P["charcoal"], P["charcoal_dk"])
        if top_shade > 0.22:
            return cv.dither(x, y, (top_shade - 0.22) / 0.40, P["silver_lt"], P["charcoal"])
        if ny < 0.1 and nx < -0.35:
            return cv.dither(x, y, (-nx - 0.35) / 0.65, P["white"], P["silver"])
        return cv.dither(x, y, (0.35 - ny) * 0.6, P["white_hi"], P["white"])

    cv.fill_ellipse(hx, hy, head_rx, head_ry, head_shader)
    # 两侧鼓鼓腮帮子高光
    cv.fill_ellipse(hx - 5.2, hy + 2.8, 4.6, 3.6, lambda x, y, nx, ny: cv.dither(x, y, max(0.0, -nx * 0.5), P["white_hi"], P["silver_lt"]))
    cv.fill_ellipse(hx + 5.0, hy + 2.8, 4.0, 3.2, lambda x, y, nx, ny: P["white_hi"] if ny < 0.2 else P["white"])

    # 额头标志性淡炭灰 M 字纹
    m_col = P["charcoal"]
    cv.set(hx + 1, hy - 6, m_col)
    cv.set(hx + 1, hy - 5, m_col)
    cv.set(hx + 3, hy - 6, m_col)
    cv.set(hx + 3, hy - 5, P["charcoal_dk"])
    cv.set(hx + 5, hy - 6, m_col)
    cv.set(hx + 2, hy - 4, P["silver"])
    cv.set(hx + 4, hy - 4, P["silver"])
    # 脸侧浅灰虎斑小纹
    cv.set(hx - 6, hy - 1, P["silver"])
    cv.set(hx - 5, hy, P["silver"])
    cv.set(hx - 6, hy + 1, P["silver_lt"])

    # 6) 橄榄绿圆眼 + 清晰黑眼线 + 砖红鼻头 + 严肃微撇小嘴
    ex1, ex2 = hx - 0.5, hx + 5.5
    ey = hy - 0.5
    if blink or squint:
        # 眯眼/受击紧闭线
        for ex in (int(ex1), int(ex2)):
            if squint:
                cv.draw_line(ex - 1, int(ey - 1), ex + 1, int(ey + 1), P["liner"])
                cv.draw_line(ex - 1, int(ey + 1), ex + 1, int(ey), P["liner"])
            else:
                cv.set(ex - 1, int(ey), P["liner"])
                cv.set(ex, int(ey + 1), P["liner"])
                cv.set(ex + 1, int(ey), P["liner"])
    elif happy:
        # 胜利满足弯弯眯笑弧 ^ ^（强制整数像素确保三帧拱度一致）
        ey_i = int(round(ey))
        for ex in (int(round(ex1)), int(round(ex2))):
            cv.set(ex - 1, ey_i + 1, P["liner"])
            cv.set(ex, ey_i, P["liner"])
            cv.set(ex + 1, ey_i, P["liner"])
            cv.set(ex + 2, ey_i + 1, P["liner"])
    else:
        # 近端左眼（较大，4×3）
        cv.fill_rect(int(ex1 - 1), int(ey - 1), 4, 3, P["eye"])
        cv.set(int(ex1 - 1), int(ey + 1), P["eye_hi"])
        cv.set(int(ex1), int(ey + 1), P["eye_hi"])
        cv.set(int(ex1 + 1), int(ey - 1), P["eye_dk"])
        # 黑眼线顶弧与下弧
        for xx in range(int(ex1 - 1), int(ex1 + 3)):
            cv.set(xx, int(ey - 2), P["liner"])
        cv.set(int(ex1 - 2), int(ey - 1), P["liner"])
        cv.set(int(ex1 + 3), int(ey - 1), P["liner"])
        # 竖瞳与白高光
        cv.set(int(ex1 + 1), int(ey), P["pupil"])
        cv.set(int(ex1 + 1), int(ey + 1), P["pupil"])
        cv.set(int(ex1), int(ey - 1), P["glint"])

        # 远端右眼（稍窄，3×3）
        cv.fill_rect(int(ex2), int(ey - 1), 3, 3, P["eye"])
        cv.set(int(ex2), int(ey + 1), P["eye_hi"])
        for xx in range(int(ex2), int(ex2 + 3)):
            cv.set(xx, int(ey - 2), P["liner"])
        cv.set(int(ex2 + 2), int(ey), P["pupil"])
        cv.set(int(ex2 + 2), int(ey + 1), P["pupil"])
        cv.set(int(ex2 + 1), int(ey - 1), P["glint"])

    # 砖红小鼻头（带黑边）
    nx, ny = int(hx + 3), int(hy + 2)
    cv.set(nx, ny, P["nose_hi"])
    cv.set(nx + 1, ny, P["nose"])
    cv.set(nx, ny + 1, P["outline"])
    cv.set(nx + 1, ny + 1, P["outline"])
    if hurt_stage in (0, 1):
        # 受击委屈惊慌小“O”嘴（带粉红内舌点缀）
        cv.set(nx, ny + 2, P["outline"])
        cv.set(nx + 1, ny + 2, hex_rgba("#D97882"))
        cv.set(nx + 2, ny + 2, P["outline"])
        cv.set(nx + 1, ny + 3, P["outline_hi"])
    elif happy:
        # 胜利满足软萌“w”微笑嘴（清爽可爱不显厚胡子）
        cv.set(nx - 1, ny + 2, P["outline_hi"])
        cv.set(nx, ny + 3, P["outline_hi"])
        cv.set(nx + 1, ny + 2, P["outline_hi"])
        cv.set(nx + 2, ny + 3, P["outline_hi"])
        cv.set(nx + 3, ny + 2, P["outline_hi"])
    else:
        # 严肃微撇小嘴（Haru 的灵魂！）
        cv.set(nx - 1, ny + 2, P["outline_hi"])
        cv.set(nx + 2, ny + 2, P["outline_hi"])

    # 软糯粉红腮红（独立情绪色，不干扰双猫皮肤重映射）
    if blush:
        blush_col = hex_rgba("#F29EB0") if victory_stage == 2 else hex_rgba("#F5B0BE")
        cv.set(int(hx - 2), int(hy + 2), blush_col)
        cv.set(int(hx - 1), int(hy + 2), blush_col)
        cv.set(int(hx + 6), int(hy + 2), blush_col)
        if victory_stage >= 0:
            cv.set(int(hx - 1), int(hy + 3), hex_rgba("#FAD0D8"))

    # 7) 攻击/震地特效叠加（先轮廓化主体，再叠加发光爪痕避免被描边压灰）
    cv.apply_outline(P["outline"], light=P["outline_hi"])

    # 受击情绪符号：冲击星 + 天蓝汗珠 + 飞散银毛簇
    if hurt_stage == 0:
        # 头顶亮黄冲击小星（受击瞬间）
        st_hi, st_mid = hex_rgba("#FFFFFF"), hex_rgba("#FFE45E")
        cv.set(14, 7, st_mid)
        cv.set(12, 9, st_mid)
        cv.set(16, 9, st_mid)
        cv.set(14, 11, st_mid)
        cv.set(14, 9, st_hi)
        # 右侧飞出的银白毛絮
        cv.set(39, 18, P["white_hi"])
        cv.set(40, 19, P["silver_lt"])
        cv.set(42, 27, P["white"])
        cv.set(43, 28, P["charcoal"])
    elif hurt_stage == 1:
        # 额角高对比天蓝像素汗珠 + 飞毛
        cv.set(37, 10, hex_rgba("#233247"))
        cv.set(38, 11, hex_rgba("#8CE4FF"))
        cv.set(37, 11, hex_rgba("#FFFFFF"))
        cv.set(37, 12, hex_rgba("#52B8F2"))
        cv.set(38, 12, hex_rgba("#52B8F2"))
        cv.set(11, 14, P["white_hi"])
        cv.set(10, 15, P["silver"])
    elif hurt_stage == 2:
        # 落地微颤小汗滴
        cv.set(36, 15, hex_rgba("#8CE4FF"))
        cv.set(36, 16, hex_rgba("#52B8F2"))
    elif victory_stage == 0:
        # 踩奶帧 0：头顶轻浮粉红小爱心
        hk = hex_rgba("#FF7D9E")
        cv.set(36, 8, hk)
        cv.set(38, 8, hk)
        cv.fill_rect(35, 9, 5, 1, hk)
        cv.fill_rect(36, 10, 3, 1, hk)
        cv.set(37, 11, hk)
        cv.set(36, 9, hex_rgba("#FFC9D6"))
    elif victory_stage == 1:
        # 踩奶帧 1：爱心略上飘 + 软萌小爪微光
        hk = hex_rgba("#FF7D9E")
        cv.set(37, 5, hk)
        cv.set(39, 5, hk)
        cv.fill_rect(36, 6, 5, 1, hk)
        cv.fill_rect(37, 7, 3, 1, hk)
        cv.set(38, 8, hk)
        cv.set(37, 6, hex_rgba("#FFC9D6"))
        cv.set(33, 39, hex_rgba("#FFFFFF"))
    elif victory_stage == 2:
        # 踩奶帧 2：满足呼噜暖金小音符 ♪ + 闪光小金星
        nc = hex_rgba("#FFD56B")
        cv.fill_rect(39, 5, 1, 5, nc)
        cv.set(40, 5, nc)
        cv.set(41, 6, nc)
        cv.fill_rect(37, 9, 2, 2, nc)
        cv.set(38, 9, hex_rgba("#FFF5C2"))
        cv.set(13, 8, hex_rgba("#FFF5C2"))
        cv.set(12, 9, nc)
        cv.set(14, 9, nc)
        cv.set(13, 10, nc)

    if slash_dir == 1:
        cv.draw_line(35, 22, 42, 26, P["fx"])
        cv.draw_line(37, 25, 44, 30, P["fx_hi"])
        cv.draw_line(34, 28, 41, 33, P["fx_dk"])
    elif slash_dir == 2:
        cv.draw_line(34, 30, 42, 18, P["fx"])
        cv.draw_line(37, 32, 44, 20, P["fx_hi"])
        cv.draw_line(39, 34, 46, 24, P["fx_dk"])
    elif show_hind_kick:
        cv.draw_line(39, 24, 44, 22, P["fx_hi"])
        cv.draw_line(40, 29, 46, 29, P["fx"])
        cv.draw_line(39, 34, 44, 37, P["fx_dk"])
    elif slam_pose:
        cv.draw_line(6, 42, 16, 42, P["fx"])
        cv.draw_line(32, 42, 43, 42, P["fx"])
        cv.set(8, 39, P["fx_hi"])
        cv.set(41, 39, P["fx_hi"])

    # 蓄力聚气/破甲爆发银霜像素星芒
    if charge_mode in (1, 2):
        # 脚底与身侧向上聚拢的银霜寒气点
        glow_hi = hex_rgba("#FFFFFF")
        glow_mid = hex_rgba("#AEEBFF") if charge_mode == 2 else P["fx"]
        pts = ((10, 38), (16, 42), (34, 41), (39, 36), (13, 30), (36, 28))
        for i, (px, py) in enumerate(pts):
            dy = -2 if charge_mode == 2 and i % 2 == 0 else 0
            cv.set(px, py + dy, glow_hi if i % 2 == 0 else glow_mid)
        if charge_mode == 2:
            cv.fill_rect(12, 41, 6, 1, glow_mid)
            cv.fill_rect(29, 41, 8, 1, glow_mid)
            cv.set(22, 11, glow_hi)
            cv.set(21, 12, glow_mid)
            cv.set(23, 12, glow_mid)
            cv.set(22, 13, glow_mid)
    elif charge_mode in (3, 4):
        # 双黑后爪破甲重击超粗银冰冲击弧与星爆
        arc_col = hex_rgba("#B8F2FF")
        cv.draw_line(38, 19, 44, 23, P["fx_hi"])
        cv.draw_line(40, 24, 46, 28, arc_col)
        cv.draw_line(40, 30, 46, 33, P["fx_hi"])
        cv.draw_line(38, 36, 44, 39, P["fx_dk"])
        cv.set(45, 22, hex_rgba("#FFFFFF"))
        cv.set(46, 29, hex_rgba("#FFFFFF"))
        cv.set(44, 38, hex_rgba("#AEEBFF"))

    return cv.img


# -------------------- 主角 2：Chuyi（48×48 金棕虎斑长毛猫） --------------------

def draw_chuyi_frame(pose: str, frame: int) -> Image.Image:
    """绘制 Chuyi 单帧 48×48 像素精灵（标志性奶油狮鬃、黑色耳尖毛簇、超蓬松大扫把尾）。"""
    cv = PixelCanvas(48, 48)
    P = CHUYI

    body_ox, body_oy = 0, 0
    head_ox, head_oy = 0, 0
    body_rx, body_ry = 9.2, 6.4
    body_rot = 0.0
    head_rx, head_ry = 8.4, 7.6
    ear_tilt = 0.0
    blink = False
    squint = False
    roar = False
    happy = False
    hurt_stage = -1  # 0 惊慌受击, 1 腾空后仰, 2 踉跄缓气
    victory_stage = -1  # 0 左爪踩奶, 1 右爪踩奶, 2 呼噜微笑
    blush = False
    mane_flare = 0.0
    tail_wave = 0.0
    cast_spark = False
    charge_mode = 0  # 1/2 聚气炸毛, 3/4 彗星毛球炮爆发

    bl, br, fl, fr = (0, 0), (0, 0), (0, 0), (0, 0)

    if pose == "idle":
        bob = (0, 1, 1, 0)[frame % 4]
        body_oy += bob
        head_oy += bob
        mane_flare = (0, 0.8, 0.4, 0)[frame % 4]
        tail_wave = (0, 2.0, 0.8, -1.5)[frame % 4]
        if frame % 4 == 3:
            blink = True
    elif pose == "run":
        phase = frame % 6
        stride = (-5, -2, 3, 5, 2, -2)[phase]
        lift = (-1, -3, -1, 0, -3, -1)[phase]
        body_oy += (0, -2, -1, 0, -2, -1)[phase]
        head_oy += (0, -2, -1, 0, -2, -1)[phase]
        head_ox += 2
        body_rx = 10.4
        body_ry = 5.8
        ear_tilt = 1.0
        mane_flare = 1.0
        tail_wave = math.sin(phase * 1.1) * 3.0
        bl = (-stride, lift)
        br = (stride, -1)
        fl = (stride, lift)
        fr = (-stride, -1)
    elif pose == "attack":
        if frame in (0, 1):
            head_ox += 2
            body_ox += 1
            fl = (6 + frame, -3)
            mane_flare = 1.2
            cast_spark = True
        elif frame in (2, 3):
            head_ox += 3
            body_ox += 2
            body_oy -= 1
            fr = (7, -5)
            tail_wave = -3.0
            mane_flare = 1.4
            cast_spark = True
        else:
            # 甩尾金色星弹施法！大尾巴高扬
            body_ox += 1
            body_oy -= 2
            head_ox += 2
            tail_wave = -5.0
            mane_flare = 2.0
            cast_spark = True
            fl = (5, -2)
    elif pose == "dodge":
        t = frame % 4
        body_rx = 11.4
        body_ry = 5.0
        body_oy += 2 if t in (1, 2) else 0
        head_ox += 4
        head_oy += 2
        ear_tilt = 2.4
        mane_flare = 1.5
        bl = (-6, -2)
        br = (-4, -3)
        fl = (6, -2)
        fr = (4, -1)
        tail_wave = -3.5
    elif pose == "ult":
        # 招牌大招：霸气大哈欠「狮鬃咆哮波」！！
        if frame == 0:
            body_oy += 1
            head_oy += 2
            mane_flare = 1.2
            squint = True
        else:
            roar = True
            squint = True
            head_ox += 3
            head_oy -= 2
            body_ox -= 1
            body_oy += 0
            mane_flare = 3.2 if frame in (1, 2) else 2.2
            tail_wave = -4.0
            fl = (4, 0)
            fr = (6, -1)
    elif pose == "hurt":
        if frame < 3:
            # 0 惊慌受击炸毛 / 1 腾空后仰大蓬尾 / 2 落地委屈缓气
            hurt_stage = frame
            squint = True
            ear_tilt = (3.6, 3.2, 2.3)[frame]
            body_ox -= (1, 1, 0)[frame]
            head_ox -= (2, 2, 1)[frame]
            body_oy += (2, -3, 1)[frame]
            head_oy += (2, -3, 2)[frame]
            body_rx = (10.2, 8.8, 9.6)[frame]
            body_ry = (5.4, 6.8, 5.8)[frame]
            body_rot = (-0.12, -0.22, -0.05)[frame]
            mane_flare = (2.8, 3.4, 1.8)[frame]
            tail_wave = (3.4, 2.5, -2.8)[frame]
            fl = (3, -3) if frame == 0 else ((4, -4) if frame == 1 else (1, 0))
            fr = (5, -2) if frame == 0 else ((6, -3) if frame == 1 else (2, 0))
            bl = (-3, 0) if frame != 1 else (-2, -2)
            br = (-1, 0) if frame != 1 else (0, -3)
            blush = frame == 2
        else:
            # frame 3-5：胜利乖巧坐姿 · 奶油狮鬃轻晃 + 软萌小白袜交替踩奶撒娇
            victory_stage = frame - 3
            happy = True
            blush = True
            body_rx = (8.0, 8.4, 8.2)[victory_stage]
            body_ry = (7.8, 7.5, 7.8)[victory_stage]
            body_oy += (-1, 0, -1)[victory_stage]
            head_oy += (-3, -2, -2)[victory_stage]
            head_ox += (-1, 0, 1)[victory_stage]
            mane_flare = (0.8, 1.3, 1.0)[victory_stage]
            ear_tilt = (0.0, 0.4, -0.3)[victory_stage]
            tail_wave = (-1.8, 2.4, 0.8)[victory_stage]
            if victory_stage == 0:
                fl = (1, -4)
                fr = (3, 0)
            elif victory_stage == 1:
                fl = (-1, 0)
                fr = (4, -4)
            else:
                fl = (0, -1)
                fr = (3, -1)
    elif pose == "charge":
        if frame in (0, 1):
            # 蓄力炸鬃：狮鬃围脖鼓张、压低前身、大扫把尾高卷凝聚金芒
            charge_mode = frame + 1
            body_oy += 2 + frame
            head_oy += 2 + frame
            head_ox -= 1
            body_rx = 10.2
            body_ry = 5.8 - frame * 0.3
            mane_flare = 2.4 + frame * 1.2
            tail_wave = -4.2 - frame * 1.2
            ear_tilt = 1.2 + frame * 0.6
            fl = (3, 1)
            fr = (4, 1)
            if frame == 1:
                squint = True
        else:
            # 爆发帧：狮鬃全力张扬、甩尾轰出金色彗星毛球炮
            charge_mode = frame + 1
            body_ox -= 2 if frame == 2 else 1
            body_oy -= 2 if frame == 2 else 1
            head_ox += 2
            head_oy -= 2
            mane_flare = 3.4 if frame == 2 else 2.6
            tail_wave = -5.6
            cast_spark = True
            fl = (6, -3)
            fr = (5, -2)

    # 1) 超蓬松大扫把长尾（羽毛状金棕/奶油过渡）
    tail_base_x = 12 + body_ox
    tail_base_y = 32 + body_oy
    tail_pts = [
        (tail_base_x, tail_base_y),
        (tail_base_x - 5, tail_base_y - 3 + tail_wave * 0.3),
        (tail_base_x - 9, tail_base_y - 10 + tail_wave * 0.7),
        (tail_base_x - 7, tail_base_y - 17 + tail_wave),
        (tail_base_x - 3, tail_base_y - 20 + tail_wave),
    ]

    def plume_shader(x: int, y: int, t: float, dr: float) -> RGBA:
        # 上缘金棕虎斑、下缘蓬松奶油米白
        if (x + y) % 5 == 0 and 0.2 < t < 0.75 and dr < 0.5:
            return P["tabby"]
        if dr > 0.62 and (x + y * 2) % 3 == 0:
            return P["cream_sh"]
        if t > 0.65:
            return cv.dither(x, y, dr * 0.85, P["cream"], P["gold_hi"])
        return cv.dither(x, y, dr * 0.75 + t * 0.2, P["gold_hi"], P["gold"])

    draw_curve_tail(cv, tail_pts, 4.2, 4.6, plume_shader)
    # 羽毛尖毛刺
    tx_e, ty_e = tail_pts[2]
    cv.set(tx_e - 4, ty_e + 1, P["cream"])
    cv.set(tx_e - 5, ty_e + 2, P["cream_sh"])
    tx_e2, ty_e2 = tail_pts[3]
    cv.set(tx_e2 - 4, ty_e2, P["gold_hi"])
    cv.set(tx_e2 - 5, ty_e2 - 1, P["cream"])

    # 2) 四肢（暖金棕带深栗斑纹 + 小白袜爪尖！）
    def c_leg_shader(x: int, y: int, t: float, dr: float) -> RGBA:
        if t > 0.78:
            return P["cream_hi"] if dr < 0.6 else P["cream"]
        if 0.32 < t < 0.48:
            return P["tabby"]
        return cv.dither(x, y, dr * 0.6, P["gold_hi"], P["gold"])

    cv.fill_capsule(17 + body_ox, 33 + body_oy, 17 + body_ox + br[0], 41 + body_oy + br[1], 2.5, c_leg_shader)
    cv.fill_capsule(28 + body_ox, 33 + body_oy, 28 + body_ox + fr[0], 41 + body_oy + fr[1], 2.4, c_leg_shader)

    # 3) 长毛蓬松躯干（暖金棕 + 深栗虎斑背纹 + 蓬松下腹奶油毛）
    bx = 21 + body_ox
    by = 31 + body_oy

    def c_body_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
        # 经典深栗背脊与斜向虎斑条纹
        stripe = math.sin(nx * 5.2 - ny * 1.4)
        if ny < 0.05 and (ny < -0.58 or stripe > 0.68):
            return cv.dither(x, y, 0.5, P["tabby"], P["tabby_dk"])
        if ny > 0.28:
            return cv.dither(x, y, (ny - 0.28) / 0.7, P["cream_sh"], P["cream"])
        if ny > -0.15:
            return cv.dither(x, y, (ny + 0.15) / 0.43, P["gold"], P["gold_hi"])
        return cv.dither(x, y, max(0.0, -ny - 0.15), P["gold"], P["amber_dk"])

    cv.fill_ellipse(bx, by, body_rx, body_ry, c_body_shader, rot=body_rot)

    # 近端前后腿（小白袜清晰可见）
    cv.fill_capsule(14 + body_ox, 32 + body_oy, 14 + body_ox + bl[0], 41 + body_oy + bl[1], 2.7, c_leg_shader)
    cv.fill_ellipse(15 + body_ox + bl[0], 41.5 + body_oy + bl[1], 2.5, 1.5, lambda x, y, nx, ny: P["cream_hi"])
    cv.fill_capsule(24 + body_ox, 33 + body_oy, 25 + body_ox + fl[0], 41 + body_oy + fl[1], 2.5, c_leg_shader)
    cv.fill_ellipse(26 + body_ox + fl[0], 41.5 + body_oy + fl[1], 2.5, 1.5, lambda x, y, nx, ny: P["cream_hi"])
    # 踩奶抬起小白袜爪底时点缀 2px 软萌粉肉垫
    if victory_stage == 0:
        cv.set(27 + body_ox + fl[0], 42 + body_oy + fl[1], hex_rgba("#EE9EB0"))
        cv.set(26 + body_ox + fl[0], 42 + body_oy + fl[1], hex_rgba("#F7BCC8"))
    elif victory_stage == 1:
        cv.set(29 + body_ox + fr[0], 42 + body_oy + fr[1], hex_rgba("#EE9EB0"))
        cv.set(28 + body_ox + fr[0], 42 + body_oy + fr[1], hex_rgba("#F7BCC8"))

    # 4) 标志性超大蓬松奶油米白「狮鬃围脖」（在头部下方炸开！）
    hx = 26 + head_ox
    hy = 20 + head_oy
    mx = hx - 1
    my = hy + 7

    def mane_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
        # 上部偏奶油亮白，下垂毛尖带温润米色阴影与少量浅金过渡
        ruffle = (x + y * 2) % 3 == 0
        if ny > 0.45:
            return P["cream_dk"] if ruffle else P["cream_sh"]
        if ny > 0.05:
            return cv.dither(x, y, ny, P["cream"], P["cream_sh"])
        return cv.dither(x, y, max(0.0, -ny), P["cream_hi"], P["cream"])

    cv.fill_ellipse(mx, my, 9.6 + mane_flare * 0.9, 6.2 + mane_flare * 0.5, mane_shader)
    # 狮鬃尖刺绒毛簇（自然下垂蓬松围脖，避免横向突出过尖）
    for sx, sy in ((-8, 2), (-5, 5), (-1, 6), (3, 6), (6, 4), (7, 1)):
        px_m = mx + sx + (sx * 0.14 * mane_flare)
        py_m = my + sy + (sy * 0.14 * mane_flare)
        cv.fill_poly(
            [(mx + sx * 0.55, my + sy * 0.35), (px_m + 1.0, py_m - 0.5), (px_m + (1.0 if sx > 0 else -1.0), py_m + 3.0)],
            lambda x, y, _sy=sy: P["cream_sh"] if _sy > 3 else P["cream_hi"],
        )

    # 5) 尖耳朵 + 标志性黑色猞猁耳尖毛簇（ear tufts）！
    eb_tip = (hx + 4, hy - 13 + ear_tilt)
    cv.fill_poly([(hx + 1, hy - 5), eb_tip, (hx + 7, hy - 5)], lambda x, y: P["tabby"] if y < hy - 9 + ear_tilt else P["gold"])
    cv.set(hx + 4, hy - 8 + ear_tilt, P["ear_pink_dk"])
    # 黑色耳尖毛簇（远端）
    cv.set(eb_tip[0], eb_tip[1] - 1, P["tuft"])
    cv.set(eb_tip[0] + 1, eb_tip[1] - 2, P["tuft"])

    ef_tip = (hx - 7 - ear_tilt * 0.8, hy - 14 + ear_tilt)
    cv.fill_poly([(hx - 7, hy - 5), ef_tip, (hx - 1, hy - 6)], lambda x, y: P["tabby"] if y < hy - 10 + ear_tilt else P["gold_hi"])
    cv.fill_poly([(hx - 5.5, hy - 6), (ef_tip[0] + 0.8, ef_tip[1] + 2.5), (hx - 2.5, hy - 6.5)],
                 lambda x, y: P["ear_pink"] if x > hx - 5 else P["ear_pink_dk"])
    # 黑色耳尖毛簇（近端，清晰 3 像素！）
    cv.set(ef_tip[0], ef_tip[1] - 1, P["tuft"])
    cv.set(ef_tip[0] - 1, ef_tip[1] - 2, P["tuft"])
    cv.set(ef_tip[0], ef_tip[1] - 2, P["tabby_dk"])

    # 6) 头部（琥珀金棕 + 深栗虎斑 + 圆润纯白嘴套）
    def c_head_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
        if ny > 0.30 and nx > -0.20:
            return P["cream_hi"] if ny < 0.65 else P["cream"]
        if ny < -0.58:
            return cv.dither(x, y, (-ny - 0.58) / 0.4, P["gold"], P["tabby"])
        if nx < -0.35 and ny > -0.2:
            return cv.dither(x, y, (-nx - 0.35), P["gold_hi"], P["amber_dk"])
        return cv.dither(x, y, max(0.0, ny + 0.3), P["gold_hi"], P["gold"])

    cv.fill_ellipse(hx, hy, head_rx, head_ry, c_head_shader)
    # 脸侧虎斑纹与额头 M 纹
    for mx_off in (0, 2, 4):
        cv.set(hx + mx_off, hy - 6, P["tabby_dk"])
        cv.set(hx + mx_off, hy - 5, P["tabby"])
    cv.set(hx - 6, hy - 2, P["tabby_dk"])
    cv.set(hx - 5, hy - 1, P["tabby"])
    cv.set(hx - 6, hy + 1, P["tabby"])
    cv.set(hx - 4, hy + 2, P["tabby_dk"])

    # 圆润纯白嘴套
    if not roar:
        cv.fill_ellipse(hx + 3.5, hy + 3.0, 4.2, 2.5, lambda x, y, nx, ny: P["cream_hi"] if ny < 0.3 else P["cream"])

    # 7) 翡翠绿大眼 / 霸气狮吼大哈欠名场面！
    ex1, ex2 = hx - 0.8, hx + 5.2
    ey = hy - 0.5
    if roar:
        # 霸气眯眼挤眉
        cv.draw_line(int(ex1 - 1), int(ey - 1), int(ex1 + 2), int(ey), P["liner"])
        cv.draw_line(int(ex2), int(ey), int(ex2 + 2), int(ey - 1), P["liner"])
        # 标志性大哈欠吼叫张嘴！（白尖牙 + 深红口腔 + 粉红卷舌！）
        cv.fill_ellipse(hx + 4.5, hy + 4.0, 5.2, 4.8, lambda x, y, nx, ny: P["mouth_dk"])
        # 粉红卷舌
        cv.fill_ellipse(hx + 5.2, hy + 5.4, 3.0, 2.4, lambda x, y, nx, ny: P["tongue_hi"] if ny < 0 else P["tongue"])
        # 上排尖锐虎牙（白！）
        cv.set(hx + 2, hy + 1, P["fang"])
        cv.set(hx + 2, hy + 2, P["fang"])
        cv.set(hx + 7, hy + 1, P["fang"])
        cv.set(hx + 7, hy + 2, P["fang"])
        # 下排小尖牙
        cv.set(hx + 3, hy + 7, P["fang"])
        cv.set(hx + 6, hy + 7, P["fang"])
        # 鼻子上扬
        cv.set(hx + 4, hy, P["nose_hi"])
        cv.set(hx + 5, hy, P["nose"])
    elif squint or blink:
        for ex in (int(ex1), int(ex2)):
            if squint:
                # 受击清晰 “> <” 紧闭表情眼
                cv.draw_line(ex - 1, int(ey - 1), ex + 1, int(ey + 1), P["liner"])
                cv.draw_line(ex - 1, int(ey + 1), ex + 1, int(ey), P["liner"])
            else:
                # 清晰弯弯闭眼睫毛线
                cv.set(ex - 1, int(ey), P["liner"])
                cv.set(ex, int(ey + 1), P["liner"])
                cv.set(ex + 1, int(ey), P["liner"])
    elif happy:
        ey_i = int(round(ey))
        for ex in (int(round(ex1)), int(round(ex2))):
            cv.set(ex - 1, ey_i + 1, P["liner"])
            cv.set(ex, ey_i, P["liner"])
            cv.set(ex + 1, ey_i, P["liner"])
            cv.set(ex + 2, ey_i + 1, P["liner"])
    else:
        # 通透翡翠绿大眼
        cv.fill_rect(int(ex1 - 1), int(ey - 1), 4, 3, P["eye"])
        cv.set(int(ex1 - 1), int(ey + 1), P["eye_hi"])
        cv.set(int(ex1), int(ey + 1), P["eye_hi"])
        cv.set(int(ex1 + 1), int(ey - 1), P["eye_dk"])
        for xx in range(int(ex1 - 1), int(ex1 + 3)):
            cv.set(xx, int(ey - 2), P["liner"])
        cv.set(int(ex1 - 2), int(ey - 1), P["liner"])
        cv.set(int(ex1 + 3), int(ey - 1), P["liner"])
        cv.set(int(ex1 + 1), int(ey), P["pupil"])
        cv.set(int(ex1 + 1), int(ey + 1), P["pupil"])
        cv.set(int(ex1), int(ey - 1), P["glint"])

        cv.fill_rect(int(ex2), int(ey - 1), 3, 3, P["eye"])
        cv.set(int(ex2), int(ey + 1), P["eye_hi"])
        for xx in range(int(ex2), int(ex2 + 3)):
            cv.set(xx, int(ey - 2), P["liner"])
        cv.set(int(ex2 + 2), int(ey), P["pupil"])
        cv.set(int(ex2 + 2), int(ey + 1), P["pupil"])
        cv.set(int(ex2 + 1), int(ey - 1), P["glint"])

    if not roar:
        nx, ny = int(hx + 3), int(hy + 2)
        cv.set(nx, ny, P["nose_hi"])
        cv.set(nx + 1, ny, P["nose"])
        cv.set(nx, ny + 1, P["outline"])
        cv.set(nx + 1, ny + 1, P["outline"])
        if hurt_stage in (0, 1):
            # 受击惊慌小张嘴（露出粉红小舌）
            cv.set(nx, ny + 2, P["outline"])
            cv.set(nx + 1, ny + 2, P["tongue"])
            cv.set(nx + 2, ny + 2, P["outline"])
            cv.set(nx + 1, ny + 3, P["outline_hi"])
        elif happy:
            # 胜利满足软萌“w”微笑嘴（清爽可爱）
            cv.set(nx - 1, ny + 2, P["outline_hi"])
            cv.set(nx, ny + 3, P["outline_hi"])
            cv.set(nx + 1, ny + 2, P["outline_hi"])
            cv.set(nx + 2, ny + 3, P["outline_hi"])
            cv.set(nx + 3, ny + 2, P["outline_hi"])
        else:
            # 温和俏皮小猫嘴
            cv.set(nx - 1, ny + 2, P["outline_hi"])
            cv.set(nx + 2, ny + 2, P["outline_hi"])

    # 软糯粉红腮红（独立情绪色，不干扰双猫皮肤重映射）
    if blush:
        blush_col = hex_rgba("#F29EB0") if victory_stage == 2 else hex_rgba("#F5B0BE")
        cv.set(int(hx - 2), int(hy + 2), blush_col)
        cv.set(int(hx - 1), int(hy + 2), blush_col)
        cv.set(int(hx + 6), int(hy + 2), blush_col)
        if victory_stage >= 0:
            cv.set(int(hx - 1), int(hy + 3), hex_rgba("#FAD0D8"))

    # 选择性暖浓缩咖轮廓线
    cv.apply_outline(P["outline"], light=P["outline_hi"])

    # 受击与胜利撒娇情绪像素符号（放在轮廓化之后保持明亮锐利）
    if hurt_stage == 0:
        st_hi, st_mid = hex_rgba("#FFFFFF"), hex_rgba("#FFE45E")
        cv.set(37, 8, st_mid)
        cv.set(35, 10, st_mid)
        cv.set(39, 10, st_mid)
        cv.set(37, 12, st_mid)
        cv.set(37, 10, st_hi)
        # 飞散的金棕与奶油毛絮
        cv.set(40, 17, P["cream_hi"])
        cv.set(41, 18, P["gold_hi"])
        cv.set(42, 26, P["gold"])
        cv.set(43, 27, P["cream"])
    elif hurt_stage == 1:
        cv.set(37, 9, hex_rgba("#233247"))
        cv.set(38, 10, hex_rgba("#8CE4FF"))
        cv.set(37, 10, hex_rgba("#FFFFFF"))
        cv.set(37, 11, hex_rgba("#52B8F2"))
        cv.set(38, 11, hex_rgba("#52B8F2"))
        cv.set(11, 13, P["cream_hi"])
        cv.set(10, 14, P["gold_hi"])
    elif hurt_stage == 2:
        cv.set(36, 14, hex_rgba("#8CE4FF"))
        cv.set(36, 15, hex_rgba("#52B8F2"))
    elif victory_stage == 0:
        hk = hex_rgba("#FF7D9E")
        cv.set(36, 7, hk)
        cv.set(38, 7, hk)
        cv.fill_rect(35, 8, 5, 1, hk)
        cv.fill_rect(36, 9, 3, 1, hk)
        cv.set(37, 10, hk)
        cv.set(36, 8, hex_rgba("#FFC9D6"))
    elif victory_stage == 1:
        hk = hex_rgba("#FF7D9E")
        cv.set(37, 4, hk)
        cv.set(39, 4, hk)
        cv.fill_rect(36, 5, 5, 1, hk)
        cv.fill_rect(37, 6, 3, 1, hk)
        cv.set(38, 7, hk)
        cv.set(37, 5, hex_rgba("#FFC9D6"))
        cv.set(33, 39, hex_rgba("#FFFFFF"))
    elif victory_stage == 2:
        nc = hex_rgba("#FFD56B")
        cv.fill_rect(39, 4, 1, 5, nc)
        cv.set(40, 4, nc)
        cv.set(41, 5, nc)
        cv.fill_rect(37, 8, 2, 2, nc)
        cv.set(38, 8, hex_rgba("#FFF5C2"))
        cv.set(12, 7, hex_rgba("#FFF5C2"))
        cv.set(11, 8, nc)
        cv.set(13, 8, nc)
        cv.set(12, 9, nc)

    # 8) 金色火花/狮吼声波外描细节
    if cast_spark:
        sp = ((38, 22), (41, 20), (43, 24), (40, 27), (44, 18))
        for i, (sx, sy) in enumerate(sp):
            cv.set(sx, sy, hex_rgba("#FFF5C2") if i % 2 == 0 else hex_rgba("#FFBE4F"))
        if frame >= 4:
            cv.set(42, 14, hex_rgba("#FFF5C2"))
            cv.set(43, 14, hex_rgba("#FFBE4F"))
            cv.set(42, 15, hex_rgba("#FFBE4F"))
    if roar:
        # 张嘴前方两道金色声波小弧
        for yy in range(18, 29):
            dist = abs(yy - 23)
            cv.set(42 - dist // 3, yy, hex_rgba("#FFF5C2") if dist < 3 else hex_rgba("#FFC857"))
        for yy in range(16, 31):
            dist = abs(yy - 23)
            if yy % 2 == 0:
                cv.set(45 - dist // 4, yy, hex_rgba("#FFB23F"))

    # 蓄力聚气金色彗星核 / 爆发耀眼彗星光环
    if charge_mode in (1, 2):
        core_hi = hex_rgba("#FFFDF0")
        core_mid = hex_rgba("#FFD56B")
        core_dk = hex_rgba("#E08B2E")
        pts = ((9, 28), (12, 18), (36, 26), (38, 34), (16, 40), (34, 40))
        for i, (px, py) in enumerate(pts):
            cv.set(px, py, core_hi if i % 2 == 0 else core_mid)
        if charge_mode == 2:
            # 前方凝聚即将轰出的炽热小金球
            cv.fill_ellipse(39, 23, 3.5, 3.5, lambda x, y, nx, ny: core_hi if nx * nx + ny * ny < 0.35 else (core_mid if nx * nx + ny * ny < 0.72 else core_dk))
            cv.set(39, 17, core_hi)
            cv.set(44, 23, core_hi)
            cv.set(39, 29, core_mid)
    elif charge_mode in (3, 4):
        # 爆发双圈金白彗星光晕与放射火花
        cv.fill_ellipse(41, 22, 4.5, 4.5, lambda x, y, nx, ny: hex_rgba("#FFFFFF") if nx * nx + ny * ny < 0.3 else (hex_rgba("#FFE580") if nx * nx + ny * ny < 0.72 else hex_rgba("#E08B2E")))
        cv.draw_line(38, 15, 45, 13, hex_rgba("#FFF5C2"))
        cv.draw_line(40, 29, 46, 33, hex_rgba("#FFC857"))
        cv.set(46, 22, hex_rgba("#FFFFFF"))

    return cv.img


def build_cat_sheet(draw_fn: Callable[[str, int], Image.Image]) -> Image.Image:
    """构建 288×336（6 列 × 7 行，单帧 48×48）的主角精灵表。"""
    sheet = Image.new("RGBA", (48 * 6, 48 * 7), (0, 0, 0, 0))
    rows = [
        ("idle", 4),
        ("run", 6),
        ("attack", 6),
        ("dodge", 4),
        ("ult", 4),
        ("hurt", 6),
        ("charge", 4),
    ]
    for r_idx, (pose, count) in enumerate(rows):
        for c_idx in range(count):
            sheet.alpha_composite(draw_fn(pose, c_idx), (c_idx * 48, r_idx * 48))
    return sheet


# -------------------- 64×64 精细像素头像立绘 --------------------

def draw_portrait_bg(cv: PixelCanvas, c_top: RGBA, c_mid: RGBA, c_bot: RGBA, border_hi: RGBA, border_dk: RGBA) -> None:
    """绘制像素风渐变背景与倒角复古街机边框。"""
    for y in range(64):
        t = y / 63.0
        for x in range(64):
            if t < 0.5:
                c = cv.dither(x, y, t * 2.0, c_top, c_mid)
            else:
                c = cv.dither(x, y, (t - 0.5) * 2.0, c_mid, c_bot)
            cv.set(x, y, c)
    # 柔和光晕菱形点缀
    for y in range(64):
        for x in range(64):
            if abs(x - 32) + abs(y - 30) < 22 and (x + y) % 4 == 0:
                bg = cv.get(x, y)
                cv.set(x, y, (min(255, bg[0] + 14), min(255, bg[1] + 14), min(255, bg[2] + 14), 255))
    # 边框稍后统一覆盖，确保角色不被盖住边缘时层次清晰
    _ = border_hi, border_dk


def apply_portrait_frame(cv: PixelCanvas, outer: RGBA, hi: RGBA, dk: RGBA) -> None:
    """为 64×64 头像加上复古金属像素倒角边框。"""
    for i in range(64):
        cv.set(i, 0, outer)
        cv.set(i, 63, outer)
        cv.set(0, i, outer)
        cv.set(63, i, outer)
    for i in range(1, 63):
        cv.set(i, 1, hi)
        cv.set(1, i, hi)
        cv.set(i, 62, dk)
        cv.set(62, i, dk)
    # 四角铆钉装饰
    for cx, cy in ((2, 2), (61, 2), (2, 61), (61, 61)):
        cv.set(cx, cy, outer)


def build_haru_portrait() -> Image.Image:
    """绘制 Haru 64×64 精细正脸头像（圆润发腮、银灰额纹、橄榄绿眼、严肃小嘴）。"""
    bg = PixelCanvas(64, 64)
    draw_portrait_bg(
        bg,
        hex_rgba("#384B66"),
        hex_rgba("#27354A"),
        hex_rgba("#1B2433"),
        hex_rgba("#B8C9DF"),
        hex_rgba("#141922"),
    )
    fg = PixelCanvas(64, 64)
    P = HARU

    # 洁净银白胸膛（自然圆弧肩线）
    fg.fill_ellipse(32, 57, 23, 15, lambda x, y, nx, ny: (
        fg.dither(x, y, abs(nx) - 0.58, P["white"], P["silver_lt"])
        if abs(nx) > 0.58
        else fg.dither(x, y, max(0.0, ny + 0.35), P["white_hi"], P["white"])
    ))
    # 胸口轻柔蓬松绒毛层次
    for sx, sy in ((25, 55), (30, 58), (35, 57), (39, 55)):
        fg.set(sx, sy, P["silver_lt"])
        fg.set(sx + 1, sy + 1, P["silver_lt"])
    # 双肩微露银灰毛尖（更圆润自然）
    fg.fill_ellipse(16, 59, 6.5, 8.5, lambda x, y, nx, ny: fg.dither(x, y, -nx * 0.55, P["silver"], P["charcoal"]))
    fg.fill_ellipse(48, 59, 6.5, 8.5, lambda x, y, nx, ny: fg.dither(x, y, nx * 0.55, P["silver"], P["charcoal"]))

    # 双耳（外炭灰渐变、内柔和粉白）
    for side in (-1, 1):
        cx_e = 32 + side * 14
        fg.fill_poly(
            [(cx_e - side * 6, 20), (cx_e + side * 5, 7), (cx_e + side * 9, 25)],
            lambda x, y: P["charcoal_dk"] if y < 13 else fg.dither(x, y, (24 - y) / 14.0, P["silver_lt"], P["charcoal"]),
        )
        fg.fill_poly(
            [(cx_e - side * 3, 21), (cx_e + side * 3.5, 11), (cx_e + side * 6, 23)],
            lambda x, y: P["ear_pink"] if y > 16 else P["ear_pink_dk"],
        )
        # 耳内绒毛白簇
        fg.set(cx_e - side * 1, 20, P["white_hi"])
        fg.set(cx_e, 19, P["white"])

    # 圆润大脸发腮轮廓
    def face_sh(x: int, y: int, nx: float, ny: float) -> RGBA:
        if ny < -0.35:
            return fg.dither(x, y, (-ny - 0.35) / 0.65, P["silver_lt"], P["charcoal"])
        if abs(nx) > 0.72 and ny < 0.25:
            return fg.dither(x, y, (abs(nx) - 0.72) / 0.28, P["silver"], P["charcoal"])
        if ny > 0.18:
            return fg.dither(x, y, max(0.0, ny - 0.55), P["white_hi"], P["white"])
        return fg.dither(x, y, max(0.0, -ny), P["white_hi"], P["silver_lt"])

    fg.fill_ellipse(32, 34, 21, 17, face_sh)
    # 两侧鼓鼓发腮
    fg.fill_ellipse(16, 39, 8.5, 7.5, lambda x, y, nx, ny: fg.dither(x, y, max(0.0, -nx), P["white_hi"], P["silver_lt"]))
    fg.fill_ellipse(48, 39, 8.5, 7.5, lambda x, y, nx, ny: fg.dither(x, y, max(0.0, nx), P["white_hi"], P["silver_lt"]))

    # 额头经典炭灰 M 字纹
    for dx in (-6, -2, 2, 6):
        fg.draw_line(32 + dx, 18, 32 + dx + (1 if dx > 0 else -1 if dx < 0 else 0), 25, P["charcoal"])
    fg.set(32, 20, P["charcoal_dk"])
    fg.set(32, 21, P["charcoal"])
    fg.draw_line(26, 20, 29, 23, P["charcoal_dk"])
    fg.draw_line(38, 20, 35, 23, P["charcoal_dk"])
    # 脸颊淡淡灰斑纹
    for side in (-1, 1):
        fg.draw_line(32 + side * 14, 34, 32 + side * 19, 32, P["silver"])
        fg.draw_line(32 + side * 14, 37, 32 + side * 19, 37, P["silver_lt"])

    # 标志性圆大橄榄绿双眼 + 厚黑眼线
    for side in (-1, 1):
        ex = 32 + side * 9
        ey = 32
        fg.fill_ellipse(ex, ey, 4.8, 4.2, lambda x, y, nx, ny: (
            P["eye_dk"] if ny < -0.3 else (P["eye_hi"] if ny > 0.35 else P["eye"])
        ))
        # 黑眼线全包边（英短灵魂！）
        for ang_i in range(24):
            a = ang_i * math.tau / 24
            lx = int(round(ex + math.cos(a) * 5.0))
            ly = int(round(ey + math.sin(a) * 4.4))
            fg.set(lx, ly, P["liner"])
        # 上眼线加粗（严肃眼神）
        for xx in range(ex - 4, ex + 5):
            fg.set(xx, ey - 4, P["liner"])
        # 黑圆瞳 +  crisp 高光
        fg.fill_ellipse(ex, ey, 2.0, 2.6, lambda x, y, nx, ny: P["pupil"])
        fg.set(ex - 2, ey - 1, P["glint"])
        fg.set(ex - 1, ey - 1, P["glint"])
        fg.set(ex + 2, ey + 2, P["eye_hi"])

    # 砖红带黑边小鼻头
    fg.fill_ellipse(32, 39, 2.8, 1.8, lambda x, y, nx, ny: P["nose_hi"] if ny < 0 else P["nose"])
    fg.draw_line(29, 38, 30, 40, P["outline"])
    fg.draw_line(35, 38, 34, 40, P["outline"])
    fg.draw_line(30, 41, 34, 41, P["outline"])

    # 严肃微撇倒八字小嘴（Haru 的招牌表情）
    fg.set(32, 42, P["outline"])
    fg.set(31, 43, P["outline"])
    fg.set(33, 43, P["outline"])
    fg.set(29, 44, P["outline_hi"])
    fg.set(30, 44, P["outline"])
    fg.set(34, 44, P["outline"])
    fg.set(35, 44, P["outline_hi"])

    # 轮廓线 + 白色细胡须
    fg.apply_outline(P["outline"], light=P["outline_hi"])
    for side in (-1, 1):
        fg.draw_line(32 + side * 6, 41, 32 + side * 16, 40, P["white_hi"])
        fg.draw_line(32 + side * 6, 43, 32 + side * 17, 44, P["white"])

    bg.composite_over(fg)
    # 右下角小银星徽章
    bg.set(55, 8, hex_rgba("#DCE8F7"))
    bg.set(55, 7, hex_rgba("#FFFFFF"))
    bg.set(54, 8, hex_rgba("#FFFFFF"))
    bg.set(56, 8, hex_rgba("#FFFFFF"))
    bg.set(55, 9, hex_rgba("#9AA3AE"))
    apply_portrait_frame(bg, P["outline"], hex_rgba("#C8D4E3"), hex_rgba("#384457"))
    return bg.img


def build_chuyi_portrait() -> Image.Image:
    """绘制 Chuyi 64×64 精细正脸头像（超大奶油狮鬃、黑色猞猁耳尖毛簇、翡翠绿大眼、白嘴套）。"""
    bg = PixelCanvas(64, 64)
    draw_portrait_bg(
        bg,
        hex_rgba("#6E4425"),
        hex_rgba("#4A2B18"),
        hex_rgba("#2E1A10"),
        hex_rgba("#F2CA8A"),
        hex_rgba("#1F120A"),
    )
    fg = PixelCanvas(64, 64)
    P = CHUYI

    # 超大奶油米白狮鬃围脖底座（自然交错的长毛绒簇层次）
    def mane_sh(x: int, y: int, nx: float, ny: float) -> RGBA:
        # 柔和的斜向毛束波纹，取代死板的竖条栅格
        tuft_wave = math.sin((x - 32) * 0.55 + (y - 46) * 0.35)
        if ny > 0.42:
            return P["cream_dk"] if tuft_wave > 0.35 else P["cream_sh"]
        if ny > -0.08:
            return P["cream_hi"] if tuft_wave > 0.55 else fg.dither(x, y, ny + 0.12, P["cream"], P["cream_sh"])
        return fg.dither(x, y, max(0.0, -ny), P["cream_hi"], P["cream"])

    fg.fill_ellipse(32, 53, 25, 16, mane_sh)
    # 狮鬃交错 V 形蓬松长毛簇
    for idx, (sx, sy) in enumerate(((12, 51), (19, 54), (26, 56), (32, 57), (38, 56), (45, 54), (52, 51))):
        fg.fill_poly(
            [(sx - 3, sy - 6), (sx + 3, sy - 6), (sx + (1 if sx < 32 else -1), sy + 5 + (idx % 2))],
            lambda x, y, _sy=sy: P["cream_hi"] if y < _sy - 2 else (P["cream_dk"] if y > _sy + 2 else P["cream"]),
        )
        fg.set(sx - 2, sy, P["cream_sh"])
        fg.set(sx + 1, sy + 2, P["cream_sh"])

    # 双尖耳 + 黑色猞猁耳尖毛簇（超显眼！）
    for side in (-1, 1):
        cx_e = 32 + side * 13
        tip = (cx_e + side * 5, 7)
        fg.fill_poly(
            [(cx_e - side * 5, 22), tip, (cx_e + side * 9, 25)],
            lambda x, y: P["tabby"] if y < 14 else fg.dither(x, y, (25 - y) / 14.0, P["gold"], P["amber_dk"]),
        )
        fg.fill_poly(
            [(cx_e - side * 2, 21), (cx_e + side * 3, 12), (cx_e + side * 6, 23)],
            lambda x, y: P["ear_pink"] if y > 17 else P["ear_pink_dk"],
        )
        # 黑色猞猁耳尖毛簇！
        fg.set(tip[0], tip[1] - 1, P["tuft"])
        fg.set(tip[0] + side, tip[1] - 2, P["tuft"])
        fg.set(tip[0], tip[1] - 2, P["tabby_dk"])
        fg.set(tip[0] + side * 2, tip[1] - 3, P["tuft"])

    # 蓬松金棕虎斑头型
    def c_face_sh(x: int, y: int, nx: float, ny: float) -> RGBA:
        if ny < -0.3:
            return fg.dither(x, y, (-ny - 0.3) / 0.7, P["gold"], P["tabby"])
        if abs(nx) > 0.72:
            return fg.dither(x, y, (abs(nx) - 0.72) / 0.28, P["gold"], P["cream_sh"])
        if ny > 0.28:
            return fg.dither(x, y, max(0.0, ny - 0.28), P["cream_hi"], P["cream"])
        return fg.dither(x, y, max(0.0, -ny), P["gold_hi"], P["gold"])

    fg.fill_ellipse(32, 33, 19, 15.5, c_face_sh)
    # 脸侧蓬松鬃毛绒耳颊
    for side in (-1, 1):
        fg.fill_ellipse(32 + side * 16, 40, 7.5, 7.5,
                        lambda x, y, nx, ny: fg.dither(x, y, abs(nx) * 0.6, P["cream_hi"], P["cream_sh"]))

    # 深栗经典虎斑 M 额纹
    for dx in (-6, -2, 2, 6):
        fg.draw_line(32 + dx, 19, 32 + dx + (1 if dx > 0 else -1 if dx < 0 else 0), 26, P["tabby_dk"])
    fg.draw_line(26, 21, 30, 25, P["tabby"])
    fg.draw_line(38, 21, 34, 25, P["tabby"])
    # 脸颊琥珀深纹
    for side in (-1, 1):
        fg.draw_line(32 + side * 11, 33, 32 + side * 17, 31, P["tabby_dk"])
        fg.draw_line(32 + side * 12, 36, 32 + side * 18, 36, P["tabby"])

    # 圆润明亮纯白嘴套
    fg.fill_ellipse(32, 41, 8.8, 5.4, lambda x, y, nx, ny: P["cream_hi"] if ny < 0.2 else P["cream"])

    # 通透翡翠绿大眼 + 黑眼线
    for side in (-1, 1):
        ex = 32 + side * 8
        ey = 32
        fg.fill_ellipse(ex, ey, 4.9, 4.5, lambda x, y, nx, ny: (
            P["eye_dk"] if ny < -0.35 else (P["eye_hi"] if ny > 0.25 else P["eye"])
        ))
        for ang_i in range(24):
            a = ang_i * math.tau / 24
            lx = int(round(ex + math.cos(a) * 5.1))
            ly = int(round(ey + math.sin(a) * 4.7))
            fg.set(lx, ly, P["liner"])
        for xx in range(ex - 4, ex + 5):
            fg.set(xx, ey - 4, P["liner"])
        fg.fill_ellipse(ex, ey, 2.0, 2.7, lambda x, y, nx, ny: P["pupil"])
        fg.set(ex - 2, ey - 1, P["glint"])
        fg.set(ex - 1, ey - 1, P["glint"])
        fg.set(ex + 2, ey + 2, P["eye_hi"])

    # 砖橘小鼻头 + 黑边
    fg.fill_ellipse(32, 39, 2.8, 1.8, lambda x, y, nx, ny: P["nose_hi"] if ny < 0 else P["nose"])
    fg.draw_line(29, 38, 30, 40, P["outline"])
    fg.draw_line(35, 38, 34, 40, P["outline"])
    fg.draw_line(30, 41, 34, 41, P["outline"])
    # 柔和俏皮 ω 嘴
    fg.set(32, 42, P["outline"])
    fg.set(30, 43, P["outline"])
    fg.set(31, 43, P["outline"])
    fg.set(33, 43, P["outline"])
    fg.set(34, 43, P["outline"])
    fg.set(29, 42, P["outline_hi"])
    fg.set(35, 42, P["outline_hi"])

    fg.apply_outline(P["outline"], light=P["outline_hi"])
    for side in (-1, 1):
        fg.draw_line(32 + side * 6, 41, 32 + side * 17, 39, P["cream_hi"])
        fg.draw_line(32 + side * 6, 43, 32 + side * 18, 44, P["cream"])

    bg.composite_over(fg)
    # 右下角小金火花徽章
    bg.set(55, 8, hex_rgba("#FFD56B"))
    bg.set(55, 7, hex_rgba("#FFF5C2"))
    bg.set(54, 8, hex_rgba("#FFF5C2"))
    bg.set(56, 8, hex_rgba("#FFF5C2"))
    bg.set(55, 9, hex_rgba("#D9822B"))
    apply_portrait_frame(bg, P["outline"], hex_rgba("#EAB86D"), hex_rgba("#52321A"))
    return bg.img


# -------------------- 敌人精灵表 --------------------

def build_mouse_sheet() -> Image.Image:
    """发条机械鼠 96×24（4 帧 × 24×24）。"""
    sheet = Image.new("RGBA", (96, 24), (0, 0, 0, 0))
    steel_hi = hex_rgba("#D2DAE6")
    steel = hex_rgba("#8D99AA")
    steel_dk = hex_rgba("#566070")
    brass_hi = hex_rgba("#F7D56B")
    brass = hex_rgba("#C8942E")
    eye_red = hex_rgba("#FF4D5A")
    eye_hi = hex_rgba("#FFBCC2")
    outline = hex_rgba("#1E2430")

    for f in range(4):
        cv = PixelCanvas(24, 24)
        bob = (0, -1, 0, -1)[f]
        key_open = f in (0, 2)
        # 弹簧尾
        cv.draw_line(2, 16 + bob, 5, 14 + bob, steel_dk)
        cv.draw_line(5, 14 + bob, 6, 17 + bob, steel)
        # 背后旋转黄铜发条钥匙
        cv.draw_line(9, 10 + bob, 9, 6 + bob, brass)
        if key_open:
            cv.fill_ellipse(7, 5 + bob, 2.0, 2.0, lambda x, y, nx, ny: brass_hi if ny < 0 else brass)
            cv.fill_ellipse(11, 5 + bob, 2.0, 2.0, lambda x, y, nx, ny: brass_hi if ny < 0 else brass)
        else:
            cv.fill_rect(8, 3 + bob, 3, 4, brass_hi)
        # 机械鼠圆身
        cv.fill_ellipse(12, 15 + bob, 6.2, 4.4, lambda x, y, nx, ny: (
            steel_hi if ny < -0.35 else (steel_dk if ny > 0.38 else cv.dither(x, y, nx * 0.4 + 0.5, steel, steel_hi))
        ))
        # 尖鼻子与圆耳
        cv.fill_poly([(17, 14 + bob), (21, 16 + bob), (17, 18 + bob)], lambda x, y: steel_hi if y < 16 + bob else steel)
        cv.fill_ellipse(15, 11 + bob, 2.0, 2.0, lambda x, y, nx, ny: hex_rgba("#D69AA6") if nx < 0.2 else steel)
        # 铆钉线
        cv.set(10, 14 + bob, steel_dk)
        cv.set(12, 13 + bob, steel_dk)
        # 红灯电子眼
        cv.set(17, 14 + bob, eye_red)
        cv.set(17, 13 + bob, eye_hi)
        # 底部小滚轮
        w_off = (0, 1, 0, -1)[f]
        cv.fill_ellipse(8 + w_off, 19, 1.8, 1.5, lambda x, y, nx, ny: steel_dk)
        cv.fill_ellipse(15 - w_off, 19, 1.8, 1.5, lambda x, y, nx, ny: steel_dk)
        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 24, 0))
    return sheet


def build_yarn_sheet() -> Image.Image:
    """失控毛线怪 112×28（4 帧 × 28×28）。"""
    sheet = Image.new("RGBA", (112, 28), (0, 0, 0, 0))
    hi = hex_rgba("#FF7A6E")
    mid = hex_rgba("#D64045")
    dk = hex_rgba("#8F2131")
    gold = hex_rgba("#FFD56B")
    eye_dark = hex_rgba("#2B0E17")
    outline = hex_rgba("#2A1219")

    for f in range(4):
        cv = PixelCanvas(28, 28)
        bob = (0, -2, -1, 0)[f]
        # 飘荡毛线头
        tx = 3 if f % 2 == 0 else 2
        cv.draw_line(tx, 18 + bob, 8, 20 + bob, mid)
        cv.draw_line(tx, 18 + bob, tx + 2, 14 + bob, hi)
        # 主体毛线球（带交叉缠绕纹理！）
        def y_sh(x: int, y: int, nx: float, ny: float) -> RGBA:
            band = (int((x + y + f * 2) / 3) % 2 == 0)
            band2 = (int((x - y - f) / 4) % 2 == 0)
            if ny < -0.45 and nx < 0.2:
                return hi if band else mid
            if ny > 0.35 or nx > 0.55:
                return dk if band2 else mid
            return hi if (band and band2) else (dk if not band and not band2 else mid)

        cv.fill_ellipse(14, 15 + bob, 9.2, 8.2, y_sh)
        # 怒目金眼 + 倒八眉
        for ex in (12, 18):
            cv.fill_rect(ex - 1, 13 + bob, 3, 3, gold)
            cv.set(ex + 1, 14 + bob, eye_dark)
        cv.draw_line(10, 11 + bob, 13, 12 + bob, eye_dark)
        cv.draw_line(17, 12 + bob, 20, 11 + bob, eye_dark)
        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 28, 0))
    return sheet


def build_elite_mouse_sheet() -> Image.Image:
    """强化发条鼠（精英）112×28（4 帧 × 28×28）：黑铁紫装甲 + 巨型烈金发条 + 亮银钻头鼻。"""
    sheet = Image.new("RGBA", (112, 28), (0, 0, 0, 0))
    armor_hi = hex_rgba("#826A8E")
    armor = hex_rgba("#52415E")
    armor_dk = hex_rgba("#372A42")
    gold_hi = hex_rgba("#FFE994")
    gold = hex_rgba("#E0A638")
    gold_dk = hex_rgba("#9E681E")
    drill_hi = hex_rgba("#F2F7FF")
    drill = hex_rgba("#AEB9C9")
    red_hi = hex_rgba("#FFB0A8")
    red = hex_rgba("#FF4842")
    outline = hex_rgba("#1A1320")

    for f in range(4):
        cv = PixelCanvas(28, 28)
        bob = (0, -1, 0, -1)[f]
        key_open = f in (0, 2)
        # 尾后火焰喷射小火花 + 粗弹簧尾
        cv.draw_line(2, 18 + bob, 6, 15 + bob, gold_dk)
        cv.draw_line(6, 15 + bob, 7, 19 + bob, armor_hi)
        spark_c = gold_hi if f % 2 == 0 else red
        cv.fill_rect(1, 18 + bob, 2, 2, spark_c)
        cv.set(0, 17 + bob, gold_hi)

        # 巨型双翼烈金发条钥匙（随帧开合旋转）
        cv.draw_line(11, 11 + bob, 11, 6 + bob, gold)
        if key_open:
            cv.fill_ellipse(8, 5 + bob, 2.5, 2.2, lambda x, y, nx, ny: gold_hi if ny < -0.1 else gold)
            cv.fill_ellipse(14, 5 + bob, 2.5, 2.2, lambda x, y, nx, ny: gold_hi if ny < -0.1 else gold)
            cv.set(8, 5 + bob, outline)
            cv.set(14, 5 + bob, outline)
        else:
            cv.fill_rect(9, 2 + bob, 5, 5, gold_hi)
            cv.fill_rect(10, 3 + bob, 3, 3, gold_dk)
            cv.set(11, 4 + bob, gold_hi)

        # 重装甲圆身（深紫黑铁 + 抖动过渡）
        cv.fill_ellipse(13, 17 + bob, 7.6, 5.4, lambda x, y, nx, ny: (
            armor_hi if ny < -0.35 else (armor_dk if ny > 0.35 else cv.dither(x, y, nx * 0.35 + 0.5, armor, armor_hi))
        ))
        # 古铜金背甲镶边与铆钉护盾条
        for xx in range(8, 18):
            cv.set(xx, 13 + bob if xx < 14 else 14 + bob, gold if xx % 2 == 0 else gold_hi)
        cv.draw_line(9, 17 + bob, 16, 17 + bob, gold_dk)
        cv.set(10, 16 + bob, gold_hi)
        cv.set(13, 16 + bob, gold_hi)
        cv.set(15, 16 + bob, gold_hi)

        # 尖锐亮银螺旋钻头鼻（旋转高光条纹）
        stripe_shift = f % 2
        cv.fill_poly(
            [(19, 14 + bob), (26, 17 + bob), (19, 20 + bob)],
            lambda x, y, s=stripe_shift: drill_hi if (x + y + s) % 2 == 0 else drill,
        )
        cv.set(25, 17 + bob, drill_hi)

        # 铁耳配红铜内耳（略向左移以让出凶悍电子眼空间）
        cv.fill_ellipse(14.5, 11 + bob, 2.3, 2.3, lambda x, y, nx, ny: red_hi if nx < 0.0 else gold)

        # 凶悍绯红电子眼 + 发光眼角（眉线位于眼睛上方，不遮挡瞳光）
        cv.fill_rect(16, 15 + bob, 3, 2, red)
        cv.set(17, 15 + bob, red_hi)
        cv.set(18, 15 + bob, hex_rgba("#FFFFFF"))
        cv.draw_line(15, 13 + bob, 18, 14 + bob, outline)
        # 下裙边古铜铆钉点缀，增强金属立体感
        cv.set(11, 20 + bob, gold_dk)
        cv.set(15, 20 + bob, gold_dk)

        # 底部强化滚轮配金轴心
        w_off = (0, 1, 0, -1)[f]
        cv.fill_ellipse(9 + w_off, 22, 2.2, 1.8, lambda x, y, nx, ny: armor_dk)
        cv.set(9 + w_off, 22, gold_hi)
        cv.fill_ellipse(17 - w_off, 22, 2.2, 1.8, lambda x, y, nx, ny: armor_dk)
        cv.set(17 - w_off, 22, gold_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 28, 0))
    return sheet


def build_elite_yarn_sheet() -> Image.Image:
    """静电毛线球（精英）128×32（4 帧 × 32×32）：电紫靛蓝毛线 + 跳跃天蓝电弧 + 闪电金眼。"""
    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    hi = hex_rgba("#9AEBFF")
    mid = hex_rgba("#6E4FD6")
    mid_lt = hex_rgba("#8F73F0")
    dk = hex_rgba("#38237A")
    arc_hi = hex_rgba("#FFFFFF")
    arc = hex_rgba("#5CE1FF")
    eye_gold = hex_rgba("#FFF275")
    eye_dk = hex_rgba("#1A0E38")
    outline = hex_rgba("#1A1030")

    for f in range(4):
        cv = PixelCanvas(32, 32)
        bob = (0, -2, -1, 0)[f]
        # 飘荡双带电毛线头（更短更灵动）
        tx = 4 if f % 2 == 0 else 3
        cv.draw_line(tx, 20 + bob, 7, 21 + bob, mid_lt)
        cv.set(tx, 18 + bob, hi)
        cv.set(tx + 1, 19 + bob, hi)
        cv.draw_line(25, 21 + bob, 28, 19 + bob, mid_lt)
        cv.set(28, 19 + bob, arc)

        # 大体型静电缠绕球体（交叉亮蓝与深靛紫纹理）
        def ey_sh(x: int, y: int, nx: float, ny: float, ff=f) -> RGBA:
            b1 = (int((x + y + ff * 2) / 3) % 2 == 0)
            b2 = (int((x - y - ff) / 4) % 2 == 0)
            if ny < -0.48 and nx < 0.25:
                return hi if b1 else mid_lt
            if ny > 0.35 or nx > 0.55:
                return dk if b2 else mid
            if b1 and b2:
                return mid_lt
            if not b1 and not b2:
                return dk
            return hi if (x + y * 3 + ff) % 11 == 0 else mid

        cv.fill_ellipse(16, 17 + bob, 10.8, 9.6, ey_sh)

        # 亮黄怒目闪电眼 + 锐利倒八眉
        for ex in (13, 20):
            cv.fill_rect(ex - 2, 14 + bob, 4, 4, eye_gold)
            cv.fill_rect(ex - 1, 15 + bob, 2, 2, eye_dk)
            cv.set(ex - 2, 14 + bob, arc_hi)
        cv.draw_line(10, 12 + bob, 15, 14 + bob, eye_dk)
        cv.draw_line(18, 14 + bob, 23, 12 + bob, eye_dk)

        # 外周噼啪跳跃的天蓝静电锯齿电弧
        cv.apply_outline(outline)
        arc_pts = [
            ((4, 10), (7, 7), (9, 10)),
            ((23, 7), (26, 9), (28, 6)),
            ((3, 20), (6, 23), (4, 25)),
            ((25, 22), (28, 25), (29, 21)),
        ]
        for idx, (p0, p1, p2) in enumerate(arc_pts):
            if (idx + f) % 2 == 0:
                cv.draw_line(p0[0], p0[1] + bob, p1[0], p1[1] + bob, arc)
                cv.draw_line(p1[0], p1[1] + bob, p2[0], p2[1] + bob, arc_hi)
            else:
                cv.set(p1[0], p1[1] + bob, arc)
                cv.set(p1[0] + 1, p1[1] + bob - 1, arc_hi)

        sheet.alpha_composite(cv.img, (f * 32, 0))
    return sheet


def build_elite_crown() -> Image.Image:
    """绘制 16×16 像素精英皇冠徽章（鎏金三尖冠 + 绯红宝石 + 天蓝碎钻）。"""
    c = PixelCanvas(16, 16)
    g_hi = hex_rgba("#FFF5B8")
    g_mid = hex_rgba("#F2B830")
    g_dk = hex_rgba("#B8781C")
    ruby_hi = hex_rgba("#FFD1D4")
    ruby = hex_rgba("#FF4E5B")
    ruby_dk = hex_rgba("#B02135")
    gem_c = hex_rgba("#8CF2FF")
    outline = hex_rgba("#2B1A10")

    # 皇冠三尖与底托
    c.fill_poly([(2, 12), (2, 5), (5, 8), (8, 3), (11, 8), (14, 5), (14, 12)], lambda x, y: (
        g_hi if y < 6 or (x < 6 and y < 10) else (g_dk if y >= 11 else g_mid)
    ))
    c.fill_rect(2, 11, 12, 3, g_mid)
    c.fill_rect(2, 13, 12, 1, g_dk)
    c.fill_rect(3, 11, 10, 1, g_hi)
    # 冠尖高光珠
    c.set(2, 4, g_hi)
    c.set(8, 2, g_hi)
    c.set(14, 4, g_hi)
    # 中央红宝石与两侧对称天蓝碎钻
    c.fill_rect(7, 8, 2, 3, ruby)
    c.set(7, 8, ruby_hi)
    c.set(8, 10, ruby_dk)
    c.set(4, 12, gem_c)
    c.set(11, 12, gem_c)
    c.set(7, 12, g_hi)
    c.set(8, 12, g_hi)
    c.apply_outline(outline)
    return c.img


def build_robovac_sheet() -> Image.Image:
    """扫地机器人先锋 144×36（4 帧 × 36×36）。"""
    sheet = Image.new("RGBA", (144, 36), (0, 0, 0, 0))
    top_hi = hex_rgba("#6E7A8C")
    top = hex_rgba("#465061")
    side = hex_rgba("#2D3442")
    cyan_hi = hex_rgba("#9CF5FF")
    cyan = hex_rgba("#29C9DE")
    warn = hex_rgba("#FF5A4E")
    brush = hex_rgba("#E0E8F2")
    outline = hex_rgba("#161B24")

    for f in range(4):
        cv = PixelCanvas(36, 36)
        bob = (0, -1, 0, 1)[f]
        # 旋转侧边扫刷
        ang = f * 0.8
        for bx_o in (-10, 10):
            for k in range(3):
                a = ang + k * (math.tau / 3)
                sx = int(round(18 + bx_o + math.cos(a) * 4.5))
                sy = int(round(27 + math.sin(a) * 2.0))
                cv.draw_line(18 + bx_o, 27, sx, sy, brush)
        # 底部机身厚度
        cv.fill_ellipse(18, 22 + bob, 13.5, 8.2, lambda x, y, nx, ny: (
            cyan if abs(ny - 0.15) < 0.22 and nx > -0.6 else side
        ))
        # 顶部哑光外壳
        cv.fill_ellipse(18, 18 + bob, 13.2, 7.6, lambda x, y, nx, ny: (
            top_hi if ny < -0.4 else cv.dither(x, y, max(0.0, ny + 0.4), top, side)
        ))
        # 激光雷达顶盖
        cv.fill_ellipse(17, 15 + bob, 5.2, 3.2, lambda x, y, nx, ny: (
            top_hi if ny < 0 else side
        ))
        # 危险红灯环（每两帧闪烁）
        led_c = warn if f % 2 == 0 else cyan_hi
        cv.fill_rect(15, 14 + bob, 5, 2, led_c)
        # 前方缓冲灯带（青色发光）
        for x in range(11, 26):
            cv.set(x, 22 + bob, cyan_hi if 16 <= x <= 20 else cyan)
        # 恶搞怒目小面罩
        cv.draw_line(12, 19 + bob, 15, 20 + bob, warn)
        cv.draw_line(24, 19 + bob, 21, 20 + bob, warn)
        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 36, 0))
    return sheet


def build_boss_robovac_sheet() -> Image.Image:
    """
    巨型暴走扫地机器人 Boss（MK-V）384×64（6 帧 × 64×64）：
    - 帧 0-1：一阶段巡航旋转（钛灰蓝重甲 + 青蓝缓冲灯带 + 警示黄黑斜纹护杠）
    - 帧 2-3：蓄力预警/激光雷达升起（红橙警示灯全亮 + 护杠张开微震）
    - 帧 4-5：二阶段过载暴走态（猩红核心暴走 + 排气管喷射烈焰 + 炽红怒目面罩）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#121720")
    hull_hi = hex_rgba("#9AA8BE")
    hull_lt = hex_rgba("#6E7C94")
    hull = hex_rgba("#4A5568")
    hull_dk = hex_rgba("#2B3342")
    hull_dp = hex_rgba("#1D2330")
    brass_hi = hex_rgba("#FFE58F")
    brass = hex_rgba("#E0A638")
    brass_dk = hex_rgba("#8A5B1A")
    hazard_y = hex_rgba("#F7C844")
    hazard_b = hex_rgba("#23252C")
    cyan_hi = hex_rgba("#C2FAFF")
    cyan = hex_rgba("#28CBE0")
    red_hi = hex_rgba("#FFD0C4")
    red = hex_rgba("#FF4242")
    red_dk = hex_rgba("#A81A2B")
    orange = hex_rgba("#FF8B2E")
    brush_hi = hex_rgba("#F4F8FF")
    brush = hex_rgba("#B4C0D2")

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        bob = (0, -1, 0, -2, -1, 0)[f]
        turret_lift = 3 if is_warn else (2 if is_rage else 0)
        shake_x = 1 if f in (3, 5) else 0

        cx = 32 + shake_x
        cy = 34 + bob

        # 1) 后方双排气管与过载喷火（先画在机身背后）
        for ex_side in (-1, 1):
            ex_x = cx + ex_side * 16
            cv.fill_rect(ex_x - 3, 18 + bob, 6, 9, hull_dk)
            cv.fill_rect(ex_x - 2, 18 + bob, 4, 8, hull)
            cv.fill_rect(ex_x - 3, 16 + bob, 6, 2, brass_dk)
            cv.set(ex_x - 2, 16 + bob, brass)
            if is_rage or f == 3:
                fh = 6 if f % 2 == 1 else 4
                cv.fill_ellipse(
                    ex_x,
                    15 + bob - fh * 0.45,
                    2.6,
                    fh * 0.6,
                    lambda x, y, nx, ny: brass_hi if ny > 0.1 else (orange if ny > -0.4 else red),
                )
            elif is_warn:
                cv.fill_rect(ex_x - 2, 14 + bob, 4, 2, orange)

        # 2) 双侧超宽三叶高速旋转扫刷（伸出底盘两侧，增强扫地机辨识度）
        ang = f * 0.92
        brush_arms = []
        for side in (-1, 1):
            bx = cx + side * 22
            by = 49
            cv.fill_ellipse(bx, by, 3.0, 2.0, lambda x, y, nx, ny: brass_dk)
            for k in range(3):
                a = ang * side + k * (math.tau / 3)
                sx = int(round(bx + math.cos(a) * 9.0))
                sy = int(round(by + math.sin(a) * 4.2))
                brush_arms.append((bx, by, sx, sy))
                cv.draw_line(bx, by, sx, sy, brush)
                cv.set(sx, sy, brush_hi)

        # 3) 底部重装厚底盘与履带裙边（带发光能量环）
        strip_hi = red_hi if is_rage else (brass_hi if is_warn else cyan_hi)
        strip_mid = red if is_rage else (orange if is_warn else cyan)

        def base_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
            if abs(ny - 0.16) < 0.22 and abs(nx) < 0.92:
                return strip_hi if abs(nx) < 0.34 else strip_mid
            if ny > 0.48:
                return hull_dp
            return cv.dither(x, y, max(0.0, ny), hull_dk, hull_dp)

        cv.fill_ellipse(cx, cy + 8, 24.5, 13.5, base_shader)

        # 前方重型警示黄黑 45° 斜纹防撞护杠（MK-V 标志辨识点，避开竖条误读）
        for xx in range(cx - 16, cx + 17):
            dx_rel = abs(xx - cx)
            if dx_rel > 15:
                continue
            curve_y = cy + 13 + int(round((1 - (dx_rel / 16.5) ** 2) * 2.6))
            for idx_y in range(3):
                yy = curve_y + idx_y
                is_yellow = ((xx + idx_y + (1 if f % 2 else 0)) // 3) % 2 == 0
                cv.set(xx, yy, hazard_y if is_yellow else hazard_b)
            # 护杠上沿金属高光条
            cv.set(xx, curve_y - 1, hull_lt if dx_rel > 5 else brass)

        # 4) 顶部穹顶重型钛灰装甲壳（5 层色阶 + 2x2 抖动 + 分缝铆钉）
        def top_shader(x: int, y: int, nx: float, ny: float) -> RGBA:
            if ny < -0.52 and nx < 0.4:
                return cv.dither(x, y, max(0.0, ny + 0.85) * 1.4, hull_hi, hull_lt)
            if ny < -0.1:
                return cv.dither(x, y, (ny + 0.52) / 0.42, hull_lt, hull)
            if ny < 0.42:
                return cv.dither(x, y, (ny + 0.1) / 0.52, hull, hull_dk)
            return hull_dp

        cv.fill_ellipse(cx, cy, 24.0, 12.6, top_shader)

        # 装甲板接缝与古铜铆钉（突出重工霸气）
        cv.draw_line(cx - 18, cy + 1, cx - 10, cy - 5, hull_dp)
        cv.draw_line(cx + 18, cy + 1, cx + 10, cy - 5, hull_dp)
        for rx, ry in ((-18, 2), (-14, -3), (-11, 5), (11, 5), (14, -3), (18, 2), (-6, 9), (6, 9)):
            cv.set(cx + rx, cy + ry, brass_hi if is_rage else hull_hi)
            cv.set(cx + rx, cy + ry + 1, hull_dp)

        # 二阶段机体裂缝透出猩红过载熔光
        if is_rage:
            cv.draw_line(cx - 17, cy + 2, cx - 11, cy + 5, red)
            cv.set(cx - 14, cy + 3, red_hi)
            cv.draw_line(cx + 17, cy + 2, cx + 11, cy + 5, red)
            cv.set(cx + 14, cy + 3, red_hi)
            cv.draw_line(cx - 6, cy - 8, cx + 6, cy - 8, orange)

        # 5) 左右重装肩甲角翼
        for side in (-1, 1):
            pts = [
                (cx + side * 14, cy - 4),
                (cx + side * 26, cy - 10),
                (cx + side * 25, cy - 2),
                (cx + side * 18, cy + 2),
            ]
            cv.fill_poly(
                pts,
                lambda x, y, s=side: brass_hi if y < cy - 7 else (brass if y < cy - 4 else brass_dk),
            )

        # 6) 恶搞凶狠电子怒目 V 型面罩（前脸主视觉焦点）
        cv.fill_rect(cx - 12, cy + 1, 24, 6, hull_dp)
        visor_main = red if (is_rage or is_warn) else cyan
        visor_hi = red_hi if (is_rage or is_warn) else cyan_hi
        # 左/右斜压怒眼
        cv.draw_line(cx - 10, cy + 2, cx - 3, cy + 4, visor_main)
        cv.draw_line(cx - 10, cy + 3, cx - 3, cy + 5, visor_hi)
        cv.draw_line(cx + 10, cy + 2, cx + 3, cy + 4, visor_main)
        cv.draw_line(cx + 10, cy + 3, cx + 3, cy + 5, visor_hi)
        # 中央核心能量眼
        cv.fill_rect(cx - 2, cy + 3, 4, 3, red if is_rage else (orange if is_warn else red_dk))
        cv.set(cx - 1, cy + 3, hex_rgba("#FFFFFF") if f % 2 == 0 else visor_hi)
        cv.set(cx, cy + 4, brass_hi if is_rage else visor_hi)

        # 7) 顶部厚重升降式激光雷达炮塔（Lidar Dome）
        ty = cy - 9 - turret_lift
        # 液压升降颈柱
        if turret_lift > 0:
            cv.fill_rect(cx - 5, ty + 3, 10, turret_lift + 4, hull_dk)
            cv.fill_rect(cx - 3, ty + 3, 2, turret_lift + 4, hull_lt)
            cv.fill_rect(cx + 1, ty + 3, 2, turret_lift + 4, red if is_rage else orange)
        cv.fill_ellipse(
            cx,
            ty + 1,
            9.5,
            5.8,
            lambda x, y, nx, ny: hull_hi if ny < -0.45 else (hull_dp if ny > 0.35 else cv.dither(x, y, max(0.0, ny + 0.3), hull_lt, hull)),
        )
        # 炮塔顶圈金色镶边
        cv.draw_line(cx - 7, ty - 2, cx + 7, ty - 2, brass_hi if (is_warn or is_rage) else brass)
        # 旋转激光扫描窗口
        scan_off = (-4, 0, 4, 0, -3, 3)[f]
        cv.fill_rect(cx - 6, ty + 1, 12, 3, hull_dp)
        cv.fill_rect(cx + scan_off - 2, ty + 1, 4, 3, red if (is_rage or f % 2 == 0) else orange)
        cv.set(cx + scan_off - 1, ty + 1, hex_rgba("#FFFFFF"))

        # 顶盖中央警示天线灯珠
        cv.draw_line(cx, ty - 5, cx, ty - 9, brass_dk)
        bulb_c = hex_rgba("#FFFFFF") if f % 2 == 1 and (is_warn or is_rage) else (red if (is_warn or is_rage) else cyan_hi)
        cv.fill_rect(cx - 1, ty - 11, 3, 3, bulb_c)
        cv.set(cx, ty - 10, hex_rgba("#FFFFFF"))

        # 前侧扫刷尖端补绘在底盘外沿，增强旋转动态清晰度
        for bx, by, sx, sy in brush_arms:
            if sy >= by:
                cv.draw_line(int(round((bx + sx) * 0.5)), int(round((by + sy) * 0.5)), sx, sy, brush)
                cv.set(sx, sy, brush_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_icon() -> Image.Image:
    """绘制 20×20 巨型暴走扫地机 Boss 血条左侧头像徽章。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#121720")
    hull_hi = hex_rgba("#9AA8BE")
    hull = hex_rgba("#4A5568")
    hull_dk = hex_rgba("#242B38")
    brass_hi = hex_rgba("#FFE58F")
    brass = hex_rgba("#E0A638")
    red_hi = hex_rgba("#FFD0C4")
    red = hex_rgba("#FF4242")

    # 徽章底盾（暗紫红衬出猩红霸主感 + 外圈古铜内描边）
    cv.fill_ellipse(10, 10, 8.8, 8.4, lambda x, y, nx, ny: brass if nx * nx + ny * ny > 0.78 else (hex_rgba("#4E1F2A") if ny > 0 else hex_rgba("#2D1622")))
    # 双金角肩甲
    cv.fill_poly([(2, 8), (4, 2), (7, 6)], lambda x, y: brass_hi if y < 5 else brass)
    cv.fill_poly([(18, 8), (16, 2), (13, 6)], lambda x, y: brass_hi if y < 5 else brass)
    cv.set(4, 3, hex_rgba("#FFFFFF"))
    cv.set(16, 3, hex_rgba("#FFFFFF"))
    # 钛灰圆形机身缩影
    cv.fill_ellipse(
        10,
        11,
        6.5,
        5.5,
        lambda x, y, nx, ny: hull_hi if ny < -0.35 else (hull_dk if ny > 0.35 else hull),
    )
    # 猩红怒目面罩
    cv.fill_rect(5, 10, 10, 3, hex_rgba("#161B24"))
    cv.draw_line(5, 10, 8, 12, red)
    cv.draw_line(14, 10, 11, 12, red)
    cv.set(6, 11, red_hi)
    cv.set(13, 11, red_hi)
    # 顶部警示灯珠
    cv.fill_rect(9, 4, 2, 2, red)
    cv.set(9, 4, hex_rgba("#FFFFFF"))
    # 底部警示黄条
    cv.fill_rect(7, 15, 6, 1, brass_hi)
    cv.apply_outline(outline)
    return cv.img


def build_boss_vacuum_golem_sheet() -> Image.Image:
    """
    第二位大体型 Boss「雷霆吸尘器魔像 G-IX」384×64（6 帧 × 64×64）：
    - 与 MK-V 低矮圆盘造型鲜明区分：采用直立重甲吸尘魔像 + 透明旋风尘罐胸腔 + 双侧蛇形吸尘软管臂 + 头顶双紫铜特斯拉避雷角
    - 帧 0-1：一阶段巡航踏步（靛紫铁甲 + 青蓝旋风尘罐 + 双角微小电弧）
    - 帧 2-3：蓄力预警/张臂吸尘与落雷引导（双臂高举张口 + 特斯拉双角耀眼金青电芒）
    - 帧 4-5：二阶段「雷暴超频态!」（裂缝迸发紫电青弧 + 炽黄怒目 + 剧烈高频电弧跃动）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#110E1F")
    armor_hi = hex_rgba("#A2A6D8")
    armor_lt = hex_rgba("#6E72AC")
    armor = hex_rgba("#464875")
    armor_dk = hex_rgba("#2B2B4C")
    armor_dp = hex_rgba("#1B1932")
    copper_hi = hex_rgba("#FFD599")
    copper = hex_rgba("#D18547")
    copper_dk = hex_rgba("#7D4422")
    glass_hi = hex_rgba("#D8FAFF")
    glass = hex_rgba("#52D1EC")
    glass_dk = hex_rgba("#1E6F94")
    violet_hi = hex_rgba("#E8C4FF")
    violet = hex_rgba("#9B5CF6")
    violet_dk = hex_rgba("#542B99")
    gold_hi = hex_rgba("#FFF5B8")
    gold = hex_rgba("#FFD24A")
    white = hex_rgba("#FFFFFF")

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        bob = (0, -1, -1, -2, -1, 0)[f]
        shake_x = 1 if f in (3, 5) else 0
        cx = 32 + shake_x
        cy = 34 + bob

        # 1) 底部重装双履带战靴（直立魔像厚实下盘）
        step_l = -1 if f == 0 else (1 if f == 1 else 0)
        step_r = -step_l
        for side, step in ((-1, step_l), (1, step_r)):
            fx = cx + side * 11
            fy = 50 + step
            cv.fill_rect(fx - 7, fy - 4, 14, 7, armor_dp)
            cv.fill_rect(fx - 6, fy - 3, 12, 5, armor_dk)
            cv.fill_rect(fx - 5, fy - 3, 10, 2, armor_lt if side == -1 else armor)
            # 履带齿纹
            for tx in range(fx - 5, fx + 6, 3):
                cv.set(tx, fy + 2, copper if (is_rage or f % 2 == 0) else armor_hi)
            cv.fill_rect(fx - 6, fy - 4, 12, 1, copper_dk)

        # 2) 双侧手风琴波纹吸尘软管臂 + 宽口金属吸嘴护手
        arm_lift = -5 if is_warn else (-3 if is_rage else 0)
        for side in (-1, 1):
            # 肩部黄铜圆环
            sh_x = cx + side * 15
            sh_y = cy - 5
            cv.fill_ellipse(
                sh_x,
                sh_y,
                5.2,
                5.0,
                lambda x, y, nx, ny: copper_hi if ny < -0.35 else (copper_dk if ny > 0.35 else copper),
            )
            # 弯折波纹软管（4 节像素圆环）
            for seg in range(1, 5):
                t = seg / 4.0
                hx = sh_x + side * (5 + t * 5)
                hy = sh_y + 2 + t * 10 + arm_lift * t + (1 if (seg + f) % 2 == 0 else 0)
                cv.fill_ellipse(
                    hx,
                    hy,
                    3.2,
                    2.6,
                    lambda x, y, nx, ny, s=seg: armor_hi if (ny < -0.25 and s % 2 == 0) else (armor_dp if ny > 0.4 else armor),
                )
            # 末端巨型宽口吸嘴护手（左右严格对称的喇叭形吸尘口）
            nx_x = sh_x + side * 10
            nx_y = sh_y + 13 + arm_lift
            nozzle_col = glass_hi if (is_warn or is_rage) else glass
            for dy_n in range(-3, 4):
                yy_n = int(round(nx_y + dy_n))
                col_n = copper_hi if dy_n <= -2 else (copper_dk if dy_n >= 2 else copper)
                x0 = int(round(nx_x - 2)) if side == 1 else int(round(nx_x - 4))
                cv.fill_rect(x0, yy_n, 7, 1, col_n)
            # 喇叭前缘扩口翻边（上下各外扩 1px）
            lip_x = int(round(nx_x + side * 4))
            cv.fill_rect(lip_x - (1 if side == -1 else 0), int(round(nx_y - 4)), 2, 9, copper_dk)
            cv.set(lip_x, int(round(nx_y - 4)), copper_hi)
            # 吸嘴发光负压内口
            mouth_x = int(round(nx_x + side * 5))
            cv.fill_rect(mouth_x, int(round(nx_y - 3)), 1, 7, armor_dp)
            if is_warn or is_rage or f % 2 == 0:
                cv.set(mouth_x, int(round(nx_y - 2)), white if is_rage else nozzle_col)
                cv.set(mouth_x, int(round(nx_y)), glass_hi if is_warn else (gold_hi if is_rage else nozzle_col))
                cv.set(mouth_x, int(round(nx_y + 2)), violet_hi if is_rage else nozzle_col)
            if is_warn:
                # 蓄力吸尘时吸口外侧闪烁负压电风微粒
                cv.set(mouth_x + side * 2, int(round(nx_y - 2 + (f % 2) * 3)), glass_hi)

        # 3) 厚重躯干外甲（带 2x2 有序抖动金属高光与底边护板）
        cv.fill_rect(cx - 14, cy - 12, 28, 25, armor_dp)
        for yy in range(cy - 11, cy + 12):
            for xx in range(cx - 13, cx + 13):
                nx = (xx - cx) / 13.0
                ny = (yy - cy) / 12.0
                if abs(nx) > 0.96 and abs(ny) > 0.85:
                    continue
                if ny < -0.5:
                    c = cv.dither(xx, yy, (ny + 1.0) * 1.4, armor_hi, armor_lt)
                elif ny < 0.2:
                    c = cv.dither(xx, yy, (ny + 0.5) / 0.7, armor_lt, armor)
                else:
                    c = cv.dither(xx, yy, (ny - 0.2) / 0.8, armor, armor_dk)
                cv.set(xx, yy, c)

        # 躯干两侧紫铜加固立柱与铆钉
        for side in (-1, 1):
            px = cx + side * 12
            cv.fill_rect(px - 1, cy - 11, 3, 22, copper_dk)
            cv.fill_rect(px, cy - 10, 1, 20, copper_hi if is_rage else copper)
            for ry in (cy - 8, cy - 1, cy + 6):
                cv.set(px, ry, gold_hi if is_warn or is_rage else copper_hi)

        # 4) 胸腔招牌透明旋风尘罐（内有青紫旋转涡流与电光颗粒）
        tank_cx = cx
        tank_cy = cy + 3
        cv.fill_rect(tank_cx - 9, tank_cy - 6, 18, 13, armor_dp)
        # 罐顶/底铜箍
        cv.fill_rect(tank_cx - 10, tank_cy - 7, 20, 2, copper)
        cv.fill_rect(tank_cx - 7, tank_cy - 7, 8, 1, copper_hi)
        cv.fill_rect(tank_cx - 10, tank_cy + 6, 20, 2, copper_dk)
        cv.fill_rect(tank_cx - 8, tank_cy + 6, 16, 1, copper)

        swirl_phase = f * 1.05
        for yy in range(tank_cy - 5, tank_cy + 6):
            for xx in range(tank_cx - 8, tank_cx + 8):
                dx_n = (xx - tank_cx) / 8.0
                dy_n = (yy - tank_cy) / 5.5
                dist = math.hypot(dx_n, dy_n)
                ang = math.atan2(dy_n, dx_n)
                band = math.sin(ang * 2.0 + dist * 4.5 - swirl_phase * 2.0)
                if is_rage:
                    c = white if (dist < 0.35 and band > 0.2) else (gold_hi if band > 0.55 else (violet_hi if band > 0.0 else (violet if dist < 0.82 else violet_dk)))
                elif is_warn:
                    c = white if dist < 0.28 else (glass_hi if band > 0.4 else (glass if band > -0.2 else violet_dk))
                else:
                    c = glass_hi if (dist < 0.38 and band > 0.1) else (glass if band > 0.15 else (violet if band > -0.4 else glass_dk))
                cv.set(xx, yy, c)
        # 透明玻璃斜高光反光条
        cv.draw_line(tank_cx - 6, tank_cy - 4, tank_cx - 4, tank_cy - 1, white)
        cv.set(tank_cx - 6, tank_cy + 1, glass_hi)

        # 5) 头部魔像怒目面罩（与圆盘扫地机鲜明区别：方形重装头盔 + 发光闪电眼）
        hy = cy - 15
        cv.fill_rect(cx - 11, hy - 5, 22, 11, armor_dp)
        cv.fill_rect(cx - 10, hy - 4, 20, 9, armor)
        cv.fill_rect(cx - 10, hy - 4, 20, 2, armor_hi)
        cv.fill_rect(cx - 10, hy + 4, 20, 1, armor_dk)
        # 眉沿金属护板
        cv.fill_rect(cx - 9, hy - 2, 18, 5, armor_dp)
        eye_main = gold if is_rage else (glass_hi if is_warn else glass)
        eye_edge = violet_hi if is_rage else (violet if is_warn else violet_dk)
        # 倒八字怒目闪电双瞳
        cv.draw_line(cx - 8, hy - 1, cx - 3, hy + 1, eye_edge)
        cv.draw_line(cx - 8, hy, cx - 3, hy + 2, eye_main)
        cv.draw_line(cx + 8, hy - 1, cx + 3, hy + 1, eye_edge)
        cv.draw_line(cx + 8, hy, cx + 3, hy + 2, eye_main)
        cv.set(cx - 5, hy, white)
        cv.set(cx + 5, hy, white)
        # 额心雷纹菱形灯
        cv.fill_rect(cx - 1, hy - 4, 2, 2, gold_hi if (is_warn or is_rage) else violet_hi)

        # 6) 头顶双紫铜特斯拉避雷角（G-IX 核心剪影标志）
        for side in (-1, 1):
            hx_base = cx + side * 7
            # 3 层绝缘瓷盘 + 避雷尖球
            cv.fill_rect(hx_base - 1, hy - 13, 2, 9, copper_dk)
            for ring_y in (hy - 7, hy - 10):
                cv.fill_rect(hx_base - 3, ring_y, 6, 2, copper)
                cv.set(hx_base - 2, ring_y, copper_hi)
            bulb = white if (f % 2 == 1 and (is_warn or is_rage)) else (gold_hi if is_rage else (glass_hi if is_warn else glass))
            cv.fill_rect(hx_base - 2, hy - 16, 4, 4, violet if is_rage else glass_dk)
            cv.fill_rect(hx_base - 1, hy - 15, 2, 2, bulb)

        # 7) 双角之间跳跃的像素闪电弧
        arc_y = hy - 15
        if is_rage or is_warn or f == 1:
            arc_col = gold_hi if is_rage else glass_hi
            mid_y = arc_y - (3 if f % 2 == 0 else 1)
            cv.draw_line(cx - 5, arc_y, cx - 2, mid_y, arc_col)
            cv.draw_line(cx - 2, mid_y, cx + 1, arc_y + 1, white)
            cv.draw_line(cx + 1, arc_y + 1, cx + 5, arc_y - 1, arc_col)

        # 二阶段躯干裂缝透出紫金过载电弧
        if is_rage:
            cv.draw_line(cx - 12, cy - 8, cx - 8, cy - 5, violet_hi)
            cv.set(cx - 10, cy - 6, white)
            cv.draw_line(cx + 12, cy - 8, cx + 8, cy - 5, glass_hi)
            cv.set(cx + 10, cy - 6, white)
            cv.set(cx - 18, cy - 10 + (f % 2) * 3, gold_hi)
            cv.set(cx + 18, cy - 8 - (f % 2) * 2, glass_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_golem_icon() -> Image.Image:
    """绘制 20×20 雷霆吸尘器魔像 G-IX 血条左侧与图鉴头像徽章。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#110E1F")
    armor_hi = hex_rgba("#A2A6D8")
    armor = hex_rgba("#464875")
    armor_dk = hex_rgba("#242342")
    copper_hi = hex_rgba("#FFD599")
    copper = hex_rgba("#D18547")
    glass_hi = hex_rgba("#D8FAFF")
    glass = hex_rgba("#52D1EC")
    violet = hex_rgba("#9B5CF6")
    gold_hi = hex_rgba("#FFF5B8")

    # 徽章底盾（深靛紫衬出青金雷电感 + 古铜边框）
    cv.fill_ellipse(
        10,
        10,
        8.8,
        8.4,
        lambda x, y, nx, ny: copper if nx * nx + ny * ny > 0.78 else (hex_rgba("#2E2154") if ny > 0 else hex_rgba("#1B1638")),
    )
    # 顶两侧紫铜特斯拉避雷角
    for sx in (5, 14):
        cv.fill_rect(sx, 2, 2, 5, copper)
        cv.set(sx, 2, gold_hi)
        cv.set(sx + 1, 3, copper_hi)
    # 顶部电弧连线
    cv.draw_line(7, 3, 10, 1, glass_hi)
    cv.draw_line(10, 1, 13, 3, glass_hi)
    # 方形重装头盔缩影
    cv.fill_rect(5, 6, 10, 7, armor_dk)
    cv.fill_rect(6, 7, 8, 5, armor)
    cv.fill_rect(6, 7, 8, 1, armor_hi)
    # 青金怒目闪电眼
    cv.fill_rect(6, 9, 8, 2, hex_rgba("#151228"))
    cv.draw_line(6, 9, 8, 10, glass)
    cv.draw_line(13, 9, 11, 10, glass)
    cv.set(7, 9, glass_hi)
    cv.set(12, 9, glass_hi)
    # 下方小型旋风尘罐亮条
    cv.fill_rect(6, 13, 8, 3, copper)
    cv.fill_rect(7, 14, 6, 2, violet)
    cv.fill_rect(8, 14, 3, 1, glass_hi)
    cv.apply_outline(outline)
    return cv.img


def build_boss_mecha_hound_sheet() -> Image.Image:
    """
    绘制 384×64（6 列 × 1 行，每帧 64×64）第三位 Boss「机械狗王 K-9」精灵表。
    - 0-1 帧：铁链巡猎踏步（正面俯身四足机械猎犬王、高耸尖耳、赤金尖刺项圈、锯齿钢尾摆动）
    - 2-3 帧：咆哮/锁链蓄力态（前爪低伏压地、大张机械铁颚露白獠牙与炽亮声波核、肩甲排气喷白气）
    - 4-5 帧：二阶段「狂吠猎杀态!」（熔岩绯红过载裂纹、猩红怒目、烈焰尾尖与飞溅火花）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#1A0D10")
    armor_hi = hex_rgba("#C85A56")
    armor_lt = hex_rgba("#9E383C")
    armor = hex_rgba("#6E242B")
    armor_dk = hex_rgba("#45161D")
    armor_dp = hex_rgba("#290E14")
    steel_hi = hex_rgba("#E4EBF2")
    steel = hex_rgba("#9EA8B5")
    steel_dk = hex_rgba("#586170")
    gold_hi = hex_rgba("#FFF0A6")
    gold = hex_rgba("#E6A43E")
    gold_dk = hex_rgba("#9E5E1E")
    flame_hi = hex_rgba("#FFF7CC")
    flame = hex_rgba("#FF7A2E")
    flame_dk = hex_rgba("#D62832")
    steam = hex_rgba("#F2F7FA")

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        bob = -1 if f in (1, 5) else (2 if is_warn else 0)
        cx = 32
        cy = 34 + bob

        # 1) 背后高扬向外甩出的锯齿机械尾（独立清晰于双耳之外，二阶段尾尖喷射炽焰）
        tail_side = -1 if f % 2 == 0 else 1
        tail_base_x = cx + tail_side * 15
        tail_base_y = cy + 2
        for seg in range(1, 6):
            t = seg / 5.0
            tx = int(round(tail_base_x + tail_side * (2 + t * 9.5)))
            ty = int(round(tail_base_y - t * 23))
            cv.fill_ellipse(
                tx,
                ty,
                3.0 - t * 0.6,
                2.5 - t * 0.4,
                lambda x, y, nx, ny: steel_hi if ny < -0.3 else (steel_dk if ny > 0.35 else steel),
            )
            # 机械尾棘刺
            cv.set(tx + tail_side * 2, ty - 1, gold_hi if is_rage else gold)
            if seg == 5:
                if is_rage:
                    # 二阶段烈焰尾尖
                    cv.fill_ellipse(
                        tx + tail_side * 1,
                        ty - 3,
                        3.5,
                        4.0,
                        lambda x, y, nx, ny: flame_hi if ny > 0.1 else (flame if abs(nx) < 0.65 else flame_dk),
                    )
                    cv.set(tx + tail_side * 2, ty - 7, flame_hi)
                else:
                    cv.fill_rect(tx - 2, ty - 3, 4, 4, gold_dk)
                    cv.fill_rect(tx - 1, ty - 2, 2, 2, flame if is_warn else gold_hi)

        # 2) 后足蹲踞重甲（略微暗化钢爪以突出前爪景深与层次）
        for side in (-1, 1):
            hl_x = cx + side * 17
            hl_y = cy + 5
            cv.fill_ellipse(
                hl_x,
                hl_y,
                6.2,
                7.6,
                lambda x, y, nx, ny: (
                    cv.dither(x, y, (ny + 0.8) / 1.5, armor, armor_dp)
                ),
            )
            # 后爪压暗略微抬高收在蹲踞后股下方，突出前腿挺拔修长感
            foot_y = 48 + (1 if (f == 0 and side == 1) or (f == 1 and side == -1) else 0)
            cv.fill_rect(hl_x + (1 if side == 1 else -4), foot_y - 2, 3, 4, steel_dk)
            cv.set(hl_x + (2 if side == 1 else -3), foot_y + 1, steel)

        # 3) 厚重躯干肩甲（倒梯形猛兽胸廓 + 2×2 Bayer 抖动装甲）
        for yy in range(cy - 9, cy + 12):
            half_w = 15 - max(0, int((yy - (cy - 1)) * 0.35))
            for xx in range(cx - half_w, cx + half_w + 1):
                nx = (xx - cx) / max(1.0, half_w)
                ny = (yy - cy) / 11.0
                if abs(nx) > 0.88:
                    c = steel_dk if ny > 0 else steel
                elif ny < -0.4:
                    c = cv.dither(xx, yy, (ny + 0.9) / 0.5, armor_hi, armor_lt)
                elif ny < 0.25:
                    c = cv.dither(xx, yy, (ny + 0.4) / 0.65, armor_lt, armor)
                else:
                    c = cv.dither(xx, yy, (ny - 0.25) / 0.75, armor, armor_dk)
                cv.set(xx, yy, c)

        # 两侧巨型肩甲护盾与散热排气孔
        for side in (-1, 1):
            sh_x = cx + side * 13
            sh_y = cy - 3
            cv.fill_ellipse(
                sh_x,
                sh_y,
                5.8,
                5.0,
                lambda x, y, nx, ny: (
                    steel_hi if ny < -0.45 else (armor_hi if ny < 0 else (armor_dk if ny > 0.45 else armor))
                ),
            )
            cv.set(sh_x + side * 2, sh_y - 2, gold_hi if is_rage or is_warn else gold)
            cv.set(sh_x + side * 2, sh_y + 1, steel_hi)
            # 咆哮/暴走态肩甲喷气
            if is_warn:
                sx_p = sh_x + side * 5
                sy_p = sh_y - 5 - (f % 2) * 2
                cv.fill_rect(sx_p, sy_p, 3, 2, steam)
                cv.set(sx_p + side, sy_p - 1, gold_hi)
            elif is_rage:
                sx_p = sh_x + side * 5
                sy_p = sh_y - 5 - (f % 2) * 2
                cv.fill_rect(sx_p, sy_p, 3, 3, flame)
                cv.set(sx_p + 1, sy_p, flame_hi)

        # 4) 胸心圆形动力炉核（待机暖琥珀 / 蓄力烈橙 / 二阶段炽白熔核）
        core_y = cy + 3
        cv.fill_ellipse(cx, core_y, 5.2, 4.8, lambda x, y, nx, ny: gold_dk if nx * nx + ny * ny > 0.65 else armor_dp)
        cv.fill_ellipse(
            cx,
            core_y,
            3.4,
            3.2,
            lambda x, y, nx, ny: (
                flame_hi if (is_rage or (is_warn and f == 3)) and nx * nx + ny * ny < 0.35
                else flame if (is_rage or is_warn)
                else gold_hi if ny < -0.15
                else gold
            ),
        )
        cv.set(cx - 1, core_y - 1, flame_hi)

        # 5) 双前粗壮机械臂与宽掌利爪（蓄力时低伏外展，踏步时交替抬起，严格对称）
        for side in (-1, 1):
            lift = 0
            if f == 0 and side == -1:
                lift = -2
            elif f == 1 and side == 1:
                lift = -2
            elif is_warn:
                lift = 1
            spread = 12 + (2 if is_warn else 0)
            lx = cx + side * spread
            arm_top = cy + 2
            arm_bot = 55 + lift
            # 钢骨前腿
            cv.fill_rect(lx - 4, arm_top, 8, arm_bot - arm_top, armor_dp)
            cv.fill_rect(lx - 3, arm_top + 1, 6, arm_bot - arm_top - 2, armor_dk)
            cv.fill_rect(lx - 3, arm_top + 1, 2, arm_bot - arm_top - 2, armor_lt)
            # 赤金护膝环
            cv.fill_rect(lx - 4, arm_top + 4, 8, 3, gold)
            cv.fill_rect(lx - 3, arm_top + 4, 5, 1, gold_hi)
            # 宽大机械爪掌 + 三根锐银爪刃
            cv.fill_rect(lx - 5, arm_bot - 4, 10, 5, steel_dk)
            cv.fill_rect(lx - 4, arm_bot - 3, 8, 3, steel)
            cv.fill_rect(lx - 4, arm_bot - 3, 8, 1, steel_hi)
            for claw_x in (lx - 4, lx - 1, lx + 2):
                cv.fill_rect(claw_x, arm_bot + 1, 2, 3, steel_hi)
                cv.set(claw_x, arm_bot + 3, flame if is_rage else steel)

        # 6) 标志性赤金尖刺重装项圈 + 锁链挂环（上移 1px 与肩甲错开清晰层级）
        col_y = cy - 10
        cv.fill_rect(cx - 12, col_y, 24, 4, gold_dk)
        cv.fill_rect(cx - 11, col_y, 22, 2, gold)
        cv.fill_rect(cx - 9, col_y, 15, 1, gold_hi)
        for sp_x in (cx - 10, cx - 5, cx + 5, cx + 10):
            cv.fill_rect(sp_x - 1, col_y + 1, 2, 2, steel_hi)
            cv.set(sp_x, col_y + 3, steel)
        # 项圈正中 K-9 铁链挂环
        cv.fill_rect(cx - 3, col_y + 2, 6, 4, steel_dk)
        cv.fill_rect(cx - 2, col_y + 3, 4, 2, gold_hi if is_warn or is_rage else steel_hi)
        if is_warn:
            # 蓄力锁链外闪银光
            for side in (-1, 1):
                cv.fill_rect(cx + side * 13, col_y + 1 + (f % 2), 3, 2, steel_hi)
                cv.set(cx + side * 15, col_y + 2, gold_hi)

        # 7) 机械猎犬王威猛头颅（双尖折机械狼耳 + 倒八字怒目 + 锯齿獠牙大铁颚）
        hy = cy - 18 + (1 if is_warn else 0)
        # 高耸尖锐机械狼耳
        for side in (-1, 1):
            ex_tip = cx + side * 12
            ex_in = cx + side * 5
            ex_out = cx + side * 13
            cv.fill_poly(
                [(ex_in, hy - 2), (ex_tip, hy - 14), (ex_out, hy - 1)],
                lambda x, y, s=side: (
                    steel_hi if y < hy - 10 else (armor_hi if (x - cx) * s < 9 else armor_dk)
                ),
            )
            # 内耳发光赤金传感器
            cv.draw_line(cx + side * 8, hy - 3, cx + side * 10, hy - 9, flame if is_rage else gold)

        # 主头盔（宽颧骨硬朗机甲造型）
        cv.fill_rect(cx - 11, hy - 5, 22, 12, armor_dp)
        cv.fill_rect(cx - 10, hy - 4, 20, 10, armor)
        cv.fill_rect(cx - 9, hy - 4, 18, 2, armor_hi)
        cv.fill_rect(cx - 10, hy - 2, 20, 4, armor_lt)
        # 额心纵脊钢梁与红宝石瞄准灯
        cv.fill_rect(cx - 2, hy - 5, 4, 6, steel_dk)
        cv.fill_rect(cx - 1, hy - 5, 2, 5, steel)
        cv.fill_rect(cx - 1, hy - 3, 2, 2, flame_hi if is_rage or is_warn else flame)

        # 倒八字烈金/猩红激光怒目
        cv.fill_rect(cx - 9, hy - 1, 7, 4, armor_dp)
        cv.fill_rect(cx + 2, hy - 1, 7, 4, armor_dp)
        eye_main = flame_hi if is_rage else (gold_hi if is_warn else flame)
        eye_edge = flame if is_rage else flame_dk
        cv.draw_line(cx - 8, hy - 1, cx - 3, hy + 1, eye_edge)
        cv.draw_line(cx - 8, hy, cx - 3, hy + 2, eye_main)
        cv.draw_line(cx + 8, hy - 1, cx + 3, hy + 1, eye_edge)
        cv.draw_line(cx + 8, hy, cx + 3, hy + 2, eye_main)
        cv.set(cx - 4, hy + 1, flame_hi)
        cv.set(cx + 4, hy + 1, flame_hi)

        # 吻部与大张机械铁颚（蓄力/二阶段大幅张口暴露炽亮声波喉核与锋利獠牙）
        jaw_open = 4 if is_warn else (3 if is_rage else (1 if f == 1 else 0))
        # 上吻鼻甲
        cv.fill_rect(cx - 7, hy + 3, 14, 4, steel_dk)
        cv.fill_rect(cx - 6, hy + 3, 12, 3, steel)
        cv.fill_rect(cx - 3, hy + 3, 6, 3, armor_dp)
        cv.set(cx - 1, hy + 3, steel_hi)
        # 口腔内声波发射炉
        if jaw_open > 0:
            cv.fill_rect(cx - 6, hy + 6, 12, jaw_open + 1, hex_rgba("#2B0912"))
            if is_warn or is_rage:
                cv.fill_rect(cx - 4, hy + 7, 8, max(1, jaw_open - 1), flame)
                cv.fill_rect(cx - 2, hy + 7, 4, max(1, jaw_open - 1), flame_hi)
        # 上排尖锐獠牙
        for tx in (cx - 5, cx - 2, cx + 1, cx + 4):
            cv.set(tx, hy + 6, steel_hi)
            if abs(tx - cx) >= 4:
                cv.set(tx, hy + 7, flame_hi if is_rage else steel_hi)
        # 下颌钢铁护颚
        jaw_y = hy + 6 + jaw_open
        cv.fill_rect(cx - 6, jaw_y, 12, 4, armor_dp)
        cv.fill_rect(cx - 5, jaw_y + 1, 10, 2, steel)
        cv.set(cx - 4, jaw_y, steel_hi)
        cv.set(cx + 3, jaw_y, steel_hi)

        # 二阶段装甲过载熔岩裂纹与飞溅火星
        if is_rage:
            cv.draw_line(cx - 13, cy - 1, cx - 8, cy + 2, flame)
            cv.set(cx - 10, cy + 1, flame_hi)
            cv.draw_line(cx + 13, cy - 1, cx + 8, cy + 2, flame)
            cv.set(cx + 10, cy + 1, flame_hi)
            cv.set(cx - 20, cy - 10 + (f % 2) * 4, flame_hi)
            cv.set(cx + 20, cy - 8 - (f % 2) * 3, gold_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_hound_icon() -> Image.Image:
    """绘制 20×20 机械狗王 K-9 顶部血条与图鉴头像徽章。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#1A0D10")
    armor_hi = hex_rgba("#C85A56")
    armor = hex_rgba("#6E242B")
    armor_dk = hex_rgba("#3D1319")
    steel_hi = hex_rgba("#E4EBF2")
    steel = hex_rgba("#9EA8B5")
    gold_hi = hex_rgba("#FFF0A6")
    gold = hex_rgba("#E6A43E")
    flame_hi = hex_rgba("#FFF7CC")
    flame = hex_rgba("#FF7A2E")

    # 深炭绯红金属底盾 + 赤金项圈外框
    cv.fill_ellipse(
        10,
        10,
        8.8,
        8.5,
        lambda x, y, nx, ny: gold if nx * nx + ny * ny > 0.78 else (hex_rgba("#451822") if ny > 0 else hex_rgba("#241016")),
    )
    # 尖耸双机械犬耳
    cv.fill_poly([(4, 8), (4, 2), (8, 6)], lambda x, y: steel_hi if y < 4 else armor_hi)
    cv.fill_poly([(15, 8), (15, 2), (11, 6)], lambda x, y: steel_hi if y < 4 else armor_hi)
    # 威猛方硬犬头
    cv.fill_rect(5, 6, 10, 9, armor_dk)
    cv.fill_rect(6, 7, 8, 7, armor)
    cv.fill_rect(6, 7, 8, 1, armor_hi)
    # 倒八字烈金怒目
    cv.fill_rect(6, 9, 8, 2, hex_rgba("#1F0A0E"))
    cv.draw_line(6, 9, 8, 10, flame)
    cv.draw_line(13, 9, 11, 10, flame)
    cv.set(7, 9, flame_hi)
    cv.set(12, 9, flame_hi)
    # 露齿锯齿铁颚 + 炽亮獠牙
    cv.fill_rect(6, 12, 8, 3, steel)
    cv.set(7, 13, flame_hi)
    cv.set(12, 13, flame_hi)
    cv.set(9, 13, hex_rgba("#2B0912"))
    cv.set(10, 13, hex_rgba("#2B0912"))
    # 下缘赤金尖刺项圈高光
    cv.set(6, 16, gold_hi)
    cv.set(10, 16, steel_hi)
    cv.set(13, 16, gold_hi)
    cv.apply_outline(outline)
    return cv.img


def build_boss_nighthawk_sheet() -> Image.Image:
    """
    绘制 384×64（6 列 × 1 行，每帧 64×64）第四位 Boss「星辉夜鹰无人机 O-IV」精灵表。
    - 帧 0..1：星轨巡弋悬停态（双翼轻拍起伏、反重力尾焰轻闪、锐利青辉 V 型护目镜）
    - 帧 2..3：星羽充能蓄力态（双翼后掠大展、羽缘凝聚金青星辉、菱形星核暴胀）
    - 帧 4..5：二阶段「星陨俯冲态!」（装甲洋红过载裂纹、炽金洋红怒目、长青紫尾焰与飞溅星火星尘）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#14182A")
    armor_hi = hex_rgba("#6E82C2")
    armor = hex_rgba("#3B4A7E")
    armor_mid = hex_rgba("#2B3661")
    armor_dk = hex_rgba("#1F2647")
    wing_hi = hex_rgba("#DCE8FA")
    wing_lt = hex_rgba("#A8BAD6")
    wing_mid = hex_rgba("#6A7D9E")
    wing_dk = hex_rgba("#414F6B")
    cyan_hi = hex_rgba("#E0FCFF")
    cyan = hex_rgba("#6CEEFF")
    cyan_dk = hex_rgba("#249CD6")
    gold_hi = hex_rgba("#FFF5B8")
    gold = hex_rgba("#E8B23E")
    gold_dk = hex_rgba("#B07A22")
    mag_hi = hex_rgba("#FFC2E3")
    mag = hex_rgba("#FF5CA8")
    mag_dk = hex_rgba("#B81E6E")

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        alt = f % 2
        cx = 32
        cy = 25 + (1 if alt == 1 and not is_warn else (-1 if is_warn else 0))

        # 1. 底部对称分叉尾舵（置于喷口之间）
        for side in (-1, 1):
            tail_pts = [
                (cx + side * 2, cy + 12),
                (cx + side * 6, cy + 13),
                (cx + side * 4, cy + 23),
                (cx + side * 1, cy + 17),
            ]
            cv.fill_poly(tail_pts, lambda x, y: wing_mid if y < cy + 17 else wing_dk)
            cv.set(cx + side * 3, cy + 21, mag if is_rage else cyan)

        # 2. 双联反重力喷口与窄锐尾焰（紧贴躯干斜下，绝不与外翼飞羽重叠）
        flame_len = 13 if is_rage else (10 if is_warn else 7)
        for side in (-1, 1):
            tx = cx + side * 9
            ty = cy + 14
            # 流线窄锐尾焰
            flame_pts = [
                (tx - 2, ty + 1),
                (tx + 2, ty + 1),
                (tx + side * (1 if alt else 0), ty + flame_len + alt * 2),
            ]
            cv.fill_poly(
                flame_pts,
                lambda x, y, ty0=ty, fl=flame_len: (
                    cyan_hi if y < ty0 + 3
                    else (mag if is_rage and y > ty0 + fl - 4 else (gold_hi if is_warn and y < ty0 + 5 else cyan_dk))
                ),
            )
            cv.set(tx, ty + 2, hex_rgba("#FFFFFF"))
            # 精致金属喷嘴环
            cv.fill_rect(tx - 3, ty - 2, 6, 3, armor_dk)
            cv.fill_rect(tx - 2, ty - 1, 4, 1, wing_lt)
            cv.set(tx - 1, ty, mag_hi if is_rage else cyan_hi)
            cv.set(tx + 1, ty, mag if is_rage else cyan)

        # 3. 凌厉后掠三段式金属夜鹰羽翼（翼展 56px，三根外扩飞羽清晰分叉留暗槽）
        wing_lift = -5 if is_warn else (-3 if is_rage else (1 if alt else -1))
        wing_span = 29 if (is_warn or is_rage) else 27
        for side in (-1, 1):
            # 主上翼板（锐利倒掠三角刃翼）
            main_pts = [
                (cx + side * 7, cy - 5),
                (cx + side * 17, cy - 12 + wing_lift),
                (cx + side * wing_span, cy - 8 + wing_lift),
                (cx + side * (wing_span - 6), cy - 1 + wing_lift // 2),
                (cx + side * 9, cy + 4),
            ]
            cv.fill_poly(
                main_pts,
                lambda x, y, wy=cy - 11 + wing_lift: (
                    wing_hi if y <= wy + 2
                    else cv.dither(x, y, max(0.0, min(1.0, (y - wy) / 13.0)), armor_hi, armor)
                ),
            )
            # 翼前缘鎏金饰边 + 能源光脉
            cv.draw_line(cx + side * 8, cy - 5, cx + side * 17, cy - 11 + wing_lift, gold_hi if is_warn else gold)
            cv.draw_line(
                cx + side * 17,
                cy - 11 + wing_lift,
                cx + side * (wing_span - 1),
                cy - 8 + wing_lift,
                mag_hi if is_rage else (cyan_hi if is_warn else wing_hi),
            )
            # 翼面装甲刻线与星辉节点
            cv.draw_line(cx + side * 11, cy - 2, cx + side * 21, cy - 4 + wing_lift, armor_dk)
            cv.set(cx + side * 16, cy - 4 + wing_lift // 2, mag_hi if is_rage else gold_hi)
            cv.set(cx + side * 17, cy - 4 + wing_lift // 2, mag if is_rage else cyan_hi)
            # 三根牢固焊接于主翼下缘的刀锋金属飞羽（阶梯外甩，留清晰暗槽不悬空）
            feathers = [
                (wing_span - 1, cy - 7 + wing_lift, wing_span - 7, 7),
                (wing_span - 6, cy - 3 + wing_lift // 2, wing_span - 12, 8),
                (wing_span - 11, cy + 1, wing_span - 17, 9),
            ]
            for fx0, fy0, inner_x, dy_tip in feathers:
                tip_pts = [
                    (cx + side * inner_x, fy0 - 1),
                    (cx + side * fx0, fy0 - 1),
                    (cx + side * (fx0 - 2), fy0 + dy_tip),
                    (cx + side * (inner_x - 1), fy0 + dy_tip - 2),
                ]
                cv.fill_poly(
                    tip_pts,
                    lambda x, y, fy_base=fy0, dt=dy_tip: (
                        mag_hi if is_rage and y >= fy_base + dt - 3
                        else (cyan_hi if is_warn and y >= fy_base + dt - 2 else (wing_lt if y <= fy_base + 1 else wing_dk))
                    ),
                )
                cv.draw_line(
                    cx + side * (inner_x + 1),
                    fy0 + 1,
                    cx + side * (fx0 - 2),
                    fy0 + dy_tip - 1,
                    mag if is_rage else (cyan_hi if is_warn else wing_hi),
                )
                cv.set(cx + side * (fx0 - 2), fy0 + max(0, dy_tip - 1), mag_hi if is_rage else cyan_hi)
            # 蓄力态翼尖星芒十字火花
            if is_warn:
                sx = cx + side * (wing_span - 1)
                sy = cy - 8 + wing_lift
                cv.set(sx, sy - 2, cyan_hi)
                cv.set(sx, sy + 2, cyan_hi)
                cv.set(sx + side * 2, sy, gold_hi)

        # 4. 流线型倒三角夜鹰机甲躯干（上宽下收，凌厉轻盈不显胖）
        torso_pts = [
            (cx - 10, cy - 5),
            (cx + 10, cy - 5),
            (cx + 9, cy + 5),
            (cx + 6, cy + 14),
            (cx - 6, cy + 14),
            (cx - 9, cy + 5),
        ]
        cv.fill_poly(
            torso_pts,
            lambda x, y: (
                armor_hi if y <= cy - 3 and abs(x - cx) < 7
                else cv.dither(
                    x,
                    y,
                    max(0.0, min(1.0, ((y - (cy - 4)) / 18.0) * 0.72 + abs(x - cx) / 16.0)),
                    armor,
                    armor_dk,
                )
            ),
        )
        # 肩甲银边高光
        cv.draw_line(cx - 9, cy - 4, cx - 5, cy - 4, wing_lt)
        cv.draw_line(cx + 9, cy - 4, cx + 5, cy - 4, wing_lt)
        # 胸甲利落 1px 鎏金 V 领护条
        cv.draw_line(cx - 8, cy - 1, cx, cy + 9, gold_hi if is_warn else gold)
        cv.draw_line(cx + 8, cy - 1, cx, cy + 9, gold_hi if is_warn else gold)
        cv.draw_line(cx - 8, cy, cx, cy + 10, gold_dk)
        cv.draw_line(cx + 8, cy, cx, cy + 10, gold_dk)

        # 5. 胸口深槽菱形星核反应堆
        core_r = 5 if (is_warn or is_rage) else 4
        # 深靛外槽凸显核心亮度
        slot_pts = [
            (cx, cy + 4 - core_r - 1),
            (cx + core_r + 1, cy + 4),
            (cx, cy + 4 + core_r + 1),
            (cx - core_r - 1, cy + 4),
        ]
        cv.fill_poly(slot_pts, lambda x, y: hex_rgba("#0D1120"))
        core_pts = [
            (cx, cy + 4 - core_r),
            (cx + core_r, cy + 4),
            (cx, cy + 4 + core_r),
            (cx - core_r, cy + 4),
        ]
        cv.fill_poly(
            core_pts,
            lambda x, y: (
                mag_hi if is_rage and abs(x - cx) + abs(y - (cy + 4)) <= 2
                else (mag if is_rage else (cyan_hi if abs(x - cx) + abs(y - (cy + 4)) <= 2 else cyan))
            ),
        )
        cv.set(cx, cy + 4, hex_rgba("#FFFFFF"))

        # 6. 夜鹰机械头冠与双撇掠角侦察耳羽
        for side in (-1, 1):
            ear_pts = [
                (cx + side * 4, cy - 9),
                (cx + side * 12, cy - 18 - (1 if is_rage else 0)),
                (cx + side * 9, cy - 9),
                (cx + side * 5, cy - 5),
            ]
            cv.fill_poly(
                ear_pts,
                lambda x, y: (
                    mag_hi if is_rage and y <= cy - 15
                    else (gold_hi if y <= cy - 15 else (wing_lt if abs(x - cx) > 8 else armor_hi))
                ),
            )
            cv.draw_line(cx + side * 6, cy - 10, cx + side * 11, cy - 17, mag if is_rage else wing_hi)

        # 锐利头盔与额顶星辉金冠标
        cv.fill_ellipse(
            cx,
            cy - 7,
            8.5,
            6.2,
            lambda x, y, nx, ny: (
                armor_hi if ny < -0.45
                else cv.dither(x, y, max(0.0, min(1.0, (ny + 0.5) * 0.8 + abs(nx) * 0.2)), armor, armor_mid)
            ),
        )
        cv.fill_rect(cx - 2, cy - 13, 4, 3, gold_dk)
        cv.fill_rect(cx - 1, cy - 13, 2, 2, gold_hi)
        cv.set(cx, cy - 11, mag_hi if is_rage else cyan_hi)

        # 锐利 V 型电子护目镜面罩
        cv.fill_rect(cx - 7, cy - 8, 14, 4, hex_rgba("#0D1120"))
        eye_c = mag if is_rage else (gold_hi if is_warn else cyan)
        eye_hi_c = hex_rgba("#FFFFFF") if is_warn else (mag_hi if is_rage else cyan_hi)
        cv.draw_line(cx - 6, cy - 7, cx - 2, cy - 5, eye_c)
        cv.draw_line(cx + 6, cy - 7, cx + 2, cy - 5, eye_c)
        cv.set(cx - 5, cy - 7, eye_hi_c)
        cv.set(cx + 5, cy - 7, eye_hi_c)
        cv.set(cx - 3, cy - 6, eye_hi_c)
        cv.set(cx + 3, cy - 6, eye_hi_c)

        # 尖锐金属鹰喙
        beak_pts = [(cx - 3, cy - 4), (cx + 3, cy - 4), (cx, cy)]
        cv.fill_poly(beak_pts, lambda x, y: gold_hi if x <= cx and y <= cy - 2 else gold_dk)
        cv.set(cx, cy - 3, gold)

        # 7. 二阶段翼甲过载洋红裂纹与飞溅星辉粒子
        if is_rage:
            cv.draw_line(cx - 18, cy - 6 + wing_lift, cx - 12, cy - 1, mag)
            cv.set(cx - 15, cy - 3 + wing_lift // 2, mag_hi)
            cv.draw_line(cx + 18, cy - 6 + wing_lift, cx + 12, cy - 1, mag)
            cv.set(cx + 15, cy - 3 + wing_lift // 2, mag_hi)
            cv.set(cx - 24, cy - 14 + alt * 4, cyan_hi)
            cv.set(cx + 24, cy - 12 - alt * 3, gold_hi)
            cv.set(cx - 16, cy + 16 + alt * 2, mag_hi)
            cv.set(cx + 16, cy + 15 - alt * 2, cyan_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_nighthawk_icon() -> Image.Image:
    """绘制 20×20 星辉夜鹰无人机 O-IV 顶部血条与图鉴头像徽章（严格像素中心 9.5 对称）。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#14182A")
    armor_hi = hex_rgba("#6E82C2")
    armor = hex_rgba("#3B4A7E")
    armor_dk = hex_rgba("#1F2647")
    wing_hi = hex_rgba("#DCE8FA")
    cyan_hi = hex_rgba("#E0FCFF")
    cyan = hex_rgba("#6CEEFF")
    gold_hi = hex_rgba("#FFF5B8")
    gold = hex_rgba("#E8B23E")

    # 深午夜靛蓝圆盾底 + 星金边框（严格以 9.5, 9.5 为对称中心）
    cv.fill_ellipse(
        9.5,
        9.5,
        8.6,
        8.6,
        lambda x, y, nx, ny: gold if nx * nx + ny * ny > 0.78 else (hex_rgba("#242E57") if ny > 0 else hex_rgba("#151B38")),
    )
    # 两侧对称展开下翼尖（低于护目镜，不挤脸）
    cv.fill_poly([(3, 11), (6, 10), (6, 14), (4, 13)], lambda x, y: wing_hi if y <= 11 else armor_hi)
    cv.fill_poly([(16, 11), (13, 10), (13, 14), (15, 13)], lambda x, y: wing_hi if y <= 11 else armor_hi)
    # 对称双撇侦察耳羽（整齐收拢于盾缘内）
    cv.fill_poly([(5, 7), (4, 3), (8, 6)], lambda x, y: gold_hi if y <= 4 else armor_hi)
    cv.fill_poly([(14, 7), (15, 3), (11, 6)], lambda x, y: gold_hi if y <= 4 else armor_hi)
    # 居中夜鹰头部面甲（x=6..13 严格对称）
    cv.fill_rect(6, 6, 8, 6, armor_dk)
    cv.fill_rect(6, 6, 8, 4, armor)
    cv.fill_rect(7, 6, 6, 1, armor_hi)
    # 锐利对称星辉青 V 型电子眼
    cv.fill_rect(6, 8, 8, 3, hex_rgba("#0D1120"))
    cv.draw_line(6, 8, 8, 10, cyan)
    cv.draw_line(13, 8, 11, 10, cyan)
    cv.set(7, 8, cyan_hi)
    cv.set(12, 8, cyan_hi)
    # 对称金色尖喙（x=9..10 两列居中）
    cv.fill_rect(8, 11, 4, 1, gold_hi)
    cv.fill_rect(9, 12, 2, 2, gold)
    # 胸前居中发光星核菱晶
    cv.fill_rect(9, 14, 2, 2, cyan_hi)
    cv.set(8, 15, cyan)
    cv.set(11, 15, cyan)
    cv.set(9, 16, gold_hi)
    cv.set(10, 16, gold_hi)
    cv.apply_outline(outline)
    return cv.img


def build_boss_espresso_titan_sheet() -> Image.Image:
    """
    绘制 384×64（6 列 × 1 行，每帧 64×64）第五位高阶 Boss「蒸汽浓缩咖啡泰坦 E-X」精灵表。
    - 帧 0..1：沉稳压煮巡航态（双黄铜活塞足交替起伏、双烟囱轻吐奶白蒸汽、圆弧压力表与琥珀炉眼）
    - 帧 2..3：蒸汽蓄压重锤态（双烟囱剧烈白汽喷涌、高举双浓缩冲煮手柄重臂、胸口金褐锅炉炽亮）
    - 帧 4..5：二阶段「高压萃沸态!」（铆钉缝隙透出炽红绯光、双目转赤金白炽、狂喷绯金高压蒸汽）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#160E0D")
    # 深炭烤焙锅炉装甲（4 层色阶）
    hull_hi = hex_rgba("#6E5850")
    hull = hex_rgba("#4A3A35")
    hull_mid = hex_rgba("#322623")
    hull_dk = hex_rgba("#1F1716")
    # 复古抛光黄铜/古铜构件（4 层色阶）
    brass_hi = hex_rgba("#F7D488")
    brass = hex_rgba("#D99F4F")
    brass_mid = hex_rgba("#A36E31")
    brass_dk = hex_rgba("#6B441C")
    # 炽热琥珀炉光与二阶段赤沸绯光
    amber_hi = hex_rgba("#FFF5B8")
    amber = hex_rgba("#FFB84A")
    amber_dk = hex_rgba("#C76B22")
    boil_hi = hex_rgba("#FFE2A8")
    boil = hex_rgba("#FF573B")
    boil_dk = hex_rgba("#A61C1C")
    # 奶泡蒸汽与咖啡拉花白
    steam_hi = hex_rgba("#FFFFFF")
    steam = hex_rgba("#EFE5D8")
    steam_mid = hex_rgba("#C7B5A2")
    crema = hex_rgba("#C98245")
    crema_dk = hex_rgba("#5E351B")

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        alt = f % 2
        cx = 32
        bob = (1 if alt == 1 else 0) if not is_warn else (-1 if alt == 1 else 0)
        cy = 34 + bob

        # 1. 双侧黄铜后排气管（蒸汽团在 apply_outline 之后独立叠绘，保持无粗黑框的柔雾蒸汽质感）
        for side in (-1, 1):
            px = cx + side * 12
            py_top = cy - 22
            # 黄铜烟囱管身与法兰环
            cv.fill_rect(px - 3, py_top, 6, 13, brass_dk)
            cv.fill_rect(px - 2, py_top, 4, 12, brass_mid)
            cv.fill_rect(px - 2, py_top, 2, 11, brass)
            cv.set(px - 1, py_top + 1, brass_hi)
            # 管口宽沿帽环
            cv.fill_rect(px - 4, py_top - 1, 8, 2, brass_dk)
            cv.fill_rect(px - 3, py_top - 1, 6, 1, brass_hi)
            cv.fill_rect(px - 4, py_top + 4, 8, 2, brass)
            cv.set(px - 3, py_top + 4, brass_hi)
            # 炉口赤红过热内辉
            if is_rage or is_warn:
                cv.fill_rect(px - 2, py_top - 2, 4, 1, boil if is_rage else amber)

        # 2. 双足厚重黄铜蒸汽活塞腿（扎实落地，alternating 迈步）
        for side in (-1, 1):
            step = (1 if (side == -1 and alt == 0) or (side == 1 and alt == 1) else -1) if not is_warn else 0
            lx = cx + side * 11
            ly = 49 + step
            # 活塞连接杆
            cv.fill_rect(lx - 3, 44 + bob, 6, 6, hull_dk)
            cv.fill_rect(lx - 2, 44 + bob, 3, 5, brass_mid)
            cv.set(lx - 1, 45 + bob, brass_hi)
            # 宽大铁靴底盘
            cv.fill_rect(lx - 6, ly, 12, 7, hull_dk)
            cv.fill_rect(lx - 5, ly + 1, 10, 5, hull_mid)
            cv.fill_rect(lx - 5, ly + 1, 10, 2, brass)
            cv.fill_rect(lx - 4, ly + 1, 6, 1, brass_hi)
            # 脚尖铆钉与高温排气口
            cv.set(lx - 4, ly + 4, brass_hi)
            cv.set(lx + 3, ly + 4, brass)
            if is_rage:
                cv.fill_rect(lx - 2, ly + 5, 4, 1, boil)

        # 3. 主锅炉身躯（倒梯形厚重圆角泰坦轮廓，4 层色阶 + 铆钉抖动）
        cv.fill_ellipse(
            cx,
            cy - 1,
            18,
            16,
            lambda x, y, nx, ny: (
                hull_hi if ny < -0.58 and abs(nx) < 0.7
                else (hull if ny < 0.08 and nx < 0.35 else (hull_mid if ny < 0.65 else hull_dk))
            ),
        )
        # 顶穹黄铜圆盖与中心圆弧压力表
        cv.fill_ellipse(
            cx,
            cy - 13,
            15,
            6,
            lambda x, y, nx, ny: brass_hi if ny < -0.45 and nx < 0.3 else (brass if ny < 0.1 else brass_mid),
        )
        cv.fill_rect(cx - 16, cy - 11, 32, 3, brass_dk)
        cv.fill_rect(cx - 15, cy - 11, 30, 2, brass)
        cv.fill_rect(cx - 13, cy - 11, 18, 1, brass_hi)
        # 顶盖中央复古压力表（白表盘 + 指针随阶段摆动红区）
        cv.fill_ellipse(cx, cy - 17, 5, 4.5, lambda x, y, nx, ny: brass_hi if ny < 0 else brass_mid)
        cv.fill_ellipse(cx, cy - 17, 3.2, 2.8, lambda x, y, nx, ny: steam_hi if nx < 0.35 else (boil if nx > 0.35 and ny < 0 else steam))
        if is_rage:
            cv.draw_line(cx, cy - 17, cx + 2, cy - 19, boil_dk)
        elif is_warn:
            cv.draw_line(cx, cy - 17, cx + 1, cy - 19, hex_rgba("#2B1A16"))
        else:
            cv.draw_line(cx, cy - 17, cx - 1, cy - 19, hex_rgba("#2B1A16"))
        cv.set(cx, cy - 17, hex_rgba("#160E0D"))

        # 4. 锅炉胸甲宽黄铜腰带、浓缩萃液玻璃舱与双目视窗
        cv.fill_rect(cx - 16, cy + 5, 32, 4, brass_dk)
        cv.fill_rect(cx - 15, cy + 6, 30, 2, brass)
        cv.fill_rect(cx - 14, cy + 6, 18, 1, brass_hi)
        # 四颗胸甲铆钉
        for rx in (cx - 12, cx - 6, cx + 6, cx + 12):
            cv.set(rx, cy + 7, brass_hi)
            cv.set(rx, cy + 8, hull_dk)

        # 中央浓缩锅炉萃液玻璃窗（可见翻腾的油脂金褐咖啡液面与奶泡）
        cv.fill_rect(cx - 6, cy - 1, 12, 9, brass_dk)
        cv.fill_rect(cx - 5, cy, 10, 7, crema_dk)
        if is_rage:
            cv.fill_rect(cx - 5, cy + 1, 10, 6, boil_dk)
            cv.fill_rect(cx - 5, cy + 2, 10, 3, boil)
            cv.fill_rect(cx - 4, cy + 1, 8, 1, boil_hi)
            cv.set(cx - 2, cy + 4 + alt, amber_hi)
            cv.set(cx + 2, cy + 3 - alt, amber_hi)
        else:
            cv.fill_rect(cx - 5, cy + 3, 10, 4, crema_dk)
            cv.fill_rect(cx - 5, cy + 2, 10, 2, crema)
            cv.fill_rect(cx - 4, cy + 1, 8, 1, steam_hi if is_warn else steam)
            cv.set(cx - 2 + alt, cy + 4, amber_hi if is_warn else brass_hi)
            cv.set(cx + 1 - alt, cy + 5, brass)
        # 玻璃高光斜纹
        cv.set(cx - 4, cy, steam_hi)
        cv.set(cx - 3, cy + 1, steam)

        # 面甲眼槽（深烘烤黑铁横槽 + 炽亮怒目）
        cv.fill_rect(cx - 12, cy - 8, 24, 6, hull_dk)
        cv.fill_rect(cx - 11, cy - 7, 22, 4, hex_rgba("#140B0A"))
        eye_main = boil if is_rage else (amber_hi if is_warn else amber)
        eye_core = amber_hi if is_rage else steam_hi
        eye_edge = boil_dk if is_rage else amber_dk
        for side in (-1, 1):
            ex0 = cx + side * 6 - 3
            cv.fill_rect(ex0, cy - 6, 6, 2, eye_main)
            cv.set(ex0 + (1 if side == -1 else 4), cy - 6, eye_edge)
            cv.set(ex0 + (3 if side == -1 else 2), cy - 6, eye_core)
            # 怒眉斜切角强化 Boss 压迫感
            cv.set(cx + side * 2, cy - 7, hull_mid)
            cv.set(cx + side * 3, cy - 7, brass)
        # 胸前小散热铜格栅（位于下腹）
        for gx in range(cx - 5, cx + 6, 2):
            cv.fill_rect(gx, cy + 10, 1, 3, boil if is_rage else amber_dk)

        # 5. 双臂巨型浓缩冲煮手柄重拳（portafilter hammers）
        for side in (-1, 1):
            arm_lift = -9 if is_warn else (-3 if is_rage else (alt * 2 - 1))
            sx = cx + side * 19
            sy = cy - 4 + (arm_lift // 2)
            # 粗壮肩甲球
            cv.fill_ellipse(
                sx,
                sy,
                5,
                5,
                lambda x, y, nx, ny: brass_hi if ny < -0.4 else (brass if ny < 0.2 else brass_mid),
            )
            # 臂杆（黑胡桃手柄连向重型冲煮粉碗锤）；蓄力帧双锤高举于肩顶外侧拉开动作剪影
            hx = cx + side * (25 if is_warn else 24)
            hy = (cy - 10 + alt) if is_warn else (cy + 5 + arm_lift + (side * alt if is_rage else 0))
            cv.draw_line(sx, sy, hx, hy, brass_dk)
            cv.draw_line(sx - side, sy, hx - side, hy, brass)
            # 巨型冲煮重锤粉碗
            cv.fill_rect(hx - 4, hy - 4, 8, 8, hull_dk)
            cv.fill_rect(hx - 3, hy - 3, 6, 6, hull_mid)
            cv.fill_rect(hx - 3, hy - 3, 6, 2, brass_hi if is_warn else brass)
            cv.fill_rect(hx - 3, hy + 2, 6, 1, brass_mid)
            # 底部双孔分流嘴 + 滚烫液滴/高压光晕
            cv.set(hx - 2, hy + 4, brass_hi)
            cv.set(hx + 2, hy + 4, brass)
            if is_rage or is_warn:
                cv.fill_rect(hx - 2, hy - 1, 4, 2, boil if is_rage else amber)
                cv.set(hx - 1, hy - 1, amber_hi)

        # 6. 二阶段赤沸装甲缝隙裂光（位于主体轮廓内）
        if is_rage:
            cv.draw_line(cx - 12, cy - 2, cx - 8, cy + 3, boil)
            cv.set(cx - 10, cy + 1, boil_hi)
            cv.draw_line(cx + 12, cy - 2, cx + 8, cy + 3, boil)
            cv.set(cx + 10, cy + 1, boil_hi)

        cv.apply_outline(outline)

        # 7. 在黑描边之外独立绘制柔雾蒸汽团（底暖芯、顶奶白，绝不压粗黑边）与轻量火星
        for side in (-1, 1):
            px = cx + side * 12
            py_top = cy - 22
            puff_lift = (alt * 1) + (1 if is_warn or is_rage else 0)
            base_x = px + side * (2 if is_warn or is_rage else 1)
            base_y = py_top - 2 - puff_lift
            if is_rage:
                # 底部绯红→琥珀热汽芯 + 顶部扩散柔白蒸汽云（严格留出 y>=2 顶部呼吸边防平切）
                cv.fill_ellipse(
                    base_x,
                    base_y + 1,
                    4.2,
                    2.6,
                    lambda x, y, nx, ny: amber_hi if ny > 0.25 else (boil_hi if ny > -0.25 else steam),
                )
                cv.fill_ellipse(
                    base_x + side * 2,
                    max(4, base_y - 2 - alt),
                    3.8,
                    2.0,
                    lambda x, y, nx, ny: steam_hi if ny < 0 else (steam if nx * side < 0.3 else steam_mid),
                )
                cv.set(base_x, base_y + 2, boil)
                cv.set(base_x + side * 4, max(2, base_y - 4 - alt), (255, 245, 232, 190))
            elif is_warn:
                cv.fill_ellipse(
                    base_x,
                    base_y,
                    4.2,
                    3.0,
                    lambda x, y, nx, ny: amber_hi if ny > 0.4 else (steam_hi if ny < -0.1 else steam),
                )
                cv.fill_ellipse(
                    base_x + side * 2,
                    base_y - 4 - alt,
                    3.0,
                    2.0,
                    lambda x, y, nx, ny: steam_hi if ny < 0 else steam_mid,
                )
            else:
                cv.fill_ellipse(
                    base_x,
                    base_y,
                    3.2,
                    2.4,
                    lambda x, y, nx, ny: steam_hi if ny < -0.1 else (steam if ny < 0.35 else steam_mid),
                )
                cv.set(base_x + side * 1, base_y - 3 - alt, (255, 250, 242, 180))

        if is_rage:
            cv.set(cx - 21, cy - 15 + alt * 3, amber_hi)
            cv.set(cx + 22, cy - 13 - alt * 2, boil_hi)
            cv.set(cx - 16, cy + 15 - alt * 2, boil)
            cv.set(cx + 16, cy + 16 + alt * 2, amber_hi)
            cv.set(cx - 24, cy - 2 - alt, (255, 214, 130, 210))
            cv.set(cx + 24, cy + 2 + alt, (255, 130, 92, 210))

        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_espresso_icon() -> Image.Image:
    """绘制 20×20 蒸汽浓缩咖啡泰坦 E-X 顶部血条与图鉴头像徽章（严格像素中心 9.5 对称）。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#160E0D")
    hull_hi = hex_rgba("#6E5850")
    hull = hex_rgba("#4A3A35")
    hull_dk = hex_rgba("#241B19")
    brass_hi = hex_rgba("#F7D488")
    brass = hex_rgba("#D99F4F")
    brass_dk = hex_rgba("#8A5B26")
    amber_hi = hex_rgba("#FFF5B8")
    amber = hex_rgba("#FFB84A")
    steam_hi = hex_rgba("#FFFFFF")

    # 深浓缩烘棕圆盾底 + 抛光黄铜边框（对称中心 9.5, 9.5）
    cv.fill_ellipse(
        9.5,
        9.5,
        8.6,
        8.6,
        lambda x, y, nx, ny: brass if nx * nx + ny * ny > 0.78 else (hex_rgba("#2E1D18") if ny > 0 else hex_rgba("#1B1210")),
    )
    # 两侧对称迷你黄铜烟囱
    cv.fill_rect(4, 4, 2, 4, brass_dk)
    cv.fill_rect(4, 4, 1, 3, brass_hi)
    cv.fill_rect(14, 4, 2, 4, brass_dk)
    cv.fill_rect(14, 4, 1, 3, brass_hi)

    # 居中圆拱压力表（x=9..10）
    cv.fill_rect(8, 3, 4, 3, brass)
    cv.fill_rect(9, 4, 2, 1, steam_hi)

    # 居中深炭锅炉面甲（x=5..14 对称）
    cv.fill_rect(5, 6, 10, 7, hull_dk)
    cv.fill_rect(5, 6, 10, 5, hull)
    cv.fill_rect(6, 6, 8, 1, hull_hi)
    # 黄铜额箍
    cv.fill_rect(5, 7, 10, 1, brass_hi)

    # 对称炽亮琥珀双目
    cv.fill_rect(6, 9, 8, 2, hex_rgba("#140B0A"))
    cv.fill_rect(6, 9, 3, 2, amber)
    cv.fill_rect(11, 9, 3, 2, amber)
    cv.set(7, 9, amber_hi)
    cv.set(12, 9, amber_hi)

    # 胸口黄铜萃液窗
    cv.fill_rect(6, 13, 8, 3, brass_dk)
    cv.fill_rect(7, 13, 6, 2, hex_rgba("#C98245"))
    cv.fill_rect(8, 13, 4, 1, steam_hi)
    cv.set(9, 15, amber_hi)
    cv.set(10, 15, amber_hi)
    cv.apply_outline(outline)
    # 独立柔白蒸汽小点（放在描边外，避免白汽被黑边压粗）
    cv.set(4, 2, steam_hi)
    cv.set(5, 3, steam_hi)
    cv.set(14, 3, steam_hi)
    cv.set(15, 2, steam_hi)
    return cv.img


def build_boss_onsen_tanuki_sheet() -> Image.Image:
    """
    绘制 384×64（6 列 × 1 行，每帧 64×64）第六位高阶 Boss「晴雪温泉机械狸猫 T-VI」精灵表。
    - 帧 0..1：踏雪巡游态（桧木雪屐交替迈步、条纹机关大尾轻摆、头顶白手巾与碧绿竹叶微晃、青花炉泛起碧青泉光）
    - 帧 2..3：水炮蓄能态（双肩竹筒水炮抬升聚水、炮口亮起青白水核、金柚耳环与肚炉翻涌沸波）
    - 帧 4..5：二阶段「温泉雾隐态!」（轮廓外飘出无黑描边柔雾岚云与雪星、装甲缝隙透出青岚/赤金幽光、双目转赤金白炽）
    """
    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    outline = hex_rgba("#140E0E")
    # 暖栗桧木铁甲（4 层色阶）
    wood_hi = hex_rgba("#9A7456")
    wood = hex_rgba("#6E4F3A")
    wood_mid = hex_rgba("#4D3526")
    wood_dk = hex_rgba("#2E1F17")
    # 奶油浅毛颊与温泉白手巾
    cream_hi = hex_rgba("#FFFDF7")
    cream = hex_rgba("#F2E8D5")
    cream_mid = hex_rgba("#CEC0A9")
    towel_stripe = hex_rgba("#E08498")
    # 古铜与抛光青铜构件（4 层色阶）
    bronze_hi = hex_rgba("#F0D088")
    bronze = hex_rgba("#C4944A")
    bronze_mid = hex_rgba("#8C652D")
    bronze_dk = hex_rgba("#593E1B")
    # 青翠竹筒水炮与变身竹叶
    bamboo_hi = hex_rgba("#A8E68C")
    bamboo = hex_rgba("#66B055")
    bamboo_mid = hex_rgba("#3D7A36")
    bamboo_dk = hex_rgba("#234B22")
    # 晴雪碧青泉水与青岚二阶段辉光
    aqua_hi = hex_rgba("#E0FCFF")
    aqua = hex_rgba("#62D4E6")
    aqua_mid = hex_rgba("#2B8EA3")
    aqua_dk = hex_rgba("#1A4F63")
    # 金柚爆弹色与二阶段炽绯符光
    yuzu_hi = hex_rgba("#FFF4A8")
    yuzu = hex_rgba("#F5B636")
    yuzu_dk = hex_rgba("#BA6D18")
    rage_hi = hex_rgba("#FFE0C4")
    rage = hex_rgba("#FF624F")
    rage_dk = hex_rgba("#9E1E2B")
    # 深炭狸猫眼罩与尾环
    mask_dk = hex_rgba("#261918")
    mask_mid = hex_rgba("#3D2B28")
    # 柔和温泉白雾（仅用于黑描边之外）
    mist_hi = (255, 255, 255, 232)
    mist = (224, 246, 252, 200)
    mist_aqua = (138, 232, 247, 185)

    for f in range(6):
        cv = PixelCanvas(64, 64)
        is_warn = f in (2, 3)
        is_rage = f in (4, 5)
        alt = f % 2
        cx = 32
        bob = (1 if alt == 1 else 0) if not is_warn else (-1 if alt == 1 else 0)
        cy = 34 + bob

        # 1. 后方蓬松机关条纹狸猫大尾（略微右倾高扬，与右竹筒炮错开剪影更立体）
        tail_wag = (alt * 2 - 1) if not is_warn else (2 if alt == 0 else -1)
        tx1, ty1 = cx + 21, cy + 4 + tail_wag
        tx2, ty2 = cx + 24, cy - 3 + tail_wag
        cv.fill_ellipse(
            tx1,
            ty1 + 2,
            6.2,
            4.8,
            lambda x, y, nx, ny: wood_hi if ny < -0.45 else (wood if ny < 0.2 else wood_mid),
        )
        cv.fill_ellipse(
            tx2,
            ty2 + 1,
            4.8,
            4.0,
            lambda x, y, nx, ny: mask_mid if ny < -0.25 else mask_dk,
        )
        # 清晰深炭×暖栗横环纹与古铜饰环
        cv.draw_line(tx1 - 2, ty1 + 3, tx1 + 4, ty1, mask_dk)
        cv.draw_line(tx1 - 1, ty1 + 1, tx1 + 4, ty1 - 2, wood_hi)
        cv.fill_rect(tx1 - 3, ty1 + 1, 2, 4, bronze_mid)
        cv.set(tx1 - 3, ty1 + 1, bronze_hi)
        if is_rage:
            cv.set(tx2, ty2 - 1, aqua_hi)

        # 2. 双足厚重桧木雪屐底足（交替踏步）
        for side in (-1, 1):
            step = (1 if (side == -1 and alt == 0) or (side == 1 and alt == 1) else -1) if not is_warn else 0
            lx = cx + side * 10
            ly = 50 + step
            # 古铜踝柱
            cv.fill_rect(lx - 3, 45 + bob, 6, 6, wood_dk)
            cv.fill_rect(lx - 2, 45 + bob, 4, 5, bronze_mid)
            cv.set(lx - 1, 46 + bob, bronze_hi)
            # 桧木双齿雪屐底板
            cv.fill_rect(lx - 6, ly, 12, 6, wood_dk)
            cv.fill_rect(lx - 5, ly + 1, 10, 4, wood)
            cv.fill_rect(lx - 5, ly + 1, 10, 1, wood_hi)
            # 古铜包头与雪屐齿缝
            cv.fill_rect(lx - 5, ly + 4, 3, 2, bronze_dk)
            cv.fill_rect(lx + 2, ly + 4, 3, 2, bronze_dk)
            cv.set(lx - 4, ly + 2, aqua_hi if is_rage else bronze_hi)
            cv.set(lx + 3, ly + 2, bronze)
            # 薄雪点缀在屐面前沿
            cv.fill_rect(lx - 3, ly + 1, 4, 1, cream_hi)

        # 3. 敦实桶形木甲身躯（4 层色阶 + 竖木板缝 + 古铜双箍）
        cv.fill_ellipse(
            cx,
            cy + 4,
            17,
            13,
            lambda x, y, nx, ny: (
                wood_hi if ny < -0.5 and abs(nx) < 0.72
                else (wood if ny < 0.08 and nx < 0.4 else (wood_mid if ny < 0.65 else wood_dk))
            ),
        )
        # 竖向木桶板接缝阴影
        for px in (cx - 10, cx - 5, cx + 5, cx + 10):
            cv.draw_line(px, cy - 4, px, cy + 14, wood_dk)
        # 腰部古铜桶箍与四颗铆钉
        cv.fill_rect(cx - 16, cy + 6, 32, 3, bronze_dk)
        cv.fill_rect(cx - 15, cy + 7, 30, 2, bronze)
        cv.fill_rect(cx - 14, cy + 7, 20, 1, bronze_hi)
        for rx in (cx - 13, cx - 8, cx + 8, cx + 13):
            cv.set(rx, cy + 7, bronze_hi)
            cv.set(rx, cy + 8, wood_dk)

        # 中央圆拱青花瓷温泉肚炉（可见碧青翻涌泉水与漂浮金柚核）
        cv.fill_ellipse(
            cx,
            cy + 5,
            8.5,
            7.2,
            lambda x, y, nx, ny: bronze_hi if ny < -0.3 else (bronze if ny < 0.35 else bronze_dk),
        )
        cv.fill_ellipse(
            cx,
            cy + 5,
            6.5,
            5.4,
            lambda x, y, nx, ny: (
                (rage_hi if ny < -0.35 else (rage if ny < 0.25 else rage_dk))
                if is_rage
                else (aqua_hi if ny < -0.45 else (aqua if ny < 0.2 else aqua_mid))
            ),
        )
        # 肚炉内部青海波白纹与金柚核心
        wave_off = alt
        if is_rage:
            cv.fill_ellipse(cx, cy + 5, 3.0, 2.5, lambda x, y, nx, ny: yuzu_hi if ny < 0 else rage_hi)
            # 保留一层冰青沸浪边，呈现温泉水雾与赤金核心的对冲感
            cv.fill_rect(cx - 5, cy + 3, 3, 1, aqua_hi)
            cv.fill_rect(cx + 2, cy + 7, 3, 1, aqua_hi)
            cv.set(cx - 3 + wave_off, cy + 2, aqua)
            cv.set(cx + 3 - wave_off, cy + 8, aqua)
        else:
            cv.fill_rect(cx - 4 + wave_off, cy + 4, 3, 1, aqua_hi)
            cv.fill_rect(cx + 1 - wave_off, cy + 6, 3, 1, aqua_hi)
            cv.fill_ellipse(cx, cy + 4, 2.2, 2.0, lambda x, y, nx, ny: yuzu_hi if ny < 0 else yuzu)
            cv.set(cx, cy + 2, bamboo)
        # 玻璃斜高光
        cv.set(cx - 4, cy + 2, cream_hi)
        cv.set(cx - 3, cy + 1, aqua_hi)

        # 4. 标志性双肩青翠竹筒水炮（左右对称架设，蓄力帧粗壮上扬拉开剪影）
        for side in (-1, 1):
            pivot_x = cx + side * 17
            pivot_y = cy - 4
            # 古铜炮架肩球
            cv.fill_ellipse(
                pivot_x,
                pivot_y,
                4.8,
                4.8,
                lambda x, y, nx, ny: bronze_hi if ny < -0.35 else (bronze if ny < 0.25 else bronze_mid),
            )
            # 粗壮竹筒炮管
            tip_x = cx + side * (25 if is_warn else 24)
            tip_y = (cy - 12 + alt) if is_warn else (cy - 5 - (2 if is_rage else 0) + (side * alt if is_rage else 0))
            for k in range(-3, 4):
                col = bamboo_hi if k <= -2 else (bamboo if k <= 0 else (bamboo_mid if k == 1 else bamboo_dk))
                cv.draw_line(pivot_x, pivot_y + k, tip_x, tip_y + k, col)
            # 竹节中箍与加宽古铜炮口环
            mid_x = (pivot_x + tip_x) // 2
            mid_y = (pivot_y + tip_y) // 2
            cv.fill_rect(mid_x - 2, mid_y - 3, 4, 7, bamboo_dk)
            cv.fill_rect(mid_x - 1, mid_y - 2, 2, 5, bamboo_mid)
            cv.set(mid_x - 1, mid_y - 2, bronze_hi)
            cv.fill_rect(tip_x - 3, tip_y - 4, 6, 8, bronze_dk)
            cv.fill_rect(tip_x - 2, tip_y - 3, 4, 6, bronze_hi if is_warn else bronze)
            # 炮口深孔与蓄能水核
            cv.fill_rect(tip_x + (1 if side > 0 else -2), tip_y - 2, 1, 4, aqua_dk)
            if is_warn or is_rage:
                glow = rage_hi if is_rage and alt == 1 else aqua_hi
                cv.fill_rect(tip_x + (0 if side > 0 else -2), tip_y - 2, 2, 4, aqua if not is_rage else rage)
                cv.set(tip_x + (1 if side > 0 else -1), tip_y - 1, glow)

        # 5. 圆润机械狸猫大头、耳罩与头顶温泉手巾+竹叶
        hx, hy = cx, cy - 11
        # 两侧可爱圆润狸猫耳（外栗褐、内古铜/二阶段赤金）
        for side in (-1, 1):
            ex = hx + side * 10
            ey = hy - 8
            cv.fill_ellipse(
                ex,
                ey,
                4.4,
                4.4,
                lambda x, y, nx, ny: mask_dk if nx * nx + ny * ny > 0.5 else (wood_hi if ny < 0 else wood),
            )
            cv.fill_ellipse(
                ex,
                ey + 1,
                2.2,
                2.2,
                lambda x, y, nx, ny: (yuzu_hi if is_warn else (rage if is_rage else cream)),
            )

        # 主头颅轮廓
        cv.fill_ellipse(
            hx,
            hy,
            13.5,
            9.8,
            lambda x, y, nx, ny: (
                wood_hi if ny < -0.58 and abs(nx) < 0.72
                else (wood if ny < 0.08 and nx < 0.35 else (wood_mid if ny < 0.6 else wood_dk))
            ),
        )
        # 奶油脸颊圆弧与经典深炭狸猫眼罩
        cv.fill_ellipse(hx, hy + 4, 8.2, 4.4, lambda x, y, nx, ny: cream_hi if ny < -0.15 else cream)
        for side in (-1, 1):
            cv.fill_ellipse(hx + side * 5.2, hy - 0.5, 4.5, 3.3, lambda x, y, nx, ny: mask_mid if ny < -0.3 else mask_dk)
        # 发光双目（巡游翠青、蓄力金柚、二阶段赤金白炽）
        eye_main = rage if is_rage else (yuzu if is_warn else aqua)
        eye_core = rage_hi if is_rage else (yuzu_hi if is_warn else aqua_hi)
        for side in (-1, 1):
            ex0 = hx + side * 5 - 2
            cv.fill_rect(ex0, hy - 1, 4, 2, eye_main)
            cv.set(ex0 + (2 if side == -1 else 1), hy - 1, eye_core)
            # 轻微斜压怒眉突出 Boss 气质
            cv.set(hx + side * 2, hy - 2, wood_hi)
            cv.set(hx + side * 3, hy - 3, bronze)
        # 可爱黑小鼻头与咧嘴小獠牙线条
        cv.fill_rect(hx - 1, hy + 2, 2, 2, mask_dk)
        cv.set(hx, hy + 2, wood_hi)
        cv.draw_line(hx - 2, hy + 5, hx + 2, hy + 5, mask_dk)
        cv.set(hx - 2, hy + 4, cream_hi)
        cv.set(hx + 2, hy + 4, cream_hi)
        # 古铜前额徽带（中央嵌微缩金柚印）
        cv.fill_rect(hx - 7, hy - 6, 14, 2, bronze_dk)
        cv.fill_rect(hx - 6, hy - 6, 12, 1, bronze_hi)
        cv.set(hx, hy - 6, yuzu_hi)

        # 头顶折叠雪白温泉手巾卷（粉色横纹）与翠绿变身竹叶
        tw_y = hy - 10
        cv.fill_rect(hx - 6, tw_y, 12, 4, cream_mid)
        cv.fill_rect(hx - 5, tw_y, 10, 3, cream)
        cv.fill_rect(hx - 4, tw_y, 8, 1, cream_hi)
        cv.fill_rect(hx - 3, tw_y + 2, 2, 1, towel_stripe)
        cv.fill_rect(hx + 1, tw_y + 2, 2, 1, towel_stripe)
        # 变身竹叶斜插手巾右侧（严格留出顶部 2px 呼吸边）
        leaf_shift = 1 if alt == 1 else 0
        cv.draw_line(hx + 3, tw_y, hx + 7 + leaf_shift, max(5, tw_y - 3), bamboo_dk)
        cv.fill_ellipse(
            hx + 5 + leaf_shift,
            max(5, tw_y - 2),
            3.2,
            1.7,
            lambda x, y, nx, ny: bamboo_hi if ny < 0 else bamboo,
        )

        # 6. 二阶段「温泉雾隐态」木甲缝隙幽光裂纹
        if is_rage:
            cv.draw_line(cx - 12, cy + 1, cx - 9, cy + 6, aqua)
            cv.set(cx - 10, cy + 3, aqua_hi)
            cv.draw_line(cx + 12, cy + 1, cx + 9, cy + 6, rage)
            cv.set(cx + 10, cy + 3, rage_hi)

        cv.apply_outline(outline)

        # 7. 在黑描边之外独立绘制柔雾温泉岚云、金柚水珠与雪星（绝不压粗黑边，避免遮挡腰带铆钉）
        if is_rage:
            # 脚侧外沿错落飘动的温泉岚云（左右高低微错、半透明柔散）
            cv.fill_ellipse(cx - 21, cy + 16 - alt, 5.2, 2.4, lambda x, y, nx, ny: mist_hi if ny < -0.1 else mist_aqua)
            cv.fill_ellipse(cx - 24, cy + 12 - alt, 3.0, 1.7, lambda x, y, nx, ny: (255, 255, 255, 195) if ny < 0 else (180, 240, 250, 150))
            cv.fill_ellipse(cx + 21, cy + 15 + alt, 4.8, 2.3, lambda x, y, nx, ny: mist_hi if ny < -0.1 else mist_aqua)
            cv.fill_ellipse(cx + 25, cy + 11 + alt, 2.8, 1.6, lambda x, y, nx, ny: (255, 255, 255, 190) if ny < 0 else (180, 240, 250, 145))
            # 漂浮微光雪星与青岚火花
            cv.set(cx - 22, cy - 16 + alt * 2, aqua_hi)
            cv.set(cx + 22, cy - 18 - alt, mist_hi)
            cv.set(cx - 17, max(3, cy - 23 + alt), mist_aqua)
            cv.set(cx + 15, max(3, cy - 22 - alt), yuzu_hi)
            cv.set(cx - 27, cy + 3 - alt * 2, mist_hi)
            cv.set(cx + 27, cy + 2 + alt * 2, aqua_hi)
        elif is_warn:
            for side in (-1, 1):
                tip_x = cx + side * 26
                tip_y = cy - 17 + alt
                cv.fill_ellipse(tip_x, max(4, tip_y), 3.0, 2.0, lambda x, y, nx, ny: mist_hi if ny < 0 else mist_aqua)
                cv.set(tip_x + side * 2, max(2, tip_y - 3), aqua_hi)
        else:
            # 巡游态头顶轻飘一缕温泉热汽微点
            cv.set(cx - 6 - alt, max(3, hy - 14), mist)
            cv.set(cx - 5, max(2, hy - 16 - alt), (255, 255, 255, 175))
            cv.set(cx + 18, cy + 8 - alt * 2, (224, 246, 252, 165))

        sheet.alpha_composite(cv.img, (f * 64, 0))
    return sheet


def build_boss_onsen_icon() -> Image.Image:
    """绘制 20×20 晴雪温泉机械狸猫 T-VI 顶部血条与图鉴头像徽章（严格像素中心 9.5 对称）。"""
    cv = PixelCanvas(20, 20)
    outline = hex_rgba("#140E0E")
    wood_hi = hex_rgba("#9A7456")
    wood = hex_rgba("#6E4F3A")
    wood_dk = hex_rgba("#3D281D")
    cream_hi = hex_rgba("#FFFDF7")
    cream = hex_rgba("#F2E8D5")
    bronze_hi = hex_rgba("#F0D088")
    bronze = hex_rgba("#C4944A")
    mask_dk = hex_rgba("#261918")
    aqua_hi = hex_rgba("#E0FCFF")
    aqua = hex_rgba("#62D4E6")
    yuzu_hi = hex_rgba("#FFF4A8")
    bamboo_hi = hex_rgba("#A8E68C")
    bamboo = hex_rgba("#66B055")

    # 深靛雪夜圆盾底 + 古铜边框（对称中心 9.5, 9.5，微收半径留出干净四边呼吸）
    cv.fill_ellipse(
        9.5,
        9.5,
        8.2,
        8.2,
        lambda x, y, nx, ny: bronze if nx * nx + ny * ny > 0.76 else (hex_rgba("#1F3242") if ny > 0 else hex_rgba("#142230")),
    )
    # 两侧对称圆耳
    cv.fill_ellipse(5, 6, 2.1, 2.1, lambda x, y, nx, ny: wood_hi if ny < 0 else wood)
    cv.fill_ellipse(14, 6, 2.1, 2.1, lambda x, y, nx, ny: wood_hi if ny < 0 else wood)
    cv.set(5, 6, cream)
    cv.set(14, 6, cream)

    # 居中雪白温泉手巾卷（x=6..13 对称）与翠绿竹叶尖
    cv.fill_rect(6, 3, 8, 3, cream)
    cv.fill_rect(7, 3, 6, 1, cream_hi)
    cv.set(8, 5, hex_rgba("#E08498"))
    cv.set(11, 5, hex_rgba("#E08498"))
    cv.set(9, 2, bamboo_hi)
    cv.set(10, 2, bamboo)

    # 对称圆润狸猫头面（x=5..14, y=6..13）
    cv.fill_rect(5, 7, 10, 6, wood_dk)
    cv.fill_rect(6, 6, 8, 7, wood)
    cv.fill_rect(6, 6, 8, 1, wood_hi)
    # 额头古铜箍与中心金柚印
    cv.fill_rect(6, 7, 8, 1, bronze_hi)
    cv.fill_rect(9, 7, 2, 1, yuzu_hi)
    # 奶油脸颊与深炭双侧眼罩
    cv.fill_rect(6, 11, 8, 2, cream)
    cv.fill_rect(7, 13, 6, 1, cream)
    cv.fill_rect(5, 8, 4, 3, mask_dk)
    cv.fill_rect(11, 8, 4, 3, mask_dk)
    # 严格镜像对称的碧青发光双目与小黑鼻
    cv.fill_rect(6, 9, 2, 2, aqua)
    cv.fill_rect(12, 9, 2, 2, aqua)
    cv.set(7, 9, aqua_hi)
    cv.set(12, 9, aqua_hi)
    cv.fill_rect(9, 11, 2, 1, mask_dk)
    # 胸底青海波水弧
    cv.fill_rect(7, 14, 6, 2, aqua)
    cv.fill_rect(8, 14, 4, 1, aqua_hi)
    cv.apply_outline(outline)
    # 描边外两侧对称飘柔白雾点
    cv.set(3, 13, (255, 255, 255, 225))
    cv.set(4, 14, (224, 246, 252, 200))
    cv.set(15, 14, (224, 246, 252, 200))
    cv.set(16, 13, (255, 255, 255, 225))
    return cv.img


# -------------------- 场景障碍与道具 --------------------

def build_props_sheet() -> Image.Image:
    """
    场景道具精灵表 480×48：
    - (0, 16, 32, 32)：完整纸箱
    - (32, 16, 32, 32)：破损纸箱
    - (64, 0, 40, 48)：猫爬架
    - (104, 28, 20, 20)：毛线球装饰障碍
    - (124, 20, 36, 28)：猫窝
    - (160, 16, 32, 32)：深夜书房完整小书堆
    - (192, 16, 32, 32)：深夜书房歪斜破损小书堆
    - (224, 16, 32, 32)：暮光阳台完整小陶花盆
    - (256, 16, 32, 32)：暮光阳台裂纹破损小陶花盆
    - (288, 16, 32, 32)：暖阳温室完整青釉山茶花盆栽
    - (320, 16, 32, 32)：暖阳温室裂纹破损青釉山茶花盆栽
    - (352, 16, 32, 32)：雨夜咖啡角完整陶瓷马克杯（拉花拿铁 + 暖白热气）
    - (384, 16, 32, 32)：雨夜咖啡角裂纹破损陶瓷马克杯（豁口 + 洒出咖啡渍与碎瓷片）
    - (416, 16, 32, 32)：晴雪温泉完整桧木柚子汤桶（铜箍 + 泉水柚子 + 手巾 + 暖雾）
    - (448, 16, 32, 32)：晴雪温泉裂纹破损桧木柚子汤桶（豁口泄泉 + 歪斜柚子 + 碎木片）
    """
    sheet = Image.new("RGBA", (480, 48), (0, 0, 0, 0))
    outline = hex_rgba("#302016")

    def draw_box(damaged: bool) -> Image.Image:
        cv = PixelCanvas(32, 32)
        c_top = hex_rgba("#DEB37D")
        c_front = hex_rgba("#BE8A52")
        c_side = hex_rgba("#9A693A")
        tape = hex_rgba("#F2DFBA")
        tape_dk = hex_rgba("#CEB485")
        # 顶面
        cv.fill_rect(4, 6, 24, 9, c_top)
        # 前面
        cv.fill_rect(4, 15, 24, 14, c_front)
        cv.fill_rect(4, 26, 24, 3, c_side)
        # 顶面封箱折缝与胶带
        cv.draw_line(4, 10, 27, 10, c_side)
        cv.fill_rect(14, 6, 4, 14, tape)
        cv.fill_rect(14, 15, 4, 5, tape_dk)
        # 小猫爪印刷标志
        cv.set(9, 21, c_side)
        cv.set(10, 20, c_side)
        cv.set(11, 21, c_side)
        cv.set(10, 22, c_side)
        cv.set(9, 22, c_side)
        if damaged:
            # 撕裂口与抓痕
            cv.draw_line(6, 7, 11, 13, outline)
            cv.draw_line(20, 17, 25, 23, outline)
            cv.draw_line(22, 16, 26, 21, outline)
            cv.fill_rect(22, 6, 6, 4, (0, 0, 0, 0))
            cv.draw_line(20, 10, 25, 13, c_top)
        cv.apply_outline(outline)
        return cv.img

    # 猫爬架 40×48
    tower = PixelCanvas(40, 48)
    wood_hi = hex_rgba("#E0BF93")
    wood = hex_rgba("#BC9161")
    wood_dk = hex_rgba("#8E643B")
    sisal = hex_rgba("#D6BE96")
    sisal_dk = hex_rgba("#AD9269")
    plush_hi = hex_rgba("#F2E5D5")
    plush = hex_rgba("#D7C3AB")
    pom = hex_rgba("#E06D65")
    # 底座
    tower.fill_rect(4, 37, 32, 8, wood)
    tower.fill_rect(4, 42, 32, 3, wood_dk)
    tower.fill_rect(4, 37, 32, 2, plush_hi)
    # 麻绳立柱（左右双柱）
    for px in (9, 26):
        tower.fill_rect(px, 14, 5, 23, sisal)
        for yy in range(15, 37, 2):
            tower.draw_line(px, yy, px + 4, yy, sisal_dk)
    # 中间平台
    tower.fill_rect(6, 24, 18, 4, plush)
    tower.fill_rect(6, 26, 18, 2, wood_dk)
    # 顶部圆窝
    tower.fill_rect(12, 8, 22, 7, plush)
    tower.fill_rect(14, 7, 18, 3, plush_hi)
    tower.fill_rect(12, 13, 22, 2, wood_dk)
    # 悬挂毛球
    tower.draw_line(28, 15, 28, 21, outline)
    tower.fill_ellipse(28, 22, 2.5, 2.5, lambda x, y, nx, ny: hex_rgba("#FF9B92") if ny < 0 else pom)
    tower.apply_outline(outline)

    # 场景毛线球 20×20
    yarn = PixelCanvas(20, 20)
    yarn.fill_ellipse(10, 10, 7.2, 7.0, lambda x, y, nx, ny: (
        hex_rgba("#76C1A6") if (x + y) % 4 == 0 else (hex_rgba("#3D8B74") if ny > 0.35 else hex_rgba("#52A68C"))
    ))
    yarn.draw_line(3, 15, 1, 18, hex_rgba("#52A68C"))
    yarn.apply_outline(hex_rgba("#1F3F36"))

    # 猫窝 36×28
    bed = PixelCanvas(36, 28)
    bed.fill_ellipse(18, 16, 15.2, 9.8, lambda x, y, nx, ny: (
        hex_rgba("#D66E5E") if ny > 0.25 else hex_rgba("#EB9482")
    ))
    bed.fill_ellipse(18, 15, 10.6, 5.8, lambda x, y, nx, ny: (
        hex_rgba("#F2E5D2") if ny < 0 else hex_rgba("#DAC8B0")
    ))
    bed.apply_outline(outline)

    def draw_book_stack(damaged: bool) -> Image.Image:
        """绘制深夜书房精装小书堆（4 层厚硬皮书 + 金箔书脊 + 亮白书页 + 丝带书签）。"""
        cv = PixelCanvas(32, 32)
        paper_hi = hex_rgba("#FAF4E6")
        paper_md = hex_rgba("#E3D4B7")
        paper_dk = hex_rgba("#BDA988")
        gold = hex_rgba("#E8C474")
        ribbon = hex_rgba("#D94A56")

        def draw_book(x: int, y: int, w: int, h: int, spine: str, spine_hi: str, spine_dk: str, cover: str, flip_pages: bool = False) -> None:
            # 顶面硬皮封面
            cv.fill_rect(x, y, w, 3, hex_rgba(cover))
            cv.fill_rect(x + 1, y, max(1, w - 2), 1, hex_rgba(spine_hi))
            if flip_pages:
                # 右/左侧露出分层白书页
                cv.fill_rect(x + w - 5, y + 3, 5, h, paper_md)
                cv.fill_rect(x + w - 5, y + 3, 4, 1, paper_hi)
                cv.fill_rect(x + w - 5, y + 3 + max(1, h - 2), 4, 1, paper_dk)
                cv.fill_rect(x, y + 3, w - 5, h, hex_rgba(spine))
                cv.fill_rect(x, y + 3, 2, h, hex_rgba(spine_hi))
                cv.fill_rect(x + w - 7, y + 3, 2, h, hex_rgba(spine_dk))
                # 金箔双竖纹装饰
                cv.fill_rect(x + 4, y + 3, 1, h, gold)
                cv.fill_rect(x + w - 10, y + 3, 1, h, gold)
            else:
                cv.fill_rect(x, y + 3, 5, h, paper_md)
                cv.fill_rect(x, y + 3, 4, 1, paper_hi)
                cv.fill_rect(x + 5, y + 3, w - 5, h, hex_rgba(spine))
                cv.fill_rect(x + 5, y + 3, 2, h, hex_rgba(spine_hi))
                cv.fill_rect(x + w - 2, y + 3, 2, h, hex_rgba(spine_dk))
                cv.fill_rect(x + 9, y + 3, 1, h, gold)
                cv.fill_rect(x + w - 5, y + 3, 1, h, gold)

        # 底层：厚宝蓝大部头（y=22..29）
        draw_book(4, 22, 24, 5, "#2F4E85", "#4D74B5", "#1F345B", "#3C619E", flip_pages=True)
        # 第二层：墨绿精装（y=16..22）
        off2 = 2 if damaged else 0
        draw_book(5 + off2, 16, 22, 4, "#356B52", "#519172", "#224635", "#438063", flip_pages=False)
        # 第三层：绯红典籍（y=11..16，破损态大幅右滑并露页）
        off3 = -3 if damaged else 0
        draw_book(6 + off3, 11, 20, 3, "#963E4A", "#BF5E6B", "#692831", "#AD4B58", flip_pages=True)
        # 顶层：暖琥珀小册（y=6..11，破损态倾斜半悬）
        if damaged:
            draw_book(10, 5, 16, 3, "#C48A3E", "#E3AD62", "#8E5E24", "#D9A154", flip_pages=False)
            # 翘起滑落的白书页（斜角折页感）与散落纸角
            cv.fill_rect(4, 10, 5, 1, paper_hi)
            cv.fill_rect(3, 9, 3, 1, paper_hi)
            cv.fill_rect(5, 11, 3, 1, paper_md)
            cv.fill_rect(25, 24, 4, 1, paper_hi)
            cv.fill_rect(26, 25, 3, 1, paper_md)
            # 斜甩出的红丝带书签
            cv.fill_rect(21, 9, 2, 2, ribbon)
            cv.fill_rect(22, 11, 2, 2, ribbon)
            cv.set(23, 13, ribbon)
        else:
            draw_book(8, 6, 16, 3, "#C48A3E", "#E3AD62", "#8E5E24", "#D9A154", flip_pages=False)
            # 垂落的绯红丝带书签
            cv.fill_rect(18, 9, 2, 5, ribbon)
            cv.set(18, 14, ribbon)
            # 顶书封皮精致烫金菱纹
            cv.fill_rect(14, 7, 4, 1, gold)
            cv.set(15, 6, gold)
            cv.set(16, 8, gold)

        cv.apply_outline(hex_rgba("#241712"))
        return cv.img

    def draw_planter(damaged: bool) -> Image.Image:
        """绘制暮光阳台暖赤陶花盆（4 层陶土明暗 + 龟背叶簇 + 暖粉/奶油小花）。"""
        cv = PixelCanvas(32, 32)
        pot_hi = hex_rgba("#E09475")
        pot_md = hex_rgba("#BF694E")
        pot_dk = hex_rgba("#8A4331")
        pot_sh = hex_rgba("#612C22")
        soil = hex_rgba("#4A3026")
        soil_hi = hex_rgba("#6B4736")
        leaf_dk = hex_rgba("#2D5E3F")
        leaf_md = hex_rgba("#4A8759")
        leaf_hi = hex_rgba("#76BA74")
        leaf_top = hex_rgba("#A6E08D")
        petal_pk = hex_rgba("#FF99B2")
        petal_cr = hex_rgba("#FFF0A6")
        flower_mid = hex_rgba("#FFD166")

        # 盆身梯形（y=17..28）
        for y in range(17, 29):
            inset = (y - 17) // 3
            x0 = 8 + inset
            w = 16 - inset * 2
            for x in range(x0, x0 + w):
                if x < x0 + 3:
                    col = pot_hi
                elif x >= x0 + w - 4:
                    col = pot_dk if x < x0 + w - 2 else pot_sh
                else:
                    col = pot_md
                if y >= 27:
                    col = pot_sh
                cv.set(x, y, col)
        # 翻边盆口
        cv.fill_rect(6, 14, 20, 4, pot_md)
        cv.fill_rect(6, 14, 15, 2, pot_hi)
        cv.fill_rect(22, 14, 4, 4, pot_dk)
        cv.fill_rect(6, 17, 20, 1, pot_sh)
        # 盆口泥土
        cv.fill_rect(8, 13, 16, 2, soil)
        cv.fill_rect(10, 13, 5, 1, soil_hi)

        def draw_flower(fx: int, fy: int, petal: tuple[int, int, int, int]) -> None:
            # 十字花瓣小花（3×3 外展 4 瓣 + 暖黄花心，远看比方块更灵动）
            cv.set(fx, fy - 1, petal)
            cv.set(fx, fy + 1, petal)
            cv.set(fx - 1, fy, petal)
            cv.set(fx + 1, fy, petal)
            cv.set(fx, fy, flower_mid)

        if damaged:
            # 盆口右角大缺口与锯齿裂纹
            cv.fill_rect(20, 13, 6, 5, (0, 0, 0, 0))
            cv.draw_line(11, 16, 13, 20, hex_rgba("#2E1612"))
            cv.draw_line(13, 20, 12, 24, hex_rgba("#2E1612"))
            cv.draw_line(13, 20, 16, 22, hex_rgba("#2E1612"))
            # 洒落的碎土与赤陶碎片
            cv.fill_rect(22, 27, 4, 2, soil)
            cv.set(24, 26, soil_hi)
            cv.fill_rect(25, 25, 2, 2, pot_md)
            cv.set(25, 25, pot_hi)
            cv.fill_ellipse(12, 11, 5.2, 3.6, lambda x, y, nx, ny: (
                leaf_top if ny < -0.35 else (leaf_hi if ny < 0 else (leaf_md if ny < 0.45 else leaf_dk))
            ))
            cv.fill_ellipse(19, 13, 4.0, 2.8, lambda x, y, nx, ny: leaf_hi if ny < 0 else leaf_dk)
            # 垂落的十字粉花与歪斜奶油花
            draw_flower(22, 18, petal_pk)
            draw_flower(11, 9, petal_cr)
        else:
            # 饱满蓬松绿叶簇
            cv.fill_ellipse(11, 10, 5.5, 4.0, lambda x, y, nx, ny: (
                leaf_hi if ny < -0.1 else (leaf_md if ny < 0.4 else leaf_dk)
            ))
            cv.fill_ellipse(21, 10, 5.2, 3.8, lambda x, y, nx, ny: (
                leaf_hi if ny < -0.1 else (leaf_md if ny < 0.4 else leaf_dk)
            ))
            cv.fill_ellipse(16, 8, 6.2, 4.6, lambda x, y, nx, ny: (
                leaf_top if ny < -0.4 else (leaf_hi if ny < 0 else (leaf_md if ny < 0.45 else leaf_dk))
            ))
            # 叶脉微高光
            cv.set(15, 6, hex_rgba("#D8F8BA"))
            cv.set(11, 11, leaf_top)
            # 两朵错落十字小花（粉花 + 奶油花）
            draw_flower(11, 7, petal_pk)
            draw_flower(20, 8, petal_cr)
            # 一枚小花苞点缀顶部
            cv.set(16, 4, petal_pk)
            cv.set(16, 5, leaf_hi)

        cv.apply_outline(hex_rgba("#2B1814"))
        return cv.img

    def draw_greenhouse_pot(damaged: bool) -> Image.Image:
        """绘制暖阳温室青釉花艺盆栽（冰青鼓腹瓷盆 + 钴蓝腰纹 + 粉白重瓣山茶花与嫩露高光）。"""
        cv = PixelCanvas(32, 32)
        glaze_hi = hex_rgba("#D8F2EF")
        glaze_lt = hex_rgba("#9CD0CF")
        glaze_md = hex_rgba("#6AA5AA")
        glaze_dk = hex_rgba("#3E707A")
        glaze_sh = hex_rgba("#284B57")
        cobalt = hex_rgba("#395E8C")
        cobalt_hi = hex_rgba("#5C85B8")
        soil = hex_rgba("#4A3429")
        soil_hi = hex_rgba("#6E4F3D")
        leaf_dk = hex_rgba("#255A44")
        leaf_md = hex_rgba("#3F8660")
        leaf_hi = hex_rgba("#6FC07D")
        leaf_top = hex_rgba("#B5EE9E")
        camellia_dk = hex_rgba("#D16686")
        camellia_md = hex_rgba("#F28FAA")
        camellia_hi = hex_rgba("#FFCBD8")
        cream_petal = hex_rgba("#FFF4DE")
        stamen = hex_rgba("#FFD666")
        dew = hex_rgba("#FFFFFF")

        # 鼓腹青花瓷盆身（y=17..28，中腹微鼓更显圆润古典器型）
        half_widths = [8, 9, 9, 9, 9, 8, 8, 7, 7, 6, 5, 5]
        for idx, hw in enumerate(half_widths):
            y = 17 + idx
            x0 = 16 - hw
            x1 = 16 + hw
            for x in range(x0, x1):
                rel = (x - x0) / max(1, x1 - x0 - 1)
                if rel < 0.2:
                    col = glaze_hi if y < 25 else glaze_lt
                elif rel < 0.48:
                    col = glaze_lt if y < 26 else glaze_md
                elif rel < 0.78:
                    col = glaze_md if y < 25 else glaze_dk
                else:
                    col = glaze_dk if y < 26 else glaze_sh
                # 钴蓝古典细波浪腰纹（y=20..22）
                if y == 20 and ((x + 1) % 4 == 0):
                    col = cobalt_hi if rel < 0.4 else cobalt
                elif y == 21 and (x % 2 == 0):
                    col = cobalt
                elif y == 22 and ((x + 2) % 4 == 0):
                    col = cobalt
                if y >= 27:
                    col = glaze_sh
                cv.set(x, y, col)

        # 底座托碟（瓷盆脚圈）
        cv.fill_rect(10, 28, 12, 2, glaze_dk)
        cv.fill_rect(11, 28, 4, 1, glaze_lt)
        # 翻边圆口
        cv.fill_rect(7, 14, 18, 3, glaze_lt)
        cv.fill_rect(7, 14, 11, 2, glaze_hi)
        cv.fill_rect(21, 14, 4, 3, glaze_dk)
        cv.fill_rect(7, 16, 18, 1, glaze_dk)
        # 湿润盆土
        cv.fill_rect(9, 13, 14, 2, soil)
        cv.fill_rect(11, 13, 4, 1, soil_hi)

        def draw_camellia(cx: int, cy: int, outer: tuple[int, int, int, int], mid: tuple[int, int, int, int], hi: tuple[int, int, int, int]) -> None:
            # 饱满重瓣山茶花（5×5 圆润层次 + 暖金花蕊）
            cv.fill_rect(cx - 2, cy - 1, 5, 3, outer)
            cv.fill_rect(cx - 1, cy - 2, 3, 5, outer)
            cv.fill_rect(cx - 1, cy - 1, 3, 3, mid)
            cv.set(cx - 1, cy - 1, hi)
            cv.set(cx + 1, cy - 1, hi)
            cv.set(cx, cy, stamen)

        if damaged:
            # 右侧盆口缺裂一块并露深缝
            cv.fill_rect(19, 13, 6, 4, (0, 0, 0, 0))
            cv.draw_line(13, 16, 15, 20, hex_rgba("#1A2D36"))
            cv.draw_line(15, 20, 14, 25, hex_rgba("#1A2D36"))
            cv.draw_line(15, 20, 19, 23, hex_rgba("#1A2D36"))
            # 翻出的泥土与青釉瓷片（错开间距避免粘连）
            cv.fill_rect(22, 27, 5, 2, soil)
            cv.set(23, 26, soil_hi)
            cv.fill_rect(26, 24, 2, 2, glaze_hi)
            cv.set(27, 25, glaze_md)
            cv.fill_rect(3, 27, 3, 2, glaze_lt)
            cv.set(4, 28, cobalt)
            # 略显凌乱的绿叶与垂落花朵
            cv.fill_ellipse(11, 11, 5.2, 3.6, lambda x, y, nx, ny: (
                leaf_top if ny < -0.35 else (leaf_hi if ny < 0 else (leaf_md if ny < 0.4 else leaf_dk))
            ))
            cv.fill_ellipse(18, 12, 4.2, 2.8, lambda x, y, nx, ny: leaf_hi if ny < 0 else leaf_dk)
            draw_camellia(11, 8, camellia_dk, camellia_md, camellia_hi)
            draw_camellia(22, 18, camellia_dk, camellia_md, camellia_hi)
            # 散落的奶油与樱粉花瓣
            cv.fill_rect(5, 24, 2, 1, cream_petal)
            cv.fill_rect(25, 21, 2, 1, camellia_hi)
        else:
            # 茂密层次翠绿枝叶（三簇错落叶丛 + 侧芽）
            cv.fill_ellipse(10, 11, 5.2, 3.8, lambda x, y, nx, ny: (
                leaf_hi if ny < -0.15 else (leaf_md if ny < 0.4 else leaf_dk)
            ))
            cv.fill_ellipse(22, 11, 5.2, 3.8, lambda x, y, nx, ny: (
                leaf_hi if ny < -0.15 else (leaf_md if ny < 0.4 else leaf_dk)
            ))
            cv.fill_ellipse(16, 8, 6.8, 4.8, lambda x, y, nx, ny: (
                leaf_top if ny < -0.4 else (leaf_hi if ny < 0 else (leaf_md if ny < 0.45 else leaf_dk))
            ))
            # 嫩芽高光与两侧微微下垂的藤叶
            cv.set(6, 13, leaf_hi)
            cv.set(5, 14, leaf_md)
            cv.set(25, 13, leaf_hi)
            cv.set(26, 14, leaf_md)
            cv.set(16, 3, leaf_top)
            cv.set(15, 4, leaf_hi)
            cv.set(17, 4, leaf_hi)
            # 三朵盛开重瓣山茶花（两粉一奶油，左右均衡饱满）
            draw_camellia(11, 8, camellia_dk, camellia_md, camellia_hi)
            draw_camellia(21, 8, camellia_dk, camellia_md, camellia_hi)
            draw_camellia(16, 5, camellia_md, cream_petal, dew)
            # 盆腹陶瓷柔和弧形高光釉光点与嫩叶高光
            cv.set(10, 19, glaze_hi)
            cv.fill_rect(10, 20, 1, 2, dew)
            cv.set(11, 22, glaze_hi)
            cv.set(14, 10, hex_rgba("#D8F8BA"))

        cv.apply_outline(hex_rgba("#1E2C30"))
        return cv.img

    def draw_cafe_mug(damaged: bool) -> Image.Image:
        """绘制雨夜咖啡角手工陶瓷马克杯（奶油白釉面 + 焦糖腰带咖啡豆徽 + 拿铁拉花 + C型厚耳柄 + 无描边柔雾热气）。"""
        cv = PixelCanvas(32, 32)
        mug_hi = hex_rgba("#FFFBF2")
        mug_lt = hex_rgba("#F2E6D2")
        mug_md = hex_rgba("#DAC6A9")
        mug_dk = hex_rgba("#B4997A")
        mug_sh = hex_rgba("#8A7058")
        band_hi = hex_rgba("#D98C52")
        band_md = hex_rgba("#AE6334")
        band_dk = hex_rgba("#7A3E1E")
        coffee_dk = hex_rgba("#4A2B1D")
        coffee_md = hex_rgba("#6E4027")
        foam = hex_rgba("#FBF1E0")
        steam_hi = hex_rgba("#FFF8EC", 215)
        steam_md = hex_rgba("#EADBC8", 160)
        steam_soft = hex_rgba("#DECBB4", 105)
        crack = hex_rgba("#241712")

        # 右侧 C 形厚陶瓷耳柄（置于杯身后绘制，外扩 1px 留出真正的镂空透明握孔）
        handle_pts = [
            (22, 14, 4, 2),
            (25, 16, 2, 6),
            (22, 22, 4, 2),
        ]
        for hx, hy, hw, hh in handle_pts:
            cv.fill_rect(hx, hy, hw, hh, mug_md)
        cv.fill_rect(22, 14, 4, 1, mug_hi)
        cv.fill_rect(26, 16, 1, 6, mug_dk)
        cv.fill_rect(22, 23, 4, 1, mug_sh)
        for hy in range(16, 22):
            for hx in range(22, 25):
                cv.clear_px(hx, hy)

        # 马克杯圆筒主体（y=12..28，底部微收呈手工厚底陶瓷杯型）
        for y in range(12, 29):
            inset = 0 if y < 25 else (1 if y < 27 else 2)
            x0 = 6 + inset
            x1 = 22 - inset
            for x in range(x0, x1):
                rel = (x - x0) / max(1, x1 - x0 - 1)
                if 18 <= y <= 23:
                    if rel < 0.28:
                        col = band_hi
                    elif rel < 0.72:
                        col = band_md
                    else:
                        col = band_dk
                else:
                    if rel < 0.22:
                        col = mug_hi
                    elif rel < 0.52:
                        col = mug_lt
                    elif rel < 0.8:
                        col = mug_md
                    else:
                        col = mug_dk
                if y >= 27:
                    col = mug_sh
                if y == 17 and (x % 2 == 0):
                    col = mug_hi if rel < 0.4 else mug_lt
                cv.set(x, y, col)

        # 杯腰中央迷你奶油咖啡豆徽记（圆润椭圆 + 斜向烘焙中缝，远看清晰可读）
        cv.fill_rect(12, 19, 4, 4, foam)
        cv.clear_px(12, 19)
        cv.set(12, 19, band_md)
        cv.set(15, 22, band_md)
        cv.set(13, 20, band_dk)
        cv.set(14, 21, band_dk)

        # 杯口圆沿（y=8..14，俯视椭圆清楚展示醇黑拿铁液面与奶油拉花）
        cv.fill_ellipse(14, 11.0, 8.2, 3.6, lambda x, y, nx, ny: (
            mug_hi if ny < -0.15 else mug_lt
        ))
        cv.fill_ellipse(14, 11.0, 6.4, 2.4, lambda x, y, nx, ny: (
            coffee_md if ny < 0.1 else coffee_dk
        ))
        # 5×3 柔润奶油拉花爱心（更舒展不粘连）
        cv.set(12, 10, foam)
        cv.set(13, 10, foam)
        cv.set(15, 10, foam)
        cv.set(16, 10, foam)
        cv.fill_rect(12, 11, 5, 1, foam)
        cv.fill_rect(13, 12, 3, 1, foam)
        cv.set(14, 13, foam)

        # 陶瓷竖向温润釉面高光亮带
        cv.fill_rect(8, 15, 1, 2, mug_hi)
        cv.fill_rect(8, 19, 1, 3, hex_rgba("#FFD3A3"))

        # 底部浅胡桃木小杯垫（与地板柔和区分）
        cv.fill_rect(5, 28, 18, 2, hex_rgba("#5A3826"))
        cv.fill_rect(6, 28, 10, 1, hex_rgba("#8E6242"))

        if damaged:
            # 左侧杯口大幅缺角豁口（注意必须使用 clear_px 真正挖空透明像素）
            for cy in range(7, 15):
                for cx in range(5, 11):
                    if cy <= 11 or (cy == 12 and cx <= 10) or (cy == 13 and cx <= 9) or (cy == 14 and cx <= 8):
                        cv.clear_px(cx, cy)
            cv.clear_px(9, 15)
            # 豁口边缘裸露的深烘陶坯与向下延伸的清晰锯齿裂痕
            cv.draw_line(10, 14, 12, 19, crack)
            cv.draw_line(12, 19, 11, 24, crack)
            cv.draw_line(12, 19, 16, 21, crack)
            cv.draw_line(16, 21, 18, 25, crack)
            # 溢洒到杯垫左下侧与右侧的深棕咖啡渍
            cv.fill_rect(3, 27, 3, 2, coffee_dk)
            cv.set(4, 26, coffee_md)
            cv.fill_rect(22, 27, 3, 2, coffee_md)
            # 错开独立的两片陶瓷碎屑（留足 2px 间隙不与杯身、耳柄或杯垫粘连）
            cv.fill_rect(27, 25, 3, 2, mug_hi)
            cv.set(29, 26, mug_md)
            cv.fill_rect(1, 22, 2, 2, band_hi)
            cv.set(2, 23, band_dk)

        cv.apply_outline(hex_rgba("#2B1E1A"))

        # 热气蒸汽必须在描边之后绘制：纯净无黑边的柔和半透明奶白升腾热气
        if damaged:
            cv.set(16, 6, steam_md)
            cv.set(17, 5, steam_hi)
            cv.set(16, 4, steam_soft)
        else:
            # 左缕热气（优雅 S 形）
            cv.set(11, 6, steam_hi)
            cv.set(10, 5, steam_hi)
            cv.set(11, 4, steam_md)
            cv.set(12, 3, steam_md)
            cv.set(11, 2, steam_soft)
            # 右缕热气（错落升腾）
            cv.set(17, 6, steam_md)
            cv.set(16, 5, steam_hi)
            cv.set(17, 4, steam_hi)
            cv.set(16, 3, steam_md)
            cv.set(17, 2, steam_soft)
            cv.set(16, 1, steam_soft)

        return cv.img

    def draw_onsen_tub(damaged: bool) -> Image.Image:
        """绘制晴雪露台温泉角桧木柚子汤桶（双铜箍 + 碧蓝温泉水 + 金柚 + 温泉白手巾 + 无描边暖雾）。"""
        cv = PixelCanvas(32, 32)
        # 桧木桶身 4 层暖金木色阶（与冷雪蓝天形成绝佳冷暖对比）
        wood_hi = hex_rgba("#F2CFA0")
        wood_lt = hex_rgba("#D8A66C")
        wood_md = hex_rgba("#B57F49")
        wood_dk = hex_rgba("#875930")
        wood_sh = hex_rgba("#5E3B1E")
        seam_dk = hex_rgba("#6E4624")
        # 古铜铁箍色阶
        hoop_hi = hex_rgba("#F0B870")
        hoop_md = hex_rgba("#BD7B3A")
        hoop_dk = hex_rgba("#7A4920")
        # 温泉碧青泉水色阶
        water_hi = hex_rgba("#D4FAFF")
        water_lt = hex_rgba("#7CE0EC")
        water_md = hex_rgba("#46ACC0")
        water_dk = hex_rgba("#27788C")
        # 金柚与嫩叶色阶
        yuzu_hi = hex_rgba("#FFF49E")
        yuzu_md = hex_rgba("#F2BE32")
        yuzu_dk = hex_rgba("#B87A18")
        leaf_hi = hex_rgba("#8CE07A")
        leaf_dk = hex_rgba("#387A40")
        # 搭在桶沿的奶白樱条纹温泉手巾
        towel_hi = hex_rgba("#FFFBF4")
        towel_md = hex_rgba("#E4D8C8")
        towel_dk = hex_rgba("#BCAA98")
        stripe_pk = hex_rgba("#E07E92")
        # 柔雾白蒸汽（描边之后绘制）
        steam_hi = hex_rgba("#FFFFFF", 225)
        steam_md = hex_rgba("#DCF2FA", 175)
        steam_soft = hex_rgba("#C2E4F2", 118)
        crack = hex_rgba("#241712")

        # 桶身梯形桧木圆桶（y=13..28，上宽下略收，立体厚实）
        for y in range(13, 29):
            inset = 0 if y < 22 else (1 if y < 26 else 2)
            x0 = 5 + inset
            x1 = 27 - inset
            for x in range(x0, x1):
                rel = (x - x0) / max(1, x1 - x0 - 1)
                if y in (18, 19, 24, 25):
                    # 双道古铜桶箍带光泽过渡
                    if y in (18, 24):
                        col = hoop_hi if rel < 0.34 else (hoop_md if rel < 0.78 else hoop_dk)
                    else:
                        col = hoop_md if rel < 0.55 else hoop_dk
                else:
                    # 桧木竖向拼接木板接缝与明暗过渡
                    is_seam = (x in (9, 13, 18, 22)) and (y > 14 and y < 28)
                    if is_seam:
                        col = seam_dk
                    elif rel < 0.24:
                        col = wood_hi
                    elif rel < 0.54:
                        col = wood_lt
                    elif rel < 0.80:
                        col = wood_md
                    else:
                        col = wood_dk
                    if y >= 27:
                        col = wood_sh
                cv.set(x, y, col)

        # 桶口厚实桧木椭圆沿与碧蓝温泉水面
        cv.fill_ellipse(16, 12.2, 11.2, 4.5, lambda x, y, nx, ny: (
            wood_hi if ny < -0.25 else (wood_lt if ny < 0.35 else wood_md)
        ))
        cv.fill_ellipse(16, 12.0, 9.0, 2.9, lambda x, y, nx, ny: (
            water_lt if ny < -0.15 else (water_md if ny < 0.45 else water_dk)
        ))
        # 水面波光像素细纹
        cv.fill_rect(9, 11, 3, 1, water_hi)
        cv.fill_rect(17, 13, 3, 1, water_hi)
        cv.set(14, 10, water_hi)

        # 桶内浮动的圆润扁球金柚（带水面白色涟漪底环与侧边嫩叶，位于前桶沿内侧）
        yx, yy = (19, 12) if damaged else (13, 12)
        cv.fill_ellipse(yx, yy, 2.7, 1.9, lambda x, y, nx, ny: (
            yuzu_hi if ny < -0.15 and nx < 0.25 else (yuzu_md if ny < 0.4 else yuzu_dk)
        ))
        cv.set(yx + 1, yy - 2, leaf_dk)
        cv.set(yx + 2, yy - 2, leaf_hi)
        # 漂浮水面亮白涟漪弧
        cv.fill_rect(yx - 2, yy + 1, 5, 1, water_hi)

        # 前沿 1px 清晰桧木桶壁包边（覆盖在泉水与金柚前方，凸显 3D 盛水凹陷立体感）
        for x in range(7, 25):
            curve_y = 15 if 9 <= x <= 22 else 14
            cv.set(x, curve_y, wood_lt if x < 17 else wood_md)
            if 10 <= x <= 21:
                cv.set(x, 16, wood_md if x < 17 else wood_dk)

        # 搭在右侧桶沿的折叠温泉手巾（微圆底角 + 柔和折影，绝不显死板）
        if damaged:
            cv.fill_rect(21, 13, 5, 3, towel_hi)
            cv.fill_rect(22, 16, 4, 6, towel_hi)
            cv.fill_rect(25, 16, 1, 6, towel_md)
            cv.fill_rect(22, 18, 4, 1, stripe_pk)
            cv.fill_rect(22, 20, 4, 1, stripe_pk)
            cv.fill_rect(22, 22, 4, 1, towel_dk)
            cv.set(22, 16, towel_md)
        else:
            cv.fill_rect(20, 10, 5, 4, towel_hi)
            cv.fill_rect(21, 14, 5, 7, towel_hi)
            cv.fill_rect(24, 14, 2, 7, towel_md)
            cv.fill_rect(21, 16, 5, 1, stripe_pk)
            cv.fill_rect(21, 19, 5, 1, stripe_pk)
            cv.fill_rect(21, 21, 4, 1, towel_dk)
            cv.set(25, 21, wood_md)
            cv.set(20, 14, wood_dk)

        # 左侧桧木小高光竖带
        cv.fill_rect(7, 16, 1, 2, wood_hi)
        cv.fill_rect(7, 21, 1, 2, wood_hi)

        # 底部薄积雪/石板衬底（贴合晴雪露台氛围）
        cv.fill_rect(6, 28, 20, 2, hex_rgba("#DCEEFB"))
        cv.fill_rect(8, 29, 16, 1, hex_rgba("#A2C8E2"))

        if damaged:
            # 左侧桶沿缺口裂开（真实挖空透明像素）
            for cy in range(8, 16):
                for cx in range(5, 12):
                    if cy <= 12 or (cy == 13 and cx <= 11) or (cy == 14 and cx <= 10) or (cy == 15 and cx <= 9):
                        cv.clear_px(cx, cy)
            # 锯齿状深木裂痕与内壁破口阴影
            cv.draw_line(10, 15, 12, 21, crack)
            cv.draw_line(12, 21, 11, 26, crack)
            cv.draw_line(12, 21, 16, 23, crack)
            cv.draw_line(16, 23, 18, 26, crack)
            # 渗出左侧与右前方的清澈碧蓝泉水洼
            cv.fill_rect(2, 28, 5, 2, water_md)
            cv.fill_rect(3, 27, 3, 1, water_lt)
            cv.set(2, 28, water_hi)
            cv.fill_rect(22, 28, 5, 1, water_lt)
            cv.set(23, 27, water_hi)
            # 左上方与右下方留足透明间距的碎木屑（绝不与桶身黑边粘连）
            cv.fill_rect(1, 11, 2, 2, wood_lt)
            cv.set(2, 12, wood_dk)
            cv.fill_rect(29, 24, 2, 2, wood_hi)
            cv.set(30, 25, hoop_md)

        cv.apply_outline(hex_rgba("#241B18"))

        # 暖汤蒸汽在描边之后绘制：纯净无黑边的柔和半透明奶白升腾热气
        if damaged:
            cv.set(17, 7, steam_md)
            cv.set(18, 6, steam_hi)
            cv.set(17, 5, steam_soft)
        else:
            # 左缕温泉热气
            cv.set(11, 7, steam_hi)
            cv.set(10, 6, steam_hi)
            cv.set(11, 5, steam_md)
            cv.set(12, 4, steam_md)
            cv.set(11, 3, steam_soft)
            # 中缕温泉热气（高一点更有层次）
            cv.set(16, 6, steam_hi)
            cv.set(15, 5, steam_hi)
            cv.set(16, 4, steam_md)
            cv.set(15, 3, steam_soft)
            cv.set(16, 2, steam_soft)
            # 右缕热气
            cv.set(21, 7, steam_md)
            cv.set(20, 6, steam_hi)
            cv.set(21, 5, steam_soft)

        return cv.img

    sheet.alpha_composite(draw_box(False), (0, 16))
    sheet.alpha_composite(draw_box(True), (32, 16))
    sheet.alpha_composite(tower.img, (64, 0))
    sheet.alpha_composite(yarn.img, (104, 28))
    sheet.alpha_composite(bed.img, (124, 20))
    sheet.alpha_composite(draw_book_stack(False), (160, 16))
    sheet.alpha_composite(draw_book_stack(True), (192, 16))
    sheet.alpha_composite(draw_planter(False), (224, 16))
    sheet.alpha_composite(draw_planter(True), (256, 16))
    sheet.alpha_composite(draw_greenhouse_pot(False), (288, 16))
    sheet.alpha_composite(draw_greenhouse_pot(True), (320, 16))
    sheet.alpha_composite(draw_cafe_mug(False), (352, 16))
    sheet.alpha_composite(draw_cafe_mug(True), (384, 16))
    sheet.alpha_composite(draw_onsen_tub(False), (416, 16))
    sheet.alpha_composite(draw_onsen_tub(True), (448, 16))
    return sheet


def build_items_sheet() -> Image.Image:
    """掉落道具表 48×16（小鱼干、猫薄荷、罐头，各 16×16）。"""
    sheet = Image.new("RGBA", (48, 16), (0, 0, 0, 0))

    # 0: 小鱼干（金银香脆）
    fish = PixelCanvas(16, 16)
    fish.fill_ellipse(7, 8, 4.8, 3.0, lambda x, y, nx, ny: (
        hex_rgba("#FFE9B0") if ny < -0.2 else (hex_rgba("#E0A44A") if ny < 0.4 else hex_rgba("#AD7129"))
    ))
    fish.fill_poly([(11, 8), (14, 5), (14, 11)], lambda x, y: hex_rgba("#E0A44A") if y < 8 else hex_rgba("#AD7129"))
    fish.set(4, 7, hex_rgba("#2B1A10"))
    fish.set(6, 7, hex_rgba("#FFF9E0"))
    fish.apply_outline(hex_rgba("#382210"))

    # 1: 猫薄荷（翠绿叶）
    nip = PixelCanvas(16, 16)
    nip.fill_ellipse(8, 8, 4.6, 3.8, lambda x, y, nx, ny: (
        hex_rgba("#A8F088") if ny < -0.2 else (hex_rgba("#5AC458") if ny < 0.4 else hex_rgba("#2F8A3A"))
    ), rot=-0.5)
    nip.draw_line(4, 12, 11, 5, hex_rgba("#D6FFB8"))
    nip.set(12, 3, hex_rgba("#FFFFFF"))
    nip.set(3, 5, hex_rgba("#FFF599"))
    nip.apply_outline(hex_rgba("#1A3D22"))

    # 2: 金枪鱼罐头
    can = PixelCanvas(16, 16)
    can.fill_rect(3, 6, 10, 7, hex_rgba("#2C8EB5"))
    can.fill_rect(3, 10, 10, 3, hex_rgba("#1C6382"))
    can.fill_rect(5, 8, 6, 2, hex_rgba("#FFD56B"))
    can.fill_ellipse(8, 6, 5.0, 2.5, lambda x, y, nx, ny: hex_rgba("#F2929C") if ny > -0.2 else hex_rgba("#F7BAC0"))
    # 掀开拉环盖
    can.draw_line(4, 4, 10, 2, hex_rgba("#DCE4F0"))
    can.draw_line(4, 5, 11, 3, hex_rgba("#A4B0C2"))
    can.apply_outline(hex_rgba("#192633"))

    sheet.alpha_composite(fish.img, (0, 0))
    sheet.alpha_composite(nip.img, (16, 0))
    sheet.alpha_composite(can.img, (32, 0))
    return sheet


def build_upgrades_sheet() -> Image.Image:
    """生成 12 枚 16x16 肉鸽强化词条精细像素图标（192x16，统一深色轮廓线与多层明暗色阶）。"""
    sheet = Image.new("RGBA", (192, 16), (0, 0, 0, 0))

    # 0: sharp_claws 磨爪利刃（三道间距清晰的银霜弧光爪痕）
    ic0 = PixelCanvas(16, 16)
    for ox, oy, ox2, oy2 in ((2, 12, 8, 4), (5, 13, 12, 3), (9, 13, 14, 7)):
        ic0.draw_line(ox, oy, ox2, oy2, hex_rgba("#8DA6C4"))
        ic0.draw_line(ox, max(0, oy - 1), max(0, ox2 - 1), oy2, hex_rgba("#E4EEFA"))
        ic0.set(ox2, oy2, hex_rgba("#FFFFFF"))
    ic0.apply_outline(hex_rgba("#202633"))

    # 1: crit_pounce 磨爪暴击（金红闪烁四角暴击星）
    ic1 = PixelCanvas(16, 16)
    ic1.fill_ellipse(8, 8, 3.8, 3.8, lambda x, y, nx, ny: hex_rgba("#FF6F3D") if ny > 0.25 else hex_rgba("#FFCA4B"))
    ic1.draw_line(8, 1, 8, 14, hex_rgba("#FFE875"))
    ic1.draw_line(1, 8, 14, 8, hex_rgba("#FFE875"))
    ic1.draw_line(3, 3, 12, 12, hex_rgba("#FF9A3C"))
    ic1.draw_line(12, 3, 3, 12, hex_rgba("#FF9A3C"))
    ic1.fill_rect(7, 7, 3, 3, hex_rgba("#FFFFFF"))
    ic1.apply_outline(hex_rgba("#381A10"))

    # 2: static_fluff 静电蓬毛护盾（天蓝光盾 + 奶油闪电）
    ic2 = PixelCanvas(16, 16)
    ic2.fill_poly(
        [(8, 2), (13, 4), (12, 10), (8, 14), (4, 10), (3, 4)],
        lambda x, y: hex_rgba("#A8F2FF") if y < 6 else (hex_rgba("#4EBFE8") if y < 11 else hex_rgba("#2B7CB0")),
    )
    ic2.draw_line(9, 4, 6, 8, hex_rgba("#FFF7B2"))
    ic2.draw_line(6, 8, 10, 8, hex_rgba("#FFF7B2"))
    ic2.draw_line(10, 8, 7, 12, hex_rgba("#FFE066"))
    ic2.apply_outline(hex_rgba("#182C3D"))

    # 3: catnip_frenzy 猫薄荷狂暴（双片翠绿叶 + 金色疾风火星）
    ic3 = PixelCanvas(16, 16)
    ic3.fill_ellipse(6, 9, 4.0, 2.8, lambda x, y, nx, ny: hex_rgba("#A8F088") if ny < 0 else hex_rgba("#3DA34B"), rot=-0.6)
    ic3.fill_ellipse(10, 7, 4.0, 2.8, lambda x, y, nx, ny: hex_rgba("#C8FFA8") if ny < 0 else hex_rgba("#4CB858"), rot=0.5)
    ic3.draw_line(4, 12, 9, 6, hex_rgba("#E8FFD2"))
    ic3.draw_line(8, 11, 13, 5, hex_rgba("#E8FFD2"))
    ic3.set(12, 2, hex_rgba("#FFF599"))
    ic3.set(3, 4, hex_rgba("#FFF599"))
    ic3.set(13, 12, hex_rgba("#7FF58F"))
    ic3.apply_outline(hex_rgba("#193820"))

    # 4: chubby_heart 圆滚滚体质（暖粉大爱心 + 奶白高光）
    ic4 = PixelCanvas(16, 16)
    ic4.fill_ellipse(5.5, 6.2, 3.2, 2.8, lambda x, y, nx, ny: hex_rgba("#FF9EAA") if ny < -0.1 else hex_rgba("#E85D75"))
    ic4.fill_ellipse(10.5, 6.2, 3.2, 2.8, lambda x, y, nx, ny: hex_rgba("#FF8296") if ny < -0.1 else hex_rgba("#D64560"))
    ic4.fill_poly(
        [(2.5, 7.2), (13.5, 7.2), (8, 13.5)],
        lambda x, y: hex_rgba("#E85D75") if x < 8 else hex_rgba("#C43652"),
    )
    ic4.set(4, 5, hex_rgba("#FFFFFF"))
    ic4.set(5, 5, hex_rgba("#FFD6DE"))
    ic4.apply_outline(hex_rgba("#38151D"))

    # 5: double_fish 双倍小鱼干（交叉金黄小鱼干）
    ic5 = PixelCanvas(16, 16)
    for dy, c_hi, c_mid, c_dk in (
        (0, hex_rgba("#FFE9A8"), hex_rgba("#D9A85B"), hex_rgba("#A67332")),
        (4, hex_rgba("#F2F7FF"), hex_rgba("#B8CBE0"), hex_rgba("#7D95B0")),
    ):
        ic5.fill_ellipse(
            7.5,
            6 + dy,
            4.4,
            2.2,
            lambda x, y, nx, ny, hi=c_hi, mid=c_mid, dk=c_dk: hi if ny < -0.25 else (mid if ny < 0.35 else dk),
        )
        ic5.fill_poly([(11, 6 + dy), (14, 4 + dy), (14, 8 + dy)], lambda x, y, mid=c_mid: mid)
        ic5.set(4, 5 + dy, hex_rgba("#2B1A10"))
    ic5.apply_outline(hex_rgba("#2A1D12"))

    # 6: black_paw_force 重爪冲击波（清晰分趾的 Haru 深炭黑猫爪垫 + 银白震波弧）
    ic6 = PixelCanvas(16, 16)
    ic6.fill_ellipse(8, 10.6, 3.3, 2.4, lambda x, y, nx, ny: hex_rgba("#525C69") if ny < -0.15 else hex_rgba("#232934"))
    ic6.set(7, 9, hex_rgba("#7A8696"))
    ic6.set(8, 9, hex_rgba("#6E7782"))
    for px_c, py_c in ((3.8, 6.8), (6.5, 4.4), (9.8, 4.4), (12.4, 6.8)):
        ic6.fill_ellipse(px_c, py_c, 1.25, 1.45, lambda x, y, nx, ny: hex_rgba("#4A525D") if ny < 0 else hex_rgba("#1B2028"))
    ic6.draw_line(1, 13, 4, 14, hex_rgba("#DCE8F7"))
    ic6.draw_line(12, 14, 15, 13, hex_rgba("#DCE8F7"))
    ic6.set(2, 3, hex_rgba("#F2F4F7"))
    ic6.set(14, 3, hex_rgba("#F2F4F7"))
    ic6.apply_outline(hex_rgba("#11151C"))

    # 7: zoomies_dash 深夜跑酷闪避（流线疾影靴/星尾冲刺）
    ic7 = PixelCanvas(16, 16)
    ic7.draw_line(2, 10, 12, 6, hex_rgba("#A8E6FF"))
    ic7.draw_line(3, 12, 13, 8, hex_rgba("#E0A863"))
    ic7.fill_poly([(8, 3), (14, 7), (9, 11), (10, 7)], lambda x, y: hex_rgba("#FFF7CC") if y < 7 else hex_rgba("#F0B849"))
    ic7.draw_line(2, 6, 7, 5, hex_rgba("#FFFFFF"))
    ic7.draw_line(3, 13, 6, 12, hex_rgba("#FAF5EC"))
    ic7.apply_outline(hex_rgba("#2B1A10"))

    # 8: duo_bond 双猫默契羁绊（银+金交汇双耳徽章 + 暖心）
    ic8 = PixelCanvas(16, 16)
    # 左侧 Haru 银耳剪影
    ic8.fill_ellipse(5.5, 9.5, 3.2, 3.0, lambda x, y, nx, ny: hex_rgba("#F2F4F7") if ny > 0.1 else hex_rgba("#9AA3AE"))
    ic8.fill_poly([(3, 8), (4, 4), (6.5, 7)], lambda x, y: hex_rgba("#6E7782"))
    # 右侧 Chuyi 金耳剪影
    ic8.fill_ellipse(10.5, 9.5, 3.2, 3.0, lambda x, y, nx, ny: hex_rgba("#FAF5EC") if ny > 0.1 else hex_rgba("#E0A863"))
    ic8.fill_poly([(9.5, 7), (12, 4), (13, 8)], lambda x, y: hex_rgba("#A36129"))
    ic8.set(12, 3, hex_rgba("#24160D"))
    # 中央羁绊小红心
    ic8.fill_rect(7, 4, 3, 2, hex_rgba("#FF6B81"))
    ic8.set(8, 6, hex_rgba("#FF6B81"))
    ic8.set(7, 4, hex_rgba("#FFD1D9"))
    ic8.apply_outline(hex_rgba("#241B19"))

    # 9: frost_paw 银霜寒爪（深冰蓝六角菱晶背衬 + 手工精排对称纯白银霜猫爪肉垫）
    ic9 = PixelCanvas(16, 16)
    ic9.fill_poly(
        [(8, 1), (13, 5), (14, 10), (8, 14), (2, 10), (3, 5)],
        lambda x, y: hex_rgba("#2B74B8") if y < 6 else (hex_rgba("#1E5594") if y < 11 else hex_rgba("#153B6B")),
    )
    ic9.draw_line(3, 5, 8, 1, hex_rgba("#8BE4FF"))
    ic9.draw_line(8, 1, 13, 5, hex_rgba("#6BC8F5"))
    # 手工精排对称掌心主肉垫（中心 x=8，下宽上圆）
    for py, x0, x1 in ((9, 7, 9), (10, 6, 10), (11, 6, 10)):
        col = hex_rgba("#FFFFFF") if py <= 10 else hex_rgba("#BFEFFF")
        for px in range(x0, x1 + 1):
            ic9.set(px, py, col)
    # 四个对称圆润分趾（围绕 x=8 对称，全部落在深冰蓝底衬之上）
    for tx, ty in ((4, 7), (6, 5), (9, 5), (11, 7)):
        ic9.set(tx, ty, hex_rgba("#FFFFFF"))
        ic9.set(tx + 1, ty, hex_rgba("#FFFFFF"))
        ic9.set(tx, ty + 1, hex_rgba("#CCF6FF"))
        ic9.set(tx + 1, ty + 1, hex_rgba("#99E6FF"))
    ic9.set(2, 3, hex_rgba("#DCF8FF"))
    ic9.set(13, 3, hex_rgba("#DCF8FF"))
    ic9.apply_outline(hex_rgba("#102238"))

    # 10: ember_spark 琥珀火尾（灵动双舌上扬炽焰 + 金白焰心 + 跳跃火星）
    ic10 = PixelCanvas(16, 16)
    # 外层炽橙火焰尾轮廓（圆润饱满双舌曲线）
    ic10.fill_poly(
        [(4, 10), (4, 6), (6, 4), (7, 6), (9, 1), (11, 5), (12, 8), (12, 12), (8, 14), (4, 13)],
        lambda x, y: hex_rgba("#FFC845") if y < 5 else (hex_rgba("#FF6F24") if y < 10 else hex_rgba("#C82E1C")),
    )
    # 顶部高光舌尖
    ic10.set(9, 2, hex_rgba("#FFF5B8"))
    ic10.set(9, 3, hex_rgba("#FFE066"))
    ic10.set(6, 5, hex_rgba("#FFE066"))
    # 中层暖金焰心
    ic10.fill_ellipse(
        8.2,
        9.8,
        2.6,
        2.9,
        lambda x, y, nx, ny: hex_rgba("#FFF29C") if ny < -0.1 else hex_rgba("#FFA832"),
    )
    # 内核炽白高光
    ic10.fill_ellipse(8.0, 10.9, 1.3, 1.6, lambda x, y, nx, ny: hex_rgba("#FFFFFF") if ny < 0.2 else hex_rgba("#FFE875"))
    # 火星点缀
    ic10.set(13, 3, hex_rgba("#FFE875"))
    ic10.set(3, 4, hex_rgba("#FF9B38"))
    ic10.apply_outline(hex_rgba("#38150C"))

    # 11: lucky_can 罐头幸运星（鎏金闪光金枪鱼罐头 + 右上四角幸运星）
    ic11 = PixelCanvas(16, 16)
    # 罐身底柱（蓝金标签 + 金属阴影）
    ic11.fill_rect(3, 7, 9, 6, hex_rgba("#2B5C99"))
    ic11.fill_rect(3, 7, 2, 6, hex_rgba("#4E88C7"))
    ic11.fill_rect(10, 7, 2, 6, hex_rgba("#1E3E6E"))
    # 金边腰带与迷你金鱼剪影
    ic11.fill_rect(3, 12, 9, 1, hex_rgba("#E0A638"))
    ic11.fill_rect(5, 9, 3, 2, hex_rgba("#FFE58F"))
    ic11.set(8, 10, hex_rgba("#FFE58F"))
    ic11.set(9, 9, hex_rgba("#FFE58F"))
    ic11.set(9, 11, hex_rgba("#FFE58F"))
    # 银白金属罐盖椭圆 + 拉环
    ic11.fill_ellipse(
        7.5,
        6.5,
        4.4,
        1.8,
        lambda x, y, nx, ny: hex_rgba("#FFFFFF") if ny < -0.2 else (hex_rgba("#DCE2EA") if ny < 0.35 else hex_rgba("#9AA3AE")),
    )
    ic11.set(6, 6, hex_rgba("#6E7782"))
    ic11.set(7, 6, hex_rgba("#FFFFFF"))
    # 右上闪耀幸运金星（清晰十字芒）
    ic11.fill_rect(11, 1, 1, 5, hex_rgba("#FFD84A"))
    ic11.fill_rect(9, 3, 5, 1, hex_rgba("#FFD84A"))
    ic11.set(11, 3, hex_rgba("#FFFFFF"))
    ic11.set(11, 2, hex_rgba("#FFF5B8"))
    ic11.set(10, 3, hex_rgba("#FFF5B8"))
    ic11.set(12, 3, hex_rgba("#FFF5B8"))
    ic11.set(11, 4, hex_rgba("#FFF5B8"))
    ic11.apply_outline(hex_rgba("#2B1B10"))

    icons = [ic0, ic1, ic2, ic3, ic4, ic5, ic6, ic7, ic8, ic9, ic10, ic11]
    for idx, ic in enumerate(icons):
        sheet.alpha_composite(ic.img, (idx * 16, 0))
    return sheet


def build_achievements_sheet() -> Image.Image:
    """生成 26 枚 16×16 成就徽章精细像素图标（416×16，统一选择性深色轮廓与 4 层明暗）。"""
    sheet = Image.new("RGBA", (416, 16), (0, 0, 0, 0))

    # 0: first_paw 初展猫爪（圆润银白肉垫猫爪）
    ic0 = PixelCanvas(16, 16)
    ic0.fill_ellipse(8, 10.6, 3.8, 2.7, lambda x, y, nx, ny: hex_rgba("#F2F4F7") if ny < -0.1 else hex_rgba("#B8C1CC"))
    for px_c, py_c in ((3.6, 7.2), (6.3, 4.6), (9.7, 4.6), (12.4, 7.2)):
        ic0.fill_ellipse(px_c, py_c, 1.45, 1.65, lambda x, y, nx, ny: hex_rgba("#F2F4F7") if ny < 0 else hex_rgba("#9AA3AE"))
        ic0.set(int(round(px_c)), int(round(py_c)), hex_rgba("#F2A6B3"))
    ic0.fill_ellipse(8, 10.8, 1.8, 1.4, lambda x, y, nx, ny: hex_rgba("#F5B0BC") if ny < 0 else hex_rgba("#D87F90"))
    ic0.apply_outline(hex_rgba("#232934"))

    # 1: wave_3_guard 客厅小卫士（翡翠金边小木盾）
    ic1 = PixelCanvas(16, 16)
    ic1.fill_poly(
        [(8, 2), (13, 4), (12, 10), (8, 14), (4, 10), (3, 4)],
        lambda x, y: hex_rgba("#A8F088") if y < 6 else (hex_rgba("#5AC458") if y < 11 else hex_rgba("#2F8A3A")),
    )
    ic1.draw_line(8, 3, 8, 12, hex_rgba("#E8FFD2"))
    ic1.draw_line(5, 7, 11, 7, hex_rgba("#FFE58F"))
    ic1.set(8, 7, hex_rgba("#FFFFFF"))
    ic1.apply_outline(hex_rgba("#1B3620"))

    # 2: balcony_sunset 暮光漫步者（紫粉晚霞落日圆徽）
    ic2 = PixelCanvas(16, 16)
    ic2.fill_ellipse(
        8,
        8,
        5.5,
        5.5,
        lambda x, y, nx, ny: hex_rgba("#6E3A5E") if y < 6 else (hex_rgba("#D66E68") if y < 10 else hex_rgba("#38233C")),
    )
    ic2.fill_ellipse(8, 8.5, 3.1, 2.8, lambda x, y, nx, ny: hex_rgba("#FFF2B8") if y < 8 else hex_rgba("#F59A5A"))
    ic2.draw_line(3, 10, 13, 10, hex_rgba("#2A1D33"))
    ic2.apply_outline(hex_rgba("#221629"))

    # 3: study_night 深夜跑酷王（星月胡桃书徽）
    ic3 = PixelCanvas(16, 16)
    ic3.fill_rect(3, 3, 10, 11, hex_rgba("#293C73"))
    ic3.fill_rect(3, 3, 2, 11, hex_rgba("#1C284E"))
    ic3.fill_rect(12, 4, 1, 9, hex_rgba("#F4ECE0"))
    ic3.fill_rect(5, 4, 6, 1, hex_rgba("#F0C975"))
    ic3.fill_ellipse(8.2, 8.2, 2.5, 2.6, lambda x, y, nx, ny: hex_rgba("#FFF3C4"))
    ic3.fill_ellipse(9.4, 7.6, 2.0, 2.1, lambda x, y, nx, ny: hex_rgba("#293C73"))
    ic3.set(6, 11, hex_rgba("#A9C8FF"))
    ic3.apply_outline(hex_rgba("#14192E"))

    # 4: combo_25 疾风连爪（金橙双闪锯齿雷）
    ic4 = PixelCanvas(16, 16)
    ic4.fill_poly([(9, 1), (4, 8), (8, 8), (6, 14), (12, 7), (8, 7)], lambda x, y: (
        hex_rgba("#FFF7B2") if y < 6 else (hex_rgba("#FFC845") if y < 10 else hex_rgba("#E07A28"))
    ))
    ic4.set(8, 5, hex_rgba("#FFFFFF"))
    ic4.set(2, 5, hex_rgba("#FFE58F"))
    ic4.set(13, 11, hex_rgba("#FFE58F"))
    ic4.apply_outline(hex_rgba("#381D0D"))

    # 5: perfect_dodge_5 残影大师（青蓝流光羽翼）
    ic5 = PixelCanvas(16, 16)
    ic5.fill_poly([(2, 11), (6, 5), (14, 3), (11, 8), (13, 10), (7, 12)], lambda x, y: (
        hex_rgba("#FFFFFF") if y < 5 else (hex_rgba("#8CF2FF") if y < 9 else hex_rgba("#3598C4"))
    ))
    ic5.draw_line(3, 10, 11, 5, hex_rgba("#FFFFFF"))
    ic5.set(14, 3, hex_rgba("#FFF5B8"))
    ic5.apply_outline(hex_rgba("#162B3D"))

    # 6: duo_symphony 双猫合鸣（银金双色交汇星心）
    ic6 = PixelCanvas(16, 16)
    ic6.fill_ellipse(5.5, 6.5, 3.3, 3.0, lambda x, y, nx, ny: hex_rgba("#F2F4F7") if ny < 0 else hex_rgba("#9FB6D1"))
    ic6.fill_ellipse(10.5, 6.5, 3.3, 3.0, lambda x, y, nx, ny: hex_rgba("#FFF5C2") if ny < 0 else hex_rgba("#E0A863"))
    ic6.fill_poly([(2.8, 7.6), (13.2, 7.6), (8, 13.8)], lambda x, y: hex_rgba("#DCE8F7") if x < 8 else hex_rgba("#F5B864"))
    ic6.fill_rect(7, 6, 2, 4, hex_rgba("#FF9EAA"))
    ic6.fill_rect(6, 7, 4, 2, hex_rgba("#FF9EAA"))
    ic6.set(7, 7, hex_rgba("#FFFFFF"))
    ic6.apply_outline(hex_rgba("#241B1F"))

    # 7: box_breaker 拆箱狂魔（爆裂瓦楞纸箱+飞溅木屑）
    ic7 = PixelCanvas(16, 16)
    ic7.fill_rect(3, 6, 10, 7, hex_rgba("#C69054"))
    ic7.fill_rect(3, 10, 10, 3, hex_rgba("#966332"))
    ic7.fill_poly([(2, 6), (6, 3), (7, 6)], lambda x, y: hex_rgba("#E6B778"))
    ic7.fill_poly([(9, 6), (11, 3), (14, 6)], lambda x, y: hex_rgba("#D4A166"))
    ic7.draw_line(7, 6, 9, 10, hex_rgba("#4A2B14"))
    ic7.set(8, 2, hex_rgba("#FFE58F"))
    ic7.set(2, 3, hex_rgba("#F0D2A2"))
    ic7.set(14, 3, hex_rgba("#F0D2A2"))
    ic7.apply_outline(hex_rgba("#2E1D11"))

    # 8: elite_hunter 皇冠猎手（三尖鎏金皇冠配绯红宝石）
    ic8 = PixelCanvas(16, 16)
    ic8.fill_poly([(2, 12), (2, 5), (5, 8), (8, 3), (11, 8), (14, 5), (14, 12)], lambda x, y: (
        hex_rgba("#FFF5B8") if y < 6 else (hex_rgba("#F2B830") if y < 10 else hex_rgba("#B57A18"))
    ))
    ic8.fill_rect(7, 8, 2, 2, hex_rgba("#FF4842"))
    ic8.set(4, 10, hex_rgba("#8CF2FF"))
    ic8.set(11, 10, hex_rgba("#8CF2FF"))
    ic8.apply_outline(hex_rgba("#2B1A10"))

    # 9: boss_slayer 吸尘器克星（猩红紫雷双刃徽）
    ic9 = PixelCanvas(16, 16)
    ic9.fill_ellipse(8, 8, 5.8, 5.8, lambda x, y, nx, ny: (
        hex_rgba("#4D2342") if ny < 0 else hex_rgba("#2A1328")
    ))
    ic9.draw_line(4, 12, 12, 4, hex_rgba("#FFE994"))
    ic9.draw_line(12, 12, 4, 4, hex_rgba("#8CF2FF"))
    ic9.fill_rect(6, 6, 4, 4, hex_rgba("#FF4D42"))
    ic9.fill_rect(7, 7, 2, 2, hex_rgba("#FFFFFF"))
    ic9.apply_outline(hex_rgba("#1A0D1A"))

    # 10: enemy_scholar 全敌档案员（精装紫金图鉴厚典）
    ic10 = PixelCanvas(16, 16)
    ic10.fill_rect(3, 2, 10, 12, hex_rgba("#6A4C93"))
    ic10.fill_rect(3, 2, 2, 12, hex_rgba("#432B66"))
    ic10.fill_rect(12, 3, 1, 10, hex_rgba("#F4ECE0"))
    ic10.fill_rect(6, 4, 5, 2, hex_rgba("#FFE07A"))
    ic10.fill_rect(6, 7, 5, 4, hex_rgba("#9C7ED6"))
    ic10.set(8, 8, hex_rgba("#FFF5B8"))
    ic10.apply_outline(hex_rgba("#1F1430"))

    # 11: can_collector 罐头富翁（闪亮双层金枪鱼大罐头塔）
    ic11 = PixelCanvas(16, 16)
    # 底层蓝罐
    ic11.fill_rect(2, 9, 12, 5, hex_rgba("#2C8EB5"))
    ic11.fill_rect(2, 12, 12, 2, hex_rgba("#1C6382"))
    ic11.fill_rect(4, 10, 8, 2, hex_rgba("#FFD56B"))
    ic11.fill_rect(3, 8, 10, 1, hex_rgba("#DCE4F0"))
    # 上层金罐
    ic11.fill_rect(4, 4, 8, 5, hex_rgba("#E0A638"))
    ic11.fill_rect(4, 7, 8, 2, hex_rgba("#B57A18"))
    ic11.fill_rect(5, 5, 6, 1, hex_rgba("#FFF5B8"))
    ic11.fill_rect(5, 3, 6, 2, hex_rgba("#F7BAC0"))
    ic11.set(6, 3, hex_rgba("#FFE5EA"))
    ic11.set(13, 2, hex_rgba("#FFFFFF"))
    ic11.set(2, 4, hex_rgba("#FFE97D"))
    ic11.apply_outline(hex_rgba("#19222E"))

    # 12: sprint10_clear 极速十波通关者（青蓝飞翼竞速秒表奖牌，严格对称防裁切）
    ic12 = PixelCanvas(16, 16)
    # 两侧对称疾风飞翼（保留 1px 描边余量）
    for wy, wx_l, col in ((6, 1, "#E8F9FF"), (7, 2, "#D2F4FF"), (8, 3, "#8CD9F5")):
        ic12.fill_rect(wx_l, wy, 3, 1, hex_rgba(col))
        ic12.fill_rect(15 - wx_l - 2, wy, 3, 1, hex_rgba(col))
    # 顶冠金环与按柄（留出 y=0 描边行）
    ic12.fill_rect(6, 2, 4, 1, hex_rgba("#FFF5B8"))
    ic12.fill_rect(7, 3, 2, 1, hex_rgba("#D99B29"))
    ic12.set(11, 4, hex_rgba("#FFE58F"))
    # 秒表金框外环（cx=7.5 对称）
    ic12.fill_ellipse(7.5, 9.0, 4.4, 4.4, lambda x, y, nx, ny: (
        hex_rgba("#FFF2B2") if ny < -0.2 else (hex_rgba("#E6A638") if ny < 0.35 else hex_rgba("#A86E18"))
    ))
    # 深青表盘与闪电指针
    ic12.fill_ellipse(7.5, 9.0, 3.1, 3.1, lambda x, y, nx, ny: hex_rgba("#1A435C") if ny < 0.1 else hex_rgba("#112C3D"))
    ic12.draw_line(7, 9, 7, 6, hex_rgba("#6CEEFF"))
    ic12.draw_line(8, 9, 10, 8, hex_rgba("#FFF6B8"))
    ic12.set(7, 9, hex_rgba("#FFFFFF"))
    ic12.set(8, 9, hex_rgba("#FFFFFF"))
    ic12.set(5, 8, hex_rgba("#9CF5FF"))
    ic12.set(9, 11, hex_rgba("#6CEEFF"))
    ic12.apply_outline(hex_rgba("#142433"))

    # 13: boss_rush_clear 三冠连战制霸者（对称绯红战盾与高对比三尖王冠）
    ic13 = PixelCanvas(16, 16)
    # 手工对称尖盾轮廓（宽度 x=2..13，中心 x=7.5）
    shield_rows = [
        (2, 4, 11),
        (3, 2, 13),
        (4, 2, 13),
        (5, 2, 13),
        (6, 2, 13),
        (7, 2, 13),
        (8, 3, 12),
        (9, 3, 12),
        (10, 4, 11),
        (11, 5, 10),
        (12, 6, 9),
        (13, 7, 8),
    ]
    for ry, x0, x1 in shield_rows:
        for rx in range(x0, x1 + 1):
            is_border = (rx == x0 or rx == x1 or ry == 2 or ry == 13)
            if is_border:
                ic13.set(rx, ry, hex_rgba("#FFE07A") if ry < 8 else hex_rgba("#C48A22"))
            else:
                ic13.set(rx, ry, hex_rgba("#B3293B") if ry < 7 else (hex_rgba("#821C2B") if ry < 11 else hex_rgba("#54111D")))
    # 鎏金三尖王冠（三峰连通清晰，配三颗 Boss 色宝石）
    crown_px = [
        (7, 4), (8, 4),
        (4, 5), (7, 5), (8, 5), (11, 5),
        (4, 6), (5, 6), (7, 6), (8, 6), (10, 6), (11, 6),
        (4, 7), (5, 7), (6, 7), (7, 7), (8, 7), (9, 7), (10, 7), (11, 7),
        (4, 8), (5, 8), (6, 8), (7, 8), (8, 8), (9, 8), (10, 8), (11, 8),
        (4, 9), (5, 9), (6, 9), (7, 9), (8, 9), (9, 9), (10, 9), (11, 9),
    ]
    for cx, cy in crown_px:
        col = "#FFF6B8" if cy <= 5 else ("#F2B830" if cy <= 8 else "#BA7A14")
        ic13.set(cx, cy, hex_rgba(col))
    ic13.set(7, 4, hex_rgba("#FFFFFF"))
    ic13.set(8, 4, hex_rgba("#FFF6B8"))
    ic13.set(4, 5, hex_rgba("#FFF6B8"))
    ic13.set(11, 5, hex_rgba("#FFF6B8"))
    # 三颗不同 Boss 宝石（橙 MK-V / 紫 G-IX / 红 K-9）
    ic13.set(5, 8, hex_rgba("#FF9B42"))
    ic13.set(7, 8, hex_rgba("#A898FF"))
    ic13.set(8, 8, hex_rgba("#A898FF"))
    ic13.set(10, 8, hex_rgba("#FF4D57"))
    ic13.set(4, 9, hex_rgba("#9E6410"))
    ic13.set(11, 9, hex_rgba("#9E6410"))
    ic13.apply_outline(hex_rgba("#240910"))

    # 14: balanced_duo_mvp 双猫平分秋色（严格对称银蓝×琥珀金均衡天平徽）
    ic14 = PixelCanvas(16, 16)
    # 中心立柱与底座（对称中心 x=7.5）
    ic14.fill_rect(7, 3, 2, 10, hex_rgba("#E0A638"))
    ic14.fill_rect(7, 4, 1, 8, hex_rgba("#FFF2B2"))
    ic14.fill_rect(5, 13, 6, 1, hex_rgba("#C48A22"))
    ic14.fill_rect(4, 12, 8, 1, hex_rgba("#FFE58F"))
    # 横梁
    ic14.fill_rect(2, 4, 12, 1, hex_rgba("#FFE58F"))
    ic14.fill_rect(2, 5, 12, 1, hex_rgba("#B87A18"))
    # 顶饰平衡金星
    ic14.fill_rect(7, 2, 2, 2, hex_rgba("#FFF8C8"))
    ic14.set(7, 2, hex_rgba("#FFFFFF"))
    # 吊链
    ic14.set(3, 6, hex_rgba("#DCE2EA"))
    ic14.set(12, 6, hex_rgba("#FFE58F"))
    # 左秤盘：Haru 银蓝小猫面圆盘
    ic14.fill_rect(2, 7, 3, 4, hex_rgba("#DCE2EA"))
    ic14.fill_rect(1, 8, 5, 2, hex_rgba("#B8C6D6"))
    ic14.fill_rect(2, 10, 3, 1, hex_rgba("#76889E"))
    ic14.set(2, 7, hex_rgba("#FFFFFF"))
    ic14.set(3, 8, hex_rgba("#8FA96B"))
    ic14.set(3, 9, hex_rgba("#F2A6B3"))
    # 右秤盘：Chuyi 琥珀金小猫面圆盘
    ic14.fill_rect(11, 7, 3, 4, hex_rgba("#E0A863"))
    ic14.fill_rect(10, 8, 5, 2, hex_rgba("#C6833E"))
    ic14.fill_rect(11, 10, 3, 1, hex_rgba("#8A4E20"))
    ic14.set(11, 7, hex_rgba("#FAF5EC"))
    ic14.set(12, 8, hex_rgba("#9AC66C"))
    ic14.set(12, 9, hex_rgba("#5B371C"))
    ic14.apply_outline(hex_rgba("#211812"))

    # 15: flawless_clear 无伤通关大师（对称冰白翡翠无瑕菱形神盾）
    ic15 = PixelCanvas(16, 16)
    for ry in range(2, 14):
        dist_y = abs(ry - 7.5)
        half = int(round(6.0 - dist_y))
        x0 = 7 - half
        x1 = 8 + half
        for rx in range(x0, x1 + 1):
            is_outer = (rx == x0 or rx == x1 or ry == 2 or ry == 13)
            if is_outer:
                ic15.set(rx, ry, hex_rgba("#FFF5B8") if rx + ry < 15 else hex_rgba("#D99B29"))
            elif rx <= 7 and ry <= 7:
                ic15.set(rx, ry, hex_rgba("#E8FFFF"))
            elif rx + ry < 15:
                ic15.set(rx, ry, hex_rgba("#98F2DB"))
            elif ry <= 9:
                ic15.set(rx, ry, hex_rgba("#4CC4AD"))
            else:
                ic15.set(rx, ry, hex_rgba("#2A8778"))
    # 中心无瑕四角星芒
    ic15.fill_rect(7, 7, 2, 2, hex_rgba("#FFFFFF"))
    ic15.set(7, 5, hex_rgba("#FFFFFF"))
    ic15.set(8, 5, hex_rgba("#FFFFFF"))
    ic15.set(7, 10, hex_rgba("#FFF6B8"))
    ic15.set(8, 10, hex_rgba("#FFF6B8"))
    ic15.set(5, 7, hex_rgba("#FFFFFF"))
    ic15.set(10, 8, hex_rgba("#FFF6B8"))
    ic15.apply_outline(hex_rgba("#16302B"))

    # 16: daily_dawn 每日破晓者（对称金橙晨曦半日升起 + 霞光天幕 + 蔚蓝海面金色倒影）
    ic16 = PixelCanvas(16, 16)
    # 圆润晨曦圆徽底盘（cx=7.5, cy=7.5）
    for ry in range(2, 14):
        dy = abs(ry - 7.5)
        half = 5 if dy <= 2.5 else (4 if dy <= 3.5 else (3 if dy <= 4.5 else 2))
        for rx in range(7 - half, 9 + half):
            if ry <= 4:
                col = "#2A3E6E"
            elif ry <= 6:
                col = "#664978"
            elif ry <= 8:
                col = "#CC6E5E"
            elif ry == 9:
                col = "#F09C56"
            elif ry == 10:
                col = "#2B74A3"
            elif ry == 11:
                col = "#1D547D"
            else:
                col = "#153C5E"
            ic16.set(rx, ry, hex_rgba(col))
    # 天幕微星与正中破晓晨光
    ic16.set(4, 4, hex_rgba("#FFF5C8"))
    ic16.set(11, 4, hex_rgba("#FFF5C8"))
    ic16.set(7, 3, hex_rgba("#FFFFFF"))
    ic16.set(8, 3, hex_rgba("#FFF5B8"))
    ic16.set(7, 4, hex_rgba("#FFE07A"))
    ic16.set(8, 4, hex_rgba("#FFE07A"))
    # 干净饱满的半轮金橙旭日（y=6..9，无突兀横杠）
    sun_rows = [
        (6, 6, 9, "#FFFBE0"),
        (7, 5, 10, "#FFE57A"),
        (8, 4, 11, "#FFC24D"),
        (9, 4, 11, "#FF9A36"),
    ]
    for ry, x0, x1, col in sun_rows:
        for rx in range(x0, x1 + 1):
            is_edge = (rx == x0 or rx == x1) and ry >= 7
            ic16.set(rx, ry, hex_rgba("#FFE57A" if (ry == 7 and is_edge) else col))
    # 日芯高光点
    ic16.fill_rect(7, 6, 2, 2, hex_rgba("#FFFFFF"))
    ic16.fill_rect(6, 7, 4, 1, hex_rgba("#FFF7BF"))
    # 蔚蓝海面与平滑渐窄的金色晨光倒影
    ic16.fill_rect(5, 10, 6, 1, hex_rgba("#FFE896"))
    ic16.fill_rect(6, 11, 4, 1, hex_rgba("#FFC466"))
    ic16.fill_rect(7, 12, 2, 1, hex_rgba("#FF9E4A"))
    ic16.apply_outline(hex_rgba("#141F36"))

    # 17: daily_streak_3 连续三日守护（对称炽金三簇圣火奖牌 + 古铜三宝石火盆）
    ic17 = PixelCanvas(16, 16)
    # 精致对称三簇连焰轮廓（无孤立单像素尖角，三峰清晰分明）
    flame_spec = [
        (2, 7, 8),
        (3, 7, 8),
        (4, 6, 9),
        (5, 6, 9),
        (6, 3, 12),
        (7, 3, 12),
        (8, 3, 12),
        (9, 4, 11),
    ]
    for ry, x0, x1 in flame_spec:
        for rx in range(x0, x1 + 1):
            dist = abs(rx - 7.5)
            if ry <= 3:
                col = "#FFF8CC" if dist < 1 else "#FFAC40"
            elif ry <= 5:
                col = "#FFFFFF" if (ry == 5 and dist < 1) else ("#FFE270" if dist < 1.3 else "#F26F2B")
            elif dist < 1.3:
                col = "#FFFFFF" if ry in (6, 7) else "#FFF2A6"
            elif dist < 2.6:
                col = "#FFB536" if ry < 9 else "#FF8A2B"
            else:
                col = "#E05224" if ry < 9 else "#B8351C"
            ic17.set(rx, ry, hex_rgba(col))
    # 左侧与右侧对称副火舌（各宽 2px，圆润过渡）
    ic17.set(4, 4, hex_rgba("#FFCF5C"))
    ic17.set(3, 5, hex_rgba("#FF9B38"))
    ic17.set(4, 5, hex_rgba("#FFE270"))
    ic17.set(11, 4, hex_rgba("#FFCF5C"))
    ic17.set(11, 5, hex_rgba("#FFE270"))
    ic17.set(12, 5, hex_rgba("#FF9B38"))
    # 古铜三宝石火盆底座（对称）
    ic17.fill_rect(3, 10, 10, 1, hex_rgba("#FFE58F"))
    ic17.fill_rect(4, 11, 8, 1, hex_rgba("#C47A29"))
    ic17.fill_rect(5, 12, 6, 1, hex_rgba("#8A4E1A"))
    ic17.fill_rect(4, 13, 8, 1, hex_rgba("#6E3B14"))
    # 象征连续 3 天的三色宝石腰带
    ic17.set(5, 11, hex_rgba("#FF704D"))
    ic17.set(7, 11, hex_rgba("#FFF5B8"))
    ic17.set(8, 11, hex_rgba("#FFF5B8"))
    ic17.set(10, 11, hex_rgba("#6CEEFF"))
    ic17.apply_outline(hex_rgba("#2B130B"))

    # 18: daily_seed_hunter 种子猎人（对称翡翠鎏金星盘罗盘 + 锐利青金菱晶种子）
    ic18 = PixelCanvas(16, 16)
    # 鎏金外环（cx=7.5, cy=7.5）
    ic18.fill_ellipse(7.5, 7.5, 5.7, 5.7, lambda x, y, nx, ny: (
        hex_rgba("#FFF5B8") if ny < -0.35 else (hex_rgba("#E6B03C") if ny < 0.35 else hex_rgba("#A66F1A"))
    ))
    # 深翡翠罗盘表盘
    ic18.fill_ellipse(7.5, 7.5, 4.1, 4.1, lambda x, y, nx, ny: (
        hex_rgba("#1E524A") if ny < 0 else hex_rgba("#10302C")
    ))
    # 干净对称四向罗盘指针凸耳
    ic18.set(7, 2, hex_rgba("#FFFFFF"))
    ic18.set(8, 2, hex_rgba("#FFF5B8"))
    ic18.set(7, 13, hex_rgba("#D99B29"))
    ic18.set(8, 13, hex_rgba("#B57A18"))
    ic18.set(2, 7, hex_rgba("#FFE58F"))
    ic18.set(2, 8, hex_rgba("#D99B29"))
    ic18.set(13, 7, hex_rgba("#FFE58F"))
    ic18.set(13, 8, hex_rgba("#D99B29"))
    # 上下对称锐利青金种子棱晶
    seed_rows = [
        (4, 7, 8),
        (5, 6, 9),
        (6, 5, 10),
        (7, 5, 10),
        (8, 5, 10),
        (9, 6, 9),
        (10, 7, 8),
    ]
    for ry, x0, x1 in seed_rows:
        for rx in range(x0, x1 + 1):
            if ry == 4:
                col = "#FFFFFF" if rx == 7 else "#E8FFFF"
            elif ry == 5:
                col = "#E8FFFF" if rx <= 7 else "#99F6FF"
            elif ry <= 7:
                col = "#FFFFFF" if (rx == 6 and ry == 6) else ("#76EEFF" if rx <= 7 else "#29B2CC")
            elif ry == 8:
                col = "#59E3F5" if rx <= 7 else "#1F8FA8"
            else:
                col = "#29B2CC" if ry == 9 else "#176B80"
            ic18.set(rx, ry, hex_rgba(col))
    # 内盘上下对称细刻线
    ic18.set(7, 11, hex_rgba("#1E524A"))
    ic18.set(8, 11, hex_rgba("#1E524A"))
    ic18.set(4, 7, hex_rgba("#6CEEFF"))
    ic18.set(11, 7, hex_rgba("#29B2CC"))
    ic18.apply_outline(hex_rgba("#122621"))

    # 19: combo_rank_s 锋芒毕露（深琥珀六角盾徽 + 清晰分离的耀金 S 字 + 左上冰青星点）
    ic19 = PixelCanvas(16, 16)
    ic19.fill_poly(
        [(7.5, 1.8), (13.2, 4.2), (12.6, 10.6), (7.5, 13.7), (2.4, 10.6), (1.8, 4.2)],
        lambda x, y: hex_rgba("#593212") if y < 6 else (hex_rgba("#3D200C") if y < 10 else hex_rgba("#241208")),
    )
    # 盾内沿金边（留出内部暗底衬托耀金 S）
    for px_s, py_s in [
        (7, 2), (8, 2), (4, 3), (5, 3), (6, 3), (9, 3), (10, 3), (11, 3),
        (2, 4), (3, 4), (12, 4), (13, 4),
        (2, 5), (2, 6), (2, 7), (2, 8), (2, 9),
        (13, 5), (13, 6), (13, 7), (13, 8), (13, 9),
        (3, 10), (12, 10), (4, 11), (11, 11), (5, 12), (10, 12), (6, 13), (9, 13), (7, 13), (8, 13),
    ]:
        ic19.set(px_s, py_s, hex_rgba("#E0A030") if py_s > 6 else hex_rgba("#FFE580"))
    # 立体耀金 S 字母（居中 5×7，清晰四周暗底分离）
    s_glyph = [
        (6, 5), (7, 5), (8, 5), (9, 5),
        (5, 6), (6, 6),
        (6, 7), (7, 7), (8, 7), (9, 7),
        (9, 8), (10, 8),
        (9, 9), (10, 9),
        (5, 10), (6, 10), (7, 10), (8, 10), (9, 10),
    ]
    for sx, sy in s_glyph:
        col = "#FFFFFF" if (sy == 5 and sx <= 8) else ("#FFF5A8" if sy <= 6 else ("#FFD84A" if sy <= 8 else "#EB9D24"))
        ic19.set(sx, sy, hex_rgba(col))
    ic19.set(9, 6, hex_rgba("#FFD84A"))
    ic19.set(5, 9, hex_rgba("#EB9D24"))
    ic19.set(4, 4, hex_rgba("#9CF5FF"))
    ic19.apply_outline(hex_rgba("#21100A"))

    # 20: combo_rank_ss 双猫无双（深绯绛圆盾 + 冰银×琥珀双 S 完整居中不压边）
    ic20 = PixelCanvas(16, 16)
    ic20.fill_ellipse(7.5, 7.5, 5.9, 5.9, lambda x, y, nx, ny: (
        hex_rgba("#F29248") if nx * nx + ny * ny > 0.76 and ny < 0
        else (hex_rgba("#B03428") if nx * nx + ny * ny > 0.76 else (hex_rgba("#4A141C") if ny < 0 else hex_rgba("#2B0A12")))
    ))
    # 左 S（x=4..6, y=5..10，3×6 紧凑锋锐）— 冰银蓝呼应 Haru
    for sx, sy in [
        (5, 5), (6, 5),
        (4, 6),
        (5, 7),
        (6, 8), (6, 9),
        (4, 9), (5, 10), (6, 10),
    ]:
        ic20.set(sx, sy, hex_rgba("#FFFFFF") if sy <= 5 else (hex_rgba("#9CF2FF") if sy <= 7 else hex_rgba("#4AB8DB")))
    # 右 S（x=9..11, y=5..10，3×6 紧凑锋锐）— 暖琥珀金呼应 Chuyi
    for sx, sy in [
        (10, 5), (11, 5),
        (9, 6),
        (10, 7),
        (11, 8), (11, 9),
        (9, 9), (10, 10), (11, 10),
    ]:
        ic20.set(sx, sy, hex_rgba("#FFFAD0") if sy <= 5 else (hex_rgba("#FFD85C") if sy <= 7 else hex_rgba("#F2882E")))
    # 上下对称小星点装饰
    ic20.set(7, 3, hex_rgba("#FFF5B8")); ic20.set(8, 3, hex_rgba("#9CF5FF"))
    ic20.set(7, 12, hex_rgba("#FFE066")); ic20.set(8, 12, hex_rgba("#FF9B70"))
    ic20.apply_outline(hex_rgba("#210A10"))

    # 21: combo_legend 喵星传说（深曜紫晶星圆底 + 尖锐五尖鎏金皇冠 + 粉金×电青星辉）
    ic21 = PixelCanvas(16, 16)
    ic21.fill_ellipse(7.5, 8.0, 5.9, 5.6, lambda x, y, nx, ny: (
        hex_rgba("#FF94C6") if nx * nx + ny * ny > 0.72 and nx < 0
        else (hex_rgba("#7CEEFF") if nx * nx + ny * ny > 0.72 else (hex_rgba("#3D1B4D") if ny < 0 else hex_rgba("#1E0D2E")))
    ))
    crown_pts = [
        (4, 9), (5, 9), (6, 9), (7, 9), (8, 9), (9, 9), (10, 9), (11, 9),
        (4, 8), (5, 8), (6, 8), (7, 8), (8, 8), (9, 8), (10, 8), (11, 8),
        (4, 6), (4, 7), (5, 7),
        (7, 4), (8, 4), (7, 5), (8, 5), (6, 6), (7, 6), (8, 6), (9, 6), (6, 7), (7, 7), (8, 7), (9, 7),
        (10, 7), (11, 6), (11, 7),
    ]
    for cx, cy in crown_pts:
        col = "#FFFFFF" if cy <= 4 else ("#FFF5B8" if cy <= 5 else ("#FFD84A" if cy <= 7 else ("#E5A024" if cy == 8 else "#A86914")))
        ic21.set(cx, cy, hex_rgba(col))
    ic21.set(5, 8, hex_rgba("#7CEEFF"))
    ic21.set(7, 7, hex_rgba("#FF6BA8")); ic21.set(8, 7, hex_rgba("#FF9AD0"))
    ic21.set(10, 8, hex_rgba("#7CEEFF"))
    ic21.set(7, 11, hex_rgba("#FFF5B8")); ic21.set(8, 11, hex_rgba("#FFF5B8"))
    ic21.set(5, 11, hex_rgba("#FF94C6")); ic21.set(10, 11, hex_rgba("#7CEEFF"))
    ic21.apply_outline(hex_rgba("#1A0B24"))

    # 22: dash_cancel_master 取消拍大师（深青曜石底 + 干净暖金半月节拍环 + 连贯冰银猫爪粉肉垫）
    ic22 = PixelCanvas(16, 16)
    ic22.fill_rect(2, 2, 12, 12, hex_rgba("#163140"))
    ic22.fill_rect(3, 3, 10, 10, hex_rgba("#0E1D28"))
    # 左下→右上斜向残影带
    for rx, ry, col in [
        (3, 11, "#2A6B85"), (4, 10, "#3589A8"), (4, 11, "#2A6B85"),
        (3, 8, "#2A6B85"), (4, 7, "#4FB2CC"),
    ]:
        ic22.set(rx, ry, hex_rgba(col))
    # 清晰平滑的暖金斜弧节拍环（外侧独立不撞趾）
    for rx, ry in [(6, 12), (7, 12), (8, 12), (9, 11), (10, 10), (11, 9), (12, 8), (12, 6), (11, 5), (10, 4)]:
        ic22.set(rx, ry, hex_rgba("#FFE066") if ry <= 8 else hex_rgba("#E09A2B"))
    # 完整连贯的银白猫爪（居中偏左，四趾贴合掌心 + 粉肉垫）
    ic22.fill_ellipse(7.5, 8.8, 2.4, 1.9, lambda x, y, nx, ny: hex_rgba("#FFFFFF") if ny < -0.1 else hex_rgba("#AEEBFF"))
    for tx, ty in [(5, 7), (6, 6), (8, 6), (9, 7)]:
        ic22.set(tx, ty, hex_rgba("#FFFFFF"))
        ic22.set(tx, ty + 1, hex_rgba("#C8F4FF"))
    ic22.set(7, 9, hex_rgba("#FF8EB2")); ic22.set(8, 9, hex_rgba("#FFC2D6"))
    ic22.set(11, 3, hex_rgba("#FFF5B8"))
    ic22.apply_outline(hex_rgba("#0C1821"))

    # 23: onsen_pilgrim 晴雪温泉巡礼者（深松青圆徽 + 清晰雪冠山峰 + 碧青波弧泉池与圆润金柚）
    ic23 = PixelCanvas(16, 16)
    ic23.fill_ellipse(7.5, 7.5, 5.9, 5.9, lambda x, y, nx, ny: (
        hex_rgba("#E8D6B4") if nx * nx + ny * ny > 0.78 and ny < 0
        else (hex_rgba("#9E7749") if nx * nx + ny * ny > 0.78
              else (hex_rgba("#4C93C4") if ny < -0.05 else hex_rgba("#247A8F")))
    ))
    # 远景雪冠晴山（y=4..7，带暗石蓝山麓阴影增加立体对比）
    for my, x0, x1 in [(4, 7, 8), (5, 6, 9), (6, 5, 10), (7, 4, 11)]:
        for mx in range(x0, x1 + 1):
            is_snow = my <= 5 or (my == 6 and mx in (6, 7, 8, 9))
            ic23.set(mx, my, hex_rgba("#FFFFFF" if (my == 4 or mx in (7, 8)) else "#D6EEFC") if is_snow else hex_rgba("#385673"))
    # 下半碧青露天汤池与柔白涟漪
    for wy in range(8, 12):
        for wx in range(4, 12):
            if (wx - 7.5) ** 2 + (wy - 7.5) ** 2 <= 21.5:
                ic23.set(wx, wy, hex_rgba("#62D4E6") if wy == 8 else (hex_rgba("#3CA8BF") if wy <= 10 else hex_rgba("#236E85")))
    ic23.set(5, 9, hex_rgba("#E0FCFF")); ic23.set(6, 9, hex_rgba("#E0FCFF"))
    ic23.set(7, 11, hex_rgba("#C2F5FF"))
    # 偏右漂浮圆润金柚（2×2 高光层次）与 1px 嫩绿蒂叶
    ic23.fill_rect(9, 8, 2, 2, hex_rgba("#FFE054"))
    ic23.set(9, 8, hex_rgba("#FFFAD0"))
    ic23.set(10, 9, hex_rgba("#D98E1A"))
    ic23.set(10, 7, hex_rgba("#76D162"))
    ic23.apply_outline(hex_rgba("#1A2630"))

    # 24: tour_six_realms 六界巡礼猫（深午夜圆徽 + 古铜金边 + 六色主题宝石环 + 中心耀金四芒星罗盘）
    ic24 = PixelCanvas(16, 16)
    ic24.fill_ellipse(7.5, 7.5, 5.9, 5.9, lambda x, y, nx, ny: (
        hex_rgba("#FFE580") if nx * nx + ny * ny > 0.76 and ny < 0
        else (hex_rgba("#C48424") if nx * nx + ny * ny > 0.76
              else (hex_rgba("#243A66") if ny < 0 else hex_rgba("#131F3B")))
    ))
    # 六色主题琉璃珠均匀分布于内环
    gem_ring = [
        (7, 3, "#FFE066"), (8, 3, "#FFF3B8"),   # 客厅暖阳
        (11, 5, "#FF8FA3"),                     # 阳台暮霞
        (11, 10, "#75E68B"),                    # 温室翡翠
        (7, 12, "#68E2F2"), (8, 12, "#AEEBFF"), # 晴雪温泉
        (4, 10, "#E8A65C"),                     # 雨夜咖啡
        (4, 5, "#7FB8FF"),                      # 深夜书房
    ]
    for gx, gy, gcol in gem_ring:
        ic24.set(gx, gy, hex_rgba(gcol))
    # 中心鎏金罗盘四芒星（清晰分离）
    for cx, cy, col in [
        (7, 5, "#FFF5B8"), (8, 5, "#FFD84A"),
        (7, 6, "#FFFFFF"), (8, 6, "#FFE066"),
        (5, 7, "#9CEBFF"), (6, 7, "#D9F7FF"), (7, 7, "#FFFFFF"), (8, 7, "#FFFFFF"), (9, 7, "#FFE066"), (10, 7, "#E09A2B"),
        (5, 8, "#6BC4E6"), (6, 8, "#AEEBFF"), (7, 8, "#FFE066"), (8, 8, "#F2B63D"), (9, 8, "#E09A2B"), (10, 8, "#B86E18"),
        (7, 9, "#FFE066"), (8, 9, "#E09A2B"),
        (7, 10, "#D98E24"), (8, 10, "#A86314"),
    ]:
        ic24.set(cx, cy, hex_rgba(col))
    ic24.apply_outline(hex_rgba("#141826"))

    # 25: double_event_lucky 双倍欧皇喵（深曜紫晶圆徽 + 粉金双边 + 左金罐/薄荷叶 + 内衬留白耀金 ×2）
    ic25 = PixelCanvas(16, 16)
    ic25.fill_ellipse(7.5, 7.5, 6.0, 6.0, lambda x, y, nx, ny: (
        hex_rgba("#FFE082") if nx * nx + ny * ny > 0.78 and nx < 0
        else (hex_rgba("#C770F2") if nx * nx + ny * ny > 0.78
              else (hex_rgba("#4A1E6B") if ny < 0 else hex_rgba("#240E3A")))
    ))
    # 左侧小金罐徽记（x=3..5, y=4..6）
    ic25.fill_rect(3, 5, 3, 2, hex_rgba("#E0A030"))
    ic25.fill_rect(3, 4, 3, 1, hex_rgba("#FFF5B8"))
    ic25.set(4, 6, hex_rgba("#6AD1FF"))
    # 左下翠绿薄荷叶（x=4..5, y=9..11）
    ic25.set(4, 9, hex_rgba("#9EFFA6"))
    ic25.set(3, 10, hex_rgba("#6CE08A"))
    ic25.set(4, 10, hex_rgba("#42B864"))
    ic25.set(5, 10, hex_rgba("#7FF58F"))
    ic25.set(4, 11, hex_rgba("#2E8547"))
    # 中间粉白乘号 ×（x=6..8, y=7..9，不撞外圈）
    for mx, my in [(6, 7), (8, 7), (7, 8), (6, 9), (8, 9)]:
        ic25.set(mx, my, hex_rgba("#FFD9EE"))
    # 右侧紧凑耀金数字 2（x=9..11, y=5..10，四周留出深紫呼吸边）
    for nx, ny in [
        (9, 5), (10, 5),
        (11, 6),
        (10, 7),
        (9, 8),
        (9, 9),
        (9, 10), (10, 10), (11, 10),
    ]:
        col = "#FFFFFF" if ny == 5 and nx == 9 else ("#FFF5A8" if ny == 5 else ("#FFD84A" if ny <= 8 else "#EB9D24"))
        ic25.set(nx, ny, hex_rgba(col))
    ic25.set(11, 5, hex_rgba("#FFE580"))
    ic25.set(7, 3, hex_rgba("#FFF5B8"))
    ic25.set(7, 12, hex_rgba("#9CF5FF"))
    ic25.apply_outline(hex_rgba("#1A0B24"))

    icons = [
        ic0, ic1, ic2, ic3, ic4, ic5, ic6, ic7,
        ic8, ic9, ic10, ic11, ic12, ic13, ic14, ic15,
        ic16, ic17, ic18, ic19, ic20, ic21, ic22, ic23,
        ic24, ic25,
    ]
    for idx, ic in enumerate(icons):
        sheet.alpha_composite(ic.img, (idx * 16, 0))
    return sheet


def build_nest_decor_sheet() -> Image.Image:
    """生成 6 套双猫小窝装扮精灵表（288×40，每套 48×40，中心锚点 (24, 26)）。"""
    sheet = Image.new("RGBA", (288, 40), (0, 0, 0, 0))
    outline = hex_rgba("#2B1A10")

    def make_base_bed(cv: PixelCanvas, outer_hi: RGBA, outer_dk: RGBA, inner_hi: RGBA, inner_dk: RGBA) -> None:
        cv.fill_ellipse(24, 26, 15.4, 9.5, lambda x, y, nx, ny: outer_dk if ny > 0.25 else outer_hi)
        cv.fill_ellipse(24, 25, 10.6, 5.7, lambda x, y, nx, ny: inner_hi if ny < 0 else inner_dk)

    # 0: default 素雅棉窝（与原猫窝保持一致并增加柔和针脚）
    b0 = PixelCanvas(48, 40)
    make_base_bed(b0, hex_rgba("#EB9482"), hex_rgba("#D66E5E"), hex_rgba("#F2E5D2"), hex_rgba("#DAC8B0"))
    b0.set(16, 25, hex_rgba("#C8B49A"))
    b0.set(32, 25, hex_rgba("#C8B49A"))
    b0.apply_outline(outline)
    sheet.alpha_composite(b0.img, (0, 0))

    # 1: ribbon_cushion 绯红蝴蝶结靠垫（蕾丝花边 + 蝴蝶结 + 迷你金铃铛）
    b1 = PixelCanvas(48, 40)
    make_base_bed(b1, hex_rgba("#E85D66"), hex_rgba("#A8303B"), hex_rgba("#FFF5E8"), hex_rgba("#E6D2BC"))
    # 奶油蕾丝点缀外缘
    for ang_i in range(12):
        a = ang_i * math.tau / 12
        lx = int(round(24 + math.cos(a) * 14.5))
        ly = int(round(25 + math.sin(a) * 8.8))
        b1.set(lx, ly, hex_rgba("#FAF5EC"))
    # 正前方绯红大蝴蝶结 + 金铃铛
    b1.fill_poly([(17, 31), (24, 34), (17, 37)], lambda x, y: hex_rgba("#FF8D96") if y < 34 else hex_rgba("#CC3A46"))
    b1.fill_poly([(31, 31), (24, 34), (31, 37)], lambda x, y: hex_rgba("#FF8D96") if y < 34 else hex_rgba("#CC3A46"))
    b1.fill_ellipse(24, 34.5, 2.3, 2.3, lambda x, y, nx, ny: hex_rgba("#FFF5B8") if ny < 0 else hex_rgba("#E6A638"))
    b1.set(24, 35, hex_rgba("#8A5810"))
    b1.apply_outline(outline)
    sheet.alpha_composite(b1.img, (48, 0))

    # 2: star_rug 星月小夜灯（靛蓝星月圆毯 + 右侧矮脚暖黄小夜灯）
    b2 = PixelCanvas(48, 40)
    # 垫底圆毯
    b2.fill_ellipse(24, 28, 21.2, 10.5, lambda x, y, nx, ny: (
        hex_rgba("#F0C975") if nx * nx + ny * ny > 0.82 else (hex_rgba("#384D8C") if ny < 0 else hex_rgba("#243361"))
    ))
    b2.set(10, 29, hex_rgba("#FFF3C4"))
    b2.set(36, 32, hex_rgba("#FFF3C4"))
    b2.set(16, 35, hex_rgba("#A9C8FF"))
    b2.set(30, 36, hex_rgba("#F0C975"))
    # 星夜小窝主体
    make_base_bed(b2, hex_rgba("#526EB8"), hex_rgba("#31447C"), hex_rgba("#E8F0FF"), hex_rgba("#C2D2EE"))
    b2.set(21, 24, hex_rgba("#FFE58F"))
    b2.set(27, 26, hex_rgba("#FFE58F"))
    # 右上迷你暖黄梯形灯罩小夜灯
    b2.fill_poly([(38, 12), (43, 12), (45, 18), (36, 18)], lambda x, y: hex_rgba("#FFFCE0") if y < 15 else hex_rgba("#FFD37A"))
    b2.fill_rect(38, 12, 5, 1, hex_rgba("#C99B59"))
    b2.fill_rect(36, 18, 9, 1, hex_rgba("#E0A638"))
    b2.fill_rect(40, 19, 1, 4, hex_rgba("#6E4B32"))
    b2.fill_rect(38, 23, 5, 2, hex_rgba("#4D311E"))
    b2.apply_outline(hex_rgba("#1B1624"))
    sheet.alpha_composite(b2.img, (96, 0))

    # 3: fish_crown 黄金小鱼干宝座（皇家紫金窝 + 双耳金冠靠背 + 闪亮小鱼干小旗）
    b3 = PixelCanvas(48, 40)
    # 底层鎏金流苏垫
    b3.fill_ellipse(24, 28, 20.6, 10.2, lambda x, y, nx, ny: (
        hex_rgba("#FFE58F") if (x + y) % 3 == 0 and nx * nx + ny * ny > 0.78 else (hex_rgba("#6E336E") if ny < 0 else hex_rgba("#471E47"))
    ))
    # 皇家金冠靠背
    b3.fill_poly([(12, 22), (14, 12), (19, 18), (24, 10), (29, 18), (34, 12), (36, 22)], lambda x, y: (
        hex_rgba("#FFF5B8") if y < 15 else (hex_rgba("#F2B830") if y < 19 else hex_rgba("#B57A18"))
    ))
    b3.set(24, 16, hex_rgba("#FF4D5A"))
    b3.set(17, 19, hex_rgba("#8CF2FF"))
    b3.set(31, 19, hex_rgba("#8CF2FF"))
    # 天鹅绒软窝
    make_base_bed(b3, hex_rgba("#9E3B72"), hex_rgba("#66204A"), hex_rgba("#FFF5E8"), hex_rgba("#F2D2B4"))
    # 左侧冠军小鱼干小旗（带清晰鱼尾与鱼眼）
    b3.draw_line(6, 26, 6, 8, hex_rgba("#E6B873"))
    b3.fill_rect(7, 8, 10, 6, hex_rgba("#2C8EB5"))
    b3.fill_rect(7, 13, 10, 1, hex_rgba("#1C6382"))
    b3.fill_ellipse(10.5, 10.8, 2.3, 1.3, lambda x, y, nx, ny: hex_rgba("#FFF2B8") if ny < 0 else hex_rgba("#FFE066"))
    b3.fill_poly([(13, 11), (15, 9), (15, 13)], lambda x, y: hex_rgba("#FFE066"))
    b3.set(9, 10, hex_rgba("#2B1A10"))
    b3.set(6, 6, hex_rgba("#FFFFFF"))
    b3.apply_outline(hex_rgba("#24121F"))
    sheet.alpha_composite(b3.img, (144, 0))

    # 4: cafe_nook 雨夜咖啡窝（格子咖啡桌布垫 + 焦糖拿铁爱心窝 + 迷你陶瓷热杯 + 黄铜小台灯）
    b4 = PixelCanvas(48, 40)
    # 底层格子咖啡桌布圆垫（浓缩棕/深烘棕方格 + 焦糖金锁边，预留底部 1px 轮廓安全边距）
    b4.fill_ellipse(
        24,
        27.5,
        21.0,
        9.8,
        lambda x, y, nx, ny: (
            hex_rgba("#E0AA5E")
            if nx * nx + ny * ny > 0.84
            else (
                hex_rgba("#6E462D")
                if ((x // 3) + (y // 2)) % 2 == 0
                else hex_rgba("#442818")
            )
        ),
    )
    # 温暖格纹高光点缀（奶油浅米边饰）
    for ang_i in range(16):
        a = ang_i * math.tau / 16
        if ang_i % 2 == 0:
            px = int(round(24 + math.cos(a) * 19.3))
            py = int(round(27.5 + math.sin(a) * 8.9))
            b4.set(px, py, hex_rgba("#F5E2C2"))
    # 焦糖拿铁软窝主体（提亮暖肉桂烘边增强与深烘桌布的层次分离 + 燕麦奶泡内垫）
    make_base_bed(
        b4,
        hex_rgba("#CC884E"),
        hex_rgba("#965A2E"),
        hex_rgba("#FCF5EA"),
        hex_rgba("#E0CBB0"),
    )
    # 窝边柔和压线针脚
    for px, py in ((13, 22), (17, 19), (24, 18), (31, 19), (35, 22)):
        b4.set(px, py, hex_rgba("#F0BA82"))
    # 奶泡枕中央丝滑咖啡爱心拉花（实心两层明暗，干净清晰）
    latte_hi = hex_rgba("#B37648")
    latte_mid = hex_rgba("#8F5A34")
    latte_dk = hex_rgba("#683D20")
    for hx, hy, c in (
        (22, 23, latte_hi), (23, 23, latte_mid), (25, 23, latte_hi), (26, 23, latte_mid),
        (21, 24, latte_hi), (22, 24, latte_mid), (23, 24, latte_mid), (24, 24, latte_mid),
        (25, 24, latte_mid), (26, 24, latte_mid), (27, 24, latte_dk),
        (22, 25, latte_mid), (23, 25, latte_mid), (24, 25, latte_mid), (25, 25, latte_dk), (26, 25, latte_dk),
        (23, 26, latte_dk), (24, 26, latte_dk), (25, 26, latte_dk),
        (24, 27, latte_dk),
    ):
        b4.set(hx, hy, c)
    # 左上胡桃木小杯垫 + 迷你奶油陶瓷热拿铁杯（左耳 C 柄）
    b4.fill_ellipse(10.5, 20.5, 4.8, 2.2, lambda x, y, nx, ny: hex_rgba("#6E4427") if ny < 0 else hex_rgba("#4A2B18"))
    b4.fill_rect(8, 13, 5, 7, hex_rgba("#ECEFF2"))
    b4.fill_rect(8, 13, 1, 7, hex_rgba("#FFFFFF"))
    b4.fill_rect(12, 13, 1, 7, hex_rgba("#AEBAC4"))
    b4.fill_rect(8, 16, 5, 2, hex_rgba("#C48346"))
    b4.set(10, 16, hex_rgba("#5E341B"))
    # C 形厚耳柄
    b4.set(6, 14, hex_rgba("#D8E0E6"))
    b4.set(7, 14, hex_rgba("#FFFFFF"))
    b4.set(6, 15, hex_rgba("#C2CCD4"))
    b4.set(6, 16, hex_rgba("#AEBAC4"))
    b4.set(6, 17, hex_rgba("#AEBAC4"))
    b4.set(7, 17, hex_rgba("#C2CCD4"))
    # 咖啡液面与奶泡高光
    b4.fill_rect(9, 13, 3, 1, hex_rgba("#6A3D22"))
    b4.set(10, 13, hex_rgba("#DFB484"))
    # 右上迷你黄铜暖光咖啡台灯（弧形铜灯罩 + 琥珀暖光芯 + 细杆底座）
    b4.fill_poly(
        [(37, 10), (42, 10), (44, 15), (35, 15)],
        lambda x, y: (
            hex_rgba("#F2CA74") if y <= 11 else (hex_rgba("#C98E3A") if y <= 13 else hex_rgba("#946020"))
        ),
    )
    b4.fill_rect(36, 15, 7, 1, hex_rgba("#FFF5C2"))
    b4.fill_rect(38, 16, 3, 1, hex_rgba("#FFD67A"))
    b4.fill_rect(40, 16, 1, 6, hex_rgba("#754E22"))
    b4.fill_rect(38, 22, 5, 2, hex_rgba("#543519"))
    b4.fill_rect(39, 22, 3, 1, hex_rgba("#C98E3A"))
    # 深烘浓缩咖选择性外轮廓
    b4.apply_outline(hex_rgba("#26150E"))
    # 无粗黑边的柔雾热气团（独立绘在轮廓线外侧）
    st_hi = (255, 252, 245, 232)
    st_md = (238, 228, 214, 190)
    st_lt = (224, 214, 198, 140)
    for sx, sy, col in (
        (9, 10, st_hi), (10, 9, st_hi), (9, 8, st_md), (10, 7, st_lt),
        (12, 10, st_md), (12, 9, st_hi), (13, 8, st_md), (12, 6, st_lt),
    ):
        b4.set(sx, sy, col)
    sheet.alpha_composite(b4.img, (192, 0))

    # 5: onsen_nook 桧木暖汤窝（青海波竹席垫 + 桧木毛巾软窝 + 浅青「ゆ」/波纹压绣 + 金柚汤碟 + 雪见石灯笼 + 柔雾蒸汽）
    b5 = PixelCanvas(48, 40)
    # 底层青海波温泉竹席圆垫（藏青底 + 浅青波弧 + 古铜金锁边）
    def seigaiha_col(x: int, y: int) -> RGBA:
        gx = (x + (4 if (y // 4) % 2 else 0)) % 8
        gy = y % 4
        dx = gx - 4
        dy = gy - 4
        d2 = dx * dx + dy * dy
        if 8 <= d2 <= 12 or 1 <= d2 <= 3:
            return hex_rgba("#52A0B0")
        return hex_rgba("#2D5F70") if (x + y) % 2 == 0 else hex_rgba("#1E3D4B")

    b5.fill_ellipse(
        24,
        27.5,
        20.8,
        9.6,
        lambda x, y, nx, ny: (
            hex_rgba("#E0B468")
            if nx * nx + ny * ny > 0.84
            else seigaiha_col(x, y)
        ),
    )
    # 外缘珍珠白/雪点缀
    for ang_i in range(16):
        a = ang_i * math.tau / 16
        if ang_i % 2 == 0:
            px = int(round(24 + math.cos(a) * 19.2))
            py = int(round(27.5 + math.sin(a) * 8.7))
            b5.set(px, py, hex_rgba("#EBF5FC"))
    # 前景两侧轻薄软雪小枕（紧凑收边不抢金锁边轮廓）
    b5.fill_ellipse(7.0, 33.2, 3.3, 1.7, lambda x, y, nx, ny: hex_rgba("#FFFFFF") if ny < -0.2 else (hex_rgba("#BDD8EC") if ny > 0.35 else hex_rgba("#EBF5FC")))
    b5.fill_ellipse(41.0, 33.2, 3.3, 1.7, lambda x, y, nx, ny: hex_rgba("#FFFFFF") if ny < -0.2 else (hex_rgba("#BDD8EC") if ny > 0.35 else hex_rgba("#EBF5FC")))
    # 桧木温泉桶软窝主体（暖桧木竖板 + 蓬松奶油白温泉浴巾内垫）
    make_base_bed(
        b5,
        hex_rgba("#C89462"),
        hex_rgba("#96653C"),
        hex_rgba("#FFFFFF"),
        hex_rgba("#D6E6F2"),
    )
    # 桧木竖板接缝暗线
    for vx in (14, 18, 22, 26, 30, 34):
        for vy in range(28, 35):
            if b5.get(vx, vy)[3] > 0 and vy >= 30:
                b5.set(vx, vy, hex_rgba("#6B472B"))
    # 平滑贴合椭圆下弧的连续古铜金属箍带 + 亮铜铆钉
    for bx in range(11, 38):
        t = (bx - 24) / 14.0
        by = int(round(32.3 - t * t * 2.7))
        if b5.get(bx, by)[3] > 0:
            is_hi = abs(bx - 24) <= 5
            is_rivet = bx in (16, 32)
            b5.set(bx, by, hex_rgba("#FFF2B2") if is_rivet else (hex_rgba("#E8BE6E") if is_hi else hex_rgba("#C28F3A")))
            if by + 1 < 40 and b5.get(bx, by + 1)[3] > 0:
                b5.set(bx, by + 1, hex_rgba("#8F6224"))
    # 内垫中央柔和温泉波纹徽记（三道优雅浅青波弧 + 顶部一缕粉红汤徽，像 cafe_nook 爱心一样一眼辨识）
    w_c = hex_rgba("#4EA7BA")
    w_lt = hex_rgba("#8ED4E3")
    for wx in (19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29):
        wy = 26 + (0 if (wx // 2) % 2 == 0 else 1)
        b5.set(wx, wy, w_c if wx % 2 == 0 else w_lt)
    # 三缕经典迷你温泉汤徽（居中于内垫上侧）
    st_m = hex_rgba("#EE7C8E")
    st_h = hex_rgba("#F7B0BC")
    for sx_i, ox in enumerate((21, 24, 27)):
        b5.set(ox, 24, st_m)
        b5.set(ox + (1 if sx_i != 1 else 0), 23, st_h)
        b5.set(ox, 22, st_m)
    # 右缘折叠小手巾卷（带清晰阴影边）
    b5.fill_rect(29, 22, 5, 3, hex_rgba("#FFFDF6"))
    b5.fill_rect(29, 24, 5, 1, hex_rgba("#B8C9D8"))
    b5.fill_rect(29, 23, 5, 1, hex_rgba("#F08A9B"))
    b5.set(30, 22, hex_rgba("#FFFFFF"))
    # 左上迷你石砌金柚汤碟（碧青泉水 + 漂浮饱满金柚 + 竹制小汤勺）
    b5.fill_ellipse(10.0, 19.6, 5.4, 3.2, lambda x, y, nx, ny: hex_rgba("#7C8794") if ny < 0 else hex_rgba("#4B5460"))
    b5.fill_ellipse(10.0, 18.8, 4.1, 2.0, lambda x, y, nx, ny: hex_rgba("#B2F0FA") if ny < -0.3 else (hex_rgba("#2E8EA0") if ny > 0.35 else hex_rgba("#4FB8C8")))
    b5.fill_ellipse(9.5, 17.4, 2.2, 1.8, lambda x, y, nx, ny: hex_rgba("#FFF4A8") if nx < -0.15 and ny < -0.1 else (hex_rgba("#C98218") if ny > 0.35 else hex_rgba("#F5B636")))
    b5.set(9, 16, hex_rgba("#FFFFFF"))
    b5.set(10, 15, hex_rgba("#66C452"))
    b5.draw_line(12, 18, 15, 13, hex_rgba("#D6C27E"))
    b5.set(15, 13, hex_rgba("#947E44"))
    # 右上迷你雪见暖光石灯笼（雪顶笠帽 + 渐变琥珀灯芯 + 石柱底座）
    b5.fill_poly([(35, 14), (40, 9), (45, 14)], lambda x, y: hex_rgba("#FFFFFF") if y <= 11 else (hex_rgba("#9BA4AE") if y == 12 else hex_rgba("#636B75")))
    b5.fill_rect(39, 8, 2, 1, hex_rgba("#EBF5FC"))
    b5.fill_rect(37, 14, 6, 4, hex_rgba("#525B66"))
    b5.fill_rect(38, 15, 4, 2, hex_rgba("#FFC452"))
    b5.fill_rect(39, 15, 2, 1, hex_rgba("#FFF8C8"))
    b5.fill_rect(38, 16, 4, 1, hex_rgba("#E68A32"))
    b5.fill_rect(39, 18, 2, 4, hex_rgba("#7C8794"))
    b5.fill_rect(37, 22, 6, 2, hex_rgba("#4B5460"))
    b5.fill_rect(38, 22, 4, 1, hex_rgba("#9BA4AE"))
    # 深石板冷棕轮廓线（与雪蓝及暖木均协调）
    b5.apply_outline(hex_rgba("#1E242E"))
    # 无黑边柔雾温泉蒸汽（绘在轮廓外侧保持通透）
    st_hi = (255, 255, 255, 232)
    st_md = (228, 245, 252, 186)
    st_lt = (210, 236, 248, 130)
    for sx, sy, col in (
        (8, 12, st_hi), (9, 11, st_hi), (8, 10, st_md), (9, 9, st_lt),
        (11, 13, st_md), (12, 11, st_hi), (11, 10, st_md), (12, 8, st_lt),
        (21, 17, st_md), (22, 16, st_hi), (21, 15, st_lt),
        (25, 16, st_md), (24, 15, st_hi), (25, 13, st_lt),
    ):
        b5.set(sx, sy, col)
    sheet.alpha_composite(b5.img, (240, 0))

    return sheet


def build_duo_emblem() -> Image.Image:
    """绘制 24×24 双猫合体连携徽章（左银右金双猫清晰侧脸 + 顶部共鸣星辉）。"""
    c = PixelCanvas(24, 24)

    # 柔和菱形底盾（深紫棕夜色衬托银金对比）
    c.fill_poly(
        [(12, 1), (22, 12), (12, 22), (2, 12)],
        lambda x, y: hex_rgba("#342C3D") if x < 12 else hex_rgba("#40291B"),
    )
    # 盾内侧银金双色高光边框
    c.draw_line(12, 2, 3, 12, hex_rgba("#9FB6D1"))
    c.draw_line(3, 12, 12, 21, hex_rgba("#6E7782"))
    c.draw_line(12, 2, 21, 12, hex_rgba("#F4CC82"))
    c.draw_line(21, 12, 12, 21, hex_rgba("#C6833E"))

    # 左侧 Haru 银渐层半身头像（发腮银白 + 炭灰耳尖 + 橄榄绿眼 + 砖红小鼻）
    c.fill_poly([(4, 12), (5, 7), (9, 10)], lambda x, y: HARU["charcoal"] if y < 9 else HARU["silver_lt"])
    c.set(5, 7, HARU["charcoal_dk"])
    c.fill_ellipse(7.8, 13.6, 3.8, 3.5, lambda x, y, nx, ny: HARU["white_hi"] if ny > 0.05 else HARU["silver"])
    c.fill_rect(6, 12, 2, 2, HARU["eye"])
    c.set(6, 12, HARU["eye_hi"])
    c.set(9, 13, HARU["nose"])

    # 右侧 Chuyi 金棕虎斑狮鬃头像（奶油围脖 + 黑色猞猁耳尖 + 翡翠绿眼 + 砖橘小鼻）
    c.fill_poly([(15, 10), (19, 7), (20, 12)], lambda x, y: CHUYI["amber_dk"] if y < 9 else CHUYI["gold"])
    c.set(19, 6, CHUYI["tuft"])
    c.set(20, 6, CHUYI["tuft"])
    c.fill_ellipse(16.2, 13.6, 4.0, 3.6, lambda x, y, nx, ny: CHUYI["cream_hi"] if ny > 0.1 else CHUYI["gold_hi"])
    c.fill_rect(16, 12, 2, 2, CHUYI["eye"])
    c.set(17, 12, CHUYI["eye_hi"])
    c.set(14, 13, CHUYI["nose"])

    # 顶部共鸣四角星辉（不遮挡双猫脸庞）
    c.fill_rect(11, 4, 2, 6, hex_rgba("#FFE994"))
    c.fill_rect(9, 6, 6, 2, hex_rgba("#DCE8F7"))
    c.fill_rect(11, 6, 2, 2, hex_rgba("#FFFFFF"))
    # 下方羁绊金色小光点
    c.fill_rect(11, 15, 2, 3, hex_rgba("#FF9EAA"))
    c.set(11, 15, hex_rgba("#FFF0F3"))

    # 选择性深色轮廓线
    c.apply_outline(hex_rgba("#1E161A"))
    return c.img


def build_touch_icons_sheet() -> Image.Image:
    """生成 80×16 的移动端触控按钮精细像素图标表（5 枚 16×16）。
    依次为：0 挥爪普攻、1 聚气蓄力、2 疾风闪避、3 星芒大招、4 复古暂停。
    """
    sheet = Image.new("RGBA", (80, 16), (0, 0, 0, 0))

    # 0. 挥爪普攻（微弧尖锐三道猫爪刃痕，由粗渐细）
    c0 = PixelCanvas(16, 16)
    def draw_claw_arc(points: Sequence[Tuple[int, int, str]]) -> None:
        for px, py, col in points:
            c0.set(px, py, hex_rgba(col))
    # 左上主爪痕
    draw_claw_arc([
        (2, 12, "#7C8FA6"), (3, 11, "#9FB6D1"), (3, 10, "#DCE8F7"),
        (4, 9, "#DCE8F7"), (5, 8, "#FFFFFF"), (5, 7, "#FFFFFF"),
        (6, 6, "#FFFFFF"), (7, 5, "#FFFFFF"), (8, 4, "#FFF4C2"),
        (9, 3, "#FFFFFF"), (10, 2, "#FFFFFF"),
        # 厚度副边
        (4, 10, "#9FB6D1"), (5, 9, "#DCE8F7"), (6, 7, "#DCE8F7"),
        (7, 6, "#DCE8F7"), (8, 5, "#FFE99E"),
    ])
    # 中央爪痕
    draw_claw_arc([
        (5, 13, "#7C8FA6"), (6, 12, "#9FB6D1"), (7, 11, "#DCE8F7"),
        (8, 10, "#FFFFFF"), (8, 9, "#FFFFFF"), (9, 8, "#FFFFFF"),
        (10, 7, "#FFFFFF"), (11, 6, "#FFF4C2"), (12, 5, "#FFFFFF"),
        (13, 4, "#FFFFFF"),
        (8, 11, "#9FB6D1"), (9, 9, "#DCE8F7"), (10, 8, "#DCE8F7"),
    ])
    # 右下短爪痕
    draw_claw_arc([
        (9, 13, "#7C8FA6"), (10, 12, "#9FB6D1"), (11, 11, "#DCE8F7"),
        (12, 10, "#FFFFFF"), (13, 9, "#FFF4C2"), (14, 8, "#FFFFFF"),
        (11, 12, "#9FB6D1"),
    ])
    c0.apply_outline(hex_rgba("#232934"))
    sheet.alpha_composite(c0.img, (0, 0))

    # 1. 聚气蓄力（绝对对称的炽热金白核 + 四向聚能星芒）
    c1 = PixelCanvas(16, 16)
    c1.fill_ellipse(
        7.5, 7.5, 4.4, 4.4,
        lambda x, y, nx, ny: (
            hex_rgba("#FFFFFF") if nx * nx + ny * ny < 0.24
            else hex_rgba("#FFF2B2") if nx * nx + ny * ny < 0.54
            else hex_rgba("#F5B841") if nx * nx + ny * ny < 0.84
            else hex_rgba("#C66D24")
        ),
    )
    # 对称四向双像素聚能尖刺与对角火星
    for sx, sy in ((7, 1), (8, 1), (7, 14), (8, 14), (1, 7), (1, 8), (14, 7), (14, 8)):
        c1.set(sx, sy, hex_rgba("#FFF5B8"))
    for sx, sy in ((7, 2), (8, 2), (7, 13), (8, 13), (2, 7), (2, 8), (13, 7), (13, 8)):
        c1.set(sx, sy, hex_rgba("#F5B841"))
    for dx, dy in ((3, 3), (12, 3), (3, 12), (12, 12)):
        c1.set(dx, dy, hex_rgba("#FFE082"))
    c1.apply_outline(hex_rgba("#2B1A10"))
    sheet.alpha_composite(c1.img, (16, 0))

    # 2. 疾风闪避（对称青银弧形残影 + 速度拖尾）
    c2 = PixelCanvas(16, 16)
    for lx, ly, w in ((2, 4, 4), (1, 7, 5), (1, 8, 5), (2, 11, 4)):
        for i in range(w):
            c2.set(lx + i, ly, hex_rgba("#6CE5FF") if i < w - 1 else hex_rgba("#FFFFFF"))
    # 对称疾风弯月箭弧
    crescent = (
        (8, 2, "#6CE5FF"), (9, 3, "#9CEBFF"), (10, 4, "#9CEBFF"),
        (11, 5, "#FFFFFF"), (12, 6, "#FFFFFF"), (13, 7, "#FFFFFF"),
        (13, 8, "#FFFFFF"), (12, 9, "#FFFFFF"), (11, 10, "#FFFFFF"),
        (10, 11, "#9CEBFF"), (9, 12, "#9CEBFF"), (8, 13, "#6CE5FF"),
        # 内弧阴影厚度
        (8, 3, "#3B9CC2"), (9, 4, "#6CE5FF"), (10, 5, "#9CEBFF"),
        (11, 6, "#DCE8F7"), (11, 7, "#FFFFFF"), (11, 8, "#FFFFFF"),
        (11, 9, "#DCE8F7"), (10, 10, "#9CEBFF"), (9, 11, "#6CE5FF"), (8, 12, "#3B9CC2"),
        (10, 7, "#6CE5FF"), (10, 8, "#6CE5FF"), (12, 7, "#FFFFFF"), (12, 8, "#FFFFFF"),
    )
    for px, py, col in crescent:
        c2.set(px, py, hex_rgba(col))
    c2.apply_outline(hex_rgba("#1A2A38"))
    sheet.alpha_composite(c2.img, (32, 0))

    # 3. 星芒大招（高对比金红八向爆发星）
    c3 = PixelCanvas(16, 16)
    for y in range(1, 15):
        for x in range(1, 15):
            dx = abs(x - 7.5)
            dy = abs(y - 7.5)
            star_main = (dx < 1.3 and dy < 6.4) or (dy < 1.3 and dx < 6.4)
            star_diag = abs(dx - dy) < 1.0 and dx < 4.4 and dy < 4.4
            core = dx * dx + dy * dy <= 7.0
            if core:
                dist = math.sqrt(dx * dx + dy * dy)
                if dist < 1.5:
                    c3.set(x, y, hex_rgba("#FFFFFF"))
                elif dist < 2.4:
                    c3.set(x, y, hex_rgba("#FFF2A6"))
                else:
                    c3.set(x, y, hex_rgba("#F5B041"))
            elif star_main:
                tip = max(dx, dy)
                c3.set(x, y, hex_rgba("#FFFFFF") if tip < 3.6 else hex_rgba("#FFE066") if tip < 5.2 else hex_rgba("#E06D32"))
            elif star_diag:
                c3.set(x, y, hex_rgba("#F5B041") if dx < 3.2 else hex_rgba("#D95338"))
    c3.apply_outline(hex_rgba("#2B1A10"))
    sheet.alpha_composite(c3.img, (48, 0))

    # 4. 复古暂停（双米金斜切竖条）
    c4 = PixelCanvas(16, 16)
    for bx in (4, 9):
        for y in range(3, 13):
            for x in range(bx, bx + 3):
                if y == 3:
                    c4.set(x, y, hex_rgba("#FFF5CF"))
                elif y >= 11:
                    c4.set(x, y, hex_rgba("#C4934A"))
                elif x == bx:
                    c4.set(x, y, hex_rgba("#F7DB8C"))
                else:
                    c4.set(x, y, hex_rgba("#E8B962"))
    c4.apply_outline(hex_rgba("#2B1A10"))
    sheet.alpha_composite(c4.img, (64, 0))

    return sheet


def build_mode_icons_sheet() -> Image.Image:
    """
    绘制 64×16（4 枚 16×16）游戏模式徽章精细像素图标：
    - 0 endless（无尽守护）：银蓝×暖金对称手绘双环无限符号（∞）
    - 1 sprint10（极速十波）：琥珀金像素秒表配炽白青光闪电指针
    - 2 boss_rush（Boss 连战）：深绯红金属战盾 + 悬浮鎏金三尖王冠 + 银刃V纹
    - 3 daily（每日挑战）：复古撕页日历配双金属装订环、珊瑚红抬头与暖金星芒种子徽章
    """
    sheet = Image.new("RGBA", (64, 16), (0, 0, 0, 0))
    outline = hex_rgba("#1E1414")

    # 0. 无尽守护（手工对称精排银蓝×琥珀金双环 ∞）
    c0 = PixelCanvas(16, 16)
    s_hi = hex_rgba("#F2F7FF")
    s_md = hex_rgba("#A6BDD6")
    s_dk = hex_rgba("#5B7394")
    g_hi = hex_rgba("#FFF3B8")
    g_md = hex_rgba("#F0B44A")
    g_dk = hex_rgba("#A86624")
    # 左侧银环（Haru）与右侧金环（Chuyi），手工 pixel-art 矩阵确保 16×16 完美对称圆润
    rows_inf = [
        "................",
        "................",
        "................",
        "................",
        "..###......###..",
        ".##.##....##.##.",
        ".#...##..##...#.",
        ".#....####....#.",
        ".#....####....#.",
        ".#...##..##...#.",
        ".##.##....##.##.",
        "..###......###..",
        "................",
        "................",
        "................",
        "................",
    ]
    for y, row in enumerate(rows_inf):
        for x, ch in enumerate(row):
            if ch != '#':
                continue
            is_left = x <= 7
            # 中心交叉点营造上下编织感
            if (x, y) in ((7, 7), (8, 8)):
                c0.set(x, y, hex_rgba("#FFFFFF") if x == 7 else g_hi)
            elif is_left:
                c0.set(x, y, s_hi if y <= 5 else (s_md if y <= 9 else s_dk))
            else:
                c0.set(x, y, g_hi if y <= 5 else (g_md if y <= 9 else g_dk))
    c0.apply_outline(outline)
    sheet.alpha_composite(c0.img, (0, 0))

    # 1. 极速十波（琥珀金复古秒表 + 中心炽亮青白闪电，四周完整留出深轮廓边）
    c1 = PixelCanvas(16, 16)
    rim_hi = hex_rgba("#FFEFA6")
    rim = hex_rgba("#E8A43C")
    rim_dk = hex_rgba("#995820")
    face = hex_rgba("#1E283B")
    face_hi = hex_rgba("#304363")
    bolt_hi = hex_rgba("#FFFFFF")
    bolt = hex_rgba("#6CEEFF")
    # 表冠与右上斜按钮
    c1.fill_rect(6, 1, 4, 2, rim_hi)
    c1.set(6, 2, rim_dk)
    c1.set(9, 2, rim_dk)
    c1.set(12, 3, rim)
    c1.set(11, 4, rim_dk)
    # 圆表壳与表盘（半径控制在 5.2 内保证底部留出轮廓像素）
    for y in range(3, 15):
        for x in range(2, 14):
            d = math.hypot(x - 7.5, y - 8.5)
            if 3.9 <= d <= 5.2:
                c1.set(x, y, rim_hi if y <= 6 else (rim if y <= 10 else rim_dk))
            elif d < 3.9:
                c1.set(x, y, face_hi if (x + y < 15) else face)
    # 12/3/6/9 点刻度
    for tx, ty in ((7, 5), (8, 5), (11, 8), (4, 8), (7, 11), (8, 11)):
        c1.set(tx, ty, rim_hi)
    # 中心亮青高速闪电
    for lx, ly, col in (
        (8, 5, bolt_hi),
        (7, 6, bolt_hi),
        (7, 7, bolt),
        (6, 8, bolt_hi),
        (7, 8, bolt_hi),
        (8, 8, bolt),
        (9, 8, bolt),
        (8, 9, bolt_hi),
        (7, 10, bolt),
        (7, 11, bolt_hi),
    ):
        c1.set(lx, ly, col)
    c1.apply_outline(outline)
    sheet.alpha_composite(c1.img, (16, 0))

    # 2. Boss 连战（手工精排深绯红战盾 + 悬浮鎏金三尖王冠）
    c2 = PixelCanvas(16, 16)
    palette_c2 = {
        'R': hex_rgba("#D63847"),
        'r': hex_rgba("#8E1A2B"),
        'd': hex_rgba("#4D0F1B"),
        'G': hex_rgba("#FFF5B8"),
        'g': hex_rgba("#F5B83D"),
        'b': hex_rgba("#9E5E1E"),
        'S': hex_rgba("#F2F7FF"),
        's': hex_rgba("#9AA8BA"),
    }
    rows_shield = [
        "................",
        "................",
        "..GGggggggggbb..",
        "..GRRRRRRRRRrb..",
        "..GRRrrGrrRrrb..",
        "..GRgRrggrRgRb..",
        "..GRggRggRggRb..",
        "..GRggggggggRb..",
        "..gRbbbbbbbbRb..",
        "...gRRRRRRRRb...",
        "...grrrSSrrrb...",
        "....grSrrSrb....",
        ".....gddddb.....",
        "......gbb.......",
        "................",
        "................",
    ]
    for y, row in enumerate(rows_shield):
        for x, ch in enumerate(row):
            if ch in palette_c2:
                c2.set(x, y, palette_c2[ch])
    c2.apply_outline(outline)
    sheet.alpha_composite(c2.img, (32, 0))

    # 3. 每日挑战（手工精排复古翻页日历 + 暖金星芒种子徽章）
    c3 = PixelCanvas(16, 16)
    palette_c3 = {
        'M': hex_rgba("#E8F2FF"),  # 金属环高光
        'm': hex_rgba("#8A9AB2"),  # 金属环阴影
        'H': hex_rgba("#FF9B85"),  # 珊瑚红抬头高光
        'R': hex_rgba("#D9534F"),  # 珊瑚红抬头主色
        'r': hex_rgba("#9E2F31"),  # 珊瑚红抬头暗部
        'W': hex_rgba("#FFFBF0"),  # 纸面高光
        'P': hex_rgba("#F2E4CC"),  # 纸面主色
        'p': hex_rgba("#CEB898"),  # 纸面底影/折页
        'G': hex_rgba("#FFF4B0"),  # 星芒高光
        'g': hex_rgba("#F2B63D"),  # 星芒琥珀金
        'd': hex_rgba("#A86622"),  # 星芒暖棕描边
        'C': hex_rgba("#76EEFF"),  # 中心种子星核
    }
    palette_c3['Y'] = hex_rgba("#FFDA66")
    # 对称精调 16×16 日历（主体 x=2..13 共 12px 居中对称，星芒 x=7..8 居中对称）
    rows_daily = [
        "................",
        "....MM....MM....",
        "....Mm....mM....",
        "..HHmmHHHHmmHr..",
        "..RRRRRRRRRRrr..",
        "..rrrrrrrrrrrr..",
        "..WWWWWWWWWWPp..",
        "..WWWWdGGdWWPp..",
        "..WWWdGYYGdWPp..",
        "..WWgGYCCYGgPp..",
        "..WWgGYCCYGgPp..",
        "..WWWdGYYGdWPp..",
        "..WWWWdggdWWPp..",
        "..PPPPPPPPPPpp..",
        "................",
        "................",
    ]
    for y, row in enumerate(rows_daily):
        for x, ch in enumerate(row):
            if ch in palette_c3:
                c3.set(x, y, palette_c3[ch])
    c3.apply_outline(outline)
    sheet.alpha_composite(c3.img, (48, 0))

    return sheet


def build_companion_tactics_sheet() -> Image.Image:
    """
    绘制 48×16（3 枚 16×16）AI 伙伴战术指令精细像素徽章：
    - 0 guard（护主）：冰蓝银霜镶金盾牌 + 清晰分离三趾猫肉球印
    - 1 assault（突袭）：赤橙鎏金对称交叉利剑（清晰尖锋/横格护手/握柄）
    - 2 kite（风筝）：翠绿薄荷羽翼与轻盈旋风流线（留足四边轮廓边距）
    """
    sheet = Image.new("RGBA", (48, 16), (0, 0, 0, 0))
    outline = hex_rgba("#18131A")

    # 0. 护主（冰蓝银霜镶金盾牌 + 对称分离猫爪肉球）
    c0 = PixelCanvas(16, 16)
    s_hi = hex_rgba("#E4F7FF")
    s_md = hex_rgba("#8FD4FF")
    s_dk = hex_rgba("#4A7FAA")
    s_deep = hex_rgba("#2B4F73")
    rim_hi = hex_rgba("#FFF4C2")
    rim_md = hex_rgba("#D8B86A")
    paw_hi = hex_rgba("#FFF6EC")
    paw_pk = hex_rgba("#FFB8C8")
    for y in range(2, 14):
        if y == 2:
            xs = range(3, 13)
        elif y <= 7:
            xs = range(2, 14)
        elif y <= 9:
            xs = range(3, 13)
        elif y == 10:
            xs = range(4, 12)
        elif y == 11:
            xs = range(5, 11)
        elif y == 12:
            xs = range(6, 10)
        else:
            xs = range(7, 9)
        for x in xs:
            is_rim = y == 2 or x == min(xs) or x == max(xs) or y == 13
            if is_rim:
                c0.set(x, y, rim_hi if y <= 5 else rim_md)
            elif x <= 6 and y <= 6:
                c0.set(x, y, s_hi if (x + y <= 8) else s_md)
            elif x >= 10 or y >= 11:
                c0.set(x, y, s_deep if y >= 12 else s_dk)
            else:
                c0.set(x, y, s_md)
    # 四颗分离圆润小趾豆（柔和蜜桃粉白对比，与下方主掌垫留出清晰间隙）
    for px, py in [(5, 6), (6, 4), (9, 4), (10, 6)]:
        c0.set(px, py, paw_pk if px in (5, 10) else paw_hi)
    for px, py in [(5, 5), (10, 5)]:
        c0.set(px, py, paw_hi)
    # 主掌垫（上缘粉白，下缘蜜桃粉）
    for px in range(6, 10):
        c0.set(px, 8, paw_hi)
    for px in range(5, 11):
        c0.set(px, 9, paw_hi if px in (6, 9) else paw_pk)
    for px in (6, 7, 8, 9):
        c0.set(px, 10, paw_pk)
    c0.apply_outline(outline)
    sheet.alpha_composite(c0.img, (0, 0))

    # 1. 突袭（精确手工对称矩阵：赤橙鎏金交叉双剑）
    c1 = PixelCanvas(16, 16)
    sw_map = {
        'W': hex_rgba("#FFFDF2"),  # 锋尖炽白
        'H': hex_rgba("#FFE07A"),  # 暖金剑脊
        'M': hex_rgba("#FF7A38"),  # 炽橙主刃
        'D': hex_rgba("#B83222"),  # 深绯暗刃
        'G': hex_rgba("#F5C358"),  # 鎏金护手
        'K': hex_rgba("#7A421D"),  # 深棕剑柄
        'P': hex_rgba("#FFEFA6"),  # 剑首金珠
    }
    sword_rows = [
        "................",
        "................",
        "..WH........HW..",
        "..HMH......HMH..",
        "...HMH....HMH...",
        "....HMH..HMH....",
        ".....HMHHMH.....",
        "......HWWG......",
        "...G..DMGD..G...",
        "...GGDM..MDGG...",
        "....GGD..DGG....",
        "...K.G....G.K...",
        "..PK........KP..",
        "..P..........P..",
        "................",
        "................",
    ]
    for y, row in enumerate(sword_rows):
        for x, ch in enumerate(row):
            if ch in sw_map:
                # 保证第 7 行中心对称炽白高光
                if y == 7 and x == 9:
                    c1.set(x, y, sw_map['H'])
                elif y == 7 and x in (7, 8):
                    c1.set(x, y, sw_map['W'])
                else:
                    c1.set(x, y, sw_map[ch])
    c1.apply_outline(outline)
    sheet.alpha_composite(c1.img, (16, 0))

    # 2. 风筝（翠绿薄荷斜飞轻羽 + 象牙羽轴 + 清晰三层羽缺口 + 白色风弧）
    c2 = PixelCanvas(16, 16)
    wg_map = {
        'W': hex_rgba("#F2FFF8"),  # 风弧亮白
        'H': hex_rgba("#A8FFCC"),  # 薄荷高光
        'M': hex_rgba("#4CD98C"),  # 翡翠主羽
        'D': hex_rgba("#1E8055"),  # 深墨绿羽影
        'Q': hex_rgba("#FFF6DC"),  # 象牙羽轴
        'C': hex_rgba("#7CE8D8"),  # 清风青弧
    }
    wing_rows = [
        "................",
        "................",
        "..........HHH...",
        "........HHMMMH..",
        ".......HMMMMQM..",
        "......HMMMMQMD..",
        ".....HMMM.QMD...",
        "...CHMM..QMD....",
        "..CC.MM.QMD.....",
        "....W..QMD......",
        "...WW.QMDD......",
        ".....QMD........",
        "....QMD.........",
        "...Q............",
        "................",
        "................",
    ]
    # 手工加宽几根饱满灵动的羽片形成清晰羽毛轮廓，留足四边 >=2px 边距
    for y, row in enumerate(wing_rows):
        for x, ch in enumerate(row):
            if ch in wg_map:
                c2.set(x, y, wg_map[ch])
    # 羽片外缘补满层次（右侧两处羽裂缺口营造轻盈羽毛感）
    extra_feathers = [
        (9, 2, 'H'), (10, 2, 'H'), (11, 2, 'H'), (12, 2, 'M'),
        (13, 3, 'M'), (13, 4, 'D'),
        (12, 5, 'M'), (12, 6, 'D'),
        (11, 7, 'M'), (10, 8, 'D'),
        (9, 9, 'D'), (7, 10, 'M'), (6, 11, 'M'),
        (7, 6, 'M'), (6, 7, 'M'), (5, 8, 'M'), (6, 8, 'Q'),
        (5, 9, 'M'), (6, 9, 'M'),
        # 左侧灵动双道青白风弧（填补内空洞避免碎黑点）
        (2, 6, 'C'), (3, 5, 'C'), (4, 5, 'W'), (4, 6, 'H'), (4, 7, 'C'),
        (2, 9, 'C'), (3, 8, 'W'), (3, 7, 'C'), (7, 7, 'M'), (8, 7, 'Q'),
        (9, 6, 'Q'), (8, 8, 'M'),
    ]
    for x, y, ch in extra_feathers:
        c2.set(x, y, wg_map[ch])
    c2.apply_outline(outline)
    sheet.alpha_composite(c2.img, (32, 0))

    return sheet


def build_training_dummy_sheet() -> Image.Image:
    """
    绘制 192×40（4 帧 48×40）招式训练道场精细像素木桩精灵表：
    - 帧 0（0..47）：稻草猫耳训练木桩 · 常态（木十字底座 + 麻绳立柱 + 稻草圆腹靶心 + 布猫耳头套与叉叉眼）
    - 帧 1（48..95）：稻草猫耳训练木桩 · 受击歪斜晃动（向右歪倾 + 飞溅稻草屑 + 旋涡眼）
    - 帧 2（96..143）：发条演武木桩 · 警戒待机（靛青钢甲头箍 + 黄铜发条 + 蓝白靶心与发射口）
    - 帧 3（144..191）：发条演武木桩 · 蓄力预警（顶灯炽黄 + 琥珀发射炮口蓄能 + 双臂后拉）
    """
    sheet = Image.new("RGBA", (192, 40), (0, 0, 0, 0))
    outline = hex_rgba("#2B1B12")

    wood_hi = hex_rgba("#CFA06B")
    wood = hex_rgba("#A37041")
    wood_dk = hex_rgba("#734A28")
    wood_dp = hex_rgba("#4F301A")

    straw_hi = hex_rgba("#F7DF9E")
    straw = hex_rgba("#E0B866")
    straw_dk = hex_rgba("#B6853C")
    straw_sh = hex_rgba("#8A5F28")

    rope_hi = hex_rgba("#E9D7B5")
    rope_dk = hex_rgba("#A88B63")

    cloth_hi = hex_rgba("#FAF3E6")
    cloth = hex_rgba("#DFD0B8")
    cloth_dk = hex_rgba("#B49D80")
    ear_pink = hex_rgba("#DE9C98")
    red_hi = hex_rgba("#FF7A68")
    red = hex_rgba("#D1453B")
    red_dk = hex_rgba("#8E2420")

    steel_hi = hex_rgba("#DCE8F5")
    steel = hex_rgba("#8EA3BA")
    steel_dk = hex_rgba("#4E6075")
    indigo_hi = hex_rgba("#5C71B8")
    indigo = hex_rgba("#384780")
    indigo_dk = hex_rgba("#222B52")
    brass_hi = hex_rgba("#FFF0A6")
    brass = hex_rgba("#E2A43A")
    cyan_hi = hex_rgba("#B8F7FF")
    cyan = hex_rgba("#52D2F0")

    for frame in range(4):
        cv = PixelCanvas(48, 40)
        is_sparring = frame >= 2
        is_hit = frame == 1
        is_charge = frame == 3

        cx = 24
        lean = 3 if is_hit else 0

        # 1) 木质十字底座（稳稳锚定地面 y=34..38）
        cv.fill_rect(cx - 12, 34, 24, 4, wood_dk)
        cv.fill_rect(cx - 11, 34, 22, 2, wood)
        cv.fill_rect(cx - 10, 34, 18, 1, wood_hi)
        cv.fill_rect(cx - 4, 32, 8, 6, wood_dk)
        cv.fill_rect(cx - 3, 32, 6, 4, wood)
        cv.fill_rect(cx - 2, 32, 4, 1, wood_hi)

        # 2) 中央支撑木柱（受击时向右上略斜）
        for yy in range(24, 34):
            sx_off = int(round(lean * (33 - yy) / 20.0))
            cv.fill_rect(cx - 3 + sx_off, yy, 6, 1, wood)
            cv.fill_rect(cx - 3 + sx_off, yy, 2, 1, wood_hi)
            cv.fill_rect(cx + 2 + sx_off, yy, 1, 1, wood_dk)
            if yy % 2 == 0:
                cv.fill_rect(cx - 3 + sx_off, yy, 6, 1, rope_dk if yy == 28 else wood)
                if yy == 28:
                    cv.fill_rect(cx - 2 + sx_off, yy, 4, 1, rope_hi)

        # 3) 躯干圆筒（稻草扎束 / 演武钢甲胸廓）
        body_cx = cx + (1 if is_hit else 0)
        body_cy = 22
        if is_sparring:
            cv.fill_ellipse(
                body_cx,
                body_cy,
                9.5,
                7.8,
                lambda x, y, nx, ny: (
                    steel_hi if ny < -0.55 and nx < 0.25
                    else cv.dither(x, y, (ny + 0.85) / 1.7, indigo_hi, indigo_dk)
                    if (x + y) % 3 != 0
                    else (indigo if ny < 0.2 else indigo_dk)
                ),
            )
            # 黄铜腰箍与双侧铆钉
            cv.fill_rect(body_cx - 9, body_cy + 3, 18, 2, brass)
            cv.fill_rect(body_cx - 8, body_cy + 3, 12, 1, brass_hi)
            cv.set(body_cx - 7, body_cy + 4, wood_dp)
            cv.set(body_cx + 6, body_cy + 4, wood_dp)
            # 胸口蓝白演武靶环 + 中心发射炮口
            cv.fill_ellipse(
                body_cx,
                body_cy - 1,
                5.4,
                4.8,
                lambda x, y, nx, ny: (
                    cyan_hi if nx * nx + ny * ny < 0.22 and is_charge
                    else brass_hi if nx * nx + ny * ny < 0.26 and is_charge
                    else hex_rgba("#121A2B") if nx * nx + ny * ny < 0.26
                    else cyan if nx * nx + ny * ny < 0.56
                    else cloth_hi if nx * nx + ny * ny < 0.78
                    else indigo_dk
                ),
            )
            if is_charge:
                # 蓄力能量十字星芒
                cv.set(body_cx, body_cy - 6, brass_hi)
                cv.set(body_cx, body_cy + 4, brass_hi)
                cv.set(body_cx - 6, body_cy - 1, cyan_hi)
                cv.set(body_cx + 6, body_cy - 1, cyan_hi)
        else:
            cv.fill_ellipse(
                body_cx,
                body_cy,
                9.2,
                7.6,
                lambda x, y, nx, ny: (
                    cv.dither(x, y, max(0.0, min(1.0, (ny + 0.9) / 1.8)), straw_hi, straw_dk)
                    if (y % 2 == 0 or x % 3 != 0)
                    else (straw if ny < 0 else straw_sh)
                ),
            )
            # 腰间麻绳束腰
            cv.fill_rect(body_cx - 8, body_cy + 3, 16, 2, rope_dk)
            cv.fill_rect(body_cx - 7, body_cy + 3, 12, 1, rope_hi)
            # 胸前经典红白靶心
            cv.fill_ellipse(
                body_cx,
                body_cy - 1,
                5.2,
                4.6,
                lambda x, y, nx, ny: (
                    red_hi if nx * nx + ny * ny < 0.14
                    else red if nx * nx + ny * ny < 0.28
                    else cloth_hi if nx * nx + ny * ny < 0.62
                    else red_dk if ny > 0.35
                    else red
                ),
            )

        # 4) 两侧小木横臂与绑布小拳套
        arm_y = body_cy - 2 + (1 if is_hit else (-1 if is_charge else 0))
        for side in (-1, 1):
            ax_start = body_cx + side * 8
            ax_end = body_cx + side * (14 + (1 if is_charge else 0))
            ay_tip = arm_y + (side * -2 if is_hit else (-2 if is_charge else 0))
            cv.draw_line(ax_start, arm_y, ax_end, ay_tip, wood_dk)
            cv.draw_line(ax_start, arm_y - 1, ax_end, ay_tip - 1, wood_hi if not is_sparring else steel)
            # 末端麻布/黄铜拳套球
            gx = ax_end + side
            gy = ay_tip
            if is_sparring:
                cv.fill_ellipse(gx, gy, 2.8, 2.6, lambda x, y, nx, ny: brass_hi if ny < -0.2 else brass)
            else:
                cv.fill_ellipse(gx, gy, 2.8, 2.6, lambda x, y, nx, ny: cloth_hi if ny < -0.2 else (cloth_dk if ny > 0.4 else cloth))

        # 5) 猫耳布头套 / 演武钢盔头部
        hx = body_cx + (2 if is_hit else 0)
        hy = 11 + (1 if is_hit else 0)
        # 顶冠警灯与侧翼黄铜发条钥匙（上移至头侧留出空隙，避免与左拳套粘连）
        if is_sparring:
            # 左侧清晰镂空黄铜发条钥匙（明显高于手臂）
            cv.fill_rect(hx - 11, hy - 1, 3, 2, brass)
            cv.fill_rect(hx - 14, hy - 3, 3, 6, brass_hi if is_charge else brass)
            cv.set(hx - 13, hy - 2, (0, 0, 0, 0))
            cv.set(hx - 13, hy + 1, (0, 0, 0, 0))
            cv.set(hx - 14, hy + 2, wood_dk)
            # 顶部警灯底座与闪耀弧光
            cv.fill_rect(hx - 2, hy - 9, 4, 3, steel_dk)
            cv.fill_rect(hx - 1, hy - 10, 2, 3, brass_hi if is_charge else cyan)
            if is_charge:
                cv.set(hx - 3, hy - 10, brass_hi)
                cv.set(hx + 2, hy - 10, brass_hi)
                cv.set(hx, hy - 11, cyan_hi)
        else:
            # 稻草木桩头顶俏皮两根小稻草呆毛
            cv.set(hx - 1, hy - 7, straw_hi)
            cv.set(hx, hy - 8, straw_hi)
            cv.set(hx + 1, hy - 7, straw)

        # 双猫耳三角耳套（对称锐利）
        for side in (-1, 1):
            ex_in = hx + side * 3
            ex_tip = hx + side * 6
            ex_out = hx + side * 7
            if is_sparring:
                cv.fill_poly(
                    [(ex_in, hy - 3), (ex_tip, hy - 9), (ex_out, hy - 2)],
                    lambda x, y: steel_hi if y < hy - 6 else indigo,
                )
                cv.set(hx + side * 5, hy - 5, cyan_hi if is_charge else cyan)
            else:
                cv.fill_poly(
                    [(ex_in, hy - 3), (ex_tip, hy - 9), (ex_out, hy - 2)],
                    lambda x, y: straw_hi if y < hy - 6 else cloth,
                )
                cv.set(hx + side * 5, hy - 5, ear_pink)

        # 头部圆枕形轮廓
        if is_sparring:
            cv.fill_ellipse(
                hx,
                hy,
                7.4,
                6.0,
                lambda x, y, nx, ny: (
                    steel_hi if (ny + 0.35 * abs(nx)) < -0.58
                    else cv.dither(x, y, max(0.0, min(1.0, (ny + 0.85) / 1.7)), steel, steel_dk)
                ),
            )
            # 深邃护目面罩 + 双发光电子眼
            cv.fill_rect(hx - 5, hy - 2, 10, 4, indigo_dk)
            eye_col = brass_hi if is_charge else cyan_hi
            cv.fill_rect(hx - 4, hy - 1, 2, 2, eye_col)
            cv.fill_rect(hx + 2, hy - 1, 2, 2, eye_col)
            # 下巴金属横纹与高光
            cv.fill_rect(hx - 3, hy + 3, 6, 1, steel_dk)
            cv.set(hx - 1, hy + 3, steel_hi)
        else:
            cv.fill_ellipse(
                hx,
                hy,
                7.4,
                6.0,
                lambda x, y, nx, ny: (
                    cv.dither(x, y, max(0.0, min(1.0, (ny + 0.95) * 0.95)), cloth_hi, cloth)
                    if ny < -0.2
                    else cv.dither(x, y, max(0.0, min(1.0, (ny + 0.35) / 1.35)), cloth, cloth_dk)
                ),
            )
            # 额角柔和十字缝线补丁（避开右眼位置）
            cv.set(hx + 3, hy - 4, wood_dk)
            cv.set(hx + 4, hy - 3, wood_dk)
            # 萌趣叉叉眼 / 受击旋涡眼
            for side in (-1, 1):
                ex = hx + side * 3
                ey = hy - 1
                if is_hit:
                    cv.set(ex - 1, ey - 1, outline)
                    cv.set(ex, ey, outline)
                    cv.set(ex + 1, ey - 1, outline)
                    cv.set(ex - 1, ey + 1, outline)
                    cv.set(ex + 1, ey + 1, outline)
                    cv.set(ex, ey + 1, red_hi)
                else:
                    cv.set(ex - 1, ey - 1, outline)
                    cv.set(ex + 1, ey - 1, outline)
                    cv.set(ex, ey, outline)
                    cv.set(ex - 1, ey + 1, outline)
                    cv.set(ex + 1, ey + 1, outline)
            # 缝线小三角鼻与猫嘴
            cv.set(hx, hy + 1, red)
            cv.set(hx - 1, hy + 2, outline)
            cv.set(hx + 1, hy + 2, outline)

        # 受击帧飞溅的稻草屑与冲击火星
        if is_hit:
            cv.fill_rect(hx - 11, hy - 4, 3, 1, straw_hi)
            cv.fill_rect(hx - 13, hy, 2, 1, straw)
            cv.fill_rect(body_cx + 12, body_cy - 8, 3, 1, straw_hi)
            cv.fill_rect(body_cx + 14, body_cy - 5, 2, 1, straw_dk)
            cv.set(hx + 10, hy - 7, red_hi)
            cv.set(hx + 12, hy - 8, brass_hi)

        cv.apply_outline(outline)
        sheet.alpha_composite(cv.img, (frame * 48, 0))

    return sheet


# -------------------- 双猫可叠戴像素配饰（精灵表 + 头像叠层） --------------------

def _draw_pixel_flower(cv: PixelCanvas, cx: float, cy: float, r_petal: float, dist: float, core_r: float) -> None:
    """绘制柔和五瓣樱花像素贴饰（粉白渐变 + 花瓣间浅缺口 + 暖金花蕊）。"""
    petal_outer = hex_rgba("#DE7394")
    petal_mid = hex_rgba("#F8B2C8")
    petal_hi = hex_rgba("#FFEAF1")
    core_dk = hex_rgba("#C88424")
    core_hi = hex_rgba("#FFEA7A")
    for i in range(5):
        ang = -math.pi / 2 + i * (math.tau / 5)
        px = cx + math.cos(ang) * dist
        py = cy + math.sin(ang) * dist
        cv.fill_ellipse(
            px,
            py,
            r_petal,
            r_petal * 0.88,
            lambda x, y, nx, ny: (
                petal_hi if ny < -0.15 and nx < 0.25 else (petal_outer if ny > 0.35 or abs(nx) > 0.62 else petal_mid)
            ),
            rot=ang,
        )
    cv.fill_ellipse(
        cx,
        cy,
        core_r,
        core_r,
        lambda x, y, nx, ny: core_hi if ny < 0.1 else core_dk,
    )


def build_accessories_sheet() -> Image.Image:
    """
    双猫可叠戴像素配饰贴图 192×16（12 枚 16×16）：
    0 red_bow 绯红蝴蝶结 | 1 mini_crown 迷你金皇冠 | 2 bell_collar 金铃铛领巾
    3 star_scarf 星月小围巾 | 4 round_glasses 学霸圆框镜 | 5 blush_flower 樱花腮边贴
    6 reindeer_antlers 圣诞小鹿角 | 7 zongzi_bell 端午粽子铃铛 | 8 lantern_charm 新春红灯笼
    9 winter_scarf 冬日红白围巾 | 10 yuzu_hat 柚子头饰 | 11 onsen_yukata 温泉浴衣领
    说明：除作为商城图标外，也按 1:1 整数像素精确锚定叠戴在 48×48 战斗精灵上。
    """
    sheet = Image.new("RGBA", (192, 16), (0, 0, 0, 0))

    # 0: 绯红蝴蝶结（head）—— 收腰圆润双翼 + 顶部中心V形缺口 + 飘逸双尾
    cv = PixelCanvas(16, 16)
    ol_red = hex_rgba("#3B1018")
    red_dk = hex_rgba("#8F1D2C")
    red = hex_rgba("#D63547")
    red_hi = hex_rgba("#FF7886")
    red_sheen = hex_rgba("#FFC8D0")
    gold_dk = hex_rgba("#A8711D")
    gold_hi = hex_rgba("#FFE98F")
    # 垂尾飘带（左右分开）
    cv.fill_rect(5, 10, 2, 2, red)
    cv.set(4, 12, red_dk)
    cv.set(5, 12, red_dk)
    cv.fill_rect(9, 10, 2, 2, red)
    cv.set(10, 12, red_dk)
    cv.set(11, 12, red_dk)
    # 左右圆润饱满翼环（明确收腰）
    for sx in (2, 10):
        cv.fill_rect(sx, 6, 4, 3, red)
        cv.fill_rect(sx + 1, 5, 2, 5, red)
        cv.set(sx + 1, 5, red_hi)
        cv.set(sx + 2, 5, red_sheen if sx == 2 else red_hi)
        cv.set(sx, 6, red_hi)
        cv.set(sx + 1, 9, red_dk)
        cv.set(sx + 2, 9, red_dk)
    # 左/右翼连接收窄与折痕
    cv.fill_rect(6, 7, 1, 2, red_dk)
    cv.fill_rect(9, 7, 1, 2, red_dk)
    cv.set(4, 7, red_dk)
    cv.set(11, 7, red_dk)
    # 中央丝结与金扣高光
    cv.fill_rect(7, 6, 2, 3, red)
    cv.set(7, 6, red_hi)
    cv.fill_rect(7, 7, 2, 2, gold_hi)
    cv.set(8, 8, gold_dk)
    cv.apply_outline(ol_red)
    sheet.alpha_composite(cv.img, (0, 0))

    # 1: 迷你金皇冠（head）
    cv = PixelCanvas(16, 16)
    ol_gold = hex_rgba("#3A220B")
    g_dk = hex_rgba("#9E6418")
    g_mid = hex_rgba("#E0A62C")
    g_hi = hex_rgba("#FFE98A")
    ruby = hex_rgba("#E03A4E")
    ruby_hi = hex_rgba("#FF99A6")
    gem_b = hex_rgba("#4FC8F2")
    cv.fill_rect(3, 8, 10, 4, g_mid)
    cv.fill_rect(3, 10, 10, 2, g_dk)
    cv.fill_poly([(3, 8), (3, 5), (6, 8)], lambda x, y: g_hi if x == 3 else g_mid)
    cv.fill_poly([(5, 8), (7.5, 4), (10, 8)], lambda x, y: g_hi if x <= 7 and y <= 6 else g_mid)
    cv.fill_poly([(9, 8), (12, 5), (12, 8)], lambda x, y: g_hi if x == 12 else g_mid)
    cv.set(3, 4, g_hi)
    cv.set(7, 3, hex_rgba("#FFFDF0"))
    cv.set(8, 3, g_hi)
    cv.set(12, 4, g_hi)
    cv.set(7, 9, ruby)
    cv.set(8, 9, ruby_hi)
    cv.set(4, 9, gem_b)
    cv.set(11, 9, gem_b)
    cv.apply_outline(ol_gold)
    sheet.alpha_composite(cv.img, (16, 0))

    # 2: 金铃铛领巾（neck）
    cv = PixelCanvas(16, 16)
    col_dk = hex_rgba("#8E222E")
    col_mid = hex_rgba("#D63E49")
    col_hi = hex_rgba("#FF7A80")
    bell_dk = hex_rgba("#9E6418")
    bell_mid = hex_rgba("#F2B830")
    bell_hi = hex_rgba("#FFF4B8")
    cv.fill_rect(2, 5, 12, 2, col_mid)
    cv.fill_rect(3, 5, 10, 1, col_hi)
    cv.fill_rect(2, 6, 12, 1, col_dk)
    cv.fill_poly([(4, 6), (11, 6), (7.5, 12)], lambda x, y: col_dk if y >= 10 else (col_hi if x <= 6 and y == 7 else col_mid))
    cv.fill_ellipse(7.5, 8.2, 2.5, 2.4, lambda x, y, nx, ny: bell_hi if nx < -0.15 and ny < 0 else (bell_dk if ny > 0.35 else bell_mid))
    cv.set(7, 9, ol_gold)
    cv.set(8, 9, ol_gold)
    cv.set(6, 7, hex_rgba("#FFFFFF"))
    cv.apply_outline(ol_red)
    sheet.alpha_composite(cv.img, (32, 0))

    # 3: 星月小围巾（neck）—— 圆润弧端 + 清楚针织纹理 + C形金弯月与双流苏
    cv = PixelCanvas(16, 16)
    ol_sc = hex_rgba("#121B33")
    sc_dk = hex_rgba("#243663")
    sc_mid = hex_rgba("#3D60AB")
    sc_hi = hex_rgba("#769EE6")
    cream = hex_rgba("#F5E7CA")
    moon = hex_rgba("#FFE57A")
    # 主围脖（两端略圆收边）
    cv.fill_rect(3, 5, 10, 4, sc_mid)
    cv.fill_rect(2, 6, 12, 2, sc_mid)
    cv.fill_rect(3, 5, 10, 1, sc_hi)
    cv.fill_rect(3, 8, 10, 1, sc_dk)
    # 浅织纹竖线
    for rx in (4, 8):
        cv.set(rx, 6, sc_hi)
        cv.set(rx, 7, sc_dk)
    # 右侧围巾垂尾 + 弯月 + 奶油流苏
    cv.fill_rect(9, 8, 4, 4, sc_mid)
    cv.fill_rect(9, 8, 1, 4, sc_dk)
    cv.set(11, 9, moon)
    cv.set(10, 10, moon)
    cv.set(11, 11, moon)
    cv.set(5, 6, moon)
    cv.set(5, 7, moon)
    cv.set(6, 7, moon)
    cv.set(9, 12, cream)
    cv.set(11, 12, cream)
    cv.set(12, 12, cream)
    cv.apply_outline(ol_sc)
    sheet.alpha_composite(cv.img, (48, 0))

    # 4: 学霸圆框镜（face）—— 镜片中心间距严格 6px (x=4, x=10, y=7)，1:1 贴合精灵双眼！
    cv = PixelCanvas(16, 16)
    brass_dk = hex_rgba("#5A3B14")
    brass = hex_rgba("#C28A2E")
    brass_hi = hex_rgba("#FFE58F")
    lens = (160, 232, 250, 82)
    lens_glint = (255, 255, 255, 210)
    for lx in (2, 8):
        cv.fill_rect(lx, 5, 5, 5, brass_dk)
        cv.fill_rect(lx + 1, 5, 3, 1, brass_hi)
        cv.fill_rect(lx, 6, 1, 3, brass)
        cv.fill_rect(lx + 4, 6, 1, 3, brass)
        cv.fill_rect(lx + 1, 9, 3, 1, brass)
        cv.fill_rect(lx + 1, 6, 3, 3, lens)
        cv.set(lx + 1, 6, lens_glint)
        cv.set(lx + 2, 7, (220, 248, 255, 160))
        cv.set(lx, 5, (0, 0, 0, 0))
        cv.set(lx + 4, 5, (0, 0, 0, 0))
        cv.set(lx, 9, (0, 0, 0, 0))
        cv.set(lx + 4, 9, (0, 0, 0, 0))
    cv.set(7, 7, brass_hi)
    cv.set(7, 6, brass_dk)
    cv.set(1, 6, brass_dk)
    cv.set(13, 6, brass_dk)
    sheet.alpha_composite(cv.img, (64, 0))

    # 5: 樱花腮边贴（face）—— 手工五瓣分离轮廓，远观近看都清透可辨
    cv = PixelCanvas(16, 16)
    ol_pk = hex_rgba("#522133")
    pk_hi = hex_rgba("#FFE9F1")
    pk_mid = hex_rgba("#F8A8C0")
    pk_dk = hex_rgba("#DE6E92")
    gold_c = hex_rgba("#FFE57A")
    gold_d = hex_rgba("#C88424")
    # 顶花瓣
    cv.fill_rect(7, 3, 2, 3, pk_hi)
    cv.set(7, 5, pk_mid)
    cv.set(8, 5, pk_mid)
    # 左右上花瓣
    cv.fill_rect(3, 6, 3, 2, pk_hi)
    cv.set(4, 7, pk_mid)
    cv.set(5, 7, pk_dk)
    cv.fill_rect(10, 6, 3, 2, pk_hi)
    cv.set(11, 7, pk_mid)
    cv.set(10, 7, pk_dk)
    # 左右下花瓣
    cv.fill_rect(4, 9, 3, 3, pk_mid)
    cv.set(4, 9, pk_hi)
    cv.set(6, 11, pk_dk)
    cv.fill_rect(9, 9, 3, 3, pk_mid)
    cv.set(11, 9, pk_hi)
    cv.set(9, 11, pk_dk)
    # 中心连接与暖金花蕊
    cv.fill_rect(6, 6, 4, 4, pk_mid)
    cv.fill_rect(7, 7, 2, 2, gold_c)
    cv.set(8, 8, gold_d)
    # 明确雕刻花瓣外缘浅缺口
    cv.set(6, 5, (0, 0, 0, 0))
    cv.set(9, 5, (0, 0, 0, 0))
    cv.set(7, 11, (0, 0, 0, 0))
    cv.set(8, 11, (0, 0, 0, 0))
    cv.apply_outline(ol_pk)
    sheet.alpha_composite(cv.img, (80, 0))

    # 6: 圣诞小鹿角（head，圣诞限定）—— 森林暗松发箍 + 对称分叉暖棕鹿角 + 翠绿冬青叶与鲜红浆果
    cv = PixelCanvas(16, 16)
    ol_ant = hex_rgba("#321A0E")
    ant_dk = hex_rgba("#764322")
    ant_mid = hex_rgba("#B57642")
    ant_hi = hex_rgba("#EAB274")
    band_dk = hex_rgba("#521922")
    band_mid = hex_rgba("#8F2636")
    holly_dk = hex_rgba("#1E6632")
    holly_hi = hex_rgba("#62D470")
    berry = hex_rgba("#FF3B52")
    berry_hi = hex_rgba("#FFD0D8")
    # 贴合额顶的酒红丝绒发箍带（压暗底色衬托亮红冬青果）
    cv.fill_rect(4, 10, 8, 2, band_mid)
    cv.fill_rect(4, 11, 8, 1, band_dk)
    # 左侧分叉鹿角
    cv.fill_rect(4, 8, 2, 2, ant_mid)
    cv.set(4, 7, ant_mid)
    cv.set(3, 6, ant_mid)
    cv.set(2, 5, ant_hi)
    cv.set(2, 4, ant_hi)
    cv.set(1, 6, ant_dk)
    cv.set(5, 6, ant_hi)
    cv.set(5, 5, ant_hi)
    cv.set(4, 9, ant_dk)
    # 右侧分叉鹿角（镜像）
    cv.fill_rect(10, 8, 2, 2, ant_mid)
    cv.set(11, 7, ant_mid)
    cv.set(12, 6, ant_mid)
    cv.set(13, 5, ant_hi)
    cv.set(13, 4, ant_hi)
    cv.set(14, 6, ant_dk)
    cv.set(10, 6, ant_hi)
    cv.set(10, 5, ant_hi)
    cv.set(11, 9, ant_dk)
    # 正中翠绿冬青双叶与双颗饱满红莓（齐平居中无突兀尖角）
    cv.set(5, 10, holly_hi)
    cv.set(6, 10, holly_hi)
    cv.set(6, 11, holly_dk)
    cv.set(9, 10, holly_hi)
    cv.set(10, 10, holly_hi)
    cv.set(9, 11, holly_dk)
    cv.set(7, 10, berry_hi)
    cv.set(8, 10, berry)
    cv.set(7, 11, berry)
    cv.set(8, 11, band_mid)
    cv.apply_outline(ol_ant)
    sheet.alpha_composite(cv.img, (96, 0))

    # 7: 端午粽子铃铛（neck，端午限定）—— 五彩丝线颈环 + 饱满宽三角箬叶粽 + 十字麻绳 + 迷你金铃
    cv = PixelCanvas(16, 16)
    ol_zg = hex_rgba("#162B18")
    rope_colors = [
        hex_rgba("#E04545"),
        hex_rgba("#F2C641"),
        hex_rgba("#46BA63"),
        hex_rgba("#4EA8DE"),
        hex_rgba("#F08AA8"),
    ]
    for rx in range(2, 14):
        c = rope_colors[(rx - 2) % len(rope_colors)]
        ry = 4 if rx in (2, 13) else 5
        cv.set(rx, ry, c)
    leaf_dk = hex_rgba("#215C2E")
    leaf_mid = hex_rgba("#3CA34E")
    leaf_hi = hex_rgba("#82DE7A")
    rice = hex_rgba("#FAF6EC")
    twine = hex_rgba("#F0DCAA")
    twine_d = hex_rgba("#C29C58")
    bell_dk = hex_rgba("#9E6418")
    bell_mid = hex_rgba("#F2BC35")
    bell_hi = hex_rgba("#FFF4B8")
    # 饱满宽底三角箬叶粽主体（逐行精确塑形，拒绝细颈瓶状）
    rows = [
        (6, 7, 8),
        (7, 6, 9),
        (8, 5, 10),
        (9, 4, 11),
        (10, 3, 12),
        (11, 3, 12),
        (12, 4, 11),
    ]
    for ry, x0, x1 in rows:
        for rx in range(x0, x1 + 1):
            if ry == 12 or rx >= 10:
                col = leaf_dk
            elif rx <= 6 and ry <= 10:
                col = leaf_hi
            else:
                col = leaf_mid
            cv.set(rx, ry, col)
    # 粽顶微露莹白糯米与十字麻绳
    cv.set(7, 6, rice)
    cv.set(8, 7, rice)
    for rx in range(4, 12):
        cv.set(rx, 10, twine if rx % 2 == 0 else twine_d)
    cv.set(7, 8, twine)
    cv.set(7, 9, twine)
    cv.set(7, 11, twine_d)
    # 右下侧迷你小金铃
    cv.fill_rect(11, 9, 2, 2, bell_mid)
    cv.set(11, 9, bell_hi)
    cv.set(12, 10, bell_dk)
    cv.apply_outline(ol_zg)
    sheet.alpha_composite(cv.img, (112, 0))

    # 8: 新春红灯笼挂饰（face，新春限定）—— 圆鼓朱红金骨宫灯 + 暖黄透光灯芯 + 金红短流苏
    cv = PixelCanvas(16, 16)
    ol_ln = hex_rgba("#3A1014")
    ln_dk = hex_rgba("#851520")
    ln_mid = hex_rgba("#D12A36")
    ln_hi = hex_rgba("#FF6458")
    glow_mid = hex_rgba("#FFCB52")
    glow_hi = hex_rgba("#FFF5B8")
    gold_c = hex_rgba("#E8AC2C")
    gold_d = hex_rgba("#9E6414")
    # 挂绳与平整鎏金顶盖
    cv.set(7, 3, gold_c)
    cv.fill_rect(5, 4, 5, 1, gold_c)
    cv.set(6, 4, glow_hi)
    # 饱满扁圆朱红宫灯腹（宽 7 高 5，透出暖黄芯光）
    cv.fill_rect(5, 5, 5, 5, ln_mid)
    cv.fill_rect(4, 6, 7, 3, ln_mid)
    cv.set(4, 6, ln_hi)
    cv.set(5, 5, ln_hi)
    cv.set(9, 8, ln_dk)
    cv.set(10, 8, ln_dk)
    cv.set(6, 6, glow_mid)
    cv.set(7, 6, glow_hi)
    cv.set(8, 6, glow_mid)
    cv.set(6, 7, glow_mid)
    cv.set(7, 7, glow_hi)
    cv.set(8, 7, glow_mid)
    cv.set(7, 8, glow_mid)
    cv.set(5, 7, ln_dk)
    cv.set(9, 7, ln_dk)
    # 鎏金底座与飘逸红金流苏
    cv.fill_rect(5, 10, 5, 1, gold_c)
    cv.set(8, 10, gold_d)
    cv.set(7, 11, glow_mid)
    cv.set(6, 12, ln_mid)
    cv.set(7, 12, ln_hi)
    cv.set(8, 12, ln_dk)
    cv.set(7, 13, ln_dk)
    cv.apply_outline(ol_ln)
    sheet.alpha_composite(cv.img, (128, 0))

    # 9: 冬日红白围巾（neck，冬季限定）—— 粗针织红白斜条围脖 + 飘逸右垂尾 + 蓬松白流苏
    cv = PixelCanvas(16, 16)
    ol_ws = hex_rgba("#381018")
    ws_red_hi = hex_rgba("#FF7C8A")
    ws_red = hex_rgba("#D63044")
    ws_red_dk = hex_rgba("#8F1C2A")
    ws_crm_hi = hex_rgba("#FFFDF6")
    ws_crm = hex_rgba("#F2E5D2")
    ws_crm_dk = hex_rgba("#CFB79C")
    # 饱满主围脖（贴合 48×48 颈部，圆润收边）
    for ry in range(5, 9):
        x0 = 2 if ry in (6, 7) else 3
        x1 = 13 if ry in (6, 7) else 12
        for rx in range(x0, x1 + 1):
            stripe = ((rx + ry) // 2) % 2 == 0
            if stripe:
                col = ws_red_hi if ry == 5 else (ws_red_dk if ry == 8 else ws_red)
            else:
                col = ws_crm_hi if ry == 5 else (ws_crm_dk if ry == 8 else ws_crm)
            cv.set(rx, ry, col)
    # 右侧垂尾（宽 4 格，清晰斜纹 + 左侧折影）
    for ry in range(8, 12):
        for rx in range(9, 13):
            stripe = ((rx + ry) // 2) % 2 == 0
            if rx == 9:
                col = ws_red_dk if stripe else ws_crm_dk
            elif stripe:
                col = ws_red_hi if ry == 8 else ws_red
            else:
                col = ws_crm_hi if ry == 8 else ws_crm
            cv.set(rx, ry, col)
    # 尾端两束对称蓬松奶油白流苏
    for fx in (10, 12):
        cv.set(fx, 12, ws_crm_hi)
        cv.set(fx, 13, ws_crm_dk)
    cv.set(9, 12, ws_crm)
    cv.apply_outline(ol_ws)
    sheet.alpha_composite(cv.img, (144, 0))

    # 10: 柚子头饰（head，温泉限定）—— 折叠粉条纹白手巾 + 圆亮金柚 + 嫩绿双小叶
    cv = PixelCanvas(16, 16)
    ol_yz = hex_rgba("#362010")
    tw_hi = hex_rgba("#FFFDF6")
    tw_mid = hex_rgba("#EBF0F5")
    tw_dk = hex_rgba("#C2CFD9")
    tw_pk = hex_rgba("#F28594")
    yz_hi = hex_rgba("#FFF8B8")
    yz_lt = hex_rgba("#FFD042")
    yz_mid = hex_rgba("#F0A624")
    yz_dk = hex_rgba("#C47514")
    lf_hi = hex_rgba("#9CF078")
    lf_mid = hex_rgba("#46A842")
    lf_dk = hex_rgba("#246128")
    # 折叠白手巾（贴合双耳间额顶 y=9..11）
    cv.fill_rect(3, 9, 10, 3, tw_mid)
    cv.fill_rect(4, 9, 8, 1, tw_hi)
    cv.fill_rect(3, 11, 10, 1, tw_dk)
    # 柔粉温泉毛巾双边细纹
    cv.fill_rect(4, 10, 8, 1, tw_pk)
    cv.set(5, 10, tw_hi)
    cv.set(10, 10, tw_hi)
    # 圆润饱满小金柚（坐落毛巾正中）
    cv.fill_ellipse(
        7.5,
        6.5,
        3.6,
        3.0,
        lambda x, y, nx, ny: (
            yz_hi if nx < -0.25 and ny < -0.25
            else (yz_lt if ny < -0.1 else (yz_dk if ny > 0.35 or nx > 0.45 else yz_mid))
        ),
    )
    # 柑橘果皮微亮高光点
    cv.set(6, 5, hex_rgba("#FFFFFF"))
    cv.set(9, 7, yz_dk)
    # 顶部小蒂与嫩绿双小叶（紧贴果蒂，自然一长一短）
    cv.set(7, 3, hex_rgba("#6E4822"))
    cv.set(8, 3, lf_mid)
    cv.set(9, 2, lf_hi)
    cv.set(9, 3, lf_dk)
    cv.set(10, 2, lf_mid)
    cv.set(6, 3, lf_hi)
    cv.set(6, 2, lf_mid)
    cv.apply_outline(ol_yz)
    sheet.alpha_composite(cv.img, (160, 0))

    # 11: 温泉浴衣领（neck，温泉限定）—— 靛青青海波对称右衽交领 + 洁白中衣内领 + 绯红金结腰带
    cv = PixelCanvas(16, 16)
    ol_yk = hex_rgba("#141D2E")
    yk_hi = hex_rgba("#6392C9")
    yk_mid = hex_rgba("#355B8A")
    yk_dk = hex_rgba("#1E375A")
    yk_wave = hex_rgba("#8DC2EE")
    inner_hi = hex_rgba("#FFFFFF")
    inner_dk = hex_rgba("#CFDCE8")
    obi_hi = hex_rgba("#FF7C80")
    obi_mid = hex_rgba("#D43E4B")
    obi_dk = hex_rgba("#8F222E")
    gold_hi = hex_rgba("#FFE58F")
    gold_mid = hex_rgba("#D99E30")
    # 对称圆润双肩浴衣外领（宽 x=2..13, y=5..9）
    for ry in range(5, 10):
        x0 = 2 if ry >= 6 else 3
        x1 = 13 if ry >= 6 else 12
        for rx in range(x0, x1 + 1):
            col = yk_hi if ry == 5 else (yk_dk if ry == 9 else yk_mid)
            if ry in (6, 7) and (rx + ry) % 3 == 0:
                col = yk_wave
            cv.set(rx, ry, col)
    # 清晰对称 V 形洁白中衣内领（传统右衽，左襟压右襟）
    cv.set(5, 5, inner_hi)
    cv.set(6, 6, inner_hi)
    cv.set(7, 7, inner_hi)
    cv.set(8, 8, inner_dk)
    cv.set(10, 5, inner_hi)
    cv.set(9, 6, inner_dk)
    cv.set(8, 7, inner_dk)
    # 挖空正中上领口三角区呈现真实颈部开口（避免看着像蓝领结块）
    for kx, ky in ((6, 5), (7, 5), (8, 5), (9, 5), (7, 6), (8, 6)):
        cv.set(kx, ky, (0, 0, 0, 0))
    # 左襟覆盖右襟高光折边
    cv.draw_line(4, 5, 8, 9, yk_hi)
    # 下缘圆角珊瑚绯红宽腰带（y=9..11）与小金蝴蝶结（去掉底下突兀小短腿）
    cv.fill_rect(3, 9, 10, 3, obi_mid)
    cv.fill_rect(3, 9, 10, 1, obi_hi)
    cv.fill_rect(4, 11, 8, 1, obi_dk)
    cv.set(3, 11, (0, 0, 0, 0))
    cv.set(12, 11, (0, 0, 0, 0))
    cv.fill_rect(7, 9, 2, 2, gold_hi)
    cv.set(8, 10, gold_mid)
    cv.set(6, 10, obi_hi)
    cv.set(9, 10, obi_hi)
    cv.apply_outline(ol_yk)
    sheet.alpha_composite(cv.img, (176, 0))

    return sheet


def build_accessories_portrait_sheet() -> Image.Image:
    """
    双猫 64×64 正脸头像专属配饰叠层表 768×64（12 枚 64×64）：
    严格对齐 haru_portrait.png 与 chuyi_portrait.png 的双耳、额头、双眼与颈胸坐标。
    """
    sheet = Image.new("RGBA", (768, 64), (0, 0, 0, 0))

    # 0: 绯红蝴蝶结（正脸头顶中央偏额，灵动可爱不遮耳尖）
    cv = PixelCanvas(64, 64)
    ol_red = hex_rgba("#381018")
    red_dk = hex_rgba("#8A1A29")
    red = hex_rgba("#D63346")
    red_hi = hex_rgba("#FF7080")
    red_sheen = hex_rgba("#FFC2CB")
    gold_dk = hex_rgba("#9E6816")
    gold_mid = hex_rgba("#EAB230")
    gold_hi = hex_rgba("#FFF2B2")
    cv.fill_poly([(29, 20), (24, 27), (27, 27), (31, 21)], lambda x, y: red_dk if y > 24 else red)
    cv.fill_poly([(35, 20), (40, 27), (37, 27), (33, 21)], lambda x, y: red_dk if y > 24 else red)
    for side in (-1, 1):
        cx_l = 32 + side * 8.5
        cv.fill_ellipse(
            cx_l,
            17.5,
            6.8,
            4.8,
            lambda x, y, nx, ny, _s=side: (
                red_sheen if ny < -0.45 and nx * _s < 0.2 else (
                    red_hi if ny < -0.1 else (red_dk if ny > 0.4 else red)
                )
            ),
            rot=side * -0.18,
        )
        cv.draw_line(32 + side * 3, 18, 32 + side * 9, 17, red_dk)
        cv.draw_line(32 + side * 4, 19, 32 + side * 8, 20, red_dk)
    cv.fill_ellipse(32, 18, 3.6, 3.8, lambda x, y, nx, ny: red_hi if ny < -0.2 else (red_dk if ny > 0.4 else red))
    cv.fill_ellipse(32, 18, 2.0, 2.0, lambda x, y, nx, ny: gold_hi if ny < 0 and nx < 0 else (gold_dk if ny > 0.3 else gold_mid))
    cv.apply_outline(ol_red)
    sheet.alpha_composite(cv.img, (0, 0))

    # 1: 迷你金皇冠（稳坐双耳之间额顶）
    cv = PixelCanvas(64, 64)
    ol_gold = hex_rgba("#382008")
    g_dk = hex_rgba("#995D14")
    g_mid = hex_rgba("#E3A72C")
    g_hi = hex_rgba("#FFE98A")
    g_sheen = hex_rgba("#FFFDF0")
    ruby = hex_rgba("#E0334C")
    ruby_hi = hex_rgba("#FFA3B0")
    sapphire = hex_rgba("#4FC8F5")
    cv.fill_poly(
        [(21, 18), (20, 9), (26, 13), (32, 6), (38, 13), (44, 9), (43, 18)],
        lambda x, y: g_dk if y >= 16 else (g_hi if (x < 25 or (29 <= x <= 33 and y < 12) or x > 40) else g_mid),
    )
    cv.fill_rect(21, 15, 22, 3, g_mid)
    cv.fill_rect(22, 15, 20, 1, g_hi)
    cv.fill_rect(21, 17, 22, 1, g_dk)
    for px, py in ((20, 8), (32, 5), (44, 8)):
        cv.fill_ellipse(px, py, 1.3, 1.3, lambda x, y, nx, ny: g_sheen if ny < 0 else g_hi)
    cv.fill_ellipse(32, 15.5, 2.0, 2.0, lambda x, y, nx, ny: ruby_hi if ny < 0 and nx < 0 else ruby)
    cv.fill_rect(24, 15, 2, 2, sapphire)
    cv.fill_rect(38, 15, 2, 2, sapphire)
    cv.set(24, 15, hex_rgba("#C8F6FF"))
    cv.set(38, 15, hex_rgba("#C8F6FF"))
    cv.apply_outline(ol_gold)
    sheet.alpha_composite(cv.img, (64, 0))

    # 2: 金铃铛领巾（贴合正脸下巴与胸口，圆亮大金铃铛超吸睛）
    cv = PixelCanvas(64, 64)
    col_dk = hex_rgba("#8A1E2B")
    col_mid = hex_rgba("#D63847")
    col_hi = hex_rgba("#FF7882")
    bell_dk = hex_rgba("#9E6414")
    bell_mid = hex_rgba("#F2B830")
    bell_hi = hex_rgba("#FFF2B0")
    cv.fill_ellipse(32, 46, 17.5, 5.5, lambda x, y, nx, ny: (
        None if ny < 0.05 else (col_hi if ny < 0.35 else (col_dk if ny > 0.78 else col_mid))
    ))
    cv.fill_poly(
        [(21, 49), (43, 49), (32, 60)],
        lambda x, y: col_dk if y >= 57 else (col_hi if x < 30 and y <= 51 else col_mid),
    )
    cv.draw_line(24, 51, 32, 58, col_dk)
    cv.fill_ellipse(
        32,
        52,
        4.2,
        4.0,
        lambda x, y, nx, ny: bell_hi if nx < -0.15 and ny < -0.05 else (bell_dk if ny > 0.38 else bell_mid),
    )
    cv.draw_line(29, 53, 35, 53, ol_gold)
    cv.set(32, 54, ol_gold)
    cv.fill_rect(30, 50, 2, 2, hex_rgba("#FFFFFF"))
    cv.apply_outline(ol_red)
    sheet.alpha_composite(cv.img, (128, 0))

    # 3: 星月小围巾（午夜靛蓝针织围脖 + 鎏金弯月 + 奶油流苏）
    cv = PixelCanvas(64, 64)
    ol_sc = hex_rgba("#101830")
    sc_dk = hex_rgba("#22325E")
    sc_mid = hex_rgba("#3B5BA0")
    sc_hi = hex_rgba("#729BE0")
    cream = hex_rgba("#F5E8CE")
    cream_dk = hex_rgba("#CBB898")
    moon = hex_rgba("#FFE57A")
    cv.fill_ellipse(
        32,
        50,
        19.5,
        6.8,
        lambda x, y, nx, ny: (
            None if y < 46 else (
                sc_hi if ny < -0.05 and (x // 2) % 2 == 0 else (sc_dk if ny > 0.45 or (x // 3) % 2 == 0 else sc_mid)
            )
        ),
    )
    cv.fill_poly(
        [(36, 51), (45, 51), (46, 61), (37, 61)],
        lambda x, y: sc_dk if x <= 38 or y >= 59 else (sc_hi if (x + y) % 5 == 0 else sc_mid),
    )
    for px, py in ((41, 53), (40, 54), (40, 55), (41, 56), (42, 56), (42, 53)):
        cv.set(px, py, moon)
    cv.set(24, 50, moon)
    cv.set(23, 51, moon)
    cv.set(24, 52, moon)
    cv.set(25, 51, moon)
    for fx in (38, 40, 42, 44):
        cv.set(fx, 61, cream)
        cv.set(fx, 62, cream_dk)
    cv.apply_outline(ol_sc)
    sheet.alpha_composite(cv.img, (192, 0))

    # 4: 学霸圆框镜（精确贴合 Haru/Chuyi 64×64 双眼中心 y=32, x=23/41）
    cv = PixelCanvas(64, 64)
    br_ol = hex_rgba("#2B1A09")
    br_dk = hex_rgba("#8A5B1D")
    br_mid = hex_rgba("#D69E3B")
    br_hi = hex_rgba("#FFF0A8")
    lens_tint = (156, 228, 250, 46)
    lens_sheen = (255, 255, 255, 200)
    lens_sheen_soft = (220, 248, 255, 110)
    for cx_e in (23.0, 41.0):
        cv.fill_ellipse(
            cx_e,
            32.0,
            6.1,
            5.6,
            lambda x, y, nx, ny: (
                lens_sheen if -0.58 < (nx + ny) < -0.28 else (lens_sheen_soft if -0.1 < (nx + ny) < 0.06 else lens_tint)
            ),
        )
        for i in range(48):
            a = i * math.tau / 48
            fx = int(round(cx_e + math.cos(a) * 6.8))
            fy = int(round(32.0 + math.sin(a) * 6.2))
            ox = int(round(cx_e + math.cos(a) * 7.6))
            oy = int(round(32.0 + math.sin(a) * 7.0))
            cv.set(ox, oy, br_ol)
            cv.set(fx, fy, br_hi if math.sin(a) < -0.35 else (br_dk if math.sin(a) > 0.45 else br_mid))
    cv.fill_rect(30, 30, 5, 1, br_hi)
    cv.fill_rect(30, 31, 5, 1, br_dk)
    cv.draw_line(13, 30, 15, 31, br_dk)
    cv.draw_line(49, 31, 51, 30, br_dk)
    sheet.alpha_composite(cv.img, (256, 0))

    # 5: 樱花腮边贴（点缀在左耳根额角外侧，叠戴绯红蝴蝶结时不互相遮挡）
    cv = PixelCanvas(64, 64)
    ol_pk = hex_rgba("#522133")
    cv.fill_ellipse(12.2, 26.8, 2.8, 1.6, lambda x, y, nx, ny: hex_rgba("#8FD488") if ny < 0 else hex_rgba("#468C58"), rot=-0.5)
    cv.fill_ellipse(19.5, 28.0, 2.5, 1.5, lambda x, y, nx, ny: hex_rgba("#8FD488") if ny < 0 else hex_rgba("#468C58"), rot=0.6)
    _draw_pixel_flower(cv, 15.8, 24.5, 2.9, 3.8, 1.8)
    cv.apply_outline(ol_pk)
    sheet.alpha_composite(cv.img, (320, 0))

    # 6: 圣诞小鹿角（64×64 额顶对称立体分叉鹿角 + 绯红丝绒发箍 + 冬青叶双红莓）
    cv = PixelCanvas(64, 64)
    ol_ant = hex_rgba("#30180C")
    ant_dk = hex_rgba("#6E3B1C")
    ant_mid = hex_rgba("#AB6E3B")
    ant_hi = hex_rgba("#E0A262")
    ant_sheen = hex_rgba("#F7CB92")
    band_dk = hex_rgba("#801826")
    band_mid = hex_rgba("#CF3244")
    band_hi = hex_rgba("#FF7280")
    holly_dk = hex_rgba("#1E5E30")
    holly_mid = hex_rgba("#369E4E")
    holly_hi = hex_rgba("#7BE082")
    berry_dk = hex_rgba("#9E1B2E")
    berry_mid = hex_rgba("#EB3349")
    berry_hi = hex_rgba("#FFC2CC")
    # 贴合额头的弧形绯红发箍
    for bx in range(21, 44):
        arch_y = 17 + int(round(((bx - 32) / 11.0) ** 2 * 2.2))
        cv.set(bx, arch_y, band_hi if 25 <= bx <= 39 else band_mid)
        cv.set(bx, arch_y + 1, band_mid)
        cv.set(bx, arch_y + 2, band_dk)
    # 对称立体分叉鹿角（主干 + 内外侧叉枝 + 柔和像素明暗）
    for side in (-1, 1):
        def draw_tine(x0: float, y0: float, x1: float, y1: float, r0: float, r1: float, _s: int = side) -> None:
            steps = 16
            for i in range(steps + 1):
                t = i / steps
                px = x0 + (x1 - x0) * t
                py = y0 + (y1 - y0) * t
                rr = r0 + (r1 - r0) * t
                cv.fill_ellipse(
                    px,
                    py,
                    rr,
                    rr,
                    lambda x, y, nx, ny, __s=_s, _t=t: (
                        ant_sheen if ny < -0.45 and _t > 0.65
                        else (ant_hi if (ny < -0.15 or nx * __s < -0.2) else (ant_dk if ny > 0.35 else ant_mid))
                    ),
                )
        # 主干
        draw_tine(32 + side * 8.5, 17, 32 + side * 14.5, 5.5, 2.3, 1.3)
        # 外侧短枝
        draw_tine(32 + side * 12.2, 11.5, 32 + side * 17.5, 9.0, 1.5, 1.0)
        # 内侧上枝
        draw_tine(32 + side * 11.2, 13.0, 32 + side * 7.8, 7.2, 1.5, 1.0)
    # 中央圣诞冬青双叶与三颗红浆果
    for side in (-1, 1):
        cv.fill_ellipse(
            32 + side * 4.2,
            17.5,
            3.3,
            1.7,
            lambda x, y, nx, ny: holly_hi if ny < -0.2 else (holly_dk if ny > 0.4 else holly_mid),
            rot=side * 0.35,
        )
    for bx, by in ((30.5, 16.5), (33.5, 16.5), (32.0, 18.5)):
        cv.fill_ellipse(
            bx,
            by,
            1.6,
            1.5,
            lambda x, y, nx, ny: berry_hi if nx < -0.25 and ny < -0.25 else (berry_dk if ny > 0.35 else berry_mid),
        )
    cv.apply_outline(ol_ant)
    sheet.alpha_composite(cv.img, (384, 0))

    # 7: 端午粽子铃铛（64×64 五彩长命缕编绳项圈 + 箬叶三角粽 + 十字麻绳 + 迷你金铃）
    cv = PixelCanvas(64, 64)
    ol_zg = hex_rgba("#162B18")
    rope_pal = [
        hex_rgba("#E03E48"),
        hex_rgba("#F5CA42"),
        hex_rgba("#46BA63"),
        hex_rgba("#4EA8DE"),
        hex_rgba("#F28AA8"),
    ]
    # 弧形五彩长命缕编绳颈环（贴合下巴胸口 y=46..50）
    for bx in range(15, 50):
        t = (bx - 32) / 17.0
        ry = int(round(46.0 + (1.0 - t * t) * 2.6))
        for dy in range(3):
            col = rope_pal[((bx // 2) + dy) % len(rope_pal)]
            if dy == 2:
                # 底部轻微压暗增强圆柱体积感
                col = (max(0, col[0] - 45), max(0, col[1] - 45), max(0, col[2] - 45), 255)
            cv.set(bx, ry + dy, col)
    # 左侧小竹叶饰片
    cv.fill_ellipse(
        24.0,
        54.5,
        3.6,
        1.6,
        lambda x, y, nx, ny: hex_rgba("#82DB79") if ny < -0.1 else hex_rgba("#2B783B"),
        rot=-0.45,
    )
    # 正中立体饱满三角箬叶粽子
    zg_dk = hex_rgba("#1F592C")
    zg_mid = hex_rgba("#3B9E4D")
    zg_hi = hex_rgba("#7BD975")
    zg_vein = hex_rgba("#2E7F3E")
    rice = hex_rgba("#FAF6EC")
    twine_hi = hex_rgba("#F5E5B8")
    twine_dk = hex_rgba("#C49F5E")
    cv.fill_poly(
        [(32, 47.5), (23.5, 59.5), (40.5, 59.5)],
        lambda x, y: (
            zg_hi if (x <= 30 and y <= 54)
            else (zg_dk if (y >= 58 or x >= 37) else (zg_vein if (x + y) % 4 == 0 else zg_mid))
        ),
    )
    # 粽顶微露莹白糯米角
    cv.fill_rect(31, 49, 2, 2, rice)
    # 十字麻绳捆绑（水平+垂直）
    cv.draw_line(26, 55, 38, 55, twine_hi)
    cv.draw_line(26, 56, 38, 56, twine_dk)
    cv.draw_line(32, 49, 32, 59, twine_hi)
    cv.draw_line(33, 50, 33, 59, twine_dk)
    # 右下角垂吊迷你金铃铛
    bell_dk = hex_rgba("#9E6414")
    bell_mid = hex_rgba("#F2B830")
    bell_hi = hex_rgba("#FFF2B0")
    cv.fill_ellipse(
        39.5,
        55.0,
        3.0,
        2.9,
        lambda x, y, nx, ny: bell_hi if nx < -0.15 and ny < -0.1 else (bell_dk if ny > 0.35 else bell_mid),
    )
    cv.draw_line(38, 56, 41, 56, hex_rgba("#382008"))
    cv.set(38, 53, hex_rgba("#FFFFFF"))
    cv.apply_outline(ol_zg)
    sheet.alpha_composite(cv.img, (448, 0))

    # 8: 新春红灯笼挂饰（64×64 左耳根外侧垂落立体朱红鎏金宫灯 + 暖黄灯芯 + 流苏）
    cv = PixelCanvas(64, 64)
    ol_ln = hex_rgba("#360E12")
    ln_dk = hex_rgba("#82141E")
    ln_mid = hex_rgba("#CF2935")
    ln_hi = hex_rgba("#FF6458")
    glow_mid = hex_rgba("#FFC84D")
    glow_hi = hex_rgba("#FFF4B8")
    gold_dk = hex_rgba("#995D14")
    gold_mid = hex_rgba("#E3A72C")
    gold_hi = hex_rgba("#FFE98A")
    # 挂绳连接耳角（外移 2px 优雅垂落颊旁，避免贴近眉眼）
    cv.draw_line(12, 19, 12, 22, gold_mid)
    cv.set(11, 21, gold_hi)
    cv.set(13, 21, gold_dk)
    # 鎏金顶盖
    cv.fill_rect(8, 22, 9, 2, gold_mid)
    cv.fill_rect(9, 22, 6, 1, gold_hi)
    cv.fill_rect(8, 23, 9, 1, gold_dk)
    # 朱红椭球灯腹（透出暖黄芯光与金竖骨）
    cv.fill_ellipse(
        12.0,
        29.0,
        5.5,
        4.9,
        lambda x, y, nx, ny: (
            glow_hi if (nx * nx + ny * ny) < 0.14
            else (glow_mid if (nx * nx + ny * ny) < 0.36
                  else (ln_hi if nx < -0.2 and ny < -0.1 else (ln_dk if ny > 0.45 or nx > 0.45 else ln_mid)))
        ),
    )
    # 两侧弧形金灯骨
    for side in (-1, 1):
        for i in range(10):
            t = (i - 4.5) / 4.5
            rx = int(round(12.0 + side * math.sqrt(max(0.0, 1.0 - t * t)) * 3.3))
            ry = 24 + i
            cv.set(rx, ry, gold_hi if i <= 3 else gold_dk)
    # 鎏金底座
    cv.fill_rect(8, 34, 9, 2, gold_mid)
    cv.fill_rect(9, 34, 6, 1, gold_hi)
    cv.fill_rect(8, 35, 9, 1, gold_dk)
    # 金扣与双股红金流苏
    cv.fill_rect(11, 36, 3, 2, gold_mid)
    cv.set(11, 36, gold_hi)
    cv.draw_line(10, 38, 10, 42, ln_mid)
    cv.draw_line(12, 38, 12, 43, ln_hi)
    cv.draw_line(14, 38, 14, 42, ln_dk)
    cv.set(12, 43, gold_hi)
    cv.apply_outline(ol_ln)
    sheet.alpha_composite(cv.img, (512, 0))

    # 9: 冬日红白围巾（64×64 蓬松针织红白斜条围脖 + 左侧折角 + 右侧垂尾奶油流苏）
    cv = PixelCanvas(64, 64)
    ol_ws = hex_rgba("#381016")
    ws_red_hi = hex_rgba("#FF7D8B")
    ws_red = hex_rgba("#D63044")
    ws_red_dk = hex_rgba("#8C1A28")
    ws_crm_hi = hex_rgba("#FFFDF8")
    ws_crm = hex_rgba("#F2E5D4")
    ws_crm_dk = hex_rgba("#CCB59A")
    # 主围脖（柔和弧度环绕颈胸，留白不挡嘴套与下巴）
    cv.fill_ellipse(
        32,
        50,
        20.0,
        6.9,
        lambda x, y, nx, ny: (
            None
            if y < 46
            else (
                (
                    ws_red_hi
                    if ny < -0.15
                    else (ws_red_dk if ny > 0.45 else ws_red)
                )
                if ((x + y) // 4) % 2 == 0
                else (
                    ws_crm_hi
                    if ny < -0.15
                    else (ws_crm_dk if ny > 0.45 else ws_crm)
                )
            )
        ),
    )
    # 左侧折叠短角（丰富前后层次）
    cv.fill_poly(
        [(18, 51), (25, 51), (23, 56), (17, 55)],
        lambda x, y: ws_red_dk if y >= 55 or ((x + y) // 4) % 2 == 0 else ws_crm_dk,
    )
    # 右侧宽幅垂尾（斜条纹针织质感 + 左侧深折影）
    cv.fill_poly(
        [(35, 50), (46, 50), (48, 60), (37, 60)],
        lambda x, y: (
            (ws_red_dk if x <= 38 or y >= 59 else (ws_red_hi if y <= 52 else ws_red))
            if ((x + y) // 4) % 2 == 0
            else (ws_crm_dk if x <= 38 or y >= 59 else (ws_crm_hi if y <= 52 else ws_crm))
        ),
    )
    # 尾端四束蓬松奶油白流苏（保留 1px 描边安全边距）
    for fx in (38, 40, 43, 45):
        cv.fill_rect(fx, 60, 2, 1, ws_crm_hi)
        cv.set(fx, 61, ws_crm)
        cv.set(fx + 1, 61, ws_crm_dk)
        cv.set(fx, 62, ws_crm_dk)
    # 针织微光横缝线，增添织物柔软感
    for lx in range(18, 47, 3):
        cv.set(lx, 49, ws_crm_hi if ((lx + 49) // 4) % 2 == 1 else ws_red_hi)
    cv.apply_outline(ol_ws)
    sheet.alpha_composite(cv.img, (576, 0))

    # 10: 柚子头饰（64×64 折叠粉条纹温泉手巾 + 饱满金柚 + 舒展双叶，稳居双耳间不遮耳尖毛簇）
    cv = PixelCanvas(64, 64)
    ol_yz = hex_rgba("#362010")
    tw_hi = hex_rgba("#FFFDF8")
    tw_mid = hex_rgba("#EBF0F6")
    tw_dk = hex_rgba("#BDCBD8")
    tw_pk_hi = hex_rgba("#FFA4B0")
    tw_pk = hex_rgba("#EE7889")
    yz_sheen = hex_rgba("#FFFFD8")
    yz_hi = hex_rgba("#FFF099")
    yz_lt = hex_rgba("#FFD042")
    yz_mid = hex_rgba("#F0A624")
    yz_dk = hex_rgba("#C27414")
    lf_hi = hex_rgba("#9CF078")
    lf_mid = hex_rgba("#46A842")
    lf_dk = hex_rgba("#246128")
    # 弧形折叠温泉白手巾（贴合额头 y=15..20，裁圆四角更显毛巾柔软）
    for tx in range(20, 45):
        t = (tx - 32) / 12.0
        ty = int(round(15.0 + t * t * 1.4))
        cv.set(tx, ty, tw_hi)
        cv.set(tx, ty + 1, tw_hi if abs(tx - 32) <= 7 else tw_mid)
        cv.set(tx, ty + 2, tw_pk_hi if abs(tx - 32) <= 5 else tw_pk)
        cv.set(tx, ty + 3, tw_mid)
        cv.set(tx, ty + 4, tw_dk)
    for cx_cut, cy_cut in ((20, 16), (20, 20), (44, 16), (44, 20)):
        cv.set(cx_cut, cy_cut, (0, 0, 0, 0))
    # 左侧叠折厚边质感
    cv.fill_rect(21, 17, 2, 3, tw_dk)
    cv.set(22, 18, tw_pk)
    # 饱满立体大金柚（中心 (32, 10.3)，rx=7.5, ry=6.3）
    cv.fill_ellipse(
        32.0,
        10.3,
        7.5,
        6.3,
        lambda x, y, nx, ny: (
            yz_sheen if (nx + 0.35) ** 2 + (ny + 0.35) ** 2 < 0.08
            else (
                yz_hi if (nx + 0.28) ** 2 + (ny + 0.25) ** 2 < 0.30
                else (
                    yz_dk if ny > 0.42 or nx > 0.52
                    else (
                        yz_mid if (x + y) % 5 == 0 and ny > -0.1
                        else (yz_lt if ny < 0.05 else yz_mid)
                    )
                )
            )
        ),
    )
    # 果皮轻微反光高光
    cv.fill_rect(28, 7, 2, 2, hex_rgba("#FFFFFF"))
    # 果蒂与左右舒展嫩绿双柚叶（严格控制在 y>=2，绝不遮盖两侧耳尖）
    cv.fill_rect(31, 4, 2, 2, hex_rgba("#6E4822"))
    cv.fill_ellipse(
        37.2,
        4.2,
        4.3,
        1.9,
        lambda x, y, nx, ny: lf_hi if ny < -0.15 else (lf_dk if ny > 0.45 else lf_mid),
        rot=-0.38,
    )
    cv.fill_ellipse(
        27.8,
        4.6,
        3.0,
        1.5,
        lambda x, y, nx, ny: lf_hi if ny < -0.15 else (lf_dk if ny > 0.45 else lf_mid),
        rot=0.45,
    )
    cv.apply_outline(ol_yz)
    sheet.alpha_composite(cv.img, (640, 0))

    # 11: 温泉浴衣领（64×64 靛青青海波右衽交领 + 洁白中衣内领 + 绯红珊瑚腰带金结）
    cv = PixelCanvas(64, 64)
    ol_yk = hex_rgba("#121A2B")
    yk_hi = hex_rgba("#5C8AC0")
    yk_mid = hex_rgba("#355B8A")
    yk_dk = hex_rgba("#1D3659")
    yk_wave = hex_rgba("#82B8E6")
    in_hi = hex_rgba("#FFFFFF")
    in_mid = hex_rgba("#E4EDF5")
    in_dk = hex_rgba("#BFCFDA")
    obi_hi = hex_rgba("#FF7D85")
    obi_mid = hex_rgba("#D63547")
    obi_dk = hex_rgba("#8A1A28")
    g_hi = hex_rgba("#FFF0A6")
    g_mid = hex_rgba("#E3A72C")
    g_dk = hex_rgba("#9C6316")

    def wave_tex(x: int, y: int) -> RGBA:
        gx = (x + (4 if (y // 4) % 2 else 0)) % 8
        gy = y % 4
        d2 = (gx - 4) ** 2 + (gy - 4) ** 2
        if 8 <= d2 <= 11:
            return yk_wave
        return yk_hi if y <= 49 else (yk_dk if y >= 57 else yk_mid)

    # 先绘右侧被压在下方的浴衣襟（柔和圆润肩线）
    cv.fill_poly(
        [(31, 55), (47, 45), (51, 49), (48, 59), (31, 59)],
        lambda x, y: in_mid if (x - 31) * 0.62 + (y - 53) < 0.8 else wave_tex(x, y),
    )
    # 右侧洁白中衣内领加宽清晰 2px 边
    cv.draw_line(45, 45, 32, 54, in_hi)
    cv.draw_line(46, 45, 33, 54, in_hi)
    cv.draw_line(47, 46, 34, 55, in_dk)
    # 再绘左侧覆盖在上的浴衣襟（传统右衽，清楚层次投影与圆角肩）
    cv.fill_poly(
        [(17, 45), (13, 49), (16, 59), (37, 59), (34, 53)],
        lambda x, y: wave_tex(x, y),
    )
    # 左侧洁白中衣内领加宽清晰 2px 边（与外领自然贴合）
    cv.draw_line(19, 45, 33, 54, in_hi)
    cv.draw_line(20, 45, 34, 54, in_hi)
    cv.draw_line(18, 46, 32, 55, in_dk)
    # 外襟折边高光与压襟暗影
    cv.draw_line(17, 45, 34, 55, yk_hi)
    cv.draw_line(18, 46, 35, 56, yk_dk)
    # 底部绯红珊瑚腰带（整体上提 1px，底部留足 1px 轮廓呼吸空间）
    cv.fill_poly(
        [(15, 54), (49, 54), (48, 59), (16, 59)],
        lambda x, y: obi_hi if y <= 55 else (obi_dk if y >= 58 else obi_mid),
    )
    # 正中蝴蝶结腰带饰带与金黄带扣
    cv.fill_ellipse(28.5, 56.5, 3.6, 2.2, lambda x, y, nx, ny: obi_hi if ny < -0.2 else (obi_dk if ny > 0.4 else obi_mid))
    cv.fill_ellipse(35.5, 56.5, 3.6, 2.2, lambda x, y, nx, ny: obi_hi if ny < -0.2 else (obi_dk if ny > 0.4 else obi_mid))
    cv.fill_rect(30, 55, 4, 3, g_mid)
    cv.fill_rect(30, 55, 3, 2, g_hi)
    cv.set(33, 57, g_dk)
    # 两条优雅外撇短垂带尾巴（完整置于描边安全区内）
    cv.fill_poly([(29, 58), (31, 58), (29, 61), (27, 61)], lambda x, y: obi_dk if y >= 60 else obi_mid)
    cv.fill_poly([(33, 58), (35, 58), (37, 61), (35, 61)], lambda x, y: obi_dk if y >= 60 else obi_mid)
    cv.apply_outline(ol_yk)
    sheet.alpha_composite(cv.img, (704, 0))

    return sheet


def build_affixes_sheet() -> Image.Image:
    """
    进阶 Boss 挑战词缀像素徽章表（48×16，3 枚 16×16 图标）：
    0: frenzy（狂暴加速）— 深绯圆盾 + 炽橙明黄斜冲火焰尖矢
    1: bullet_storm（弹幕风暴）— 深靛底框 + 旋转天蓝星芒弹幕环
    2: double_elite（双倍精英）— 深紫金底框 + 错落双鎏金小皇冠
    """
    sheet = Image.new("RGBA", (48, 16), (0, 0, 0, 0))

    def rect(cv: PixelCanvas, rx: int, ry: int, rw: int, rh: int, col: RGBA) -> None:
        for yy in range(ry, ry + rh):
            for xx in range(rx, rx + rw):
                cv.set(xx, yy, col)

    def draw_badge_bg(cv: PixelCanvas, fill: str, rim_hi: str, rim_md: str, outline: str) -> None:
        fc = hex_rgba(fill)
        rh = hex_rgba(rim_hi)
        rm = hex_rgba(rim_md)
        ol = hex_rgba(outline)
        for y in range(1, 15):
            for x in range(1, 15):
                # 切掉四角 1px 呈现复古圆角像素徽章轮廓
                if (x in (1, 14) and y in (1, 14)):
                    continue
                is_ol = (
                    y == 1 or y == 14 or x == 1 or x == 14
                    or (x in (2, 13) and y in (2, 13))
                )
                if is_ol:
                    cv.set(x, y, ol)
                elif y == 2 or x == 2:
                    cv.set(x, y, rh if (x + y <= 13) else rm)
                elif y == 13 or x == 13:
                    cv.set(x, y, rm)
                else:
                    cv.set(x, y, fc)

    # --- 0: 狂暴加速（Frenzy） ---
    cv0 = PixelCanvas(16, 16)
    draw_badge_bg(cv0, "#3D121A", "#7E2430", "#551822", "#1B070B")
    # 两条干净分离的速度残影短线（清晰传达高速冲刺）
    cv0.set(3, 6, hex_rgba("#D9462F"))
    cv0.set(4, 5, hex_rgba("#FF7D3B"))
    cv0.set(5, 4, hex_rgba("#FFB83D"))
    cv0.set(4, 12, hex_rgba("#D9462F"))
    cv0.set(5, 11, hex_rgba("#FF7D3B"))
    cv0.set(6, 10, hex_rgba("#FF9E44"))
    cv0.set(8, 12, hex_rgba("#C93D2B"))
    cv0.set(9, 11, hex_rgba("#FF7D3B"))
    # 主火焰冲锋箭矢（左下→右上）
    for (x, y) in [
        (3, 11), (4, 10), (5, 9), (6, 8), (7, 7), (8, 6), (9, 5),
        (4, 11), (5, 10), (6, 9), (7, 8), (8, 7), (9, 6),
    ]:
        cv0.set(x, y, hex_rgba("#FF5733"))
    for (x, y) in [(5, 9), (6, 8), (7, 7), (8, 6), (9, 5), (6, 9), (7, 8), (8, 7)]:
        cv0.set(x, y, hex_rgba("#FFB83D"))
    # 箭头深红底衬影增强立体感
    for (x, y) in [(8, 5), (9, 5), (10, 6), (11, 7), (11, 8)]:
        cv0.set(x, y, hex_rgba("#B83227"))
    # 锋利箭头两翼（亮金尖锋 + 白热尖端）
    for (x, y) in [(8, 4), (9, 4), (10, 4), (11, 4), (12, 4), (12, 5), (12, 6), (12, 7), (12, 8)]:
        cv0.set(x, y, hex_rgba("#FFE566"))
    cv0.set(10, 5, hex_rgba("#FFE566"))
    cv0.set(11, 5, hex_rgba("#FFF7C2"))
    cv0.set(11, 6, hex_rgba("#FFE566"))
    cv0.set(11, 4, hex_rgba("#FFF7C2"))
    cv0.set(12, 4, hex_rgba("#FFFFFF"))
    cv0.set(8, 6, hex_rgba("#FFF5B8"))
    cv0.set(6, 8, hex_rgba("#FFE680"))
    cv0.set(3, 11, hex_rgba("#FFE566"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # --- 1: 弹幕风暴（Bullet Storm） ---
    cv1 = PixelCanvas(16, 16)
    draw_badge_bg(cv1, "#10223A", "#2A5B8E", "#1B3B61", "#081220")
    # 淡旋涡轨迹点（分离不粘连，杜绝雪花感）
    for (x, y) in [(6, 4), (11, 5), (11, 10), (9, 12), (4, 10), (4, 5)]:
        cv1.set(x, y, hex_rgba("#2B79B8"))
    # 中心 4×4 紧凑热能炮核（琥珀金晕 + 白核）
    for (x, y) in [(7, 6), (8, 6), (7, 9), (8, 9), (6, 7), (6, 8), (9, 7), (9, 8)]:
        cv1.set(x, y, hex_rgba("#FF9B42"))
    for (x, y) in [(7, 7), (8, 7), (7, 8), (8, 8)]:
        cv1.set(x, y, hex_rgba("#FFFCE0"))
    # 外圈 6 颗清晰分离的亮青弹珠（白心 + 天蓝尾焰点）
    bullets = [
        (7, 3, (6, 3)),
        (11, 4, (10, 3)),
        (12, 8, (12, 7)),
        (9, 12, (10, 12)),
        (4, 11, (5, 12)),
        (3, 7, (3, 8)),
    ]
    for (bx, by, (tx, ty)) in bullets:
        cv1.set(tx, ty, hex_rgba("#2BD2FF"))
        cv1.set(bx, by, hex_rgba("#9CF7FF"))
        if bx in (7, 12, 9, 3) and by in (3, 8, 12, 7):
            cv1.set(bx, by, hex_rgba("#FFFFFF"))
    # 补足外缘 2 颗绯红危险弹珠增加「弹幕风暴」辨识度
    cv1.set(11, 11, hex_rgba("#FF6E7A"))
    cv1.set(4, 4, hex_rgba("#FF6E7A"))
    cv1.set(10, 11, hex_rgba("#FFD0D4"))
    cv1.set(5, 4, hex_rgba("#FFD0D4"))
    sheet.alpha_composite(cv1.img, (16, 0))

    # --- 2: 双倍精英（Double Elite） ---
    cv2 = PixelCanvas(16, 16)
    ol2 = hex_rgba("#1A0D20")
    draw_badge_bg(cv2, "#2B1638", "#5E3478", "#3E2150", "#1A0D20")

    def draw_mini_crown(ox: int, oy: int, gem_hex: str, body_hex: str, hi_hex: str, dark_hex: str, bright_center: bool) -> None:
        # 7×5 精巧三尖冠 + 清晰顶槽暗底轮廓
        body = hex_rgba(body_hex)
        hi = hex_rgba(hi_hex)
        dk = hex_rgba(dark_hex)
        gem = hex_rgba(gem_hex)
        # 先在顶部凹槽垫深底，防止与后冠金色融在一起
        cv2.set(ox + 1, oy + 1, ol2)
        cv2.set(ox + 2, oy + 1, ol2)
        cv2.set(ox + 4, oy + 1, ol2)
        cv2.set(ox + 5, oy + 1, ol2)
        # 顶三尖
        cv2.set(ox, oy, hi)
        cv2.set(ox + 3, oy, hex_rgba("#FFFFFF") if bright_center else hi)
        cv2.set(ox + 6, oy, hi)
        cv2.set(ox, oy + 1, hi)
        cv2.set(ox + 3, oy + 1, hi)
        cv2.set(ox + 6, oy + 1, hi)
        # 冠身中排与中心宝石
        for dx in range(7):
            cv2.set(ox + dx, oy + 2, body if dx not in (0, 6) else hi)
        cv2.set(ox + 3, oy + 2, gem)
        # 冠底阴影镶边与高光小铆钉
        for dx in range(7):
            cv2.set(ox + dx, oy + 3, dk)
        cv2.set(ox + 1, oy + 3, hex_rgba("#FFF6C4"))
        cv2.set(ox + 5, oy + 3, hex_rgba("#FFF6C4"))
        # 底部深轮廓线托底增加前后景层次
        for dx in range(7):
            cv2.set(ox + dx, oy + 4, ol2)

    # 左上后冠（暖金 + 绯红宝石）
    draw_mini_crown(3, 3, "#FF4E68", "#CFA036", "#F7D26A", "#865812", False)
    # 右下前冠（亮金 + 天蓝碎钻）
    draw_mini_crown(6, 7, "#6CF0FF", "#F2BE42", "#FFF199", "#A36B18", True)
    # 闪烁角星强化「双倍」闪耀感
    cv2.set(12, 4, hex_rgba("#FFF7C2"))
    cv2.set(4, 11, hex_rgba("#FFE072"))
    sheet.alpha_composite(cv2.img, (32, 0))

    return sheet


def build_events_sheet() -> Image.Image:
    """
    竞技场随机小事件像素徽章与降落伞空投精灵表（64×16，4 枚 16×16）：
    0: can_airdrop（罐头空投雨）— 深蔚蓝底框 + 红白降落伞 + 下悬金光小罐头
    1: golden_catnip（黄金猫薄荷狂欢）— 深翡翠底框 + 闪耀黄金猫薄荷双叶 + 四角微星
    2: clockwork_patrol（突袭发条巡逻队）— 深绯紫底框 + 黄铜发条钥匙 + 炽橙警示灯芒
    3: airdrop_chute（实景空投降落伞顶罩）— 透明底红白条纹圆顶伞罩 + 对称细伞绳
    """
    sheet = Image.new("RGBA", (64, 16), (0, 0, 0, 0))

    def rect(cv: PixelCanvas, rx: int, ry: int, rw: int, rh: int, col: RGBA) -> None:
        for yy in range(ry, ry + rh):
            for xx in range(rx, rx + rw):
                cv.set(xx, yy, col)

    def draw_badge_bg(cv: PixelCanvas, fill: str, rim_hi: str, rim_md: str, outline: str) -> None:
        fc = hex_rgba(fill)
        rh = hex_rgba(rim_hi)
        rm = hex_rgba(rim_md)
        ol = hex_rgba(outline)
        for y in range(1, 15):
            for x in range(1, 15):
                if x in (1, 14) and y in (1, 14):
                    continue
                is_ol = (
                    y == 1 or y == 14 or x == 1 or x == 14
                    or (x in (2, 13) and y in (2, 13))
                )
                if is_ol:
                    cv.set(x, y, ol)
                elif y == 2 or x == 2:
                    cv.set(x, y, rh if (x + y <= 13) else rm)
                elif y == 13 or x == 13:
                    cv.set(x, y, rm)
                else:
                    cv.set(x, y, fc)

    # --- 0: 罐头空投雨（can_airdrop） ---
    cv0 = PixelCanvas(16, 16)
    draw_badge_bg(cv0, "#142D4C", "#3970A8", "#234973", "#091524")
    # 红白条纹拱形小降落伞（切圆顶角更有圆润蓬松感）
    red_hi = hex_rgba("#FF7A66")
    red_md = hex_rgba("#E04238")
    red_dk = hex_rgba("#9E2524")
    crm_hi = hex_rgba("#FFFDF4")
    crm_md = hex_rgba("#EFE2CC")
    crm_dk = hex_rgba("#C8B49A")
    ol_ch = hex_rgba("#2B1618")
    # 伞顶拱弧
    for x in range(6, 10):
        cv0.set(x, 3, ol_ch)
    for x in range(4, 12):
        if x in (4, 11):
            cv0.set(x, 4, ol_ch)
        else:
            cv0.set(x, 4, red_hi if x in (5, 7, 8) else crm_hi)
            if x in (5, 6):
                cv0.set(x, 4, red_hi)
            elif x in (7, 8):
                cv0.set(x, 4, crm_hi)
            else:
                cv0.set(x, 4, red_hi)
    for x in range(4, 12):
        stripe_red = x in (4, 5, 7, 8, 10, 11) and x not in (6, 9)
        if x in (4, 5, 10, 11):
            cv0.set(x, 5, red_md)
        elif x in (7, 8):
            cv0.set(x, 5, red_hi)
        else:
            cv0.set(x, 5, crm_md)
    for x in range(4, 12):
        cv0.set(x, 6, red_dk if x in (4, 5, 7, 8, 10, 11) else crm_dk)
    # 两条洁净对称伞绳汇向罐头
    rope = hex_rgba("#EAF4FF")
    cv0.set(5, 7, rope)
    cv0.set(6, 8, rope)
    cv0.set(10, 7, rope)
    cv0.set(9, 8, rope)
    # 下悬真实配色金枪鱼小罐头（海蓝罐身 + 粉红鱼肉 + 银边高光）
    rect(cv0, 5, 9, 6, 4, hex_rgba("#162330"))
    rect(cv0, 6, 9, 4, 1, hex_rgba("#FF9BB0"))
    cv0.set(7, 9, hex_rgba("#FFDCE4"))
    rect(cv0, 6, 10, 4, 2, hex_rgba("#2D86AE"))
    cv0.set(6, 10, hex_rgba("#6CD4F5"))
    cv0.set(7, 11, hex_rgba("#FFE57F"))
    cv0.set(8, 11, hex_rgba("#F2B83B"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # --- 1: 黄金猫薄荷狂欢（golden_catnip） ---
    cv1 = PixelCanvas(16, 16)
    draw_badge_bg(cv1, "#123426", "#3BA874", "#216A49", "#081C13")
    ol_lf = hex_rgba("#18210E")
    lf_dk = hex_rgba("#469B3A")
    lf_md = hex_rgba("#8AE668")
    lf_gd = hex_rgba("#FFE05A")
    lf_hi = hex_rgba("#FFFCE2")
    # 优雅修长的斜向双瓣黄金猫薄荷叶（留足四周呼吸留白）
    cv1.set(7, 12, hex_rgba("#7A9E44"))
    cv1.set(7, 11, hex_rgba("#5A8233"))
    leaf_rows = [
        (4, 7, 8),
        (5, 6, 9),
        (6, 5, 10),
        (7, 5, 10),
        (8, 5, 10),
        (9, 6, 9),
        (10, 7, 8),
    ]
    cv1.set(7, 3, ol_lf)
    cv1.set(8, 3, ol_lf)
    for y, x0, x1 in leaf_rows:
        cv1.set(x0 - 1, y, ol_lf)
        cv1.set(x1 + 1, y, ol_lf)
        for x in range(x0, x1 + 1):
            if y <= 5 or (x <= 6 and y <= 8):
                cv1.set(x, y, lf_gd if (x + y) % 2 == 0 else lf_md)
            else:
                cv1.set(x, y, lf_md if x <= 9 else lf_dk)
    # 底部嫩叶双尖芽点缀
    cv1.set(5, 11, lf_md)
    cv1.set(4, 10, lf_dk)
    cv1.set(10, 11, lf_dk)
    cv1.set(11, 10, lf_md)
    # 中心亮金叶脉与斜高光
    for y in range(4, 11):
        cv1.set(7, y, lf_hi if y <= 6 else lf_gd)
    cv1.set(6, 7, lf_hi)
    cv1.set(9, 7, lf_gd)
    # 三颗清晰分离的黄金微星
    cv1.set(3, 5, hex_rgba("#FFFCE0"))
    cv1.set(12, 4, hex_rgba("#FFE566"))
    cv1.set(12, 8, hex_rgba("#B4FFCE"))
    sheet.alpha_composite(cv1.img, (16, 0))

    # --- 2: 突袭发条巡逻队（clockwork_patrol） ---
    cv2 = PixelCanvas(16, 16)
    draw_badge_bg(cv2, "#381822", "#913345", "#5C212E", "#19080D")
    # 顶部辐射警示光芒（对称 3 道清晰光点）
    cv2.set(7, 3, hex_rgba("#FFF5B8"))
    cv2.set(8, 3, hex_rgba("#FFF5B8"))
    cv2.set(4, 4, hex_rgba("#FFB142"))
    cv2.set(11, 4, hex_rgba("#FFB142"))
    cv2.set(3, 7, hex_rgba("#FF6238"))
    cv2.set(12, 7, hex_rgba("#FF6238"))
    # 圆润闪烁警示灯罩（x=5..10, y=5..8）
    ol_bd = hex_rgba("#240E12")
    cv2.set(6, 5, hex_rgba("#FF9E5A"))
    cv2.set(7, 5, hex_rgba("#FFF6C4"))
    cv2.set(8, 5, hex_rgba("#FF8242"))
    cv2.set(9, 5, hex_rgba("#E0342F"))
    cv2.set(5, 5, ol_bd)
    cv2.set(10, 5, ol_bd)
    rect(cv2, 5, 6, 6, 3, hex_rgba("#E0342F"))
    rect(cv2, 6, 6, 4, 2, hex_rgba("#FF773D"))
    cv2.set(6, 6, hex_rgba("#FFF8D4"))
    cv2.set(9, 8, hex_rgba("#A11B22"))
    # 精钢深银窄底座（拉开与下方黄铜发条的层次！）
    rect(cv2, 4, 9, 8, 1, hex_rgba("#6E788A"))
    cv2.set(5, 9, hex_rgba("#B6C2D4"))
    cv2.set(10, 9, hex_rgba("#3D4554"))
    # 底部清晰镂空的对称黄铜蝴蝶发条钥匙
    brass_hi = hex_rgba("#FFF0A0")
    brass_md = hex_rgba("#E6B03C")
    brass_dk = hex_rgba("#9E681A")
    # 中央竖轴
    cv2.set(7, 10, brass_hi)
    cv2.set(8, 10, brass_md)
    cv2.set(7, 11, brass_md)
    cv2.set(8, 11, brass_dk)
    # 左右对称空心发条耳环
    for (ox, hi_x) in ((4, 4), (10, 10)):
        cv2.set(ox, 10, brass_hi if ox == hi_x else brass_md)
        cv2.set(ox + 1, 10, brass_md)
        cv2.set(ox, 11, brass_md)
        cv2.set(ox + 1, 11, brass_dk)
        cv2.set(ox, 12, brass_dk)
        cv2.set(ox + 1, 12, brass_dk)
    # 镂空暗孔防实心粘连感
    cv2.set(5, 11, hex_rgba("#381822"))
    cv2.set(10, 11, hex_rgba("#381822"))
    sheet.alpha_composite(cv2.img, (32, 0))

    # --- 3: 实景空投降落伞顶罩（airdrop_chute，透明底，下接真实道具） ---
    cv3 = PixelCanvas(16, 16)
    ol_p = hex_rgba("#2E1718")
    p_r_hi = hex_rgba("#FF826C")
    p_r_md = hex_rgba("#E04538")
    p_r_dk = hex_rgba("#A62626")
    p_c_hi = hex_rgba("#FFFDF6")
    p_c_md = hex_rgba("#F0E1C6")
    p_c_dk = hex_rgba("#CBB494")
    # 伞面弧顶轮廓
    for x in range(5, 11):
        cv3.set(x, 0, ol_p)
    for x in range(3, 13):
        if x in (3, 12):
            cv3.set(x, 1, ol_p)
        else:
            cv3.set(x, 1, p_r_hi if x in (4, 5, 8, 9) else p_c_hi)
    for x in range(2, 14):
        if x in (2, 13):
            cv3.set(x, 2, ol_p)
        else:
            cv3.set(x, 2, p_r_hi if x in (3, 4, 7, 8, 11, 12) else p_c_hi)
    for y in (3, 4, 5):
        for x in range(1, 15):
            if x in (1, 14):
                cv3.set(x, y, ol_p)
            else:
                if x in (2, 3, 4) or x in (7, 8) or x in (11, 12, 13):
                    c = p_r_hi if y == 3 and x <= 8 else p_r_md if y <= 4 else p_r_dk
                else:
                    c = p_c_hi if y == 3 else p_c_md if y == 4 else p_c_dk
                cv3.set(x, y, c)
    # 伞檐深色扇贝描边
    for x in range(2, 14):
        cv3.set(x, 6, ol_p if x in (2, 5, 6, 9, 10, 13) else (p_r_dk if x in (3, 4, 7, 8, 11, 12) else p_c_dk))
    # 四条清晰连贯的米白伞绳（全部从伞檐连至底部挂钩，零碎悬浮点）
    cord_hi = hex_rgba("#FAF3E6")
    cord_dk = hex_rgba("#C8B49A")
    for (x, y) in [(3, 7), (4, 8), (4, 9), (5, 10), (6, 11), (7, 12)]:
        cv3.set(x, y, cord_hi)
    for (x, y) in [(12, 7), (11, 8), (11, 9), (10, 10), (9, 11), (8, 12)]:
        cv3.set(x, y, cord_hi)
    for (x, y) in [(6, 7), (6, 8), (7, 9), (7, 10), (7, 11), (9, 7), (9, 8), (8, 9), (8, 10), (8, 11)]:
        cv3.set(x, y, cord_dk)
    # 底部小金属挂扣
    cv3.set(7, 12, hex_rgba("#E6B84D"))
    cv3.set(8, 12, hex_rgba("#B58024"))
    sheet.alpha_composite(cv3.img, (48, 0))

    return sheet


def _auto_outline(cv: PixelCanvas, outline_col: RGBA) -> None:
    """为透明背景上的像素造型自动补一圈 4 邻域选择性深色轮廓线。"""
    w, h = cv.w, cv.h
    px = cv.img.load()
    to_draw = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] != 0:
                continue
            has_neighbor = False
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] > 0:
                    has_neighbor = True
                    break
            if has_neighbor:
                to_draw.append((x, y))
    for x, y in to_draw:
        cv.set(x, y, outline_col)


def _fill_rect(cv: PixelCanvas, x0: int, y0: int, w: int, h: int, col: RGBA) -> None:
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            cv.set(x, y, col)


def _fill_ellipse(
    cv: PixelCanvas,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    col_fn,
) -> None:
    for y in range(max(0, int(cy - ry - 1)), min(cv.h, int(cy + ry + 2))):
        for x in range(max(0, int(cx - rx - 1)), min(cv.w, int(cx + rx + 2))):
            nx = (x - cx) / rx
            ny = (y - cy) / ry
            if nx * nx + ny * ny <= 1.0:
                cv.set(x, y, col_fn(x, y, nx, ny))


def build_toybox_sheet() -> Image.Image:
    """
    可收集「喵星玩具箱」像素纪念品陈列图（448×32，14 枚 32×32 透明底精细像素模型）：
    0: yarn_wand（毛线逗猫棒）— 随机事件通用解锁
    1: windup_fish（发条小鱼）— 突袭巡逻队截击成功解锁
    2: turbo_wheel（暴走防撞轮）— 击破 MK-V 扫地机解锁
    3: tesla_bell（雷霆电弧铃）— 击破 G-IX 魔像解锁
    4: bone_whistle（犬王指挥哨）— 击破 K-9 机械狗王解锁
    5: star_feather（星辉羽毛）— 击破 O-IV 星辉夜鹰解锁
    6: catnip_jar（黄金猫薄荷罐）— 黄金猫薄荷狂欢 / 每日挑战解锁
    7: dawn_music_box（破晓八音盒）— 每日挑战连签/累计 2 次解锁
    8: steam_pitcher（蒸汽拉花小铜壶）— 击破 E-X 蒸汽浓缩咖啡泰坦解锁
    9: five_crown_cup（六冠喵星杯）— 击败全部六位 Boss 集齐六冠解锁
    10: yuzu_onsen_bucket（金柚温泉木桶）— 击破 T-VI 晴雪温泉机械狸猫解锁
    11: legend_paw_bell（传说节拍金铃）— 达成 SS/传说评级或累计 10 次取消拍解锁
    12: tour_compass（六界巡礼罗盘）— 单局无尽守护集齐全部 6 套场景主题解锁
    13: double_egg_capsule（双倍幸运扭蛋）— 圆满完成 1 次无尽「双倍事件彩蛋」解锁
    """
    sheet = Image.new("RGBA", (448, 32), (0, 0, 0, 0))

    # --- 0: yarn_wand（毛线逗猫棒）---
    cv0 = PixelCanvas(32, 32)
    wd_hi = hex_rgba("#D69E66")
    wd_md = hex_rgba("#A86E3E")
    wd_dk = hex_rgba("#6E4424")
    br_hi = hex_rgba("#FFE58F")
    br_md = hex_rgba("#E0A838")
    br_dk = hex_rgba("#996A1E")
    for i in range(18):
        x = 5 + i
        y = 26 - i
        cv0.set(x, y, wd_hi)
        cv0.set(x + 1, y, wd_md)
        cv0.set(x + 1, y + 1, wd_dk)
        if i in (0, 1):
            cv0.set(x, y, hex_rgba("#F2E5CF"))
            cv0.set(x + 1, y, hex_rgba("#CBB493"))
    _fill_rect(cv0, 21, 7, 3, 3, br_md)
    cv0.set(21, 7, br_hi)
    cv0.set(23, 9, br_dk)
    cord = hex_rgba("#F7EEE0")
    cord_sh = hex_rgba("#CCB89A")
    for px_c, py_c in [(23, 10), (24, 11), (25, 12), (25, 13), (24, 14), (24, 15)]:
        cv0.set(px_c, py_c, cord if (px_c + py_c) % 2 == 0 else cord_sh)
    _fill_rect(cv0, 23, 15, 3, 3, br_md)
    cv0.set(23, 15, br_hi)
    cv0.set(24, 17, hex_rgba("#3B2410"))
    pom_hi = hex_rgba("#FF9BB0")
    pom_md = hex_rgba("#E04F68")
    pom_dk = hex_rgba("#9E2941")
    pom_gd = hex_rgba("#FFE07A")
    _fill_ellipse(
        cv0, 23.5, 21.0, 4.4, 4.0,
        lambda x, y, nx, ny: pom_hi if (nx < -0.1 and ny < -0.1) else (pom_dk if (nx > 0.35 or ny > 0.45) else pom_md),
    )
    for fx, fy in [(20, 21), (22, 20), (24, 21), (25, 22)]:
        cv0.set(fx, fy, pom_hi if fx < 23 else pom_dk)
    for fx, fy in [(20, 25), (19, 26), (18, 27)]:
        cv0.set(fx, fy, pom_gd if fx > 18 else br_md)
    for fx, fy in [(23, 25), (23, 26), (22, 27), (22, 28)]:
        cv0.set(fx, fy, pom_hi if fy < 27 else pom_md)
    for fx, fy in [(26, 24), (27, 25), (28, 26)]:
        cv0.set(fx, fy, hex_rgba("#9CEBFF") if fy < 26 else hex_rgba("#4CA6CC"))
    cv0.set(14, 7, br_hi)
    cv0.set(13, 8, br_hi)
    cv0.set(14, 8, hex_rgba("#FFFDF2"))
    cv0.set(15, 8, br_hi)
    cv0.set(14, 9, br_hi)
    _auto_outline(cv0, hex_rgba("#2B1A12"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # --- 1: windup_fish（发条小鱼）---
    cv1 = PixelCanvas(32, 32)
    key_hi = hex_rgba("#FFF0A3")
    key_md = hex_rgba("#E0A838")
    key_dk = hex_rgba("#8F5E16")
    key_hole = hex_rgba("#3B2814")
    _fill_rect(cv1, 13, 9, 2, 4, key_md)
    cv1.set(13, 9, key_hi)
    # 镂空双耳发条钥匙（显式深棕内孔，避免被透明填充忽略）
    _fill_rect(cv1, 7, 4, 6, 6, key_md)
    _fill_rect(cv1, 9, 6, 2, 2, key_hole)
    _fill_rect(cv1, 8, 4, 4, 1, key_hi)
    cv1.set(12, 9, key_dk)
    cv1.set(11, 8, key_dk)
    _fill_rect(cv1, 15, 4, 6, 6, key_md)
    _fill_rect(cv1, 17, 6, 2, 2, key_hole)
    _fill_rect(cv1, 16, 4, 4, 1, key_hi)
    cv1.set(20, 9, key_dk)
    cv1.set(19, 8, key_dk)
    fin_hi = hex_rgba("#FFB87D")
    fin_md = hex_rgba("#E86A42")
    fin_dk = hex_rgba("#A33920")
    for row in range(-6, 7):
        span = abs(row) // 2 + 1
        y = 18 + row
        for dx in range(span + 2):
            x = 7 - dx
            if x < 2:
                continue
            col = fin_hi if row < -2 else (fin_dk if row > 2 else fin_md)
            cv1.set(x, y, col)
    for x in range(11, 18):
        h_fin = 2 if 12 <= x <= 16 else 1
        for dy in range(h_fin):
            cv1.set(x, 12 - dy, fin_hi if dy == h_fin - 1 else fin_md)
    b_hi = hex_rgba("#C8F2FF")
    b_lt = hex_rgba("#7BD0EA")
    b_md = hex_rgba("#3B92B8")
    b_dk = hex_rgba("#21577A")
    _fill_ellipse(
        cv1, 16.5, 18.0, 9.8, 6.2,
        lambda x, y, nx, ny: (
            b_hi if ny < -0.52 and (x + y) % 2 == 0
            else b_lt if ny < -0.15
            else b_md if (ny < 0.35 or (x + y) % 2 == 0)
            else b_dk
        ),
    )
    for sx in (11, 14, 17):
        for sy in (16, 19):
            cv1.set(sx, sy, b_hi if sy == 16 else b_lt)
            cv1.set(sx + 1, sy + 1, b_dk)
    for y in range(15, 22):
        cv1.set(20, y, b_dk)
    _fill_rect(cv1, 14, 21, 4, 3, fin_md)
    cv1.set(14, 21, fin_hi)
    _fill_rect(cv1, 22, 16, 3, 3, hex_rgba("#FFFDF6"))
    _fill_rect(cv1, 23, 17, 2, 2, hex_rgba("#1A2430"))
    cv1.set(23, 16, hex_rgba("#FFFFFF"))
    cv1.set(25, 19, b_dk)
    cv1.set(24, 20, b_dk)
    cv1.set(10, 18, key_hi)
    _auto_outline(cv1, hex_rgba("#152536"))
    sheet.alpha_composite(cv1.img, (32, 0))

    # --- 2: turbo_wheel（暴走防撞轮）---
    cv2 = PixelCanvas(32, 32)
    _fill_rect(cv2, 13, 3, 6, 4, hex_rgba("#E83B3B"))
    _fill_rect(cv2, 14, 3, 3, 2, hex_rgba("#FF9E8A"))
    cv2.set(14, 3, hex_rgba("#FFF2CC"))
    _fill_rect(cv2, 12, 6, 8, 2, hex_rgba("#525866"))
    cv2.set(10, 4, hex_rgba("#FFE57F"))
    cv2.set(21, 4, hex_rgba("#FFE57F"))

    def wheel_outer(x: int, y: int, nx: float, ny: float) -> RGBA:
        dist = nx * nx + ny * ny
        stripe = ((x + y) // 3) % 2 == 0
        if dist > 0.72:
            if stripe:
                return hex_rgba("#FFE05A") if ny < 0.1 else hex_rgba("#D6A222")
            return hex_rgba("#38353D") if ny < 0.1 else hex_rgba("#232028")
        if dist > 0.56:
            return hex_rgba("#C88A44") if ny < 0 else hex_rgba("#6E441E")
        if dist > 0.22:
            # 十字机械轮辐明暗分层
            if abs(nx) < 0.14 or abs(ny) < 0.14:
                return hex_rgba("#D0D8E2") if (nx + ny) < 0.1 else hex_rgba("#76808F")
            return hex_rgba("#4A515E") if (nx + ny) < 0 else hex_rgba("#2D323B")
        return hex_rgba("#FF8B6A") if ny < -0.15 else (hex_rgba("#D6302E") if ny < 0.35 else hex_rgba("#8E1A1E"))

    _fill_ellipse(cv2, 15.5, 17.5, 10.6, 10.4, wheel_outer)
    for bx, by in [(15, 11), (16, 11), (15, 24), (16, 24), (9, 17), (9, 18), (22, 17), (22, 18)]:
        cv2.set(bx, by, hex_rgba("#FFE58F"))
    # 中心电子眼与弧光
    _fill_rect(cv2, 14, 16, 4, 2, hex_rgba("#FFF2B8"))
    cv2.set(15, 16, hex_rgba("#FFFFFF"))
    cv2.set(15, 18, hex_rgba("#FFE57F"))
    cv2.set(16, 18, hex_rgba("#FFE57F"))
    _fill_rect(cv2, 10, 27, 12, 2, hex_rgba("#3B3438"))
    _auto_outline(cv2, hex_rgba("#1A1318"))
    sheet.alpha_composite(cv2.img, (64, 0))

    # --- 3: tesla_bell（雷霆电弧铃）---
    cv3 = PixelCanvas(32, 32)
    gd_hi = hex_rgba("#FFF0A3")
    gd_md = hex_rgba("#E0AA38")
    gd_dk = hex_rgba("#8E5D1A")
    _fill_rect(cv3, 14, 3, 4, 2, gd_hi)
    cv3.set(10, 5, gd_hi); cv3.set(9, 6, gd_md); cv3.set(10, 6, gd_hi); cv3.set(11, 6, gd_md)
    cv3.set(21, 5, gd_hi); cv3.set(20, 6, gd_md); cv3.set(21, 6, gd_hi); cv3.set(22, 6, gd_md)
    gl_hi = hex_rgba("#E8FCFF")
    gl_lt = hex_rgba("#6EBCE8")
    gl_md = hex_rgba("#2E5299")
    gl_dk = hex_rgba("#1E285C")
    _fill_ellipse(
        cv3, 15.5, 15.0, 9.0, 8.8,
        lambda x, y, nx, ny: (
            gl_hi if (nx < -0.58 and -0.45 < ny < 0.15)
            else gl_lt if (nx < -0.32 and ny < 0.35)
            else gl_dk if (nx > 0.3 or ny > 0.45)
            else gl_md
        ),
    )
    # 清晰 Z 字型分叉白青电弧
    bolt_main = [
        (17, 8), (16, 9), (15, 10), (14, 11), (13, 12),
        (14, 12), (15, 12), (16, 12), (17, 12), (18, 12),
        (17, 13), (16, 14), (15, 15), (14, 16), (13, 17), (14, 18), (15, 19),
    ]
    for bx, by in bolt_main:
        cv3.set(bx, by, hex_rgba("#FFFFFF"))
    for gx, gy in [(18, 8), (13, 11), (19, 12), (18, 14), (12, 17), (16, 19)]:
        cv3.set(gx, gy, hex_rgba("#8CF2FF"))
    cv3.set(19, 15, hex_rgba("#C4A0FF"))
    cv3.set(12, 13, hex_rgba("#C4A0FF"))
    _fill_rect(cv3, 6, 20, 20, 3, gd_md)
    _fill_rect(cv3, 7, 20, 14, 1, gd_hi)
    _fill_rect(cv3, 6, 22, 20, 1, gd_dk)
    _fill_rect(cv3, 9, 23, 14, 3, hex_rgba("#4A357A"))
    _fill_rect(cv3, 10, 23, 12, 1, hex_rgba("#8A6CE0"))
    _fill_rect(cv3, 7, 26, 18, 3, hex_rgba("#6E4B2D"))
    _fill_rect(cv3, 8, 26, 14, 1, hex_rgba("#B88856"))
    _fill_rect(cv3, 14, 24, 4, 2, gd_hi)
    cv3.set(4, 12, hex_rgba("#9CF5FF"))
    cv3.set(27, 11, hex_rgba("#C9A6FF"))
    _auto_outline(cv3, hex_rgba("#16142B"))
    sheet.alpha_composite(cv3.img, (96, 0))

    # --- 4: bone_whistle（铁骨口哨 · K-9 机械犬徽章哨）---
    cv4 = PixelCanvas(32, 32)
    st_hi = hex_rgba("#EFF4FA")
    st_lt = hex_rgba("#BCC9D8")
    st_md = hex_rgba("#707D91")
    st_dk = hex_rgba("#3B4352")
    rd_hi = hex_rgba("#FF9B70")
    rd_md = hex_rgba("#D63832")
    rd_dk = hex_rgba("#7D1B1C")
    gd_hi = hex_rgba("#FFF0A3")
    gd_md = hex_rgba("#E0A838")
    # 红色挂绳（左上垂绕）
    for cx, cy in [(6, 11), (7, 9), (9, 8), (11, 9), (12, 11)]:
        cv4.set(cx, cy, rd_hi if cy <= 9 else rd_md)
    # 经典圆腔战术哨（左侧大圆音腔 + 右上宽吹嘴）
    _fill_ellipse(
        cv4, 13.0, 14.5, 6.4, 6.2,
        lambda x, y, nx, ny: (
            st_hi if (nx < -0.25 and ny < -0.35)
            else st_lt if ny < 0.05
            else st_md if ny < 0.48
            else st_dk
        ),
    )
    # 右伸吹嘴与深色出声槽
    _fill_rect(cv4, 16, 9, 10, 5, st_lt)
    _fill_rect(cv4, 16, 9, 10, 1, st_hi)
    _fill_rect(cv4, 16, 13, 10, 1, st_md)
    _fill_rect(cv4, 19, 11, 5, 2, hex_rgba("#1C1A20"))
    # 音腔中心赤金犬王旋涡纹章
    _fill_ellipse(cv4, 12.5, 14.8, 3.0, 3.0, lambda x, y, nx, ny: rd_hi if ny < -0.1 else rd_md)
    cv4.set(12, 14, gd_hi); cv4.set(13, 14, gd_hi)
    cv4.set(12, 15, gd_md); cv4.set(13, 15, hex_rgba("#FFE07A"))
    # 下挂 K-9 尖刺赤金骨牌吊坠
    cv4.set(13, 21, gd_hi); cv4.set(13, 22, gd_md)
    _fill_rect(cv4, 8, 23, 12, 5, rd_md)
    _fill_rect(cv4, 9, 23, 10, 1, gd_hi)
    _fill_rect(cv4, 9, 27, 10, 1, rd_dk)
    # 两侧小金铆钉角形成清晰盾形狗牌
    cv4.set(7, 24, gd_md); cv4.set(7, 26, gd_md)
    cv4.set(20, 24, gd_md); cv4.set(20, 26, gd_md)
    _fill_rect(cv4, 11, 25, 6, 1, gd_hi)
    # 吹口声波亮星
    cv4.set(27, 8, gd_hi); cv4.set(28, 10, hex_rgba("#FF9B70"))
    cv4.set(27, 12, hex_rgba("#FF7A2E"))
    _auto_outline(cv4, hex_rgba("#211214"))
    sheet.alpha_composite(cv4.img, (128, 0))

    # --- 5: star_feather（星辉羽毛）---
    cv5 = PixelCanvas(32, 32)
    f_hi = hex_rgba("#A8F2FF")
    f_lt = hex_rgba("#63B4F5")
    f_md = hex_rgba("#3B64B8")
    f_dk = hex_rgba("#26397A")
    f_gd = hex_rgba("#FFE58F")
    f_mg = hex_rgba("#FF6BB5")
    for i in range(22):
        t = i / 21.0
        cx = 7 + i * 0.85
        cy = 24 - i * 0.85
        width = 0.8 + 4.4 * (1 - abs(t - 0.56) * 1.8)
        if t < 0.2:
            width = 0.8
        for d in range(-5, 6):
            if abs(d) > width:
                continue
            if t > 0.28 and i % 5 == 0 and abs(d) >= width - 1.1 and d > 0:
                continue
            xx = round(cx + d * 0.7)
            yy = round(cy + d * 0.7)
            if abs(d) < 0.9:
                col = hex_rgba("#E8FDFF") if t > 0.3 else f_gd
            elif d < 0:
                col = f_hi if (i + abs(d)) % 3 == 0 else f_lt
            else:
                col = f_md if (i + abs(d)) % 2 == 0 else f_dk
            cv5.set(xx, yy, col)
    cv5.set(25, 6, f_gd)
    cv5.set(26, 5, hex_rgba("#FFF9D6"))
    _fill_rect(cv5, 5, 24, 3, 3, hex_rgba("#E0A838"))
    cv5.set(5, 24, f_gd)
    cv5.set(11, 8, f_mg)
    cv5.set(10, 9, f_mg)
    cv5.set(11, 9, hex_rgba("#FFF2FA"))
    cv5.set(12, 9, f_mg)
    cv5.set(11, 10, f_mg)
    cv5.set(24, 17, f_hi)
    cv5.set(24, 16, hex_rgba("#E8FDFF"))
    cv5.set(23, 17, f_hi)
    cv5.set(25, 17, f_hi)
    cv5.set(24, 18, f_hi)
    _auto_outline(cv5, hex_rgba("#121329"))
    sheet.alpha_composite(cv5.img, (160, 0))

    # --- 6: catnip_jar（黄金猫薄荷罐）---
    cv6 = PixelCanvas(32, 32)
    _fill_rect(cv6, 12, 4, 8, 4, hex_rgba("#C8965E"))
    _fill_rect(cv6, 12, 4, 5, 2, hex_rgba("#E5BB84"))
    _fill_rect(cv6, 12, 7, 8, 1, hex_rgba("#8A5E34"))
    _fill_rect(cv6, 10, 8, 12, 2, hex_rgba("#B8844A"))
    _fill_rect(cv6, 11, 8, 10, 1, hex_rgba("#F2D29B"))
    _fill_ellipse(
        cv6, 15.5, 18.5, 8.8, 9.2,
        lambda x, y, nx, ny: (
            hex_rgba("#C4EFE6") if (nx < -0.68 and -0.45 < ny < 0.45)
            else hex_rgba("#183E2B") if ny > 0.1
            else hex_rgba("#265B40")
        ),
    )
    _fill_rect(cv6, 9, 25, 14, 3, hex_rgba("#1A4230"))
    _fill_rect(cv6, 10, 26, 11, 1, hex_rgba("#7CE0A8"))
    lf_hi = hex_rgba("#FFE97A")
    lf_lt = hex_rgba("#7CE86A")
    lf_md = hex_rgba("#3B9E48")
    lf_dk = hex_rgba("#1F592C")
    # 两枚轮廓清晰分离的薄荷叶 + 一瓣金叶芽
    _fill_ellipse(cv6, 12.6, 19.6, 3.0, 4.4, lambda x, y, nx, ny: lf_lt if ny < 0.1 else lf_md)
    for y in range(16, 23):
        cv6.set(12, y, lf_dk if y > 20 else lf_hi)
    _fill_ellipse(cv6, 18.4, 19.8, 3.0, 4.3, lambda x, y, nx, ny: lf_lt if ny < -0.15 else (lf_md if nx < 0.35 else lf_dk))
    for y in range(16, 23):
        cv6.set(18, y, lf_dk if y > 20 else lf_hi)
    _fill_ellipse(cv6, 15.5, 14.8, 2.3, 3.2, lambda x, y, nx, ny: lf_hi if ny < -0.2 else lf_lt)
    for sx, sy in [(11, 13), (20, 14), (15, 22), (16, 24), (19, 23)]:
        cv6.set(sx, sy, hex_rgba("#FFE566"))
    for y in range(13, 21):
        cv6.set(9, y, hex_rgba("#EAFFF8"))
    _fill_rect(cv6, 21, 10, 5, 6, hex_rgba("#F7ECD6"))
    _fill_rect(cv6, 22, 12, 3, 1, hex_rgba("#C88E4A"))
    _fill_rect(cv6, 22, 14, 2, 1, hex_rgba("#C88E4A"))
    cv6.set(20, 9, hex_rgba("#D6B47C"))
    cv6.set(21, 10, hex_rgba("#D6B47C"))
    _auto_outline(cv6, hex_rgba("#16241B"))
    sheet.alpha_composite(cv6.img, (192, 0))

    # --- 7: dawn_music_box（破晓星辰八音盒）---
    cv7 = PixelCanvas(32, 32)
    # 独立悬停金色八分音符 ♪（不粘连盒盖）
    n_col = hex_rgba("#FFE57F")
    n_hi = hex_rgba("#FFFDE0")
    for nx, ny in [(24, 3), (25, 3), (26, 4), (27, 5), (24, 4), (24, 5), (24, 6), (24, 7), (22, 7), (23, 7), (22, 8), (23, 8)]:
        cv7.set(nx, ny, n_hi if ny <= 4 else n_col)
    wood_hi = hex_rgba("#C87A4A")
    wood_md = hex_rgba("#8E482A")
    wood_dk = hex_rgba("#542516")
    gold_hi = hex_rgba("#FFF0A3")
    gold_md = hex_rgba("#E0A838")
    _fill_rect(cv7, 5, 7, 15, 10, wood_md)
    _fill_rect(cv7, 5, 7, 15, 1, wood_hi)
    _fill_rect(cv7, 7, 9, 11, 6, hex_rgba("#1F2B5E"))
    _fill_rect(cv7, 7, 13, 11, 2, hex_rgba("#5E4C8A"))
    cv7.set(10, 10, gold_hi); cv7.set(9, 11, gold_hi); cv7.set(9, 12, gold_md); cv7.set(10, 13, gold_md)
    cv7.set(15, 10, hex_rgba("#FFFDF2")); cv7.set(14, 12, hex_rgba("#9CEBFF"))
    _fill_rect(cv7, 5, 17, 19, 3, hex_rgba("#4A2620"))
    _fill_rect(cv7, 6, 17, 17, 2, hex_rgba("#F2E6D0"))
    _fill_rect(cv7, 7, 18, 14, 1, gold_md)
    _fill_rect(cv7, 12, 15, 2, 3, gold_hi)
    cv7.set(11, 16, gold_md)
    _fill_rect(cv7, 5, 20, 19, 8, wood_md)
    _fill_rect(cv7, 5, 20, 19, 1, gold_hi)
    _fill_rect(cv7, 5, 27, 19, 1, wood_dk)
    _fill_rect(cv7, 5, 22, 19, 1, wood_dk)
    _fill_rect(cv7, 13, 21, 3, 4, gold_md)
    cv7.set(14, 21, gold_hi)
    cv7.set(14, 23, hex_rgba("#3B1A12"))
    _fill_rect(cv7, 24, 22, 2, 2, gold_md)
    _fill_rect(cv7, 26, 20, 2, 6, gold_hi)
    cv7.set(27, 25, gold_md)
    _auto_outline(cv7, hex_rgba("#24110D"))
    sheet.alpha_composite(cv7.img, (224, 0))

    # --- 8: steam_pitcher（蒸汽拉花小铜壶 · E-X 专属纪念）---
    cv8 = PixelCanvas(32, 32)
    cp_hi = hex_rgba("#FFF4BA")
    cp_lt = hex_rgba("#F2B86B")
    cp_md = hex_rgba("#D48B3B")
    cp_sh = hex_rgba("#A66224")
    cp_dk = hex_rgba("#6E3B16")
    foam_hi = hex_rgba("#FFFDF6")
    foam_md = hex_rgba("#EFE4D2")
    # 镂空 C 形深铜耳柄（右侧优雅弧线，保留显式透明内孔）
    for hy in range(13, 25):
        if hy in (13, 14):
            _fill_rect(cv8, 22, hy, 5, 1, cp_lt if hy == 13 else cp_sh)
        elif hy in (23, 24):
            _fill_rect(cv8, 22, hy, 5, 1, cp_md if hy == 23 else cp_dk)
        elif hy == 15:
            cv8.set(26, hy, cp_lt); cv8.set(27, hy, cp_md)
        elif hy == 22:
            cv8.set(26, hy, cp_sh); cv8.set(27, hy, cp_dk)
        else:
            cv8.set(26, hy, cp_md if hy < 19 else cp_sh)
            cv8.set(27, hy, cp_hi if hy < 17 else cp_dk)
    # 左侧尖长鹰嘴倾倒口（上扬利落斜嘴）
    spout_rows = [
        (11, 6, 4),
        (12, 6, 5),
        (13, 7, 5),
        (14, 8, 5),
        (15, 9, 4),
        (16, 9, 4),
    ]
    for sy, sx, sw in spout_rows:
        for dx in range(sw):
            px = sx + dx
            col = cp_hi if dx == 0 else (cp_lt if dx == 1 else cp_md)
            cv8.set(px, sy, col)
    # 壶嘴边缘微溢的乳白拿铁奶泡
    cv8.set(5, 11, foam_hi)
    cv8.set(6, 10, foam_hi)
    cv8.set(7, 10, foam_md)
    # 壶口奶泡顶部椭圆
    _fill_ellipse(
        cv8, 16.0, 11.4, 5.2, 1.8,
        lambda x, y, nx, ny: foam_hi if ny < 0.1 else foam_md,
    )
    # 锥形鼓腹黄铜壶身（6 层金属明暗 + 轻微抖动过渡）
    for y in range(12, 28):
        if y == 12:
            x0, x1 = 10, 22
        elif y == 13:
            x0, x1 = 11, 21
        elif y <= 23:
            t = (y - 13) / 10.0
            x0 = round(11 - t * 2.2)
            x1 = round(21 + t * 2.2)
        elif y <= 25:
            x0, x1 = 9, 23
        elif y == 26:
            x0, x1 = 8, 24
        else:
            x0, x1 = 9, 23
        span = max(1, x1 - x0)
        for x in range(x0, x1 + 1):
            u = (x - x0) / span
            if y == 12:
                col = cp_hi if u < 0.45 else (cp_lt if u < 0.78 else cp_sh)
            elif y == 13:
                col = cp_sh if u > 0.7 else cp_dk
            elif y == 26:
                col = cp_hi if u < 0.35 else (cp_lt if u < 0.65 else cp_dk)
            elif y == 27:
                col = cp_sh if u < 0.5 else cp_dk
            else:
                if 0.14 <= u <= 0.27:
                    col = cp_hi if (y < 23 or (x + y) % 2 == 0) else cp_lt
                elif u < 0.14:
                    col = cp_lt if y < 22 else cp_md
                elif u < 0.50:
                    col = cp_lt if ((x + y) % 3 == 0 and y < 21) else cp_md
                elif u < 0.76:
                    col = cp_md if (x + y) % 2 == 0 else cp_sh
                else:
                    col = cp_sh if (u < 0.88 and (x + y) % 2 == 0) else cp_dk
            cv8.set(x, y, col)
    # 壶腰深焙浓缩咖啡豆浮雕徽记（略右移避开左侧主高光条）
    _fill_ellipse(
        cv8, 17.0, 20.5, 2.6, 3.2,
        lambda x, y, nx, ny: hex_rgba("#8A4C28") if nx < -0.15 else hex_rgba("#5A2C15"),
    )
    cv8.set(17, 18, hex_rgba("#2B1309"))
    cv8.set(16, 19, hex_rgba("#2B1309"))
    cv8.set(17, 20, hex_rgba("#2B1309"))
    cv8.set(18, 21, hex_rgba("#2B1309"))
    cv8.set(17, 22, hex_rgba("#2B1309"))
    cv8.set(16, 20, hex_rgba("#B06A3E"))
    # 选择性深浓缩棕外轮廓
    _auto_outline(cv8, hex_rgba("#26130C"))
    # 柔雾白奶蒸汽云（严格绘制在轮廓线外侧，三缕干净上浮，零孤立杂点）
    st_hi = (255, 253, 246, 238)
    st_md = (240, 231, 216, 205)
    st_lt = (224, 212, 194, 155)
    for sx, sy, col in [
        (5, 8, st_hi), (6, 7, st_hi), (5, 6, st_md), (6, 5, st_md), (7, 4, st_lt),
        (13, 8, st_hi), (14, 7, st_hi), (13, 6, st_hi), (14, 5, st_md), (15, 4, st_md), (14, 3, st_lt),
        (18, 7, st_md), (19, 6, st_hi), (18, 5, st_md), (19, 4, st_lt),
    ]:
        cv8.set(sx, sy, col)
    sheet.alpha_composite(cv8.img, (256, 0))

    # --- 9: five_crown_cup（五冠喵星杯 · 五位 Boss 全制霸荣耀）---
    cv9 = PixelCanvas(32, 32)
    gd_pk = hex_rgba("#FFFAD0")
    gd_hi = hex_rgba("#FFE066")
    gd_md = hex_rgba("#E5A830")
    gd_sh = hex_rgba("#B0731A")
    gd_dk = hex_rgba("#724510")
    wd_hi = hex_rgba("#6E4836")
    wd_md = hex_rgba("#3D251E")
    wd_dk = hex_rgba("#231514")
    # 顶部悬浮迷你五尖王者冠（嵌 5 颗 Boss 主题宝石）
    for cx in range(9, 23):
        cv9.set(cx, 7, gd_md)
        cv9.set(cx, 8, gd_sh if cx > 17 else gd_hi)
    for px_c, py_c in [
        (9, 5), (9, 6), (10, 6),
        (12, 4), (12, 5), (12, 6), (13, 6),
        (15, 3), (16, 3), (15, 4), (16, 4), (14, 5), (15, 5), (16, 5), (17, 5), (15, 6), (16, 6),
        (19, 4), (19, 5), (19, 6), (18, 6),
        (22, 5), (22, 6), (21, 6),
    ]:
        cv9.set(px_c, py_c, gd_pk if py_c <= 4 else gd_hi)
    # 五色 Boss 宝石：MK-V 烈橙 / G-IX 靛青 / E-X 琥珀白金 / K-9 绯红 / O-IV 星青
    cv9.set(10, 7, hex_rgba("#FF8B2E")); cv9.set(10, 6, hex_rgba("#FFD69E"))
    cv9.set(13, 7, hex_rgba("#6CE5FF"))
    cv9.set(15, 5, hex_rgba("#FFF5B8")); cv9.set(16, 5, hex_rgba("#FFE066"))
    cv9.set(15, 7, hex_rgba("#E8A85C")); cv9.set(16, 7, hex_rgba("#FFF29A"))
    cv9.set(18, 7, hex_rgba("#FF6B4A"))
    cv9.set(21, 7, hex_rgba("#8CF2FF"))
    # 左右优雅双曲耳柄（显式镂空透明内孔）
    for dx_sign in (-1, 1):
        base_x = 15 if dx_sign < 0 else 16
        pts_outer = [
            (8, 12), (9, 12), (10, 12), (11, 12), (12, 12),
            (11, 13), (12, 14), (12, 15), (12, 16), (11, 17), (10, 18), (9, 18), (8, 18), (7, 17),
        ]
        for off, py in pts_outer:
            px = base_x + dx_sign * off
            if dx_sign < 0:
                col = gd_pk if (py <= 13 and off >= 10) else (gd_hi if off >= 11 else gd_md)
            else:
                col = gd_hi if py <= 13 else (gd_md if off <= 11 else gd_sh)
            cv9.set(px, py, col)
    # 奖杯宽肚金杯（y=10..20）
    for y in range(10, 21):
        if y == 10:
            x0, x1 = 8, 23
        elif y == 11:
            x0, x1 = 9, 22
        else:
            t = (y - 11) / 9.0
            half = 7.4 - t * t * 4.4
            x0 = round(15.5 - half)
            x1 = round(15.5 + half)
        span = max(1, x1 - x0)
        for x in range(x0, x1 + 1):
            u = (x - x0) / span
            if y == 10:
                col = gd_pk if u < 0.45 else (gd_hi if u < 0.78 else gd_md)
            elif y == 11:
                col = gd_sh if (u > 0.12 and u < 0.88) else gd_hi
            elif y == 20:
                col = gd_md if u < 0.5 else gd_dk
            else:
                if 0.16 <= u <= 0.30:
                    col = gd_pk if y < 18 else gd_hi
                elif u < 0.16:
                    col = gd_hi
                elif u < 0.58:
                    col = gd_hi if (x + y) % 3 == 0 and y < 17 else gd_md
                elif u < 0.80:
                    col = gd_md if (x + y) % 2 == 0 else gd_sh
                else:
                    col = gd_dk
            cv9.set(x, y, col)
    # 杯腹中央精致喵爪印浮雕徽章（深琥珀暗凹边 + 樱粉肉垫清晰醒目）
    paw_rim = hex_rgba("#9C531E")
    paw_c = hex_rgba("#FF9BB4")
    paw_hi = hex_rgba("#FFD9E4")
    for px, py in [(14, 18), (15, 18), (16, 18), (17, 18)]:
        cv9.set(px, py, paw_rim)
    cv9.set(13, 16, paw_rim); cv9.set(18, 16, paw_rim)
    cv9.set(13, 17, paw_rim); cv9.set(18, 17, paw_rim)
    for px, py in [(15, 16), (16, 16), (14, 17), (15, 17), (16, 17), (17, 17)]:
        cv9.set(px, py, paw_hi if (py == 16 and px == 15) else paw_c)
    cv9.set(14, 15, paw_c); cv9.set(15, 14, paw_hi); cv9.set(16, 14, paw_c); cv9.set(17, 15, paw_c)
    cv9.set(15, 13, paw_rim); cv9.set(16, 13, paw_rim)
    # 修长鎏金杯茎与节环
    _fill_rect(cv9, 14, 21, 4, 3, gd_md)
    _fill_rect(cv9, 14, 21, 2, 3, gd_hi)
    _fill_rect(cv9, 17, 21, 1, 3, gd_dk)
    _fill_rect(cv9, 12, 22, 8, 1, gd_hi)
    _fill_rect(cv9, 13, 23, 6, 1, gd_sh)
    # 深胡桃黑曜石双层阶梯底座 + 黄铜铭牌
    _fill_rect(cv9, 10, 24, 12, 1, wd_hi)
    _fill_rect(cv9, 8, 25, 16, 4, wd_md)
    _fill_rect(cv9, 8, 25, 16, 1, wd_hi)
    _fill_rect(cv9, 8, 28, 16, 1, wd_dk)
    _fill_rect(cv9, 12, 26, 8, 2, gd_md)
    _fill_rect(cv9, 12, 26, 6, 1, gd_pk)
    _fill_rect(cv9, 19, 27, 1, 1, gd_dk)
    # 选择性深琥珀棕轮廓
    _auto_outline(cv9, hex_rgba("#29160A"))
    # 轮廓外对称悬浮白金/星青微星芒
    for sx, sy, col in [
        (4, 6, (255, 250, 208, 240)), (3, 6, (255, 224, 102, 200)), (5, 6, (255, 224, 102, 200)),
        (4, 5, (255, 224, 102, 200)), (4, 7, (255, 224, 102, 200)),
        (27, 6, (255, 250, 208, 240)), (26, 6, (140, 242, 255, 200)), (28, 6, (140, 242, 255, 200)),
        (27, 5, (140, 242, 255, 200)), (27, 7, (140, 242, 255, 200)),
    ]:
        cv9.set(sx, sy, col)
    sheet.alpha_composite(cv9.img, (288, 0))

    # --- 10: yuzu_onsen_bucket（金柚温泉木桶 · T-VI 温泉机械狸猫纪念品）---
    cv10 = PixelCanvas(32, 32)
    wd_hi = hex_rgba("#D8A66E")
    wd_lt = hex_rgba("#BC864D")
    wd_md = hex_rgba("#946235")
    wd_sh = hex_rgba("#6E4523")
    wd_dk = hex_rgba("#4A2C16")
    br_hi = hex_rgba("#F5D88A")
    br_md = hex_rgba("#C48E38")
    br_dk = hex_rgba("#7A5218")
    # 桶体（y=13..27，双古铜箍带清晰错落于 y=18..19 与 y=24..25）
    for y in range(13, 28):
        t = (y - 13) / 14.0
        half = 9.4 - t * 1.6
        x0 = round(15.5 - half)
        x1 = round(15.5 + half)
        is_hoop = y in (18, 19, 24, 25)
        for x in range(x0, x1 + 1):
            u = (x - x0) / max(1, x1 - x0)
            if is_hoop:
                if y in (18, 24) and 0.14 <= u <= 0.42:
                    col = br_hi
                elif u > 0.78:
                    col = br_dk
                else:
                    col = br_md if (y in (18, 24) or u < 0.6) else br_dk
                # 对称古铜铆钉
                if x in (11, 15, 20) and y in (18, 24):
                    col = hex_rgba("#FFF5C2")
            else:
                seam = (x - 8) % 4 == 0 and u > 0.08 and u < 0.92
                if seam:
                    col = wd_dk if u > 0.6 else wd_sh
                elif u < 0.18:
                    col = wd_hi
                elif u < 0.46:
                    col = wd_lt if (x + y) % 3 != 0 else wd_hi
                elif u < 0.76:
                    col = wd_md if (x + y) % 2 == 0 else wd_lt
                else:
                    col = wd_sh if u < 0.9 else wd_dk
            cv10.set(x, y, col)
    # 桶口桧木沿边与内盛碧青温泉汤面（椭圆 3D 透视）
    _fill_ellipse(
        cv10, 15.5, 13.0, 9.6, 4.1,
        lambda x, y, nx, ny: wd_hi if ny < -0.25 else (wd_lt if ny < 0.4 else wd_md),
    )
    _fill_ellipse(
        cv10, 15.5, 13.0, 7.8, 3.0,
        lambda x, y, nx, ny: (
            hex_rgba("#7CE8F5") if ny < -0.25 else (hex_rgba("#46BDD0") if ny < 0.35 else hex_rgba("#248399"))
        ),
    )
    # 汤面柔白弧形涟漪
    for rx, ry in [(10, 13), (11, 14), (19, 12), (20, 13), (21, 14)]:
        cv10.set(rx, ry, hex_rgba("#D8FCFF"))
    # 漂浮亮金圆柚（中心偏左）与嫩绿双叶
    _fill_ellipse(
        cv10, 14.0, 11.2, 3.4, 3.0,
        lambda x, y, nx, ny: (
            hex_rgba("#FFFAD0") if (nx < -0.2 and ny < -0.2)
            else (hex_rgba("#FFE054") if ny < 0.2 else (hex_rgba("#E8A420") if nx < 0.45 else hex_rgba("#B57010")))
        ),
    )
    cv10.set(14, 8, hex_rgba("#7A4E16"))
    cv10.set(15, 7, hex_rgba("#8AE670")); cv10.set(16, 7, hex_rgba("#52AD46"))
    cv10.set(13, 7, hex_rgba("#8AE670")); cv10.set(12, 8, hex_rgba("#3E8A35"))
    # 右缘折叠搭挂的粉条纹温泉小手巾（左侧与下沿加暖褐折缝使其与木桶层次分离）
    _fill_rect(cv10, 20, 12, 5, 7, hex_rgba("#FFF8F0"))
    _fill_rect(cv10, 20, 14, 5, 1, hex_rgba("#FF94A8"))
    _fill_rect(cv10, 20, 17, 5, 1, hex_rgba("#FF94A8"))
    _fill_rect(cv10, 24, 12, 1, 7, hex_rgba("#E0D2C4"))
    _fill_rect(cv10, 20, 18, 5, 1, hex_rgba("#C8B2A2"))
    _fill_rect(cv10, 19, 13, 1, 6, hex_rgba("#59371E"))
    _fill_rect(cv10, 20, 19, 5, 1, hex_rgba("#59371E"))
    # 底部薄雪圆垫（凸显晴雪温泉主题）
    for sx in range(8, 24):
        cv10.set(sx, 28, hex_rgba("#D6EEFC") if (sx % 3 == 0) else hex_rgba("#FFFFFF"))
    # 选择性深桧木棕外轮廓
    _auto_outline(cv10, hex_rgba("#2B1A10"))
    # 轮廓外柔雾白汽（三缕无描边半透明温汽）
    sv_hi = (255, 255, 255, 232)
    sv_md = (224, 248, 255, 195)
    sv_lt = (205, 238, 252, 140)
    for sx, sy, col in [
        (8, 8, sv_hi), (9, 7, sv_hi), (8, 6, sv_md), (9, 5, sv_lt),
        (16, 5, sv_hi), (17, 4, sv_md), (16, 3, sv_lt),
        (22, 8, sv_md), (23, 7, sv_hi), (22, 6, sv_md), (23, 5, sv_lt),
    ]:
        cv10.set(sx, sy, col)
    sheet.alpha_composite(cv10.img, (320, 0))

    # --- 11: legend_paw_bell（传说节拍金铃 · SS/传说评级或 10 次取消拍纪念品）---
    cv11 = PixelCanvas(32, 32)
    g_pk = hex_rgba("#FFFCD6")
    g_hi = hex_rgba("#FFE266")
    g_md = hex_rgba("#E8A42E")
    g_sh = hex_rgba("#B06E18")
    g_dk = hex_rgba("#70400E")
    # 顶部对称皇家靛蓝蝴蝶结（严格以 15.5 为轴镜像对称）
    for bx_off, by_top, by_bot in [(2, 7, 9), (3, 6, 10), (4, 6, 10), (5, 5, 10), (6, 6, 9)]:
        for py in range(by_top, by_bot + 1):
            col = hex_rgba("#829BFF") if py == by_top else (hex_rgba("#5A75D6") if py <= 8 else hex_rgba("#324591"))
            cv11.set(15 - bx_off, py, col)
            cv11.set(16 + bx_off, py, col)
    # 中心樱粉丝绒结芯
    _fill_rect(cv11, 14, 6, 4, 4, hex_rgba("#FF7AA8"))
    _fill_rect(cv11, 14, 6, 2, 2, hex_rgba("#FFD6E6"))
    _fill_rect(cv11, 14, 9, 4, 1, hex_rgba("#C44472"))
    # 圆润宽腰鎏金巨铃铛体（y=10..24）
    for y in range(10, 25):
        if y <= 14:
            t = (y - 10) / 4.0
            half = 4.6 + t * 2.2
        elif y <= 21:
            t = (y - 14) / 7.0
            half = 6.8 + t * 1.4
        else:
            t = (y - 21) / 3.0
            half = 8.2 + t * 1.8
        x0 = round(15.5 - half)
        x1 = round(15.5 + half)
        for x in range(x0, x1 + 1):
            u = (x - x0) / max(1, x1 - x0)
            if y == 22 or y == 23:
                col = g_pk if u < 0.34 else (g_hi if u < 0.65 else (g_md if u < 0.85 else g_dk))
            elif y == 24:
                col = g_md if u < 0.5 else g_dk
            elif 0.14 <= u <= 0.30 and y < 22:
                col = g_pk
            elif u < 0.48:
                col = g_hi if (x + y) % 3 != 0 else g_pk
            elif u < 0.74:
                col = g_md if (x + y) % 2 == 0 else g_hi
            elif u < 0.88:
                col = g_sh
            else:
                col = g_dk
            cv11.set(x, y, col)
    # 铃铛底部金属圆舌珠
    _fill_ellipse(cv11, 15.5, 25.6, 2.3, 2.1, lambda x, y, nx, ny: hex_rgba("#FFF5B8") if ny < -0.1 else hex_rgba("#B06E18"))
    # 铃腹中央玫瑰粉喵爪印音孔徽记（深琥珀凹边清晰醒目）
    p_rim = hex_rgba("#7A3912")
    p_fill = hex_rgba("#FF82B0")
    p_hi = hex_rgba("#FFD6E6")
    for px, py in [(14, 19), (15, 19), (16, 19), (17, 19), (13, 17), (13, 18), (18, 17), (18, 18), (15, 14), (16, 14)]:
        cv11.set(px, py, p_rim)
    for px, py in [(14, 18), (15, 18), (16, 18), (17, 18), (15, 17), (16, 17)]:
        cv11.set(px, py, p_hi if (px == 15 and py == 17) else p_fill)
    cv11.set(14, 16, p_fill); cv11.set(15, 15, p_hi); cv11.set(16, 15, p_fill); cv11.set(17, 16, p_fill)
    # 选择性深琥珀棕外轮廓
    _auto_outline(cv11, hex_rgba("#2B160C"))
    # 轮廓外对称冰青×樱粉律动节拍波弧与微星
    for ax, ay, col in [
        (4, 16, (124, 238, 255, 225)), (3, 18, (124, 238, 255, 200)), (4, 20, (124, 238, 255, 225)),
        (27, 16, (255, 148, 198, 225)), (28, 18, (255, 148, 198, 200)), (27, 20, (255, 148, 198, 225)),
        (5, 7, (255, 250, 208, 235)), (4, 7, (124, 238, 255, 180)), (6, 7, (124, 238, 255, 180)), (5, 6, (124, 238, 255, 180)), (5, 8, (124, 238, 255, 180)),
        (26, 7, (255, 250, 208, 235)), (25, 7, (255, 148, 198, 180)), (27, 7, (255, 148, 198, 180)), (26, 6, (255, 148, 198, 180)), (26, 8, (255, 148, 198, 180)),
    ]:
        cv11.set(ax, ay, col)
    sheet.alpha_composite(cv11.img, (352, 0))

    # -------------------- 12: 六界巡礼罗盘（tour_compass） --------------------
    cv12 = PixelCanvas(32, 32)
    # 顶部古铜吊环与旋钮颈
    for ang_i in range(28):
        a = ang_i * math.tau / 28
        rx = int(round(15.5 + math.cos(a) * 3.1))
        ry = int(round(4.6 + math.sin(a) * 2.4))
        cv12.set(rx, ry, hex_rgba("#FFF5B8" if ry <= 4 else "#B5781E"))
    _fill_rect(cv12, 13, 6, 6, 3, hex_rgba("#D69930"))
    _fill_rect(cv12, 14, 6, 2, 2, hex_rgba("#FFFAD0"))
    cv12.set(18, 7, hex_rgba("#7A4E12"))
    # 主体圆润黄铜怀表壳（外圈高光与立体斜边）
    def compass_shell(x: int, y: int, nx: float, ny: float) -> RGBA:
        d = math.hypot(nx, ny)
        if d > 0.80:
            if nx + ny < -0.15:
                return hex_rgba("#FFFAD0")
            if nx + ny < 0.35:
                return hex_rgba("#E0A638")
            if ny < 0.65:
                return hex_rgba("#A86B1A")
            return hex_rgba("#6E4210")
        # 内环午夜蓝珐琅表盘
        if d > 0.72:
            return hex_rgba("#4D3518") if ny < 0 else hex_rgba("#2B1C0E")
        if ny < -0.15 and nx < -0.1:
            return hex_rgba("#273D6B")
        if ny > 0.35:
            return hex_rgba("#101A30")
        return hex_rgba("#1A2B4D")
    _fill_ellipse(cv12, 15.5, 17.8, 10.6, 10.4, compass_shell)
    # 珐琅盘细十字方位刻线与柔白弧面反光
    for i in (-6, -5, -4, 4, 5, 6):
        cv12.set(15 + (1 if i > 0 else 0), 18 + i, hex_rgba("#38568C"))
        cv12.set(15 + i, 18, hex_rgba("#38568C"))
    for gx, gy in [(10, 12), (11, 11), (12, 10)]:
        cv12.set(gx, gy, hex_rgba("#496DA8"))
    # 六枚主题色琉璃珠嵌入午夜蓝珐琅内环（均匀留白不压表圈）
    jewels = [
        (15, 11, "#FFE066", "#FFFCE0"),  # 12点 客厅暖阳
        (21, 14, "#FF8FA3", "#FFD6DF"),  # 2点 阳台暮霞
        (21, 21, "#75E68B", "#D6FFE0"),  # 4点 温室翡翠
        (15, 24, "#68E2F2", "#E0FCFF"),  # 6点 晴雪温泉
        (9, 21, "#E8A65C", "#FFE0BA"),   # 8点 雨夜咖啡
        (9, 14, "#7FB8FF", "#D6ECFF"),   # 10点 深夜书房
    ]
    for jx, jy, jmid, jhi in jewels:
        _fill_rect(cv12, jx, jy, 2, 2, hex_rgba(jmid))
        cv12.set(jx, jy, hex_rgba(jhi))
    # 双色星芒罗盘指针（东北冰银蓝指北 / 西南暖绯橘指南，完整收于表盘内）
    for px, py, col in [
        (19, 13, "#FFFFFF"), (18, 14, "#D6F7FF"), (19, 14, "#7CEEFF"),
        (17, 15, "#AEEBFF"), (18, 15, "#65CBE6"),
        (16, 16, "#AEEBFF"), (17, 16, "#4DA5C7"),
        (14, 19, "#FF9A7A"), (15, 19, "#E86146"),
        (13, 20, "#FF8566"), (14, 20, "#C94330"),
        (12, 21, "#E86146"), (13, 21, "#A32D22"),
    ]:
        cv12.set(px, py, hex_rgba(col))
    # 中心黄铜铆钉圆核
    _fill_rect(cv12, 15, 17, 2, 2, hex_rgba("#FFE066"))
    cv12.set(15, 17, hex_rgba("#FFFFFF"))
    cv12.set(16, 18, hex_rgba("#B5741A"))
    _auto_outline(cv12, hex_rgba("#211612"))
    # 轮廓外对角精致十字微星闪光
    for sx, sy, col in [
        (3, 10, (255, 255, 255, 240)), (2, 10, (124, 238, 255, 175)), (4, 10, (124, 238, 255, 175)),
        (3, 9, (124, 238, 255, 175)), (3, 11, (124, 238, 255, 175)),
        (28, 24, (255, 255, 255, 235)), (27, 24, (255, 224, 102, 185)), (29, 24, (255, 224, 102, 185)),
        (28, 23, (255, 224, 102, 185)), (28, 25, (255, 224, 102, 185)),
    ]:
        cv12.set(sx, sy, col)
    sheet.alpha_composite(cv12.img, (384, 0))

    # -------------------- 13: 双倍幸运扭蛋（double_egg_capsule） --------------------
    cv13 = PixelCanvas(32, 32)
    # 底座柔和紫金托座（立体收腰稳住球体）
    _fill_ellipse(cv13, 15.5, 26.8, 5.8, 1.9, lambda x, y, nx, ny: hex_rgba("#522878") if ny < -0.1 else hex_rgba("#2A1340"))
    # 扭蛋上下圆球（y<16 平滑圆顶透亮玻璃罩，y>=16 亮泽紫晶壳）
    def capsule_body(x: int, y: int, nx: float, ny: float) -> RGBA:
        if y < 16:
            if nx < -0.25 and ny < -0.2:
                return hex_rgba("#F2FDFF")
            if nx * nx + ny * ny > 0.72:
                return hex_rgba("#92D6EB")
            return hex_rgba("#CCF2FC") if (x + y) % 2 == 0 else hex_rgba("#B3E4F2")
        if nx < -0.22 and ny < 0.45:
            return hex_rgba("#E0B0FF") if (x + y) % 3 != 0 else hex_rgba("#F5E0FF")
        if ny < 0.42 and nx < 0.45:
            return hex_rgba("#9D54DB")
        if nx > 0.45 or ny > 0.72:
            return hex_rgba("#4A1E75")
        return hex_rgba("#7634B5")
    _fill_ellipse(cv13, 15.5, 16.5, 9.7, 9.1, capsule_body)
    # 上穹顶内封装锐利迷你金小鱼 & 翠绿薄荷叶彩蛋
    for fx, fy, col in [
        (10, 12, "#FFE57F"), (11, 11, "#FFFFFF"), (12, 11, "#FFE066"),
        (11, 12, "#FFD84A"), (12, 12, "#FFBD42"), (13, 12, "#FFA042"),
        (11, 13, "#E09A2B"), (12, 13, "#D68A20"),
        (14, 11, "#FFB35C"), (14, 13, "#E07E28"), (10, 12, "#2B1E14"),
    ]:
        cv13.set(fx, fy, hex_rgba(col))
    cv13.set(10, 11, hex_rgba("#FFF5B8"))
    # 翠绿薄荷嫩叶（双叶高光叶脉）
    for lx, ly, col in [
        (18, 10, "#C4FFCA"), (19, 10, "#9EFFA6"),
        (17, 11, "#7FF58F"), (18, 11, "#48BD68"), (19, 11, "#7FF58F"),
        (17, 12, "#42B562"), (18, 12, "#2E8A48"), (19, 12, "#5FD97C"),
        (20, 11, "#9EFFA6"), (18, 13, "#2E8A48"),
    ]:
        cv13.set(lx, ly, hex_rgba(col))
    # 上罩左上曲面白亮反光弧
    for hx, hy in [(9, 11), (10, 10), (11, 9), (12, 9)]:
        cv13.set(hx, hy, hex_rgba("#FFFFFF"))
    # 中央鎏金双环接缝腰带与侧扣铆钉
    for x in range(6, 26):
        if (x - 15.5) ** 2 <= 9.6 ** 2:
            cv13.set(x, 15, hex_rgba("#FFF5B8") if x < 18 else hex_rgba("#E0A030"))
            cv13.set(x, 16, hex_rgba("#E0A030") if x < 19 else hex_rgba("#9E6316"))
            cv13.set(x, 17, hex_rgba("#7A4910"))
    cv13.set(8, 16, hex_rgba("#FFFFFF"))
    cv13.set(23, 16, hex_rgba("#FFE580"))
    # 下半紫壳中央迷你金星压纹
    for sx, sy, col in [
        (15, 20, "#FFF5B8"), (16, 20, "#FFE066"),
        (14, 21, "#FFE066"), (15, 21, "#FFFFFF"), (16, 21, "#FFE066"), (17, 21, "#E09A2B"),
        (15, 22, "#FFE066"), (16, 22, "#D98E1A"),
    ]:
        cv13.set(sx, sy, hex_rgba(col))
    _auto_outline(cv13, hex_rgba("#221030"))
    # 轮廓外右上醒目「×2」闪芒徽记（不与本体黑线粘连）
    for bx, by, col in [
        (24, 4, (255, 240, 128, 240)), (26, 4, (255, 240, 128, 240)), (25, 5, (255, 255, 255, 245)),
        (24, 6, (255, 214, 82, 235)), (26, 6, (255, 214, 82, 235)),
        (28, 3, (255, 255, 255, 245)), (29, 3, (255, 240, 128, 245)),
        (30, 4, (255, 214, 82, 245)), (29, 5, (255, 214, 82, 245)),
        (28, 6, (224, 150, 36, 240)), (29, 6, (224, 150, 36, 240)), (30, 6, (224, 150, 36, 240)),
        (4, 12, (255, 255, 255, 235)), (3, 12, (255, 184, 230, 195)), (5, 12, (255, 184, 230, 195)),
        (4, 11, (255, 245, 184, 185)), (4, 13, (255, 245, 184, 185)),
    ]:
        cv13.set(bx, by, col)
    sheet.alpha_composite(cv13.img, (416, 0))

    return sheet


def build_toybox_mini_sheet() -> Image.Image:
    """
    竞技场实景陈列垫用「喵星玩具箱」迷你像素精灵表（224×16，14 枚 16×16 透明底）：
    原生 1× 摆放于猫窝旁胡桃木陈列垫上，保证 480×270 下 100% 锐利零缩放模糊。
    """
    sheet = Image.new("RGBA", (224, 16), (0, 0, 0, 0))

    # 0: yarn_wand
    cv0 = PixelCanvas(16, 16)
    for i in range(9):
        cv0.set(3 + i, 12 - i, hex_rgba("#C88E56"))
        cv0.set(4 + i, 12 - i, hex_rgba("#8C562C"))
    cv0.set(12, 4, hex_rgba("#FFE58F"))
    cv0.set(12, 5, hex_rgba("#F2E5CF"))
    cv0.set(11, 6, hex_rgba("#FFE066"))
    _fill_rect(cv0, 9, 8, 4, 4, hex_rgba("#E04F68"))
    cv0.set(10, 8, hex_rgba("#FF9BB0"))
    cv0.set(12, 11, hex_rgba("#9E2941"))
    cv0.set(9, 12, hex_rgba("#FFE07A"))
    cv0.set(12, 12, hex_rgba("#9CEBFF"))
    _auto_outline(cv0, hex_rgba("#2B1A12"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # 1: windup_fish
    cv1 = PixelCanvas(16, 16)
    _fill_rect(cv1, 5, 3, 3, 3, hex_rgba("#FFE58F"))
    cv1.set(6, 4, hex_rgba("#3B2814"))
    _fill_rect(cv1, 9, 3, 3, 3, hex_rgba("#E0A838"))
    cv1.set(10, 4, hex_rgba("#3B2814"))
    _fill_rect(cv1, 8, 5, 1, 2, hex_rgba("#E0A838"))
    _fill_rect(cv1, 2, 7, 2, 5, hex_rgba("#E86A42"))
    _fill_rect(cv1, 4, 7, 9, 5, hex_rgba("#3B92B8"))
    _fill_rect(cv1, 5, 7, 7, 2, hex_rgba("#7BD0EA"))
    cv1.set(6, 7, hex_rgba("#C8F2FF"))
    _fill_rect(cv1, 10, 8, 2, 2, hex_rgba("#FFFFFF"))
    cv1.set(11, 9, hex_rgba("#1A2430"))
    _fill_rect(cv1, 6, 11, 3, 2, hex_rgba("#E86A42"))
    _auto_outline(cv1, hex_rgba("#152536"))
    sheet.alpha_composite(cv1.img, (16, 0))

    # 2: turbo_wheel
    cv2 = PixelCanvas(16, 16)
    _fill_rect(cv2, 6, 2, 4, 2, hex_rgba("#FF5252"))
    cv2.set(7, 2, hex_rgba("#FFF2CC"))
    _fill_ellipse(
        cv2, 7.5, 8.5, 5.2, 5.0,
        lambda x, y, nx, ny: (
            hex_rgba("#FFE05A") if (nx * nx + ny * ny > 0.58 and (x + y) % 2 == 0)
            else hex_rgba("#2B2830") if nx * nx + ny * ny > 0.58
            else hex_rgba("#8A94A3") if nx * nx + ny * ny > 0.22
            else hex_rgba("#FF5A40")
        ),
    )
    _auto_outline(cv2, hex_rgba("#1A1318"))
    sheet.alpha_composite(cv2.img, (32, 0))

    # 3: tesla_bell
    cv3 = PixelCanvas(16, 16)
    cv3.set(7, 2, hex_rgba("#FFF0A3")); cv3.set(8, 2, hex_rgba("#FFF0A3"))
    cv3.set(5, 3, hex_rgba("#FFE066")); cv3.set(10, 3, hex_rgba("#FFE066"))
    _fill_ellipse(
        cv3, 7.5, 7.5, 4.4, 4.4,
        lambda x, y, nx, ny: hex_rgba("#8EE6FA") if nx < -0.2 else hex_rgba("#3A6BB8"),
    )
    for bx, by in [(8, 4), (7, 6), (8, 7), (7, 9)]:
        cv3.set(bx, by, hex_rgba("#FFFFFF"))
    _fill_rect(cv3, 3, 10, 10, 2, hex_rgba("#E0AA38"))
    _fill_rect(cv3, 4, 12, 8, 2, hex_rgba("#6E4B2D"))
    _auto_outline(cv3, hex_rgba("#16142B"))
    sheet.alpha_composite(cv3.img, (48, 0))

    # 4: bone_whistle（圆腔战术哨 + 赤金犬牌）
    cv4 = PixelCanvas(16, 16)
    _fill_ellipse(cv4, 6.2, 6.8, 3.0, 2.8, lambda x, y, nx, ny: hex_rgba("#DCE6F2") if ny < 0 else hex_rgba("#707D91"))
    _fill_rect(cv4, 8, 4, 5, 3, hex_rgba("#BCC9D8"))
    _fill_rect(cv4, 10, 5, 2, 1, hex_rgba("#1C1A20"))
    cv4.set(6, 7, hex_rgba("#D63832"))
    cv4.set(6, 6, hex_rgba("#FFE07A"))
    cv4.set(6, 10, hex_rgba("#E0A838"))
    _fill_rect(cv4, 4, 11, 6, 3, hex_rgba("#D63832"))
    _fill_rect(cv4, 5, 11, 4, 1, hex_rgba("#FFE07A"))
    _auto_outline(cv4, hex_rgba("#211214"))
    sheet.alpha_composite(cv4.img, (64, 0))

    # 5: star_feather
    cv5 = PixelCanvas(16, 16)
    for i in range(10):
        x = 3 + i
        y = 12 - i
        cv5.set(x, y, hex_rgba("#E8FDFF") if i > 2 else hex_rgba("#E0A838"))
        if i >= 2:
            cv5.set(x - 1, y, hex_rgba("#63B4F5"))
            cv5.set(x, y + 1, hex_rgba("#3B64B8"))
        if 3 <= i <= 7:
            cv5.set(x - 2, y, hex_rgba("#A8F2FF"))
            cv5.set(x, y + 2, hex_rgba("#26397A"))
    cv5.set(12, 2, hex_rgba("#FFE58F"))
    cv5.set(4, 4, hex_rgba("#FF6BB5"))
    _auto_outline(cv5, hex_rgba("#121329"))
    sheet.alpha_composite(cv5.img, (80, 0))

    # 6: catnip_jar
    cv6 = PixelCanvas(16, 16)
    _fill_rect(cv6, 6, 2, 4, 2, hex_rgba("#C8965E"))
    _fill_rect(cv6, 5, 4, 6, 1, hex_rgba("#F2D29B"))
    _fill_rect(cv6, 4, 5, 8, 8, hex_rgba("#255A3E"))
    _fill_rect(cv6, 4, 6, 1, 5, hex_rgba("#D8F7F0"))
    _fill_rect(cv6, 6, 7, 3, 4, hex_rgba("#8BF076"))
    _fill_rect(cv6, 8, 8, 3, 3, hex_rgba("#48AD52"))
    cv6.set(7, 6, hex_rgba("#FFF29A"))
    cv6.set(10, 7, hex_rgba("#FFE566"))
    _auto_outline(cv6, hex_rgba("#16241B"))
    sheet.alpha_composite(cv6.img, (96, 0))

    # 7: dawn_music_box
    cv7 = PixelCanvas(16, 16)
    _fill_rect(cv7, 2, 4, 9, 4, hex_rgba("#8E482A"))
    _fill_rect(cv7, 3, 5, 7, 2, hex_rgba("#1F2B5E"))
    # 弯月曲线替代“双眼”方块，避免像小机器人
    cv7.set(5, 5, hex_rgba("#FFF0A3")); cv7.set(4, 6, hex_rgba("#FFE066")); cv7.set(5, 6, hex_rgba("#FFE066"))
    cv7.set(8, 5, hex_rgba("#9CEBFF"))
    _fill_rect(cv7, 2, 8, 10, 5, hex_rgba("#A85A34"))
    _fill_rect(cv7, 2, 8, 10, 1, hex_rgba("#FFF0A3"))
    _fill_rect(cv7, 6, 9, 2, 2, hex_rgba("#FFE066"))
    cv7.set(12, 10, hex_rgba("#FFE57F")); cv7.set(13, 9, hex_rgba("#FFE57F"))
    cv7.set(12, 2, hex_rgba("#FFFDE0")); cv7.set(13, 3, hex_rgba("#FFE57F")); cv7.set(12, 3, hex_rgba("#FFE57F")); cv7.set(12, 4, hex_rgba("#FFE57F")); cv7.set(11, 5, hex_rgba("#FFE57F"))
    _auto_outline(cv7, hex_rgba("#24110D"))
    sheet.alpha_composite(cv7.img, (112, 0))

    # 8: steam_pitcher（蒸汽拉花小铜壶）
    cv8 = PixelCanvas(16, 16)
    # 左上鹰嘴与奶泡点
    cv8.set(2, 6, hex_rgba("#FFFDF6")); cv8.set(3, 6, hex_rgba("#FFF4BA"))
    cv8.set(3, 7, hex_rgba("#F2B86B"))
    # 锥形铜壶身（x=4..9，留出右侧 x=10 透明孔位形成清晰镂空 C 形耳柄）
    _fill_rect(cv8, 5, 5, 4, 1, hex_rgba("#FFFDF6"))
    _fill_rect(cv8, 4, 6, 6, 7, hex_rgba("#D48B3B"))
    _fill_rect(cv8, 5, 6, 1, 6, hex_rgba("#FFF4BA"))
    _fill_rect(cv8, 8, 7, 1, 5, hex_rgba("#A66224"))
    _fill_rect(cv8, 9, 7, 1, 5, hex_rgba("#6E3B16"))
    _fill_rect(cv8, 4, 12, 6, 1, hex_rgba("#F2B86B"))
    cv8.set(7, 9, hex_rgba("#4A2411")); cv8.set(7, 10, hex_rgba("#4A2411"))
    # 镂空右侧 C 形小耳柄（x=11 显式留空！）
    _fill_rect(cv8, 10, 6, 3, 1, hex_rgba("#F2B86B"))
    _fill_rect(cv8, 10, 11, 3, 1, hex_rgba("#A66224"))
    _fill_rect(cv8, 12, 7, 1, 4, hex_rgba("#D48B3B"))
    cv8.set(12, 7, hex_rgba("#FFF4BA"))
    cv8.set(12, 10, hex_rgba("#6E3B16"))
    _auto_outline(cv8, hex_rgba("#26130C"))
    # 轮廓外柔白微蒸汽
    cv8.set(2, 4, (255, 253, 246, 228))
    cv8.set(3, 3, (240, 231, 216, 195))
    cv8.set(7, 3, (255, 253, 246, 228))
    cv8.set(8, 2, (240, 231, 216, 185))
    sheet.alpha_composite(cv8.img, (128, 0))

    # 9: five_crown_cup（五冠喵星杯）
    cv9 = PixelCanvas(16, 16)
    # 迷你五尖冠 + 五颗 Boss 主题彩宝石像素
    _fill_rect(cv9, 4, 3, 8, 2, hex_rgba("#FFE066"))
    cv9.set(4, 2, hex_rgba("#FFFAD0")); cv9.set(7, 2, hex_rgba("#FFFAD0")); cv9.set(8, 2, hex_rgba("#FFFAD0")); cv9.set(11, 2, hex_rgba("#FFFAD0"))
    cv9.set(4, 4, hex_rgba("#FF8B2E"))
    cv9.set(6, 4, hex_rgba("#6CE5FF"))
    cv9.set(7, 3, hex_rgba("#FFF5B8")); cv9.set(8, 4, hex_rgba("#E8A85C"))
    cv9.set(9, 4, hex_rgba("#FF6B4A"))
    cv9.set(11, 4, hex_rgba("#8CF2FF"))
    # 对称双曲耳柄 + 金杯肚
    cv9.set(2, 6, hex_rgba("#FFFAD0")); cv9.set(2, 7, hex_rgba("#FFE066")); cv9.set(3, 8, hex_rgba("#B0731A"))
    cv9.set(13, 6, hex_rgba("#FFFAD0")); cv9.set(13, 7, hex_rgba("#FFE066")); cv9.set(12, 8, hex_rgba("#B0731A"))
    _fill_rect(cv9, 4, 5, 8, 5, hex_rgba("#E5A830"))
    _fill_rect(cv9, 5, 5, 1, 4, hex_rgba("#FFFAD0"))
    _fill_rect(cv9, 4, 5, 4, 1, hex_rgba("#FFE066"))
    _fill_rect(cv9, 10, 6, 2, 4, hex_rgba("#724510"))
    _fill_rect(cv9, 5, 9, 6, 1, hex_rgba("#B0731A"))
    cv9.set(7, 7, hex_rgba("#FF9BB4")); cv9.set(8, 7, hex_rgba("#FFD9E4"))
    # 杯茎 + 深胡桃底座与黄铜铭牌
    _fill_rect(cv9, 7, 10, 2, 2, hex_rgba("#FFE066"))
    _fill_rect(cv9, 4, 12, 8, 2, hex_rgba("#3D251E"))
    _fill_rect(cv9, 6, 12, 4, 1, hex_rgba("#FFE066"))
    _auto_outline(cv9, hex_rgba("#29160A"))
    sheet.alpha_composite(cv9.img, (144, 0))

    # 10: yuzu_onsen_bucket（金柚温泉木桶）
    cv10 = PixelCanvas(16, 16)
    _fill_rect(cv10, 3, 7, 10, 6, hex_rgba("#B57E46"))
    _fill_rect(cv10, 3, 7, 3, 6, hex_rgba("#D8A66E"))
    _fill_rect(cv10, 11, 7, 2, 6, hex_rgba("#6E4523"))
    _fill_rect(cv10, 3, 8, 10, 1, hex_rgba("#E0A842"))
    _fill_rect(cv10, 3, 11, 10, 1, hex_rgba("#B57E28"))
    cv10.set(5, 8, hex_rgba("#FFF5C2")); cv10.set(10, 8, hex_rgba("#FFF5C2"))
    # 碧青汤面 + 金柚与小手巾
    _fill_rect(cv10, 4, 6, 8, 2, hex_rgba("#52CEDE"))
    cv10.fill_rect(6, 4, 3, 3, hex_rgba("#FFE054"))
    cv10.set(6, 4, hex_rgba("#FFFAD0")); cv10.set(8, 6, hex_rgba("#D68E1C"))
    cv10.set(8, 3, hex_rgba("#76D162"))
    _fill_rect(cv10, 11, 6, 2, 4, hex_rgba("#FFF8F0"))
    cv10.set(11, 7, hex_rgba("#FF94A8")); cv10.set(12, 7, hex_rgba("#FF94A8"))
    _auto_outline(cv10, hex_rgba("#2B1A10"))
    # 轮廓外柔雾白汽
    cv10.set(4, 3, (255, 255, 255, 220))
    cv10.set(10, 2, (224, 248, 255, 195))
    sheet.alpha_composite(cv10.img, (160, 0))

    # 11: legend_paw_bell（传说节拍金铃 · 优雅收腰钟形与宽翼蝴蝶结）
    cv11 = PixelCanvas(16, 16)
    # 左右宽翼靛蓝蝴蝶结
    _fill_rect(cv11, 4, 2, 3, 3, hex_rgba("#5A75D6"))
    _fill_rect(cv11, 9, 2, 3, 3, hex_rgba("#5A75D6"))
    cv11.set(4, 2, hex_rgba("#829BFF")); cv11.set(11, 2, hex_rgba("#829BFF"))
    _fill_rect(cv11, 7, 2, 2, 3, hex_rgba("#FF7AA8"))
    cv11.set(7, 2, hex_rgba("#FFD6E6"))
    # 收腰钟形鎏金铃铛体
    _fill_rect(cv11, 5, 5, 6, 1, hex_rgba("#FFE266"))
    _fill_rect(cv11, 4, 6, 8, 3, hex_rgba("#E8A42E"))
    _fill_rect(cv11, 3, 9, 10, 2, hex_rgba("#FFE266"))
    _fill_rect(cv11, 2, 11, 12, 1, hex_rgba("#FFE266"))
    _fill_rect(cv11, 5, 5, 1, 6, hex_rgba("#FFFCD6"))
    _fill_rect(cv11, 10, 6, 2, 3, hex_rgba("#A86614"))
    _fill_rect(cv11, 11, 9, 2, 2, hex_rgba("#A86614"))
    cv11.set(7, 8, hex_rgba("#FF82B0")); cv11.set(8, 8, hex_rgba("#FFD6E6"))
    cv11.set(7, 12, hex_rgba("#FFF5B8")); cv11.set(8, 12, hex_rgba("#B06E18"))
    _auto_outline(cv11, hex_rgba("#2B160C"))
    cv11.set(1, 7, (124, 238, 255, 225))
    cv11.set(14, 7, (255, 148, 198, 225))
    sheet.alpha_composite(cv11.img, (176, 0))

    # 12: tour_compass（六界巡礼罗盘 · 迷你版）
    cv12 = PixelCanvas(16, 16)
    _fill_rect(cv12, 6, 1, 4, 2, hex_rgba("#FFE580"))
    cv12.set(7, 1, hex_rgba("#1A2630"))
    cv12.set(8, 1, hex_rgba("#1A2630"))
    cv12.fill_ellipse(7.5, 8.6, 5.1, 5.1, lambda x, y, nx, ny: (
        hex_rgba("#FFF5B8") if nx * nx + ny * ny > 0.70 and ny < 0
        else (hex_rgba("#B87A1E") if nx * nx + ny * ny > 0.70 else hex_rgba("#1A2B4D"))
    ))
    cv12.set(7, 5, hex_rgba("#FFE066"))
    cv12.set(11, 7, hex_rgba("#FF8FA3"))
    cv12.set(11, 10, hex_rgba("#75E68B"))
    cv12.set(7, 12, hex_rgba("#68E2F2"))
    cv12.set(4, 10, hex_rgba("#E8A65C"))
    cv12.set(4, 7, hex_rgba("#7FB8FF"))
    cv12.set(9, 7, hex_rgba("#FFFFFF"))
    cv12.set(8, 8, hex_rgba("#AEEBFF"))
    cv12.set(7, 9, hex_rgba("#FF8566"))
    cv12.set(6, 10, hex_rgba("#C94330"))
    _auto_outline(cv12, hex_rgba("#211612"))
    sheet.alpha_composite(cv12.img, (192, 0))

    # 13: double_egg_capsule（双倍幸运扭蛋 · 迷你版）
    cv13 = PixelCanvas(16, 16)
    cv13.fill_ellipse(7.5, 8.5, 5.0, 5.0, lambda x, y, nx, ny: (
        hex_rgba("#E6F9FF") if y < 8 and nx < -0.15
        else (hex_rgba("#99D9ED") if y < 8 else (hex_rgba("#DCA8FF") if nx < -0.15 else (hex_rgba("#522280") if nx > 0.35 else hex_rgba("#8E42CC"))))
    ))
    cv13.set(6, 6, hex_rgba("#FFE066"))
    cv13.set(9, 6, hex_rgba("#7FF58F"))
    _fill_rect(cv13, 3, 8, 10, 1, hex_rgba("#FFE580"))
    cv13.set(3, 8, hex_rgba("#FFFFFF"))
    cv13.set(12, 8, hex_rgba("#B5741A"))
    cv13.set(7, 11, hex_rgba("#FFE580"))
    cv13.set(8, 11, hex_rgba("#FFFFFF"))
    _auto_outline(cv13, hex_rgba("#221030"))
    cv13.set(13, 3, (255, 240, 128, 240))
    cv13.set(14, 4, (255, 255, 255, 235))
    sheet.alpha_composite(cv13.img, (208, 0))

    return sheet


# -------------------- 生成与预览输出 --------------------

def make_preview(out_path: str, assets_dir: str) -> None:
    """将所有精灵表按 3x 最近邻放大拼成一张检查图，方便人工目检像素细节。"""
    scale = 3
    haru = Image.open(os.path.join(assets_dir, "haru_sheet.png"))
    chuyi = Image.open(os.path.join(assets_dir, "chuyi_sheet.png"))
    hp = Image.open(os.path.join(assets_dir, "haru_portrait.png"))
    cp = Image.open(os.path.join(assets_dir, "chuyi_portrait.png"))
    mouse = Image.open(os.path.join(assets_dir, "mouse_sheet.png"))
    yarn = Image.open(os.path.join(assets_dir, "yarn_sheet.png"))
    robo = Image.open(os.path.join(assets_dir, "robovac_sheet.png"))
    boss_robo = Image.open(os.path.join(assets_dir, "boss_robovac_sheet.png"))
    boss_icon = Image.open(os.path.join(assets_dir, "boss_icon.png"))
    boss_golem = Image.open(os.path.join(assets_dir, "boss_vacuum_golem_sheet.png"))
    boss_golem_icon = Image.open(os.path.join(assets_dir, "boss_golem_icon.png"))
    boss_hound = Image.open(os.path.join(assets_dir, "boss_mecha_hound_sheet.png"))
    boss_hound_icon = Image.open(os.path.join(assets_dir, "boss_hound_icon.png"))
    boss_nighthawk = Image.open(os.path.join(assets_dir, "boss_nighthawk_sheet.png"))
    boss_nighthawk_icon = Image.open(os.path.join(assets_dir, "boss_nighthawk_icon.png"))
    elite_mouse = Image.open(os.path.join(assets_dir, "elite_mouse_sheet.png"))
    elite_yarn = Image.open(os.path.join(assets_dir, "elite_yarn_sheet.png"))
    elite_crown = Image.open(os.path.join(assets_dir, "elite_crown.png"))
    props = Image.open(os.path.join(assets_dir, "props_sheet.png"))
    items = Image.open(os.path.join(assets_dir, "items_sheet.png"))
    upgrades = Image.open(os.path.join(assets_dir, "upgrades_sheet.png"))
    duo = Image.open(os.path.join(assets_dir, "duo_emblem.png"))
    ach = Image.open(os.path.join(assets_dir, "achievements_sheet.png"))
    nests = Image.open(os.path.join(assets_dir, "nest_decor_sheet.png"))
    touch = Image.open(os.path.join(assets_dir, "touch_icons_sheet.png"))
    modes = Image.open(os.path.join(assets_dir, "mode_icons_sheet.png"))
    dummy = Image.open(os.path.join(assets_dir, "training_dummy_sheet.png"))
    tactics = Image.open(os.path.join(assets_dir, "companion_tactics_sheet.png"))
    accessories = Image.open(os.path.join(assets_dir, "accessories_sheet.png"))
    acc_portraits = Image.open(os.path.join(assets_dir, "accessories_portrait_sheet.png"))
    affixes = Image.open(os.path.join(assets_dir, "affixes_sheet.png"))
    events = Image.open(os.path.join(assets_dir, "events_sheet.png"))

    canvas = Image.new("RGBA", (1920, 3180), hex_rgba("#2B303A"))
    def paste_s(img: Image.Image, x: int, y: int, s: int = scale) -> None:
        up = img.resize((img.width * s, img.height * s), Image.Resampling.NEAREST)
        canvas.alpha_composite(up, (x, y))

    paste_s(haru, 16, 16, 3)
    paste_s(chuyi, 910, 16, 3)
    paste_s(hp, 16, 1050, 4)
    paste_s(cp, 300, 1050, 4)
    paste_s(mouse, 590, 1060, 3)
    paste_s(yarn, 590, 1150, 3)
    paste_s(robo, 590, 1250, 3)
    paste_s(elite_mouse, 590, 1375, 3)
    paste_s(elite_yarn, 590, 1475, 3)
    paste_s(elite_crown, 1010, 1405, 4)
    paste_s(props, 1080, 1060, 3)
    paste_s(items, 1080, 1240, 4)
    paste_s(upgrades, 1080, 1320, 4)
    paste_s(duo, 1600, 1240, 4)
    paste_s(boss_robo, 16, 1600, 3)
    paste_s(boss_icon, 1220, 1640, 4)
    paste_s(boss_golem, 16, 1840, 3)
    paste_s(boss_golem_icon, 1220, 1880, 4)
    paste_s(boss_hound, 16, 2080, 3)
    paste_s(boss_hound_icon, 1220, 2120, 4)
    paste_s(boss_nighthawk, 16, 2320, 3)
    paste_s(boss_nighthawk_icon, 1220, 2360, 4)
    paste_s(ach, 16, 2540, 3)
    paste_s(nests, 1080, 2540, 4)
    paste_s(touch, 16, 2660, 4)
    paste_s(modes, 380, 2660, 4)
    paste_s(dummy, 720, 2660, 4)
    paste_s(tactics, 1540, 2660, 4)
    paste_s(accessories, 16, 2840, 4)
    paste_s(acc_portraits, 440, 2820, 3)
    paste_s(affixes, 16, 3000, 4)
    paste_s(events, 260, 3000, 4)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path)


def build_custom_badges_sheet() -> Image.Image:
    """
    自定义挑战房专属紫晶外观纪念角标表（64×16，4 枚 16×16 图标，纯外观纪念不计入成就/罐头）：
    0: sandbox_visitor（沙盒初探）— 深曜紫底 + 悬浮紫晶八角棱星（留足内衬呼吸感）
    1: sandbox_clear（自定破局）— 深靛紫框 + 幻彩双翼破晓锐剑
    2: sandbox_four_kings（四王制霸）— 深绛紫框 + 高对比鎏金四尖王者冠（嵌四大 Boss 四色微宝石）
    3: sandbox_affix_master（三咒沙盒）— 黑紫绯框 + 烈橙/星青交叉双刃与紫金王印
    """
    sheet = Image.new("RGBA", (64, 16), (0, 0, 0, 0))

    def draw_badge_bg(cv: PixelCanvas, fill: str, rim_hi: str, rim_md: str, outline: str) -> None:
        fc = hex_rgba(fill)
        rh = hex_rgba(rim_hi)
        rm = hex_rgba(rim_md)
        ol = hex_rgba(outline)
        for y in range(1, 15):
            for x in range(1, 15):
                if x in (1, 14) and y in (1, 14):
                    continue
                is_ol = (
                    y == 1 or y == 14 or x == 1 or x == 14
                    or (x in (2, 13) and y in (2, 13))
                )
                if is_ol:
                    cv.set(x, y, ol)
                elif y == 2 or x == 2:
                    cv.set(x, y, rh if (x + y <= 13) else rm)
                elif y == 13 or x == 13:
                    cv.set(x, y, rm)
                else:
                    cv.set(x, y, fc)

    # --- 0: 沙盒初探（悬浮紫晶菱星，四周留深紫呼吸边） ---
    cv0 = PixelCanvas(16, 16)
    draw_badge_bg(cv0, "#201330", "#8A56BF", "#4E2E73", "#11091B")
    # 细暗紫光晕衬底
    for (gx, gy) in [(7, 5), (8, 5), (5, 7), (10, 7), (5, 8), (10, 8), (7, 10), (8, 10)]:
        cv0.set(gx, gy, hex_rgba("#4A2B70"))
    # 悬浮紫晶菱星主体（x=4..11, y=4..11，不撞边框）
    gem_rows = [
        (4, 7, 8, "#F2E2FF"),
        (5, 6, 9, "#D7A6FF"),
        (6, 5, 10, "#B77BF7"),
        (7, 4, 11, "#E5C8FF"),
        (8, 4, 11, "#9553DE"),
        (9, 5, 10, "#7E3FC4"),
        (10, 6, 9, "#6530A3"),
        (11, 7, 8, "#522587"),
    ]
    for ry, x0, x1, base_col in gem_rows:
        for rx in range(x0, x1 + 1):
            if (rx, ry) in ((7, 7), (8, 7)):
                col = "#FFFFFF"
            elif (rx, ry) in ((6, 6), (7, 6)):
                col = "#F7EEFF"
            elif (rx, ry) in ((6, 7), (7, 8)):
                col = "#F0DCFF"
            elif rx <= 7 and ry <= 7:
                col = "#DFC0FF"
            elif rx >= 9 and ry >= 8:
                col = "#6832A6"
            else:
                col = base_col
            cv0.set(rx, ry, hex_rgba(col))
    # 左上/右下对角星尘微闪
    cv0.set(4, 4, hex_rgba("#F2E2FF"))
    cv0.set(11, 11, hex_rgba("#C28EFF"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # --- 1: 自定破局（深靛紫底 + 幻彩双翼破晓锐剑） ---
    cv1 = PixelCanvas(16, 16)
    draw_badge_bg(cv1, "#181833", "#987CD4", "#4A528A", "#0C0C1D")
    # 舒展双翼（左右严格对称，不贴亮框，留深色间隔衬出轮廓）
    left_wing = [
        (4, 5, "#F2E2FF"), (5, 6, "#D7A6FF"), (4, 6, "#C996FF"),
        (4, 7, "#9D76E0"), (5, 7, "#B88FF0"), (6, 7, "#8B66CC"),
        (5, 8, "#7D5CBF"),
    ]
    right_wing = [
        (11, 5, "#E2FFF8"), (10, 6, "#9CF2DF"), (11, 6, "#80E6D2"),
        (11, 7, "#58C2B5"), (10, 7, "#7AE6D4"), (9, 7, "#47A89E"),
        (10, 8, "#3B8F8A"),
    ]
    for wx, wy, wc in left_wing + right_wing:
        cv1.set(wx, wy, hex_rgba(wc))
    # 中央锐利破晓长剑（剑尖 y=4，剑柄 y=11，四周均留呼吸边）
    cv1.set(7, 4, hex_rgba("#FFFFFF"))
    cv1.set(8, 4, hex_rgba("#D8FFFF"))
    cv1.set(7, 5, hex_rgba("#F2FFFF"))
    cv1.set(8, 5, hex_rgba("#9CF2E0"))
    cv1.set(7, 6, hex_rgba("#E0FFFF"))
    cv1.set(8, 6, hex_rgba("#7CEBD4"))
    cv1.set(7, 7, hex_rgba("#FFFFFF"))
    cv1.set(8, 7, hex_rgba("#7CEBD4"))
    cv1.set(7, 8, hex_rgba("#D8FFFF"))
    cv1.set(8, 8, hex_rgba("#5BC7BA"))
    # 黄金一字护手 + 短剑柄 + 圆剑首
    cv1.fill_rect(6, 9, 4, 1, hex_rgba("#FFE58F"))
    cv1.set(5, 9, hex_rgba("#C48A2D"))
    cv1.set(10, 9, hex_rgba("#C48A2D"))
    cv1.fill_rect(7, 10, 2, 1, hex_rgba("#9C6822"))
    cv1.set(7, 11, hex_rgba("#FFE58F"))
    cv1.set(8, 11, hex_rgba("#D99B29"))
    sheet.alpha_composite(cv1.img, (16, 0))

    # --- 2: 四王制霸（暗紫金边框衬托高对比鎏金四尖王者冠 + 四大 Boss 四色微宝石） ---
    cv2 = PixelCanvas(16, 16)
    draw_badge_bg(cv2, "#291026", "#9E5C89", "#5C2A4E", "#140613")
    # 四尖金冠（x=4..11 宽幅饱满、尖峰不撞边，左侧亮右暗）
    for px, py_top in [(4, 5), (6, 4), (9, 4), (11, 5)]:
        cv2.set(px, py_top, hex_rgba("#FFFBE0"))
        cv2.set(px, py_top + 1, hex_rgba("#FFE066"))
    # 冠体黄金梯度填充（y=6..10）
    crown_body = [
        (6, 4, 11),
        (7, 4, 11),
        (8, 4, 11),
        (9, 4, 11),
        (10, 4, 11),
    ]
    for ry, x0, x1 in crown_body:
        for rx in range(x0, x1 + 1):
            if ry == 6 and rx in (5, 7, 8, 10):
                continue
            if ry == 7:
                col = "#FFE894" if rx <= 8 else "#E0A634"
            elif ry == 8:
                col = "#FFD25C" if rx <= 8 else "#C98D26"
            elif ry == 9:
                col = "#E6A832" if rx <= 7 else "#A66A19"
            else:
                col = "#FFF0A8" if rx <= 7 else "#D99B29"
            cv2.set(rx, ry, hex_rgba(col))
    # 冠翼外扩小圆角（x=3,12 仅 y=7..9 凸显冠体宽度）
    cv2.set(3, 6, hex_rgba("#FFE894"))
    cv2.set(3, 7, hex_rgba("#FFD25C"))
    cv2.set(3, 8, hex_rgba("#C98D26"))
    cv2.set(12, 6, hex_rgba("#E0A634"))
    cv2.set(12, 7, hex_rgba("#C98D26"))
    cv2.set(12, 8, hex_rgba("#9E6316"))
    # 冠底深棕绒边托座
    cv2.fill_rect(4, 11, 8, 1, hex_rgba("#7A4916"))
    cv2.fill_rect(5, 11, 6, 1, hex_rgba("#A66A19"))
    # 五颗代表五大 Boss 的璀璨微宝石：MK-V 烈橙 / G-IX 靛紫 / K-9 绯红 / O-IV 星青 / E-X 浓缩琥珀金
    cv2.set(4, 9, hex_rgba("#FF8B2E"))
    cv2.set(6, 8, hex_rgba("#B49AFF"))
    cv2.set(7, 9, hex_rgba("#E8A85C"))
    cv2.set(9, 8, hex_rgba("#FF5C6C"))
    cv2.set(11, 9, hex_rgba("#6CEEFF"))
    # 冠顶高亮闪星
    cv2.set(7, 7, hex_rgba("#FFFBE0"))
    cv2.set(8, 7, hex_rgba("#FFE58F"))
    sheet.alpha_composite(cv2.img, (32, 0))

    # --- 3: 三咒沙盒（暗绯紫底 + 烈橙/星青交叉双刃 + 紫金十字咒印） ---
    cv3 = PixelCanvas(16, 16)
    draw_badge_bg(cv3, "#230E20", "#B85C7E", "#63284A", "#120610")
    # 中心柔和紫晶咒环衬底（让双刃与中心宝石浑然一体）
    for (hx, hy) in [(7, 5), (8, 5), (6, 6), (9, 6), (6, 9), (9, 9), (7, 10), (8, 10)]:
        cv3.set(hx, hy, hex_rgba("#592A6E"))
    # 烈橙斜刃（左下 → 右上）
    orange_blade = [
        (4, 11, "#C93D28"), (5, 10, "#FF643B"), (6, 9, "#FF9A3D"),
        (7, 8, "#FFD25C"), (8, 7, "#FFE58F"), (9, 6, "#FF9A3D"),
        (10, 5, "#FF643B"), (11, 4, "#FFF2A8"),
    ]
    # 星青斜刃（右下 → 左上）
    cyan_blade = [
        (11, 11, "#1D7F9C"), (10, 10, "#3EC4E3"), (9, 9, "#73E6FF"),
        (8, 8, "#E8FFFF"), (7, 7, "#E8FFFF"), (6, 6, "#73E6FF"),
        (5, 5, "#3EC4E3"), (4, 4, "#FFFFFF"),
    ]
    for bx, by, bc in orange_blade + cyan_blade:
        cv3.set(bx, by, hex_rgba(bc))
    # 剑柄护格（清晰双剑交叉语义）
    cv3.set(4, 10, hex_rgba("#FF9A3D"))
    cv3.set(5, 11, hex_rgba("#FF643B"))
    cv3.set(11, 10, hex_rgba("#73E6FF"))
    cv3.set(10, 11, hex_rgba("#3EC4E3"))
    # 紧密相连的紫金菱形共鸣核（无孤立悬浮像素块）
    cv3.fill_rect(7, 7, 2, 2, hex_rgba("#FFFFFF"))
    cv3.set(7, 6, hex_rgba("#E0B8FF"))
    cv3.set(8, 6, hex_rgba("#C28EFF"))
    cv3.set(7, 9, hex_rgba("#B77BF7"))
    cv3.set(8, 9, hex_rgba("#9553DE"))
    cv3.set(6, 7, hex_rgba("#FFE58F"))
    cv3.set(9, 7, hex_rgba("#D7A6FF"))
    cv3.set(6, 8, hex_rgba("#D7A6FF"))
    cv3.set(9, 8, hex_rgba("#A46EE0"))
    sheet.alpha_composite(cv3.img, (48, 0))

    return sheet


def build_micro_icons_sheet() -> Image.Image:
    """
    限时微挑战专属图标表（32×16，2 枚 16×16 图标）：
    0: boss_echo（Boss 残影速通）— 深曜青紫底 + 发光电青/银霜残影沙漏
    1: daily_bounty（每日精英悬赏）— 深绯棕底 + 暖金羊皮悬赏令绯红十字星靶
    """
    sheet = Image.new("RGBA", (32, 16), (0, 0, 0, 0))

    def draw_frame(cv: PixelCanvas, fill: str, rim_hi: str, rim_md: str, outline: str) -> None:
        fc = hex_rgba(fill)
        rh = hex_rgba(rim_hi)
        rm = hex_rgba(rim_md)
        ol = hex_rgba(outline)
        for y in range(1, 15):
            for x in range(1, 15):
                if x in (1, 14) and y in (1, 14):
                    continue
                is_ol = (
                    y == 1 or y == 14 or x == 1 or x == 14
                    or (x in (2, 13) and y in (2, 13))
                )
                if is_ol:
                    cv.set(x, y, ol)
                elif y == 2 or x == 2:
                    cv.set(x, y, rh if (x + y <= 13) else rm)
                elif y == 13 or x == 13:
                    cv.set(x, y, rm)
                else:
                    cv.set(x, y, fc)

    # --- 0: Boss 残影速通（发光电青/银霜残影沙漏） ---
    cv0 = PixelCanvas(16, 16)
    draw_frame(cv0, "#121026", "#7CEEFF", "#3E5FA8", "#0A0918")
    # 两侧对称残影微光（表达疾速残影）
    for (gx, gy, gc) in [
        (3, 5, "#285B8A"), (3, 6, "#2D719E"), (3, 9, "#285B8A"), (3, 10, "#21466E"),
        (12, 5, "#3E4794"), (12, 6, "#4A56A8"), (12, 9, "#3E4794"), (12, 10, "#2B346E"),
    ]:
        cv0.set(gx, gy, hex_rgba(gc))
    # 上下黄铜帽托（与边框保留清晰冷暖对比）
    cv0.fill_rect(4, 3, 8, 1, hex_rgba("#D99E30"))
    cv0.fill_rect(5, 3, 5, 1, hex_rgba("#FFE58F"))
    cv0.fill_rect(4, 4, 8, 1, hex_rgba("#8A581B"))
    cv0.fill_rect(5, 4, 4, 1, hex_rgba("#C48A2D"))
    cv0.fill_rect(4, 11, 8, 1, hex_rgba("#A66C20"))
    cv0.fill_rect(5, 11, 5, 1, hex_rgba("#FFD25C"))
    cv0.fill_rect(4, 12, 8, 1, hex_rgba("#6E4212"))
    # 玻璃腔体高光外壁
    glass_walls = [
        (5, 5, "#9BE8F7"), (10, 5, "#3F7EA3"),
        (5, 6, "#C2F5FF"), (10, 6, "#4D94B3"),
        (6, 7, "#E8FFFF"), (9, 7, "#59B9D4"),
        (7, 8, "#FFFFFF"), (8, 8, "#7CEEFF"),
        (6, 9, "#C2F5FF"), (9, 9, "#4D94B3"),
        (5, 10, "#9BE8F7"), (10, 10, "#3F7EA3"),
    ]
    for gx, gy, gc in glass_walls:
        cv0.set(gx, gy, hex_rgba(gc))
    # 上腔：上部留深蓝空腔，下部存银霜星沙
    cv0.fill_rect(6, 5, 4, 1, hex_rgba("#1A2040"))
    cv0.set(6, 5, hex_rgba("#2B3D6B"))
    cv0.fill_rect(6, 6, 4, 1, hex_rgba("#E0F8FF"))
    cv0.set(9, 6, hex_rgba("#8CEBFF"))
    cv0.set(7, 7, hex_rgba("#FFFFFF"))
    cv0.set(8, 7, hex_rgba("#7CEEFF"))
    # 下腔细流与堆叠电青残影沙
    cv0.set(7, 9, hex_rgba("#D8FFFF"))
    cv0.set(8, 9, hex_rgba("#5AD2F0"))
    cv0.fill_rect(6, 10, 4, 1, hex_rgba("#64E3FF"))
    cv0.set(7, 10, hex_rgba("#E8FFFF"))
    cv0.set(8, 10, hex_rgba("#B5F7FF"))
    cv0.set(9, 10, hex_rgba("#3EB7D9"))
    sheet.alpha_composite(cv0.img, (0, 0))

    # --- 1: 每日精英悬赏（对称绯红十字星靶悬赏印） ---
    cv1 = PixelCanvas(16, 16)
    draw_frame(cv1, "#2A1214", "#F2A265", "#9C3B2B", "#140708")
    # 中心暖金悬赏圆靶底（严格四向对称：完整绯红圆环 + 奶油底面 + 红心白星）
    for y in range(4, 12):
        for x in range(4, 12):
            dist2 = (x - 7.5) ** 2 + (y - 7.5) ** 2
            if dist2 <= 14.5:
                if dist2 >= 9.0:
                    cv1.set(x, y, hex_rgba("#FF6E57" if (x <= 7 and y <= 7) else "#D94236"))
                elif dist2 >= 3.0:
                    cv1.set(x, y, hex_rgba("#FCE4B6"))
                else:
                    cv1.set(x, y, hex_rgba("#D94236"))
    # 四向锋利金色准星尖标（严格止于圆环外缘，保持圆环完整不碎）
    cv1.set(7, 3, hex_rgba("#FFE58F"))
    cv1.set(8, 3, hex_rgba("#F0B941"))
    cv1.set(7, 12, hex_rgba("#F0B941"))
    cv1.set(8, 12, hex_rgba("#B87A1D"))
    cv1.set(3, 7, hex_rgba("#FFE58F"))
    cv1.set(3, 8, hex_rgba("#F0B941"))
    cv1.set(12, 7, hex_rgba("#F0B941"))
    cv1.set(12, 8, hex_rgba("#B87A1D"))
    # 中心炙白金十字靶心
    cv1.fill_rect(7, 7, 2, 2, hex_rgba("#FFF5D1"))
    cv1.set(7, 7, hex_rgba("#FFFFFF"))
    cv1.set(8, 8, hex_rgba("#FFE066"))
    sheet.alpha_composite(cv1.img, (16, 0))

    return sheet


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "public", "assets", "sprites")
    os.makedirs(out_dir, exist_ok=True)

    assets = {
        "haru_sheet.png": build_cat_sheet(draw_haru_frame),
        "chuyi_sheet.png": build_cat_sheet(draw_chuyi_frame),
        "haru_portrait.png": build_haru_portrait(),
        "chuyi_portrait.png": build_chuyi_portrait(),
        "mouse_sheet.png": build_mouse_sheet(),
        "yarn_sheet.png": build_yarn_sheet(),
        "robovac_sheet.png": build_robovac_sheet(),
        "boss_robovac_sheet.png": build_boss_robovac_sheet(),
        "boss_icon.png": build_boss_icon(),
        "boss_vacuum_golem_sheet.png": build_boss_vacuum_golem_sheet(),
        "boss_golem_icon.png": build_boss_golem_icon(),
        "boss_mecha_hound_sheet.png": build_boss_mecha_hound_sheet(),
        "boss_hound_icon.png": build_boss_hound_icon(),
        "boss_nighthawk_sheet.png": build_boss_nighthawk_sheet(),
        "boss_nighthawk_icon.png": build_boss_nighthawk_icon(),
        "boss_espresso_titan_sheet.png": build_boss_espresso_titan_sheet(),
        "boss_espresso_icon.png": build_boss_espresso_icon(),
        "boss_onsen_tanuki_sheet.png": build_boss_onsen_tanuki_sheet(),
        "boss_onsen_icon.png": build_boss_onsen_icon(),
        "elite_mouse_sheet.png": build_elite_mouse_sheet(),
        "elite_yarn_sheet.png": build_elite_yarn_sheet(),
        "elite_crown.png": build_elite_crown(),
        "props_sheet.png": build_props_sheet(),
        "items_sheet.png": build_items_sheet(),
        "upgrades_sheet.png": build_upgrades_sheet(),
        "duo_emblem.png": build_duo_emblem(),
        "achievements_sheet.png": build_achievements_sheet(),
        "nest_decor_sheet.png": build_nest_decor_sheet(),
        "touch_icons_sheet.png": build_touch_icons_sheet(),
        "mode_icons_sheet.png": build_mode_icons_sheet(),
        "training_dummy_sheet.png": build_training_dummy_sheet(),
        "companion_tactics_sheet.png": build_companion_tactics_sheet(),
        "accessories_sheet.png": build_accessories_sheet(),
        "accessories_portrait_sheet.png": build_accessories_portrait_sheet(),
        "affixes_sheet.png": build_affixes_sheet(),
        "events_sheet.png": build_events_sheet(),
        "toybox_sheet.png": build_toybox_sheet(),
        "toybox_mini_sheet.png": build_toybox_mini_sheet(),
        "custom_badges_sheet.png": build_custom_badges_sheet(),
        "micro_icons_sheet.png": build_micro_icons_sheet(),
    }

    for name, img in assets.items():
        img.save(os.path.join(out_dir, name))
        print(f"[sprites] generated {name} ({img.width}x{img.height})")

    if len(sys.argv) >= 3 and sys.argv[1] == "--preview":
        make_preview(sys.argv[2], out_dir)
        print(f"[sprites] preview saved to {sys.argv[2]}")


if __name__ == "__main__":
    main()
