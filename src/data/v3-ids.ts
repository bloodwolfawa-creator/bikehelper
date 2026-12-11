// IF-V3-02. The entity lists preserve every unique reference from appendix A.3.
export const topicIds = [
  "safety.trip_readiness",
  "safety.weather_decision",
  "safety.road_incident_response",
  "safety.first_aid",
  "safety.injury_environmental_care",
  "safety.otc_medication_safety",
] as const;

export const checklistIds = [
  "inspection.pre_ride_safety",
  "inspection.weather_go_no_go",
] as const;

export const guideIds = [
  "safety.guide.trip_plan",
  "safety.guide.hydration_fueling",
  "safety.guide.group_night_riding",
  "safety.guide.fatigue_bike_fit",
  "safety.guide.communication_lost",
  "safety.guide.weather_observation",
  "safety.guide.weather_stop_recovery",
  "safety.guide.crash_scene",
  "safety.guide.brake_failure",
  "safety.guide.roadside_mechanical_stop",
  "safety.guide.emergency_call_6w",
  "safety.guide.cpr_aed",
  "safety.guide.choking",
  "safety.guide.bleeding_immobilization",
  "safety.guide.wound_care",
  "safety.guide.heat_illness",
  "safety.guide.cold_altitude",
  "safety.guide.allergy_glucose_bites",
  "safety.guide.otc_label_check",
  "safety.guide.medication_no_ride",
] as const;

export const symptomIds = [
  "safety.symptom.fatigue_control_decline",
  "safety.symptom.knee_wrist_pain",
  "safety.symptom.heat_neurologic",
  "safety.symptom.hypothermia",
  "safety.symptom.unresponsive_abnormal_breathing",
  "safety.symptom.major_bleeding",
  "safety.symptom.complete_airway_obstruction",
  "safety.symptom.suspected_spinal_injury",
  "safety.symptom.heatstroke",
  "safety.symptom.anaphylaxis",
  "safety.symptom.hace_hape",
  "safety.symptom.unsafe_swallow",
  "safety.symptom.medication_drowsiness",
  "safety.symptom.suspected_overdose",
] as const;

export const simulatorParamKeys = {
  drivetrain_shift: ["highLimit", "lowLimit", "barrelTurns", "bGapMm", "gearIndex", "cableClamped", "shiftInput"],
  hydraulic_disc: ["brakeType", "caliperOffset", "fixedPadTurns", "movingPadTurns", "leverTravel", "rotorInstalled", "bleedPortOpen", "inverted", "alignmentMethod"],
  headset_threadless: ["stemClampLeft", "stemClampRight", "topCapPreload", "spacerHeightMm", "rockTest", "steerTest"],
  wheel_truing: ["rimAngle", "leftNippleTurns", "rightNippleTurns", "lateralRunout", "radialRunout", "brokenSpoke", "rimDeformed"],
} as const;

// The three V2 benches are replaced by their V3 tuner benches, so the
// inventory below is what the registry actually binds. It overrides the V2
// list of the same id in the reference check; the V2 list stays frozen.
export const subsystemPartIds = {
  hydraulic_disc: [
    "l2.brake.brake_pad_left", "l2.brake.brake_pad_right",
    "l2.brake.pad_spreader_spring", "l2.brake.pad_retaining_pin",
    "l2.brake.caliper_mount_bolts", "l2.brake.brake_rotor_disc",
    "l2.brake.rotor_fixing_bolts_6bolt", "l2.brake.caliper_body_inner",
    "l2.brake.piston_left", "l2.brake.piston_seal_left",
    "l2.brake.caliper_body_outer", "l2.brake.piston_right",
    "l2.brake.piston_seal_right", "l2.brake.bleed_port_cap",
    "l2.brake.banjo_hose_entry", "l2.brake.mech_body",
    "l2.brake.mech_arm_outer", "l2.brake.mech_arm_inner",
    "l2.brake.mech_cable_anchor", "l2.brake.mech_cable",
    "l2.brake.pad_adjuster_inner", "l2.brake.pad_adjuster_outer",
    "l2.brake.hybrid_body", "l2.brake.hybrid_arm",
    "l2.brake.levers_body", "l2.brake.levers_blade",
    "l2.brake.levers_barrel", "l2.brake.levers_lockring",
    "l2.brake.levers_reservoir", "l2.brake.air_bubbles",
    "l2.brake.backlight_phone",
  ],
  drivetrain_shift: [
    "l2.drivetrain.hanger_group", "l2.drivetrain.b_knuckle_group",
    "l2.drivetrain.parallelogram_group", "l2.drivetrain.p_knuckle_clutch_group",
    "l2.drivetrain.cage_and_pulleys_group", "l2.drivetrain.guide_pulley_group",
    "l2.drivetrain.tension_pulley_group", "l2.drivetrain.shifter_clamp_group",
    "l2.drivetrain.shifter_body_group", "l2.drivetrain.shifter_thumb_lever_group",
    "l2.drivetrain.shifter_release_lever_group", "l2.drivetrain.cassette",
    "l2.drivetrain.spokes", "l2.drivetrain.chain", "l2.drivetrain.rig",
  ],
  headset_threadless: [
    "l2.headset.preload_bolt", "l2.headset.top_cap", "l2.headset.star_nut",
    "l2.headset.stem_clamp", "l2.headset.stem_bolt_left",
    "l2.headset.stem_bolt_right", "l2.headset.spacer_above",
    "l2.headset.spacer", "l2.headset.spacer_below_2",
    "l2.headset.dust_cover", "l2.headset.compression_ring",
    "l2.headset.upper_bearing", "l2.headset.upper_cup",
    "l2.headset.head_tube", "l2.headset.lower_cup",
    "l2.headset.lower_bearing", "l2.headset.crown_race_steerer",
  ],
  wheel_truing: [
    "l2.truing.rim_hoop", "l2.truing.hub_flange",
    "l2.truing.spokes_left", "l2.truing.spokes_right",
    "l2.truing.nipples_left", "l2.truing.nipples_right",
    "l2.truing.truing_stand_caliper", "l2.truing.radial_gauge",
  ],
} as const;
