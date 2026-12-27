"""Render Q2 sequence 10 from the reconstructed position of track 5."""

import math
import subprocess
import sys

import moderngl as gl
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from pov import (
    EYE,
    FPS,
    H,
    N,
    W,
    block,
    ctx,
    disc,
    draw,
    facing,
    free,
    full,
    hands,
    owners,
    p,
    pitch,
    pose,
    prog,
    result,
    rgb,
    right,
    roles,
    sky,
    soft,
    speed,
    stadium,
    stride,
    target,
    upload,
    v,
    windows,
    yaw,
)

up = np.array([0.0, 0.0, 1.0])
navy = rgb("132942")
white = rgb("f6f6ef")
jerseys = [rgb("ff652d"), rgb("32bcff")]
skins = list(map(rgb, ["91553f", "e9ac7d", "be7850", "713d2c", "ffcca4"]))


def stick(a, b, r, c, end=None):
    shapes.append((*a, *b, *c, r, r if end is None else end))


def athlete(n, i):
    origin = np.r_[p[n, i], 0.0]
    f = np.r_[facing[n, i], 0.0]
    rt = np.r_[right[n, i], 0.0]
    s = speed[n, i]
    run = min(1, s / 4.0)
    phase = stride[n, i]
    skin = skins[(i * 3) % 5]
    color = jerseys[roles[i]]
    mark = not roles[i] and np.linalg.norm(disc[n, :2] - p[n, i]) < 3.2
    h = 0.935 + 0.042 * math.cos(phase * 2) * run - 0.105 * mark
    hip = origin + up * h
    chest = hip + up * 0.48 + f * (0.03 + 0.10 * run + 0.08 * mark)
    head = chest + up * 0.255 + f * 0.045
    stick(hip, hip + 0.09 * up, 0.167, navy, 0.159)
    stick(hip + 0.115 * up, chest, 0.16, color, 0.193)
    stick(chest, chest + 0.18 * up, 0.081, skin)
    stick(head - up * 0.04, head + up * 0.067, 0.111, skin)
    stick(head + 0.066 * up - f * 0.013, head + 0.112 * up - f * 0.016, 0.122, navy)
    stick(head + f * 0.099, head + f * 0.116, 0.029, skin)
    stick(
        head + f * 0.094 + up * 0.022 - rt * 0.076,
        head + f * 0.094 + up * 0.022 + rt * 0.076,
        0.018,
        navy,
    )
    # Direction of travel can differ from gaze during a defensive shuffle.
    travel = np.r_[v[n, i] / max(0.4, s), 0.0]
    for sign in (-1, 1):
        q = phase + (math.pi if sign == 1 else 0)
        side = rt * sign
        joint = hip + 0.103 * side
        foot = (
            origin + side * (0.136 + 0.16 * mark) + travel * (0.46 * run * math.sin(q))
        )
        foot += up * (0.104 + run * 0.34 * max(0, -math.cos(q)) ** 1.6)
        bend = (joint + foot) * 0.5 + f * (
            0.09 + 0.095 * mark + 0.175 * run * max(0, -math.cos(q))
        )
        stick(joint, bend, 0.108, skin, 0.073)
        stick(joint, joint * 0.36 + bend * 0.64, 0.121, navy, 0.116)
        stick(bend, foot, 0.077, skin, 0.047)
        stick(foot, foot * 0.54 + bend * 0.46, 0.055, white, 0.064)
        stick(
            foot - 0.038 * up - 0.045 * f,
            foot - 0.04 * up + 0.15 * f,
            0.071,
            navy if i % 3 else white,
        )
        shoulder = chest + 0.182 * side
        elbow = shoulder + 0.083 * side - up * 0.282 - f * 0.187 * math.sin(q) * run
        hand = (
            elbow
            + f * (0.124 + 0.114 * run)
            - up * (0.217 * (1 - run) + 0.115 * math.sin(q) * run)
        )
        if mark:
            hand = (
                shoulder
                + side * 0.52
                + f * 0.144
                - up * (0.06 + sign * 0.19 * math.sin(n * 0.085))
            )
            elbow = (shoulder + hand) * 0.5 - up * 0.11
        if sign == 1 and (pose[n, i] > 0.01 or (owners[n] == i and not free[n])):
            hand = hands[n, i] - 0.114 * f
            elbow = (
                (shoulder + hand) * 0.5 - up * (0.21 - 0.16 * pose[n, i]) + side * 0.08
            )
        stick(shoulder, elbow, 0.073, skin, 0.061)
        stick(shoulder, shoulder * 0.48 + elbow * 0.52, 0.096, color, 0.09)
        stick(
            shoulder * 0.45 + elbow * 0.55,
            shoulder * 0.38 + elbow * 0.62,
            0.092,
            white,
            0.088,
        )
        stick(elbow, hand, 0.062, skin, 0.038)
        stick(hand, hand + 0.048 * (hand - elbow) / 0.25, 0.051, skin)
    axis = hip + 0.115 * up - chest
    axis /= np.linalg.norm(axis)
    digits = [
        "abcdef",
        "bc",
        "abdeg",
        "abcdg",
        "bcfg",
        "acdfg",
        "acdefg",
        "abc",
        "abcdefg",
        "abcdfg",
    ]
    for sign in [-1, 1]:
        normal = np.cross(rt, axis) * sign
        across = -sign * rt
        label = str(i + 1)
        for j, digit in enumerate(label):
            offset = (j - len(label) / 2) * 0.09 + 0.01

            def vertex(x, y, offset=offset, normal=normal, across=across):
                lateral = offset + x * 0.068
                depth = 0.193 - 0.006 * y - lateral * lateral / 0.36
                return (
                    chest
                    + normal * depth
                    + across * lateral
                    + axis * (0.02 + y * 0.065)
                )

            for name, segment in zip(
                "abcdefg",
                [
                    (0, 0, 1, 0),
                    (1, 0, 1, 1),
                    (1, 1, 1, 2),
                    (0, 2, 1, 2),
                    (0, 1, 0, 2),
                    (0, 0, 0, 1),
                    (0, 1, 1, 1),
                ],
            ):
                if name in digits[int(digit)]:
                    stick(vertex(*segment[:2]), vertex(*segment[2:]), 0.009, white)


