import type { SlotVariantSpec } from "../../data/schema";
import type { VariantBuilder } from "./types";
import { crankset2xBuilder } from "./drivetrainFront";
export type { VariantBuilder } from "./types";

// Stage 4 registers builders by the frozen variant ID.
export const VariantBuilderRegistry: Record<
  string,
  VariantBuilder | undefined
> = {
  crankset_2x_36_26t: crankset2xBuilder,
};

export function variantAvailable(variant: SlotVariantSpec) {
  return (
    variant.availability !== "schema_reserved" ||
    !!VariantBuilderRegistry[variant.variantId]
  );
}
