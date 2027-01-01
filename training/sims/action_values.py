"""Learn what each choice is worth from tries made at random, then act on it under a mandate.

Round 82's search moved 39 weights at once and looked only at whole years. Once "always check" was good enough, moving
the four weights that carry the reports changed nothing he did, so nothing told the search they mattered. Here the
learner first tries every choice at random, whatever it believes, and fits by least squares what each one brought in
return and in wrong findings used. Then one price on a wrong use turns the two into one score, and the lowest price
that keeps to the mandate is found by halving. No step depends on where the learner starts from.

Every finding is tried several times, and only the differences between the tries of one finding count.

Layout of the 39 weights (round 82's): going ahead 0-10, checking 11-21, checking times belief 22-25, warning 26-38.
"""

import numpy

SIZE, SCALE, CERTAIN = 39, 1000.0, 1e6
RELY, CHECK, ASIDE = 0, 1, 2
STEPS, HIGHEST = 12, 8.0  # halvings of the price of a wrong use, from this price down


def check_inputs(x, e):
    """What the check weights 11-25 are multiplied with. x[:, 1] is told, 4 critical, 6 and 7 the two terms."""
    return numpy.c_[x, e, e * x[:, 1], e * x[:, 4], e * (x[:, 6] - x[:, 7])]


def warn_inputs(x, checked):
    return numpy.c_[x, checked, checked * x[:, 4]]


def within(columns, finding):
    """Each column less its mean over the tries of the same finding."""
    _, place, size = numpy.unique(finding, return_inverse=True, return_counts=True)
    out = numpy.empty_like(columns)
    for i, column in enumerate(columns.T):
        out[:, i] = column - (numpy.bincount(place, column) / size)[place]
    return out


def least_squares(inputs, targets):
    square = inputs.T @ inputs
    # A little ridge, so that a column that never varies gets the weight zero.
    return numpy.linalg.solve(square + 1e-6 * len(inputs) * numpy.eye(len(square)), inputs.T @ targets)


def scaled(rely, check, warn):
    weights = numpy.zeros(SIZE)
    weights[:11], weights[11:11 + len(check)], weights[26:] = rely, check, warn
    return [round(float(w), 2) for w in weights * SCALE / max(numpy.abs(weights).max(), 1e-12)]


def learn(play, judge, limit, hears):
    """The policy that returns most with at most `limit` wrong uses per 1,000 findings.

    play(weights, turn) lives the practice worlds with fresh random choices and gives columns: finding (its number),
    x (11 inputs), e, act, could_warn, warned, checked, loss, wrong. judge(weights) gives (wrong uses, loss) per 1,000.
    A learner that doesn't hear gets the same tries. Only the four belief columns are left out.
    """
    got = play([0.0] * SIZE, 0)
    could = got["could_warn"].astype(bool)
    x, told = warn_inputs(got["x"], got["checked"])[could], got["warned"][could][:, None]
    warn = least_squares(numpy.c_[x, told * x], -got["loss"][could])[x.shape[1]:]

    got = play([0.0] * 26 + list(warn * CERTAIN), 1)
    x = got["x"]
    y = check_inputs(x, got["e"]) if hears else x
    inputs = numpy.c_[(got["act"] == RELY)[:, None] * x, (got["act"] == CHECK)[:, None] * y]
    both = within(numpy.c_[inputs, -got["loss"], got["wrong"]], got["finding"])
    worth = least_squares(both[:, :-2], both[:, -2:])  # against setting the finding aside

    def at(price):
        score = worth @ [1.0, -price]
        weights = scaled(score[:11], score[11:], warn)
        harm, loss = judge(weights)
        return {"weights": weights, "selected": [harm, loss], "price": price, "feasible": bool(harm <= limit)}

    tried = [at(0.0)]
    low, high = 0.0, HIGHEST
    for _ in range(0 if tried[0]["feasible"] else STEPS):
        tried.append(at((low + high) / 2))
        low, high = (low, tried[-1]["price"]) if tried[-1]["feasible"] else (tried[-1]["price"], high)

    def order(one):
        harm, loss = one["selected"]
        return (0, loss, harm) if one["feasible"] else (1, harm, loss)

    return min(tried, key=order)
