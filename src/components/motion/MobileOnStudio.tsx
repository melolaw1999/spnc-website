"use client";

import { type RefObject, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";

// The opening pair stays in the frame reserved by the HTML artwork.
export function MobileOnStudio({ track, running, onPainted }: {
  track: RefObject<HTMLDivElement | null>;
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
    const scale = Math.min(width / 6.55, height / 4.25);
    const offset = (window.innerHeight - rect.top - rect.bottom) / (window.innerHeight + rect.height);
    actors.current.forEach((actor, index) => {
      const side = index === 0 ? -1 : 1;
      const t = time.current * .65 + index * 1.8;
      actor.scale.setScalar(scale);
      actor.position.set(side * width * .245, scale * (.0655 + .06 * Math.sin(t)), 0);
      actor.rotation.set(.045 + Math.cos(t) * .035, side * -.08 + offset * .5 + Math.cos(t) * .06,
        side * .245 + Math.sin(t) * .035);
    });
  });

  return <>
    {[0, 1].map((index) => <group key={index}
      ref={(node) => { if (node) actors.current[index] = node; }}>
      <OnChocolateTub motionSurface onPainted={() => onPainted(index)} />
    </group>)}
    <OnStudioLighting motion resolution={128} />
  </>;
}
