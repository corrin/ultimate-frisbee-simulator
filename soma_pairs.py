"""Check that logging O9's boots and hands did not change the native evaluation."""

import argparse
from pathlib import Path

import numpy as np
import torch
from protomotions.envs.terminations.tracking import mean_body_pos_error


def source(path):
    return torch.load(path, map_location="cpu", weights_only=True)


def compare(original, seen, library, output):
    trial = Path("results/predicted_motion_lib_epoch_0.pt")
    base, logged = source(original / trial), source(seen / trial)
    for key in ("gts", "grs", "gvs", "gavs", "dps", "dvs", "motion_num_frames", "length_starts"):
        torch.testing.assert_close(base[key], logged[key], rtol=0, atol=0)
    ref = source(library)
    output.mkdir(exist_ok=True, parents=True)
    if len(ref["motion_num_frames"]) != len(logged["motion_num_frames"]):
        raise ValueError("Mismatched number of high-pass trials")
    for i, (start, count) in enumerate(zip(logged["length_starts"], logged["motion_num_frames"])):
        path = seen / f"reach-{i}.npz"
        with np.load(path) as archive:
            run = dict(archive)
        name = Path(run["motion"].item()).stem
        if name != Path(ref["motion_files"][i]).stem:
            raise ValueError("Wrong O9 recording")
        t = run["series"][:, 0]
        ticks = np.rint(run["loads"][:, 0]/t[1]).astype(int)
        idx = slice(start, start + count)
        np.testing.assert_array_equal(run["qpos"][ticks, 7:].astype(np.float32), logged["dps"][idx].numpy())
        off = int(ref["length_starts"][i])
        n = int(ref["motion_num_frames"][i])
        fields = {key: ref[key][off:off+n].numpy() for key in ("gts", "grs", "gvs", "dps", "dvs")}
        np.testing.assert_allclose(run["qpos"][0, 7:], fields["dps"][0], atol=1e-5)
        np.testing.assert_allclose(run["qvel"][0, :3], fields["gvs"][0, 0], atol=1e-5)
        np.testing.assert_allclose(run["qvel"][0, 6:], fields["dvs"][0], atol=1e-5)
        # The first logged prediction follows the first control interval.
        expected = ref["gts"][off:off+n].clone()
        xy0 = torch.as_tensor(run["qpos"][0, :2], dtype=expected.dtype)
        expected[:, :, :2] += xy0 - expected[0, 0, :2]
        frames = torch.arange(1, count+1).clamp(max=n-1)
        error = mean_body_pos_error(logged["gts"][idx], expected[frames])
        fields["tracking"] = error.numpy()
        print(i, name, len(t), count.item(), n, "%.4fs" % t[-1], float(error.max()))
        np.savez_compressed(output / path.name, **run)
        np.savez_compressed(output / f"reference-{i}.npz", motion=name, dt=float(ref["motion_dt"][i]), **fields)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("original", "seen", "library", "output"):
        parser.add_argument(field, type=Path)
    compare(**vars(parser.parse_args()))
