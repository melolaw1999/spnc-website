import { describe, expect, it } from "vitest";
import { skyPassage, skyPeriod, storyBankDistance } from "@/lib/sky-passage";

describe("穿云段独立于页面位置的云与照明", () => {
  it("两组云沿 75 度同向穿过，六秒一轮，错开三秒", () => {
    expect(skyPeriod).toBe(6);
    expect(storyBankDistance(.5, 3, 0)).toBeCloseTo(0);
    for (const p of [.06, .22, .46, .52, .69, .76, .89]) {
      for (let i = 0; i <= 120; i++) {
        const t = i * .1;
        const a = skyPassage(p, t), b = skyPassage(p, t + 3), c = skyPassage(p, t + 6);
        expect(a.ax).toBeCloseTo(b.bx, 7);
        expect(a.ay).toBeCloseTo(b.by, 7);
        expect(a.ax).toBeCloseTo(c.ax, 7);
        expect(a.by).toBeCloseTo(c.by, 7);
        expect(a.azimuth).toBeCloseTo(c.azimuth, 7);
        expect(a.bounce).toBeCloseTo(c.bounce, 7);
      }
      const from = skyPassage(p, 1), to = skyPassage(p, 1.1);
      expect(to.ax).toBeLessThan(from.ax);
      expect(to.ay).toBeGreaterThan(from.ay);
      expect(Math.atan2(to.ay - from.ay, from.ax - to.ax) * 180 / Math.PI).toBeCloseTo(75);
    }
  });

  it("在 3、9、15 秒和任意手势位置，只有完全离开视锥后才能换侧", () => {
    // A whole bank travels .08 source units over 16 ms. Check the old seam
    // times, and the actual wrap times introduced by variable progress.
    for (const bank of [0, 1]) for (let step = 0; step <= 100; step++) {
      const p = step / 100;
      const seam = (storyBankDistance(p, 0, bank) + 15) / 5;
      for (const t of [3, 9, 15, seam, seam + 6]) {
        const before = storyBankDistance(p, t - .008, bank);
        const after = storyBankDistance(p, t + .008, bank);
        const delta = after - before;
        if (Math.abs(delta) > 1) {
          expect(Math.min(Math.abs(before), Math.abs(after))).toBeGreaterThan(14.9);
          const a = skyPassage(p, t - .008), b = skyPassage(p, t + .008);
          expect(Math.abs(a.azimuth - b.azimuth)).toBeLessThan(.014);
          expect(Math.abs(a.bounce - b.bounce)).toBeLessThan(.04);
        }
        expect(delta - 30 * Math.round(delta / 30)).toBeCloseTo(-.08, 6);
      }
    }
  });

  it("前后章节恢复原始棚灯，云中有持续的局部反射和光照变化", () => {
    for (const p of [0, .02, .96, 1]) for (const age of [0, 1.2, 14.7, 105]) {
      const a = skyPassage(p, age);
      expect(a.opacity).toBe(0);
      expect(a.lamp).toBe(0);
      expect(Math.abs(a.azimuth)).toBe(0);
      expect(a.bounce).toBe(1);
    }
    for (const p of [.25, .46, .54, .75]) {
      const cycle = Array.from({ length: 181 }, (_, i) => skyPassage(p, i / 30));
      const bounce = cycle.map(k => k.bounce), az = cycle.map(k => k.azimuth);
      expect(cycle.every(x => x.lamp > 0 && x.opacity === 1)).toBe(true);
      expect(Math.max(...bounce) - Math.min(...bounce)).toBeGreaterThan(.38);
      expect(Math.max(...az) - Math.min(...az)).toBeGreaterThan(.8);
    }
  });
});
