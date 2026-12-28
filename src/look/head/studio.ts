import {
  ACESFilmicToneMapping, DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping,
  HalfFloatType, LinearSRGBColorSpace, Mesh, PCFSoftShadowMap, RGBAFormat, Vector3,
  type Object3D, type Scene, type WebGLRenderer
} from "three";

export const studio = {
  // Azimuth from +Z toward +X, elevation from horizontal, linear multiplier, sRGB.
  lights: [[45, 50, 1, 0xfff4e6], [-60, 20, .35, 0xdce8ff], [180, 35, .8, 0xffffff]],
  power: 2.45, environment: .6, contact: .35, exposure: 1.05,
  // Panel centres and half extents in radians, last column is relative radiance.
  panels: [[-2.42,.26,.24,.85,4.7], [-1.53,.33,.075,1,8], [-.22,.29,.28,1,3.2],
    [.64,.30,.075,1.05,5], [1.56,.05,.37,.84,2.3], [2.45,.34,.12,.89,7], [.1,1.34,2.9,.14,4.3]],
  full: { width: 512, shadow: 1024 }, light: { width: 256, shadow: 0 }
} as const;
export type Quality = "full" | "light";

/** Analytic softboxes in scene coordinates. No image fetch or screen-space specular. */
export function panorama(quality: Quality) {
  const w = studio[quality].width, h = w / 2, data = new Uint16Array(w*h*4);
  const half = DataUtils.toHalfFloat;
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    const a = ((x+.5)/w-.5)*Math.PI*2, b = ((y+.5)/h-.5)*Math.PI;
    let f = .08 + .16*Math.max(0, Math.sin(b));
    for (const [u,v,s,t,p] of studio.panels) {
      const d = Math.max(Math.abs(a-u)/s, Math.abs(b-v)/t);
      if (d < 1) f += p * Math.min(1,(1-d)*8) * (1-.45*Math.abs(b-v)/t);
    }
    const i = (y*w+x)*4;
    data[i] = data[i+1] = data[i+2] = half(f);
    data[i+3] = half(1);
  }
  const map = new DataTexture(data,w,h,RGBAFormat,HalfFloatType);
  map.name = "M1/1.0/studio/" + quality;
  map.colorSpace = LinearSRGBColorSpace;
  map.mapping = EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

/** Mount once on a dedicated head scene. Caller retains models, textures, background and camera.
 * Call update after motion; no per-frame rebuild on camera orbit. Release before remounting. */
export function mountStudio(renderer: WebGLRenderer, scene: Scene, roots: readonly Object3D[],
  centre: Vector3, quality: Quality = "full", radius = .8, environment?:DataTexture) {
  if (!(radius > 0 && Number.isFinite(radius))) throw new Error("Invalid head shadow radius");
  const env = environment??panorama(quality), shadow = renderer.shadowMap;
  const old = { environment: scene.environment, environmentIntensity: scene.environmentIntensity };
  const tone = { toneMapping: renderer.toneMapping, toneMappingExposure: renderer.toneMappingExposure };
  const state = { enabled: shadow.enabled, type: shadow.type, needsUpdate: shadow.needsUpdate };
  const flags = new Map<Mesh, [boolean, boolean]>();
  const size = studio[quality].shadow;
  scene.environment = env;
  scene.environmentIntensity = studio.environment;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = studio.exposure;
  shadow.enabled = !!size;
  shadow.type = PCFSoftShadowMap;
  if (size) for (const root of roots) root.traverse(o => {
    if (o instanceof Mesh && !flags.has(o)) {
      flags.set(o,[o.castShadow,o.receiveShadow]);
      o.castShadow = o.receiveShadow = true;
    }
  });
  const lights = studio.lights.map(([az,el,p,color]) => {
    const light = new DirectionalLight(color, p*studio.power);
    light.position.setFromSphericalCoords(radius*6,(90-el)*Math.PI/180,az*Math.PI/180).add(centre);
    light.target.position.copy(centre);
    scene.add(light,light.target);
    return light;
  });
  const key = lights[0];
  if (size) {
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left:-radius, right:radius, top:radius, bottom:-radius,
      near:radius, far:10*radius });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(size,size);
    key.shadow.normalBias = .001*radius;
    key.shadow.bias = -.00009;
    key.shadow.autoUpdate = false;
  }
  let live = true;
  function update(separation: number, moving = false) {
    if (!live || !size) return;
    const gap = Math.min(1, Math.max(0, separation));
    // Keep the compiled lighting variant; skip only the moving geometry's
    // depth pass. A stale shadow must not follow a separated component.
    const outdoor=!!key.userData.ride;
    key.shadow.intensity = outdoor ? .83 : moving ? 0 : studio.contact * (1-gap);
    key.shadow.needsUpdate = shadow.needsUpdate = (outdoor||!moving) && gap < 1;
  }
  update(0);
  return { update, release() {
    if (!live) return;
    live = false;
    for (const [mesh,pair] of flags) [mesh.castShadow,mesh.receiveShadow] = pair;
    for (const light of lights) {
      scene.remove(light,light.target);
      light.dispose();
    }
    Object.assign(scene,old);
    Object.assign(shadow,state);
    Object.assign(renderer,tone);
    if(!environment)env.dispose();
  } };
}
