import { inferFuelType } from "@/lib/fuel";
import type { ProviderAdapter, ProviderQuery } from "@/server/search/gateway";
import { nearestMetro } from "@/lib/regional-rates";
import { KNOWN_LOCATIONS, distanceMiles, offsetByMiles, type Coordinates } from "@/server/search/location";
import type { PhotoCredit, VehicleListing } from "@/server/search/types";
import { wikimediaUserAgent } from "@/server/wikimedia";

// PUBLIC DEMO ADAPTER. Free, open data only. No rental company is scraped or
// contacted:
//  - Vehicle makes/models are checked against NHTSA vPIC, a free U.S.
//    government API whose data is public domain (no key needed).
//  - Photos come from Wikimedia Commons, limited to freely licensed images,
//    and every photo is shown with its author, license and source link.
//  - Prices, pickup points and availability are generated for the demo and
//    labeled as such everywhere. These are not real rental offers.
// Enabled only when PUBLIC_DEMO_LISTINGS=true.

export const PUBLIC_DEMO_KEY = "public-demo";
export const PUBLIC_DEMO_NAME = "Carrus demo listings (open data)";
const YEAR = 2024;
const USER_AGENT = wikimediaUserAgent();
const CACHE_MS = 24 * 60 * 60 * 1000;
const LOOKUP_TIMEOUT_MS = 2500;

