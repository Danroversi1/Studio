import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { relayImage } from "../../lib/assets/image-relay";
import { MAX_IMAGE_RELAY_BYTES } from "../../lib/assets/validate";
import { finishImageUpload, loadCanvasImage, uploadImage } from "../../lib/storyboard/upload";

const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
const png = new Blob([bytes], { type: "image/png" });
const url = "https://storage.example/signed";
const complete = "/api/assets/asset-1/complete";
const reserve = () => Response.json({
  assetId: "asset-1", upload: { url, method: "PUT", headers: { "Content-Type": png.type, "If-None-Match": "*" } },
});

test("direct image uploads still use the signed headers, then verify without sending bytes again", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null));
  const large = new Blob([new Uint8Array(MAX_IMAGE_RELAY_BYTES + 1)], { type: png.type });
  assert.equal(await finishImageUpload(reserve(), large), "asset-1");
  assert.deepEqual(fetch.mock.calls.map(c => c.arguments), [
    [url, { method: "PUT", headers: { "Content-Type": png.type, "If-None-Match": "*" }, body: large }],
    [complete, { method: "POST" }],
  ]);
});

test("a blocked direct PUT retries the original bytes on the same reservation", async (t) => {
  const calls: [string, RequestInit][] = [];
  t.mock.method(globalThis, "fetch", async (target: string, options: RequestInit) => {
    calls.push([target, options]);
    if (target === "/api/assets") return reserve();
    if (target === url) throw new TypeError("Failed to fetch");
    return Response.json({ ok: true });
  });
  assert.equal(await uploadImage("entity", png, "shot.png"), "asset-1");
  assert.deepEqual(calls.map(([target]) => target), ["/api/assets", url, complete]);
  assert.equal(calls[2][1].method, "PUT");
  assert.equal(calls[2][1].body, png);
});

test("a storage denial or oversized network failure never falls through to completion", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  await assert.rejects(finishImageUpload(reserve(), png), /403/);
  fetch.mock.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
  const large = new Blob([new Uint8Array(MAX_IMAGE_RELAY_BYTES + 1)], { type: png.type });
  await assert.rejects(finishImageUpload(reserve(), large), /4 MiB/);
  assert.equal(fetch.mock.callCount(), 2);
});

test("a retry surfaces completion errors", async (t) => {
  t.mock.method(globalThis, "fetch", async (target: string) => {
    if (target === url) throw new TypeError("Failed to fetch");
    return Response.json({ error: "No longer an editor." }, { status: 403 });
  });
  await assert.rejects(finishImageUpload(reserve(), png), /No longer an editor/);
});

const request = (body = png) => new Request("https://studio.example" + complete, { method: "PUT", body });
const reservation = { key: "reserved", mimeType: png.type, byteSize: png.size, expiresAt: "2099-01-01T00:00:00Z" };

test("relay validates reservation expiry, image signature, type and actual length before writing", async () => {
  const storage = { async writeOnce(): Promise<never> { throw new Error("unexpected write"); } };
  const cases = [
    [png, { expiresAt: "2020-01-01T00:00:00Z" }, 410],
    [png, { byteSize: MAX_IMAGE_RELAY_BYTES + 1 }, 413],
    [png, { byteSize: png.size - 1 }, 422],
    [png, { byteSize: png.size + 1 }, 422],
    [png, { mimeType: "image/jpeg" }, 415],
    [new Blob(["notimage"], { type: png.type }), {}, 422],
    [new Blob(["notimage"], { type: "text/plain" }), { mimeType: "text/plain" }, 415],
  ] as const;
  for (const [body, changes, status] of cases) {
    const result = await relayImage(request(body), { ...reservation, ...changes }, storage);
    assert.ok("error" in result);
    assert.equal(result.status, status);
  }
});

test("relay returns the expected checksum even when the original PUT reached storage", async () => {
  for (const result of ["exists", "written"] as const) {
    const value = await relayImage(request(), reservation, {
      async writeOnce(key, body, type) {
        assert.equal(key, reservation.key);
        assert.deepEqual(body, bytes);
        assert.equal(type, png.type);
        return result;
      },
    });
    assert.deepEqual(value, { checksum: createHash("sha256").update(bytes).digest("hex") });
  }
});

test("an inaccessible canvas redirect retries once through the private asset route", () => {
  const img = {} as HTMLImageElement;
  let failures = 0;
  loadCanvasImage(img, "asset-1", () => { failures++; });
  assert.equal(img.src, "/api/assets/asset-1");
  img.onerror!(new Event("error"));
  assert.equal(img.src, "/api/assets/asset-1?canvas=1");
  img.onerror!(new Event("error"));
  assert.equal(failures, 1);
});
