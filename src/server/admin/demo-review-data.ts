import "server-only";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { commonsCredit } from "@/server/search/providers/public-demo";
import type { PhotoCredit } from "@/server/search/types";
import type { PolicyFormula } from "@/server/pricing/pricing";
import { calculatePrice } from "@/server/pricing/pricing";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { Db } from "@/server/vehicles/repository";
import { findVehiclePhoto } from "@/server/vehicles/stock-photo";
import { wikimediaJson, wikimediaUserAgent } from "@/server/wikimedia";

/**
 * Fake records that fill the administrator's review queues for demos:
 * partner applications (fleets and individual hosts), listings awaiting
 * approval, and fee disputes on returned trips (F8, D-054 to D-056).
 *
 * Every person here is fictional and signs in nowhere; their emails all start
 * with "review." under @carrus.demo, which is how removal finds them again.
 * Disputes go through the real file_dispute function, so the 7-day window,
 * the fee hold and the admin inbox notices behave exactly as for a customer.
 */

const EMAIL_PREFIX = "review.";
const EMAIL_DOMAIN = "@carrus.demo";
const TZ = "America/Los_Angeles";
const DAY = 86_400_000;
const SJC = { label: "San José Mineta International Airport (SJC)", lat: 37.3639, lng: -121.9289 };
const SAN_JOSE = { label: "San Jose, CA", lat: 37.3382, lng: -121.8863 };

type Kind = "individual" | "company";
type VehicleType = "Sedan" | "SUV" | "Sports" | "Luxury" | "Minivan" | "Van" | "Truck";
/**
 * photo: our own picture under public/ ("/vehicles/...") or a Wikimedia
 * Commons file ("File:...") picked to match the car's model, year and color.
 * A car with neither gets one from findVehiclePhoto.
 */
type Car = { make: string; model: string; year: number; color: string; type: VehicleType; seats: number; daily: number; photo?: string; description: string };

/** Applicants still waiting for verification (HLR-A-01). */
const APPLICANTS: { slug: string; name: string; kind: Kind; fleet: number; phone: string; daysAgo: number; notes: string }[] = [
  { slug: "peninsula-fleet", name: "Peninsula Fleet Rentals", kind: "company", fleet: 40, phone: "650-555-0142", daysAgo: 4, notes: "Airport rental operator at SFO and SJC since 2015. 40 late-model sedans and SUVs, commercially insured, maintained in our own shop. Business license BL-2019-04471." },
  { slug: "golden-state-share", name: "Golden State Car Share", kind: "company", fleet: 12, phone: "408-555-0177", daysAgo: 3, notes: "Neighborhood car share in Santa Clara and Sunnyvale. Keyless pickup from two lots; we would list our hybrid sedans first." },
  { slug: "valley-truck-van", name: "Valley Truck & Van Hire", kind: "company", fleet: 18, phone: "408-555-0109", daysAgo: 2, notes: "Pickup trucks and 12- to 15-passenger vans for moves and group trips. DOT registered; vans have backup cameras." },
  { slug: "redwood-executive", name: "Redwood Executive Cars", kind: "company", fleet: 8, phone: "650-555-0191", daysAgo: 1, notes: "Luxury sedans and SUVs for business travel, delivered to Palo Alto and Menlo Park offices." },
  { slug: "maria-gonzalez", name: "Maria Gonzalez", kind: "individual", fleet: 1, phone: "408-555-0123", daysAgo: 2, notes: "I would like to rent out my 2022 Honda Odyssey on weekends. Garaged in Willow Glen, non-smoking, car seats available on request." },
  { slug: "tom-nguyen", name: "Tom Nguyen", kind: "individual", fleet: 2, phone: "669-555-0158", daysAgo: 0, notes: "Two cars: a 2021 Toyota Prius and a 2019 Mazda CX-5. Available most weekdays; I work from home near Japantown." },
];