export const PUBLIC_DEMO_CATALOG: {
  id: string; make: string; model: string; type: VehicleListing["vehicleType"]; seats: number; dailyCents: number; transmission: string;
  /** Hand-picked current-generation exterior photo on Wikimedia Commons; its license is re-checked at runtime. */
  photo: string;
}[] = [
  { id: "PUB-TOYOTA-COROLLA", make: "Toyota", model: "Corolla", type: "Sedan", seats: 5, dailyCents: 4600, transmission: "Automatic", photo: "File:Toyota Corolla (E210) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HONDA-CIVIC", make: "Honda", model: "Civic", type: "Sedan", seats: 5, dailyCents: 4800, transmission: "Automatic", photo: "File:Honda Civic (FE) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TOYOTA-CAMRY", make: "Toyota", model: "Camry", type: "Sedan", seats: 5, dailyCents: 5400, transmission: "Automatic", photo: "File:Toyota Camry (XV70) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HYUNDAI-ELANTRA", make: "Hyundai", model: "Elantra", type: "Sedan", seats: 5, dailyCents: 4400, transmission: "Automatic", photo: "File:Hyundai Elantra (CN7) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TESLA-MODEL-3", make: "Tesla", model: "Model 3", type: "Sedan", seats: 5, dailyCents: 7900, transmission: "Automatic (electric)", photo: "File:Tesla Model 3 Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TOYOTA-RAV4", make: "Toyota", model: "RAV4", type: "SUV", seats: 5, dailyCents: 6200, transmission: "Automatic", photo: "File:Toyota RAV4 (XA50) Washington DC Metro Area, USA (19).jpg" },
  { id: "PUB-HONDA-CR-V", make: "Honda", model: "CR-V", type: "SUV", seats: 5, dailyCents: 6400, transmission: "Automatic", photo: "File:HONDA CR-V SIXTH GENERATION China (32).jpg" },
  { id: "PUB-JEEP-GRAND-CHEROKEE", make: "Jeep", model: "Grand Cherokee", type: "SUV", seats: 5, dailyCents: 7600, transmission: "Automatic", photo: "File:Jeep Grand Cherokee (WL) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHEVROLET-TAHOE", make: "Chevrolet", model: "Tahoe", type: "SUV", seats: 8, dailyCents: 11200, transmission: "Automatic", photo: "File:Chevrolet Tahoe (GMTT1XX) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHRYSLER-PACIFICA", make: "Chrysler", model: "Pacifica", type: "Minivan", seats: 7, dailyCents: 8400, transmission: "Automatic", photo: "File:Chrysler Pacifica (RU) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-MUSTANG", make: "Ford", model: "Mustang", type: "Sports", seats: 4, dailyCents: 9200, transmission: "Automatic", photo: "File:Ford Mustang GT (S650) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-F-150", make: "Ford", model: "F-150", type: "Truck", seats: 5, dailyCents: 9800, transmission: "Automatic", photo: "File:2024 Ford F-150 Lariat front view.jpg" },
  // Wider fleet (2026-11-29). Model names exactly as NHTSA vPIC lists them for 2024;
  // photos are current-generation exteriors on Wikimedia Commons.
  // Sedans
  { id: "PUB-HONDA-ACCORD", make: "Honda", model: "Accord", type: "Sedan", seats: 5, dailyCents: 5200, transmission: "Automatic", photo: "File:Honda Accord (CY) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-NISSAN-ALTIMA", make: "Nissan", model: "Altima", type: "Sedan", seats: 5, dailyCents: 4700, transmission: "Automatic", photo: "File:Nissan Altima (L34) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-NISSAN-SENTRA", make: "Nissan", model: "Sentra", type: "Sedan", seats: 5, dailyCents: 4200, transmission: "Automatic", photo: "File:Nissan Sentra (B18) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-KIA-K5", make: "Kia", model: "K5", type: "Sedan", seats: 5, dailyCents: 4900, transmission: "Automatic", photo: "File:Kia K5 (DL3) Washington DC Metro Area, USA (2).jpg" },
  { id: "PUB-HYUNDAI-SONATA", make: "Hyundai", model: "Sonata", type: "Sedan", seats: 5, dailyCents: 5000, transmission: "Automatic", photo: "File:Hyundai Sonata (DN8) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-MAZDA-MAZDA3", make: "Mazda", model: "Mazda3", type: "Sedan", seats: 5, dailyCents: 4600, transmission: "Automatic", photo: "File:Mazda3 (BP) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-VOLKSWAGEN-JETTA", make: "Volkswagen", model: "Jetta", type: "Sedan", seats: 5, dailyCents: 4500, transmission: "Automatic", photo: "File:Volkswagen Jetta (A7) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-SUBARU-LEGACY", make: "Subaru", model: "Legacy", type: "Sedan", seats: 5, dailyCents: 5100, transmission: "Automatic (AWD)", photo: "File:Subaru Legacy (BW) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TOYOTA-PRIUS", make: "Toyota", model: "Prius", type: "Sedan", seats: 5, dailyCents: 5000, transmission: "Automatic (hybrid)", photo: "File:Toyota Prius (XW60) Plug-in Hybrid 1X7A1864.jpg" },
  { id: "PUB-HYUNDAI-IONIQ-6", make: "Hyundai", model: "Ioniq 6", type: "Sedan", seats: 5, dailyCents: 6900, transmission: "Automatic (electric)", photo: "File:Hyundai Ioniq 6 (CE) Washington DC Metro Area, USA.jpg" },
  // SUVs
  { id: "PUB-TOYOTA-HIGHLANDER", make: "Toyota", model: "Highlander", type: "SUV", seats: 8, dailyCents: 7200, transmission: "Automatic", photo: "File:Toyota Highlander Hybrid (XU70) 1X7A6359.jpg" },
  { id: "PUB-TOYOTA-4RUNNER", make: "Toyota", model: "4Runner", type: "SUV", seats: 5, dailyCents: 7800, transmission: "Automatic (4WD)", photo: "File:Toyota 4Runner (N280) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HONDA-PILOT", make: "Honda", model: "Pilot", type: "SUV", seats: 8, dailyCents: 7400, transmission: "Automatic", photo: "File:Honda Pilot (YG1-YG2) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-KIA-TELLURIDE", make: "Kia", model: "Telluride", type: "SUV", seats: 8, dailyCents: 7900, transmission: "Automatic", photo: "File:Kia Telluride (ON) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HYUNDAI-PALISADE", make: "Hyundai", model: "Palisade", type: "SUV", seats: 8, dailyCents: 7800, transmission: "Automatic", photo: "File:Hyundai Palisade (LX2) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HYUNDAI-TUCSON", make: "Hyundai", model: "Tucson", type: "SUV", seats: 5, dailyCents: 5800, transmission: "Automatic", photo: "File:Hyundai Tucson (NX4) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-KIA-SPORTAGE", make: "Kia", model: "Sportage", type: "SUV", seats: 5, dailyCents: 5700, transmission: "Automatic", photo: "File:Kia Sportage (NQ5) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-NISSAN-ROGUE", make: "Nissan", model: "Rogue", type: "SUV", seats: 5, dailyCents: 5900, transmission: "Automatic", photo: "File:Nissan Rogue (T33) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-SUBARU-OUTBACK", make: "Subaru", model: "Outback", type: "SUV", seats: 5, dailyCents: 6200, transmission: "Automatic (AWD)", photo: "File:Subaru Outback (BT) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-SUBARU-FORESTER", make: "Subaru", model: "Forester", type: "SUV", seats: 5, dailyCents: 6000, transmission: "Automatic (AWD)", photo: "File:Subaru Forester (SK) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-MAZDA-CX-5", make: "Mazda", model: "CX-5", type: "SUV", seats: 5, dailyCents: 6000, transmission: "Automatic", photo: "File:Mazda CX-5 (KF) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-MAZDA-CX-90", make: "Mazda", model: "CX-90", type: "SUV", seats: 7, dailyCents: 8200, transmission: "Automatic", photo: "File:Mazda CX-90 (KJ) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-EXPLORER", make: "Ford", model: "Explorer", type: "SUV", seats: 7, dailyCents: 7400, transmission: "Automatic", photo: "File:Ford Explorer (U625) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-BRONCO", make: "Ford", model: "Bronco", type: "SUV", seats: 5, dailyCents: 9400, transmission: "Automatic (4WD)", photo: "File:Ford Bronco (U725) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-JEEP-WRANGLER", make: "Jeep", model: "Wrangler", type: "SUV", seats: 5, dailyCents: 8800, transmission: "Automatic (4WD)", photo: "File:Jeep Wrangler (JL) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHEVROLET-SUBURBAN", make: "Chevrolet", model: "Suburban", type: "SUV", seats: 8, dailyCents: 12500, transmission: "Automatic", photo: "File:Chevrolet Suburban (GMTT1XX) Washington DC Metro Area, USA (7).jpg" },
  { id: "PUB-GMC-YUKON", make: "GMC", model: "Yukon", type: "SUV", seats: 8, dailyCents: 12800, transmission: "Automatic", photo: "File:GMC Yukon XL (GMTT1XX) Washington DC Metro Area, USA (3).jpg" },
  { id: "PUB-VOLKSWAGEN-ATLAS", make: "Volkswagen", model: "Atlas", type: "SUV", seats: 7, dailyCents: 7600, transmission: "Automatic", photo: "File:Volkswagen Atlas (CA1) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TESLA-MODEL-Y", make: "Tesla", model: "Model Y", type: "SUV", seats: 5, dailyCents: 8200, transmission: "Automatic (electric)", photo: "File:Tesla Model Y Washington DC Metro Area, USA.jpg" },
  { id: "PUB-HYUNDAI-IONIQ-5", make: "Hyundai", model: "Ioniq 5", type: "SUV", seats: 5, dailyCents: 7400, transmission: "Automatic (electric)", photo: "File:Hyundai Ioniq 5 Washington DC Metro Area, USA.jpg" },
  { id: "PUB-KIA-EV9", make: "Kia", model: "EV9", type: "SUV", seats: 7, dailyCents: 9600, transmission: "Automatic (electric)", photo: "File:Kia EV9 (MV) Washington DC Metro Area, USA.jpg" },
  // Sports
  { id: "PUB-CHEVROLET-CORVETTE", make: "Chevrolet", model: "Corvette", type: "Sports", seats: 2, dailyCents: 19900, transmission: "Automatic", photo: "File:Chevrolet Corvette (C8) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHEVROLET-CAMARO", make: "Chevrolet", model: "Camaro", type: "Sports", seats: 4, dailyCents: 9800, transmission: "Automatic", photo: "File:Chevrolet Camaro (VI) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TOYOTA-SUPRA", make: "Toyota", model: "Supra", type: "Sports", seats: 2, dailyCents: 14500, transmission: "Automatic", photo: "File:Toyota GR Supra (A90) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-MAZDA-MX-5", make: "Mazda", model: "MX-5", type: "Sports", seats: 2, dailyCents: 8900, transmission: "Manual", photo: "File:Mazda MX-5 (ND) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-SUBARU-BRZ", make: "Subaru", model: "BRZ", type: "Sports", seats: 4, dailyCents: 8200, transmission: "Manual", photo: "File:Subaru BRZ (ZD8) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TOYOTA-GR86", make: "Toyota", model: "GR86", type: "Sports", seats: 4, dailyCents: 8200, transmission: "Manual", photo: "File:Toyota GR86 (ZN8) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-PORSCHE-911", make: "Porsche", model: "911", type: "Sports", seats: 4, dailyCents: 32900, transmission: "Automatic (PDK)", photo: "File:Porsche 911 (992) Washington DC Metro Area, USA.jpg" },
  // Luxury
  { id: "PUB-BMW-X5", make: "BMW", model: "X5", type: "Luxury", seats: 5, dailyCents: 15900, transmission: "Automatic", photo: "File:BMW X5 (G05) Washington DC Metro Area, USA (21).jpg" },
  { id: "PUB-MERCEDES-E-CLASS", make: "Mercedes-Benz", model: "E-Class", type: "Luxury", seats: 5, dailyCents: 15500, transmission: "Automatic", photo: "File:Mercedes-Benz W214 1X7A1841.jpg" },
  { id: "PUB-MERCEDES-GLE", make: "Mercedes-Benz", model: "GLE-Class", type: "Luxury", seats: 5, dailyCents: 16900, transmission: "Automatic", photo: "File:Mercedes-Benz GLE-Klasse (V167) GLE 300 d 4MATIC (2021) (53327035420).jpg" },
  { id: "PUB-AUDI-Q7", make: "Audi", model: "Q7", type: "Luxury", seats: 7, dailyCents: 14900, transmission: "Automatic (quattro)", photo: "File:Audi Q7 (4M) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-AUDI-A6", make: "Audi", model: "A6", type: "Luxury", seats: 5, dailyCents: 13500, transmission: "Automatic (quattro)", photo: "File:Audi A6 (C8) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-LEXUS-RX", make: "Lexus", model: "RX", type: "Luxury", seats: 5, dailyCents: 13900, transmission: "Automatic", photo: "File:Lexus RX350 (AL30) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-LEXUS-ES", make: "Lexus", model: "ES", type: "Luxury", seats: 5, dailyCents: 11900, transmission: "Automatic (hybrid)", photo: "File:Lexus ES300h (XZ10) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-GENESIS-G80", make: "Genesis", model: "G80", type: "Luxury", seats: 5, dailyCents: 12900, transmission: "Automatic", photo: "File:Genesis G80 (RG3) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CADILLAC-ESCALADE", make: "Cadillac", model: "Escalade", type: "Luxury", seats: 7, dailyCents: 22900, transmission: "Automatic", photo: "File:Cadillac Escalade (GMTT1XX) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-PORSCHE-CAYENNE", make: "Porsche", model: "Cayenne", type: "Luxury", seats: 5, dailyCents: 24900, transmission: "Automatic", photo: "File:Porsche Cayenne (9Y0) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-TESLA-MODEL-S", make: "Tesla", model: "Model S", type: "Luxury", seats: 5, dailyCents: 15900, transmission: "Automatic (electric)", photo: "File:Tesla Model S Washington DC Metro Area, USA.jpg" },
  { id: "PUB-RIVIAN-R1S", make: "Rivian", model: "R1S", type: "Luxury", seats: 7, dailyCents: 17900, transmission: "Automatic (electric)", photo: "File:Rivian R1S Washington DC Metro Area, USA (1).jpg" },
  { id: "PUB-LINCOLN-NAVIGATOR", make: "Lincoln", model: "Navigator", type: "Luxury", seats: 7, dailyCents: 19900, transmission: "Automatic", photo: "File:Lincoln Navigator (U554) Washington DC Metro Area, USA.jpg" },
  // Minivans
  { id: "PUB-TOYOTA-SIENNA", make: "Toyota", model: "Sienna", type: "Minivan", seats: 8, dailyCents: 8600, transmission: "Automatic (hybrid)", photo: "File:Toyota Sienna (XL40) DSC 2921.jpg" },
  { id: "PUB-HONDA-ODYSSEY", make: "Honda", model: "Odyssey", type: "Minivan", seats: 8, dailyCents: 8400, transmission: "Automatic", photo: "File:Honda Odyssey (RL6) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-KIA-CARNIVAL", make: "Kia", model: "Carnival", type: "Minivan", seats: 8, dailyCents: 8200, transmission: "Automatic", photo: "File:Kia Carnival (KA4) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHRYSLER-VOYAGER", make: "Chrysler", model: "Voyager", type: "Minivan", seats: 7, dailyCents: 7600, transmission: "Automatic", photo: "File:Chrysler Voyager (RU) Washington DC Metro Area, USA.jpg" },
  // Vans
  { id: "PUB-FORD-TRANSIT", make: "Ford", model: "Transit", type: "Van", seats: 12, dailyCents: 11900, transmission: "Automatic", photo: "File:2023 Ford Transit T-350HD XL high roof extended length passenger van, front left, 09-28-2024.jpg" },
  { id: "PUB-MERCEDES-SPRINTER", make: "Mercedes-Benz", model: "Sprinter", type: "Van", seats: 12, dailyCents: 15900, transmission: "Automatic", photo: "File:Mercedes Benz Sprinter 2500 2019 Front View 01.jpg" },
  { id: "PUB-CHEVROLET-EXPRESS", make: "Chevrolet", model: "Express", type: "Van", seats: 12, dailyCents: 11500, transmission: "Automatic", photo: "File:Chevrolet Express Washington DC Metro Area, USA.jpg" },
  // Trucks
  { id: "PUB-TOYOTA-TACOMA", make: "Toyota", model: "Tacoma", type: "Truck", seats: 5, dailyCents: 8400, transmission: "Automatic (4WD)", photo: "File:Toyota Tacoma TRD Off Road (N400) IMG 9735.jpg" },
  { id: "PUB-TOYOTA-TUNDRA", make: "Toyota", model: "Tundra", type: "Truck", seats: 5, dailyCents: 10400, transmission: "Automatic (4WD)", photo: "File:Toyota Tundra (XK70) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-CHEVROLET-SILVERADO", make: "Chevrolet", model: "Silverado", type: "Truck", seats: 5, dailyCents: 10200, transmission: "Automatic", photo: "File:Chevrolet Silverado (GMTT1XX) Washington DC Metro Area, USA (2).jpg" },
  { id: "PUB-RAM-1500", make: "Ram", model: "1500", type: "Truck", seats: 5, dailyCents: 10200, transmission: "Automatic", photo: "File:RAM 1500 (DT) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-GMC-SIERRA", make: "GMC", model: "Sierra", type: "Truck", seats: 5, dailyCents: 10800, transmission: "Automatic", photo: "File:GMC Sierra 1500 Denali (GMTT1XX) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-MAVERICK", make: "Ford", model: "Maverick", type: "Truck", seats: 5, dailyCents: 6800, transmission: "Automatic (hybrid)", photo: "File:Ford Maverick (P758) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-FORD-RANGER", make: "Ford", model: "Ranger", type: "Truck", seats: 5, dailyCents: 7800, transmission: "Automatic", photo: "File:Ford Ranger (T6, P703) Wildtrak IMG 7320.jpg" },
  { id: "PUB-HONDA-RIDGELINE", make: "Honda", model: "Ridgeline", type: "Truck", seats: 5, dailyCents: 8200, transmission: "Automatic (AWD)", photo: "File:Honda Ridgeline (YK2) Washington DC Metro Area, USA.jpg" },
  { id: "PUB-NISSAN-FRONTIER", make: "Nissan", model: "Frontier", type: "Truck", seats: 5, dailyCents: 7600, transmission: "Automatic", photo: "File:Nissan Frontier (D41) Pro-4X Automesse Ludwigsburg 2022 1X7A5942.jpg" },
  { id: "PUB-RIVIAN-R1T", make: "Rivian", model: "R1T", type: "Truck", seats: 5, dailyCents: 16900, transmission: "Automatic (electric)", photo: "File:Rivian-r1t-2021.jpg" },
  { id: "PUB-TESLA-CYBERTRUCK", make: "Tesla", model: "Cybertruck", type: "Truck", seats: 5, dailyCents: 18900, transmission: "Automatic (electric)", photo: "File:Tesla Cybertruck Washington DC Metro Area, USA (10).jpg" },
];

