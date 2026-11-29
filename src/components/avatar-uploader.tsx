"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { removeAvatarAction, uploadAvatarAction, type AvatarState } from "@/app/actions/avatar";
import { Avatar } from "@/components/avatar";
import { downscaleImage } from "@/lib/client-image";

/** Profile photo with "Change photo" / "Remove". Photos are cropped-to-fit and shrunk to 512px in the browser. */
export function AvatarUploader({ url, name }: { url: string | null; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<AvatarState>({ url });
  const [pending, start] = useTransition();
  const current = state.url === undefined ? url : state.url;

  async function onPick(file: File | undefined) {
    if (!file) return;
    if (file.size > 15_000_000) return setState({ ...state, tone: "error", message: "That photo is too large." });
    const blob = await downscaleImage(file, 512, 0.85);
    const fd = new FormData();
    fd.set("avatar", blob, "avatar.jpg");
    start(async () => {
      const result = await uploadAvatarAction({}, fd);
      setState(result.tone === "success" ? result : { ...result, url: current });
      router.refresh();
    });
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="relative">
        <Avatar url={current} name={name} className="size-20 text-3xl ring-4 ring-snow/20 sm:size-24 sm:text-4xl" />
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full bg-snow text-[#111] shadow-md transition-transform hover:scale-105"
          aria-label="Change profile photo"
        >
          <Camera className="size-4" aria-hidden />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Profile photo" onChange={(e) => onPick(e.target.files?.[0])} />
      </div>
      <div className="min-h-5 text-sm">
        {pending && <p className="text-snow/80">Saving…</p>}
        {!pending && state.message && <p role="status" className={state.tone === "error" ? "text-red-300" : "text-snow/80"}>{state.message}</p>}
        {!pending && current && (
          <button type="button" onClick={() => start(async () => { setState(await removeAvatarAction()); router.refresh(); })} className="mt-1 inline-flex items-center gap-1 text-snow/70 underline underline-offset-4 hover:text-snow">
            <Trash2 className="size-3.5" aria-hidden /> Remove photo
          </button>
        )}
      </div>
    </div>
  );
}
