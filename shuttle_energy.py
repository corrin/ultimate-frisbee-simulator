"""Screen MetaboliSim's running modes on the Ultimate shuttle replay."""

from types import SimpleNamespace

import numpy as np
import pandas as pd
from metabolisim.model import AthleteProfile, ConstantLoad, MaderConstants, Simulator
from metabolisim.server.simulation_server import _VO2_MODE_DEFAULTS

HZ = 120


def runner(units="running_ms"):
    baseline, linear, quadratic = _VO2_MODE_DEFAULTS[units]
    return Simulator(
        MaderConstants(
            exercise_mode=units, vo2_baseline=baseline, Ks4=linear, vo2_poly_c=quadratic
        )
    )


def sustained():
    rows = []
    for request in [4, 5.83, 6.31, 6.79, 8, 8.7]:
        profile = ConstantLoad(request, 120)
        for mode in ["abort_on_exhaustion", "energy_limited"]:
            out = runner().run(profile, AthleteProfile(), mode=mode)
            slower = out.loc[out.power < request - 1e-8, "t"]
            rows.append(
                dict(
                    request=request,
                    mode=mode,
                    elapsed=out.t.iloc[-1],
                    reason=out.attrs["exhaustion_reason"],
                    firstLimited=slower.min(),
                    minPCr=out.PCr.min(),
                    lastSpeed=out.power.iloc[-1],
                )
            )
    pd.DataFrame(rows).to_csv(
        "reports/sustained-energy.csv", index=False, float_format="%.5f"
    )


def simulate(trace, mode, units="running_ms"):
    factor = 1 if units == "running_ms" else 3.6
    speed = trace.speed.to_numpy() * factor
    profile = SimpleNamespace(
        duration=(len(speed) - 0.5) / HZ,
        sample=lambda t: speed[np.rint(t * HZ).astype(int)],
    )
    output = runner(units).run(profile, AthleteProfile(), dt=1 / HZ, mode=mode)
    np.testing.assert_allclose(output.power_cmd, speed)
    if not np.isfinite(output[["power", "PCr", "La_b"]]).all().all():
        raise ValueError("Invalid metabolic state")
    return output.assign(speed=output.power / factor)


def main():
    sustained()
    trace = pd.read_csv("data/reference/shuttle-speed.csv")
    rows = []
    for rest, scenario in trace.groupby("rest", sort=False):
        scenario = scenario.reset_index(drop=True)
        first = scenario[scenario.rep == 1]
        for mode in ("energy_limited", "max_effort"):
            out = simulate(scenario, mode)
            fresh = simulate(first, mode)
            np.testing.assert_allclose(
                out.iloc[: len(first)][["speed", "PCr"]], fresh[["speed", "PCr"]]
            )
            if mode == "energy_limited":
                kmh = simulate(scenario, mode, "running_kmh")
                np.testing.assert_allclose(out.speed, kmh.speed, atol=1e-8)
            for rep, section in scenario.groupby("rep"):
                run = section.index[section.phase == "sprint"]
                pause = section.index[section.speed == 0]
                pause = pause[pause > run[-1]]
                rows.append(
                    dict(
                        rest=rest,
                        mode=mode,
                        rep=rep,
                        requestedPeak=section.speed.loc[run].max(),
                        outputPeak=out.speed.loc[run].max(),
                        maxReduction=(
                            section.speed.loc[run] - out.speed.loc[run]
                        ).max(),
                        stationaryOutput=out.speed.loc[pause].max(),
                        startPCr=out.PCr.loc[run[0]],
                        minPCr=out.PCr.loc[run].min(),
                        endRestPCr=out.PCr.loc[section.index[-1]],
                        endRestLactate=out.La_b.loc[section.index[-1]],
                    )
                )
    pd.DataFrame(rows).to_csv(
        "reports/shuttle-energy.csv", index=False, float_format="%.6f"
    )


if __name__ == "__main__":
    main()
