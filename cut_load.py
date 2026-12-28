"""Compare recorded and simulated cut workloads without feeding estimates to players."""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from floodlight import XY
from floodlight.models.kinetics import MetabolicPowerModel

trials = json.loads(Path("data/reference/DFL/load.json").read_text())
rows = []
for trial in trials:
    pair = XY(np.column_stack([trial.pop("reference"), trial.pop("run")]), framerate=10)
    model = MetabolicPowerModel()
    model.fit(pair)
    # Central differences on velocity and acceleration need two neighbours.
    power = model.metabolic_power().property[2:-2]
    if power.shape != (52, 2) or not np.isfinite(power).all():
        raise ValueError("Invalid cut workload")
    recorded, simulated = power.mean(axis=0)
    rows.append(dict(**trial, recordedWkg=recorded, simulatedWkg=simulated))

report = pd.DataFrame(rows)
report.to_csv("reports/cut-load.csv", index=False)
print(report[["minimumStamina", "recordedWkg", "simulatedWkg"]].describe())
