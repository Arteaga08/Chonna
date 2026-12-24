import "dotenv/config";

/**
 * Fail-fast environment loader. `buildEnv` is pure (takes a source) so it can be
 * unit-tested; `env` is the frozen singleton the rest of the app imports.
 * `process.env` is never read outside this file.
 *
 * Criteria for required-vs-optional: BACKEND_ARCHITECTURE_GUIDELINES §4.
 */

type NodeEnv = "development" | "production" | "test";
type EnvSource = Record<string, string | undefined>;

function readNodeEnv(source: EnvSource): NodeEnv {
  const raw = source.NODE_ENV;
  if (raw === "production" || raw === "development" || raw === "test") return raw;
  throw new Error(
    `NODE_ENV inválido o ausente: "${raw}". Debe ser production, development o test.`,
  );
}

function requireEnv(source: EnvSource, key: string): string {
  const value = source[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`Falta la variable de entorno requerida: ${key}`);
  }
  return value;
}

function requireSecret(source: EnvSource, key: string, minLength: number): string {
  const value = requireEnv(source, key);
  if (value.length < minLength) {
    throw new Error(`${key} debe tener al menos ${minLength} caracteres (tiene ${value.length}).`);
  }
  return value;
}

function requireInProduction(source: EnvSource, key: string, nodeEnv: NodeEnv): string | undefined {
  const value = source[key];
  if (nodeEnv === "production" && (!value || value.trim().length === 0)) {
    throw new Error(`Falta la variable de entorno requerida en producción: ${key}`);
  }
  return value && value.trim().length > 0 ? value : undefined;
}

/** The URI must carry an explicit database name: the driver would silently fall back to `test`. */
function requireMongoUri(source: EnvSource): string {
  const uri = requireEnv(source, "MONGODB_URI");
  if (!/^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri)) {
    throw new Error("MONGODB_URI debe incluir el nombre de la base de datos antes del '?'.");
  }
  return uri;
}

function readPort(source: EnvSource): number {
  const port = Number(source.PORT ?? 4000);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`PORT inválido: "${source.PORT}".`);
  return port;
}

