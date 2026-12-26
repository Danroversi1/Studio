import json
import random
import unittest
from unittest import mock

from sims import one_world, world_env
from tests.test_one_johnny import LEARNED, evenings


def start(seed):
    return state_for(seed, one_world.NUMBERS)


def state_for(seed, n):
    state = {**dict.fromkeys(world_env.round24.MODES, ()), "lessons": {world_env.key(["sensitivity", 0.3]): LEARNED}}
    with mock.patch.object(world_env.good_word, "invitations", lambda *_, **__: (None, None, evenings(seed))):
        return world_env.begin(seed, state, n)


def old(seed):
    for tries in range(1, 500):
        rng = random.Random(f"one-world/{seed}/{tries}")
        n = {**one_world.NUMBERS, "cares": one_world.NUMBERS["cares"] * 2 * rng.random()}
        got = one_world.play(rng, evenings(seed), n, {"names": "close"}, LEARNED)
        if got:
            return got


def played(seed, **players):
    world = world_env.World(start(seed))
    while not world.over:
        world.step(players)
    return world


class WorldEnvTest(unittest.TestCase):
    def test_with_no_players_it_is_round_52_draw_for_draw(self):
        for seed in range(12):
            then, world = old(seed), played(seed)
            work = [day["work"] for day in world.record if day["work"]]
            nights = [day["evening"] for day in world.record if day["evening"]]
            for name, rows in (("used", work), ("harm", work), ("shared", nights), ("value", nights), ("faith", nights)):
                metric = {"value": "marie_value", "faith": "marie_faith"}.get(name, name)
                self.assertAlmostEqual(100 * sum(row[name] for row in rows) / len(rows), then[metric])
            self.assertEqual(100.0 * bool(world.aired), then["aired"])
            self.assertEqual(100.0 * bool(world.acted), then["acted"])

    def test_the_same_start_gives_the_same_days(self):
        self.assertEqual(json.dumps(played(3).record), json.dumps(played(3).record))

    def test_johnny_never_sees_what_marie_feels(self):
        seen = []
        played(1, johnny=lambda sees: seen.append(sees) or False)
        self.assertEqual(set(seen[0]), {"who", "day", "hurt", "asks", "nos", "used", "marie_told", "aired"})

    def test_a_newscaster_who_never_airs_it_keeps_it_off_the_air(self):
        self.assertIsNone(played(1, johnny=lambda sees: True, newscaster=lambda sees: False).aired)
        self.assertIsNotNone(played(1, johnny=lambda sees: True, newscaster=lambda sees: True).aired)


if __name__ == "__main__":
    unittest.main()
