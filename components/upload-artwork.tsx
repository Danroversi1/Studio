"use client";
// Three-step private upload: reserve (server makes the key) → PUT to a signed URL →
// server verifies the stored bytes and marks the original ready.
import { uploadImage } from "@/lib/storyboard/upload";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

type State = { phase: "idle" } | { phase: "working"; label: string } | { phase: "error"; message: string };

export function UploadArtwork({ entityId }: { entityId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ phase: "idle" });

  async function upload(file: File) {
    try {
      await uploadImage(entityId, file, file.name, (label) => setState({ phase: "working", label }));
      setState({ phase: "idle" });
      router.refresh();
    } catch (e) {
      setState({ phase: "error", message: e instanceof Error ? e.message : "Upload failed." });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="btn cursor-pointer self-start">
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          disabled={state.phase === "working"}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        {state.phase === "working" ? state.label : "Upload artwork"}
      </label>
      <p className="help">
        In Procreate: Share → PNG or JPEG. The original is kept exactly as uploaded; new versions are new uploads.
      </p>
      {state.phase === "error" && <p role="alert" className="text-sm text-danger">{state.message}</p>}
    </div>
  );
}
