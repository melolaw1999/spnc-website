import { createElement } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { galleryImage, gallerySource, forgetGalleryImage, allowLookahead } from "@/lib/gallery-images";
import { formationPacks } from "@/data/formation-packs";
import { homeLines } from "@/data/home-lines";

class Picture {
  src = "";
  fetchPriority = "";
  crossOrigin = "";
  onerror?: () => void;
}

afterEach(() => vi.unstubAllGlobals());

describe("首页冷加载和切换", () => {
  it("第一张包装由 HTML 主动请求，与编队两磅同源，未提前请求全部选项", async () => {
    vi.stubGlobal("React", React);
    const { default: Home } = await import("@/app/page");
    const html = renderToStaticMarkup(createElement(Home));
    const primary = homeLines[0].items[0].src;
    expect(primary).toBe(formationPacks[3].src);
    const frames = Array.from(html.matchAll(/<img\b[^>]*>/g), m => m[0]).filter(tag => tag.includes(primary));
    expect(frames.length).toBeGreaterThanOrEqual(2);
    for (const tag of frames) {
      expect(tag).toContain('loading="eager"');
      expect(tag.toLowerCase()).toContain('crossorigin="anonymous"');
    }
    expect(frames[0].toLowerCase()).toContain('fetchpriority="high"');
    for (const item of homeLines[0].items.slice(1)) expect(html).not.toContain('src="' + item.src + '"');
  });

  it("仅为三款较大的国产两磅备选图使用展示尺寸，原图、首款和商品键不变", () => {
    const originals = new Set<string>();
    const alternate = homeLines[0].items.slice(1).map(item => item.src);
    expect(alternate).toHaveLength(3);
    for (const item of homeLines.flatMap(line => line.items)) {
      const src = gallerySource(item.src, originals);
      if (!alternate.includes(item.src)) {
        expect(src).toBe(item.src);
        continue;
      }
      const url = new URL(src, "https://www.spnc.cn");
      expect(url.pathname).toBe("/_next/image");
      expect(url.searchParams.get("url")).toBe(item.src);
      expect(url.searchParams.get("w")).toBe("1080");
      expect(url.searchParams.get("q")).toBe("75");
      expect(gallerySource(src, originals)).toBe(src);
    }
    originals.add(alternate[0]);
    expect(gallerySource(alternate[0], originals)).toBe(alternate[0]);
    expect(gallerySource(alternate[1], originals)).not.toBe(alternate[1]);
    expect(gallerySource(alternate[0] + "?extra", originals)).toBe(alternate[0] + "?extra");
  });

  it("预热与点击复用同一个图像，失败和超时均可重试，旧回调不影响新请求", () => {
    vi.stubGlobal("window", { Image: Picture });
    const src = "/retry.webp";
    const first = galleryImage(src, "low");
    expect(first.fetchPriority).toBe("low");
    expect(galleryImage(src, "high")).toBe(first);
    expect(first.fetchPriority).toBe("high");
    expect(first.crossOrigin).toBe("anonymous");
    first.onerror?.(new Event("error"));
    const second = galleryImage(src, "high");
    expect(second).not.toBe(first);
    forgetGalleryImage(src, second);
    const third = galleryImage(src, "high");
    expect(third).not.toBe(second);
    second.onerror?.(new Event("error"));
    expect(galleryImage(src, "low")).toBe(third);
  });

  it("只保留最近四张图片，省流量、低内存、2G 跳过相邻款预取", () => {
    vi.stubGlobal("window", { Image: Picture });
    const first = galleryImage("/0.webp", "low");
    const other = Array.from({ length: 4 }, (_, i) => galleryImage("/" + (i + 1) + ".webp", "low"));
    expect(galleryImage("/1.webp", "low")).toBe(other[0]);
    expect(galleryImage("/0.webp", "low")).not.toBe(first);
    expect(allowLookahead({ saveData: true })).toBe(false);
    expect(allowLookahead(undefined, 2)).toBe(false);
    expect(allowLookahead({ effectiveType: "slow-2g" })).toBe(false);
    expect(allowLookahead({ effectiveType: "2g" })).toBe(false);
    expect(allowLookahead({ effectiveType: "4g" }, 4)).toBe(true);
  });
});
