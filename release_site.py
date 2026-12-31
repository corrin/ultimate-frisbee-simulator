"""Can another Ultimate throw command leave from the very same place?"""

import json

from arc_fit import shots
from fit_throw import ROOT, flight_evidence, sightlines, search_orders


def site_fits():
    checks = json.loads((ROOT / "examples/airborne-checks.json").read_text())
    orders = json.loads((ROOT / "examples/registered.json").read_text())
    with shots() as (limits, fly):
        for plan, check in zip(orders, checks, strict=True):
            frame, times, xyz = flight_evidence(check)
            rays = sightlines(check)
            if (check["clip"], check["pass"], frame) != (plan["clip"], plan["number"], plan["frame"]):
                raise ValueError("Different filmed throw")
            x, h, y = plan["launch"]["position"]
            for shared in [True, False]:
                site = [x, y, h] if shared else None
                for result in search_orders(limits, fly, times, xyz, rays, release_site=site):
                    yield dict(clip=check["clip"], number=check["pass"], frame=frame,
                               shared=shared, **result)


if __name__ == "__main__":
    rows = []
    for case in site_fits():
        print(case["clip"], case["number"], case["hand"], case["style"], case["seed"],
              case["shared"], case.get("worst"), flush=True)
        rows.append(case)
    (ROOT / "reports/release-site.json").write_text(
        json.dumps(rows, indent=2, allow_nan=False) + "\n", encoding="utf8", newline="\n"
    )
