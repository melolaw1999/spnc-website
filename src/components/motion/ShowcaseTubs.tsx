"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import { Group, SRGBColorSpace, TextureLoader, Vector2 } from "three";

const turn = Math.PI * 2;

const green = {
  texture: "/assets/media/on-creatine-360g/label.png",
  pixels: [2768, 834],
  artwork: [14, 32, 2750, 794],
  // Source: the original approved August art file. 360 g, 60 servings.
  frontU: .49,
  coverage: 1,
  radius: .91,
  bandY: [-.88, .68],
  body: [
    [0, -1.04], [.82, -1.04], [.889, -1.02], [.91, -.97],
    [.91, .675], [.905, .72], [.862, .746], [.86, .83], [0, .83],
  ],
  cap: [[0, .725], [.872, .725], [.917, .741], [.929, .78],
    [.929, 1.014], [.916, 1.042], [.88, 1.062], [0, 1.062]],
};

const silver = {
  texture: "/assets/media/on-hydrowhey-820g/label-visible.png",
  pixels: [2390, 1344],
  artwork: [0, 0, 2390, 1344],
  // Exact rectangular sample from the user's proof. The arc still uses
  // the full original wrap width. The cut excludes the FPO barcode zone.
  frontU: .487,
  coverage: 2390 / 2912,
  radius: .741,
  bandY: [-1.185, .848],
  body: [
    [0, -1.34], [.58, -1.34], [.67, -1.325], [.729, -1.289],
    [.741, -1.23], [.741, .842], [.731, .88], [.703, .901],
    [.70, .99], [0, .99],
  ],
  cap: [[0, .92], [.707, .92], [.737, .935], [.752, .96],
    [.751, 1.245], [.741, 1.266], [.703, 1.285], [0, 1.285]],
};

export function ShowcaseTub({ kind }: { kind: "creatine-360g" | "hydrowhey-820g" }) {
  const art = kind === "creatine-360g" ? green : silver;
  const source = useLoader(TextureLoader, art.texture);
  const model = useRef<Group>(null);
  const { gl, scene, camera } = useThree();
  const label = useMemo(() => {
    const map = source.clone();
    const [width, height] = art.pixels;
    const [left, top, right, bottom] = art.artwork;
    map.colorSpace = SRGBColorSpace;
    map.repeat.set((right - left) / width, (bottom - top) / height);
    map.offset.set(left / width, 1 - bottom / height);
    map.anisotropy = 8;
    map.needsUpdate = true;
    return map;
  }, [source, art]);
  const shapes = useMemo(() => ({
    body: art.body.map(([x, y]) => new Vector2(x, y)),
    cap: art.cap.map(([x, y]) => new Vector2(x, y)),
  }), [art]);
  useEffect(() => () => label.dispose(), [label]);
  useEffect(() => {
    // Load the cropped sRGB texture once. Prepare the two sets of materials
    // on separate turns before they enter the camera's field of view.
    const timer = window.setTimeout(() => {
      if (!model.current || gl.getContext().isContextLost()) return;
      gl.initTexture(label);
      void gl.compileAsync(model.current, camera, scene).catch(() => {
        // Ordinary first draw remains the fallback on older renderers.
      });
    }, kind === "creatine-360g" ? 90 : 0);
    return () => window.clearTimeout(timer);
  }, [camera, gl, kind, label, scene]);

  const [lower, upper] = art.bandY;
  return <group ref={model} name={kind}>
    <mesh>
      <latheGeometry args={[shapes.body, 96]} />
      <meshPhysicalMaterial color="#131313" roughness={.31} metalness={0} specularIntensity={.85} toneMapped={false} />
    </mesh>
    <mesh name="original-wrap" position-y={(lower + upper) / 2}>
      <cylinderGeometry args={[art.radius + .0016, art.radius + .0016, upper - lower, 120, 1, true,
        -turn * art.frontU, turn * art.coverage]} />
      <meshStandardMaterial map={label} roughness={.34} envMapIntensity={.17} toneMapped={false} />
    </mesh>
    <mesh name="closure">
      <latheGeometry args={[shapes.cap, 112]} />
      <meshPhysicalMaterial color="#111111" roughness={.23} metalness={0} clearcoat={.10} toneMapped={false} />
    </mesh>
  </group>;
}