/** Verified hosts whose new listings wait for approval, and who host the disputed trips. */
const HOSTS: { slug: string; name: string; kind: Kind; fleet: number; phone: string; pending: Car[] }[] = [
  {
    slug: "coastline-fleet", name: "Coastline Fleet Co.", kind: "company", fleet: 25, phone: "831-555-0110",
    pending: [
      { make: "Chevrolet", model: "Tahoe", year: 2024, color: "Black", type: "SUV", seats: 7, daily: 135, photo: "File:2024 Chevrolet Tahoe 5.3 Z71 V8, front right, 06-16-2024.jpg", description: "Full-size three-row SUV with captain's chairs. Roof rails and a hitch for bike racks." },
      { make: "Toyota", model: "Camry", year: 2025, color: "Silver", type: "Sedan", seats: 5, daily: 58, photo: "File:2025 Toyota Camry Hybrid LE in Celestial Silver Metallic, front left.jpg", description: "Hybrid sedan, about 50 mpg. Apple CarPlay and Android Auto." },
      { make: "Chrysler", model: "Pacifica", year: 2024, color: "White", type: "Minivan", seats: 7, daily: 92, photo: "File:2024 Chrysler Pacifica Touring L RoadTripper in Bright White, front left.jpg", description: "Minivan with Stow 'n Go seating. Two child seats available at pickup." },
    ],
  },
  {
    slug: "silicon-valley-motors", name: "Silicon Valley Motors", kind: "company", fleet: 30, phone: "408-555-0166",
    pending: [
      { make: "Ford", model: "F-150", year: 2023, color: "Blue", type: "Truck", seats: 5, daily: 110, photo: "File:2023 Ford F-150 SuperCrew Pick-Up (52810350195).jpg", description: "Crew cab pickup with a bed liner and tie-downs. Good for moving day." },
      { make: "Ford", model: "Transit", year: 2024, color: "White", type: "Van", seats: 12, daily: 145, photo: "File:2020 Ford Transit 350 XLT Passenger Van in Oxford White, Front Right, 05-21-2022.jpg", description: "Twelve-passenger van with rear air conditioning. Requires drivers 25 and older." },
    ],
  },
  {
    slug: "marcus-reed", name: "Marcus Reed", kind: "individual", fleet: 2, phone: "408-555-0135",
    pending: [
      { make: "BMW", model: "M2", year: 2025, color: "Blue", type: "Sports", seats: 4, daily: 139, photo: "/vehicles/bmw-m2.jpg", description: "My own M2 in Portimao blue, automatic. Garaged downtown; no track use." },
    ],
  },
  {
    slug: "jasmine-patel", name: "Jasmine's Garage", kind: "individual", fleet: 3, phone: "669-555-0184",
    pending: [
      { make: "Land Rover", model: "Defender", year: 2024, color: "Green", type: "SUV", seats: 5, daily: 175, photo: "/vehicles/land-rover-defender.jpg", description: "Defender 110 with all-terrain tires. Dogs welcome with a seat cover, which I provide." },
      { make: "Ford", model: "Mustang", year: 2023, color: "Gray", type: "Sports", seats: 4, daily: 79, photo: "/vehicles/ford-mustang.jpg", description: "Convertible EcoBoost. Top goes down in about ten seconds." },
      { make: "Toyota", model: "Corolla", year: 2022, color: "Red", type: "Sedan", seats: 5, daily: 44, photo: "File:2021 Toyota Corolla Altis 1.8 red front view in Brunei.jpg", description: "Economical commuter car with adaptive cruise control." },
    ],
  },
];

const CUSTOMERS: Record<string, string> = {
  "priya-raman": "Priya Raman",
  "daniel-kim": "Daniel Kim",
  "sofia-alvarez": "Sofia Alvarez",
  "elijah-brooks": "Elijah Brooks",
  "aisha-okafor": "Aisha Okafor",
  "jordan-lee": "Jordan Lee",
};

