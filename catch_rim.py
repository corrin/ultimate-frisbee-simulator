"""Check the O9 receiving stations from launch through first disputed touch."""

import csv
from collections import defaultdict

from sweep_pass import ROOT, play, save


def drill(name, hz):
    result = play("station", 5, 2, hz, "rim", station=name)
    row, = result["play"]
    if (row["id"] != 9 or row["name"] != name or row["hz"] != hz or
            row["tick"] + 1 != len(result["intervals"]) or
            row["warning"] != (row["stopAt"] is not None)):
        raise ValueError("Wrong O9 receiving attempt")
    return result


def main():
    with (ROOT / "reports" / "catch-stations.csv").open(newline="") as stream:
        trials = [r for r in csv.DictReader(stream) if int(r["id"]) == 9]
    if len(trials) != 12 or len({(r["name"], r["hz"]) for r in trials}) != 12:
        raise ValueError("Incomplete comparison against the sphere")
    tables = defaultdict(list)
    for trial in trials:
        name, hz = trial["name"], int(trial["hz"])
        result = drill(name, hz)
        row, = result["play"]
        at = float(trial["t"]) if trial["warning"] == "true" else None
        if row["sphereAt"] != at or row["technique"] != trial["technique"] or row["hands"] != trial["hands"]:
            raise ValueError("The approach changed between contact checks")
        print(name, hz, at, row["stopAt"], row["distance"], row["parts"], flush=True)
        for key in ("play", "intervals", "pairs", "closure"):
            tables[key].extend(dict(name=name, hz=hz, **r) if key != "play" else r for r in result[key])
    save("catch-rim", tables)


if __name__ == "__main__":
    main()
