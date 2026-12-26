"use client";

/* View, Hero and bubble motion adapted from Prismic course-fizzi-next,
 * Apache-2.0, commit 84b5775. Modified 2026-10-02: real SPNC packaging,
 * existing header offset, motion controls, shared Canvas and diagnostics.
 * Original trajectory remains in lib/fizzi-hero-timeline.ts. The current
 * two-product opening keeps the centre clear for the heading and links.
 * No Fizzi brand images, models, fonts or HDR files are distributed.
 */
import { ReactNode, RefObject, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { Group, InstancedMesh, MeshPhysicalMaterial, NoToneMapping, Object3D, SphereGeometry, Vector3 } from "three";
import gsap from "gsap";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";
import { FlightClouds, MobileFlight, useSkyClock } from "./MobileFlight";
import { wideOpening } from "@/lib/mobile-flight";
import { MobileOnStudio } from "./MobileOnStudio";
import { StudioContextGuard } from "./StudioContextGuard";

type Props = {
  primaryView: RefObject<HTMLDivElement | null>;
  pair: RefObject<HTMLDivElement | null>; solo: RefObject<HTMLDivElement | null>; stacked: boolean;
  flight: RefObject<HTMLDivElement | null>;
  introProgress: RefObject<number>; progress: RefObject<number>;
  running: boolean; onReady: (part: "pair" | "solo") => void; onFailure: () => void;
};

// Fade the opening float out before entering the scroll-driven cloud scene.
function SourceFloat({ running, introProgress, children }: Pick<Props, "running" | "introProgress"> & { children: ReactNode }) {
  const group = useRef<Group>(null), phase = useRef(Math.random() * 10000), previous = useRef(0);
  useEffect(() => { previous.current = performance.now(); }, [running]);
  useFrame(() => {
    const now = performance.now(), elapsed = (now - previous.current) / 1000; previous.current = now;
    if (!running || !group.current) return;
    phase.current += Math.min(.05, elapsed);
    const t = phase.current / 4 * 1.5;
    const amount = (1 - introProgress.current) ** 2;
    group.current.rotation.set(amount * Math.cos(t) / 12, amount * Math.sin(t) / 12, amount * Math.sin(t) / 26);
    group.current.position.y = amount * Math.sin(t) / 12;
  });
  return <group ref={group}>{children}</group>;
}

const bubbleCount = 68;
function SourceBubbles({ running, progress }: Pick<Props, "running" | "progress">) {
  const mesh = useRef<InstancedMesh>(null);
  const state = useMemo(() => {
    const material = new MeshPhysicalMaterial({ color: "#89bdd8", roughness: .07, metalness: 0, envMapIntensity: 2,
      ior: 1.35, specularIntensity: 1.4, clearcoat: 1, clearcoatRoughness: .05, opacity: .7, transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      // 真实球面法线 + 固定环境反射。中心薄、边缘厚，亮斑保留反射强度；
      // 不使用面向相机的圆片，也不引入逐气泡折射渲染通道。
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        float bubbleFacing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float bubbleRim = pow(1.0 - bubbleFacing, 2.0);
        vec3 bubbleReflection = totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect;
        float bubbleHighlight = clamp(max(bubbleReflection.r, max(bubbleReflection.g, bubbleReflection.b)) * 1.5, 0.0, 1.0);
        diffuseColor.a *= clamp(0.08 + 0.72 * bubbleRim + 0.60 * bubbleHighlight, 0.0, 1.0);
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => "spnc-sphere-thin-shell-v20";
    return { geometry: new SphereGeometry(.05, 14, 10), material,
      object: new Object3D(), speeds: Float32Array.from({ length: bubbleCount }, () => gsap.utils.random(.002, .01)) };
  }, []);
  useEffect(() => {
    if (!mesh.current) return;
    for (let i = 0; i < bubbleCount; i++) {
      state.object.position.set(gsap.utils.random(-4, 4), gsap.utils.random(-4, 4), gsap.utils.random(-4, 3.5));
      state.object.updateMatrix(); mesh.current.setMatrixAt(i, state.object.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    return () => { state.geometry.dispose(); state.material.dispose(); };
  }, [state]);
  useFrame((_, delta) => {
    if (!running || !mesh.current) return;
    state.material.opacity = .52 * Math.max(0, 1 - 3.5 * progress.current);
    mesh.current.visible = state.material.opacity > 0;
    if (!mesh.current.visible) return;
    for (let i = 0; i < bubbleCount; i++) {
      mesh.current.getMatrixAt(i, state.object.matrix); state.object.position.setFromMatrixPosition(state.object.matrix);
      state.object.position.y += state.speeds[i] * Math.min(delta, .05) * 60;
      if (state.object.position.y > 4) state.object.position.set(gsap.utils.random(-4, 4), -2, gsap.utils.random(-4, 3.5));
      state.object.updateMatrix(); mesh.current.setMatrixAt(i, state.object.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[state.geometry, state.material, bubbleCount]} />;
}

function HeroScene({ primaryView, introProgress, progress, running, onPainted }: Pick<Props, "primaryView" | "introProgress" | "progress" | "running"> & {
  onPainted: (index: number) => void;
}) {
  const framing = useRef<Group>(null);
  const seconds = useSkyClock(progress, running);
  useEffect(() => {
    const stage = primaryView.current;
    if (!stage) return;
    const fit = () => {
      if (stage.offsetHeight) framing.current?.scale.setScalar(Math.min(1.35, stage.offsetWidth / stage.offsetHeight / 1.78));
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(stage);
    return () => resize.disconnect();
  }, [primaryView]);
  const group = useRef<Group>(null), actors = useRef<Group[]>([]);
  const { camera, gl } = useThree();
  const qa = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("motionQA");
  const fixedFloat = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("motionMeasure");
  useFrame(() => {
    if (!running || !group.current) return;
    const poses = wideOpening(introProgress.current, progress.current, seconds.current, framing.current?.scale.x);
    actors.current.forEach((actor, i) => {
      const pose = poses[i];
      actor.visible = pose.scale > 0;
      actor.position.set(pose.x, pose.y, pose.z);
      actor.rotation.set(pose.pitch, pose.yaw, pose.roll, "ZXY");
      actor.scale.setScalar(pose.scale);
    });
    if (!qa) return;
    const node = primaryView.current;
    if (node) node.dataset.motionProgress = introProgress.current.toFixed(5);
    group.current.updateWorldMatrix(true, true);
    const position = new Vector3();
    const value = {
      progress: introProgress.current, targetProgress: introProgress.current, flightProgress: progress.current,
      group: { position: group.current.position.toArray(), rotation: group.current.rotation.toArray().slice(0, 3) },
      actors: actors.current.map((actor) => ({ position: actor.position.toArray(), rotation: actor.rotation.toArray().slice(0, 3), matrix: actor.matrixWorld.toArray() })),
      models: actors.current.map((actor) => { const model = actor.getObjectByName("on-whole-tub"); return model ? { matrix: model.matrixWorld.toArray(), worldPosition: model.getWorldPosition(position).toArray() } : null; }),
      camera: { position: camera.position.toArray(), projection: camera.projectionMatrix.toArray() },
      drawCalls: gl.info.render.calls,
    };
    (window as Window & { __FIZZI_QA__?: typeof value }).__FIZZI_QA__ = value;
  });
  const product = (index: number) => <group name={`fizzi-actor-${index + 1}`} ref={(value) => { if (value) actors.current[index] = value; }}>
    <SourceFloat running={running && !fixedFloat} introProgress={introProgress}>
      <group position-y={.0655}><OnChocolateTub onPainted={() => onPainted(index)} /></group>
    </SourceFloat>
  </group>;
  return <>
    <group ref={framing}><group ref={group} name="fizzi-source-group">
      {[0, 1].map((index) => <group key={index}>{product(index)}</group>)}
    </group></group>
    <SourceBubbles running={running} progress={progress} />
    <FlightClouds seconds={seconds} progress={progress} running={running} />
    <OnStudioLighting resolution={128} />
  </>;
}


export default function FizziViews({ stacked, primaryView, pair, solo, flight, introProgress, progress, running, onReady, onFailure }: Props) {
  const painted = useRef(new Set<number>());
  const report = useCallback((index: number) => {
    painted.current.add(index);
    if (index === 3 || (!stacked && index === 1)) onReady("solo");
    if (painted.current.has(0) && painted.current.has(1)) onReady("pair");
  }, [onReady, stacked]);

  return <Canvas camera={{ position: [0, 0, 5], fov: stacked ? 34 : 30 }} dpr={[1, 1.25]}
    frameloop={running ? "always" : "demand"}
    gl={{ antialias: true, alpha: true, toneMapping: NoToneMapping, powerPreference: stacked ? "low-power" : "default" }}>
    <StudioContextGuard onFailure={onFailure} />
    {stacked ? <>
      <View track={pair as RefObject<HTMLDivElement>} index={1}><Suspense fallback={null}>
        <MobileOnStudio track={pair} running={running} onPainted={report} />
      </Suspense></View>
      <View track={flight as RefObject<HTMLDivElement>} index={2}><Suspense fallback={null}>
        <MobileFlight track={flight} slot={solo} progress={progress} running={running} onPainted={() => report(3)} />
      </Suspense></View>
    </> : <View track={primaryView as RefObject<HTMLDivElement>} index={1}><Suspense fallback={null}>
      <HeroScene primaryView={primaryView} introProgress={introProgress} progress={progress} running={running} onPainted={report} />
    </Suspense></View>}
  </Canvas>;
}
