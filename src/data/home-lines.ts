import { getCatalogProduct } from "@/data/catalog";
import { chinaMadeGoldStandardVariants } from "@/data/domestic-gold-standard-whey";
import isolate from "@/data/gold-standard-isolate.json";
import hydro from "@/data/platinum-hydrowhey.json";
import { goldStandardPreWorkoutData, micronizedCreatineData } from "@/data/official-supplements";

export type HomeItem = {
  id: string;
  flavor: string;
  size: string;
  src: string;
  width: number;
  height: number;
  white: boolean;
  href: string;
};

export type HomeLine = {
  key: "whey" | "isolate" | "hydro" | "creatine" | "pre" | "bar";
  name: string;
  shortName: string;
  slug: string;
  version: string;
  items: readonly HomeItem[];
};

type Selection = {
  id: string;
  flavorZh: string;
  sizeLabel: string;
  frontImage: { src: string; width: number; height: number };
};

// 主页和详情页共用选项与正面图。只将公开展示字段从服务端交给选择器。
function homeLine(key: HomeLine["key"], shortName: string, slug: string, variants: readonly Selection[]): HomeLine {
  const product = getCatalogProduct(slug);
  if (!product?.salesVersion || !variants.length) throw new Error(`缺少首页系列或销售版本 ${slug}`);
  return {
    key, name: product.name, shortName, slug, version: product.salesVersion,
    items: variants.map(({ id, flavorZh, sizeLabel, frontImage }) => ({
      id, flavor: flavorZh, size: sizeLabel, src: frontImage.src, width: frontImage.width, height: frontImage.height,
      white: key === "pre" || key === "bar",
      href: `/products/${slug}` + (key === "bar" ? `#variant-${encodeURIComponent(id)}` : `?variant=${encodeURIComponent(id)}`),
    })),
  };
}

// 蛋白棒没有粉剂规格选择器。按目录精确匹配每款包装，并直达对应口味。
const bars = getCatalogProduct("on-domestic-double-layer-crispy-whey-protein-bar");
if (!bars) throw new Error("缺少蛋白棒目录");
const barSelections = bars.variants.map(({ id, size, flavor }) => {
  const asset = bars.images.find((image) => image.variantIds.includes(id))?.asset;
  if (!asset) throw new Error(`缺少首页对应包装 ${id}`);
  return { id, flavorZh: flavor, sizeLabel: size, frontImage: { src: asset.projectPath, width: asset.width, height: asset.height } };
});

export const homeLines: readonly HomeLine[] = [
  homeLine("whey", "金标乳清", "on-domestic-gold-standard-whey",
    chinaMadeGoldStandardVariants.filter(({ sizeGroup }) => sizeGroup === "domestic-2lb")),
  homeLine("isolate", "金标分离", "on-gold-standard-isolate", isolate.variants.filter(({ id }) => id.startsWith("on-isolate-5lb-"))),
  homeLine("hydro", "白金水解", "on-platinum-hydrowhey", hydro.variants.filter(({ id }) => id.startsWith("on-hydro-large-"))),
  homeLine("creatine", "微粉化肌酸", "on-micronized-creatine", micronizedCreatineData.variants),
  homeLine("pre", "训练前配方", "on-gold-standard-pre-workout", goldStandardPreWorkoutData.variants),
  homeLine("bar", "蛋白棒", bars.slug, barSelections),
];