export function publicDemoEnabled(): boolean {
  return process.env.PUBLIC_DEMO_LISTINGS === "true";
}

// ------------------------------------------------------------------ caching
const memo = new Map<string, { at: number; value: Promise<unknown> }>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T>;
  const value = load();
  memo.set(key, { at: Date.now(), value });
  value.catch(() => memo.delete(key)); // retry failed lookups next time
  return value;
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    next: { revalidate: 86_400 },
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} returned ${response.status}`);
  return response.json();
}

// ------------------------------------------------------------------- NHTSA
/** Model names NHTSA lists for a make and year (lowercased). */
export function nhtsaModels(make: string, year = YEAR): Promise<Set<string>> {
  return cached(`nhtsa:${make}:${year}`, async () => {
    const url = `https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}?format=json`;
    const data = (await getJson(url)) as { Results?: { Model_Name?: string }[] };
    return new Set((data.Results ?? []).map((r) => (r.Model_Name ?? "").trim().toLowerCase()).filter(Boolean));
  });
}

// --------------------------------------------------------- Wikimedia Commons
const FREE_LICENSE = /^(cc0|cc by(-sa)? [0-9.]+|public domain|pd\b)/i;

type CommonsPage = {
  title: string;
  missing?: boolean;
  imageinfo?: { thumburl?: string; descriptionurl?: string; mime?: string; extmetadata?: Record<string, { value?: string }> }[];
};

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/** Credit for a Commons file, or null unless it is freely licensed and hosted by Wikimedia. */
export function commonsCredit(page: CommonsPage): PhotoCredit | null {
  const info = page.imageinfo?.[0];
  const meta = info?.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value ?? "");
  if (page.missing || !info?.thumburl || !info.descriptionurl) return null;
  if (!FREE_LICENSE.test(license)) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) return null;
  if (!isWikimediaUrl(info.thumburl) || !isWikimediaUrl(info.descriptionurl)) return null;
  const licenseUrl = meta.LicenseUrl?.value;
  return {
    url: info.thumburl,
    title: page.title.replace(/^File:/, ""),
    author: stripHtml(meta.Artist?.value ?? "").slice(0, 120) || "Unknown author",
    license,
    licenseUrl: licenseUrl && /^https:\/\//.test(licenseUrl) ? licenseUrl : undefined,
    sourceUrl: info.descriptionurl,
  };
}

function isWikimediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && (parsed.hostname === "wikimedia.org" || parsed.hostname.endsWith(".wikimedia.org"));
  } catch {
    return false;
  }
}

/** Wikimedia's limit on titles per query for normal clients. */
const TITLES_PER_QUERY = 50;

/**
 * License, author and a 960px thumbnail for every catalog photo, in one API
 * request per 50 photos (two today), cached for a day to stay well within
 * Wikimedia's usage limits. Keyed by the File: title in the catalog.
 */
export function commonsPhotos(): Promise<Map<string, PhotoCredit>> {
  return cached("commons:catalog", async () => {
    const titles = [...new Set(PUBLIC_DEMO_CATALOG.map((car) => car.photo))];
    const byTitle = new Map<string, CommonsPage>();
    const batches: string[][] = [];
    for (let i = 0; i < titles.length; i += TITLES_PER_QUERY) batches.push(titles.slice(i, i + TITLES_PER_QUERY));
    const results = await Promise.all(
      batches.map((batch) => {
        const params = new URLSearchParams({
          action: "query", format: "json", formatversion: "2",
          titles: batch.join("|"),
          prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "960",
          iiextmetadatafilter: "LicenseShortName|Artist|LicenseUrl",
        });
        return getJson(`https://commons.wikimedia.org/w/api.php?${params}`) as Promise<{
          query?: { pages?: CommonsPage[]; normalized?: { from: string; to: string }[] };
        }>;
      }),
    );
    for (const data of results) {
      for (const page of data.query?.pages ?? []) byTitle.set(page.title, page);
      for (const { from, to } of data.query?.normalized ?? []) {
        const page = byTitle.get(to);
        if (page) byTitle.set(from, page);
      }
    }
    const credits = new Map<string, PhotoCredit>();
    for (const car of PUBLIC_DEMO_CATALOG) {
      const page = byTitle.get(car.photo);
      const credit = page ? commonsCredit(page) : null;
      if (credit) credits.set(car.photo, credit);
    }
    return credits;
  });
}

