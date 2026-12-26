"use client";

/* View, Hero and bubble motion adapted from Prismic course-fizzi-next,
 * Apache-2.0, commit 84b5775. Modified 2026-10-02: real SPNC packaging,
 * existing header offset, motion controls, shared Canvas and diagnostics.
 * Modified 2026-12-26: reconnected the five source tracks to original ON
 * photography, adapted the composition for small screens, and handed a
 * single live model from the opening to SkyDive. See lib/fizzi-hero-timeline.ts.
 * Further modified 2026-12-26 for frame-synchronous travel, follow-through,
 * independent floating poses and camera depth on SPNC packages.
 * No Fizzi brand images, models, fonts or HDR files are distributed.
 */
import { RefObject, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { Group, InstancedMesh, MathUtils, MeshPhysicalMaterial, NoToneMapping, Object3D, type PointLight, SphereGeometry, Vector3 } from "three";
import gsap from "gsap";
import { OnChocolateTub } from "./OnChocolateTub";
import { OnStudioLighting } from "./OnStudioLighting";
import { StorySky } from "./StorySky";
import { HeadingSway, StoryCoast, hoverPose } from "@/lib/story-coast";
import type { StoryTravel } from "@/lib/story-travel";
import { frameTub, storyDepth } from "@/lib/story-depth";
import { storyFlightArc, storyFlightPose, storySpinEnd } from "@/lib/mobile-flight";
import { createFizziFormation } from "@/lib/fizzi-hero-timeline";
import { FormationPack } from "./FormationPacks";
import { formationPacks } from "@/data/formation-packs";
import { ShowcaseTub } from "./ShowcaseTubs";
import { StudioContextGuard } from "./StudioContextGuard";
import { StudioBoundary } from "../StudioBoundary";

type Props = {
  primaryView: RefObject<HTMLDivElement | null>;
  advance: RefObject<((seconds: number) => StoryTravel) | null>;
  stacked: boolean;
  introProgress: RefObject<number>;
  choiceProgress: RefObject<number>;
  progress: RefObject<number>;
  running: boolean;
  onReady: (part: "pair" | "solo") => void;
  onFailure: () => void;
};

function SourceBubbles({ running, progress, stacked }: Pick<Props, "running" | "progress" | "stacked">) {
  const bubbleCount = stacked ? 22 : 48;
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
  }, [bubbleCount]);
  useEffect(() => {
    if (!mesh.current) return;
    for (let i = 0; i < bubbleCount; i++) {
      state.object.position.set(gsap.utils.random(-2.6, 2.6), gsap.utils.random(-2.1, 2.1), gsap.utils.random(-3, 1.8));
      state.object.updateMatrix(); mesh.current.setMatrixAt(i, state.object.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    return () => { state.geometry.dispose(); state.material.dispose(); };
  }, [state, bubbleCount]);
  useFrame((_, delta) => {
    if (!running || !mesh.current) return;
    state.material.opacity = .52 * Math.max(0, 1 - 3.5 * progress.current);
    mesh.current.visible = state.material.opacity > 0;
    if (!mesh.current.visible) return;
    for (let i = 0; i < bubbleCount; i++) {
      mesh.current.getMatrixAt(i, state.object.matrix); state.object.position.setFromMatrixPosition(state.object.matrix);
      state.object.position.y += state.speeds[i] * Math.min(delta, .05) * 60;
      if (state.object.position.y > 4) state.object.position.set(gsap.utils.random(-2.6, 2.6), -2.1, gsap.utils.random(-3, 1.8));
      state.object.updateMatrix(); mesh.current.setMatrixAt(i, state.object.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[state.geometry, state.material, bubbleCount]} />;
}

const { lerp, smoothstep } = MathUtils;
// An unavailable side pack is omitted without unmounting the flight lead.
const skipMissingPack = () => undefined;
const desktopX = [.035, .156, -.029, .335, .334, .020];
const portraitX = [-.235, -.016, -.265, .264, .267, -.269];
const desktopY = [.015, .018, .168, .254, -.185, -.227];
const portraitY = [-.056, .042, .247, .237, -.102, -.137];
const packScales = [.85, 1.12, .87, .79, .79, .77];
const arrivals = [
  { from: .72, to: .985, x: -.76, y: .23 },
  { from: .66, to: .97, x: .77, y: .53 },
  { from: .76, to: .997, x: .78, y: -.15 },
  { from: 1.04, to: 1.22, x: -.78, y: -.20 },
];
const departures = [
  { from: .39, to: .76, x: .19, y: .88 },
  { from: .48, to: .82, x: .45, y: .88 },
  { from: .54, to: .83, x: .81, y: -.12 },
  { from: .43, to: .739, x: -.80, y: -.16 },
];

type HeroSceneProps = Omit<Props, "onReady" | "onFailure"> & {
  onPainted: (actor: number) => void;
};

function HeroScene({ primaryView, advance, stacked, introProgress, choiceProgress, progress, running, onPainted }: HeroSceneProps) {
  const path = useRef<StoryTravel | null>(null);
  const coast = useRef(new StoryCoast());
  const sway = useRef(new HeadingSway());
  useFrame((_, delta) => {
    if (!running) return;
    const next = advance.current?.(delta) ?? null;
    if (next !== path.current) {
      coast.current = new StoryCoast();
      sway.current = new HeadingSway();
    }
    path.current = next;
  }, -1);
  const viewport = useRef({ width: 1, height: 1, heading: 0, actions: 1, lastTop: 0, lastHeight: 0 });
  useEffect(() => {
    const stage = primaryView.current;
    if (!stage) return;
    // Use the rendered grid rows (including local fonts). No layout
    // reads are needed in the render loop or on wheel/touch events.
    const scene = stage.closest("[data-product-motion-hero]");
    const heading = stacked ? scene?.querySelector<HTMLElement>("[data-flight] h2") : null;
    const actions = stacked ? scene?.querySelector<HTMLElement>("[data-formation-actions]") : null;
    const lastWord = scene?.querySelector<HTMLElement>("[data-on-skydive] div > span[aria-hidden]");
    const measure = () => {
      const height = Math.max(1, stage.clientHeight);
      const top = heading ? (heading.offsetTop + heading.offsetHeight) / height : 0;
      const bottom = actions ? actions.offsetTop / height : 1;
      const valid = top >= 0 && bottom <= 1 && bottom - top > .25;
      viewport.current = { width: stage.clientWidth, height, heading: valid ? top : 0, actions: valid ? bottom : 1,
        lastTop: (lastWord?.offsetTop ?? 0) / height, lastHeight: (lastWord?.offsetHeight ?? 0) / height };
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    if (heading) resize.observe(heading);
    if (actions) resize.observe(actions);
    if (lastWord) resize.observe(lastWord);
    return () => resize.disconnect();
  }, [primaryView, stacked]);

  const group = useRef<Group>(null);
  const actors = useRef<Group[]>([]);
  const lamp = useRef<PointLight>(null);
  const formation = useMemo(() => ({ group: new Group(), actors: Array.from({ length: 5 }, () => new Group()) }), []);
  const timeline = useRef<ReturnType<typeof createFizziFormation> | null>(null);
  useEffect(() => {
    const motion = createFizziFormation(formation.group, formation.actors);
    timeline.current = motion;
    return () => { motion.kill(); timeline.current = null; };
  }, [formation]);
  const target = useMemo(() => new Vector3(), []);
  const seconds = useRef(0), held = useRef(0), lastSky = useRef(0);
  const { camera, gl } = useThree();
  const params = typeof window !== "undefined" && new URLSearchParams(window.location.search);
  const qa = Boolean(params && params.has("motionQA"));
  const measureOnly = Boolean(params && params.has("motionMeasure"));

  const floatClock = useRef(0), yawClock = useRef(0);
  const gaze = useRef({ x: 0, y: 0, aimX: 0, aimY: 0 });
  useEffect(() => {
    if (stacked || measureOnly || !running) return;
    const pointer = gaze.current;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.aimX = MathUtils.clamp(2 * event.clientX / window.innerWidth - 1, -1, 1);
      pointer.aimY = MathUtils.clamp(1 - 2 * event.clientY / window.innerHeight, -1, 1);
    };
    const centre = () => { pointer.aimX = pointer.aimY = 0; };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", centre);
    window.addEventListener("blur", centre);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", centre);
      window.removeEventListener("blur", centre);
      centre();
    };
  }, [stacked, measureOnly, running]);

  useFrame((_, delta) => {
    if (!running || !group.current || !timeline.current) return;

    const intro = introProgress.current;
    const choice = choiceProgress.current;
    const sky = progress.current;
    const assemble = smoothstep(intro, .12, .98);
    const release = smoothstep(choice, .35, 1);
    const chapter = smoothstep(intro + choice, .1, 1.5);
    const orbit = smoothstep(intro, .12, 1) * .51 + choice * .49;
    timeline.current.progress(orbit, true);

    const { width: pixelsWide, height: pixelsHigh } = viewport.current;
    const height = 2 * camera.position.z * Math.tan(MathUtils.degToRad(stacked ? 17 : 15));
    const width = height * pixelsWide / Math.max(1, pixelsHigh);
    const tight = stacked
      ? Math.max(1 - smoothstep(pixelsHigh, 510, 710), .6 * smoothstep(width / height, .56, .78))
      : 1 - smoothstep(width / height, 1.46, 1.77);
    const openScale = stacked ? Math.min(width * .161, height * .121) : Math.min(width * .104, height * .158, .43);
    const soloScale = stacked ? Math.min(width * .244, height * .168) : Math.min(width * .143, height * .200, .54);
    const formationScale = stacked ? Math.min(width * .156, height * .113) : Math.min(width * .089, height * .145, .42);
    const tabletDrop = stacked ? smoothstep(width / height, .66, .80) * .036 : 0;
    const leftOrRight = stacked ? portraitX : desktopX;
    const upperOrLower = stacked ? portraitY : desktopY;
    const groupOrbit = formation.group.rotation.y;
    if (sky === 0) seconds.current = 0;
    // The independent 1.7s spin resumes only on a held cloud scene. Keep
    // its phase frozen during a reverse gesture and the final label landing.
    held.current = Math.abs(lastSky.current - sky) > .000025 ? 0 : held.current + Math.min(delta, .06);
    lastSky.current = sky;
    if (!measureOnly && sky >= .19 && sky < storySpinEnd) {
      seconds.current += Math.min(delta, .06) * smoothstep(held.current, .035, .24);
    }
    const flight = storyFlightPose(sky, seconds.current);
    const soloX = width * (stacked ? 0 : .171);
    const flyToCenter = smoothstep(sky, 0, .68);
    const soloY = height * (stacked ? -.065 + .055 * tight * (1 - flyToCenter) : -.015);
    const dip = Math.sin(sky * Math.PI);
    // Leave a clear line between the tilted lid and the last word. The
    // landing pose stays unchanged once the tub is upright.
    const settleDrop = stacked ? 0 : .047 * Math.sin(Math.PI * smoothstep(sky, .65, 1));
    const soloYaw = 2 * Math.PI;
    const depthPose = storyDepth(intro, choice, stacked, tight);
    const poseBlend = Math.sin(Math.PI * chapter);
    const travel = path.current;
    const dt = travel ? travel.dt : Math.min(delta, .04);
    const follow = coast.current.follow(depthPose.yaw + storyFlightArc(sky), depthPose.nearZ,
      dt, travel?.idle ?? Infinity, travel?.epoch ?? -1, travel?.continuous ?? false);
    const through = 1 - smoothstep(sky, .72, .942);
    // The cloud already has its own free spin. Only the path angle coasts.
    const lag = follow.angle * through;
    if (!measureOnly) {
      floatClock.current += dt;
      // A large autonomous swing could cancel a delicate one-pixel gesture.
      // Keep bob and bank moving, then blend the independent yaw speed back.
      yawClock.current += dt * smoothstep(travel?.idle ?? Infinity, .94, 1.26);
    }
    const wind = travel && !measureOnly
      ? sway.current.advance(travel.distanceInScreens, dt, travel.idle, travel.epoch)
        * smoothstep(intro, .11, .24) * (1 - smoothstep(sky, 0, .25)) : 0;
    const age = floatClock.current;
    const cursor = gaze.current;
    const response = 1 - Math.exp(-6 * dt);
    cursor.x += (cursor.aimX - cursor.x) * response;
    cursor.y += (cursor.aimY - cursor.y) * response;
    const room = (1 - tight * .48) * (1 - smoothstep(sky, .06, .28) * .62);
    const parallax = room * (1 - smoothstep(sky, 0, .2));

    actors.current.forEach((actor, index) => {
      const drift = hoverPose(age, index, room, yawClock.current);
      const source = formation.actors[index < 5 ? index : 4];
      target.copy(source.position).applyAxisAngle(camera.up, groupOrbit);
      const openingX = (index === 0 ? -1 : 1) * width * (stacked ? .214 : .305);
      const openingY = (stacked ? -.059 + .045 * tight : .019) * height;
      const x = leftOrRight[index] * width + target.x * poseBlend * width * .037;
      const lowerTopRow = index === 2 || index === 3 ? tabletDrop : 0;
      const lift = stacked ? tight * (index >= 4 ? .065 : index === 1 ? .032 : 0) : 0;
      const y = (upperOrLower[index] - (stacked ? .10 : 0) + lift - lowerTopRow) * height + target.y * poseBlend * height * .038;
      const depth = index === 1 ? .18 : index === 4 ? .27 : -.13;
      const z = (target.z * .34 + formation.group.position.x * .1) * poseBlend + depth;
      const size = lerp(openScale, formationScale * packScales[index], assemble);
      const roll = lerp(index === 0 ? -.44 : .44, source.rotation.z, assemble);
      if (index === 1) {
        // Move in real camera depth. Reproject the centre to keep the lid
        // inside the frame and leave the shopping buttons clear as it grows.
        const pathZ = lerp(z * assemble, 0, release) + flight.z;
        // Use camera distance for the apparent size. Compensate only the
        // projected centre, retaining the real foreshortening of rim and cap.
        const dz = depthPose.nearZ - follow.depth * through + drift.z;
        const frame = 1 - dz / (camera.position.z - pathZ);
        const lift = smoothstep(sky, .08, .27) * (1 - smoothstep(sky, .70, .90));
        const breeze = lift * Math.sin(age * .86);
        const pathX = lerp(lerp(openingX, x, assemble), soloX, release) * (1 - flyToCenter) + width * flight.x * .84 - breeze * .033;
        const pathY = lerp(lerp(openingY, y, assemble), soloY, release) + height * (flight.y * -.95 + dip * .06 - flight.land * .026 - settleDrop) + breeze * (stacked ? .076 : .095);
        actor.position.set((pathX + width * (depthPose.nearX + .007 * parallax * cursor.x) + drift.x) * frame,
          (pathY + height * (depthPose.nearY + .01 * parallax * cursor.y) + drift.y) * frame, pathZ + dz);
        actor.rotation.set(depthPose.pitch + flight.pitch * flyToCenter + drift.pitch - .05 * parallax * cursor.y,
          depthPose.yaw + flight.yaw - lag + wind + drift.yaw + .085 * parallax * cursor.x,
          lerp(roll, .12, release) * (1 - flyToCenter) + flight.roll * flyToCenter + depthPose.bank + drift.bank,
          "ZXY");
        const protect = stacked ? smoothstep(choice, .18, .55) * (1 - smoothstep(choice, .92, 1)) : 0;
        // Leave room for a floating lid as the final word descends. Use
        // measured type and the same 39% travel as the visible headline.
        const { lastTop, lastHeight } = viewport.current;
        const lastLine = lastTop + lastHeight * (1 + .39 * (1 - smoothstep(sky, .57, .92)));
        const firstLines = stacked ? .246 * smoothstep(sky, 0, .085) : 0;
        const skyTitle = lerp(firstLines, lastLine, smoothstep(sky, .54, .64));
        const fit = frameTub(actor.position, lerp(size, soloScale, release) * flight.scale,
          actor.rotation.x, actor.rotation.z, width, height, Math.max(viewport.current.heading * protect, skyTitle),
          lerp(1, viewport.current.actions, protect));
        actor.position.x = fit.x;
        actor.position.y = fit.y;
        actor.scale.setScalar(fit.scale);
        actor.visible = true;
        return;
      }
      if (index === 0) {
        const leave = smoothstep(intro, .43, stacked ? .91 : .745);
        const arc = Math.sin(Math.PI * leave);
        actor.position.set(lerp(lerp(openingX, x, assemble * .28), (stacked ? -.84 : -.89) * width, leave) + width * (depthPose.farX - .012 * parallax * cursor.x) + drift.x,
          lerp(openingY, y - height * .03, leave) + height * (.095 * arc + depthPose.farY - .014 * parallax * cursor.y) + drift.y,
          z * assemble - leave * .78 + depthPose.farZ + drift.z + .55 * follow.depth);
        actor.rotation.set(.08 * arc + drift.pitch, depthPose.farYaw + drift.yaw - .09 * lag - .08 * parallax * cursor.x,
          roll - .42 * leave + depthPose.farBank + drift.bank, "ZXY");
        actor.scale.setScalar(size * (1 - leave * .16));
        actor.visible = leave < 1;
        return;
      }

      const arrival = arrivals[index - 2];
      const departure = departures[index - 2];
      // The source group's shape and depth still drive the centre of the
      // formation. Each supporting pack has space to enter and clear it
      // at a readable size, with separate paths around the lead.
      const enter = smoothstep(intro + choice, arrival.from, arrival.to);
      const out = smoothstep(choice, departure.from, departure.to);
      const arc = Math.sin(Math.PI * enter) - Math.sin(Math.PI * out);
      const fromX = index === 2 && !stacked ? .105 : arrival.x;
      const fromY = index === 2 && !stacked ? .84 : index === 3 && stacked ? .11 : arrival.y;
      // The small pack enters and leaves below the desktop shopping link.
      const skirt = index === 5 && !stacked ? .265 * (Math.sin(Math.PI * enter) + Math.sin(Math.PI * out)) : 0;
      const toX = index === 2 && stacked ? -.79 : index === 3 && stacked ? .79 : departure.x;
      const toY = index < 4 && stacked ? .23 : departure.y;
      const beat = Math.sin(choice * Math.PI * 2) * enter * (1 - out);
      const xPath = lerp(lerp(width * fromX, x, enter), width * toX, out)
        + width * .008 * beat * (index % 2 ? 1 : -1);
      const yPath = lerp(lerp(height * fromY, y, enter), height * toY, out)
        + height * .015 * beat * (index < 4 ? 1 : -1);
      const faceCamera = Math.atan2(-xPath, camera.position.z - z);
      const yaw = index === 4
        ? soloYaw * smoothstep(enter, .01, .98) + faceCamera
        : index === 3 ? faceCamera + .06 * arc
        : Math.sin(groupOrbit + index * .75) * .30 * chapter;
      actor.position.set(xPath, yPath + height * (.055 * arc - skirt),
        z - (1 - enter) * .72 - out * .82 + .17 * arc);
      actor.rotation.set(Math.sin(orbit * Math.PI) * .10, yaw, roll + .18 * arc, "ZXY");
      actor.scale.setScalar(size * (.83 + .17 * enter) * (1 - .16 * out));
      const afloat = enter * (1 - out);
      actor.position.x += afloat * (drift.x - .008 * width * cursor.x * parallax);
      actor.position.y += afloat * (drift.y - .009 * height * cursor.y * parallax);
      actor.position.z += afloat * drift.z;
      // Only the two fully modelled supporting products may turn further.
      if (index === 3 || index === 4) actor.rotation.y += afloat * (1.4 * drift.yaw - .38 * lag + .42 * wind);
      actor.rotation.z += afloat * drift.bank;
      actor.visible = enter > 0 && out < 1;
    });

    if (!qa) return;
    const node = primaryView.current;
    if (node) node.dataset.motionProgress = intro.toFixed(5);
    group.current.updateWorldMatrix(true, true);
    const position = new Vector3();
    const value = {
      progress: intro, targetProgress: travel?.targetProgress ?? intro, choiceProgress: choice, flightProgress: sky,
      group: { position: group.current.position.toArray(), rotation: group.current.rotation.toArray().slice(0, 3) },
      actors: actors.current.map((actor) => ({ position: actor.position.toArray(), rotation: actor.rotation.toArray().slice(0, 3),
        matrix: actor.matrixWorld.toArray(), scale: actor.scale.x, visible: actor.visible, name: actor.name })),
      models: actors.current.map((actor) => { const model = actor.getObjectByName("on-whole-tub"); return model ? { matrix: model.matrixWorld.toArray(), worldPosition: model.getWorldPosition(position).toArray() } : null; }),
      camera: { position: camera.position.toArray(), projection: camera.projectionMatrix.toArray() },
      drawCalls: gl.info.render.calls,
    };
    (window as Window & { __FIZZI_QA__?: typeof value }).__FIZZI_QA__ = value;
  });

  return <>
    <group ref={group} name="fizzi-source-group">
      {[0, 1].map((index) => <group key={index} name={index === 1 ? "on-flight-lead" : "on-opening-companion"}
        ref={(actor) => { if (actor) actors.current[index] = actor; }} visible={false}>
        {index === 1 && <pointLight name="on-cloud-bounce" ref={lamp} color="#ff8746" intensity={0} decay={1.02} />}
        <group position-y={.0655}><OnChocolateTub motionSurface={stacked} onPainted={() => onPainted(index)} /></group>
      </group>)}
      {formationPacks.map((pack, index) => <group key={pack.name} name={pack.name}
        ref={(actor) => { if (actor) actors.current[index + 2] = actor; }} visible={false}>
        <StudioBoundary onFailure={skipMissingPack}>
          <Suspense fallback={null}>
            {"kind" in pack ? <ShowcaseTub kind={pack.kind} texture={pack.texture} /> : <FormationPack pack={pack} />}
          </Suspense>
        </StudioBoundary>
      </group>)}
    </group>
    <SourceBubbles running={running && !measureOnly} progress={choiceProgress} stacked={stacked} />
    <StorySky lamp={lamp} progress={progress} mobile={stacked} running={running} measuring={measureOnly} />
    <OnStudioLighting motion={stacked} resolution={128} />
  </>;
}

export default function FizziViews({ onReady, onFailure, ...props }: Props) {
  const painted = useRef(new Set<number>());
  const report = useCallback((index: number) => {
    painted.current.add(index);
    if (index === 1) onReady("solo");
    if (painted.current.has(0) && painted.current.has(1)) onReady("pair");
  }, [onReady]);

  return <Canvas camera={{ position: [0, 0, 5], fov: props.stacked ? 34 : 30 }} dpr={[1, 1.25]}
    frameloop={props.running ? "always" : "demand"}
    gl={{ antialias: true, alpha: true, toneMapping: NoToneMapping, powerPreference: props.stacked ? "low-power" : "default" }}>
    <StudioContextGuard onFailure={onFailure} />
    <View track={props.primaryView as RefObject<HTMLDivElement>} index={1}>
      <Suspense fallback={null}><HeroScene {...props} onPainted={report} /></Suspense>
    </View>
  </Canvas>;
}
