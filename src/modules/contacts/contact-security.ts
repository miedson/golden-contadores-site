import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export function isAllowedContactOrigin(request: Request, allowedOrigins: readonly string[]) {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return false;

  let origin: string;
  try {
    const parsed = new URL(originHeader);
    if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) return false;
    origin = parsed.origin;
  } catch {
    return false;
  }

  if (!allowedOrigins.includes(origin)) return false;
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  return fetchSite === undefined || fetchSite === "same-origin" || fetchSite === "same-site";
}

export function trustedCloudflareClientAddress(headers: Headers) {
  const candidate = headers.get("cf-connecting-ip")?.trim();
  if (!candidate || candidate.includes(",") || isIP(candidate) === 0) return null;
  return candidate;
}

function ipv6Prefix64(address: string) {
  const normalized = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const halves = normalized.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length > 1 && halves[1] ? halves[1].split(":") : [];
  const groups = halves.length === 1
    ? left
    : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((group) => Number.parseInt(group || "0", 16).toString(16).padStart(4, "0")).join("");
}

export function contactRateLimitSubjectHash(address: string, secret: string) {
  const family = isIP(address);
  if (!family) throw new Error("Invalid network address.");
  const network = family === 4 ? `ipv4:${address}` : `ipv6-64:${ipv6Prefix64(address)}`;
  return createHmac("sha256", secret).update("golden-contact-rate-v1\0").update(network).digest("hex");
}
