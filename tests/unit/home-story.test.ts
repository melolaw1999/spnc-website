import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Group } from "three";
import { describe, expect, it, vi } from "vitest";
import { createFizziFormation } from "@/lib/fizzi-hero-timeline";
import { onChocolateLabel } from "@/data/on-chocolate-label";

describe("六章首页对外展示", () => {
  it("脚本执行前包含完整六章、真实目录、版本与服务入口", async () => {
    vi.stubGlobal("React", React);
    try {
      const { default: Home } = await import("@/app/page");
      const html = renderToStaticMarkup(React.createElement(Home));
      expect(Array.from(html.matchAll(/data-story-chapter="(\d+)"/g), m => m[1])).toEqual(["1", "2", "3", "4", "5", "6"]);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain('href="#on-flavors"');
      expect(html).toContain("金标乳清 · 5.05 磅");
      expect(html).toContain("2 磅（907 克）");
      expect(html).toContain("双重巧克力");
      expect(html).toContain('data-variant="on-domestic-gsw-2lb-double-rich-chocolate"');
      const names = ["金标乳清", "金标分离", "白金水解", "微粉化肌酸", "训练前配方", "蛋白棒"];
      for (const name of names) expect(html).toContain(name);
      for (const href of ["/on", "/on#on-imported-title", "/on#on-domestic-title", "/on#on-general-trade-title",
        "/versions", "/authenticity", "/support", "/licenses/fizzi-NOTICE.txt", "/licenses/fizzi-Apache-2.0.txt"]) {
        expect(html).toContain(`href="${href}"`);
      }
      expect(html).not.toMatch(/蛋清蛋白饮|ovodan-showcase|ovodan-3d|passionfruit-front|<canvas/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("保留已认可的标签与产品原图，随站提供同版改编说明和许可证", () => {
    for (const name of ["fizzi-Apache-2.0.txt", "fizzi-NOTICE.txt"]) {
      expect(readFileSync("public/licenses/" + name, "utf8")).toEqual(readFileSync("licenses/" + name, "utf8"));
    }
    for (const [file, hash] of [
      [onChocolateLabel.texture, onChocolateLabel.textureSha256],
      ["/assets/media/on-creatine-360g/label.png", "ddb481add46d2561c7aae003c13d844a5aed14e05bc6693959b1e9763b993fc5"],
      ["/assets/media/on-hydrowhey-820g/label-visible.png", "0a7599cdcf244019352d4902c02e2607b97c5645ef7ecadc81a5631c4a9d0f78"],
    ]) {
      expect(createHash("sha256").update(readFileSync("public" + file)).digest("hex")).toBe(hash);
    }
  });

  it("编队由滚动进度决定，定位与反向回滚回到同一个姿态", () => {
    const group = new Group();
    const actors = Array.from({ length: 5 }, () => new Group());
    const timeline = createFizziFormation(group, actors);
    const snapshot = (progress: number) => {
      timeline.progress(progress, true);
      return [group, ...actors].flatMap(node => [...node.position.toArray(), node.rotation.y, node.rotation.z]);
    };
    try {
      expect(timeline.paused()).toBe(true);
      const start = snapshot(0);
      const assembly = snapshot(.35);
      expect(assembly).not.toEqual(start);
      snapshot(1);
      expect(group.rotation.y).toBeCloseTo(Math.PI * 2, 4);
      expect(group.position.x).toBeCloseTo(1);
      expect(snapshot(.35)).toEqual(assembly);
      expect(snapshot(0)).toEqual(start);
    } finally {
      timeline.kill();
    }
  });
});