/** One catalog car's photo credit, or null when unavailable. */
export async function catalogPhoto(car: (typeof PUBLIC_DEMO_CATALOG)[number]): Promise<PhotoCredit | null> {
  return (await commonsPhotos()).get(car.photo) ?? null;
}

// ----------------------------------------------------------------- listings
/** Area key from coordinates rounded to ~7 miles, so nearby searches and checkout rechecks agree. */
function areaKey(p: { lat: number; lng: number }): string {
  return `${p.lat.toFixed(1)},${p.lng.toFixed(1)}`;
}

/**
 * Daily rate for this area: the nearest metro's price index (busier, pricier
 * metros cost more) plus a stable +/-8% variation per area and car.
 */
export function areaDailyCents(car: { id: string; dailyCents: number }, point: { lat: number; lng: number }): number {
  const jitter = 0.92 + (hash(`${car.id}|${areaKey(point)}`) % 1601) / 10000; // 0.92 .. 1.08
  return Math.max(1000, Math.round((car.dailyCents * nearestMetro(point).priceIndex * jitter) / 100) * 100);
}

/** About 3 in 4 cars are offered in any one area, so different places show different fleets. */
export function offeredInArea(car: { id: string }, point: { lat: number; lng: number }): boolean {
  return hash(`${areaKey(point)}#${car.id}`) % 4 !== 0;
}

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Where a catalog car is picked up. Near an airport every car waits at that
 * airport's rental car center; elsewhere at a stable spot near the search,
 * named after the nearest known place.
 */
