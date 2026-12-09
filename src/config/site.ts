import OFFICIAL_SITE_HOSTNAMES from "./official-site-hostnames.json";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const OFFICIAL_HOST = OFFICIAL_SITE_HOSTNAMES[0];
const OFFICIAL_HOSTNAME_SET = new Set<string>(OFFICIAL_SITE_HOSTNAMES);

export const DEFAULT_SITE_URL = "http://localhost:3000";

export function readSiteUrl(value = process.env.SITE_URL): URL {
  let url: URL;
  try {
    url = new URL(value?.trim() || DEFAULT_SITE_URL);
  } catch {
    throw new Error("SITE_URL deve ser uma URL HTTPS válida.");
  }

  const localHttp = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (
    (url.protocol !== "https:" && !localHttp) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("SITE_URL deve ser uma origem HTTPS sem caminho, credenciais ou parâmetros.");
  }

  if (OFFICIAL_HOSTNAME_SET.has(url.hostname)) url.hostname = OFFICIAL_HOST;
  return url;
}

export function getSiteConfiguration(environment: NodeJS.ProcessEnv = process.env) {
  let url: URL;
  try {
    url = readSiteUrl(environment.SITE_URL);
  } catch {
    url = new URL(DEFAULT_SITE_URL);
  }
  const indexable = environment.NODE_ENV === "production" &&
    url.protocol === "https:" && url.port === "" && OFFICIAL_HOSTNAME_SET.has(url.hostname);

  return { url: url.origin, origin: url.origin, indexable };
}

export function getContactAllowedOrigins(siteUrl: string, nodeEnvironment?: string) {
  const url = readSiteUrl(siteUrl);
  if (nodeEnvironment === "production" && url.protocol !== "https:") return [];

  const origins = [url.origin];
  if (url.origin === `https://${OFFICIAL_HOST}`) {
    origins.push(`https://www.${OFFICIAL_HOST}`);
  }
  return origins;
}
