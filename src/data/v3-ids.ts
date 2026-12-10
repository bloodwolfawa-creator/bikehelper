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

export const subsystemPartIds = {
  wheel_truing: [
    "l2.truing.rim_hoop", "l2.truing.hub_flange",
    "l2.truing.spokes_left", "l2.truing.spokes_right",
    "l2.truing.nipples_left", "l2.truing.nipples_right",
    "l2.truing.truing_stand_caliper", "l2.truing.radial_gauge",
  ],
} as const;
