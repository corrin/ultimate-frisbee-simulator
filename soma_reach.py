"""Observe the shoes and reach in O9 candidate motions during ProtoMotions evaluation."""

import os
from pathlib import Path

import mujoco as mj
import numpy as np
from protomotions.agents.evaluators.mimic_evaluator import MimicEvaluator


class HighPass(MimicEvaluator):
    def _reset_episode(self, env_ids):
        observation = super()._reset_episode(env_ids)
        if self.num_envs != 1 or mj.get_mjcb_control() is not None:
            raise ValueError("Expected a single MuJoCo rollout with native PD control")
        sim = self.env.simulator
        model = sim.model
        # The evaluation scene appends a seven-coordinate projectile after
        # the humanoid's 59 position and 58 velocity coordinates.
        if model.nu != 52 or model.nq != 66:
            raise ValueError("Expected the anatomical SOMA receiver")
        self.pitch, = np.flatnonzero(model.geom_type == mj.mjtGeom.mjGEOM_PLANE)
        self.origin = sim.data.qpos[:2].copy()
        self.time = sim.data.time
        self.trace = {}
        self.loads = []
        self.feet = [f"{side}{part}_{i}" for side in ("Left", "Right")
                     for part in ("Foot", "ToeBase") for i in range(5)]
        self.geom = {n: model.geom(n).id for n in self.feet + ["Head", "LeftHand", "RightHand"]}
        self.observe(model, sim.data)
        mj.set_mjcb_control(self.observe)
        return observation

    def observe(self, model, data):
        # The simulator calls mj_forward again at observation boundaries.
        # The callback only reads collision geometry at the current time.
        if data.time in self.trace:
            return

        def gap(name):
            return mj.mj_geomDistance(model, data, self.pitch, self.geom[name], 10, None)

        def height(name):
            return data.geom_xpos[self.geom[name], 2] - data.geom_xpos[self.pitch, 2]

        def top(name):
            return 2 * height(name) - gap(name)

        foot = self.feet
        contact = [int(c.geom[0] + c.geom[1]) - self.pitch for c in data.contact
                   if self.pitch in c.geom and c.dist <= 0 and
                   1 <= model.geom_bodyid[int(c.geom[0] + c.geom[1]) - self.pitch] <= 53]
        self.trace[data.time] = (
            [data.time - self.time, *(data.qpos[:2] - self.origin), data.qpos[2],
             *data.qvel[:3], *(data.geom_xpos[self.geom["Head"], :2] - self.origin),
             top("Head"), top("LeftHand"), top("RightHand"),
             min(gap(n) for n in foot), height("LeftFoot_2"), height("RightFoot_2"),
             any(i not in {self.geom[n] for n in foot} for i in contact)],
            data.qpos[:59].copy(), data.qvel[:58].copy()
        )

    def _on_episode_step(self, env_ids, trial_ids, extras, actions):
        super()._on_episode_step(env_ids, trial_ids, extras, actions)
        sim = self.env.simulator
        self.loads.append([sim.data.time - self.time,
                           *sim.get_contact_forces()[0, :, 0, 2].tolist()])

    def evaluate_episode(self, env_ids, max_steps):
        if mj.get_mjcb_control() is not None:
            raise ValueError("MuJoCo already has a controller")
        try:
            super().evaluate_episode(env_ids, max_steps)
        finally:
            mj.set_mjcb_control(None)
        m = int(self._episode_ctx.motion_ids.item())
        path = Path(os.environ["RECEIVER_TRIALS"]) / f"reach-{m}.npz"
        series, pose, velocity = zip(*self.trace.values())
        fields = ("t", "x", "y", "z", "vx", "vy", "vz", "headX", "headY", "crown",
                  "left", "right", "sole", "shoeL", "shoeR", "other")
        dt = self.env.simulator.model.opt.timestep
        np.testing.assert_allclose(np.diff(list(self.trace)), dt, rtol=1e-7)
        if len(self.trace) != len(self.loads) * self.env.simulator.decimation + 1:
            raise ValueError("A solver step is missing from the high pass")
        np.savez_compressed(path, series=series, fields=fields, qpos=pose,
                            qvel=velocity, loads=self.loads, motion=self.motion_lib.motion_files[m])
