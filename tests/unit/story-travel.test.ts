import { describe, expect, it } from "vitest";
import { StoryTravel } from "@/lib/story-travel";
import { storyDepth } from "@/lib/story-depth";
import { storyFlightPose } from "@/lib/mobile-flight";

describe("首页轻滚跟手和产品纵深", () => {
  it.each([60, 90, 120])("%i Hz 下第一帧响应，不在一帧内跳完一格，停手可精确回位", (fps) => {
    const path = new StoryTravel();
    for (const target of [8, 24, 48, 32, 0, 100, 200, 100, 0, 240, 0]) {
      const from = path.position;
      const direction = Math.sign(target - from);
      for (let n = 0; n < fps * .7; n++) {
        const old = path.position;
        const position = path.advance(target, 1 / fps, 824, false);
        if (n === 0) {
          expect((position - from) * direction).toBeGreaterThan(0);
          expect(Math.abs(position - from)).toBeLessThan(Math.abs(target - from) * .2);
        }
        expect((position - old) * direction).toBeGreaterThanOrEqual(-1e-8);
        expect((target - position) * direction).toBeGreaterThanOrEqual(-1e-8);
      }
      expect(path.position).toBe(target);
    }
  });

  it("轻划时帧率不改变走过的距离，触摸比稀疏滚轮更贴手", () => {
    const run = (fps: number, direct: boolean) => {
      const path = new StoryTravel();
      for (let i = 0; i < fps / 10; i++) path.advance(48, 1 / fps, 772, direct);
      return path.position;
    };
    expect(run(120, false)).toBeCloseTo(run(60, false), 6);
    expect(run(90, false)).toBeCloseTo(run(60, false), 6);
    for (const fps of [60, 90, 120]) expect(run(fps, true)).toBe(48);
    expect(run(60, false)).toBeLessThan(40);
  });

  it("快滚穿云和回拉时，240 毫秒内恢复到当前进度的 2.5% 内", () => {
    const path = new StoryTravel();
    path.reset(2105);
    for (const target of [2656, 2255]) {
      for (let i = 0; i < 14; i++) {
        const position = path.advance(target, 1 / 60, 824, false);
        if (i === 0) expect(position).not.toBe(target);
      }
      expect(Math.abs(path.position - target) / 1252).toBeLessThan(.025);
    }
  });

  it("反向时不越界，锚点定位、切回前台和改变视口不重播路径", () => {
    const path = new StoryTravel();
    const forward = path.advance(100, 1 / 60, 824, false);
    expect(path.advance(0, 1 / 60, 824, false)).toBeLessThan(forward);
    expect(path.advance(1648, 1 / 60, 824, false)).toBe(1648);
    expect(path.advance(1599, .8, 824, false)).toBe(1599);
    path.reset(320);
    expect(path.advance(320, 1 / 60, 644, true)).toBe(320);
  });

  it.each([false, true])("首个像素转动，近桶前探、远桶后撤，编队和入云准确交接，竖排 %s", (mobile) => {
    const span = mobile ? 772 : 824;
    const pose = (y: number) => storyDepth(y / span, 0, mobile);
    expect(pose(0).yaw).toBe(0);
    expect(pose(0).nearZ).toBe(0);
    expect(pose(1).yaw).toBeGreaterThan(.015);
    expect(pose(8).yaw).toBeGreaterThan(.14);
    expect(pose(8).nearZ).toBeGreaterThan(.1);
    expect(pose(8).farZ).toBeLessThan(-.08);
    for (let step = 0; step <= 50; step++) {
      const depth = storyDepth(step / 100, 0, mobile);
      if (Math.cos(depth.yaw) < 0) expect(Math.abs(depth.farYaw)).toBeLessThan(.6);
    }
    expect(5 / (5 - pose(48).nearZ)).toBeGreaterThan(1.11);
    for (let y = 1; y <= span; y++) expect(pose(y).yaw).toBeGreaterThan(pose(y - 1).yaw);
    expect(pose(span).yaw).toBeCloseTo(2 * Math.PI);
    expect(pose(span).nearZ).toBe(0);
    expect(storyDepth(1, .02, mobile).yaw).toBeGreaterThan(pose(span).yaw);
    expect(storyDepth(1, .66, mobile).nearZ).toBeGreaterThan(.4);
    expect(storyDepth(1, 1, mobile).nearZ).toBeCloseTo(0, 6);
    const exit = storyDepth(1, 1, mobile).yaw;
    expect(exit).toBeCloseTo(4 * Math.PI);
    expect(Math.cos(exit)).toBeCloseTo(1);
    expect(storyFlightPose(.01, 0).yaw).toBeGreaterThan(.03);
    expect(storyFlightPose(1, 1.3).yaw).toBeCloseTo(2 * Math.PI);
  });
});

