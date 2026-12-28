"""Off-ball Ultimate movement screens using Google Research Football's native actions."""

import csv
from math import hypot
from pathlib import Path

import gfootball.env  # Sets the game's asset paths before native startup.
import gfootball_engine as game

HZ = 100
Action = game.e_BackendAction
Role = game.e_PlayerRole


def reset(env):
    cfg = game.ScenarioConfig.make()
    cfg.deterministic = True
    cfg.offsides = False
    cfg.use_magnet = False
    cfg.left_agents = 1
    cfg.right_agents = 0
    cfg.ball_position[0] = 0.0
    cfg.ball_position[1] = -0.28
    cfg.left_team.append(
        game.FormationEntry(-0.9, 0, Role.e_PlayerRole_GK, True, False)
    )
    cfg.left_team.append(
        game.FormationEntry(-0.45, 0.15, Role.e_PlayerRole_CM, True, True)
    )
    cfg.left_team.append(
        game.FormationEntry(0.0, -0.28, Role.e_PlayerRole_CM, True, False)
    )
    cfg.right_team.append(
        game.FormationEntry(0.9, 0, Role.e_PlayerRole_GK, True, False)
    )
    env.reset(cfg, False)
    for _ in range(5 * HZ):
        info = env.get_info()
        if info.step >= 0 and info.is_in_play:
            initial = read(env)
            for _ in range(HZ // 2):
                env.step()
                if initial != read(env):
                    raise RuntimeError("Runner moved before first order")
            if initial[2] != 0:
                raise RuntimeError("Expected fresh start")
            return
        env.step()
    raise RuntimeError("Play did not start")


def read(env):
    info = env.get_info()
    if (
        not info.is_in_play
        or info.left_controllers[0].controlled_player != 1
        or (info.ball_owned_team == 0 and info.ball_owned_player == 1)
    ):
        raise RuntimeError("Off-ball control lost")
    p = info.left_team[1]
    # GameEnv returns scaled coordinates, with separate factors for each axis.
    return p.position[0] * 54.4, p.position[1] * -83.6, p.tired_factor


def order(env, *actions):
    for action in actions:
        env.perform_action(action, True, 0)


def trial(env, name, rep, rest=None):
    x0, y0, start = read(env)
    prev = (x0, y0)
    gates = {}
    turn = None
    peak = side = furthest = 0
    near = halt = None
    order(env, Action.right)
    if name != "run_stop":
        order(env, Action.sprint)
    for tick in range(1, 15 * HZ + 1):
        env.step()
        x, y, tired = read(env)
        speed = hypot(x - prev[0], y - prev[1]) * HZ
        prev = (x, y)
        distance = x - x0
        peak = max(peak, speed)
        side = max(side, abs(y - y0))
        furthest = max(furthest, distance)
        for m in (10, 19, 20, 30, 40):
            if distance >= m:
                gates.setdefault(m, tick / HZ)
        if name == "sprint":
            if distance >= 40:
                break
        elif turn is None and distance >= 20:
            turn = tick
            if rest is None:
                order(env, Action.release_direction, Action.release_sprint)
            else:
                order(env, Action.left)
        elif turn is not None:
            if rest is not None:
                if distance <= 0:
                    order(env, Action.release_direction, Action.release_sprint)
                    break
            else:
                if speed < 0.1 and near is None:
                    near = (tick - turn) / HZ
                if speed == 0 and halt is None:
                    halt = (tick, distance)
                if speed > 0:
                    halt = None
                if halt and tick - halt[0] >= HZ // 2:
                    break
    else:
        raise RuntimeError(f"Incomplete {name} rep {rep}")
    end = tired
    if rest is not None:
        for _ in range(rest * HZ):
            env.step()
            x, y, tired = read(env)
            speed = hypot(x - prev[0], y - prev[1]) * HZ
            prev = (x, y)
    return dict(
        trial=name,
        rep=rep,
        rest=rest,
        t10=gates[10],
        t20=gates[20],
        t30=gates.get(30),
        t40=gates.get(40),
        approach=1 / (gates[20] - gates[19]),
        maxSide=side,
        peakStepSpeed=peak,
        beyond=furthest - 20 if turn else None,
        near=near,
        stopTime=(halt[0] - turn) / HZ if halt else None,
        stopDistance=halt[1] - 20 if halt else None,
        shuttle=tick / HZ if rest else None,
        startTired=start,
        endTired=end,
        afterRest=tired if rest else None,
        restEndSpeed=speed if rest else None,
    )


def save(name, rows):
    with Path("reports/grf-" + name + ".csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)


def main():
    env = game.GameEnv()
    env.game_config.physics_steps_per_frame = 1
    env.start_game()
    rows = []
    for name, rest in [
        ("sprint", None),
        ("sprint_stop", None),
        ("run_stop", None),
        ("shuttle", 20),
        ("shuttle", 1),
    ]:
        reset(env)
        for rep in range(1, 7 if rest else 2):
            row = trial(env, name, rep, rest)
            rows.append(row)
            print(
                name, rest, rep, row["t20"], row["shuttle"], row["endTired"], flush=True
            )
    save("gates", rows)
    with open("reports/sprints.csv") as f:
        splits = []
        for r in csv.DictReader(f):
            if r["sex"] != "all":
                continue
            m = int(r["m"])
            t = rows[0][f"t{m}"]
            value = (
                t
                if r["metric"] == "elapsed_s"
                else 10 / (t - rows[0].get(f"t{m - 10}", 0))
            )
            splits.append(
                dict(
                    m=m,
                    metric=r["metric"],
                    grf=value,
                    baseline=r["sim"],
                    p10=r["p10"],
                    median=r["median"],
                    p90=r["p90"],
                    inside=float(r["p10"]) <= value <= float(r["p90"]),
                )
            )
        save("splits", splits)


if __name__ == "__main__":
    main()
