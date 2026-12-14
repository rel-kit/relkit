const uploadedFile = s.file({
  maxBytes: 1024 * 1024 * 10,
  mediaTypes: ["image/jpeg", "image/png"],
});
export const uploadAssets = defineFunction({
  input: s.object({
    label: s.string().min(1),
    primary: uploadedFile,
    attachments: s.array(uploadedFile),
  }),
});
