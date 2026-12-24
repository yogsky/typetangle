// A large settings object. Two typos and one missing nested value hide in 40+ properties.
interface Settings {
  appName: string; version: string; locale: string; timezone: string; debug: boolean;
  server: { host: string; port: number; tls: { enabled: boolean; cert: string; key: string } };
  database: { url: string; pool: { min: number; max: number; idleMs: number }; replicas: string[] };
  cache: { driver: "redis" | "memory"; ttlSeconds: number; prefix: string };
  auth: { issuer: string; audience: string; jwtSecret: string; sessionMinutes: number; providers: ("google" | "github" | "saml")[] };
  mail: { from: string; smtp: { host: string; port: number; secure: boolean; user: string; pass: string } };
  limits: { rps: number; burst: number; bodyKb: number; uploadMb: number };
  features: { beta: boolean; darkMode: boolean; exports: boolean; sso: boolean };
  logging: { level: "debug" | "info" | "warn" | "error"; json: boolean; sinks: string[] };
  telemetry: { enabled: boolean; endpoint: string; sampleRate: number };
}

export const settings: Settings = {
  appName: "acme", version: "1.4.0", locale: "en", timezone: "UTC", debug: false,
  server: { host: "0.0.0.0", port: "8080", tls: { enabled: true, cert: "c.pem" } },
  database: { url: "postgres://x", pool: { min: 1, max: 10, idleMs: 3000 }, replicas: [] },
  cache: { driver: "redis", ttlSeconds: 60, prefix: "a:" },
  auth: { issuer: "i", audience: "a", jwtSecret: "s", sessionMinutes: 30, providers: ["google", "okta"] },
  mail: { from: "a@b.c", smtp: { host: "h", port: 25, secure: false, user: "u", password: "p" } },
  limits: { rps: 10, burst: 20, bodyKb: 100, uploadMb: 10 },
  features: { beta: true, darkMode: true, exports: false, sso: false },
  logging: { level: "verbose", json: true, sinks: ["stdout"] },
  telemetry: { enabled: true, endpoint: "https://t", sampleRate: "0.1" },
};
