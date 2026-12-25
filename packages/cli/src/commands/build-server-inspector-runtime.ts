/** Fixed live provider/job fragments reuse the generated application runtime without selecting tool dependencies. */
export const NATIVE_JOBS_INSPECTOR_SOURCE = `    ...((plan.jobs ?? []).length === 0 ? {} : {
      jobs: {
      bindings: () => [...nativeJobsRuntimes.values()].map((runtime) => ({
        service: runtime.service,
        serviceGeneration: runtime.serviceGeneration,
        ...(runtime.capabilities.provider === undefined ? {} : { provider: runtime.capabilities.provider }),
        capabilities: {
          features: runtime.capabilities.features,
          ...(runtime.capabilities.limits === undefined ? {} : { limits: runtime.capabilities.limits }),
        },
        health: async () => ({ state: "available", serviceGeneration: runtime.serviceGeneration }),
        list: (query, context) => runInJobsRuntime(runtime, () => createJobsControls(runtime).list(query, { signal: context.signal })),
        get: (runId, context) => runInJobsRuntime(runtime, () => createJobsControls(runtime).get(runId, { signal: context.signal })),
        observe: (runId, after, context) => runInJobsRuntime(runtime, () => createJobsControls(runtime).observe({ runId, ...(after === undefined ? {} : { after }) }, { signal: context.signal })),
        cancel: (runId, operationId, reason, context) => runInJobsRuntime(runtime, () => createJobsControls(runtime).cancel(runId, { operationId, ...(reason === undefined ? {} : { reason }), signal: context.signal })),
        retry: (runId, operationId, context) => runInJobsRuntime(runtime, () => createJobsControls(runtime).retry(runId, { operationId, signal: context.signal })),
        ...(runtime.adapter.schedules === undefined ? {} : {
          schedules: {
            list: (query, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.list({ ...query, signal: context.signal });
            },
            get: (id, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.get(id, { signal: context.signal });
            },
            upsert: (definition, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.upsert(definition, { operationId: context.operationId ?? crypto.randomUUID(), signal: context.signal });
            },
            pause: (id, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.pause(id, { operationId: context.operationId ?? crypto.randomUUID(), signal: context.signal });
            },
            resume: (id, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.resume(id, { operationId: context.operationId ?? crypto.randomUUID(), signal: context.signal });
            },
            delete: (id, context) => {
              const schedules = createJobsControls(runtime).schedules;
              if (schedules === undefined) throw new Error("Native schedules are unavailable");
              return schedules.delete(id, { operationId: context.operationId ?? crypto.randomUUID(), signal: context.signal });
            },
          },
        }),
      })),
      ...(process.env.RELKIT_JOBS_CURSOR_SECRET === undefined
        ? {}
        : { cursorSecret: process.env.RELKIT_JOBS_CURSOR_SECRET }),
      },
    }),
`;

/**
 * Event publish, replay, status, retry and cancel through the application's own event client and
 * event providers. `module` is the lazily imported `relkit/inspector-api`, so production servers,
 * which register no inspector, never load it.
 */
export const EVENT_ACTIONS_INSPECTOR_SOURCE = `      events: module.createInspectorEventActions({
        events: plan.events ?? [],
        provider: async (profile) => {
          const providerRegistry = await providerStartup;
          if (providerRegistry === undefined) throw new Error("Provider registry unavailable.");
          return provider(providerRegistry, "event", profile);
        },
        descriptors: () => [runtimeManifest.functions, runtimeManifest.targets, runtimeManifest.services]
          .flatMap((descriptors) => Object.values(descriptors ?? {})),
      }),`;

/** Fixed bucket/cache callbacks preserve native supports and preview behavior. */
export const RESOURCE_INSPECTOR_SOURCE = `    resources: {
      buckets: {
        supports: (bucketId) => supportsInspector("bucket", plan.buckets, bucketId, "list", "preview"),
        list: async ({ bucketId, ...request }) => (await resourceInspector("bucket", plan.buckets, bucketId)).list(request),
        preview: async ({ bucketId, ...request }) => (await resourceInspector("bucket", plan.buckets, bucketId)).preview(request),
      },
      cache: {
        supports: (cacheId) => supportsInspector("cache", plan.caches, cacheId, "scan", "value"),
        scan: async ({ cacheId, ...request }) => (await resourceInspector("cache", plan.caches, cacheId)).scan(request),
        value: async ({ cacheId, ...request }) => (await resourceInspector("cache", plan.caches, cacheId)).value(request),
      },
    },`;

/**
 * Email renders and test sends, the outbox read and PDF renders, through the application's own
 * bindings. An application without an email or a PDF registers neither. The notification authority is
 * undefined for an application without the notifications service.
 */
export const TEMPLATE_ACTIONS_INSPECTOR_SOURCE = `      ...(typeof createEmailBindings !== "function" ? {} : {
        emails: module.createInspectorEmailActions({
          emails: runtimeManifest.emails ?? {},
          bindings: inspectorEmailBindings,
          entryBindings: inspectorEntryBindings,
          outbox: inspectorEmailOutbox,
          missingVariables: inspectorMissingVariables,
        }),
      }),
      ...(typeof pdfSources !== "function" || runtimeManifest.pdfs === undefined ? {} : {
        pdfs: module.createInspectorPdfActions({ pdfs: runtimeManifest.pdfs, bindings: pdfSources }),
      }),
      ...(typeof inspectorPushOutbox !== "function" ? {} : {
        notifications: module.createInspectorNotificationActions({
          descriptors: Object.values(executableManifest.targets),
          databases: inspectorNotificationDatabases,
          invoke: (functionId, input) => invokeHttp({ functionId, input, source: "system" }),
          outbox: inspectorPushOutbox,
        }),
      }),`;
