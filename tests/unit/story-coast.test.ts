import { describe, expect, it } from "vitest";
import { HeadingSway, StoryCoast, hoverPose } from "@/lib/story-coast";
import { StoryTravel } from "@/lib/story-travel";
import { frameTub, storyDepth } from "@/lib/story-depth";

function rig(fps: number, finger = false) {
  const travel = new StoryTravel(), coast = new StoryCoast();
  const span = finger ? 772 : 824;
  function sample(y: number, dt = 1 / fps) {
    const p = travel.advance(y, dt, span, finger);
    const pose = storyDepth(Math.min(1, p / span), Math.max(0, p / span - 1), finger);
    const rest = coast.follow(pose.yaw, pose.nearZ, travel.dt, travel.idle, travel.epoch, travel.continuous);
    return { angle: (pose.yaw - rest.angle) * 180 / Math.PI, depth: pose.nearZ - rest.depth,
      remaining: rest.angle, z: rest.depth, position: p, target: travel.target };
  }
  sample(0);
  return { travel, sample };
}

describe("停手后继续转动，不移动页面", () => {
  it.each([60, 90, 120])("%i Hz 下离散滚轮先跟手，再在半秒后缓慢转到终点", (fps) => {
    for (const px of [1, 8, 48, 100]) {
      const { sample } = rig(fps);
      const rows = Array.from({ length: fps + 4 }, () => sample(px));
      expect(rows[0].angle).toBeGreaterThan(0);
      expect(rows[0].angle).toBeLessThan(.17 * rows[fps].angle);
      expect(rows.every(r => r.target === px)).toBe(true);
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].angle).toBeGreaterThanOrEqual(rows[i-1].angle - 1e-7);
        expect(rows[i].depth).toBeGreaterThanOrEqual(rows[i-1].depth - 1e-7);
      }
      expect(rows[fps].angle - rows[fps / 2].angle).toBeGreaterThan(px * .07);
      expect(rows[fps + 2].remaining).toBe(0);
      expect(rows[fps + 2].z).toBe(0);
    }
  });

  it.each([false, true])("连续小输入停下 500–1000 毫秒仍有方向正确的余转，触控 %s", (finger) => {
    for (const fps of [60, 90, 120]) {
      const { sample } = rig(fps, finger);
      for (let step = 1; step <= 11; step++) {
        for (let i = 0; i < Math.round(fps * .043); i++) sample(step * 4);
      }
      const rows = Array.from({ length: fps + 4 }, () => sample(48));
      const half = rows[fps / 2], late = rows[Math.floor(.75 * fps)];
      expect(half.position).toBe(48);
      expect(late.angle - half.angle).toBeGreaterThan(1.2);
      expect(rows[fps].angle - half.angle).toBeGreaterThan(1.9);
      expect(rows[fps + 2].remaining).toBe(0);
      for (let step = 11; step >= 1; step--) {
        for (let i = 0; i < Math.round(fps * .043); i++) sample(step * 4);
      }
      const back = Array.from({ length: fps + 3 }, () => sample(0));
      expect(back[fps / 2].angle - back[fps].angle).toBeGreaterThan(1.9);
      expect(back[fps + 2].angle).toBe(0);
    }
  });

  it.each([false, true])("反卷下一帧即转向，不残留旧方向的速度，触控 %s", (touch) => {
    const { sample } = rig(60, touch);
    sample(100);
    let previous = sample(100);
    for (const y of [84, 68, 52, 36, 20, 4, 0]) {
      const now = sample(y);
      expect(now.angle).toBeLessThanOrEqual(previous.angle + 1e-8);
      previous = now;
    }
    for (let i = 0; i < 65; i++) previous = sample(0);
    expect(previous.angle).toBe(0);
  });

  it.each([60, 90, 120])("%i Hz 的余转尾段只减速，两个阶段衔接时不再加速", (fps) => {
    for (const amount of [8, 48, 100]) {
      const { sample } = rig(fps);
      const values = Array.from({ length: fps + 3 }, () => sample(amount).angle);
      for (let i = Math.round(.62 * fps); i < values.length - 1; i++) {
        expect(values[i + 1] - values[i]).toBeLessThanOrEqual(values[i] - values[i - 1] + 1e-8);
      }
    }
  });

  it("连续手势打断减速后，保留当前角度并立即跟随新的方向", () => {
    const { sample } = rig(60);
    const frames = Array.from({ length: 36 }, () => sample(48));
    const at = frames.at(-1)!.angle;
    const back = sample(32).angle;
    expect(back).toBeLessThan(at);
    expect(at - back).toBeLessThan(3);
    const forward = sample(56).angle;
    expect(forward).toBeGreaterThan(back);
    expect(forward - back).toBeLessThan(5);
  });

  it("锚点、后台恢复和重新测量直接复位，不穿过旧的自旋角", () => {
    const { travel, sample } = rig(60);
    sample(48);
    expect(sample(48).remaining).toBeGreaterThan(0);
    expect(sample(1020).remaining).toBe(0);
    sample(1090);
    expect(sample(1081, .36).remaining).toBe(0);
    sample(1110);
    travel.reset(160);
    expect(sample(160).remaining).toBe(0);
  });

  it("双桶沿镜头轴线拉开距离，紧凑视口留出标题和按钮", () => {
    const { nearZ, farZ } = storyDepth(48 / 824, 0, false);
    expect(5 / (5 - nearZ)).toBeGreaterThan(1.23);
    expect(5 / (5 - farZ)).toBeLessThan(.86);
    expect(storyDepth(.16, 0, true, 1).nearZ).toBeLessThan(storyDepth(.16, 0, true, 0).nearZ);
  });

  it("五桶有独立的节奏，静态与无余量时保持原始位置", () => {
    const starts = [1,2,3,4,5].map(index => hoverPose(4, index, 1));
    expect(new Set(starts.map(a => a.y)).size).toBe(5);
    for (let i = 1; i < 6; i++) {
      const poses = Array.from({ length: 480 }, (_, j) => hoverPose(3 + j/60, i, 1));
      const values = poses.map(p => p.y);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(.08);
      expect(poses.every(p => Math.abs(p.z) <= .1 && Math.abs(p.bank) < .05)).toBe(true);
      expect(Object.values(hoverPose(0,i,1)).every(v => v === 0)).toBe(true);
      expect(Object.values(hoverPose(9,i,0)).every(v => v === 0)).toBe(true);
    }
  });
});

