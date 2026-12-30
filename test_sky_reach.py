"""O12's last clear sighting and O9's takeoff and landing brackets."""

import csv
from pathlib import Path
import unittest

import numpy as np

from sky_reach import FRAME, SIGHTS, film_offsets, limits, score, trial

ROOT = Path(__file__).resolve().parent


def archive(name):
    with (ROOT / "reports" / f"sky-{name}.csv").open() as f:
        return list(csv.DictReader(f))


class ReceptionTiming(unittest.TestCase):
    def setUp(self):
        self.t = np.arange(961) / 960.
        self.head = np.column_stack((self.t * 3, self.t * 4))
        self.lift = slice(240, 717)
        self.free = np.zeros(len(self.t), dtype=bool)
        self.free[self.lift] = True

    def check_air(self, free, cue=0):
        sole = np.where(free, .1, 0.)
        return score(self.t, self.head, self.head, sole + 1.75, sole + 2.,
                     sole + .08, sole, free, cue)

    def test_cannot_credit_a_slice_that_starts_or_ends_in_the_air(self):
        for mask in (self.t < .5, self.t > .5, np.ones_like(self.free),
                     np.zeros_like(self.free)):
            row = self.check_air(mask)
            self.assertFalse(row["timing"])
            self.assertIsNone(row["takeoff"])
            self.assertIsNone(row["land"])
            self.assertEqual(row["air"], 0)
        self.assertFalse(self.check_air(self.free, cue=.3)["timing"])

    def test_measure_both_feet_off_the_field_in_a_single_continuous_jump(self):
        broken = self.free.copy()
        broken[400] = False
        row = self.check_air(broken)
        self.assertLess(row["air"], .4)
        self.assertFalse(row["timing"])
        self.assertIsNone(row["hand438"])
        self.assertIsNone(row["travel440"])
        row = self.check_air(self.free)
        self.assertTrue(row["timing"])
        self.assertAlmostEqual(row["air"], 477 / 960)
        self.assertAlmostEqual(row["travel440"], 4 * FRAME * 5)
        self.assertAlmostEqual(row["hand438"], 2.1)

    def test_clock_range_honours_the_landing_and_the_launch(self):
        first, last = film_offsets(self.t, self.lift)
        lead = SIGHTS["takeoff"][0]
        for n, (start, end) in zip((240, 717), (SIGHTS["takeoff"], SIGHTS["landing"])):
            self.assertGreaterEqual(first + (end - lead) * FRAME, self.t[n-1]-1e-10)
            self.assertLessEqual(last + (start - lead) * FRAME, self.t[n]+1e-10)
        for start, end in ((240, 640), (240, 900)):
            self.assertIsNone(limits(self.t, slice(start, end), self.head,
                                     self.t, self.t, self.t))

    def test_force_at_a_single_tick_interrupts_a_clear_shoe(self):
        shoe = np.where(self.free, .1, 0.)
        fields = ["t", "x", "y", "headX", "headY", "left", "right", "crown",
                  "shoeL", "shoeR", "sole", "other", "normal"]
        table = np.column_stack([self.t, self.head, self.head, *([shoe] * 6),
                                 np.zeros((len(self.t), 2))])
        trace = dict(fields=fields, series=table)
        self.assertTrue(trial(trace)["timing"])
        table[432, -1] = 250.
        self.assertFalse(trial(trace)["timing"])
        table[432, -1] = np.nan
        with self.assertRaisesRegex(ValueError, "ground load"):
            trial(trace)

    def test_maximum_includes_the_hand_peak_between_clock_endpoints(self):
        peak = np.zeros_like(self.t)
        first, last = film_offsets(self.t, self.lift)
        i = np.argmin(abs(self.t - ((first + last) / 2 + 5 * FRAME)))
        peak[i] = 2.04
        row = limits(self.t, self.lift, self.head, self.t, self.t, peak)
        self.assertAlmostEqual(row["hand438"], 2.04)


class HighPassReview(unittest.TestCase):
    def test_separate_height_from_three_dimensional_clearance(self):
        rows = archive("hands")
        selected = [r for r in rows if r["timing"] == "midpoint" and
                    r["lens"] == "fixed" and r["sun"] == "both"]
        self.assertEqual([int(r["hz"]) for r in selected], [120, 240])
        for row in selected:
            self.assertEqual(int(row["video"]), 438)
            self.assertEqual(int(row["tick"]), 1929)
            self.assertAlmostEqual(float(row["right"]), 2.03152, places=4)
            self.assertAlmostEqual(float(row["below"]), .40445, places=4)
            self.assertAlmostEqual(float(row["gapL"]), .8992, places=4)
            self.assertAlmostEqual(float(row["gapR"]), .9974, places=4)
            self.assertLess(float(row["left"]), float(row["right"]))
            self.assertLess(float(row["gapL"]), float(row["gapR"]))

    def test_every_eligible_motion_and_integration_rate_has_a_gap_check(self):
        rows = [r for r in archive("hands") if r["timing"] == "aligned"]
        views = {(r["lens"], r["sun"], hz) for r in archive("travel")
                 for hz in ("120", "240")}
        self.assertEqual(len(views), 10)
        checks = {}
        for r in rows:
            checks.setdefault((r["motion"], int(r["tick"])), set()).add(
                (r["lens"], r["sun"], r["hz"]))
            self.assertGreater(float(r["below"]), .39)
            self.assertGreater(min(float(r[k]) for k in ("gapL", "gapR")), .74)
        self.assertEqual(len(rows), len(checks) * len(views))
        self.assertEqual(len(checks), 109)
        self.assertEqual({m for m, _ in checks}, {r["motion"] for r in archive("air-soma")
                                                if r["timing"] == "True"})
        self.assertTrue(all(v == views for v in checks.values()))

    @unittest.skipUnless((ROOT / "artifacts/soma/high/reach-6.npz").is_file(),
                         "Requires the local high-pass traces")
    def test_replay_the_unmodified_collision_shapes(self):
        from sky_hands import hands

        rows = list(hands(ROOT / "artifacts/soma/high"))
        expected = archive("hands")
        self.assertEqual(len(rows), len(expected))
        for r, ref in zip(rows, expected):
            for key in ("motion", "tick", "timing", "lens", "sun", "hz"):
                self.assertEqual(str(r[key]), ref[key])
            for key in ("rim", "left", "right", "gapL", "gapR"):
                self.assertAlmostEqual(r[key], float(ref[key]), places=6)


if __name__ == "__main__":
    unittest.main()