type Fuel = "Full" | "3/4" | "1/2" | "1/4" | "Empty";
type Clean = "Clean" | "Light dirt" | "Dirty";
const QUARTERS: Record<Fuel, number> = { Full: 4, "3/4": 3, "1/2": 2, "1/4": 1, Empty: 0 };

/**
 * Returned trips with fees, each disputed by its customer. Fees follow the
 * policy in return_inspection.sql: $20 per quarter tank below pickup; $50
 * cleaning only when returned Dirty and not already Dirty at pickup.
 */
const TRIPS: {
  reference: string; host: string; customer: string; car: Car; days: number; returnedDaysAgo: number;
  pickup: { fuel: Fuel; clean: Clean }; returned: { fuel: Fuel; clean: Clean; damage?: "None" | "Minor" };
  disputes: { kind: "fuel" | "cleaning"; reason: string }[];
}[] = [
  {
    reference: "CR-900101", host: "coastline-fleet", customer: "priya-raman", days: 3, returnedDaysAgo: 2,
    car: { make: "Ford", model: "Explorer", year: 2024, color: "White", type: "SUV", seats: 7, daily: 84, photo: "/vehicles/ford-explorer.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Clean" }, returned: { fuel: "Full", clean: "Dirty" },
    disputes: [{ kind: "cleaning", reason: "We vacuumed the seats and floor mats at a gas station about an hour before returning it. What looks like dirt in the return photo is the shadow from the garage lights, not stains." }],
  },
  {
    reference: "CR-900102", host: "silicon-valley-motors", customer: "daniel-kim", days: 4, returnedDaysAgo: 1,
    car: { make: "Toyota", model: "Land Cruiser", year: 2024, color: "Silver", type: "SUV", seats: 7, daily: 98, photo: "/vehicles/toyota-land-cruiser.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Clean" }, returned: { fuel: "1/4", clean: "Clean" },
    disputes: [{ kind: "fuel", reason: "I filled the tank at the Chevron on Airport Blvd ten minutes before drop-off and have the receipt. The gauge takes a minute to settle after a fill-up, so the return photo was taken too early." }],
  },
  {
    reference: "CR-900103", host: "marcus-reed", customer: "sofia-alvarez", days: 2, returnedDaysAgo: 4,
    car: { make: "Ford", model: "Mustang", year: 2024, color: "Gray", type: "Sports", seats: 4, daily: 46, photo: "/vehicles/ford-mustang.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Clean" }, returned: { fuel: "3/4", clean: "Clean" },
    disputes: [{ kind: "fuel", reason: "The pickup photo was taken with the engine off. Once I started the car the needle sat just under full, and I returned it at exactly the level I received it." }],
  },
  {
    reference: "CR-900104", host: "jasmine-patel", customer: "elijah-brooks", days: 5, returnedDaysAgo: 3,
    car: { make: "Land Rover", model: "Defender", year: 2025, color: "Green", type: "SUV", seats: 5, daily: 189, photo: "/vehicles/land-rover-defender.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Light dirt" }, returned: { fuel: "Full", clean: "Dirty" },
    disputes: [{ kind: "cleaning", reason: "The listing says dogs are welcome. There was some fur on the back seat cover, which is normal use, and the car already had light dirt when I picked it up." }],
  },
  {
    reference: "CR-900105", host: "coastline-fleet", customer: "aisha-okafor", days: 3, returnedDaysAgo: 5,
    car: { make: "Toyota", model: "Camry", year: 2024, color: "Black", type: "Sedan", seats: 5, daily: 55, photo: "File:2022 Toyota Camry Hybrid XLE in Midnight Black Metallic, Front Right, 12-25-2021.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Clean" }, returned: { fuel: "Empty", clean: "Dirty", damage: "Minor" },
    disputes: [{ kind: "fuel", reason: "The low-fuel light came on about 20 miles after pickup, so the tank cannot have been full. Please compare the pickup fuel gauge photo with the odometer." }],
  },
  {
    reference: "CR-900106", host: "silicon-valley-motors", customer: "jordan-lee", days: 2, returnedDaysAgo: 6,
    car: { make: "BMW", model: "M2", year: 2025, color: "Blue", type: "Sports", seats: 4, daily: 129, photo: "/vehicles/bmw-m2.jpg", description: "" },
    pickup: { fuel: "Full", clean: "Clean" }, returned: { fuel: "1/2", clean: "Dirty" },
    disputes: [
      { kind: "cleaning", reason: "Some beach sand in the footwells is light dirt, which the fee policy treats as normal wear. Nothing was stained or spilled." },
      { kind: "fuel", reason: "I returned it at 3/4, not 1/2. Zoom in on the return photo: the needle is on the third mark." },
    ],
  },
];

