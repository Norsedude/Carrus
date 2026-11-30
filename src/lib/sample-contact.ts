import { randomBytes } from "node:crypto";

// Sample driver contact details prefilled at checkout, so the demo flow needs
// no typing. 555-01xx numbers are reserved for fiction; example.com cannot
// receive mail. Renters can replace them with their own.

export const SAMPLE_CONTACT_NAME = "John Doe";
export const SAMPLE_CONTACT_PHONE = "408-555-0123";

/**
 * A fresh sample email for each guest checkout. Unique, so guests never share
 * one auth user (which would mix their reservations) and no real address is used.
 */
export function sampleGuestEmail(): string {
  return `john.doe.${randomBytes(4).toString("hex")}@example.com`;
}
