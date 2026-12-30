"""Check the disc centre against both the UFA camera and the sunlit turf."""

import csv
import json
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from numpy.linalg import norm
from scipy.linalg import lstsq

from arc_fit import RATE, ROOT, shots
from opening_sights import WINDOWS, throw_sights
from camera_flight import FILM
from pass_sightlines import bearings
from return_flight import lighting, sites, views


@dataclass(frozen=True)
class PassLight:
    trial: int
    nominal: int
    first: int
    video: np.ndarray
    points: np.ndarray
    image: np.ndarray
    midpoint: np.ndarray
    separation: np.ndarray
    exposure: np.ndarray
    source: np.ndarray
    direction: np.ndarray
    shadows: np.ndarray

    def lines(self, launch, start, finish):
        use = (self.exposure >= start) & (self.exposure <= finish)
        return ((self.exposure[use] - launch) * RATE, self.source[use], self.direction[use])

    def compare(self, frames, path):
        """Every available measurement in the free-flight interval must be scored."""
        i = np.searchsorted(self.video, frames)
        if (len(frames) != len(path) or not len(i) or np.any(np.diff(i) != 1) or
                i[-1] >= len(self.video) or not np.array_equal(self.video[i], frames) or
                np.shape(path) != (len(i), 3) or not np.isfinite(path).all()):
            raise ValueError("Missing flight exposures")
        rows = [dict(video=int(n)) for n in frames]
        for a, b, c, shadow in zip(self.exposure, self.source, self.direction, self.shadows, strict=True):
            if frames[0] <= a <= frames[-1]:
                j = np.searchsorted(frames, a)
                if (path[j] - b) @ c < 0:
                    raise ValueError("Disc behind camera or below shadow")
                rows[j]["shade" if shadow else "plate"] = norm(np.cross(path[j] - b, c))
        for n, spot, pair, gap in zip(
            self.points, self.image, self.midpoint, self.separation, strict=True
        ):
            if frames[0] <= n <= frames[-1]:
                j = np.searchsorted(frames, n)
                rows[j].update(
                    image=norm(path[j] - spot), midpoint=norm(path[j] - pair),
                    skew=gap, siteShift=norm(spot - pair),
                )
        for row in rows:
            row["worst"] = max(row.get(k, 0.0) for k in ("midpoint", "shade", "plate"))
        return rows


@lru_cache
def measure(sequence, lens="fixed", light="both"):
    return lit_positions(sequence[0], *throw_sights(sequence), lens, light)


def lit_positions(clip, start, nominal, first, marks, lens, light):
    """Use the same camera and sunlight for the flying disc and the receiver."""
    project, sun = lighting(clip, lens, light)
    return pitch_positions(start, nominal, first, marks, FILM, lens == "radial", project, sun)


def pitch_positions(start, nominal, first, marks, field, radial, project, sun):
    video = marks[:, 0].astype(int)
    lit, shade = np.isfinite(marks[:, 1]), np.isfinite(marks[:, 3])
    camera, disc = bearings(marks[lit, 1:3], radial, field)
    _, turf = bearings(marks[shade, 3:5], radial, field)
    if np.any(turf[:, 2] >= 0):
        raise ValueError("Shadow above the UFA horizon")
    ground = camera - turf * camera[2] / turf[:, 2, None]
    up = np.r_[-sun, 1.0]
    up /= norm(up)

    # Estimate both ranges in metres. The two observations need not
    # intersect even at their closest approach.
    paired = lit & shade
    points = video[paired]
    image = sites(project, sun, marks[paired])[:, :3]
    estimated, separation = [], []
    for d, g in zip(disc[shade[lit]], ground[lit[shade]], strict=True):
        (camera_range, sun_range), _, rank, _ = lstsq(np.column_stack((d, -up)), g - camera)
        if rank != 2 or camera_range <= 0 or sun_range <= 0:
            raise ValueError("No depth from these UFA shadow sightings")
        plate, from_turf = camera + camera_range * d, g + sun_range * up
        estimated.append((plate + from_turf) / 2)
        separation.append(norm(plate - from_turf))
    return PassLight(
        start, nominal, first, video, points, image, np.array(estimated), np.array(separation),
        np.r_[video[lit], video[shade]], np.vstack((np.broadcast_to(camera, disc.shape), ground)),
        np.vstack((disc, np.broadcast_to(up, ground.shape))),
        np.repeat([False, True], [len(disc), len(ground)]),
    )


def challenge():
    """Replay each filmed team command at its scheduled instant, without refitting."""
    teams = json.loads((ROOT / "reports/whole-play-fits.json").read_text())
    with shots() as (_, fly):
        for case in teams:
            clip, number = seq = case["clip"], case["number"]
            fit = case["attempts"][case["choice"]]
            view = measure(seq)
            frames = view.video[view.video >= view.nominal]
            path = fly(fit["style"], fit["spin"], fit["shot"], (frames - view.nominal) * RATE)
            if path.get("ground") is not None:
                raise ValueError("Incomplete team flight")
            for lens, light in views(clip):
                use = measure(seq, lens, light)
                for row in use.compare(frames, np.asarray(path["path"])):
                    yield dict(clip=clip, number=number, lens=lens, light=light,
                               launch=view.nominal, early=row["video"] < view.first, **row)


def replay_sights(sequence):
    """Field length, height, width for the spectator's Three.js comparison."""
    view = measure(sequence)
    shots = {int(n): dict(video=int(n)) for n in view.video}

    def field(v):
        return v[[0, 2, 1]].tolist()

    for n, origin, direction, shadow in zip(
        view.exposure, view.source, view.direction, view.shadows, strict=True
    ):
        shots[n]["shade" if shadow else "plate"] = [field(origin), field(direction)]
    for n, m, p, miss in zip(view.points, view.midpoint, view.image, view.separation, strict=True):
        shots[n].update(midpoint=field(m), image=field(p), skew=miss)
    return dict(clip=sequence[0], number=sequence[1], trial=view.trial, nominal=view.nominal,
                first=int(view.first), observations=list(shots.values()))


def save(name, rows):
    rows = list(rows)
    with (ROOT / f"reports/{name}.csv").open("w", newline="") as output:
        fields = dict.fromkeys(k for row in rows for k in row)
        writer = csv.DictWriter(output, fieldnames=list(fields), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(name, len(rows))


if __name__ == "__main__":
    save("sun-check", challenge())
    (ROOT / "examples/sun-sights.json").write_text(
        json.dumps([replay_sights(seq) for seq in WINDOWS], allow_nan=False, indent=2) + "\n",
        encoding="utf8", newline="\n",
    )
