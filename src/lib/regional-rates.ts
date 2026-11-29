// Regional reference data, picked by the nearest metro to a point.
//
// priceIndex scales demo rental prices (busier, pricier metros cost more).
// Fuel and electricity prices are APPROXIMATE 2026 averages for planning
// estimates only; they are not live prices, the UI says so, and users can
// edit them. Update RATES_AS_OF when refreshing the numbers.

export const RATES_AS_OF = "mid-2026";

export type Metro = {
  name: string;
  state: string;
  lat: number;
  lng: number;
  priceIndex: number;
  /** Regular gasoline, $/gallon. */
  gas: number;
  /** Residential electricity, $/kWh. */
  homeKwh: number;
  /** Public DC fast charging, $/kWh. */
  fastKwh: number;
};

export const METROS: Metro[] = [
  { name: "San Francisco Bay Area", state: "CA", lat: 37.55, lng: -122.1, priceIndex: 1.15, gas: 4.95, homeKwh: 0.36, fastKwh: 0.56 },
  { name: "Los Angeles", state: "CA", lat: 34.05, lng: -118.25, priceIndex: 1.12, gas: 4.85, homeKwh: 0.33, fastKwh: 0.55 },
  { name: "San Diego", state: "CA", lat: 32.72, lng: -117.16, priceIndex: 1.1, gas: 4.9, homeKwh: 0.38, fastKwh: 0.56 },
  { name: "Sacramento", state: "CA", lat: 38.58, lng: -121.49, priceIndex: 1.02, gas: 4.75, homeKwh: 0.3, fastKwh: 0.53 },
  { name: "Seattle", state: "WA", lat: 47.61, lng: -122.33, priceIndex: 1.1, gas: 4.45, homeKwh: 0.13, fastKwh: 0.5 },
  { name: "Portland", state: "OR", lat: 45.52, lng: -122.68, priceIndex: 1.02, gas: 4.15, homeKwh: 0.15, fastKwh: 0.48 },
  { name: "Las Vegas", state: "NV", lat: 36.17, lng: -115.14, priceIndex: 1.05, gas: 4.2, homeKwh: 0.15, fastKwh: 0.48 },
  { name: "Phoenix", state: "AZ", lat: 33.45, lng: -112.07, priceIndex: 0.95, gas: 3.55, homeKwh: 0.15, fastKwh: 0.45 },
  { name: "Denver", state: "CO", lat: 39.74, lng: -104.99, priceIndex: 1.03, gas: 3.3, homeKwh: 0.16, fastKwh: 0.46 },
  { name: "Salt Lake City", state: "UT", lat: 40.76, lng: -111.89, priceIndex: 0.98, gas: 3.45, homeKwh: 0.13, fastKwh: 0.44 },
  { name: "Dallas", state: "TX", lat: 32.78, lng: -96.8, priceIndex: 0.93, gas: 2.9, homeKwh: 0.15, fastKwh: 0.42 },
  { name: "Houston", state: "TX", lat: 29.76, lng: -95.37, priceIndex: 0.93, gas: 2.85, homeKwh: 0.15, fastKwh: 0.42 },
  { name: "Austin", state: "TX", lat: 30.27, lng: -97.74, priceIndex: 0.98, gas: 2.95, homeKwh: 0.14, fastKwh: 0.42 },
  { name: "Chicago", state: "IL", lat: 41.88, lng: -87.63, priceIndex: 1.05, gas: 3.65, homeKwh: 0.17, fastKwh: 0.46 },
  { name: "Minneapolis", state: "MN", lat: 44.98, lng: -93.27, priceIndex: 0.97, gas: 3.2, homeKwh: 0.16, fastKwh: 0.44 },
  { name: "Atlanta", state: "GA", lat: 33.75, lng: -84.39, priceIndex: 0.97, gas: 3.05, homeKwh: 0.14, fastKwh: 0.43 },
  { name: "Miami", state: "FL", lat: 25.76, lng: -80.19, priceIndex: 1.06, gas: 3.3, homeKwh: 0.15, fastKwh: 0.45 },
  { name: "Orlando", state: "FL", lat: 28.54, lng: -81.38, priceIndex: 1.0, gas: 3.2, homeKwh: 0.15, fastKwh: 0.45 },
  { name: "Washington, DC", state: "DC", lat: 38.9, lng: -77.04, priceIndex: 1.12, gas: 3.4, homeKwh: 0.18, fastKwh: 0.48 },
  { name: "New York", state: "NY", lat: 40.71, lng: -74.0, priceIndex: 1.25, gas: 3.55, homeKwh: 0.25, fastKwh: 0.52 },
  { name: "Boston", state: "MA", lat: 42.36, lng: -71.06, priceIndex: 1.15, gas: 3.35, homeKwh: 0.31, fastKwh: 0.52 },
  { name: "Philadelphia", state: "PA", lat: 39.95, lng: -75.17, priceIndex: 1.05, gas: 3.5, homeKwh: 0.19, fastKwh: 0.47 },
  { name: "Honolulu", state: "HI", lat: 21.31, lng: -157.86, priceIndex: 1.35, gas: 4.75, homeKwh: 0.42, fastKwh: 0.6 },
  { name: "Anchorage", state: "AK", lat: 61.22, lng: -149.9, priceIndex: 1.2, gas: 3.95, homeKwh: 0.26, fastKwh: 0.55 },
];

/** National fallback when no metro is within reach. */
export const US_AVERAGE: Metro = { name: "U.S. average", state: "US", lat: 39.8, lng: -98.6, priceIndex: 1, gas: 3.25, homeKwh: 0.17, fastKwh: 0.46 };

function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 3958.76 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Nearest metro within 200 miles, else the U.S. average. */
export function nearestMetro(point: { lat: number; lng: number }): Metro {
  let best = US_AVERAGE;
  let bestMiles = 200;
  for (const m of METROS) {
    const d = milesBetween(point, m);
    if (d < bestMiles) {
      best = m;
      bestMiles = d;
    }
  }
  return best;
}