describe("镜头内的包装边缘", () => {
  it("正常构图不变", () => {
    expect(frameTub({ x: .34, y: -.1, z: .5 }, .32, -.18, .2, 4.4, 2.68)).toEqual({ x: .34, y: -.1, scale: .32 });
  });
  it.each([[390,772], [320,496], [1440,824], [1024,692]])("%i × %i 近景转动中桶底和桶盖不出框", (w,h) => {
    const height = 10 * Math.tan(Math.PI * (w < 800 ? 17 : 15) / 180);
    const width = height * w / h;
    const margin = Math.min(width * .032, height * .026);
    const scale = Math.min(width * .161, height * .156);
    let gap = Infinity;
    for (const bank of [-.42,0,.18,.32,.48]) for (const pitch of [-.27,-.07,.1]) {
      const z = 1.54;
      const centre = frameTub({ x: .47 * width, y: -.37 * height, z }, scale, pitch, bank, width, height);
      for (const [r, level] of [[.66,1.311],[1.03,.48],[1.03,-1.29],[.977,-1.417],[.85,-1.47]]) {
        for (let j = 0; j < 64; j++) {
          const a = j * Math.PI / 32;
          const u = scale * r * Math.sin(a), v = scale * (level + .0655), d = scale * r * Math.cos(a);
          const b = v * Math.cos(pitch) - d * Math.sin(pitch);
          const f = 5 / (5 - z - v * Math.sin(pitch) - d * Math.cos(pitch));
          const x = (centre.x + u * Math.cos(bank) - b * Math.sin(bank)) * f;
          const y = (centre.y + u * Math.sin(bank) + b * Math.cos(bank)) * f;
          gap = Math.min(gap, width / 2 - x, height / 2 + y);
        }
      }
    }
    expect(gap).toBeGreaterThanOrEqual(margin - .00001);
  });
});