describe("开场急反、触控大步和云中停留", () => {
  it("前一步尚未完成时反向不会向前冲，松手仍回到页面对应位置", () => {
    const travel = new StoryTravel();
    travel.advance(100, 1 / 60, 824, false);
    let previous = travel.advance(100, 1 / 60, 824, false);
    for (const y of [84, 68, 52, 36, 20, 4, 0]) {
      const position = travel.advance(y, 1 / 60, 824, false);
      expect(position).toBeLessThanOrEqual(previous);
      expect(position).toBeGreaterThanOrEqual(0);
      previous = position;
    }
    for (let i = 0; i < 30; i++) travel.advance(0, 1 / 60, 824, false);
    expect(travel.position).toBe(0);
  });
  it.each([60, 90, 120])("限制 %i Hz 快速拖动每帧转角，避免反向前一帧跳过侧标", (fps) => {
    for (const direct of [true, false]) {
      const travel = new StoryTravel();
      let previous = 0;
      for (const target of [140, 0, 560, 0]) {
        for (let i = 0; i < fps * .66; i++) {
          const position = travel.advance(target, 1 / fps, 772, direct);
          const { yaw } = storyDepth(position / 772, 0, direct);
          expect(Math.abs(yaw - previous) * fps).toBeLessThan(26);
          previous = yaw;
        }
        expect(travel.position).toBe(target);
      }
    }
  });
  it("快速连续触摸能推进到近景后的弧线，单帧不掠过半个侧标", () => {
    const path = new StoryTravel();
    let previous = 0;
    for (const target of [77, 77, 195, 195, 315, 315, 440, 440, 515, 515]) {
      const distance = path.advance(target, 1 / 60, 772, true);
      const { yaw } = storyDepth(distance / 772, 0, true);
      expect(yaw - previous).toBeLessThan(.58);
      previous = yaw;
    }
    expect(path.position).toBeGreaterThan(315);
    const turn = path.position;
    expect(path.advance(503, 1 / 60, 772, true)).toBeLessThan(turn);
  });
  it("任意自转相位都能顺着滚动出云和反卷，标签落位不回摆", () => {
    let smallest = 0, largest = 0;
    for (let hold = 0; hold <= 170; hold++) {
      let prev = 0;
      for (let i = 0; i <= 200; i++) {
        const { yaw } = storyFlightPose(i / 200, hold / 100);
        if (i === 188) expect(Math.cos(yaw)).toBeGreaterThan(.88);
        const step = Math.atan2(Math.sin(yaw - prev), Math.cos(yaw - prev));
        smallest = Math.min(smallest, step);
        largest = Math.max(largest, step);
        prev = yaw;
      }
    }
    expect(smallest).toBeGreaterThan(-1e-9);
    expect(largest).toBeLessThan(.28);
  });
  it("刷新节拍相同但回调起始有波动时，轻滚和快触仍走相同的弧线", () => {
    for (const direct of [false, true]) {
      const ideal = new StoryTravel(), busy = new StoryTravel();
      busy.advance(0, 1 / 60, 772, direct, 5000);
      let i = 0;
      for (const value of [8, 8, 8, 8, 8, 8, 24, 44, 44, 130, 130, 268, 268, 466, 400, 268, 48, 0]) {
        const dt = (i++ % 2 ? 1.33 : .67) / 60;
        expect(busy.advance(value, dt, 772, direct, 5000 + i * 1000 / 60))
          .toBeCloseTo(ideal.advance(value, 1 / 60, 772, direct), 8);
      }
    }
  });
  it("时间戳缺失、重复或量化时不重复计入间隔，切回前台不补播", () => {
    const regular = new StoryTravel(), coarse = new StoryTravel();
    for (const stamp of [undefined, 400, 400, 433, 433, 466, 566, undefined]) {
      expect(coarse.advance(64, .016, 772, false, stamp)).toEqual(regular.advance(64, .016, 772, false));
    }
    expect(coarse.advance(92, .35, 772, false, 1040)).toBe(92);
    expect(coarse.advance(93, .016, 772, false, 1041)).toBeGreaterThan(92.08);
  });
});
