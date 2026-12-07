import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { canonicalJson } from "../jobs/job-contract";
import type { NormalizedContactRequest } from "./contact-request-schema";

const fingerprintSchema = /^[0-9a-f]{64}$/;

export function fingerprintContactRequest(input: NormalizedContactRequest, secret: string) {
  return createHmac("sha256", secret)
    .update("golden-contact-submission-v1\0")
    .update(canonicalJson(input))
    .digest("hex");
}

export function contactFingerprintsMatch(first: string, second: string) {
  if (!fingerprintSchema.test(first) || !fingerprintSchema.test(second)) return false;
  return timingSafeEqual(Buffer.from(first, "hex"), Buffer.from(second, "hex"));
}
