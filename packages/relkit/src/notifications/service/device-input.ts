/** What a browser or an application tells about itself when it registers for pushes. */
import { s, type InferOutput } from "../../schema/index.js";

/** Far above the few hundred characters a provider's address has. */
const MAX_ADDRESS_LENGTH = 4_096;

/** Above the 35 characters a language tag is known to need. */
const LANGUAGE = /^(?=.{1,64}$)[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u;

const address = () => s.string().min(1).max(MAX_ADDRESS_LENGTH);

/** The ID the installation made for itself and keeps: whoever has it can remove the device. */
export const installationId = s.string().uuid();

/** A device, as it registers. */
export const deviceInput = s.object({
  installationId,
  adapter: s.string().min(1).max(255),
  platform: s.union([s.literal("web"), s.literal("ios"), s.literal("android")]),
  address: s.union([
    s.object({ kind: s.literal("token"), token: address() }),
    s.object({ kind: s.literal("fid"), fid: address() }),
  ]),
  locale: s
    .string()
    .refine((locale) => LANGUAGE.test(locale), 'Expected a language, such as "en" or "ar-EG"')
    .optional(),
});

/** The type of {@link deviceInput}. */
export type DeviceInput = InferOutput<typeof deviceInput>;
