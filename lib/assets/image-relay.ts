// Server only. The route has checked the user's reservation and edit permission.
// The destination and declared file facts must all come from that reservation.
import { createHash } from "node:crypto";
import type { StorageAdapter } from "../storage/types";
import { MAX_IMAGE_RELAY_BYTES, sniffImageType } from "./validate";

type Reservation = { key: string; mimeType: string; byteSize: number; expiresAt: string };
type Result = { checksum: string } | { error: string; status: number };

export async function relayImage(
  request: Request, reservation: Reservation, storage: Pick<StorageAdapter, "writeOnce">,
): Promise<Result> {
  const { key, mimeType, byteSize, expiresAt } = reservation;
  if (!(Date.parse(expiresAt) > Date.now())) return { error: "The upload expired. Please upload again.", status: 410 };
  if ((mimeType !== "image/jpeg" && mimeType !== "image/png") || request.headers.get("content-type") !== mimeType) {
    return { error: "Only the reserved PNG or JPEG can be retried.", status: 415 };
  }
  if (!Number.isSafeInteger(byteSize) || byteSize <= 0 || byteSize > MAX_IMAGE_RELAY_BYTES) {
    return { error: "Only images up to 4 MiB can be retried through Studio.", status: 413 };
  }

  // Bound the read even for chunked requests or an incorrect Content-Length.
  const mismatch = { error: "The image size changed. Please upload again.", status: 422 };
  if (!request.body) return mismatch;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(byteSize);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.length > byteSize - offset) {
      await reader.cancel();
      return mismatch;
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  if (offset !== byteSize) return mismatch;
  if (sniffImageType(bytes) !== mimeType) return { error: "The image does not match its file type.", status: 422 };

  // A lost PUT response may mean the file is already there. Allow an existing object
  // only if the subsequent independent checksum matches these exact bytes.
  await storage.writeOnce(key, bytes, mimeType);
  return { checksum: createHash("sha256").update(bytes).digest("hex") };
}
