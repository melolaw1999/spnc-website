"use client";

import { type RefObject, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";

// Portrait framing for the shared Canvas. The two views occupy the same
// rectangles as the HTML posters, leaving copy and touch targets unobstructed.
export function MobileOnStudio({ track, pair, running, onPainted }: {
  track: RefObject<HTMLDivElement | null>;
  pair: boolean;
  running: boolean;
  onPainted: (index: number) => void;
}) {
  const actors = useRef<Group[]>([]);
  const time = useRef(0);
  useFrame(({ camera }, delta) => {
    if (!track.current) return;
    const rect = track.current.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight) return;
    if (running) time.current += Math.min(delta, .05);
    const height = 2 * camera.position.z * Math.tan(MathUtils.degToRad(34 / 2));
    const width = height * rect.width / rect.height;
    const scale = Math.min(width / (pair ? 6.55 : 3.7), height / (pair ? 4.25 : 3.95));
    const offset = (window.innerHeight - rect.top - rect.bottom) / (window.innerHeight + rect.height);
    actors.current.forEach((actor, index) => {
      const side = pair ? (index === 0 ? -1 : 1) : 0;
      const t = time.current * .65 + index * 1.8;
      actor.scale.setScalar(scale);
      actor.position.set(side * width * .245, scale * (.0655 + .06 * Math.sin(t)), 0);
      actor.rotation.set(.045 + Math.cos(t) * .035, side * -.08 + offset * .5 + Math.cos(t) * .06,
        (pair ? side * .245 : .18) + Math.sin(t) * .035);
    });
  });

  return <>
    {(pair ? [0, 1] : [0]).map((index) => <group key={index}
      ref={(node) => { if (node) actors.current[index] = node; }}>
      <OnChocolateTub motionSurface onPainted={() => onPainted(pair ? index : 3)} />
    </group>)}
    <OnStudioLighting motion resolution={128} />
  </>;
}
