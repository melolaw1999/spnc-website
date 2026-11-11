"use client";
import { StudioContextGuard } from "./StudioContextGuard";
import { MutableRefObject, Suspense, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Group, MathUtils, NoToneMapping } from "three";
import { OvodanLabelFlavor } from "@/data/ovodan-labels";
import { ovodanPose, smooth } from "@/lib/studio-motion";
import { OvodanThreeFaceBottle } from "./OvodanThreeFaceBottle";

type Props = {
  progress: MutableRefObject<number>;
  redrawOnProgress: MutableRefObject<(() => void) | null>;
  running: boolean;
  flavor: OvodanLabelFlavor;
  onReady: () => void;
  onFailure: () => void;
};
function Scene({ progress, redrawOnProgress, running, flavor, onReady }: Props) {
  const bottles = useRef<Group[]>([]);
  const current = useRef(0);
  const started = useRef(false);
  const targetFlavor = flavor === "strawberry" ? 1 : 0;
  const exchange = useRef({ from: targetFlavor, to: targetFlavor, elapsed: 1, value: targetFlavor });
  const { camera, viewport, invalidate } = useThree();
  useEffect(() => { camera.position.set(0,1,8.8); camera.lookAt(0,-.12,0); camera.updateProjectionMatrix(); invalidate(); }, [camera, invalidate]);
  useEffect(() => { invalidate(); }, [targetFlavor, running, invalidate]);
  useEffect(() => {
    if (!running) return;
    redrawOnProgress.current = invalidate;
    return () => { redrawOnProgress.current = null; };
  }, [running, invalidate, redrawOnProgress]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, .05);
    current.current = !started.current || !running
      ? progress.current
      : MathUtils.damp(current.current, progress.current, 12, dt);
    const turn = exchange.current;
    if (turn.to !== targetFlavor) {
      turn.from = turn.value;
      turn.to = targetFlavor;
      turn.elapsed = 0;
    }
    turn.elapsed = running ? Math.min(1, turn.elapsed + dt / .82) : 1;
    turn.value = MathUtils.lerp(turn.from, turn.to, smooth(turn.elapsed));

    const fit = Math.min(1, viewport.width / 4.05);
    bottles.current.forEach((bottle, index) => {
      const pose = ovodanPose(current.current, index === 1, turn.value);
      bottle.position.set(pose.x * fit, -1.56 + (pose.y + 1.56) * fit, pose.z * fit);
      bottle.rotation.set(.025, pose.yaw, pose.tilt);
      bottle.scale.setScalar(pose.scale * fit);
    });
    if (!started.current) { started.current=true; onReady(); }
    if (running && (turn.elapsed < 1 || Math.abs(current.current - progress.current) > .0001)) invalidate();
  });
  return <>
    <ambientLight intensity={1.35} />
    <directionalLight position={[-3,6,4]} intensity={2.1} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={6} shadow-camera-bottom={-5} shadow-normalBias={.025} shadow-bias={-.00015} shadow-radius={4} />
    <directionalLight position={[4,2,-3]} intensity={.8} />
    {(["passionfruit","strawberry"] as const).map((item,i)=><group key={item} ref={node=>{if(node)bottles.current[i]=node;}}><OvodanThreeFaceBottle flavor={item}/></group>)}
    <mesh rotation-x={-Math.PI/2} position-y={-1.68} receiveShadow><planeGeometry args={[200,200]}/><shadowMaterial transparent opacity={.09}/></mesh>
  </>;
}
export default function OvodanStudio(props: Props) {
  return <Canvas shadows dpr={[1,1.35]} camera={{position:[0,1,8.8],fov:32,near:.1,far:40}} frameloop="demand" gl={{antialias:true,alpha:true,powerPreference:"low-power",toneMapping:NoToneMapping}}
    >
    <StudioContextGuard onFailure={props.onFailure}/><Suspense fallback={null}><Scene {...props}/></Suspense>
  </Canvas>;
}
