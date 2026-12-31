"""Check the square-cut motor frame with the installed HumEnv tasks."""

import unittest
from importlib.util import find_spec

import numpy as np


@unittest.skipUnless(find_spec("metamotivo"), "Requires the M-1 environment")
class SquareTests(unittest.TestCase):
    def test_square_approach_registered_to_foot_supported_start(self):
        from motivo_cut import field_velocity, u9_field_to_motor

        locked = np.array([2.88, -0.88])
        native = np.array([1.27350852, -2.68713932])
        rotation = u9_field_to_motor(locked, native)
        field = field_velocity(rotation, native)
        self.assertLess(np.linalg.norm(field - locked), 0.10)
        self.assertAlmostEqual(np.linalg.norm(field), np.linalg.norm(native))
        self.assertLess(rotation.apply([0, 0, 1])[2], -0.99)

    def test_cutter_forward_and_sideways_match_chest_upright_tasks(self):
        from motivo_cut import TASKS, prompt

        for yaw in [0, np.pi / 2, -2.4]:
            for degrees in (0, 90, -90, 180):
                radians = yaw + np.deg2rad(degrees - 90)
                heading = [np.cos(radians), np.sin(radians)]
                for request, speed in [(3.654, 4), (1.827, 2)]:
                    action = prompt(yaw, heading, request)
                    self.assertEqual(TASKS[action], f"move-ego-{degrees}-{speed}")
        self.assertEqual(TASKS[prompt(1, None, 0)], "move-ego-0-0")

    def test_ground_contact_between_two_cut_commands(self):
        from motivo_cut import FOOT, HumEnv, inspect_step

        with HumEnv() as env:
            env.reset(seed=0)
            for _ in range(165):
                _, hit, _ = inspect_step(env, np.zeros(env.model.nu))
                if hit:
                    self.assertNotIn(hit["body"], FOOT)
                    self.assertGreater(hit["load_N"], 0.1)
                    self.assertIn(hit["step"], range(1, env.action_repeat + 1))
                    return
        self.fail("Expected an uncontrolled fall before the end of U9's run")

    def test_airborne_checks_observe_the_entry_velocity_and_preserve_the_step(self):
        from motivo_cut import HumEnv, inspect_step
        import mujoco as mj

        with HumEnv() as env, HumEnv() as baseline:
            env.reset(seed=0)
            baseline.reset(seed=0)
            samples = []
            for _ in range(3):
                action = np.zeros(env.model.nu)
                start = env.data.qvel[:3].copy()
                mj.mj_forward(env.model, env.data)
                hip = env.data.body("Pelvis").xpos.copy()
                samples.clear()

                def at_step(model, data, incoming):
                    samples.append((data.body("Pelvis").xpos.copy(), incoming.copy()))

                inspect_step(env, action, sample=at_step)
                baseline.step(action)
                self.assertEqual(len(samples), env.action_repeat)
                np.testing.assert_array_equal(hip, samples[0][0])
                np.testing.assert_array_equal(start, samples[0][1])
                np.testing.assert_array_equal(env.data.qpos, baseline.data.qpos)
                np.testing.assert_array_equal(env.data.qvel, baseline.data.qvel)

    def test_roster_of_diagonal_requests_preserves_the_speed_options(self):
        from motivo_cut import WITH_DIAGONALS, prompt

        for angle in (-135, -45, 45, 135):
            for speed in [2, 4]:
                yaw = 1.2
                rad = yaw + np.deg2rad(angle - 90)
                heading = [np.cos(rad), np.sin(rad)]
                i = prompt(yaw, heading, speed, len(WITH_DIAGONALS))
                self.assertEqual(WITH_DIAGONALS[i], f"move-ego-{angle}-{speed}")
                self.assertNotEqual(i, prompt(yaw, heading, speed))
