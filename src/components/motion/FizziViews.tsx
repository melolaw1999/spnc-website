"use client";

/* View, Hero and bubble motion adapted from Prismic course-fizzi-next,
 * Apache-2.0, commit 84b5775. Modified 2026-10-02: real SPNC packaging,
 * existing header offset, motion controls, shared Canvas and diagnostics.
 * Source numeric Hero choreography is in lib/fizzi-hero-timeline.ts.
 * No Fizzi brand images, models, fonts or HDR files are distributed.
 */
import { ReactNode, RefObject, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { Group, InstancedMesh, MeshPhysicalMaterial, NoToneMapping, Object3D, SphereGeometry, Vector3 } from "three";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { addFizziScrollTracks, resetFizziActors } from "@/lib/fizzi-hero-timeline";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";
import { OnSkyDive } from "./OnSkyDive";
import { MobileOnStudio } from "./MobileOnStudio";
import { StudioContextGuard } from "./StudioContextGuard";

gsap.registerPlugin(useGSAP, ScrollTrigger);
type Props = {
  primary: RefObject<HTMLElement | null>; primaryView: RefObject<HTMLDivElement | null>;
  pair: RefObject<HTMLDivElement | null>; solo: RefObject<HTMLDivElement | null>; stacked: boolean;
  sky: RefObject<HTMLElement | null>; skyView: RefObject<HTMLDivElement | null>;
  running: boolean; onReady: (part: "pair" | "solo" | "sky") => void; onFailure: () => void;
};

// 与源 Drei Float 完全相同的速度/幅度/方程。独立累加时间只为暂停恢复
// 保持原姿态，避免 Canvas frameloop 切换时 R3F 全局时钟归零造成跳动。
function SourceFloat({ running, children }: { running: boolean; children: ReactNode }) {
  const group = useRef<Group>(null), phase = useRef(Math.random() * 10000), previous = useRef(0);
  useEffect(() => { previous.current = performance.now(); }, [running]);
  useFrame(() => {
    const now = performance.now(), elapsed = (now - previous.current) / 1000; previous.current = now;
    if (!running || !group.current) return;
    phase.current += elapsed;
    const t = phase.current / 4 * 1.5;
    group.current.rotation.set(Math.cos(t) / 8, Math.sin(t) / 8, Math.sin(t) / 20);
    group.current.position.y = Math.sin(t) / 10;
  });
  return <group ref={group}>{children}</group>;
}

const bubbleCount = 108;
function SourceBubbles({ running }: { running: boolean }) {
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

function HeroScene({ primary, primaryView, running, onPainted }: Pick<Props, "primary" | "primaryView" | "running"> & {
  onPainted: (index: number) => void;
}) {
  const framing = useRef<Group>(null);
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
  const scroll = useRef<gsap.core.Timeline | null>(null);
  const { invalidate, camera, gl } = useThree();
  const qa = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("motionQA");
  const fixedFloat = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("motionMeasure");
  useGSAP(() => {
    if (!primary.current || !group.current || actors.current.length !== 5) return;
    resetFizziActors(group.current, actors.current);
    scroll.current = gsap.timeline({ defaults: { duration: 2 }, onUpdate: invalidate,
      scrollTrigger: { trigger: primary.current, start: () => "top top+=" + (parseFloat(getComputedStyle(primaryView.current!).top) || 0), end: "bottom bottom", scrub: 1.5, onUpdate: () => invalidate() } });
    addFizziScrollTracks(scroll.current, group.current, actors.current);
    // 用户确认首屏双桶，第二屏只保留一个主角：原始两桶轨迹不变，
    // 在聚拢前退出；不再渲染原五产品阵列中的欧福占位。
    [actors.current[0], actors.current[1]].forEach((actor) => {
      actor.scale.setScalar(1);
      scroll.current!.to(actor.scale, { x: 0, y: 0, z: 0, duration: .45 }, 1.25);
    });
    return () => { scroll.current = null; };
  }, { dependencies: [primary, primaryView, invalidate], revertOnUpdate: true });
  useFrame(() => {
    if (!qa || !group.current) return;
    const node = primary.current;
    if (node) node.dataset.motionProgress = (scroll.current?.progress() || 0).toFixed(5);
    group.current.updateWorldMatrix(true, true);
    const position = new Vector3();
    const value = {
      progress: scroll.current?.progress(), targetProgress: scroll.current?.scrollTrigger?.progress,
      timelineDuration: scroll.current?.duration(),
      group: { position: group.current.position.toArray(), rotation: group.current.rotation.toArray().slice(0, 3) },
      actors: actors.current.map((actor) => ({ position: actor.position.toArray(), rotation: actor.rotation.toArray().slice(0, 3), matrix: actor.matrixWorld.toArray() })),
      models: actors.current.map((actor) => { const model = actor.getObjectByName("on-whole-tub"); return model ? { matrix: model.matrixWorld.toArray(), worldPosition: model.getWorldPosition(position).toArray() } : null; }),
      camera: { position: camera.position.toArray(), projection: camera.projectionMatrix.toArray() },
      drawCalls: gl.info.render.calls,
    };
    (window as Window & { __FIZZI_QA__?: typeof value }).__FIZZI_QA__ = value;
  });
  const product = (index: number) => <group name={`fizzi-actor-${index + 1}`} ref={(value) => { if (value) actors.current[index] = value; }}>
    <SourceFloat running={running && !fixedFloat}>
      {index !== 2 && index !== 4 && <group scale={.43} position-y={.0655 * .43}><OnChocolateTub onPainted={() => onPainted(index)} /></group>}
    </SourceFloat>
  </group>;
  return <>
    <group ref={framing}><group ref={group} name="fizzi-source-group">
      {[0, 1, 2, 3, 4].map((index) => <group key={index}>{product(index)}</group>)}
    </group></group>
    <SourceBubbles running={running} />
    <OnStudioLighting resolution={128} />
  </>;
}


export default function FizziViews({ stacked, primary, primaryView, pair, solo, sky, skyView, running, onReady, onFailure }: Props) {
  const painted = useRef(new Set<number>());
  const report = useCallback((index: number) => {
    painted.current.add(index);
    if (index === 3) onReady("solo");
    else if (painted.current.has(0) && painted.current.has(1)) onReady("pair");
  }, [onReady]);

  return <Canvas camera={{ position: [0, 0, 5], fov: stacked ? 34 : 30 }} dpr={[1, 1.25]}
    frameloop={running ? "always" : "demand"}
    gl={{ antialias: true, alpha: true, toneMapping: NoToneMapping, powerPreference: stacked ? "low-power" : "default" }}>
    <StudioContextGuard onFailure={onFailure} />
    {stacked ? <>
      <View track={pair as RefObject<HTMLDivElement>} index={1}><Suspense fallback={null}>
        <MobileOnStudio track={pair} pair running={running} onPainted={report} />
      </Suspense></View>
      <View track={solo as RefObject<HTMLDivElement>} index={2}><Suspense fallback={null}>
        <MobileOnStudio track={solo} pair={false} running={running} onPainted={report} />
      </Suspense></View>
    </> : <View track={primaryView as RefObject<HTMLDivElement>} index={1}><Suspense fallback={null}>
      <HeroScene primary={primary} primaryView={primaryView} running={running} onPainted={report} />
    </Suspense></View>}
    <View track={skyView as RefObject<HTMLDivElement>} index={3}><Suspense fallback={null}>
      <OnSkyDive section={sky} mobile={stacked} running={running} nativeScroll onPainted={() => onReady("sky")} />
    </Suspense></View>
  </Canvas>;
}
