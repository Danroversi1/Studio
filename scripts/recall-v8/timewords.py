"""Parse an embedded claim's week-relative scope in the synthetic v8 calendar.

Story Time orders (day, beat). It does not give beats a wall-clock duration.
Only here, Monday = day 1 and one beat = one minute. All dates share a zone.
Do not pass publication, receipt, availability, or archive time to resolve().
In particular, the database end-of-day sentinel is not a clock reading.
"""
import re
from intervals import Stamp, Window, contained

DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()
PHASES = {"morning": (360, 720), "afternoon": (720, 1080), "evening": (1080, 1440)}
HOURS = "zero one two three four five six seven eight nine ten eleven twelve".split()
NUM = HOURS + "thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
VALUES = {n: i for i, n in enumerate(NUM)}
for i, tens in enumerate(("twenty", "thirty", "forty", "fifty"), 2):
    VALUES[tens] = 10*i
    VALUES.update({tens+" "+HOURS[j]: 10*i+j for j in range(1, 10)})
VALUES.update(quarter=15, half=30)
HOUR = r"(?:noon|midday|midnight|[0-9]{1,2}|" + "|".join(HOURS[1:]) + ")"
MIN = r"(?:[0-9]{1,2}|" + "|".join(sorted(VALUES, key=len, reverse=True)) + ")"
CLOCK = re.compile(
    r"(?<![\w:])(?:(?:a )?(?P<offset>" + MIN + r")(?: minutes?)? "
    r"(?P<dir>past|after|to|before|till|until) )?"
    r"(?P<hour>" + HOUR + r")(?:(?P<sep>[:.h])(?P<digits>[0-9]{2})|"
    r" (?P<spoken>(?:oh )?" + MIN + r")| (?P<oclock>o'?clock))?"
    r"(?: *(?P<period>am|pm))?(?![\w:])")
DAY = re.compile(r"\b("+"|".join(DAYS)+r")\b")
PART = re.compile(r"\b(morning|afternoon|evening|night)\b")
UNCERTAIN = re.compile(
    r"\b(?:between|before|after|past|until|since|starting|earlier|later|"
    r"early|late|by then|last|next|yesterday|tomorrow|tonight|today|"
    r"approximately|roughly|almost|shortly|overnight|dawn|dusk|sunrise|sunset|"
    r"midmorning|midafternoon|lunchtime|daybreak|first thing|o'clock|noon|midday|midnight|am|pm)\b"
    r"|\b(?:by|about|around|near|circa|at) +(?:#|[0-9]|"+HOUR+r"\b)"
    r"|\b(?:utc|gmt|[ecmp][sd]t|timezone|time zone|around (?:the )?(?:morning|evening|afternoon))\b"
    r"|\b\d+(?::\d+|[ap]m|h\d+)|\b\d{1,2}[/-]\d{1,2}\b")


def _number(token):
    return int(token) if token.isdigit() else VALUES[token]


def _minutes(m, phase):
    # Resolve the stated hour first, so "ten to noon" means 11:50.
    h, period = m["hour"], m["period"]
    fixed = {"noon": 12, "midday": 12, "midnight": 0}
    if h in fixed:
        if period or m["digits"] or m["spoken"] or m["oclock"]:
            return None
        candidates = [fixed[h]]
    else:
        hour = _number(h)
        if hour > 23 or (period and not 1 <= hour <= 12):
            return None
        if period:
            candidates = [hour % 12 + (12 if period == "pm" else 0)]
        elif hour > 12 or hour == 0 or (len(h) == 2 and m["digits"] and not phase):
            candidates = [hour]
        elif phase and phase != "night":
            candidates = [hour % 12, hour % 12 + 12]
        else:
            return None  # bare "at seven" has no AM/PM grounding
    if m["offset"]:
        if m["digits"] or m["spoken"]:
            return None
        n = _number(m["offset"])
        if not 0 < n < 60:
            return None
        offset = n if m["dir"] in ("past", "after") else -n
    else:
        offset = _number((m["digits"] or m["spoken"] or "0").removeprefix("oh "))
        if offset >= 60:
            return None
    values = [(60*x + offset) % 1440 for x in candidates]
    if phase in PHASES:
        start, end = PHASES[phase]
        values = [x for x in values if start <= x < end]
    if phase == "night":
        values = [x for x in values if x < 360 or x >= 1080]
    return values[0] if len(values) == 1 else None


def _bounds(day, start, end):
    return Window(Stamp(day, start), Stamp(day+end//1440, end%1440))


def resolve(text: str, event: Window | None = None) -> Window | None:
    """Prefer an authoritative embedded claim window consistent with all text.

    Never infer a day from a report date. A narrower supplied scope is usable
    when the text omits precision. Reject contradictory or unsupported scopes.
    """
    if not isinstance(text, str) or not text.strip():
        return None
    if event is not None:
        if (type(event) is not Window or event.start < Stamp(1, 0)
                or event.end > Stamp(8, 0) or max(event.start.beat, event.end.beat) >= 1440):
            return None
    s = " ".join(text.casefold().replace("’", "'").split())
    s = re.sub(r"(?<![a-z])([ap])\.? *m\.?(?![a-z])", r" \1m", s)
    s = re.sub(r"\b(half|quarter)-(past|to)\b", r"\1 \2", s)
    s = re.sub(r"\b(twenty|thirty|forty|fifty)-(?=[a-z])", r"\1 ", s)
    s = " ".join(s.split())
    # A room ID immediately before "ten to noon" must not consume "ten".
    s = re.sub(r"\broom (?:number )?#? *[0-9]+\b", "room identifier", s)
    if re.search(r"\bfrom (?:the )?(?:"+DAY.pattern+r"|morning|afternoon|evening|night|noon|midnight|[0-9])",s):
        return None
    days, phases = DAY.findall(s), PART.findall(s)
    if len(days) > 1 or len(phases) > 1 or (not days and event is None):
        return None
    phase = phases[0] if phases else None
    readings = []
    for m in CLOCK.finditer(s):
        lead = s[:m.start()].rstrip()
        # Room numbers and other bare cardinal modifiers are not clocks.
        if not (m["period"] or m["digits"] or m["offset"] or m["spoken"]
                or m["oclock"] or m["hour"] in ("noon", "midday", "midnight")
                or re.match(r" in the (?:morning|afternoon|evening)\b", s[m.end():])
                or re.match(r" (?:on |that )?(?:"+ "|".join(DAYS)+ r")\b", s[m.end():])
                or re.search(r"\b(?:at|exactly|precisely|struck)\b$", lead)):
            continue
        if re.search(r"\b(about|around|by|near|before|after|almost|from|roughly|circa)$", lead):
            return None
        readings.append(m)
    if len(readings) > 1:
        return None
    rest = s
    if readings:
        m = readings[0]
        start = _minutes(m, phase)
        if start is None:
            return None
        end = start + 1
        rest = s[:m.start()] + " TIME " + s[m.end():]
    elif phase == "night":
        return None
    else:
        start, end = PHASES.get(phase, (0, 1440))
    if UNCERTAIN.search(rest):
        return None
    if (readings or phase) and re.search(r"\b(?:all day|whole day|entire day|all of)\b", rest):
        return None
    if not days and not readings and not phase:
        return event
    day = DAYS.index(days[0]) + 1 if days else event.start.day
    window = _bounds(day, start, end)
    if event is None:
        return window
    return event if contained(event, window) else None


def parse_window(text: str) -> Window | None:
    """Text-only path for explicit weekday scopes in one synthetic week."""
    return resolve(text)
