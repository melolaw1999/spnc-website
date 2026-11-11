import { describe, expect, it } from "vitest";
import { ovodanPose, sectionProgress } from "@/lib/studio-motion";

describe("手机章节滚动与欧福实体路径", () => {
  it("短屏、长屏与高度变化后首尾仍对应当前章节边界", () => {
    for (const frame of [550,595,772,928]) {
      const height=frame*1.85;
      expect(sectionProgress(72,height,frame,72)).toBe(0);
      expect(sectionProgress(72-(height-frame)/2,height,frame,72)).toBeCloseTo(.5);
      expect(sectionProgress(72-(height-frame),height,frame,72)).toBe(1);
      expect(sectionProgress(1000,height,frame,72)).toBe(0);
      expect(sectionProgress(-10000,height,frame,72)).toBe(1);
    }
  });
  it("主副瓶都改变实际位置、纵深、倾角，末段稳定且不连续转圈", () => {
    for (const secondary of [false,true]) {
      const a=ovodanPose(0,secondary),b=ovodanPose(1,secondary);
      expect(a.x).not.toBe(b.x);expect(a.z).not.toBe(b.z);expect(a.tilt).not.toBe(b.tilt);
      expect(Math.abs(a.yaw-b.yaw)).toBeLessThan(Math.PI/2);
      expect(ovodanPose(.8,secondary)).toEqual(b);
      for(let p=0;p<=1;p+=.01) for(const n of Object.values(ovodanPose(p,secondary))) expect(Number.isFinite(n)).toBe(true);
    }
  });

  it("主瓶从右向左经过前景，在停留段将标签转向观众", () => {
    expect(ovodanPose(0).x).toBeGreaterThan(1);
    expect(Math.abs(ovodanPose(.30).x)).toBeLessThan(.10);
    expect(ovodanPose(.30).z - ovodanPose(.30, true).z).toBeGreaterThan(1.9);
    expect(ovodanPose(.75).x).toBeLessThan(-.8);
    expect(Math.abs(ovodanPose(.75).yaw)).toBeLessThan(.1);
    expect(ovodanPose(.75)).toEqual(ovodanPose(1));
  });

  it("切换任一口味都交换主副瓶位置，滚动和换味同时发生仍有前后间距", () => {
    for (const progress of [0, .15, .30, .55, .75, 1]) {
      const original = ovodanPose(progress);
      const replaced = ovodanPose(progress, true, 1);
      expect(replaced.x).toBeCloseTo(original.x);
      expect(replaced.z).toBeCloseTo(original.z);
      expect(replaced.yaw).toBeCloseTo(original.yaw);
      for (const blend of [0, .25, .5, .75, 1]) {
        const first = ovodanPose(progress, false, blend);
        const second = ovodanPose(progress, true, blend);
        expect(Math.hypot(first.x - second.x, first.z - second.z)).toBeGreaterThan(2);
      }
    }
  });
});