/**
 * Real, freely licensed photos for the inspection records (credited on the
 * admin overview): a full and a low fuel gauge, and front and back seats.
 */
export const INSPECTION_PHOTOS = {
  fuelFull: "File:Car Fuel Gauge - Full Gas Tank (52958977635).jpg",
  fuelLow: "File:Fuel Gauge running on empty.jpg",
  frontSeats: "File:Gfp-kia-optima-front-seats.jpg",
  backSeats: "File:Gfp-back-seats-kia-optima.jpg",
} as const;
type Media = { commons: Map<string, PhotoCredit>; found: Map<Car, PhotoCredit> };

/**
 * Looks up every Commons photo the demo uses (inspection photos and car
 * photos, license-checked) in one request, and finds a matching photo for
 * any car that has none. Throws if any is missing, before anything is written.
 */
async function loadMedia(): Promise<Media> {
  const cars = [...HOSTS.flatMap((h) => h.pending), ...TRIPS.map((t) => t.car)];
  const titles = [...new Set([...Object.values(INSPECTION_PHOTOS), ...cars.flatMap((c) => (c.photo?.startsWith("File:") ? [c.photo] : []))])];
  const params = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", titles: titles.join("|"),
    prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "960", iiextmetadatafilter: "LicenseShortName|Artist|LicenseUrl",
  });
  const data = (await wikimediaJson(`https://commons.wikimedia.org/w/api.php?${params}`)) as {
    query?: { pages?: Parameters<typeof commonsCredit>[0][]; normalized?: { from: string; to: string }[] };
  };
  const commons = new Map<string, PhotoCredit>();
  for (const page of data.query?.pages ?? []) {
    const credit = commonsCredit(page);
    if (credit) commons.set(page.title, credit);
  }
  for (const { from, to } of data.query?.normalized ?? []) if (commons.has(to)) commons.set(from, commons.get(to)!);
  for (const title of titles) if (!commons.has(title)) throw new Error(`Demo photo ${title} is not available on Wikimedia Commons`);

  const found = new Map<Car, PhotoCredit>();
  for (const car of cars) {
    if (car.photo || found.has(car)) continue;
    const photo = await findVehiclePhoto(car);
    if (!photo) throw new Error(`No photo of a ${car.year} ${car.make} ${car.model} was found on Wikimedia Commons`);
    found.set(car, photo);
  }
  return { commons, found };
}

/** A car's listing photo: our own picture, its chosen Commons photo, or the one findVehiclePhoto matched. */
function carPhoto(car: Car, media: Media): { url: string; credit?: PhotoCredit } {
  if (car.photo?.startsWith("/")) return { url: car.photo };
  const credit = car.photo ? media.commons.get(car.photo) : media.found.get(car);
  if (!credit) throw new Error(`No photo is available for the demo ${car.make} ${car.model}`);
  return { url: credit.url, credit };
}

const creditLine = (c: PhotoCredit) => `Photo: ${c.author}, ${c.license}, via Wikimedia Commons.`;

