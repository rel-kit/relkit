export const starterEmailCapabilities = {
  schedule: true,
  update: true,
  cancel: true,
  status: true,
  idempotency: true,
  batch: { max: 100, attachments: true, schedule: true },
} as const;
