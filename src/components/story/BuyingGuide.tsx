"use client";

/* Prismic course-fizzi-next AlternatingText, Apache-2.0. SPNC 2026-12-26:
 * a sticky product follows the three measured reading positions, even in reverse.
 * No scroll capture or timers. Mobile keeps the pack above the reading area. */
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import type { HomeItem, HomeLine } from "@/data/home-lines";
import styles from "./ProductStory.module.css";

type Props = { moving: boolean; line: HomeLine; item: HomeItem; versions: ReactNode; verify: ReactNode };

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function BuyingGuide({ moving, line, item, versions, verify }: Props) {
  const guide = useRef<HTMLElement>(null);
  const crossBorder = line.version === "跨境进口";
  useEffect(() => {
    const root = guide.current;
    if (!root || !window.ResizeObserver) return;
    const panels = Array.from(root.querySelectorAll("article"));
    const rail = root.querySelector<HTMLElement>("[data-story-rail]");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!rail || panels.length !== 3) return;
    let first = 0, second = 0, third = 0, header = 0, last = -1;
    const draw = () => {
      const top = root.getBoundingClientRect().top;
      if (top > window.innerHeight || top < -third - window.innerHeight) return;
      const pos = header - top + first;
      // Keep each reading position calm. Cross the column gap between paragraphs.
      const a = ease(((pos - first) / (second - first) - .15) / .7);
      const b = ease(((pos - second) / (third - second) - .15) / .7);
      if (last === a + b) return;
      last = a + b;
      const side = 1 - 2 * (a - b);
      root.style.setProperty("--side", String(side));
      root.style.setProperty("--sweep", String(1 - side * side));
      root.style.setProperty("--paper", String(a));
      root.style.setProperty("--mist", String(b));
    };
    const measure = () => {
      root.dataset.motion = String(!motion.matches);
      header = parseFloat(getComputedStyle(rail).top) || 0;
      [first, second, third] = panels.map(node => node.offsetTop);
      last = -1;
      if (!motion.matches && third > second && second > first) draw();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(rail);
    const scroll = () => { if (!motion.matches) draw(); };
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pageshow", measure);
    motion.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pageshow", measure);
      motion.removeEventListener("change", measure);
    };
  }, []);

  const photo = <Image className={styles.pack} src={item.src} alt="" width={item.width} height={item.height}
    draggable={false} unoptimized crossOrigin="anonymous" loading="eager" />;
  const hint = {
    whey: "同一口味有不同规格。对照包装上的净含量，再核对口味名。",
    isolate: "大桶的净含量随口味变化。醇享巧克力是 5.2 磅，浓郁香草是 5.02 磅。",
    hydro: "大桶的净含量随口味变化。劲速巧克力是 3.61 磅，疾速香草是 3.52 磅。",
    creatine: "微粉化肌酸和训练前配方都有蓝莓柠檬味。请在正面找 CREATINE，再核对净含量。",
    pre: "同是蓝莓柠檬味，请认准 PRE-WORKOUT。选购前留意包装上的咖啡因含量和使用说明。",
    bar: "30 克是单支净含量。下单时还要核对口味和商品页的装数。",
  }[line.key];

  return <section className={styles.guide} data-story-chapter="5" data-line={line.key} data-variant={item.id}
    aria-label="选购与查验" ref={guide}>
    <div className={styles.rail} data-story-rail="" aria-hidden="true">
      <div className={styles.carry} data-pack-dock="" data-white={item.white}>{photo}</div>
    </div>
    <article>
      <div className={styles.still} aria-hidden="true">{photo}</div>
      <div>
        <small>01　/　销售版本</small>
        <h2>先看版本</h2>
        <p>你选的是{line.version}。{crossBorder
          ? "跨境进口和一般贸易都是进口渠道，发货方式与标签要求有所不同。"
          : "国产与一般贸易进口都可能有中文标签，购买时请核对订单标注的销售版本。"}</p>
        {versions}
        <Link href="/versions">版本说明 <span aria-hidden="true">↗</span></Link>
      </div>
    </article>
    <article>
      <div className={styles.still} aria-hidden="true">{photo}</div>
      <div>
        <small>02　/　{line.shortName}</small>
        <h2>认准包装</h2>
        <p>{hint}</p>
        {moving ? <span role="link" aria-disabled="true" aria-busy="true">切换中</span> :
          line.key === "bar" ? <a href={item.href}>查看{item.flavor} · {item.size} <span aria-hidden="true">↗</span></a> :
          <Link href={item.href} prefetch={false}>查看{item.flavor} · {item.size} <span aria-hidden="true">↗</span></Link>}
      </div>
    </article>
    <article>
      <div className={styles.still} aria-hidden="true">{photo}</div>
      <div>
        <small>03　/　到货查验</small>
        <h2>收货后验码</h2>
        <p>{crossBorder ? "跨境进口请核对防伪码和进口商品溯源码。" : "国产版本请按包装提示核对防伪码。"}
          核验结果与实物不符时，保留完整包装和订单记录。</p>
        {verify}
      </div>
    </article>
  </section>;
}
