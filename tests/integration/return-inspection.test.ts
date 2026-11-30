import { beforeEach, describe, expect, it } from "vitest";
import {
  INSPECTION_BUCKET,
  getCharges,
  getInspections,
  recordReturnInspection,
  type ReturnInspectionInput,
} from "@/server/inspections/service";
import { seedSanjay } from "../../scripts/seed";
import { admin, signIn } from "./helpers";

// F7 return inspection and fees, against the local Supabase stack with the
// Sanjay fixture profile (reservations #1004-#1007 from test data Table 4:
// active, pickup record Damage None, Fuel Full, Clean, total $356.40).

let fx: Awaited<ReturnType<typeof seedSanjay>>;

const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46];
const jpg = (name: string, size = 2048) => {
  const bytes = new Uint8Array(size);
  bytes.set(JPEG_HEAD);
  return new File([bytes], name, { type: "image/jpeg" });
};
const pdf = (name: string) => new File([new TextEncoder().encode("%PDF-1.7\n%%EOF")], name, { type: "application/pdf" });
const photos = () => ({ exterior: jpg("front.jpg"), fuel_gauge: jpg("fuel.jpg"), interior: jpg("interior.jpg") });
const input = (fuelLevel: string, cleanliness: string): ReturnInspectionInput => ({ exteriorDamage: "None", fuelLevel, cleanliness, photos: photos() });

const booking = async (ref: string) =>
  (await admin.from("bookings").select("id, state, returned_at, total_cents").eq("reference", ref).single()).data!;
const returnFiles = async (bookingId: string) =>
  (await admin.storage.from(INSPECTION_BUCKET).list(`${bookingId}/return`)).data ?? [];
const notices = async (userId: string) =>
  (await admin.from("notifications").select("kind, title, body").eq("user_id", userId).eq("kind", "booking.returned")).data ?? [];

beforeEach(async () => {
  fx = await seedSanjay();
});

describe("TC-RA01: Light dirt is flagged but not charged", () => {
  it("completes #1004 with no fees and tells the customer", async () => {
    const id = fx.reservations["#1004"];
    expect(await recordReturnInspection(admin, fx.ids.partner1, id, input("Full", "Light dirt"))).toEqual({ ok: true, feesCents: 0 });
    const b = await booking("#1004");
    expect(b.state).toBe("completed");
    expect(b.returned_at).not.toBeNull();
    expect(b.total_cents).toBe(35640);
    expect(await getCharges(admin, id)).toEqual([]);
    expect(await returnFiles(id)).toHaveLength(3);
    const [notice] = await notices(fx.ids.customer1);
    expect(notice.body).toContain("No additional charges.");
    expect(notice.body).toContain("Cleanliness Clean to Light dirt");
  });
});

describe("TC-RA02: fuel and cleaning fees", () => {
  it("charges $40.00 fuel and $50.00 cleaning on #1005, total $446.40", async () => {
    const id = fx.reservations["#1005"];
    expect(await recordReturnInspection(admin, fx.ids.partner1, id, input("1/2", "Dirty"))).toEqual({ ok: true, feesCents: 9000 });
    const charges = await getCharges(admin, id);
    expect(charges.map((c) => [c.kind, c.amountCents, c.status])).toEqual([["fuel", 4000, "charged"], ["cleaning", 5000, "charged"]]);
    expect(charges[0].reason).toBe("Fuel level Full at pickup, 1/2 at return: 2 quarter tanks × $20.00");
    expect((await booking("#1005")).total_cents + charges.reduce((s, c) => s + c.amountCents, 0)).toBe(44640);
    const [notice] = await notices(fx.ids.customer1);
    expect(notice.body).toContain("Return fees of $90.00 were applied (fuel $40.00, cleaning $50.00)");
    expect(notice.body).toContain("Fuel level Full to 1/2; Cleanliness Clean to Dirty");
  });
  it("shows both records and the fees to the customer and the partner, and to nobody else", async () => {
    const id = fx.reservations["#1005"];
    await recordReturnInspection(admin, fx.ids.partner1, id, input("1/2", "Dirty"));
    for (const name of ["test.customer", "test.partner", "test.admin"] as const) {
      const { client } = await signIn(name);
      expect((await getInspections(client, admin, id)).map((r) => r.stage)).toEqual(["pickup", "return"]);
      expect(await getCharges(client, id)).toHaveLength(2);
    }
    for (const name of ["test.customer2", "test.partner2"] as const) {
      const { client } = await signIn(name);
      expect(await getCharges(client, id)).toEqual([]);
    }
  });
  it("cannot be changed from the browser", async () => {
    const id = fx.reservations["#1005"];
    await recordReturnInspection(admin, fx.ids.partner1, id, input("1/2", "Dirty"));
    const { client } = await signIn("test.customer");
    expect((await client.from("booking_charges").update({ status: "reversed" }).eq("booking_id", id).select()).data ?? []).toEqual([]);
    expect((await getCharges(admin, id)).every((c) => c.status === "charged")).toBe(true);
  });
});

