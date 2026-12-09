import type { SlotVariantSpec } from "../../data/schema";
import type { VariantBuilder } from "./types";
export type { VariantBuilder } from "./types";

// Stage 4 registers builders by the frozen variant ID.
export const VariantBuilderRegistry: Record<
  string,
  VariantBuilder | undefined
> = {};

export function variantAvailable(variant: SlotVariantSpec) {
  return (
    variant.availability !== "schema_reserved" ||
    !!VariantBuilderRegistry[variant.variantId]
  );
}
