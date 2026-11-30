/** Round profile picture, or initials when there is no photo. */
export function Avatar({ url, name, className = "size-10 text-base" }: { url?: string | null; name: string; className?: string }) {
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "C";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-brand font-display font-semibold text-brand-contrast ${className}`}>{initials}</span>
  );
}
