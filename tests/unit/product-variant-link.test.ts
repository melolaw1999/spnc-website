import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getCatalogProduct } from "@/data/catalog";
import { chinaMadeGoldStandardVariants } from "@/data/domestic-gold-standard-whey";
import isolateData from "@/data/gold-standard-isolate.json";
import { homeLines } from "@/data/home-lines";
import { goldStandardPreWorkoutData, micronizedCreatineData } from "@/data/official-supplements";
import hydrowheyData from "@/data/platinum-hydrowhey.json";
import { productImageAnchor, readProductVariant } from "@/lib/product-variant-link";

const detailVariants = {
  whey: chinaMadeGoldStandardVariants,
  isolate: isolateData.variants,
  hydro: hydrowheyData.variants,
  creatine: micronizedCreatineData.variants,
  pre: goldStandardPreWorkoutData.variants,
} as const;

const homeItems = homeLines.flatMap((line) => line.items.map((item) => ({ line, item })));

describe("从首页进入选中的包装", () => {
  it("六条线共 12 个唯一选项", () => {
    expect(homeLines.map(({ key, items }) => [key, items.length])).toEqual([
      ["whey", 4], ["isolate", 2], ["hydro", 2], ["creatine", 1], ["pre", 1], ["bar", 2],
    ]);
    expect(new Set(homeItems.map(({ item }) => item.href)).size).toBe(12);
    expect(new Set(homeItems.map(({ item }) => item.src)).size).toBe(12);
  });

  it.each(homeItems)("$item.id 对应同款正面图、销售版本、规格和口味", ({ line, item }) => {
    const product = getCatalogProduct(line.slug);
    expect(product).toBeDefined();
    if (!product) throw new Error("缺少详情商品");

    const href = new URL(item.href, "https://www.spnc.cn");
    expect(href.origin).toBe("https://www.spnc.cn");
    expect(href.pathname).toBe("/products/" + product.slug);
    expect(line.version).toBe(product.salesVersion);
    expect(existsSync(path.join(process.cwd(), "public", item.src))).toBe(true);

    if (line.key === "bar") {
      const galleryItem = product.images.find((image) => productImageAnchor(image, product.variants) === href.hash.slice(1));
      expect(href.search).toBe("");
      expect(galleryItem?.variantIds).toEqual([item.id]);
      expect(galleryItem?.asset).toEqual({ projectPath: item.src, width: item.width, height: item.height });
      expect(product.variants.find(({ id }) => id === item.id)).toEqual({ id: item.id, size: item.size, flavor: item.flavor });
      return;
    }

    type DetailVariant = (typeof detailVariants)[keyof typeof detailVariants][number];
    const result = readProductVariant<DetailVariant>(href.searchParams, detailVariants[line.key]);
    expect(href.hash).toBe("");
    expect(result).toMatchObject({
      status: "found",
      variant: {
        id: item.id,
        flavorZh: item.flavor,
        sizeLabel: item.size,
        frontImage: { src: item.src, width: item.width, height: item.height },
      },
    });
  });

  it("空链接保留默认，错误系列、空值、重复键和格式污染均不能预选", () => {
    const id = chinaMadeGoldStandardVariants[0].id;
    const query = (value: string) => readProductVariant(new URLSearchParams(value), chinaMadeGoldStandardVariants);
    expect(query("utm_source=test")).toEqual({ status: "none" });
    expect(readProductVariant(null, chinaMadeGoldStandardVariants)).toEqual({ status: "none" });
    expect(query("utm_source=test&variant=" + id)).toEqual({ status: "found", variant: chinaMadeGoldStandardVariants[0] });
    for (const rejected of [
      "variant=",
      "variant=__proto__",
      "variant=%3Cscript%3E",
      "variant=" + id + "%20",
      "variant=" + micronizedCreatineData.variants[0].id,
      "variant=" + id + "&variant=" + id,
      "variant=" + id + "&variant=other",
    ]) expect(query(rejected)).toEqual({ status: "invalid" });
  });

  it("共享图片或没有对应规格的图片不产生锚点", () => {
    const variants = [{ id: "one" }, { id: "two" }];
    expect(productImageAnchor({ variantIds: ["one"] }, variants)).toBe("variant-one");
    for (const variantIds of [[], ["one", "two"], ["other"]]) {
      expect(productImageAnchor({ variantIds }, variants)).toBeUndefined();
    }
  });
});
