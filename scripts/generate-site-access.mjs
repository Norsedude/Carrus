import { randomBytes, scryptSync } from "node:crypto";

// Usage: node scripts/generate-site-access.mjs [password]
// With no argument a random password is generated.
const chosen = process.argv[2];
const password = chosen ?? randomBytes(24).toString("base64url");
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64).toString("hex");
const secret = randomBytes(48).toString("base64url");

const header = chosen
  ? "Hash generated for the password you passed. Do not commit these values.\n\n"
  : `Save the password in a password manager. Do not commit these values.\n\nSite password: ${password}\n`;
process.stdout.write(`${header}SITE_ACCESS_PASSWORD_HASH=${salt.toString("hex")}:${hash}\nSITE_ACCESS_SESSION_SECRET=${secret}\n`);
