"use client";

/* Shared ON story. The desktop camera follows the Prismic course-fizzi-next
 * choreography adapted for SPNC. See licenses/fizzi-NOTICE.txt.
 * Layout, poster frames and links are available before any script runs. */
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { onChocolateLabel } from "@/data/on-chocolate-label";
import { StudioBoundary } from "./StudioBoundary";
import { TaobaoButton } from "./TaobaoButton";
import styles from "./HomeProductMotion.module.css";

const Views = dynamic(() => import("./motion/FizziViews"), { ssr: false });
const poster = onChocolateLabel.poster;
const initialFrames = { pair: false, solo: false, sky: false };

function Poster({ priority = false }: { priority?: boolean }) {
  // One 120 KB original for all chapters. Rotating a phone must not evict
  // the decoded fallback while the browser switches responsive resources.
  return <Image src={poster.src} width={poster.width} height={poster.height} alt=""
    unoptimized decoding="sync" priority={priority} />;
}

export function HomeProductMotion() {
  const root = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLDivElement>(null), primaryView = useRef<HTMLDivElement>(null);
  const pair = useRef<HTMLDivElement>(null), solo = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLElement>(null), skyView = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<"wide" | "stacked" | null>(null);
  const [painted, setPainted] = useState(initialFrames), [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true), [foreground, setForeground] = useState(true);
  const onReady = useCallback((part: keyof typeof initialFrames) => {
    setPainted((current) => current[part] ? current : { ...current, [part]: true });
  }, []);
  const onFailure = useCallback(() => setFailed(true), []);
  const active = layout !== null && !failed;
  const enhanced = active && (painted.pair || painted.solo || painted.sky);

  useEffect(() => {
    const node = root.current;
    if (!node || !window.WebGL2RenderingContext || !window.IntersectionObserver || !window.ResizeObserver) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const device = navigator as Navigator & { deviceMemory?: number; connection?: EventTarget & { saveData?: boolean } };
    let previous: typeof layout = null;
    const update = () => {
      const style = getComputedStyle(node);
      const usePoster = motion.matches || device.connection?.saveData || (device.deviceMemory ?? 8) <= 2
        || style.getPropertyValue("--poster-only").trim() === "1";
      const next = usePoster ? null : style.getPropertyValue("--stacked").trim() === "1" ? "stacked" : "wide";
      if (next === previous) return;
      previous = next;
      setPainted(initialFrames);
      setLayout(next);
    };
    const visibility = () => setForeground(!document.hidden);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    const resize = new ResizeObserver(update);
    observer.observe(node);
    resize.observe(node);
    visibility();
    update();
    motion.addEventListener("change", update);
    device.connection?.addEventListener?.("change", update);
    window.addEventListener("resize", update);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      resize.disconnect();
      motion.removeEventListener("change", update);
      device.connection?.removeEventListener?.("change", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return <div ref={root} className={styles.story} data-product-motion-hero="" data-primary-brand="on"
    data-loading={failed ? "failed" : enhanced ? "ready" : active ? "loading" : "static"}
    data-enhanced={enhanced} data-loaded={enhanced}>
    {active && <div className={styles.canvas} aria-hidden="true">
      <StudioBoundary onFailure={onFailure}>
        <Views key={layout} primary={primary} primaryView={primaryView} pair={pair} solo={solo}
          sky={sky} skyView={skyView} stacked={layout === "stacked"}
          running={visible && foreground} onReady={onReady} onFailure={onFailure} />
      </StudioBoundary>
    </div>}
    <div className={styles.primary} ref={primary} data-fizzi-primary="">
      <div ref={primaryView} className={styles.primaryView} aria-hidden="true" />
      <section className={styles.intro} aria-label="ON 金标乳清">
        <div className={styles.centerCopy}>
          <h1 aria-label="为你的下一次突破做好准备"><small>为你的</small><span>下一次突破</span><span>做好准备</span></h1>
          <div className={styles.actions}>
            <Link href="/on" className="btn">探索全系列</Link>
            <TaobaoButton label="前往淘宝店" secondary />
          </div>
        </div>
        <div ref={pair} className={styles.pair} data-painted={active && painted.pair} aria-hidden="true"><Poster priority /><Poster priority /></div>
      </section>
      <section id="on-showcase" className={styles.second} aria-label="ON 商品选购">
        <div className={styles.sideCopy}>
          <h2><span>你的训练，</span><span>你的选择。</span></h2>
          <div className={styles.actions}><Link href="/on" className="btn">浏览商品</Link></div>
        </div>
        <div ref={solo} className={styles.solo} data-painted={active && painted.solo} aria-hidden="true"><Poster /></div>
      </section>
    </div>
    <section id="on-skydive" ref={sky} className={styles.sky} data-on-skydive="" aria-label="金标乳清穿云展示">
      <h2>突破</h2>
      <div ref={skyView} className={styles.skyView} data-painted={active && painted.sky} aria-hidden="true"><Poster /></div>
    </section>
  </div>;
}
