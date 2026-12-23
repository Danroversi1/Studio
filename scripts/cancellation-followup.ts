// Post-score explanation only. Follow the same agreement past the day of
// the registered protection decision. No new rules, meetings or votes.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import { keyOf } from "../lib/rehearsal/route-experience";
import { witnessed } from "../lib/rehearsal/evening-evidence";
import { playCancellations, reviewKey, type Arm } from "../lib/rehearsal/cancellation-play";
import { scanCancellations, type Scan } from "../lib/rehearsal/cancellation-scan";
import { scoreCancellations } from "../lib/rehearsal/cancellation-score";
import { prepareCancellations } from "./cancellation-registration";
import expected from "../benchmarks/learning-emergence-v10.json";
import control from "../benchmarks/learning-emergence-v10.control.json";
import paired from "../benchmarks/learning-emergence-v10.paired.json";

function explain({ w }: Scan["runs"][number], i: number) {
  const on = playCancellations(w,true);
  const [proof] = paired.cells[i].protection;
  const r = on.reviews.find(r => r.day === proof.day && r.plan.day === proof.booked)!;
  const lesson = r.credits.find(u => u.day === proof.receipt)!;
  const response = on.reactions.find(x => x.source === lesson.source)!.response!.reply;
  const turn = on.choices.find(c => c.act === response)!;
  const booked = on.bookings.find(b => b.plans.includes(r.plan))!;
  const local = playCancellations(w,true,{ ignoreCost:reviewKey(r.plan,r.day) });
  const minus = playCancellations(w,true,{ omit:keyOf(lesson.source) });
  const result = (arm: Arm) => {
    const attempts = arm.evenings.filter(e => same(e.slot.booking,booked));
    if (!attempts.length || attempts[0].day !== proof.day) throw Error();
    return attempts.map(e => witnessed(e)).join(" then ");
  };
  const removeRoute = playCancellations(w,true,{ ignoreAt:keyOf(response) });
  const other = removeRoute.choices.find(c => keyOf(c.act) === keyOf(response))!;
  if (!same(other.basis,turn.basis) || !same(other.before,turn.before) ||
      !same(other.evidence,turn.evidence) || !same(other.order,turn.order)) throw Error();
  return { calendar:i+1, day:turn.act.day, move:turn.act.move, withoutPreference:other.act.move,
    tiedAtTop:Object.values(turn.ranked).filter(v => Math.abs(v-turn.ranked[turn.act.move]) < 1e-8).length,
    keptOn:result(on), ignoreCost:result(local), omitLesson:result(minus),
    firstAttendanceWithoutLesson:minus.visits.find(v => v.act === "attended")?.day ?? null };
}

try {
  const { inputs,pin } = prepareCancellations(readFileSync(0,"utf8"));
  if (!same(pin,expected)) throw Error();
  const scan = scanCancellations(inputs,pin);
  if (!same(scan.summary,control) || !same(scoreCancellations(scan),paired)) throw Error();
  console.table(scan.runs.map(explain));
} catch {
  console.error("Expected the registered opening and verified v10 results. No diagnostics.");
  process.exitCode = 2;
}