const bytesCache = new Map<string, Promise<Uint8Array>>();
/** Image bytes from public/ (our own car photos) or from Wikimedia. */
function imageBytes(url: string): Promise<Uint8Array> {
  let p = bytesCache.get(url);
  if (!p) {
    p = url.startsWith("/")
      ? readFile(join(process.cwd(), "public", url.replace(/^\/+/, ""))).then((b) => new Uint8Array(b))
      : fetch(url, { headers: { "User-Agent": wikimediaUserAgent() }, signal: AbortSignal.timeout(15_000) }).then(async (r) => {
          if (!r.ok) throw new Error(`photo download failed (${r.status})`);
          return new Uint8Array(await r.arrayBuffer());
        });
    p.catch(() => bytesCache.delete(url));
    bytesCache.set(url, p);
  }
  return p;
}

const email = (slug: string) => `${EMAIL_PREFIX}${slug}${EMAIL_DOMAIN}`;
const isDemoEmail = (e?: string) => !!e && e.startsWith(EMAIL_PREFIX) && e.endsWith(EMAIL_DOMAIN);
const code = () => `DR-${randomBytes(3).toString("hex").toUpperCase()}`;
const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000);

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

/** All fake review users by email (they are few, but the project may have many real users). */
async function demoUsers(db: Db): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`list users: ${error.message}`);
    for (const u of data.users) if (isDemoEmail(u.email)) out.set(u.email!, u.id);
    if (data.users.length < 200) break;
  }
  return out;
}

async function ensureUser(db: Db, users: Map<string, string>, slug: string, name: string): Promise<string> {
  const address = email(slug);
  const existing = users.get(address);
  if (existing) return existing;
  // A random password nobody knows: these people exist only as records to review.
  const { data, error } = await db.auth.admin.createUser({
    email: address,
    password: randomBytes(24).toString("base64url"),
    email_confirm: true,
    user_metadata: { display_name: name, demo_review: true },
  });
  if (error || !data.user) throw new Error(`create ${address}: ${error?.message}`);
  users.set(address, data.user.id);
  return data.user.id;
}

async function insertVehicle(
  db: Db, media: Media, partnerId: string, providerId: string, policyId: string, car: Car,
  status: "pending_review" | "archived", place: typeof SJC, offset: number, createdAt: Date,
) {
  const photo = carPhoto(car, media);
  const base = car.description || `${car.year} ${car.make} ${car.model}. Demo record for reviewing disputes; not listed in search.`;
  const v = await must(db.from("vehicles").insert({
    public_code: code(), partner_id: partnerId, provider_id: providerId, pricing_policy_id: policyId,
    make: car.make, model: car.model, year: car.year, color: car.color, vehicle_type: car.type, seats: car.seats,
    transmission: "Automatic", time_zone: TZ, daily_rate_cents: car.daily * 100, booking_mode: "instant",
    description: photo.credit ? `${base} ${creditLine(photo.credit)}` : base,
    location_label: place.label, latitude: place.lat + offset * 0.003, longitude: place.lng + offset * 0.004,
    lifecycle_status: status, approved_at: status === "archived" ? createdAt.toISOString() : null, created_at: createdAt.toISOString(),
  }).select("id, public_code").single(), `vehicle ${car.make} ${car.model}`);
  await must(db.from("vehicle_photos").insert({ vehicle_id: v!.id, storage_path: photo.url, position: 0, is_primary: true }), "vehicle photo");
  if (status === "pending_review") {
    await must(db.from("availability_windows").insert({ vehicle_id: v!.id, start_at: new Date().toISOString(), end_at: new Date(Date.now() + 180 * DAY).toISOString() }), "availability");
  }
  return { ...v!, photoUrl: photo.url };
}

