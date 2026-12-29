"""Replay one Ultimate cut through the published controller's Raylib input."""

import json
import math
import os
import subprocess
from pathlib import Path

import gdb

ROOT = Path(__file__).resolve().parent
HZ = 60
# Raylib 5.5 automation event types in rcore.c
BUTTON_UP, BUTTON_DOWN, MOUSE_XY, CONNECT, AXIS = 5, 6, 7, 9, 13


def gamepad(stick, tick, learned):
    # The "learned motion matching" checkbox is at (1000, 340), 20 x 20.
    events = []
    if learned and tick < 2:
        events += [
            (MOUSE_XY, 1010, 350, 0),
            (BUTTON_DOWN if tick == 0 else BUTTON_UP, 0, 0, 0),
        ]
    events += [
        (CONNECT, 0, 0, 0),
        (AXIS, 0, 0, round(32768 * stick.real)),
        (AXIS, 0, 1, round(32768 * stick.imag)),
    ]
    for event, player, axis, value in events:
        gdb.execute(
            f"call (void)PlayAutomationEvent((AutomationEvent){{0,{event},{{{player},{axis},{value},0}}}})",
            to_string=True,
        )


def runner():
    def position(name):
        v = gdb.parse_and_eval(name)
        return [float(v[c]) for c in "xyz"]

    def feet(name):
        return [bool(gdb.parse_and_eval(f"{name}.data[{i}]")) for i in (0, 1)]

    if float(gdb.parse_and_eval("camera_azimuth").referenced_value()) != 0:
        raise ValueError("Unexpected rotation of the gamepad axes")
    locks = feet("contact_locks")
    # character.h numbers the pelvis 1, left and right toes 5 and 9.
    return {
        "hips": position("global_bone_positions.data[1]"),
        "left": position("global_bone_positions.data[5]"),
        "right": position("global_bone_positions.data[9]"),
        "proxy": position("simulation_position"),
        "command": position("desired_velocity"),
        "contact": feet("contact_states"),
        "lock": locks,
        "toes": [
            {
                "point": position(f"contact_points.data[{i}]") if locked else None,
                "blended": position(f"contact_positions.data[{i}]"),
                "input": position(f"contact_targets.data[{i}]"),
            }
            for i, locked in enumerate(locks)
        ],
        "learned": bool(gdb.parse_and_eval("lmm_enabled").referenced_value()),
    }


def advance(stick, tick, learned):
    if abs(stick) > 1.00001:
        raise ValueError("Invalid joystick magnitude")
    gamepad(stick, tick, learned)
    gdb.execute("continue", to_string=True)
    frame = runner()
    if tick >= 2 and frame["learned"] != learned:
        raise RuntimeError("Check the movement model selector")
    return frame


def turf(v):
    return complex(v[0], v[2])


def runup(entry, learned):
    history = []
    stick = 1j * math.sqrt(abs(entry) / 4)
    for step in range(HZ * 30):
        row = advance(stick, step, learned)
        history.append(row)
        if step < 1 or row["hips"][2] < 16:
            continue
        velocity = (turf(row["hips"]) - turf(history[-2]["hips"])) * HZ
        supported = any(c and lock for c, lock in zip(row["contact"], row["lock"]))
        if supported and abs(abs(entry) - abs(velocity)) <= 0.1:
            return history, velocity
    return history, None


def order(motor, position, target, pace):
    print(
        json.dumps([position.real, position.imag, *target, pace]),
        file=motor.stdin,
        flush=True,
    )
    request = json.loads(motor.stdout.readline())
    if not request["dir"]:
        return 0j
    return math.sqrt(request["speed"] / 4) * complex(
        request["dir"]["x"], request["dir"]["z"]
    )


def attempt(play, learned, motor, pace):
    (player,) = play["players"].values()
    entry = complex(*player["velocity_m_s"])
    history, velocity = runup(entry, learned)
    blocks = [
        [
            [
                float(gdb.parse_and_eval(f"obstacles_{part}.data[{i}].{c}"))
                for c in "xyz"
            ]
            for part in ("positions", "scales")
        ]
        for i in range(3)
    ]
    result = {
        "play": play,
        "learned": learned,
        "pace": pace,
        "runup": history,
        "cut": [],
        "obstacles": blocks,
    }
    if velocity is None:
        return result
    # Both frame conventions put the second coordinate towards the camera.
    axes = velocity / entry
    axes /= abs(axes)
    origin = turf(history[-1]["hips"])
    start = complex(*player["xy_m"])
    due = {
        round((d["at_s"] - play["start_s"]) * HZ): d["target_m"]
        for d in play["decisions"]
    }
    now = origin
    for tick in range(round((play["end_s"] - play["start_s"]) * HZ)):
        if tick in due:
            aim = due[tick]
        location = start + (now - origin) / axes
        stick = axes * order(
            motor, location, aim, abs(entry) if pace == "entry" else None
        )
        row = advance(stick, len(history) + tick, learned)
        row.update(aim=aim, stick=[stick.real, stick.imag])
        result["cut"].append(row)
        now = turf(row["hips"])
    return result


def replay():
    name = os.environ["ULTIMATE_CUT"]
    if name not in ("square", "cut"):
        raise ValueError("Unknown Ultimate play")
    match = os.environ["ULTIMATE_MATCHER"]
    pace = os.environ.get("ULTIMATE_PACE", "jog")
    if match not in ("learned", "database") or pace not in ("jog", "entry"):
        raise ValueError("Unknown motion matching control")
    learned = match == "learned"
    path = Path(f"{name}-{match}-{pace}.json")
    play = json.loads((ROOT / "examples" / (name + ".json")).read_text())
    # Stop just before the controller reads the left stick. Global bones
    # hold the completed, post-IK pose from the preceding rendered frame.
    gdb.execute("break controller.cpp:1499")
    gdb.execute("run")
    gdb.execute("set language c")
    if abs(float(gdb.parse_and_eval("dt").referenced_value()) * HZ - 1) > 1e-6:
        raise RuntimeError("Unexpected motion matching clock")
    with subprocess.Popen(
        [os.environ.get("ULTIMATE_NODE", "node"), "play/cut-aim.js"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as motor:
        result = attempt(play, learned, motor, pace)
        motor.stdin.close()
        if motor.wait(timeout=20) != 0:
            raise RuntimeError("Cut aim adapter stopped")
    path.write_text(json.dumps(result, allow_nan=False))
    print(path, len(result["runup"]), len(result["cut"]))


replay()
