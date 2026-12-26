"use client";

/* Desktop choreography adapted from Prismic course-fizzi-next. See
 * licenses/fizzi-NOTICE.txt. Modified 2026-12-26 to align Chinese title groups,
 * shared product motion and color across three chapters. */
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { formationPacks } from "@/data/formation-packs";
import { onChocolateLabel } from "@/data/on-chocolate-label";
import { storyFlightPose } from "@/lib/mobile-flight";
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
  const opening = useRef<HTMLElement>(null), choice = useRef<HTMLElement>(null), sky = useRef<HTMLElement>(null);
  const introProgress = useRef(0), choiceProgress = useRef(0), progress = useRef(0);
  const [layout, setLayout] = useState<Layout>(null);
  const [painted, setPainted] = useState(initialFrames), [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true), [foreground, setForeground] = useState(true);
  const onReady = useCallback((part: keyof typeof initialFrames) => {
    setPainted((current) => current[part] ? current : { ...current, [part]: true });
  }, []);
  const onFailure = useCallback(() => setFailed(true), []);
  const active = layout !== null && layout !== "poster" && !failed;
  const enhanced = active && (painted.pair || painted.solo);

  // Start requests while the WebGL chunk loads. Match Three's anonymous
  // images. Static, reduced-motion and data-saving paths skip these hints.
  if (active && foreground && visible) {
    preload(onChocolateLabel.texture, { as: "image", crossOrigin: "anonymous", fetchPriority: "high" });
    for (const pack of formationPacks) {
      preload("texture" in pack ? pack.texture : pack.src,
        { as: "image", crossOrigin: "anonymous", fetchPriority: "low" });
    }
  }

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

  // All three semantic sections keep their normal document positions.
  // The canvas, poster, lettering and backdrops share their progress.
  useLayoutEffect(() => {
    const node = root.current, intro = opening.current, select = choice.current;
    const flight = sky.current, view = primaryView.current;
    if (!node || !intro || !select || !flight || !view || !layout) return;
    let header = 0, openingSpan = 1, choiceSpan = 1, flightSpan = 1;
    let previous = "", frame = 0, landingSpan = 1;
    const sync = () => {
      frame = 0;
      const distance = header - intro.getBoundingClientRect().top;
      const start = introProgress.current = clamp(distance / openingSpan);
      const middle = choiceProgress.current = clamp((distance - openingSpan) / choiceSpan);
      const dive = progress.current = clamp((distance - openingSpan - choiceSpan) / flightSpan);
      const afterFlight = clamp((distance - openingSpan - choiceSpan - flightSpan) / landingSpan);
      const key = [start, middle, dive, afterFlight].map((number) => number.toFixed(4)).join("/");
      if (key === previous) return;
      previous = key;
      const lead = storyFlightPose(dive, 0);
      const words = start + middle;
      const fade = 1 - ease((middle - .68) / .29);
      const clearOpening = layout === "stacked" || (layout === "poster" && view.clientWidth <= view.clientHeight);
      const openingAction = 1 - ease(clearOpening ? (start - .035) / .118 : (start - .26) / .22);
      const values = {
        "--steel": ease((start - .22) / .74),
        "--ice": ease((middle - .66 + dive * 1.65) / .75),
        "--word-one": ease((words - .58) / .35) * fade,
        "--word-two": ease((words - .73) / .25) * fade,
        "--copy-exit": 1 - ease((start - .27) / .33),
        "--copy-travel": start * openingSpan * (clearOpening ? .85 : .46),
        "--action-exit": openingAction,
        "--word-a": ease(dive / .12) * (1 - ease((dive - .23) / .135)),
        "--word-a-travel": ease(dive / .45),
        "--word-b": ease((dive - .25) / .16) * (1 - ease((dive - .55) / .13)),
        "--word-b-travel": ease((dive - .15) / .63),
        "--word-c": ease((dive - .61) / .20),
        "--word-c-travel": ease((dive - .57) / .35),
        "--cart-enter": ease((dive - .71) / .23) * (1 - ease((afterFlight - .64) / .21)),
        "--pair-opacity": 1 - ease((start - .14) / .72),
        "--poster-roll": lead.roll,
        "--poster-zoom": lead.scale,
        "--poster-move": ease(dive / .72),
        "--poster-dock": lead.land,
        "--lead-visible": ease((words - .30) / .58),
        "--catalog-visible": ease((words - .73) / .24) * (1 - ease((middle - .45) / .3)),
        "--cloud-cover": Math.sin(Math.PI * dive) ** 3,
        "--bar-appear": ease((middle - .70) / .11) * (1 - ease((middle + dive - .975) / .12)),
        "--bar-travel": ease((middle + dive - .64) / .49),
        "--pre-appear": ease((start - .40) / .15) * (1 - ease((start - .60) / .15)),
        "--pre-travel": ease((start - .35) / .43),
      };
      Object.entries(values).forEach(([name, value]) => node.style.setProperty(name, value.toFixed(4)));
      flight.dataset.skyProgress = dive.toFixed(4);
      select.dataset.formationProgress = middle.toFixed(4);
      node.dataset.openVisible = String(openingAction > .06);
      node.dataset.choiceVisible = String(values["--word-two"] > .1);
      node.dataset.exitVisible = String(dive >= .75 && afterFlight < .85);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
    const measure = () => {
      header = parseFloat(getComputedStyle(select).scrollMarginTop) || 0;
      openingSpan = Math.max(1, intro.offsetHeight);
      choiceSpan = Math.max(1, select.offsetHeight);
      landingSpan = Math.max(1, view.offsetHeight);
      flightSpan = Math.max(1, flight.offsetHeight - landingSpan);
      previous = "";
      if (frame) cancelAnimationFrame(frame);
      sync();
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    resize.observe(view);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("pageshow", measure);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("pageshow", measure);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [layout]);

  return <div ref={root} className={styles.story} data-product-motion-hero="" data-primary-brand="on"
    data-loading={failed ? "failed" : enhanced ? "ready" : active ? "loading" : "static"}
    data-travel={layout !== null} data-enhanced={enhanced} data-loaded={enhanced}>
    {active && <div className={styles.canvas} aria-hidden="true">
      <StudioBoundary onFailure={onFailure}>
        <Views key={layout} primaryView={primaryView} introProgress={introProgress} choiceProgress={choiceProgress}
          progress={progress} stacked={layout === "stacked"}
          running={visible && foreground} onReady={onReady} onFailure={onFailure} />
      </StudioBoundary>
    </div>}
    <div className={styles.primaryRail} aria-hidden="true">
      <div ref={primaryView} className={styles.primaryView}><div className={styles.sceneTint} /></div>
    </div>
    <div className={styles.decorRail} aria-hidden="true"><div className={styles.cameos}><span /><span /></div></div>
    <div data-fizzi-primary="">
      <section ref={opening} className={styles.intro} data-story-chapter="1" aria-label="ON 金标乳清">
        <div className={styles.centerCopy}>
          <h1 aria-label="为你的下一次突破做好准备"><small>为你的</small><span>下一次突破</span><span>做好准备</span></h1>
          <div className={styles.actions}>
            <Link href="/on" className="btn">探索全系列</Link>
            <TaobaoButton label="前往淘宝店" secondary />
          </div>
        </div>
        <div className={styles.pair} data-painted={active && painted.pair} aria-hidden="true"><Poster priority /><Poster priority /></div>
        <a className={styles.down} href="#on-showcase" aria-label="向下浏览 ON 商品">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
        </a>
      </section>
      <section ref={choice} id="on-showcase" className={styles.second} data-story-chapter="2" aria-label="ON 商品选购">
        <div className={styles.rail}>
          <div className={styles.panel} data-flight="">
            <div className={styles.sideCopy}>
              <h2 aria-label="你的训练，你的选择。">
                {["你的训练，", "你的选择。"].map(line => <span key={line} aria-hidden="true">
                  {Array.from(line, (letter, index) => <i key={index}>{letter}</i>)}
                </span>)}
              </h2>
              <div className={styles.actions}><Link href="/on" className="btn">浏览商品</Link></div>
            </div>
            <div className={styles.solo} data-painted={active && painted.solo} aria-hidden="true">
              <div className={styles.flightPoster}><Poster /></div>
            </div>
            <div className={styles.catalogStills} aria-hidden="true"><span /><span /><span /></div>
          </div>
        </div>
      </section>
    </div>
    <section id="on-skydive" ref={sky} className={styles.sky} data-story-chapter="3" data-on-skydive="" aria-label="金标乳清穿云展示">
      <div className={styles.skyRail}>
        <div className={styles.skyPanel}>
          <h2 aria-label="为你下一次突破">
            <span aria-hidden="true">为你</span><span aria-hidden="true">下一次</span><span aria-hidden="true">突破</span>
          </h2>
        </div>
      </div>
      <div className={styles.skyOverlay}>
        <div className={styles.skyPlacement}>
          <span aria-hidden="true">突破</span>
          <div className={styles.skyActions}>
            <small>金标乳清 · 5.05 磅</small>
            <Link href="#on-flavors" className="btn">看口味</Link>
          </div>
        </div>
      </div>
      <div className={styles.skyView} data-painted={active && painted.solo} aria-hidden="true"><Poster /></div>
    </section>
  </div>;
}
