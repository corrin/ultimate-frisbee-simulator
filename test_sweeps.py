"""Exercise the O11 right shoe crossing D7 on the ordinary pass runner."""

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
