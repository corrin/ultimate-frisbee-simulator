"""Exercise the O11 crossing and O9's late reach on the ordinary pass runner."""

import unittest
from importlib.util import find_spec


@unittest.skipUnless(find_spec("ipctk"), "Requires the IPC environment")
class CrossingTests(unittest.TestCase):
    def test_one_centimetre_changes_the_kind_of_warning(self):
        from sweep_pass import play

        for name, status, overlap in (("coverage", "Moving surfaces", False),
                                      ("narrower", "Body intersection", True)):
            with self.subTest(play=name):
                result = play(name, 2, 4, 120, "surface")
                summary, = result["play"]
                self.assertEqual((summary["stop"], summary["ids"]), (status, "7 11"))
                self.assertAlmostEqual(summary["stopAt"], 21 / 120)
                self.assertAlmostEqual(summary["through"], 20 / 120)
                self.assertEqual(len(result["intervals"]), 22)
                self.assertTrue(all(r["total"] == 105 for r in result["intervals"]))
                self.assertEqual(sum(r["warnings"] for r in result["intervals"]), 1)
                shoe, = [r for r in result["pairs"]
                         if (r["a"], r["b"], r["tick"]) == (7, 11, 21)]
                self.assertEqual((shoe["partA"], shoe["partB"]), ("toe_R", "foot_R"))
                self.assertTrue(shoe["additive"])
                for check in ("three", "ipc", "tight"):
                    self.assertEqual(shoe[check], overlap)
                self.assertAlmostEqual(shoe["gap"], 0 if overlap else 0.004612, places=5)

    def test_rim_warning_precedes_the_first_overlapping_pose(self):
        from rim_interval import replay, warnings

        trials = list(replay(["broadcast"]))
        self.assertEqual([p["hz"] for p in trials], [120, 240])
        for play in trials:
            with self.subTest(hz=play["hz"]):
                rows = list(warnings(play))
                self.assertEqual([r["pieces"] for r in rows], [1, 2, 4, 8, 16, 32])
                self.assertAlmostEqual(rows[0]["t"], 167 / 120)
                self.assertTrue(0.0015 < rows[0]["gap"] < 0.0018)
                self.assertTrue(rows[0]["additive"])
                self.assertFalse(any(r["overlap"] or r["tight"] for r in rows))
                self.assertTrue(all(r["segment"] is None for r in rows[-2:]))
                with self.assertRaisesRegex(ValueError, "Expected O9"):
                    list(warnings(dict(play, ids=[8])))
                first, last = play["clock"]
                with self.assertRaisesRegex(ValueError, "Nonconsecutive"):
                    list(warnings(dict(play, clock=[first, dict(last, t=first["t"])])))

    def test_runner_circles_can_stop_the_pass_at_release(self):
        from sweep_pass import play

        result = play("wider", 2, 4, 120, "circles")
        first, = result["intervals"]
        self.assertEqual(first["circle"], "3 5")
        self.assertLess(first["separation"], 0.64)
        self.assertEqual((first["tick"], first["warnings"]), (0, 0))
        self.assertEqual(result["play"][0]["stopAt"], 0)


if __name__ == "__main__":
    unittest.main()