/** One inspection with three real photos: the car itself, its fuel gauge and its interior. */
async function inspect(db: Db, media: Media, carPhotoUrl: string, bookingId: string, stage: "pickup" | "return", by: string, role: "customer" | "partner", at: Date, s: { fuel: Fuel; clean: Clean; damage?: "None" | "Minor" }) {
  const urls = {
    exterior: carPhotoUrl,
    fuel_gauge: media.commons.get(s.fuel === "Full" ? INSPECTION_PHOTOS.fuelFull : INSPECTION_PHOTOS.fuelLow)!.url,
    interior: media.commons.get(stage === "pickup" ? INSPECTION_PHOTOS.frontSeats : INSPECTION_PHOTOS.backSeats)!.url,
  };
  const inspection = await must(db.from("inspections").insert({
    booking_id: bookingId, stage, performed_by: by, performed_role: role,
    exterior_damage: s.damage ?? "None", fuel_level: s.fuel, cleanliness: s.clean,
    acknowledged_at: at.toISOString(), created_at: at.toISOString(),
  }).select("id").single(), `${stage} inspection`);
  for (const category of ["exterior", "fuel_gauge", "interior"] as const) {
    const path = `${bookingId}/${stage}/demo-${category}.jpg`;
    const bytes = await imageBytes(urls[category]);
    const up = await db.storage.from("inspection-photos").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
    if (up.error) throw new Error(`${stage} photo: ${up.error.message}`);
    await must(db.from("inspection_photos").insert({ inspection_id: inspection!.id, category, storage_path: path, content_type: "image/jpeg", size_bytes: bytes.length, uploaded_at: at.toISOString() }), `${stage} photo row`);
  }
}

