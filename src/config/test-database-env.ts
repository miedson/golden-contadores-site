const LOCAL_DATABASES = new Set(["golden_website_local", "golden_website_test"]);
const EXPECTED_ROLES: Record<string, string> = {
  DATABASE_URL: "website_web",
  TEST_DATABASE_ADMIN_URL: "golden_test_admin",
  TEST_MIGRATION_DATABASE_URL: "website_migrator",
  TEST_WORKER_DATABASE_URL: "website_worker"
};

export function getLocalTestDatabaseUrl(
  variable: keyof typeof EXPECTED_ROLES,
  environment: Record<string, string | undefined> = process.env
) {
  const value = environment[variable]?.trim();
  if (!value) return undefined;

  try {
    const url = new URL(value);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const database = decodeURIComponent(url.pathname.slice(1));
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !isLoopback ||
      decodeURIComponent(url.username) !== EXPECTED_ROLES[variable] ||
      !url.password ||
      !LOCAL_DATABASES.has(database)
    ) {
      throw new Error("unsafe database target");
    }
    return value;
  } catch {
    throw new Error(`${variable} deve usar a role esperada e um PostgreSQL local de teste.`);
  }
}

export function requireLocalTestDatabaseUrl(
  variable: keyof typeof EXPECTED_ROLES,
  environment: Record<string, string | undefined> = process.env
) {
  const value = getLocalTestDatabaseUrl(variable, environment);
  if (!value) throw new Error(`${variable} é necessária para os testes locais isolados.`);
  return value;
}
