"""Kinematic replay of UFATrack possessions and league event reconstruction."""

import argparse
import csv
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import mujoco as mj
import numpy as np
from gymnasium import spaces
from pettingzoo import ParallelEnv

ROOT = Path(__file__).parent
DATA = ROOT / "data"
DELAY = 2
HALF_FOV = 60
EVENTS_URL = (
    "https://www.backend.ufastats.com/api/v1/gameEvents?gameID=2025-06-27-OAK-SLC"
)
EVENTS_SHA256 = "07083bcd88838e2618cd24d1c3285338e1cf41e841b74110578d090aad0e9249"


def verify_events(raw):
    if hashlib.sha256(raw).hexdigest() != EVENTS_SHA256:
        raise ValueError(
            "League feed differs from the reviewed match snapshot. Check the data before updating the hash."
        )


def fetch_events():
    path = DATA / "events.json"
    if path.exists():
        verify_events(path.read_bytes())
        return
    with urlopen(EVENTS_URL, timeout=30) as response:
        raw = response.read(2_000_000)
    verify_events(raw)
    with path.open("xb") as dest:
        dest.write(raw)


def load_clip(number):
    with (DATA / f"2_{number}.csv").open() as source:
        rows = list(csv.DictReader(source))
    if len(rows) < 30 or len(rows) % 15:
        raise ValueError("Expected complete frames of 14 players and one disc")
    for i, row in enumerate(rows):
        if row["holder"] not in ("True", "False"):
            raise ValueError(f"Invalid holder flag at row {i}")
        if (int(row["frame"]), int(row["id"]), row["class"]) != (
            i // 15,
            i % 15 + 1,
            rows[i % 15]["class"],
        ):
            raise ValueError(f"Unexpected track layout at row {i}")
    roles = [r["class"] for r in rows[:15]]
    if (
        roles.count("offense") != 7
        or roles.count("defense") != 7
        or roles[-1] != "disc"
    ):
        raise ValueError("Unexpected track roles")
    xy = np.array([(float(r["x"]), float(r["y"])) for r in rows]).reshape(-1, 15, 2)
    if not np.isfinite(xy).all():
        raise ValueError("Non-finite tracking coordinates")
    flags = np.array([r["holder"] == "True" for r in rows]).reshape(-1, 15)
    if flags[:, -1].any() or (flags.sum(axis=1) > 1).any():
        raise ValueError("Invalid disc ownership")
    holders = np.where(flags.any(axis=1), flags.argmax(axis=1), -1)
    return xy, holders, [int(r == "offense") for r in roles[:14]]


def sight(xy, angles):
    """Rows are viewers. A nearer torso can occlude the centre of a target."""
    delta = xy[None, :, :] - xy[:, None, :]
    distance = np.linalg.norm(delta, axis=2)
    forward = np.stack([np.cos(angles), np.sin(angles)], axis=1)
    visible = (delta * forward[:, None]).sum(2) >= distance * np.cos(
        np.radians(HALF_FOV)
    )
    # projection[i,j,k] is the distance along i->j to player k's projection.
    projection = (
        delta @ delta.transpose(0, 2, 1) / np.maximum(distance[:, :, None], 1e-9)
    )
    perpendicular_sq = distance[:, None, :] ** 2 - projection**2
    blocked = (
        (projection > 0)
        & (projection < distance[:, :, None] - 1e-6)
        & (perpendicular_sq < 0.25**2)
    ).any(axis=2)
    return (visible & ~blocked) | np.eye(len(xy), dtype=bool)


class Replay(ParallelEnv):
    """Each player's only action is viewing direction. Recorded motion is immutable."""

    metadata = {"name": "ultimate_replay_v0", "is_parallelizable": True}

    def __init__(self, number):
        self.xy, self.holders, self.roles = load_clip(number)
        self.possible_agents = [f"p{i + 1}" for i in range(14)]
        self.action = spaces.Box(-np.pi, np.pi, (1,), dtype=np.float64)
        # Ego-relative dx, dy, visible, holding, teammate. All hidden rows are zero.
        self.obs = spaces.Box(-200, 200, (14, 5), dtype=np.float64)
        bodies = "".join(
            f'<body name="p{i}" mocap="true"><geom type="sphere" '
            f'size="{0.25 if i < 14 else 0.135}" contype="0" conaffinity="0"/></body>'
            for i in range(15)
        )
        self.model = mj.MjModel.from_xml_string(
            f"<mujoco><worldbody>{bodies}</worldbody></mujoco>"
        )
        self.world = mj.MjData(self.model)

    def observation_space(self, agent):
        return self.obs

    def action_space(self, agent):
        return self.action

    def reset(self, seed=None, options=None):
        self.agents = self.possible_agents.copy()
        self.frame = 0
        self._place()
        self.history = [self._capture(self.headings())]
        return self._observations(), {a: {} for a in self.agents}

    def _observations(self):
        # The initial capture is delivered repeatedly while the delay queue fills.
        return {a: row.copy() for a, row in self.history[0][0].items()}

    def _place(self):
        self.world.time = self.frame / 10
        self.world.mocap_pos[:, :2] = self.xy[self.frame]
        mj.mj_forward(self.model, self.world)
        self.positions = self.world.xpos[1:, :2].copy()

    def headings(self):
        # A causal estimate from the past half second. Stationary players keep their bearing.
        d = self.xy[self.frame, :14] - self.xy[max(0, self.frame - 5), :14]
        last = self.history[-1][1] if self.frame else np.zeros(14)
        return np.where(
            np.linalg.norm(d, axis=1) > 0.25, np.arctan2(d[:, 1], d[:, 0]), last
        )

    def _capture(self, angles):
        xy = self.positions[:14]
        mask = sight(xy, angles)
        obs = np.zeros((14, 14, 5))
        obs[:, :, :2] = xy[None] - xy[:, None]
        obs[:, :, 2] = 1
        obs[:, :, 3] = np.arange(14) == self.holders[self.frame]
        obs[:, :, 4] = np.equal.outer(self.roles, self.roles)
        obs[~mask] = 0
        return dict(zip(self.possible_agents, obs)), angles

    def step(self, actions):
        agents = self.agents
        if not agents:
            raise RuntimeError("Replay ended. Call reset before stepping again.")
        if set(actions) != set(agents):
            raise ValueError("Each active player needs exactly one action")
        values = np.asarray([actions[a] for a in agents], dtype=float)
        if (
            values.shape != (14, 1)
            or not np.isfinite(values).all()
            or (np.abs(values) > np.pi).any()
        ):
            raise ValueError("Each action must contain one finite heading in [-pi, pi]")
        angles = values[:, 0]
        self.frame += 1
        self._place()
        self.history.append(self._capture(angles))
        self.history = self.history[-(DELAY + 1) :]
        done = self.frame == len(self.xy) - 1
        if done:
            self.agents = []
        return (
            self._observations(),
            dict.fromkeys(agents, 0.0),
            dict.fromkeys(agents, False),
            dict.fromkeys(agents, done),
            {a: {} for a in agents},
        )