/** Adds whatever is missing and returns a one-line summary. Safe to run again. */
export async function generateDemoReviewData(db: Db): Promise<string> {
  // Real photos only: if Wikimedia Commons cannot be reached, stop before writing anything.
  const media = await loadMedia().catch((error: unknown) => {
    throw new Error(`Demo photos could not be loaded (${error instanceof Error ? error.message : "network error"}). Nothing was added; try again.`);
  });
  const users = await demoUsers(db);
  const [provider, policy] = await Promise.all([
    must(db.from("providers").select("id").eq("adapter_key", "carrus").single(), "provider"),
    must(db.from("pricing_policies").select("id, key, version, formula").eq("key", "flat-fees").eq("version", 1).single(), "pricing policy"),
  ]);
  const pricing = { id: policy!.id, key: policy!.key, version: policy!.version, formula: policy!.formula as unknown as PolicyFormula };
  let applications = 0, listings = 0, disputes = 0;

  for (const a of APPLICANTS) {
    const owner = await ensureUser(db, users, a.slug, a.name);
    const { data: existing } = await db.from("partners").select("id").eq("owner_user_id", owner).maybeSingle();
    if (existing) continue;
    const at = ago(a.daysAgo, 3 + a.fleet % 7).toISOString();
    const p = await must(db.from("partners").insert({ owner_user_id: owner, kind: a.kind, display_name: a.name, verification_status: "pending", created_at: at }).select("id").single(), `applicant ${a.name}`);
    await must(db.from("partner_applications").insert({ partner_id: p!.id, contact_email: email(a.slug), contact_phone: a.phone, fleet_size: a.fleet, notes: a.notes, submitted_at: at }), "application");
    applications++;
  }

  const hostIds: Record<string, { partnerId: string; ownerId: string; name: string }> = {};
  for (const [i, h] of HOSTS.entries()) {
    const owner = await ensureUser(db, users, h.slug, h.name);
    let { data: partner } = await db.from("partners").select("id").eq("owner_user_id", owner).maybeSingle();
    const fresh = !partner;
    if (!partner) {
      partner = await must(db.from("partners").insert({ owner_user_id: owner, kind: h.kind, display_name: h.name, verification_status: "verified", created_at: ago(60 + i * 15).toISOString() }).select("id").single(), `host ${h.name}`);
      await must(db.from("partner_applications").insert({ partner_id: partner!.id, contact_email: email(h.slug), contact_phone: h.phone, fleet_size: h.fleet, submitted_at: ago(61 + i * 15).toISOString(), reviewed_at: ago(60 + i * 15).toISOString(), notes: "Demo host" }), "host application");
      await must(db.from("user_roles").upsert({ user_id: owner, role: "partner" }, { onConflict: "user_id,role", ignoreDuplicates: true }), "partner role");
    }
    hostIds[h.slug] = { partnerId: partner!.id, ownerId: owner, name: h.name };
    if (!fresh) continue;
    for (const [j, car] of h.pending.entries()) {
      await insertVehicle(db, media, partner!.id, provider!.id, pricing.id, car, "pending_review", j % 2 ? SAN_JOSE : SJC, i * 3 + j - 4, ago(2 - j * 0.5, i));
      listings++;
    }
  }

  for (const [i, t] of TRIPS.entries()) {
    const { data: done } = await db.from("bookings").select("id").eq("reference", t.reference).maybeSingle();
    if (done) continue;
    const host = hostIds[t.host];
    const customerId = await ensureUser(db, users, t.customer, CUSTOMERS[t.customer]);
    const returnedAt = ago(t.returnedDaysAgo, 2 + i);
    const pickupAt = new Date(returnedAt.getTime() - t.days * DAY);
    const vehicle = await insertVehicle(db, media, host.partnerId, provider!.id, pricing.id, t.car, "archived", SJC, i - 3, ago(90));
    const price = calculatePrice({ dailyRateCents: t.car.daily * 100, pickupAt, returnAt: returnedAt, policy: pricing });
    const snapshot: VehicleSnapshot = {
      vehicleId: vehicle.id, publicCode: vehicle.public_code, make: t.car.make, model: t.car.model, year: t.car.year,
      color: t.car.color, vehicleType: t.car.type, seats: t.car.seats, transmission: "Automatic",
      locationLabel: SJC.label, timeZone: TZ, dailyRateCents: t.car.daily * 100, pricingPolicyId: pricing.id,
      partnerId: host.partnerId, partnerName: host.name, bookingMode: "instant", cancellationPolicy: "free_24h",
      photoUrl: vehicle.photoUrl,
    };
    const booking = await must(db.from("bookings").insert({
      reference: t.reference, customer_id: customerId, partner_id: host.partnerId, vehicle_id: vehicle.id,
      pickup_at: pickupAt.toISOString(), return_at: returnedAt.toISOString(), state: "completed",
      total_cents: price.totalCents, price_snapshot: JSON.parse(JSON.stringify(price)), vehicle_snapshot: snapshot,
      contact_name: CUSTOMERS[t.customer], contact_phone: `408-555-01${String(60 + i).padStart(2, "0")}`,
      created_at: ago(t.returnedDaysAgo + t.days + 6).toISOString(), ready_at: pickupAt.toISOString(), returned_at: returnedAt.toISOString(),
    }).select("id").single(), `trip ${t.reference}`);
    await must(db.from("occupancy").insert({ vehicle_id: vehicle.id, kind: "booking", booking_id: booking!.id, period: `[${pickupAt.toISOString()},${returnedAt.toISOString()})`, active: false }), "occupancy");
    await inspect(db, media, vehicle.photoUrl, booking!.id, "pickup", customerId, "customer", pickupAt, t.pickup);
    await inspect(db, media, vehicle.photoUrl, booking!.id, "return", host.ownerId, "partner", returnedAt, t.returned);

    const quarters = QUARTERS[t.pickup.fuel] - QUARTERS[t.returned.fuel];
    const fees = [
      ...(quarters > 0 ? [{ kind: "fuel" as const, amount_cents: quarters * 2000, reason: `Fuel level ${t.pickup.fuel} at pickup, ${t.returned.fuel} at return: ${quarters} quarter tank${quarters === 1 ? "" : "s"} × $20.00` }] : []),
      ...(t.returned.clean === "Dirty" && t.pickup.clean !== "Dirty" ? [{ kind: "cleaning" as const, amount_cents: 5000, reason: `Returned Dirty (${t.pickup.clean} at pickup)` }] : []),
    ];
    await must(db.from("booking_charges").insert(fees.map((f) => ({ ...f, booking_id: booking!.id, status: "charged", created_at: returnedAt.toISOString() }))), "return fees");
    for (const d of t.disputes) {
      const { error } = await db.rpc("file_dispute", { _actor: customerId, _booking: booking!.id, _charge_kind: d.kind, _reason: d.reason });
      if (error) throw new Error(`dispute on ${t.reference}: ${error.message}`);
      disputes++;
    }
  }

  if (applications + listings + disputes === 0) return "The demo review data is already there. Remove it first to start over.";
  return `Added ${applications} partner application${applications === 1 ? "" : "s"}, ${listings} listing${listings === 1 ? "" : "s"} awaiting review and ${disputes} dispute${disputes === 1 ? "" : "s"}.`;
}

