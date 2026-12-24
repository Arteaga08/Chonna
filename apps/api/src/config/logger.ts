import pino from "pino";
import { env } from "./env.js";

/** Redaction rules, exported so tests and the http logger can reuse them. */
const redact = {
  paths: [
    "req.headers.cookie",
    "req.headers.authorization",
    'res.headers["set-cookie"]',
    "*.password",
    "*.token",
    "*.accessToken",
    "*.refreshToken",
    "*.jwt",
    "*.secret",
    "*.email",
    "*.phone",
    "*.twoFactorCode",
    "*.code",
    "*.pendingToken",
    "*.tokenHash",
    "*.manualEntryKey",
    "*.otpauthUrl",
    "*.qrCodeDataUrl",
    "*.encryptedSecret",
    "*.signature",
    "*.apiSecret",
  ],
  censor: "[redacted]",
};

/** Structured logger. PII and secrets are redacted at every level; `debug` only in development. */
const logger = pino({
  level: env.isDevelopment ? "debug" : env.isTest ? "silent" : "info",
  redact,
  transport: env.isDevelopment
    ? { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } }
    : undefined,
});

export { logger, redact };