export function publicDemoPickup(carId: string, near: Coordinates): { label: string; coordinates: Coordinates } {
  let nearest: { label: string; coordinates: Coordinates; miles: number } | null = null;
  for (const place of KNOWN_LOCATIONS) {
    const miles = distanceMiles(near, place.coordinates);
    if (!nearest || miles < nearest.miles) nearest = { label: place.label, coordinates: place.coordinates, miles };
  }
  const airport = nearest && nearest.miles <= 3 ? /\(([A-Z]{3})\)$/.exec(nearest.label) : null;
  if (nearest && airport) return { label: `${airport[1]} Rental Car Center`, coordinates: nearest.coordinates };
  const h = hash(carId);
  const place = nearest && nearest.miles <= 15 ? nearest.label.replace(/,\s*[A-Z]{2}$/, "") : null;
  return { label: place ? `Carrus pickup spot, ${place}` : "Carrus pickup spot", coordinates: offsetByMiles(near, 0.8 + (h % 60) / 10, h % 360) };
}

export function buildPublicDemoListing(
  car: (typeof PUBLIC_DEMO_CATALOG)[number],
  query: Pick<ProviderQuery, "pickupAt" | "returnAt" | "coordinates" | "timeZone">,
  photo: PhotoCredit | null,
): VehicleListing {
  const days = Math.max(1, Math.ceil((query.returnAt.getTime() - query.pickupAt.getTime()) / 86_400_000));
  const dailyCents = areaDailyCents(car, query.coordinates);
  const baseCents = dailyCents * days;
  const feesCents = Math.round(baseCents * 0.12);
  const totalCents = baseCents + feesCents;
  const pickup = publicDemoPickup(car.id, query.coordinates);
  return {
    id: `${PUBLIC_DEMO_KEY}:${car.id}`,
    providerKey: PUBLIC_DEMO_KEY,
    providerName: PUBLIC_DEMO_NAME,
    providerListingId: car.id,
    isMockSource: true,
    bookingCapability: "redirect",
    exactMatch: false,
    publicCode: car.id,
    make: car.make,
    model: car.model,
    year: YEAR,
    color: "",
    vehicleType: car.type,
    seats: car.seats,
    transmission: car.transmission,
    fuelType: inferFuelType(car),
    description: `${YEAR} ${car.make} ${car.model}, a real model listed in the NHTSA vehicle database. The price, pickup point and availability are generated for this Carrus demo; this is not a real rental offer.`,
    locationLabel: pickup.label,
    coordinates: pickup.coordinates,
    timeZone: query.timeZone ?? "America/Los_Angeles",
    distanceMiles: null,
    photoUrl: photo?.url ?? null,
    photoUrls: photo ? [photo.url] : [],
    photoCredit: photo ?? undefined,
    dailyRateCents: dailyCents,
    pricingPolicyId: null,
    partner: null,
    bookingMode: "instant",
    cancellationPolicy: "Demo policy: no real reservation is created.",
    sourceUrl: `/demo-source/${car.id}`,
    termsUrl: `/demo-source/${car.id}#terms`,
    checkoutDetails: "Carrus demo only. No rental company is involved and no payment is taken.",
    price: {
      currency: "USD",
      billableDays: days,
      dailyRateCents: dailyCents,
      baseCents,
      mandatoryFeesCents: feesCents,
      protectionCents: 0,
      taxCents: 0,
      totalCents,
      depositCents: 0,
      dueNowCents: totalCents,
      complete: true,
      policyVersion: "public-demo",
      lines: [
        { code: "base", label: `${days} day${days === 1 ? "" : "s"} × demo daily rate`, cents: baseCents },
        { code: "fees", label: "Demo taxes and fees (12%)", cents: feesCents },
      ],
      conditionalCharges: [],
    },
    lastUpdated: new Date().toISOString(),
  };
}

