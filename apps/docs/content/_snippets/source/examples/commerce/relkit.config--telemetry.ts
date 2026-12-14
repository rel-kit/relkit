telemetry: {
  redaction: { mode: "development-redacted", maxBytes: 65_536 },
  localRetention: { maxRecords: 2_000, maxAgeMs: 3_600_000, maxBytes: 16_777_216 },
  exportSampling: { traceRate: 0.25, minimumLogLevel: "info" },
  exporters: {
    errors: sentry({
      dsn: envVar.secret("SENTRY_DSN"),
      environment: envVar.string("SENTRY_ENVIRONMENT"),
    }),
    traces: otlp({
      endpoint: envVar.url("OTLP_ENDPOINT"),
      headers: { authorization: envVar.secret("OTLP_AUTHORIZATION") },
      serviceName: "commerce-api",
    }),
  },
},
