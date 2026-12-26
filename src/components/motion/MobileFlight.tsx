"use client";

import { type RefObject, Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { type Camera, type Group, SRGBColorSpace } from "three";
import { createCloudDensityTexture } from "@/lib/cloud-density";
import { bankDistance, flightLayout, flightPose, skyStart, storyBankDistance } from "@/lib/mobile-flight";
import { SkyBanks, xy } from "./SkyBanks";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";

type Props = {
  track: RefObject<HTMLDivElement | null>;
  slot: RefObject<HTMLDivElement | null>;
  progress: RefObject<number>;
  running: boolean;
  onPainted: () => void;
};

type SkyProps = Pick<Props, "progress" | "running"> & { seconds: RefObject<number>; mobile?: boolean; ending?: boolean };

export function useSkyClock(progress: Props["progress"], running: boolean) {
  const seconds = useRef(0);
  useFrame((_, delta) => {
    if (!running) return;
    if (progress.current <= .15) seconds.current = 0;
    if (progress.current >= skyStart) seconds.current += Math.min(delta, .06);
  });
  return seconds;
}

function measure(track: Props["track"], slot: Props["slot"], camera: Camera) {
  if (!track.current || !slot.current) return;
  const frame = track.current.getBoundingClientRect();
  if (!frame.height || !frame.width || frame.bottom <= 0 || frame.top >= window.innerHeight) return;
  const cell = slot.current.getBoundingClientRect();
  if (!cell.width || !cell.height) return;
  // Drei updates the aspect for each view at draw time. The vertical FOV
  // is common to all views, so recover the height at z=0 from it directly.
  return flightLayout(frame, cell, 2 * camera.position.z / camera.projectionMatrix.elements[5]);
}

export function MobileFlight({ track, slot, progress, running, onPainted }: Props) {
  const tub = useRef<Group>(null);
  const seconds = useSkyClock(progress, running);
  useFrame(({ camera }) => {
    if (!running || !tub.current) return;
    const box = measure(track, slot, camera);
    if (!box) return;
    const pose = flightPose(progress.current, seconds.current);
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
    <FlightClouds seconds={seconds} mobile progress={progress} running={running} />
    <OnStudioLighting motion resolution={128} />
  </>;
}

export function FlightClouds(props: SkyProps) {
  const source = useMemo(() => createCloudDensityTexture(256, true), []);
  return <Suspense fallback={null}><FlightBanks {...props} source={source} /></Suspense>;
}

function FlightBanks({ progress, seconds, running, mobile = false, ending = false, source }: SkyProps & { source: string }) {
  const clouds = useRef<Group>(null), first = useRef<Group>(null), second = useRef<Group>(null);
  const drift = useRef(0);
  const map = useTexture(source);
  map.colorSpace = SRGBColorSpace;
  useFrame((_, delta) => {
    if (!running || !clouds.current || !first.current || !second.current) return;
    const p = progress.current;
    clouds.current.visible = p > .02 && (!ending || p < .985);
    if (!clouds.current.visible) return;
    // Grow from behind the departing copy. Keep the original XYZ cloud
    // depths during the pass, with one cloud in front of the rotating label.
    const enter = Math.min(1, (p - .02) / .38);
    const leave = ending ? Math.min(1, Math.max(0, (p - .80) / .185)) : 0;
    const size = enter * enter * (3 - 2 * enter) * (1 - leave * leave * (3 - 2 * leave));
    clouds.current.scale.setScalar((mobile ? (ending ? .97 : .82) : 1) * size);
    // A pause halfway through a swipe should not leave a stationary veil
    // over the label. The passage below keeps breathing without moving the page.
    drift.current += Math.min(delta, .06);
    const crossing = Math.max(0, 1 - ((p - .50) / .20) ** 2) ** 2;
    const wind = xy((ending ? .53 : .42) * crossing * Math.sin(2.1 * drift.current));
    clouds.current.position.set(wind.x, -.12 + wind.y, (size - 1) * 2);
    const travel = ending ? Math.min(1, p + .06 * crossing) : p;
    const distance = ending ? storyBankDistance : bankDistance;
    const a = xy(distance(travel, seconds.current, 0)), b = xy(distance(travel, seconds.current, 1));
    first.current.position.set(a.x, a.y, 0);
    second.current.position.set(b.x, b.y, 0);
    clouds.current.updateMatrixWorld(true);
  });
  return <SkyBanks continuous story={ending} clouds={clouds} cloud1={first} cloud2={second} texture={source} mobile={mobile} />;
}
