"use client";

/* Adapted from Prismic SkyDive (course-fizzi-next 84b5775, Apache-2.0).
 * Modified for SPNC, 2026-12-26. A light at the tub, a local normal field,
 * and two hand-arranged cloud banks on the persistent homepage camera.
 * No third-party sky textures or lighting assets are used here. */
import { type RefObject, Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Cloud, Clouds, useTexture } from "@react-three/drei";
import { DataTexture, type Group, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial,
  type PointLight, SRGBColorSpace, Vector2, Vector3 } from "three";
import { createCloudDensityTexture } from "@/lib/cloud-density";
import { cloudPathSlope, skyPassage } from "@/lib/sky-passage";

type Props = {
  progress: RefObject<number>;
  lamp: RefObject<PointLight | null>;
  mobile: boolean;
  running: boolean;
  measuring: boolean;
};

// Horizontal intercept, height along the wind, real depth, diameter, opacity.
// Larger cool shapes behind the tub leave breaks for the blue sky. The
// near side has two wisps per pass, never an opaque sheet over the label.
type Puff = readonly [number, number, number, number, number];
const centre = new Vector3();
const banks: readonly (readonly Puff[])[] = [
  [
    [-1.84,  3.26, -2.69, 6.40, .62],
    [ 1.45,  2.49, -1.83, 5.22, .74],
    [ 2.81,  2.10, -1.47, 4.65, .56],
    [ -.44,   .84, -1.77, 5.16, .69],
    [-2.58,   .06, -1.42, 4.52, .77],
    [-1.65,  -.65, -1.18, 3.69, .72],
    [ 2.55, -1.62, -2.21, 5.65, .70],
    [  .60, -2.85, -1.37, 4.44, .66],
    [-1.20, -3.42, -2.36, 5.75, .60],
    [  .31,   .04,   .99, 1.98, .28],
    [ 1.72,  -.74,   .80, 3.45, .37],
  ], [
    [ 2.37,  3.33, -2.43, 6.51, .64],
    [  .38,  2.63, -1.56, 4.65, .73],
    [ -.94,  1.81, -1.33, 3.38, .73],
    [-2.75,  1.73, -1.86, 5.54, .66],
    [ 1.30,   .20, -1.48, 4.95, .80],
    [ 2.81,  -.73, -1.09, 3.68, .60],
    [-2.25, -1.76, -2.49, 5.68, .75],
    [ -.55, -2.17, -1.39, 4.17, .75],
    [  .53, -3.72, -2.33, 5.16, .57],
    [ -.53,   .04,  1.02, 2.58, .27],
    [-1.86,  1.03,   .91, 3.63, .40],
  ],
];

function Passage({ source, normal, progress, lamp, mobile, running, measuring }: Props & {
  source: string; normal: DataTexture;
}) {
  const sky = useRef<Group>(null), a = useRef<Group>(null), b = useRef<Group>(null);
  const elapsed = useRef(0), fade = useRef(0);
  const map = useTexture(source);
  map.colorSpace = SRGBColorSpace;
  const material = useMemo(() => class DaylightCloud extends MeshLambertMaterial {
    constructor() {
      super({ normalMap: normal, normalScale: new Vector2(.37, .37), toneMapped: false });
    }
    override onBeforeRender() { this.opacity = fade.current; }
  }, [normal]);

  // A separate clock keeps running while the wheel rests and during the
  // 1.7 s label spin. Update matrices before Drei sorts the transparent
  // particles. Do not allocate a new light or re-bake the studio per frame.
  useFrame(({ scene }, delta) => {
    if (!running || !sky.current || !a.current || !b.current || !lamp.current) return;
    const p = progress.current;
    const visible = p > .026 && p < .955;
    if (!visible) {
      if (sky.current.visible) {
        sky.current.visible = false;
        lamp.current.intensity = 0;
        scene.environmentRotation.y = 0;
        scene.environmentIntensity = 1;
      }
      if (p <= .026) elapsed.current = 0;
      return;
    }
    if (!measuring) elapsed.current += Math.min(.06, delta);
    const wind = skyPassage(p, elapsed.current);
    fade.current = wind.opacity;
    lamp.current.intensity = wind.lamp;
    scene.environmentRotation.y = wind.azimuth;
    scene.environmentIntensity = wind.bounce;
    sky.current.visible = true;
    a.current.position.set(wind.ax, wind.ay, 0);
    b.current.position.set(wind.bx, wind.by, 0);
    sky.current.updateMatrixWorld(true);
  }, -.25);

  return <Clouds ref={sky} material={material} texture={source} limit={22} frustumCulled={false}>
    {banks.map((puffs, bank) => <group ref={bank ? b : a} key={bank}>
      {puffs.map(([x,y,z,diameter,opacity], i) => {
        const near = z > 0;
        if (mobile && !near && Math.abs(x) > 2.5) return null;
        const intercept = x * (mobile ? .51 : 1);
        const size = diameter * (mobile ? (near ? .82 : .86) : (near ? 1 : 1.09));
        const color = near ? "#f5f9ff" : z < -2 ? "#79a6c3" : "#90afc6";
        return <Cloud key={i} segments={1} seed={bank * 29 + i} color={color} growth={0}
          position={[intercept - cloudPathSlope * y, y, z]} fade={1}
          distribute={(cloud) => {
            cloud.rotation = Math.sin(i * 2.4 + bank) * (near ? .4 : .71) + bank * Math.PI;
            return { point: centre, volume: 1 };
          }}
          volume={size} opacity={opacity * (near ? .86 : .90)} />;
      })}
    </group>)}
  </Clouds>;
}

export function StorySky(props: Props) {
  const surface = useMemo(() => {
    const size = 256, pixels = new Uint8Array(size * size * 4);
    const source = createCloudDensityTexture(size, true, pixels);
    const normal = new DataTexture(pixels, size, size);
    normal.flipY = true;
    normal.generateMipmaps = true;
    normal.magFilter = LinearFilter;
    normal.minFilter = LinearMipmapLinearFilter;
    normal.needsUpdate = true;
    return { source, normal };
  }, []);
  useEffect(() => () => surface.normal.dispose(), [surface]);
  return <Suspense fallback={null}><Passage {...surface} {...props} /></Suspense>;
}
