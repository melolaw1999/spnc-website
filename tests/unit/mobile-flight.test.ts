import { describe, expect, it } from "vitest";
import { Euler, Vector3 } from "three";
import { bankDistance, flightLayout, flightPose, storyBankDistance, storyFlightPose, wideOpening } from "@/lib/mobile-flight";

it("短穿云在任意滚动位置停留时不随旧时钟的三秒、九秒边界跳变", () => {
  for (const bank of [0, 1]) for (const seconds of [3, 9, 15]) {
    for (let step = 0; step <= 100; step++) {
      const p = step / 100;
      const before = storyBankDistance(p, seconds - .008, bank);
      const after = storyBankDistance(p, seconds + .008, bank);
      expect(Math.abs(after - before)).toBeLessThan(.03);
    }
  }
  expect(storyBankDistance(.5, 3, 0)).toBeCloseTo(0);
});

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
      expect(flight[1].scale).toBeGreaterThan(.3);
      if (t >= .7) expect(Math.abs(flight[1].x)).toBeLessThan(.14);
    }
    expect(wideOpening(1, 1)[1].x).toBeCloseTo(0);
    expect(wideOpening(1, .5)[1].z).toBeLessThan(0);
    expect(wideOpening(1, 0)).toEqual(wideOpening(1, -.1));
  });
});

describe("首页穿云停留与正标落位", () => {
  it("穿云中段仍按 1.7 秒转一圈，出云结束让标签正对镜头", () => {
    for (const progress of [.2, .35, .58, .78]) {
      const stopped = storyFlightPose(progress, .34);
      const halfTurn = storyFlightPose(progress, 1.19);
      expect(Math.cos(halfTurn.yaw - stopped.yaw)).toBeCloseTo(-1);
      expect(stopped.z).toBeLessThan(0);
    }
    for (const seconds of [0, .72, 1.42, 3.52]) {
      const landed = storyFlightPose(1, seconds);
      expect(Math.cos(landed.yaw)).toBeCloseTo(1);
      expect(landed.roll).toBe(0);
      expect(landed.pitch).toBe(0);
      expect(landed.land).toBe(1);
    }
  });

  it("自转跨一圈和冻结后接着滑到落位时，显示角度没有跳帧", () => {
    for (const progress of [.25, .5, .8]) {
      const before = storyFlightPose(progress, .84999);
      const after = storyFlightPose(progress, .85001);
      expect(Math.cos(after.yaw - before.yaw)).toBeCloseTo(1, 6);
    }
    for (const seconds of [.849, .851, 1.35, 10]) {
      let previous = storyFlightPose(.81, seconds);
      for (let index = 82; index <= 100; index++) {
        const pose = storyFlightPose(index / 100, seconds);
        expect(Math.cos(pose.yaw - previous.yaw)).toBeGreaterThan(.96);
        previous = pose;
      }
    }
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
      expect(samples[i].yaw).toBeCloseTo(i === 100 ? 2 * Math.PI : 0);
      expect(samples[i].scale).toBe(1);
    }
    expect(samples[0].roll).toBeCloseTo(.18);
    expect(samples[100].roll).toBeCloseTo(.5);
    expect(samples[50].scale).toBeLessThan(.76);
    expect(Math.cos(samples[50].yaw)).toBeLessThan(-.95);
    for (let i = 100; i > 0; i--) {
      const pose = flightPose(i / 100);
      expect(pose).toEqual(samples[i]);
      expect(pose.scale).toBeGreaterThan(.73);
      expect(pose.yaw).toBeGreaterThanOrEqual(samples[i - 1].yaw);
      for (const key of ["x", "y", "roll", "pitch", "yaw", "scale"] as const) {
        expect(Math.abs(pose[key] - samples[i - 1][key])).toBeLessThan(key === "yaw" ? .11 : .025);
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

  it("前景云在中段从下向上横过包装，停在第三屏仍持续穿云", () => {
    expect(bankDistance(.3, 0, 0)).toBeGreaterThan(2);
    expect(bankDistance(.5, 0, 0)).toBeCloseTo(0);
    expect(bankDistance(.7, 0, 0)).toBeLessThan(-2);
    expect(bankDistance(1, 1.9, 1)).toBeCloseTo(0);
    expect(bankDistance(1, 4.9, 0)).toBeCloseTo(0);
    expect(bankDistance(1, 6, 0)).toBeCloseTo(bankDistance(1, 0, 0));
  });

  it("停留时按旧版周期整圈自转，正反滑动过渡无瞬间翻转", () => {
    for (const t of [0, .3, .85, 1.69, 2.4, 3.4, 15]) {
      const start = flightPose(1, t);
      expect(Math.cos(flightPose(1, t + .85).yaw - start.yaw)).toBeCloseTo(-1);
      expect(Math.cos(flightPose(1, t + 1.7).yaw - start.yaw)).toBeCloseTo(1);
      expect(flightPose(0, t).yaw).toBeCloseTo(0);
      for (let i = 1; i <= 100; i++) {
        const delta = flightPose(i / 100, t).yaw - flightPose((i - 1) / 100, t).yaw;
        expect(Math.abs(delta)).toBeLessThan(.35);
      }
    }
  });
});
