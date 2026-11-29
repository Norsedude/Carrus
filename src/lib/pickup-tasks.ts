// What a renter has to do before and at pickup. Pure, so the trip page, the
// inbox and tests all agree on the same list.

export type DocumentKind = "drivers_license" | "insurance";
export const DOCUMENT_KINDS: readonly DocumentKind[] = ["drivers_license", "insurance"];
export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  drivers_license: "Driver's license",
  insurance: "Proof of insurance",
};

export type TaskKey = "agreement" | DocumentKind | "pickup_photos";

export type PrepTask = {
  key: TaskKey;
  title: string;
  detail: string;
  done: boolean;
  /** False while the task cannot be started yet (pickup photos before the car is ready). */
  available: boolean;
};

/** Reservation states in which the renter still has pickup preparation to do. */
export const PREP_STATES = ["pending_partner", "confirmed", "ready_for_pickup"] as const;
/** States in which paperwork may still be signed or uploaded. */
export const PAPERWORK_STATES = ["pending_partner", "confirmed", "ready_for_pickup", "active"] as const;

export function isPrepState(state: string): boolean {
  return (PREP_STATES as readonly string[]).includes(state);
}

export function prepTasks(input: {
  state: string;
  agreementSigned: boolean;
  documents: readonly DocumentKind[];
  pickupChecked: boolean;
}): PrepTask[] {
  if (!isPrepState(input.state)) return [];
  const has = (k: DocumentKind) => input.documents.includes(k);
  const ready = input.state === "ready_for_pickup";
  return [
    { key: "agreement", title: "Sign the rental agreement", detail: "Read the rules for this rental and sign with your name.", done: input.agreementSigned, available: true },
    { key: "drivers_license", title: "Upload your driver's license", detail: "A clear photo of the front, or a PDF. Bring the same license to pickup.", done: has("drivers_license"), available: true },
    { key: "insurance", title: "Upload proof of insurance", detail: "Your insurance card or declarations page (photo or PDF).", done: has("insurance"), available: true },
    {
      key: "pickup_photos",
      title: "Take pickup photos",
      detail: ready ? "At the car: photograph the exterior, the fuel gauge and the interior." : "Opens when the host marks the car ready for pickup.",
      done: input.pickupChecked,
      available: ready,
    },
  ];
}

export const openTaskCount = (tasks: PrepTask[]) => tasks.filter((t) => !t.done).length;
