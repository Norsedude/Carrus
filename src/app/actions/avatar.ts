"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { sniffImage } from "@/server/vehicles/photos";

const BUCKET = "avatars";
const MAX_BYTES = 2_000_000;
export type AvatarState = { tone?: "success" | "error"; message?: string; url?: string | null };

function objectPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

/** Replace the signed-in user's profile photo. The browser shrinks it to 512px first. */
export async function uploadAvatarAction(_prev: AvatarState, form: FormData): Promise<AvatarState> {
  const user = await getSessionUser();
  if (!user) return { tone: "error", message: "Sign in to change your photo." };
  const file = form.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { tone: "error", message: "Choose a photo." };
  if (file.size > MAX_BYTES) return { tone: "error", message: "That photo is larger than 2 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes.subarray(0, 16));
  if (!kind) return { tone: "error", message: "Use a JPG, PNG or WebP image." };

  const admin = createAdminClient();
  const path = `${user.id}/${randomUUID()}.${kind.ext}`;
  const storage = admin.storage.from(BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType: kind.mime, upsert: false });
  if (error) return { tone: "error", message: "The photo could not be saved. Try again." };
  const url = storage.getPublicUrl(path).data.publicUrl;
  const { data: before } = await admin.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
  const { error: rowError } = await admin.from("profiles").update({ avatar_url: url, updated_at: new Date().toISOString() }).eq("id", user.id);
  if (rowError) {
    await storage.remove([path]);
    return { tone: "error", message: "The photo could not be saved. Try again." };
  }
  const old = objectPath(before?.avatar_url);
  if (old && old.startsWith(`${user.id}/`)) await storage.remove([old]);
  revalidatePath("/", "layout");
  return { tone: "success", message: "Profile photo updated.", url };
}

export async function removeAvatarAction(): Promise<AvatarState> {
  const user = await getSessionUser();
  if (!user) return { tone: "error", message: "Sign in to change your photo." };
  const admin = createAdminClient();
  const { data: before } = await admin.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
  await admin.from("profiles").update({ avatar_url: null, updated_at: new Date().toISOString() }).eq("id", user.id);
  const old = objectPath(before?.avatar_url);
  if (old && old.startsWith(`${user.id}/`)) await admin.storage.from(BUCKET).remove([old]);
  revalidatePath("/", "layout");
  return { tone: "success", message: "Profile photo removed.", url: null };
}
