import { describe, expect, it } from "vitest";
import { inferFuelType, isFuelType } from "@/lib/fuel";
import { efficiencyFor } from "@/lib/trip-costs";

describe("fuel type", () => {
  it.each([
    [{ make: "Tesla", model: "Model 3" }, "electric"],
    [{ make: "Hyundai", model: "Ioniq 5", transmission: "Automatic (electric)" }, "electric"],
    [{ make: "Kia", model: "EV9" }, "electric"],
    [{ make: "Toyota", model: "Prius" }, "hybrid"],
    [{ make: "Lexus", model: "ES", transmission: "Automatic (hybrid)" }, "hybrid"],
    [{ make: "Toyota", model: "Corolla", transmission: "Automatic" }, "gas"],
    [{ make: "Kia", model: "K5" }, "gas"],
  ] as const)("infers %o as %s", (car, fuel) => {
    expect(inferFuelType(car)).toBe(fuel);
  });

  it("accepts only known fuel types", () => {
    expect(isFuelType("hybrid")).toBe(true);
    expect(isFuelType("diesel")).toBe(false);
    expect(isFuelType(undefined)).toBe(false);
  });

  it("uses the stated fuel type for trip cost estimates", () => {
    expect(efficiencyFor({ make: "Ford", model: "F-150", vehicleType: "Truck", fuelType: "electric" }).kind).toBe("ev");
    // A host's stated fuel type wins over the model name.
    expect(efficiencyFor({ make: "Tesla", model: "Model 3", vehicleType: "Sedan", fuelType: "gas" }).kind).toBe("gas");
    const gas = efficiencyFor({ make: "Toyota", model: "Camry", vehicleType: "Sedan", fuelType: "gas" });
    const hybrid = efficiencyFor({ make: "Toyota", model: "Camry", vehicleType: "Sedan", fuelType: "hybrid" });
    expect(gas.kind === "gas" && hybrid.kind === "gas" && hybrid.mpg > gas.mpg).toBe(true);
  });
});
