import { isRoad, roadPart } from "./road";
import { BB, SEAT, CROWN, FRONT_AXLE, QR_REAR_HALF_WIDTH, l2Anchors } from "../engine/frameDatums";
import { subsystemPartIds as newSubsystemPartIds } from "./v3-ids";
import { baseParts, type Part } from "./catalog";
import {
  slotVariantIds,
  variantChanges,
  partNames,
  subsystemPartIds,
} from "./v2-ids";
import type { SlotVariantSpec, SwappableSlotDefinition, Vec3 } from "./schema";
export const [hydraulic, mechanical] = slotVariantIds["slot.brakes"];
const slots = [
  ["rear_frame", "后三角", "Rear triangle", "frame.bb_shell", "铝合金硬尾"],
  ["fork", "前叉", "Fork", "frame.head_tube_lower", "气压避震"],
  ["drivetrain_front", "前传动", "Crankset", "frame.bb_shell", "单盘正负齿"],
  ["drivetrain_rear", "后传动", "Rear drive", "rear_hub.freehub", "11 速广域"],
  ["brakes", "制动", "Brakes", "fork.brake_mount", "双活塞油压碟刹"],
  ["wheelset", "轮组", "Wheelset", "fork.axle_axis", "29 英寸桶轴"],
  ["seatpost", "座管", "Seatpost", "frame.seat_tube_clamp", "铝合金直座管"],
];
// Mounts in the procedural model's coordinate system (axles share the Y datum).
const mounts: Record<string, Vec3> = {
  rear_frame: BB,
  fork: CROWN,
  drivetrain_front: BB,
  drivetrain_rear: l2Anchors.drivetrain_shift,
  brakes: l2Anchors.hydraulic_disc,
  wheelset: FRONT_AXLE,
  seatpost: SEAT,
};
export const SwappableSlotRegistry: SwappableSlotDefinition[] = slots.map(
  ([key, nameZh, nameEn, mountPointId, label]) => {
    const slotId = "slot." + key;
    const [defaultVariantId] = slotVariantIds[slotId];
    const base = baseParts.filter((part) => part.slotId === slotId);
    const variants = slotVariantIds[slotId].map(
      (variantId): SlotVariantSpec => {
        const changes = variantChanges[variantId];
        const overrides = changes?.partOverrides ?? {};
        const extraParts = (changes?.extraParts ?? []).map(
          (id): Part => ({
            partId: id,
            slotId,
            systemId: id === "rear_shock" ? "suspension" : base[0].systemId,
            nameZh: partNames[id],
            nameEn: id.replaceAll("_", " "),
            spec: "",
          }),
        );
        return {
          variantId,
          nameZh: changes?.nameZh ?? label,
          nameEn: variantId,
          descriptionZh: changes?.nameZh ?? label,
          availability:
            variantId === defaultVariantId || variantId === mechanical
              ? "implemented_v1"
              : "implemented_v2",
          partIds: [
            ...base.flatMap((p) =>
              p.partId in overrides ? (overrides[p.partId] ?? []) : p.partId,
            ),
            ...extraParts.map((p) => p.partId),
          ],
          partOverrides: overrides,
          extraParts,
          ...(variantId === "single_speed_kit" && {
            requires: {
              "slot.drivetrain_front": ["crankset_1x_32t_narrow_wide"],
            },
          }),
          ...(variantId === "wheelset_275_qr_tube" && {
            geometryHints: { wheelRadiusScale: 27.5 / 29, rearHalfWidth: QR_REAR_HALF_WIDTH },
          }),
          ...(variantId === mechanical && { armControlLabel: "拉动线碟悬臂" }),
        };
      },
    );
    return {
      slotId,
      nameZh,
      nameEn,
      mountPointId,
      mountOrigin: mounts[key],
      defaultVariantId,
      variants,
    };
  },
);

export const defaultSelection: Record<string, string> = Object.fromEntries(
  SwappableSlotRegistry.map((s) => [s.slotId, s.defaultVariantId]),
);
export function selectedVariants(selection: Record<string, string>) {
  return SwappableSlotRegistry.map((slot) => {
    const id = selection[slot.slotId] ?? slot.defaultVariantId;
    const variant = slot.variants.find((v) => v.variantId === id);
    if (!variant) throw new Error("未知槽位变体 " + id);
    return variant;
  });
}

const mechanicalNames: Record<string, string> = {
  brake_levers_mechanical: "Cable levers & housing",
  brake_caliper_mechanical_front: "Front cable caliper",
  brake_caliper_mechanical_rear: "Rear cable caliper",
};

export type AssemblyPart = Part & {
  baseId: string;
  variantId?: string;
  geometryHints?: SlotVariantSpec["geometryHints"];
};
export function AssemblyResolver(
  selection: Record<string, string>,
): AssemblyPart[] {
  const variants = selectedVariants(selection);
  const active = new Map(
    SwappableSlotRegistry.map((s, i) => [s.slotId, variants[i]]),
  );
  const hints = Object.assign({}, ...variants.map((v) => v.geometryHints));
  const parts = baseParts.flatMap((part): AssemblyPart[] => {
    const variant = active.get(part.slotId);
    const replacement = variant?.partOverrides?.[part.partId];
    if (replacement === null) return [];
    return [
      {
        ...part,
        baseId: part.partId,
        variantId: variant?.variantId,
        geometryHints: hints,
        ...(replacement && {
          partId: replacement,
          nameZh: partNames[replacement],
          nameEn:
            mechanicalNames[replacement] ?? replacement.replaceAll("_", " "),
          spec:
            variant?.variantId === mechanical
              ? "拉线比 · 固定片间隙"
              : (variant?.descriptionZh ?? part.spec),
        }),
      },
    ];
  });
  const resolved=parts.concat(
    variants.flatMap((v) =>
      (v.extraParts ?? []).map((p) => ({
        ...p,
        baseId: p.partId,
        variantId: v.variantId,
        geometryHints: hints,
      })),
    ),
  );
  if(isRoad(selection))for(const part of resolved){
    const spec=roadPart(part.partId,selection);
    if(spec)Object.assign(part,spec);
  }
  return resolved;
}

export function getAllExpectedPartIds() {
  return new Set([
    ...baseParts.map((p) => p.partId),
    ...SwappableSlotRegistry.flatMap((s) =>
      s.variants.flatMap((v) => v.partIds),
    ),
    ...Object.values(subsystemPartIds).flat(),
    ...Object.values(newSubsystemPartIds).flat(),
  ]);
}

// V1 records predate optional configuration fields in the knowledge packs.
export const legacyGuideRequirements: Record<string, Record<string, string>> = {
  "repair.disc_brake_rub": { "slot.brakes": hydraulic },
  "repair.mechanical_disc_cable_centering": { "slot.brakes": mechanical },
};
export const legacyPrincipleOverrides = {
  "principle.hydraulic_disc_pascal_seal": {
    [mechanical]: {
      titleZh: "拉线与悬臂夹紧",
      coreMechanismZh:
        "刹把收紧钢索，悬臂推动活动片，盘片轻微挠曲并接触固定片后产生夹紧力。",
    },
  },
};