describe("聚拢到出云间的轻划与大幅滚动", () => {
  it("五桶交接中途没有反向死点，进入与离开时均正面朝前", () => {
    let prev = storyDepth(1, 0, false).yaw;
    expect(Math.cos(prev)).toBeCloseTo(1);
    for (let i = 1; i <= 1000; i++) {
      const next = storyDepth(1, i/1000, false).yaw;
      expect(next).toBeGreaterThan(prev);
      expect(next - prev).toBeLessThan(.013);
      prev = next;
    }
    expect(Math.cos(prev)).toBeCloseTo(1);
  });
  it.each([60,90,120])("%i Hz 的五桶段轻划在停手半秒后仍有可见角度", fps => {
    const ambient = new HeadingSway();
    const dt = 1/fps;
    ambient.advance(1.24, dt, Infinity, 1);
    let distance = 1.24;
    for (let j = 0; j < 2; j++) {
      distance += 8/824;
      for (let i = 0; i < Math.round(.05*fps); i++) ambient.advance(distance, dt, i*dt, 1);
    }
    const samples = Array.from({ length: 4*fps }, (_, i) => ambient.advance(distance + 8/824, dt, i*dt, 1));
    expect(samples[Math.floor(.95*fps)] - samples[Math.ceil(.52*fps)]).toBeGreaterThan(3 * Math.PI/180);
    expect(Math.max(...samples)).toBeLessThan(.39);
    expect(samples.at(-1)).toBe(0);
    const after = ambient.advance(1.35, dt, 0, 1);
    expect(ambient.advance(1.345, dt, 0, 1)).toBeLessThan(after);
    expect(ambient.advance(1.37, dt, 0, 2)).toBe(0);
  });
  it.each([60,90,120])("%i Hz 下快速扫过第二章时保留中间角度", fps => {
    const travel = new StoryTravel();
    for (const [from, to] of [[1.17,1.99],[1.99,1.17]]) {
      travel.reset(from * 772);
      let prev = storyDepth(1,from-1,true).yaw;
      for (let j = 0; j < fps; j++) {
        const y = travel.advance(to * 772, 1/fps, 772, true);
        const next = storyDepth(1,y/772-1,true).yaw;
        expect(Math.abs(next-prev)*fps).toBeLessThan(26);
        prev = next;
      }
      expect(travel.position).toBeCloseTo(to * 772);
    }
  });
});

it("跨屏定位不占用下一次手势的运动范围，连续回滚不跨越整段摆幅", () => {
  const sway = new HeadingSway(), fps = 60, dt = 1/fps;
  sway.advance(0,dt,Infinity,1);
  for (let i = 0; i < fps; i++) expect(sway.advance(.24,dt,i*dt,1)).toBe(0);
  let current = 0;
  for (const [target, direction] of [[.27,1],[.30,1],[.27,-1],[.24,-1]]) {
    const start = current;
    for (let i = 0; i < fps; i++) {
      const next = sway.advance(target,dt,i*dt,1);
      expect((next-current)*direction).toBeGreaterThanOrEqual(-1e-7);
      current = next;
    }
    expect(Math.abs(current-start)).toBeLessThanOrEqual(.38);
    expect(Math.abs(current-start)).toBeGreaterThan(.09);
    expect(Math.abs(current)).toBeLessThanOrEqual(.53);
  }
});

it.each([[320,496,91,384],[768,948,211,808],[390,772,139,648]])(
  "%i × %i 编队散开时桶盖和桶底在实际标题与按钮之间", (w,h,word,button) => {
    const height = 10 * Math.tan(17 * Math.PI / 180), width = height * w/h;
    const margin = Math.min(w * .032,h * .026);
    for (const bank of [-.12,.095,.23]) for (const pitch of [-.08,.14]) {
      const z = .68;
      const fit = frameTub({ x: 0, y: -.11 * height, z }, .168 * height, pitch, bank, width, height, word/h, button/h);
      expect(fit.scale).toBeGreaterThan(height * .125);
      for (const [radius,level] of [[.66,1.311],[.85,.925],[1.03,-1.29],[.977,-1.417],[.85,-1.47]]) {
        for (let j = 0; j < 48; j++) {
          const angle = Math.PI * j / 24;
          const x = fit.scale * radius * Math.sin(angle), d = fit.scale * radius * Math.cos(angle);
          const y = fit.scale * (level + .0655);
          const depth = 5 - z - y * Math.sin(pitch) - d * Math.cos(pitch);
          const upright = y * Math.cos(pitch) - d * Math.sin(pitch);
          const screen = h * (.5 - (fit.y + x * Math.sin(bank) + upright * Math.cos(bank)) * 5 / depth / height);
          expect(screen).toBeGreaterThanOrEqual(word + margin - .0001);
          expect(screen).toBeLessThanOrEqual(button - margin + .0001);
        }
      }
    }
  },
);
