"use client";

// Shared with the original SPNC SkyDive. Prismic Fizzi adaptation, Apache-2.0.
// Keep our local density map, depth ordering and both moving foreground banks.
import type { RefObject } from "react";
import { Cloud, Clouds, type CloudProps } from "@react-three/drei";
import { type Group, MeshBasicMaterial, Vector3 } from "three";

const angle = 75 * Math.PI / 180;
export const xy = (distance: number) => ({ x: distance * Math.cos(angle), y: -distance * Math.sin(angle) });

// 自制软云密度图，仅用于云体粒子。原品牌标签图片不做任何改动。
const cloudDistribution: NonNullable<CloudProps["distribute"]> = (_, index) => {
  if (index === 18) return { point: new Vector3(.22, 0, .15), volume: .42 };
  const row = Math.floor(index / 2), side = index % 2 ? 1 : -1;
  return { point: new Vector3(side * (.22 + .025 * (row % 3)), (-10 + row * 2.5) / 10, -1.1 + .18 * (row % 3)), volume: .65 };
};
const mobileCloudDistribution: NonNullable<CloudProps["distribute"]> = (_, index) => {
  if (index === 8) return { point: new Vector3(.14,0,.15), volume: .42 };
  const row = Math.floor(index/2), side = index%2 ? 1 : -1;
  return { point: new Vector3(side*.14,(-9+row*6)/10,-1.1+.18*(row%3)), volume:.65 };
};

type Bank = RefObject<Group | null>;
export function SkyBanks({ clouds, cloud1, cloud2, texture, mobile, visible = true, continuous = false, story = false }: {
  clouds: Bank; cloud1: Bank; cloud2: Bank; texture: string; mobile: boolean; visible?: boolean; continuous?: boolean; story?: boolean;
}) {
  return (
    <Clouds ref={clouds} texture={texture} material={MeshBasicMaterial} limit={mobile ? 20 : 40} visible={visible} frustumCulled={false}>
      {[cloud1, cloud2].map((ref, i) => <group ref={ref} key={i}>
        <Cloud seed={12 + i * 18} bounds={[10, 10, 2]} segments={mobile ? 9 : 19} distribute={mobile ? mobileCloudDistribution : cloudDistribution} growth={0} opacity={.78} fade={2} />
        {/* 每组只有一团前景云：穿过后留出清晰展示窗口，不给整桶常驻蒙雾。 */}
        <Cloud seed={52+i} segments={1} position={[0,0,1.4]} volume={story ? (mobile ? 3.5 : 4.3) : continuous ? (mobile ? 3.05 : 3.7) : 4.7} growth={0} opacity={story ? .89 : continuous ? .79 : .56} fade={2} />
      </group>)}
    </Clouds>
  );
}
