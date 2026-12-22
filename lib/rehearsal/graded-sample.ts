// Offline only. Shared rehearsal code imports the type, never Node crypto.
import { createHash } from "node:crypto";

export const GRADED_SIZE = 65_536;
export const GRADED_PROTOCOL = "graded-demand-v1";
export function editions(index: number) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= GRADED_SIZE) throw Error("Unknown draw index");
  return { second: index % 10, third: Math.floor(index / 10) % 10 };
}

// State, story labels and control arms never enter the key. A request is
// tied to the original sender, even when the response travels the other way.
export class GradedSample {
  constructor(
    private readonly index: number,
    private readonly reader: string,
    private readonly sender: string,
    private readonly second: string,
    private readonly third: string,
  ) {
    editions(index);
    if (reader === sender || second === third || [reader, sender, second, third].some(v => !v.trim()))
      throw Error("Invalid graded comparison");
    Object.freeze(this);
  }

  private key(channel: "reading" | "update", reader: string, sender: string, request: string) {
    if (reader === sender || !reader.trim() || !sender.trim() || !request.trim())
      throw Error("Invalid demand address");
    return JSON.stringify([GRADED_PROTOCOL, channel, this.index, reader, sender, request]);
  }

  // The audit must use the exact keys used by the simulation. Keep these
  // inside the offline preflight. Only aggregate counts leave the process.
  keys(first: string) {
    return [
      this.key("reading", this.reader, this.sender, first),
      this.key("update", this.reader, this.sender, this.second),
      this.key("update", this.reader, this.sender, this.third),
    ];
  }

  private draw(channel: "reading" | "update", reader: string, sender: string, request: string) {
    const key = this.key(channel, reader, sender, request);
    return createHash("sha256").update(key).digest().readUIntBE(0, 6) / 2 ** 48;
  }

  // New independent channel. Preserve the archived three-key audit.
  // Compare all message kinds for this opportunity against the same draw.
  repair(reader: string, sender: string, original: string, request: string) {
    if (reader === sender || original === request || [reader, sender, original, request].some(v => !v.trim()))
      throw Error("Invalid repair address");
    const key = JSON.stringify(["repair-v1", this.index, reader, sender, original, request]);
    return createHash("sha256").update(key).digest().readUIntBE(0, 6) / 2 ** 48;
  }

  reading(reader: string, sender: string, request: string) {
    return this.draw("reading", reader, sender, request);
  }

  update(reader: string, sender: string, request: string) {
    if (reader !== this.reader || sender !== this.sender || (request !== this.second && request !== this.third))
      return undefined;
    return this.draw("update", reader, sender, request);
  }
}
