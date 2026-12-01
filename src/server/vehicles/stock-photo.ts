import { commonsCredit } from "@/server/search/providers/public-demo";
import type { PhotoCredit } from "@/server/search/types";
import { wikimediaJson } from "@/server/wikimedia";

/**
 * Finds a real, freely licensed photo of a vehicle on Wikimedia Commons from
 * its year, make, model and color, for places that would otherwise show no
 * picture: admin review of a listing whose partner has not uploaded photos
 * yet, and the generated demo records. Every result carries its author,
 * license and source link so it can be credited, and is shown as a stock
 * photo, never as the partner's own.
 *
 * Commons tags car photos with the model ("Ford F-150 (fourteenth
 * generation)"), the model year ("2023 Ford trucks") and the color ("Blue
 * Ford pickup trucks"), so candidates are scored on those: right model is
 * required, then closest model year, then matching color. Exterior shots
 * only; interiors, badges, police cars, toys and the like are skipped.
 *
 * Wikimedia rate-limits API clients (see server/wikimedia.ts), so a lookup
 * stops as soon as it has a good match (usually one request), requests are
 * paced and retried after a 429, and results are cached for a day, in memory
 * and in Next's fetch cache.
 */

export type VehicleSpec = { make: string; model: string; year: number; color?: string | null };

type CommonsFile = {
  title: string;
  missing?: boolean;
  imageinfo?: { thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number; extmetadata?: Record<string, { value?: string }> }[];
};

const HIT_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 60 * 60 * 1000;

/** Not a plain exterior photo of an ordinary car. */
const SKIP = /\b(interior|dashboard|cockpit|engine|motor bay|seats?|steering|badge|emblem|logo|wheels?|rims?|tail ?lights?|head ?lights?|grille|trunk|boot|cargo area|police|sheriff|patrol|polic[ií]a|ambulance|fire department|crash|wreck|wrecked|damaged|accident|burned|toy|diecast|die-cast|lego|scale model|miniature|drawing|diagram|advert|brochure|race car|racing|rally|nascar|drift|limousine|taxi|parade|protest|funeral|wedding)\b/i;

/** Words that turn a model name into a different vehicle. */
const SPIN_OFFS = "cross|connect|courier|custom|lightning|prime|ev";

const COLOR_WORDS: Record<string, string> = {
  gray: "gr[ae]y", grey: "gr[ae]y", silver: "silver", black: "black", white: "white", red: "red|maroon", blue: "blue|navy",
  green: "green", yellow: "yellow", orange: "orange", brown: "brown", beige: "beige|tan", gold: "gold", purple: "purple",
};

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (haystack: string, needle: string) => ` ${normalize(haystack)} `.includes(` ${normalize(needle)} `);

/** A year range from "2018", "2018-20", "2018–2020" or the open-ended "2023–". */
function yearRange(start: string, end: string | undefined, dash: boolean): [number, number] {
  const from = Number(start);
  if (!dash) return [from, from];
  if (!end) return [from, 9999];
  return [from, end.length === 2 ? Math.floor(from / 100) * 100 + Number(end) : Number(end)];
}

/**
 * Model years a photo shows, from the title ("2023 Ford F-150 XLT") and the
 * categories ("2023 Ford trucks", "Tesla Model 3 (2023–)"). Other years in a
 * title are usually when the photo was taken, so they are ignored.
 */
export function modelYears(title: string, categories: string[], spec: VehicleSpec): [number, number][] {
  const make = escapeRegExp(spec.make);
  const model = escapeRegExp(spec.model);
  const out: [number, number][] = [];
  for (const m of title.matchAll(new RegExp(`\\b((?:19|20)\\d\\d)(?:\\s*([–-])\\s*((?:19|20)?\\d\\d))?\\s+${make}\\b`, "gi"))) {
    out.push(yearRange(m[1], m[3], !!m[2]));
  }
  for (const c of categories) {
    const byYear = c.match(new RegExp(`^((?:19|20)\\d\\d) ${make}\\b`, "i"));
    if (byYear) out.push(yearRange(byYear[1], undefined, false));
    if (new RegExp(`^${make} ${model}\\b`, "i").test(c)) {
      for (const g of c.matchAll(/\b((?:19|20)\d\d)(?:\s*([–-])\s*((?:19|20)?\d\d)?)?/g)) out.push(yearRange(g[1], g[3], !!g[2]));
    }
  }
  return out;
}