def tracked(number):
    env = Replay(number)
    obs, _ = env.reset()
    frames = []
    while True:
        masks = [int(x[:, 2] @ (1 << np.arange(14))) for x in obs.values()]
        frames.append(
            [
                env.positions.round(3).ravel().tolist(),
                int(env.holders[env.frame]),
                masks,
                np.degrees(env.history[0][1]).round(2).tolist(),
            ]
        )
        if not env.agents:
            break
        obs, *_ = env.step({a: [h] for a, h in zip(env.agents, env.headings())})
    return dict(roles=env.roles, frames=frames)


def quarters(events):
    result = [[] for _ in range(4)]
    q = 0
    for event in events:
        if event["type"] in (1, 2):
            result[q].append([])
        if event["type"] in (18, 19, 22):
            result[q][-1].append(event)
        if event["type"] in (28, 29, 30, 31):
            q += 1
    if q != 4:
        raise ValueError("Expected four complete quarters")
    return result


def match():
    raw = (DATA / "events.json").read_bytes()
    verify_events(raw)
    data = json.loads(raw)["data"]
    teams = [quarters(data[k]) for k in ("awayEvents", "homeEvents")]
    starts = [e for e in data["homeEvents"] if e["type"] in (1, 2)]
    results, score = [], [0, 0]
    for q, pair in enumerate(zip(*teams), 1):
        for i in range(max(map(len, pair))):
            start = starts[len(results)]
            side = int(start["type"] == 2)
            queues = [list(team[i]) if i < len(team) else [] for team in pair]
            throws = []
            while any(queues):
                if not queues[side]:
                    raise ValueError((q, i, side, queues))
                e = queues[side].pop(0)
                end = "turnover" if e["type"] == 22 else "receiver"
                # UFA yard coordinates run downfield along Y with X centred on zero.
                path = [e["throwerY"], e["throwerX"], e[end + "Y"], e[end + "X"]]
                throws.append(
                    [side, e["type"], e["thrower"], e.get("receiver", ""), path]
                )
                if e["type"] == 19:
                    if any(queues):
                        raise ValueError(f"Throws after score in Q{q}, start {i + 1}")
                    score[side] += 1
                if e["type"] == 22:
                    side = 1 - side
            results.append(
                dict(q=q, time=start["time"], throws=throws, score=score.copy())
            )
    if len(results) != 50 or score != [21, 25]:
        raise ValueError(
            "Point count or final score disagrees with the Oakland at Salt Lake fixture"
        )
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    flags = parser.add_mutually_exclusive_group()
    flags.add_argument(
        "--fetch",
        action="store_true",
        help="Download and verify the UFA event file if absent",
    )
    flags.add_argument(
        "--tracking-only",
        action="store_true",
        help="Build Tracking.html without the event file",
    )
    args = parser.parse_args()
    if args.fetch:
        fetch_events()
    if not args.tracking_only and not (DATA / "events.json").exists():
        parser.error(
            "Use --fetch for league events or --tracking-only for the offline build"
        )
    payload = dict(
        match=[] if args.tracking_only else match(),
        clips=[tracked(i) for i in range(1, 21)],
        delay=DELAY,
        angle=HALF_FOV,
    )
    html = (ROOT / "view.html").read_text(encoding="utf8")
    (ROOT / ("Tracking.html" if args.tracking_only else "Ultimate.html")).write_text(
        html.replace(
            "/*PAYLOAD*/",
            json.dumps(payload, separators=(",", ":"), allow_nan=False).replace(
                "<", r"\u003c"
            ),
        ),
        encoding="utf8",
    )
