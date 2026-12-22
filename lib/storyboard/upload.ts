// BROWSER. Upload an image (file or a rendered canvas) through Studio's existing private
// upload flow: reserve → PUT to a signed URL → server verifies the stored bytes. Storage is
// in the cloud (R2); this is not a model call.
import { MAX_IMAGE_RELAY_BYTES } from "../assets/validate";

type Progress = (label: string) => void;

async function readError(res: Response) {
  try { return ((await res.json()) as { error?: string }).error ?? `Upload failed (${res.status}).`; } catch { return `Upload failed (${res.status}).`; }
}

export async function uploadImage(entityId: string, file: Blob, fileName: string, progress?: Progress): Promise<string> {
  const mimeType = file.type === "image/jpeg" ? "image/jpeg" : file.type === "image/png" ? "image/png" : "";
  if (!mimeType) throw new Error(`${fileName}: use a PNG or JPEG image (PNG keeps transparency).`);
  progress?.("Preparing…");
  const reserve = await fetch("/api/assets", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entityId, fileName, mimeType, byteSize: file.size }),
  }).catch(() => { throw new Error("Couldn’t reach Studio to start the upload. Check your connection and try again."); });
  return finishImageUpload(reserve, file, progress);
}

/** Both ordinary artwork and attributed imports retain their original reservation. */
export async function finishImageUpload(reserve: Response, file: Blob, progress?: Progress): Promise<string> {
  if (!reserve.ok) throw new Error(await readError(reserve));
  const { assetId, upload } = (await reserve.json()) as { assetId: string; upload: { url: string; method: string; headers: Record<string, string> } };
  progress?.("Uploading…");
  // A blocked preflight or a lost response rejects fetch. Do not retry an explicit storage denial.
  const put = await fetch(upload.url, { method: upload.method, headers: upload.headers, body: file }).catch(() => null);
  if (put && !put.ok) throw new Error(`Storage refused the upload (${put.status}). Please try again.`);
  if (!put && file.size > MAX_IMAGE_RELAY_BYTES) {
    throw new Error("Couldn’t reach image storage. Retry with an image up to 4 MiB or ask the administrator to check R2 CORS for this Studio address.");
  }
  progress?.(put ? "Checking the file…" : "Retrying through Studio…");
  const fin = await fetch(`/api/assets/${assetId}/complete`, put ? { method: "POST" } : { method: "PUT", body: file })
    .catch(() => { throw new Error("Couldn’t reach Studio to verify the upload. Check your connection and try again."); });
  if (!fin.ok) throw new Error(await readError(fin));
  return assetId;
}

/** A redirected cross-origin image can display but still be unusable on an exportable canvas. */
export function loadCanvasImage(img: HTMLImageElement, assetId: string, onError: () => void) {
  const src = `/api/assets/${encodeURIComponent(assetId)}`;
  img.crossOrigin = "anonymous";
  img.onerror = () => {
    img.onerror = onError;
    img.src = `${src}?canvas=1`;
  };
  img.src = src;
}

/** Natural size of an image file, to place it with the right proportions. */
export function imageSize(file: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve({ w: 1, h: 1 }); URL.revokeObjectURL(url); };
    img.src = url;
  });
}
