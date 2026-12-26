"use client";

import { type RefObject, Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { type Camera, type Group, type Mesh, SRGBColorSpace } from "three";
import { createCloudDensityTexture } from "@/lib/cloud-density";
import { flightClouds, flightLayout, flightPose } from "@/lib/mobile-flight";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";

type Props = {
  track: RefObject<HTMLDivElement | null>;
  slot: RefObject<HTMLDivElement | null>;
  progress: RefObject<number>;
  running: boolean;
  onPainted: () => void;
};

const layers = flightClouds(0);
type CloudProps = Pick<Props, "track" | "progress" | "running"> & { slot?: Props["slot"] };

function measure(track: Props["track"], slot: Props["slot"] | undefined, camera: Camera) {
  if (!track.current || (slot && !slot.current)) return;
  const frame = track.current.getBoundingClientRect();
  if (!frame.height || !frame.width || frame.bottom <= 0 || frame.top >= window.innerHeight) return;
  // Wide layouts keep their own camera path. Centre the cloud field on the
  // right-hand product rather than on the text at the left of the stage.
  const cell = slot?.current?.getBoundingClientRect() ?? {
    left: frame.left + frame.width * .39, top: frame.top + frame.height * .11,
    width: frame.width * .64, height: frame.height * .78,
  };
  if (!cell.width || !cell.height) return;
  // Drei updates the aspect for each view at draw time. The vertical FOV
  // is common to all views, so recover the height at z=0 from it directly.
  return flightLayout(frame, cell, 2 * camera.position.z / camera.projectionMatrix.elements[5]);
}

export function MobileFlight({ track, slot, progress, running, onPainted }: Props) {
  const tub = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (!running || !tub.current) return;
    const box = measure(track, slot, camera);
    if (!box) return;
    const pose = flightPose(progress.current);
    const actor = tub.current;
    actor.position.set(box.x + box.width * pose.x, box.y - box.height * pose.y, 0);
    actor.rotation.set(pose.pitch, pose.yaw, pose.roll, "ZXY");
    actor.scale.setScalar(box.fit * pose.scale);
    actor.visible = true;
  });

  return <>
    <group name="on-mobile-flight" ref={tub} visible={false}>
      <group position-y={.0655}>
        <OnChocolateTub motionSurface onPainted={onPainted} />
      </group>
    </group>
    <FlightClouds track={track} slot={slot} progress={progress} running={running} />
    <OnStudioLighting motion resolution={128} />
  </>;
}

export function FlightClouds(props: CloudProps) {
  const source = useMemo(() => createCloudDensityTexture(256, true), []);
  return <Suspense fallback={null}><CloudPlanes {...props} source={source} /></Suspense>;
}

function CloudPlanes({ track, slot, progress, running, source }: CloudProps & { source: string }) {
  const group = useRef<Group>(null);
  const clouds = useRef<(Mesh | null)[]>([]);
  const map = useTexture(source);
  map.colorSpace = SRGBColorSpace;
  useFrame(({ camera }) => {
    if (!running || !group.current) return;
    const p = progress.current;
    group.current.visible = p > 0 && p < 1;
    if (!group.current.visible) return;
    const box = measure(track, slot, camera);
    if (!box) return;
    const distance = camera.position.z;
    const banks = flightClouds(p);
    for (let i = 0; i < banks.length; i++) {
      const mesh = clouds.current[i], bank = banks[i];
      if (!mesh || Array.isArray(mesh.material)) continue;
      mesh.visible = bank.opacity > 0;
      if (!mesh.visible) continue;
      // Project each plane at its own depth. The opaque tub occludes all
      // four background planes without a mask or an extra render pass.
      const atDepth = (distance - bank.z) / distance;
      mesh.position.set((box.x + box.width * bank.x) * atDepth, (box.y - box.height * bank.y) * atDepth, bank.z);
      mesh.scale.set(box.width * bank.width * atDepth, Math.min(box.width, box.height) * bank.height * atDepth, 1);
      mesh.material.opacity = bank.opacity;
    }
  });

  return <group ref={group} visible={false}>
    {layers.map((layer, index) => <mesh key={layer.z} ref={(mesh) => { clouds.current[index] = mesh; }}
      visible={false} rotation-z={layer.roll}>
      <planeGeometry />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>)}
  </group>;
}
