import { baseParts, type Part } from "./catalog";
import type { SwappableSlotDefinition, Vec3 } from "./schema";
export const hydraulic = "hydraulic_disc_2piston_pm";
export const mechanical = "mechanical_disc_single_piston";
const replacements: Record<string, [string, string, string]> = {
  brake_levers_hoses: [
    "brake_levers_mechanical",
    "线拉刹把与线管",
    "Cable levers & housing",
  ],
  brake_caliper_front: [
    "brake_caliper_mechanical_front",
    "前机械卡钳",
    "Front cable caliper",
  ],
  brake_caliper_rear: [
    "brake_caliper_mechanical_rear",
    "后机械卡钳",
    "Rear cable caliper",
  ],
};
const slots = [
  [
    "rear_frame",
    "后三角",
    "Rear triangle",
    "frame.bb_shell",
    "hardtail_alloy_29",
    "铝合金硬尾",
    "四连杆软尾",
  ],
  [
    "fork",
    "前叉",
    "Fork",
    "frame.head_tube_lower",
    "air_suspension_120mm_boost",
    "气压避震",
    "直叉",
  ],
  [
    "drivetrain_front",
    "前传动",
    "Crankset",
    "frame.bb_shell",
    "crankset_1x_32t_narrow_wide",
    "单盘正负齿",
    "双盘",
  ],
  [
    "drivetrain_rear",
    "后传动",
    "Rear drive",
    "rear_hub.freehub",
    "cassette_11s_11_51t_rd",
    "11 速广域",
    "12 速",
  ],
  [
    "brakes",
    "制动",
    "Brakes",
    "fork.brake_mount",
    hydraulic,
    "双活塞油压碟刹",
    "机械单边线拉碟刹",
  ],
  [
    "wheelset",
    "轮组",
    "Wheelset",
    "fork.axle_axis",
    "wheelset_29_boost_ta_tube",
    "29 英寸桶轴",
    "真空胎",
  ],
  [
    "seatpost",
    "座管",
    "Seatpost",
    "frame.seat_tube_clamp",
    "rigid_seatpost_alloy",
    "铝合金直座管",
    "升降座管",
  ],
];
// Mounts in the procedural model's coordinate system (axles share the Y datum).
const mounts: Record<string, Vec3> = {
  rear_frame: [-0.3, 0.71, 0],
  fork: [0.9, 1.55, 0],
  drivetrain_front: [-0.3, 0.71, 0],
  drivetrain_rear: [-1.35, 0.87, 0.11],
  brakes: [1.205, 1.01, -0.116],
  wheelset: [1.32, 0.87, 0],
  seatpost: [-0.62, 1.63, 0],
};
export const SwappableSlotRegistry: SwappableSlotDefinition[] = slots.map(
  ([key, nameZh, nameEn, mountPointId, id, label, next]) => {
    const slotId = "slot." + key;
    const partIds = baseParts
      .filter((p) => p.slotId === slotId)
      .map((p) => p.partId);
    const variant = {
      variantId: id,
      nameZh: label,
      nameEn: id,
      availability: "implemented_v1" as const,
      partIds,
      descriptionZh: label,
    };
    return {
      slotId,
      nameZh,
      nameEn,
      mountPointId,
      mountOrigin: mounts[key],
      defaultVariantId: id,
      variants: [
        variant,
        {
          ...variant,
          variantId: key === "brakes" ? mechanical : key + "_extension",
          nameZh: next,
          nameEn: next,
          descriptionZh: next,
          availability: key === "brakes" ? "implemented_v1" : "schema_reserved",
          partIds: partIds.map((p) => replacements[p]?.[0] ?? p),
        },
      ],
    };
  },
);
export type AssemblyPart = Part & { baseId: string };
export function AssemblyResolver(
  selection: Record<string, string>,
): AssemblyPart[] {
  const active = new Map(
    SwappableSlotRegistry.map((slot) => {
      const id = selection[slot.slotId] ?? slot.defaultVariantId;
      const variant = slot.variants.find(
        (v) => v.variantId === id && v.availability === "implemented_v1",
      );
      if (!variant) throw new Error("未实装的槽位变体 " + id);
      return [slot.slotId, variant];
    }),
  );
  return baseParts.map((p) => {
    const slot = active.get(p.slotId);
    const replacement =
      slot && !slot.partIds.includes(p.partId) && replacements[p.partId];
    return replacement
      ? {
          ...p,
          baseId: p.partId,
          partId: replacement[0],
          nameZh: replacement[1],
          nameEn: replacement[2],
          spec: "拉线比 · 固定片间隙",
        }
      : { ...p, baseId: p.partId };
  });
}
