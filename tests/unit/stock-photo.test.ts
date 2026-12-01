import { afterEach, describe, expect, it } from "vitest";
import { modelYears, scorePhoto, type VehicleSpec } from "@/server/vehicles/stock-photo";
import { wikimediaRequestsPerMinute, wikimediaUserAgent } from "@/server/wikimedia";

/** A Commons search result as the API returns it (imageinfo with extmetadata). */
function file(title: string, categories: string[], opts: { license?: string; width?: number; height?: number } = {}) {
  return {
    title: `File:${title}.jpg`,
    imageinfo: [{
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/x/xx/${encodeURIComponent(title)}.jpg/960px-x.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}.jpg`,
      mime: "image/jpeg",
      width: opts.width ?? 4000,
      height: opts.height ?? 2600,
      extmetadata: {
        LicenseShortName: { value: opts.license ?? "CC BY-SA 4.0" },
        Artist: { value: "Example Photographer" },
        Categories: { value: categories.join("|") },
      },
    }],
  };
}

const f150: VehicleSpec = { make: "Ford", model: "F-150", year: 2023, color: "Blue" };

describe("stock vehicle photos", () => {
  it("reads model years, not the date a photo was taken", () => {
    expect(modelYears("2023 Ford F-150 XLT, front left, 06-16-2024", [], f150)).toEqual([[2023, 2023]]);
    expect(modelYears("Blue 2018-20 Ford F-150 on N Jones Blvd", [], f150)).toEqual([[2018, 2020]]);
    expect(modelYears("Pulaski Day Parade 2023 in New York City", ["Ford F-150"], f150)).toEqual([]);
    expect(modelYears("x", ["2022 Ford trucks", "Ford F-150 (2021–)"], f150)).toEqual([[2022, 2022], [2021, 9999]]);
  });

  it("prefers the right model year and color", () => {
    const old = scorePhoto(file("Light Blue 1994 Ford F-150 on E Sands Ave", ["1994 Ford trucks", "Blue Ford pickup trucks"]), f150)!;
    const current = scorePhoto(file("2023 Ford F-150 XLT, front left", ["2023 Ford trucks", "Ford F-150 (fourteenth generation)"]), f150)!;
    const currentBlue = scorePhoto(file("2023 Ford F-150 Lariat in Atlas Blue, front left", ["2023 Ford trucks", "Blue Ford pickup trucks", "Ford F-150 (fourteenth generation)"]), f150)!;
    expect(currentBlue).toBeGreaterThan(current);
    expect(current).toBeGreaterThan(old);
    expect(old).toBeLessThan(0);
  });

  it("marks down a different vehicle that shares the name", () => {
    const corolla: VehicleSpec = { make: "Toyota", model: "Corolla", year: 2023, color: "Red" };
    const sedan = scorePhoto(file("2023 Toyota Corolla LE in Red, front left", ["2023 Toyota automobiles", "Red Toyota sedans"]), corolla)!;
    const cross = scorePhoto(file("2023 Toyota Corolla Cross Red", ["2023 Toyota automobiles", "Red Toyota SUVs"]), corolla)!;
    expect(sedan).toBeGreaterThan(cross);
  });

  it("rejects the wrong car, non-free files, odd shapes and non-exterior shots", () => {
    expect(scorePhoto(file("2023 Chevrolet Silverado, front left", ["2023 Chevrolet trucks"]), f150)).toBeNull();
    expect(scorePhoto(file("2023 Ford F-150, front left", [], { license: "All rights reserved" }), f150)).toBeNull();
    expect(scorePhoto(file("2023 Ford F-150, front left", [], { width: 2000, height: 3000 }), f150)).toBeNull();
    expect(scorePhoto(file("2023 Ford F-150 interior", ["Automobile interiors"]), f150)).toBeNull();
    expect(scorePhoto(file("Nevada Highway Patrol 2023 Ford F-150", ["Police automobiles in Nevada"]), f150)).toBeNull();
  });
});

describe("Wikimedia client identity", () => {
  const saved = process.env.WIKIMEDIA_CONTACT;
  afterEach(() => {
    if (saved === undefined) delete process.env.WIKIMEDIA_CONTACT;
    else process.env.WIKIMEDIA_CONTACT = saved;
  });

  it("stays in the anonymous tier unless a contact is configured", () => {
    delete process.env.WIKIMEDIA_CONTACT;
    expect(wikimediaUserAgent()).not.toMatch(/@|https?:/);
    expect(wikimediaRequestsPerMinute()).toBeLessThan(10);
    process.env.WIKIMEDIA_CONTACT = "https://example.org/carrus";
    expect(wikimediaUserAgent()).toContain("(https://example.org/carrus;");
    expect(wikimediaRequestsPerMinute()).toBeGreaterThan(10);
  });
});
