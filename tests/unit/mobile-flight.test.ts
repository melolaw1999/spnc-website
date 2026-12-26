import { describe, expect, it } from "vitest";
import { Euler, Vector3 } from "three";
import { flightClouds, flightLayout, flightPose, wideOpening } from "@/lib/mobile-flight";

describe("桌面首屏保留中央文案空间", () => {
  it("左桶沿外侧离场，右桶等标题滚过后再收拢，直至穿云都沿用它", () => {
    for (let step = 0; step <= 100; step++) {
      const t = step / 100;
      const [left, right] = wideOpening(t, 0);
      expect(left.x).toBeLessThanOrEqual(-1.5);
      expect(right.x).toBeGreaterThanOrEqual(1);
      expect(right.scale).toBeGreaterThanOrEqual(.39);
      expect(Math.abs(right.yaw)).toBeLessThan(.4);
      if (t <= .34) expect(right.x).toBe(1.5);
      if (t >= .5) expect(left.scale).toBe(0);
      const flight = wideOpening(1, t);
      expect(flight[0].scale).toBe(0);
      expect(flight[1].scale).toBeGreaterThan(.38);
      expect(flight[1].x).toBeGreaterThan(.9);
    }
    expect(wideOpening(1, 0)).toEqual(wideOpening(1, -.1));
  });
});

describe("手机选购与穿云共用一个镜头", () => {
  it("首尾均为同尺寸正标，超出章节时停在端点，回滚能逐点复现", () => {
    const samples = Array.from({ length: 101 }, (_, i) => flightPose(i / 100));
    expect(flightPose(-.1)).toEqual(samples[0]);
    expect(flightPose(1.2)).toEqual(samples[100]);
    for (const i of [0, 100]) {
      expect(samples[i].x).toBeCloseTo(0);
      expect(samples[i].y).toBeCloseTo(0);
      expect(samples[i].yaw).toBeCloseTo(0);
      expect(samples[i].scale).toBe(1);
    }
    expect(samples[0].roll).toBeCloseTo(.18);
    expect(samples[100].roll).toBeCloseTo(.35);
    expect(samples[50].scale).toBeLessThan(1);
    for (let i = 100; i > 0; i--) {
      const pose = flightPose(i / 100);
      expect(pose).toEqual(samples[i]);
      expect(pose.scale).toBeGreaterThan(.85);
      expect(Math.abs(pose.yaw)).toBeLessThan(Math.PI / 6);
      for (const key of ["x", "y", "roll", "pitch", "yaw", "scale"] as const) {
        expect(Math.abs(pose[key] - samples[i - 1][key])).toBeLessThan(.014);
      }
    }
  });

  it.each([
    [320, 496, 124, 230],
    [390, 772, 161, 470],
    [768, 948, 234, 548],
  ])("%i 宽画幅按网格槽定位，罐盖和桶底始终不进入标题、按钮区域", (width, height, inset, slotHeight) => {
    const frame = { left: 0, top: 72, width, height };
    const slot = { ...frame, top: frame.top + inset, height: slotHeight };
    const distance = 5, worldHeight = 2 * distance * Math.tan(17 * Math.PI / 180);
    const box = flightLayout(frame, slot, worldHeight);
    const point = new Vector3();
    let margin = Infinity;
    // Sample the cap, shoulder, sides and rounded base of OnTubShell.
    const rings = [[1.339, .66], [.925, .85], [.48, 1.032], [-1.29, 1.032], [-1.47, .85]];
    for (let i = 0; i <= 32; i++) {
      const pose = flightPose(i / 32);
      const rotation = new Euler(pose.pitch, pose.yaw, pose.roll, "ZXY");
      const center = new Vector3(box.x + box.width * pose.x, box.y - box.height * pose.y, 0);
      for (const [y, radius] of rings) {
        for (let j = 0; j < 24; j++) {
          const a = j * Math.PI / 12;
          point.set(radius * Math.sin(a), y + .0655, radius * Math.cos(a))
            .applyEuler(rotation).multiplyScalar(box.fit * pose.scale).add(center);
          const px = height / worldHeight * distance / (distance - point.z);
          const screenX = width / 2 + point.x * px;
          const screenY = height / 2 - point.y * px - inset;
          margin = Math.min(margin, screenX, width - screenX, screenY, slotHeight - screenY);
        }
      }
    }
    expect(margin).toBeGreaterThan(8);
  });

  it("两侧云层向上掠过，只有一层淡云穿过桶底，首尾散开", () => {
    for (const p of [0, 1]) expect(flightClouds(p).every((cloud) => !cloud.opacity)).toBe(true);
    const early = flightClouds(.28), late = flightClouds(.72);
    const banks = flightClouds(.5);
    expect(banks.every((cloud, i) => early[i].y > cloud.y && cloud.y > late[i].y)).toBe(true);
    expect(banks.some((cloud) => cloud.z < 0 && cloud.x < 0)).toBe(true);
    expect(banks.some((cloud) => cloud.z < 0 && cloud.x > 0)).toBe(true);
    const front = banks.filter((cloud) => cloud.z > 0);
    expect(front).toHaveLength(1);
    expect(front[0].opacity).toBeGreaterThan(.1);
    expect(front[0].opacity).toBeLessThan(.24);
    expect(front[0].y).toBeGreaterThan(.25);
  });
});
