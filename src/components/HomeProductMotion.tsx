"use client";

/* Desktop choreography adapted from Prismic course-fizzi-next. See
 * licenses/fizzi-NOTICE.txt. Copy, artwork and links are present in SSR. */
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { onChocolateLabel } from "@/data/on-chocolate-label";
import { flightPose } from "@/lib/mobile-flight";
import { StudioBoundary } from "./StudioBoundary";
import { TaobaoButton } from "./TaobaoButton";
import styles from "./HomeProductMotion.module.css";

const Views = dynamic(() => import("./motion/FizziViews"), { ssr: false });
const poster = onChocolateLabel.poster;
const initialFrames = { pair: false, solo: false };
type Layout = "wide" | "stacked" | "poster" | null;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
function ease(v: number) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}

function Poster({ priority = false }: { priority?: boolean }) {
  return <Image src={poster.src} width={poster.width} height={poster.height} alt=""
    unoptimized decoding="sync" priority={priority} />;
}

export function HomeProductMotion() {
  const root = useRef<HTMLDivElement>(null);
  const primaryView = useRef<HTMLDivElement>(null);
  const pair = useRef<HTMLDivElement>(null), solo = useRef<HTMLDivElement>(null);
  const choice = useRef<HTMLElement>(null), sky = useRef<HTMLElement>(null);
  const flight = useRef<HTMLDivElement>(null);
  const introProgress = useRef(0), progress = useRef(0);
  const [layout, setLayout] = useState<Layout>(null);
  const [painted, setPainted] = useState(initialFrames), [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true), [foreground, setForeground] = useState(true);
  const onReady = useCallback((part: keyof typeof initialFrames) => {
    setPainted((current) => current[part] ? current : { ...current, [part]: true });
  }, []);
  const onFailure = useCallback(() => setFailed(true), []);
  const active = layout !== null && layout !== "poster" && !failed;
  const enhanced = active && (painted.pair || painted.solo);

  useEffect(() => {
    const node = root.current;
    if (!node || !window.IntersectionObserver || !window.ResizeObserver) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const device = navigator as Navigator & { deviceMemory?: number; connection?: EventTarget & { saveData?: boolean } };
    let previous: Layout = null;
    const update = () => {
      const style = getComputedStyle(node);
      const still = motion.matches || style.getPropertyValue("--poster-only").trim() === "1";
      const lite = !window.WebGL2RenderingContext || device.connection?.saveData || (device.deviceMemory ?? 8) <= 2;
      const next = still ? null : lite ? "poster" : style.getPropertyValue("--stacked").trim() === "1" ? "stacked" : "wide";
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

  // Both anchor sections keep their normal document positions. Their sticky
  // children share one measured scroll interval, even before WebGL is ready.
  // No intercepted gestures, animation queue, elapsed-time scrub or scroll snap.
  useLayoutEffect(() => {
    const node = root.current, start = choice.current, end = sky.current;
    if (!node || !start || !end || !layout) return;
    let header = 0, last = -1;
    const sync = () => {
      const a = start.getBoundingClientRect();
      const span = end.getBoundingClientRect().top - a.top;
      if (span <= 0) return;
      introProgress.current = clamp(1 + (header - a.top) / span);
      const p = progress.current = clamp((header - a.top) / span);
      if (last === p) return;
      last = p;
      const exit = ease((p - .26) / .13);
      const enter = ease((p - .44) / .20);
      const pose = flightPose(p);
      const style = node.style;
      style.setProperty("--copy-out", String(exit));
      style.setProperty("--copy-in", String(enter));
      style.setProperty("--center", String(ease((p - .12) / .56)));
      style.setProperty("--lower", String(ease(p / .35)));
      style.setProperty("--dock", String(ease((p - .34) / .38)));
      style.setProperty("--pitch-x", pose.x * 100 + "%");
      style.setProperty("--pitch-y", pose.y * 100 + "%");
      style.setProperty("--roll", -pose.roll + "rad");
      style.setProperty("--zoom", String(pose.scale));
      style.setProperty("--pass", String(Math.sin(Math.PI * p)));
      style.setProperty("--flow", String(p));
      end.dataset.skyProgress = p.toFixed(4);
    };
    const measure = () => {
      header = parseFloat(getComputedStyle(start).scrollMarginTop) || 0;
      last = -1;
      sync();
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(start);
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("pageshow", measure);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", sync);
      window.removeEventListener("pageshow", measure);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [layout]);

  return <div ref={root} className={styles.story} data-product-motion-hero="" data-primary-brand="on"
    data-loading={failed ? "failed" : enhanced ? "ready" : active ? "loading" : "static"}
    data-travel={layout !== null} data-enhanced={enhanced} data-loaded={enhanced}>
    {active && <div className={styles.canvas} aria-hidden="true">
      <StudioBoundary onFailure={onFailure}>
        <Views key={layout} primaryView={primaryView} pair={pair} solo={solo} flight={flight}
          introProgress={introProgress} progress={progress} stacked={layout === "stacked"}
          running={visible && foreground} onReady={onReady} onFailure={onFailure} />
      </StudioBoundary>
    </div>}
    <div className={styles.primary} data-fizzi-primary="">
      <div className={styles.primaryRail} aria-hidden="true"><div ref={primaryView} className={styles.primaryView} /></div>
      <section className={styles.intro} aria-label="ON 金标乳清">
        <div className={styles.centerCopy}>
          <h1 aria-label="为你的下一次突破做好准备"><small>为你的</small><span>下一次突破</span><span>做好准备</span></h1>
          <div className={styles.actions}>
            <Link href="/on" className="btn">探索全系列</Link>
            <TaobaoButton label="前往淘宝店" secondary />
          </div>
        </div>
        <div ref={pair} className={styles.pair} data-painted={active && painted.pair} aria-hidden="true"><Poster priority /><Poster priority /></div>
        <a className={styles.down} href="#on-showcase" aria-label="向下浏览 ON 商品">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
        </a>
      </section>
      <section ref={choice} id="on-showcase" className={styles.second} aria-label="ON 商品选购">
        <div className={styles.rail}>
          <div className={styles.panel} ref={flight} data-flight="">
            <div className={styles.sideCopy}>
              <h2><span>你的训练，</span><span>你的选择。</span></h2>
              <div className={styles.actions}><Link href="/on" className="btn">浏览商品</Link></div>
            </div>
            <div ref={solo} className={styles.solo} data-painted={active && painted.solo} aria-hidden="true">
              <div className={styles.flightPoster}><Poster /></div>
            </div>
          </div>
        </div>
      </section>
    </div>
    <section id="on-skydive" ref={sky} className={styles.sky} data-on-skydive="" aria-label="金标乳清穿云展示">
      <div className={styles.skyRail}>
        <div className={styles.skyPanel}><h2>突破</h2></div>
      </div>
      <div className={styles.skyView} data-painted={active && painted.solo} aria-hidden="true"><Poster /></div>
    </section>
  </div>;
}
