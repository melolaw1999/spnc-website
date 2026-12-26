"use client";

import { useTexture } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { PlaneGeometry, SRGBColorSpace } from "three";
import type { formationPacks } from "@/data/formation-packs";

type Photograph = Extract<(typeof formationPacks)[number], { src: string }>;

export function FormationPack({ pack }: { pack: Photograph }) {
  const map = useTexture(pack.src);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const [w, h] = pack.pixels;
  const [left, top, right, bottom] = pack.box;
  const unit = pack.height / (bottom - top);
  const geometry = useMemo(() => {
    const face = new PlaneGeometry(w * unit, h * unit, 24, 1);
    const points = face.attributes.position;
    const half = (right - left) * unit / 2;
    const center = (left + right - w) * unit / 2;
    for (let i = 0; i < points.count; i++) {
      const x = (points.getX(i) - center) / half;
      points.setZ(i, .095 * Math.max(0, 1 - x * x));
    }
    return face;
  }, [w, h, unit, left, right]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh position={[(w - left - right) * unit / 2, (top + bottom - h) * unit / 2, 0]}>
    <primitive object={geometry} attach="geometry" />
    <meshBasicMaterial map={map} alphaTest={.12} transparent toneMapped={false} />
  </mesh>;
}