describe("TC-RA03 and TC-RA04: rejected inspections save nothing", () => {
  it("TC-RA03: notes.pdf and big.jpg are refused and no fee is applied", async () => {
    const id = fx.reservations["#1006"];
    const withPdf = input("Full", "Clean");
    withPdf.photos.fuel_gauge = pdf("notes.pdf");
    expect(await recordReturnInspection(admin, fx.ids.partner1, id, withPdf)).toMatchObject({
      ok: false, fieldErrors: { fuel_gauge: "Only JPG or PNG files are allowed." },
    });
    const withBig = input("Full", "Clean");
    withBig.photos.fuel_gauge = jpg("big.jpg", 12 * 1024 * 1024);
    expect(await recordReturnInspection(admin, fx.ids.partner1, id, withBig)).toMatchObject({
      ok: false, fieldErrors: { fuel_gauge: "File must be 10 MB or smaller." },
    });
    expect((await booking("#1006")).state).toBe("active");
    expect(await returnFiles(id)).toHaveLength(0);
    expect(await getCharges(admin, id)).toEqual([]);
  });
  it("TC-RA04: a blank fuel level and no photos are refused with both messages", async () => {
    const id = fx.reservations["#1007"];
    expect(await recordReturnInspection(admin, fx.ids.partner1, id, { exteriorDamage: "None", fuelLevel: "", cleanliness: "Clean", photos: {} })).toEqual({
      ok: false,
      message: "Add a photo for each category: exterior, fuel gauge, and interior are missing.",
      fieldErrors: { fuelLevel: "Select a fuel level" },
    });
    expect((await booking("#1007")).state).toBe("active");
  });
});

describe("who can record a return, and when", () => {
  it("only the reservation's own partner", async () => {
    const id = fx.reservations["#1004"];
    for (const userId of [fx.ids.partner2, fx.ids.customer1]) {
      expect(await recordReturnInspection(admin, userId, id, input("Full", "Clean"))).toMatchObject({ ok: false, message: "Reservation not found." });
    }
    expect(await returnFiles(id)).toHaveLength(0);
  });
  it("only once, and only for an active reservation", async () => {
    const id = fx.reservations["#1004"];
    expect((await recordReturnInspection(admin, fx.ids.partner1, id, input("Full", "Clean"))).ok).toBe(true);
    expect((await recordReturnInspection(admin, fx.ids.partner1, id, input("Empty", "Dirty"))).ok).toBe(false);
    expect((await recordReturnInspection(admin, fx.ids.partner1, fx.reservations["#1002"], input("Full", "Clean"))).ok).toBe(false);
    expect(await getCharges(admin, id)).toEqual([]);
  });
  it("cannot be called straight from the browser", async () => {
    const { client } = await signIn("test.partner");
    const direct = await client.rpc("record_return_inspection", {
      _actor: fx.ids.partner1, _booking: fx.reservations["#1004"], _exterior_damage: "None", _fuel_level: "Full", _cleanliness: "Clean", _photos: [],
    });
    expect(direct.error).not.toBeNull();
  });
});
