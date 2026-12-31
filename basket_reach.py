"""Check the reach available to O9 in the published SkillMimic layup test."""

import os
from pathlib import Path

import run as lab
import numpy as np
import torch


@torch.no_grad()
def trial():
    lab.args = args = lab.get_args()
    lab.cfg, lab.cfg_train, _ = lab.load_cfg(args)
    params = lab.cfg_train["params"]
    params["seed"] = lab.set_seed(params.get("seed", -1), params.get("torch_deterministic", False))
    lab.cfg["env"].update(motion_file=args.motion_file, stateInit=args.state_init)
    params["config"]["train_dir"] = args.output_path
    runner = lab.build_alg_runner(lab.RLGPUAlgoObserver())
    runner.load(lab.cfg_train)
    runner.reset()
    player = runner.create_player()
    player.restore(args.checkpoint)
    body = player.env.task
    names = body.gym.get_actor_rigid_body_names(body.envs[0], 0)
    print(body.dt, names)
    print("steps", body.max_episode_length, "deterministic", player.is_determenistic)
    store = []
    initial = player.env_reset()
    player.get_batch_size(initial["obs"], 1)
    if player.is_rnn:
        player.init_rnn()
    done_ids = []
    for _ in range(body.max_episode_length):
        obs = player.env_reset(done_ids)
        action = player.get_action(obs, player.is_determenistic)
        _, _, done, info = player.env_step(player.env, action)
        player._post_step(info)
        store.append([x.clone() for x in (body._rigid_body_pos, body._rigid_body_rot,
                      body._rigid_body_vel, body._contact_forces, body.progress_buf, done)])
        done_ids = done.nonzero(as_tuple=False)[::player.num_agents, 0]
        if done.all():
            break
    pos, rot, vel, force, steps, done = [torch.stack(a).cpu().numpy() for a in zip(*store)]
    print(len(store), pos.shape, pos[:, :, names.index("Head"), 2].max(), done.sum())
    np.savez_compressed(Path(os.environ["REACH_RESULT"]), names=names, dt=body.dt,
                        pos=pos, rot=rot, vel=vel, force=force, steps=steps, done=done)


if __name__ == "__main__":
    trial()
