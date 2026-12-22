import { movement } from "./learning";
import { datedPriorities, type Priority } from "./undertaking";
import { observe, type Copy } from "./workload";
import type { ScopedAct } from "./situation-memory";

// Never infer an interpersonal value from a shared deadline. A signed
// delay only advances the time component when the actor's own work was
// blocked. Progress on an unavailable or unseen time consequence is zero.
export function weightedReceipt(
  a: ScopedAct,
  copy: Copy | undefined,
  priorities: Priority[],
  ownDeadline: boolean,
) {
  if (!copy) return;
  observe(a, copy); // Validate the record, discard the old joint-objective update.
  const before = a.values[a.action];
  if (before === undefined || !Number.isFinite(before) || a.role !== a.context.role)
    throw Error("Unbound action");
  const aims = datedPriorities(priorities, a.context.actor, a.day);
  const evidence = aims.find((x) => x.serves === "evidence");
  const time = aims.find((x) => x.serves === "timeliness");
  if (!evidence || (ownDeadline && !time)) throw Error("Unsupported task objective");
  const weight = time?.weight ?? 0;
  const missed = !!copy.notice && ownDeadline;
  const reward =
    Math.round(
      (((copy.usable ? evidence.weight : -evidence.weight) - (missed ? weight : 0)) /
        (evidence.weight + weight)) *
        1e9,
    ) / 1e9;
  const after = movement(before, reward, 0.8, 0);
  const delta = Math.round((after - before) * 1e9) / 1e9;
  return {
    reward,
    lesson: delta
      ? {
          id: a.id,
          file: a.file,
          action: a.action,
          day: copy.day,
          usable: copy.usable,
          role: a.role,
          context: a.context,
          late: false,
          before,
          after,
          delta,
        }
      : undefined,
  };
}