/** Resolves to `fallback` instead of failing or waiting past the budget. */
function settle<T>(promise: Promise<T>, fallback: T, ms = LOOKUP_TIMEOUT_MS): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export const publicDemoAdapter: ProviderAdapter = {
  key: PUBLIC_DEMO_KEY,
  name: PUBLIC_DEMO_NAME,
  isMock: true,
  capability: "redirect",
  async search(query) {
    const makes = [...new Set(PUBLIC_DEMO_CATALOG.map((car) => car.make))];
    const [models, photos] = await Promise.all([
      Promise.all(makes.map((make) => settle(nhtsaModels(make).then((set): Set<string> | null => set), null))),
      settle(commonsPhotos(), new Map<string, PhotoCredit>()),
    ]);
    const modelsByMake = new Map(makes.map((make, i) => [make, models[i]]));
    return PUBLIC_DEMO_CATALOG.flatMap((car) => {
      // If NHTSA answered and does not list this model for the year, skip it.
      // If NHTSA is unreachable, keep the curated (real) catalog.
      const known = modelsByMake.get(car.make);
      if (known && known.size > 0 && !known.has(car.model.toLowerCase())) return [];
      if (!offeredInArea(car, query.coordinates)) return [];
      return [buildPublicDemoListing(car, query, photos.get(car.photo) ?? null)];
    });
  },
};