/** How well a Commons file matches the vehicle, or null when it is the wrong car, not free, or not a usable exterior shot. */
export function scorePhoto(file: CommonsFile, spec: VehicleSpec, opts: { lead?: boolean } = {}): number | null {
  const info = file.imageinfo?.[0];
  if (!info?.width || !info.height || !commonsCredit(file)) return null;
  const ratio = info.width / info.height;
  if (info.width < 800 || ratio < 1.2 || ratio > 2.2) return null;

  const title = file.title.replace(/^File:/, "").replace(/\.\w+$/, "");
  const categories = (info.extmetadata?.Categories?.value ?? "").split("|").filter(Boolean);
  const text = `${title} | ${categories.join(" | ")}`;
  if (!has(text, spec.make)) return null;
  if (!has(text, `${spec.make} ${spec.model}`) && !has(title, spec.model)) return null;
  if (SKIP.test(text)) return null;

  let score = 0;
  const base = `${spec.make} ${spec.model}`.toLowerCase();
  if (categories.some((c) => c.toLowerCase() === base || c.toLowerCase().startsWith(`${base} (`))) score += 15;

  const years = modelYears(title, categories, spec);
  if (years.length) {
    const gap = Math.min(...years.map(([from, to]) => (spec.year < from ? from - spec.year : spec.year > to ? spec.year - to : 0)));
    score += gap === 0 ? 40 : gap <= 1 ? 32 : gap <= 3 ? 18 : gap <= 6 ? -10 : -60;
  }

  const color = COLOR_WORDS[(spec.color ?? "").trim().toLowerCase()];
  if (color && new RegExp(`\\b(${color})\\b`, "i").test(text)) score += 25;

  // A different vehicle that shares the name: Corolla Cross, Transit Connect, F-150 Lightning.
  if (new RegExp(`\\b${escapeRegExp(spec.model)}\\s+(${SPIN_OFFS})\\b`, "i").test(title) && !new RegExp(`\\b(${SPIN_OFFS})\\b`, "i").test(spec.model)) score -= 30;

  if (/\bfront\b/i.test(title)) score += 6;
  if (/\b(rear|back)\b/i.test(title)) score -= 8;
  // The lead image of the model's Wikipedia article is chosen by editors to represent it.
  if (opts.lead) score += 20;
  return score;
}

// ------------------------------------------------------------------ network
const IMAGE_INFO = { prop: "imageinfo", iiprop: "url|extmetadata|mime|size", iiurlwidth: "960", iiextmetadatafilter: "LicenseShortName|Artist|LicenseUrl|Categories" };

async function commons(params: Record<string, string>): Promise<CommonsFile[]> {
  const query = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
  const data = (await wikimediaJson(`https://commons.wikimedia.org/w/api.php?${query}`)) as { query?: { pages?: CommonsFile[] } };
  return data.query?.pages ?? [];
}

const search = (terms: string) => commons({ generator: "search", gsrsearch: `${terms} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "40", ...IMAGE_INFO });

/** The lead image of the model's English Wikipedia article, if it has one. */
async function leadImage(spec: VehicleSpec): Promise<CommonsFile[]> {
  const query = new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", titles: `${spec.make} ${spec.model}`, prop: "pageimages", piprop: "name" });
  const data = (await wikimediaJson(`https://en.wikipedia.org/w/api.php?${query}`)) as { query?: { pages?: { pageimage?: string }[] } };
  const name = data.query?.pages?.[0]?.pageimage;
  return name ? commons({ titles: `File:${name}`, ...IMAGE_INFO }) : [];
}

/** Right model year and color: good enough to stop looking. */
const GREAT = 65;
/** Right model year: good enough to skip the Wikipedia fallback. */
const GOOD = 55;

async function lookup(spec: VehicleSpec): Promise<PhotoCredit | null> {
  const best = { score: -Infinity, file: null as CommonsFile | null };
  const consider = (files: CommonsFile[], lead = false) => {
    for (const file of files) {
      const score = scorePhoto(file, spec, { lead });
      if (score !== null && score > best.score) Object.assign(best, { score, file });
    }
  };
  const name = `"${spec.make} ${spec.model}"`;
  // Usually one request: the color search finds the right year too.
  if (spec.color) consider(await search(`${name} ${spec.color}`));
  if (best.score < GREAT) consider(await search(`${name} ${spec.year}`));
  if (best.score < GOOD) consider(await leadImage(spec), true);
  return best.file && best.score > 0 ? commonsCredit(best.file) : null;
}

const cache = new Map<string, { at: number; ttl: number; value: Promise<PhotoCredit | null> }>();

/**
 * A matching photo of the vehicle, or null when Commons has none that fits.
 * Throws when Wikimedia cannot be reached, so callers can tell "no photo
 * exists" from "try again later".
 */
export function findVehiclePhoto(spec: VehicleSpec): Promise<PhotoCredit | null> {
  const key = [spec.year, spec.make, spec.model, spec.color ?? ""].map((part) => normalize(String(part))).join("|");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value;
  const value = lookup(spec);
  const entry = { at: Date.now(), ttl: HIT_MS, value };
  cache.set(key, entry);
  value.then((photo) => { if (!photo) entry.ttl = MISS_MS; }, () => cache.delete(key));
  return value;
}

/** Like findVehiclePhoto, but null on network trouble too: for pages that must render regardless. */
export function stockPhoto(spec: VehicleSpec): Promise<PhotoCredit | null> {
  return findVehiclePhoto(spec).catch(() => null);
}
