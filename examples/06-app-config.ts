// The billing service moved from environment variables to a typed config file. The values were copied over as they were:
// numbers as strings, the old logger's levels, and the names the old variables had.

interface Settings {
  appName: string;
  server: { host: string; port: number; tls: { enabled: boolean; cert: string; key: string } };
  database: { url: string; pool: { min: number; max: number } };
  cache: { driver: "redis" | "memory"; ttlSeconds: number };
  auth: { issuer: string; sessionMinutes: number; providers: ("google" | "github" | "saml")[] };
  mail: { from: string; smtp: { host: string; port: number; user: string; pass: string } };
  logging: { level: "debug" | "info" | "warn" | "error"; json: boolean };
  telemetry: { enabled: boolean; endpoint: string; sampleRate: number };
}

export const settings: Settings = {
  appName: "billing",
  server: { host: "0.0.0.0", port: "8080", tls: { enabled: true, cert: "/etc/ssl/billing.pem" } },
  database: { url: "postgres://localhost/billing", pool: { min: 1, max: 10 } },
  cache: { driver: "redis", ttlSeconds: 60 },
  auth: { issuer: "https://auth.example.com", sessionMinutes: 30, providers: ["google", "okta"] },
  mail: {
    from: "billing@example.com",
    smtp: { host: "smtp.example.com", port: 587, user: "billing", password: "" },
  },
  logging: { level: "verbose", json: true },
  telemetry: { enabled: true, endpoint: "https://otel.example.com", sampleRate: "0.1" },
};
