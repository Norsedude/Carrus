// The rental agreement renters sign before pickup. Prototype wording for the
// class demo: it is shown with a clear "not a legal contract" note.

export const AGREEMENT_VERSION = "carrus-demo-v1";

export type AgreementInput = {
  renter: string;
  host: string;
  vehicle: string;
  location: string;
  pickup: string;
  dropoff: string;
  total: string;
  freeCancelUntil: string | null;
};

export function agreementSections(a: AgreementInput): { heading: string; body: string }[] {
  return [
    {
      heading: "1. Parties and vehicle",
      body: `${a.renter} ("renter") rents the ${a.vehicle} ("vehicle") from ${a.host} ("host") through Carrus.`,
    },
    {
      heading: "2. Rental period",
      body: `Pickup ${a.pickup} and return ${a.dropoff} at ${a.location}. Return the vehicle on time; late returns can be charged at the hourly rate, up to one extra day.`,
    },
    {
      heading: "3. Price and cancellation",
      body: `The all-in price is ${a.total}. ${a.freeCancelUntil ? `Cancellation is free until ${a.freeCancelUntil}; after that one day's rate is kept.` : "Cancelling within 24 hours of pickup keeps one day's rate."}`,
    },
    {
      heading: "4. Drivers and license",
      body: "Only the renter named here may drive. The renter holds a valid driver's license, uploads it before pickup and shows the same license at pickup.",
    },
    {
      heading: "5. Insurance",
      body: "The renter carries car insurance that meets the state's minimum liability requirements and uploads proof before pickup, or buys coverage before driving.",
    },
    {
      heading: "6. Fuel, condition and photos",
      body: "The vehicle is handed over clean and full. The renter records its condition with pickup photos in Carrus, returns it with the same fuel level, and is not charged for damage shown in the pickup photos.",
    },
    {
      heading: "7. Use of the vehicle",
      body: "No smoking, no off-road driving, no towing, no racing and no rideshare or delivery work. Pets only with the host's permission.",
    },
    {
      heading: "8. Tolls, tickets and accidents",
      body: "The renter pays tolls and tickets during the rental. In an accident, call 911 if anyone is hurt, then tell the host right away.",
    },
  ];
}

export const AGREEMENT_DISCLAIMER = "Prototype agreement for a class demo. It is not a legal contract and no real rental takes place.";
