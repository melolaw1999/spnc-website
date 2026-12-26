const root = "/assets/optimized/products/on";

// Existing catalog photographs. Bounds measure only the transparent margin
// so each pivot sits at the centre of the packaging. Image pixels are unchanged.
export const formationPacks = [
  {
    name: "金标分离乳清",
    src: root + "/isolate/on-gold-standard-isolate-3lb-chocolate-bliss-front-official.webp",
    pixels: [1000, 1000],
    box: [231, 96, 774, 926],
    height: 2.48,
  },
  {
    name: "白金水解乳清 · 820 克",
    kind: "hydrowhey-820g",
    texture: "/assets/media/on-hydrowhey-820g/label-visible.png",
  },
  {
    name: "微粉化肌酸 · 蓝莓柠檬",
    kind: "creatine-360g",
    texture: "/assets/media/on-creatine-360g/label.png",
  },
  {
    name: "国产金标乳清 · 2 磅",
    src: root + "/domestic/gold-standard-whey/selector/2lb/double-rich-chocolate/product-cutout.webp",
    pixels: [1200, 1200],
    box: [351, 250, 849, 1100],
    height: 1.96,
  },
] as const;