const ids = <T extends { id: string }>(rows: T[] | null) => (rows ?? []).map((r) => r.id);

/** Deletes everything generateDemoReviewData made (and anything booked on its listings). */
export async function removeDemoReviewData(db: Db): Promise<string> {
  const users = [...(await demoUsers(db)).values()];
  if (users.length === 0) return "There is no demo review data to remove.";
  const partners = ids(await must(db.from("partners").select("id").in("owner_user_id", users), "partners"));
  const vehicles = partners.length ? ids(await must(db.from("vehicles").select("id").in("partner_id", partners), "vehicles")) : [];
  const byVehicle = vehicles.length ? ids(await must(db.from("bookings").select("id").in("vehicle_id", vehicles), "bookings")) : [];
  const byCustomer = ids(await must(db.from("bookings").select("id").in("customer_id", users), "bookings"));
  const bookings = [...new Set([...byVehicle, ...byCustomer])];
  const quotes = vehicles.length ? ids(await must(db.from("quotes").select("id").in("vehicle_id", vehicles), "quotes")) : [];

  if (bookings.length) {
    const photos: string[] = [];
    for (const b of bookings) {
      for (const stage of ["pickup", "return"]) {
        const { data } = await db.storage.from("inspection-photos").list(`${b}/${stage}`, { limit: 100 });
        photos.push(...(data ?? []).map((f) => `${b}/${stage}/${f.name}`));
      }
    }
    if (photos.length) await db.storage.from("inspection-photos").remove(photos);
    await must(db.from("payments").delete().in("booking_id", bookings), "remove payments");
    await must(db.from("booking_attempts").delete().in("result_booking_id", bookings), "remove booking attempts");
    await must(db.from("occupancy").delete().in("booking_id", bookings), "remove occupancy");
    await must(db.from("bookings").delete().in("id", bookings), "remove trips");
  }
  if (quotes.length) {
    await must(db.from("booking_attempts").delete().in("quote_id", quotes), "remove booking attempts");
    await must(db.from("quotes").delete().in("id", quotes), "remove quotes");
  }
  if (vehicles.length) {
    await must(db.from("occupancy").delete().in("vehicle_id", vehicles), "remove occupancy");
    await must(db.from("vehicles").delete().in("id", vehicles), "remove listings");
  }
  if (partners.length) await must(db.from("partners").delete().in("id", partners), "remove partners");
  for (const id of users) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) throw new Error(`remove demo person: ${error.message}`);
  }
  return `Removed ${partners.length} demo partner${partners.length === 1 ? "" : "s"}, ${vehicles.length} listing${vehicles.length === 1 ? "" : "s"} and ${bookings.length} trip${bookings.length === 1 ? "" : "s"} with their disputes.`;
}
