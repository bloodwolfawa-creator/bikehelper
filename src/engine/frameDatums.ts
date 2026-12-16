import type { Vec3 } from "../data/schema";

// The 622 mm bead seat defines the model scale for frame dimensions.
export const TIRE = 0.82;
export const RIM = TIRE - 0.062;
export const mm = (value: number) => value * (2 * RIM / 622);
export const FRONT_X = 1.32;
export const REAR_X = -1.35;
export const AXLE_Y = 0.87;
export const FRONT_AXLE: Vec3 = [FRONT_X, AXLE_Y, 0];
export const BB: Vec3 = [-0.3, 0.71, 0];
export const SEAT: Vec3 = [-0.62, 1.63, 0];
// Representative suspension-corrected fork shared by the three interchangeable recipes.
const crownX = 0.89;
export const FORK_LENGTH = mm(510);
export const CROWN: Vec3 = [crownX, AXLE_Y + Math.sqrt(FORK_LENGTH ** 2 - (FRONT_X - crownX) ** 2), 0];
export const HEAD: Vec3 = [CROWN[0] - 0.11, CROWN[1] + 0.22, 0];
/** Registration point on the handlebar, shared by the drivetrain and cockpit. */
export function controlSeat(id:string):Vec3 {
  return id==="dropper_remote" ? [.883,HEAD[1]+.213,-.304] :
    [.871,HEAD[1]+.226,id==="shifter_cable"?.365:-.365];
}
export const REAR_HALF_WIDTH = mm(148 / 2);
export const QR_REAR_HALF_WIDTH = mm(135 / 2);
export const rearHalfWidthFor = (hints?: Record<string, number>) =>
  hints?.rearHalfWidth ?? REAR_HALF_WIDTH;
// Largest sprocket must also clear the 135 mm QR dropout in the 12-speed stack.
export const CHAIN_Z = 0.066;
export const CHAIN_PITCH = 0.0266;
export const pitchRadius = (teeth: number) => CHAIN_PITCH / (2 * Math.sin(Math.PI / teeth));
export const forkLeg = (side: number, distance: number): Vec3 => {
  const t = distance / FORK_LENGTH;
  return [CROWN[0] + t * (FRONT_X - CROWN[0]), CROWN[1] + t * (AXLE_Y - CROWN[1]), side * 0.14];
};
export const downTube = (t: number, z: number): Vec3 => [
  BB[0] + t * (HEAD[0] - BB[0]), BB[1] + t * (HEAD[1] - BB[1]), z,
];
export const l2Anchors: Record<string, Vec3> = {
  hydraulic_disc: [FRONT_X - 0.115, AXLE_Y + 0.14, -0.116],
  drivetrain_shift: [REAR_X, AXLE_Y, CHAIN_Z],
  headset_threadless: HEAD,
  rear_hub_freehub: [REAR_X, AXLE_Y, 0],
  bottom_bracket_crank: BB,
  air_suspension_fork: CROWN,
};

/** Whole-frame translation from the fitted tyres' local boxes and axle pivots. */
export function tyreGroundOffset(units: readonly { id: string; origin: Vec3; box: { min: { y: number } } }[]) {
  const tyres = units.filter(u => u.id === "tires_tubes" || u.id === "tires_tubeless");
  return tyres.length ? -Math.min(...tyres.map(u => u.box.min.y + u.origin[1])) : 0;
}
