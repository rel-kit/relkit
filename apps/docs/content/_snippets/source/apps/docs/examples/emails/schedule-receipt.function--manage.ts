const { status } = await receipt.get(id);
await receipt.update(id, { scheduledAt: new Date("2027-01-06T09:00:00Z") });
await receipt.cancel(id);
