import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function hashParentPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
  return `${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

async function verifyParentPassword(password, passwordHash) {
  const [saltHex, keyHex, ...extra] = String(passwordHash || "").split(":");
  if (extra.length || !/^[a-f\d]{32}$/i.test(saltHex || "")
    || !/^[a-f\d]{128}$/i.test(keyHex || "")) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), KEY_LENGTH, SCRYPT_OPTIONS);
  return crypto.timingSafeEqual(actual, expected);
}

export { hashParentPassword, verifyParentPassword };
