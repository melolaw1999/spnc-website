"use client";

import { useTexture } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { PlaneGeometry, SRGBColorSpace } from "three";

const root = "/assets/optimized/products/on";

// Existing catalog photographs. Bounds measure only the transparent margin
// so each pivot sits at the centre of the packaging. Image pixels are unchanged.
export const formationPacks = [
  {
    name: "金标分离乳清",
    src: root + "/isolate/on-gold-standard-isolate-3lb-chocolate-bliss-front-official.webp",
    pixels: [1000, 1000],
    box: [231, 96, 774, 926],
    height: 2.48,
  },
  {
    name: "白金水解乳清 · 820 克",
    kind: "hydrowhey-820g",
  },
  {
    name: "微粉化肌酸 · 蓝莓柠檬",
    kind: "creatine-360g",
  },
  {
    name: "国产金标乳清 · 2 磅",
    src: root + "/domestic/gold-standard-whey/selector/2lb/double-rich-chocolate/product-cutout.webp",
    pixels: [1200, 1200],
    box: [351, 250, 849, 1100],
    height: 1.96,
  },
] as const;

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