function readNonNegativeInt(
  source: EnvSource,
  key: string,
  defaultValue: number,
  nodeEnv: NodeEnv,
): number {
  requireInProduction(source, key, nodeEnv);
  const raw = source[key];
  if (raw === undefined || raw.trim().length === 0) return defaultValue;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${key} debe ser un entero no negativo (tiene "${raw}").`);
  }
  return parsed;
}

/** Explicit switch (BACKEND_SECURITY §9): on by default everywhere except development/test. */
function readRateLimitEnabled(source: EnvSource, nodeEnv: NodeEnv): boolean {
  const raw = source.RATE_LIMIT_ENABLED;
  if (raw === undefined || raw.trim().length === 0) {
    return nodeEnv !== "development" && nodeEnv !== "test";
  }
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`RATE_LIMIT_ENABLED inválido: "${raw}". Debe ser true o false.`);
}

/** Same explicit-switch pattern as the rate limiter; `false` is never allowed in production. */
function readCookieSecure(source: EnvSource, nodeEnv: NodeEnv): boolean {
  const raw = source.COOKIE_SECURE;
  if (raw === undefined || raw.trim().length === 0) {
    return nodeEnv !== "development" && nodeEnv !== "test";
  }
  if (raw !== "true" && raw !== "false") {
    throw new Error(`COOKIE_SECURE inválido: "${raw}". Debe ser true o false.`);
  }
  if (raw === "false" && nodeEnv === "production") {
    throw new Error("COOKIE_SECURE no puede ser false en producción.");
  }
  return raw === "true";
}

/** Optional string: empty/whitespace counts as absent. */
function readOptional(source: EnvSource, key: string): string | undefined {
  const value = source[key];
  return value && value.trim().length > 0 ? value : undefined;
}

/** Optional secret: absent is fine, but if present it must be long enough. */
function readOptionalSecret(source: EnvSource, key: string, minLength: number): string | undefined {
  return readOptional(source, key) ? requireSecret(source, key, minLength) : undefined;
}

const SIMPLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Comma-separated list of internal alert recipients; every entry must look like an email. */
function readEmailList(source: EnvSource, key: string): string[] {
  const raw = readOptional(source, key);
  if (!raw) return [];
  const emails = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  for (const email of emails) {
    if (!SIMPLE_EMAIL.test(email)) throw new Error(`${key} contiene un correo inválido.`);
  }
  return emails;
}

/** Optional http(s) URL. */
function readOptionalHttpUrl(source: EnvSource, key: string): string | undefined {
  const raw = readOptional(source, key);
  if (!raw) return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${key} no es una URL válida.`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${key} debe usar http o https.`);
  }
  return raw;
}

function buildEnv(source: EnvSource) {
  const nodeEnv = readNodeEnv(source);

  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === "production",
    isDevelopment: nodeEnv === "development",
    isTest: nodeEnv === "test",
    port: readPort(source),

    // Core: always required, in every environment.
    jwtSecret: requireSecret(source, "JWT_SECRET", 48),
    jwtRefreshSecret: requireSecret(source, "JWT_REFRESH_SECRET", 48),
    encryptionKey: requireSecret(source, "ENCRYPTION_KEY", 32),
    mongodbUri: requireMongoUri(source),

    // Required in production only.
    clientUrl: requireInProduction(source, "CLIENT_URL", nodeEnv) ?? "http://localhost:3000",
    trustProxyHops: readNonNegativeInt(source, "TRUST_PROXY_HOPS", 0, nodeEnv),

    rateLimitEnabled: readRateLimitEnabled(source, nodeEnv),

    // Auth. Token lifetimes are fixed policy (not configurable): 15 min access, 30 days sliding refresh.
    accessTokenTtl: "15m",
    refreshTokenTtlDays: 30,
    auditIpHmacKey: requireSecret(source, "AUDIT_IP_HMAC_KEY", 32),
    cookieSecure: readCookieSecure(source, nodeEnv),
    cookieDomain: readOptional(source, "COOKIE_DOMAIN"),
    // Without it no client-IP header is trusted (req.ip is used). The web proxy (M4) sends it, so it
    // is required in production; optional in development, where req.ip is the real socket.
    internalApiToken:
      requireInProduction(source, "INTERNAL_API_TOKEN", nodeEnv) === undefined
        ? undefined
        : requireSecret(source, "INTERNAL_API_TOKEN", 48),

    // Media (BACKEND_ARCHITECTURE §4): image upload is a core flow, so Cloudinary is required in
    // production. In development a missing credential answers 503, never a fake success.
    cloudinaryCloudName: requireInProduction(source, "CLOUDINARY_CLOUD_NAME", nodeEnv),
    cloudinaryApiKey: requireInProduction(source, "CLOUDINARY_API_KEY", nodeEnv),
    cloudinaryApiSecret: requireInProduction(source, "CLOUDINARY_API_SECRET", nodeEnv),
    cloudinaryFolder: readOptional(source, "CLOUDINARY_FOLDER") ?? `chonna/${nodeEnv}`,

    // Operational notifications: optional in every environment (fail-soft, a stub logs instead).
    resendApiKey: readOptional(source, "RESEND_API_KEY"),
    resendFromEmail: readOptional(source, "RESEND_FROM_EMAIL") ?? "onboarding@resend.dev",
    adminAlertEmails: readEmailList(source, "ADMIN_ALERT_EMAIL"),
    telegramBotToken: readOptional(source, "TELEGRAM_BOT_TOKEN"),
    telegramChatId: readOptional(source, "TELEGRAM_CHAT_ID"),

    // Web cache revalidation: optional (fail-soft); the shared secret is long when present.
    webRevalidateUrl: readOptionalHttpUrl(source, "WEB_REVALIDATE_URL"),
    revalidateSecret: readOptionalSecret(source, "REVALIDATE_SECRET", 48),

    // Only the seed script reads these; it fails on its own when they are missing.
    seedAdmin: {
      email: readOptional(source, "SEED_ADMIN_EMAIL"),
      password: readOptional(source, "SEED_ADMIN_PASSWORD"),
      firstName: readOptional(source, "SEED_ADMIN_FIRST_NAME"),
      paternalLastName: readOptional(source, "SEED_ADMIN_PATERNAL_LAST_NAME"),
      maternalLastName: readOptional(source, "SEED_ADMIN_MATERNAL_LAST_NAME"),
    },
  });
}

const env = buildEnv(process.env);

type Env = ReturnType<typeof buildEnv>;

export type { Env };
export { buildEnv, env };
