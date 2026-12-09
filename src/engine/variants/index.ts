import type { SlotVariantSpec } from "../../data/schema";
import type { VariantBuilder } from "./types";
import { crankset2xBuilder } from "./drivetrainFront";
import { cassette12sBuilder, singleSpeedBuilder } from "./drivetrainRear";
import { fullSusBuilder } from "./rearFrame";
export type { VariantBuilder } from "./types";

// Stage 4 registers builders by the frozen variant ID.
export const VariantBuilderRegistry: Record<
  string,
  VariantBuilder | undefined
> = {
  crankset_2x_36_26t: crankset2xBuilder,
  cassette_12s_10_51t_rd: cassette12sBuilder,
  single_speed_kit: singleSpeedBuilder,
  full_sus_horst_29: fullSusBuilder,
};

export function variantAvailable(variant: SlotVariantSpec) {
  return (
    variant.availability !== "schema_reserved" ||
    !!VariantBuilderRegistry[variant.variantId]
  );
}
