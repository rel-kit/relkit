/** What a descriptor's word is derived from. */
export interface DescriptorWordInput {
  /** The declared `id`, if any. */
  readonly id?: string | undefined;
  /** The descriptor's file name or path, such as `functions/create-order.function.ts`. */
  readonly file: string;
}

/** What a descriptor's name is derived from. */
export interface DescriptorNameInput extends DescriptorWordInput {
  /** The service the descriptor belongs to: its service folder. */
  readonly service: string;
}
