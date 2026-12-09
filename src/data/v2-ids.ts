// IF-01 / IF-02 v1.0. These identifiers are shared by assets and knowledge records.
export const slotVariantIds: Record<string, readonly string[]> = {
  "slot.rear_frame": ["hardtail_alloy_29", "full_sus_horst_29"],
  "slot.fork": [
    "air_suspension_120mm_boost",
    "coil_fork_100mm",
    "rigid_carbon_fork",
  ],
  "slot.drivetrain_front": [
    "crankset_1x_32t_narrow_wide",
    "crankset_2x_36_26t",
  ],
  "slot.drivetrain_rear": [
    "cassette_11s_11_51t_rd",
    "cassette_12s_10_51t_rd",
    "single_speed_kit",
  ],
  "slot.brakes": ["hydraulic_disc_2piston_pm", "mechanical_disc_single_piston"],
  "slot.wheelset": [
    "wheelset_29_boost_ta_tube",
    "wheelset_275_qr_tube",
    "wheelset_29_boost_ta_tubeless",
  ],
  "slot.seatpost": ["rigid_seatpost_alloy", "dropper_post_internal"],
};

export const variantChanges: Record<
  string,
  {
    nameZh: string;
    partOverrides?: Record<string, string | null>;
    extraParts?: string[];
  }
> = {
  full_sus_horst_29: {
    nameZh: "四连杆软尾",
    partOverrides: { frame_main: "frame_full_sus" },
    extraParts: ["rear_shock"],
  },
  coil_fork_100mm: {
    nameZh: "100 mm 弹簧叉",
    partOverrides: { suspension_fork: "fork_coil" },
  },
  rigid_carbon_fork: {
    nameZh: "碳纤维硬叉",
    partOverrides: { suspension_fork: "fork_rigid_carbon" },
  },
  crankset_2x_36_26t: {
    nameZh: "36/26T 双盘",
    partOverrides: { crankset_1x: "crankset_2x" },
    extraParts: ["front_derailleur", "shifter_left_cable"],
  },
  cassette_12s_10_51t_rd: {
    nameZh: "12 速广域",
    partOverrides: { cassette: "cassette_12s", chain_1x: "chain_12s" },
  },
  single_speed_kit: {
    nameZh: "单速",
    partOverrides: {
      cassette: "single_speed_cog",
      rear_derailleur: "chain_tensioner",
      shifter_cable: null,
    },
  },
  mechanical_disc_single_piston: {
    nameZh: "机械单边线拉碟刹",
    partOverrides: {
      brake_levers_hoses: "brake_levers_mechanical",
      brake_caliper_front: "brake_caliper_mechanical_front",
      brake_caliper_rear: "brake_caliper_mechanical_rear",
    },
  },
  wheelset_275_qr_tube: {
    nameZh: "27.5 英寸快拆",
    partOverrides: {
      wheel_front_rim_hub: "wheel_front_275_qr",
      wheel_rear_rim_hub: "wheel_rear_275_qr",
    },
  },
  wheelset_29_boost_ta_tubeless: {
    nameZh: "29 英寸桶轴真空胎",
    partOverrides: { tires_tubes: "tires_tubeless" },
  },
  dropper_post_internal: {
    nameZh: "内走线升降座管",
    partOverrides: { seatpost_clamp: "seatpost_dropper" },
    extraParts: ["dropper_remote"],
  },
};

export const partNames: Record<string, string> = {
  frame_full_sus: "四连杆软尾车架",
  rear_shock: "后胆",
  fork_coil: "弹簧前叉",
  fork_rigid_carbon: "碳纤维硬叉",
  crankset_2x: "双盘牙盘",
  front_derailleur: "前拨",
  shifter_left_cable: "左指拨与线管",
  cassette_12s: "12 速飞轮",
  chain_12s: "12 速链条",
  single_speed_cog: "单速齿片",
  chain_tensioner: "链条张紧器",
  wheel_front_275_qr: "27.5 英寸快拆前轮",
  wheel_rear_275_qr: "27.5 英寸快拆后轮",
  tires_tubeless: "真空胎",
  seatpost_dropper: "内走线升降座管",
  dropper_remote: "升降座管线控",
  brake_levers_mechanical: "线拉刹把与线管",
  brake_caliper_mechanical_front: "前机械卡钳",
  brake_caliper_mechanical_rear: "后机械卡钳",
};

function namespace(prefix: string, names: string[]) {
  return names.map((name) => "l2." + prefix + "." + name);
}

export const subsystemPartIds: Record<string, string[]> = {
  hydraulic_disc: namespace("brake", [
    "caliper_body_inner",
    "piston_left",
    "piston_seal_left",
    "brake_pad_left",
    "caliper_body_outer",
    "piston_right",
    "piston_seal_right",
    "brake_pad_right",
    "pad_spreader_spring",
    "pad_retaining_pin",
    "caliper_mount_bolts",
    "brake_rotor_disc",
    "rotor_fixing_bolts_6bolt",
    "bleed_port_cap",
    "banjo_hose_entry",
  ]),
  drivetrain_shift: namespace("drivetrain", [
    "hanger_group",
    "b_knuckle_group",
    "parallelogram_group",
    "p_knuckle_clutch_group",
    "cage_and_pulleys_group",
    "guide_pulley_group",
    "tension_pulley_group",
    "shifter_clamp_group",
    "shifter_body_group",
    "shifter_thumb_lever_group",
    "shifter_release_lever_group",
    "shifter_barrel_cable_group",
    "linkage_return_spring",
    "shifter_cover",
    "takeup_ratchet",
    "release_ratchet",
    "cable_spool",
    "release_pawl",
    "front_guide_cage",
    "front_cable_linkage",
  ]),
  headset_threadless: namespace("headset", [
    "top_cap",
    "preload_bolt",
    "stem_clamp",
    "spacer",
    "dust_cover",
    "compression_ring",
    "upper_bearing",
    "upper_cup",
    "head_tube",
    "lower_cup",
    "lower_bearing",
    "crown_race_steerer",
  ]),
  rear_hub_freehub: namespace("hub", [
    "hub_shell",
    "axle",
    "end_caps",
    "cartridge_bearings",
    "freehub_body",
    "pawls",
    "pawl_spring",
    "ratchet_ring",
    "cassette_stack",
    "lockring",
  ]),
  bottom_bracket_crank: namespace("bb", [
    "bb_shell",
    "drive_cup",
    "non_drive_cup",
    "cartridge_bearings",
    "spacer",
    "inner_sleeve",
    "drive_crank_spindle",
    "chainring",
    "left_crank",
    "preload_cap",
    "pinch_bolts",
  ]),
  air_suspension_fork: namespace("fork", [
    "lowers_arch",
    "dust_seals",
    "foam_rings",
    "stanchions_crown_steerer",
    "air_top_cap",
    "air_piston_shaft",
    "positive_chamber",
    "negative_chamber",
    "damper_cartridge",
    "lockout_knob",
  ]),
};
