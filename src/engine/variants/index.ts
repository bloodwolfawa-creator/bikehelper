import type { SlotVariantSpec } from "../../data/schema";
import type { VariantBuilder } from "./types";
import { forkVariants } from "./fork";
import { seatpostVariants } from "./seatpost";
import { wheelsetVariants } from "./wheelset";

export type { VariantBuilder } from "./types";
export const VariantBuilderRegistry: Record<string, VariantBuilder | undefined> =
  Object.assign({}, forkVariants, seatpostVariants, wheelsetVariants);
export function variantAvailable(variant: SlotVariantSpec) {
  return (
    variant.availability !== "schema_reserved" ||
    !!VariantBuilderRegistry[variant.variantId]
  );
}