def render(n):
    global shapes
    shapes = []
    for i in range(14):
        if i != EYE:
            athlete(n, i)
    d = disc[n]
    stick(d - up * 0.012, d + up * 0.009, 0.139, rgb("ffef19"))
    stick(d + up * 0.011, d + up * 0.014, 0.118, white)
    upload(soft, shapes)
    a, b = yaw[n], pitch[n]
    front = np.array(
        [math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)]
    )
    side = np.array([math.sin(a), -math.cos(a), 0])
    M = np.array([side, np.cross(side, front), front])
    eye = np.r_[
        p[n, EYE],
        1.67 + 0.019 * math.sin(stride[n, EYE] * 2) * min(1, speed[n, EYE] / 3),
    ]
    focal = 0.934
    # A 30 cm near plane keeps intersecting camera and player tracks out of the lens.
    proj = np.array(
        [
            [focal, 0, 0, 0],
            [0, focal * W / H, 0, 0],
            [0, 0, 1.002, -0.6006],
            [0, 0, 1, 0],
        ]
    )
    view = np.eye(4)
    view[:3, :3] = M
    view[:3, 3] = -M @ eye
    target.use()
    ctx.clear()
    ctx.disable(gl.DEPTH_TEST)
    sky["eye"].value = tuple(eye)
    sky["rays"].write(
        (np.diag([1 / focal, H / W / focal, 1]) @ M).astype("f4").tobytes()
    )
    full.render(vertices=3)
    prog["vp"].write((proj @ view).T.astype("f4").tobytes())
    prog["shadow"].value = True
    draw(soft, len(shapes))
    prog["shadow"].value = False
    ctx.enable(gl.DEPTH_TEST)
    draw(block, len(stadium))
    draw(soft, len(shapes))
    ctx.copy_framebuffer(result, target)
    frame = Image.frombytes("RGB", (W, H), result.read(components=3))
    frame = frame.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    hud(frame, n)
    return frame


def font(name, size):
    return ImageFont.truetype("C:/Windows/Fonts/" + name + ".ttf", size)


bold = font("segoeuib", 18)
small = font("segoeui", 16)
timer = font("consolab", 22)


def hud(im, n):
    g = ImageDraw.Draw(im, "RGBA")
    bg = (6, 22, 37, 213)
    g.rounded_rectangle((28, 24, 450, 92), 9, bg)
    g.rounded_rectangle((42, 40, 49, 77), 3, "#ff8950")
    g.text((62, 32), "DEFENDER  05   /   EYE-LEVEL REPLAY", font=bold)
    g.text(
        (62, 58),
        "Oakland vs Salt Lake    ·    Q2    /    Sequence 10",
        font=small,
        fill="#c8dbe5",
    )
    g.rounded_rectangle((1115, 24, 1252, 65), 8, bg)
    g.text((1184, 45), "00:%05.2f" % (n / FPS), font=timer, anchor="mm")
    g.rounded_rectangle((28, 627, 1252, 691), 9, bg)
    g.text(
        (46, 640),
        "UFATrack    /    Reconstructed gaze, motion and throws",
        font=small,
        fill="#deebf2",
    )
    g.text(
        (1234, 640),
        "PASS  %02d  /  10" % sum(n >= a for a, b, i, j in windows),
        font=bold,
        anchor="ra",
        fill="#fff59d",
    )
    g.line((47, 674, 1233, 674), fill="#607180", width=3)
    x = lambda k: 47 + 1186 * k / (N - 1)
    g.line((47, 674, x(n), 674), fill="#a6ebd5", width=3)
    for a, b, i, j in windows:
        g.line((x(a), 674, x(b), 674), fill="#ffe36e", width=5)
    g.ellipse((x(n) - 5, 669, x(n) + 5, 679), fill="white")


if __name__ == "__main__":
    if "--preview" in sys.argv:
        for n in [9, 184, 320, 570, 602, 883]:
            render(n).save(f"preview{n}.png")
    else:
        cmd = [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{W}x{H}",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "17",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "Defender-05.mp4",
        ]
        with subprocess.Popen(cmd, stdin=subprocess.PIPE) as enc:
            for n in range(N):
                enc.stdin.write(render(n).tobytes())
            enc.stdin.close()
            if enc.wait():
                raise RuntimeError("Video encoding failed")
