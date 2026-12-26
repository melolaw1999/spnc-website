"use client";

/* Desktop choreography adapted from Prismic course-fizzi-next. See
 * licenses/fizzi-NOTICE.txt. Modified 2026-12-26 to align Chinese title groups,
 * shared product motion, depth and scroll timing across three chapters. */
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { formationPacks } from "@/data/formation-packs";
import { onChocolateLabel } from "@/data/on-chocolate-label";
import { StoryTravel } from "@/lib/story-travel";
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
  const advance = useRef<((seconds: number) => StoryTravel) | null>(null);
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
    const linked = enhanced && visible && foreground;
    const travel = new StoryTravel();
    const direct = window.matchMedia("(pointer: coarse)");
    const previous = new Map<string, string>();
    let openingSpan = 1, choiceSpan = 1, flightSpan = 1, landingSpan = 1;
    let clearOpening = false, origin = 0, previousDistance = NaN, previousScroll = NaN;
    const draw = (distance: number, actual: number) => {
      if (distance === previousDistance && actual === previousScroll) return;
      previousDistance = distance;
      previousScroll = actual;
      const start = introProgress.current = clamp(distance / openingSpan);
      const middle = choiceProgress.current = clamp((distance - openingSpan) / choiceSpan);
      const dive = progress.current = clamp((distance - openingSpan - choiceSpan) / flightSpan);
      const afterFlight = clamp((distance - openingSpan - choiceSpan - flightSpan) / landingSpan);
      // The opening title sits in document flow. Counter the native displacement
      // once, so its parallax follows the same frame as the near and far tubs.
      const lag = start < .64 ? actual - distance : 0;
      const lead = storyFlightPose(dive, 0);
      const words = start + middle;
      const fade = 1 - ease((middle - .68) / .29);
      const openingAction = 1 - ease(clearOpening ? (start - .015) / .097 : (start - .21) / .15);
      const values = {
        "--steel": ease((start - .22) / .74),
        "--ice": ease((middle - .66 + dive * 1.65) / .75),
        "--word-one": ease((words - .58) / .35),
        "--word-two": ease((words - .73) / .25),
        "--formation-opacity": fade,
        "--copy-exit": 1 - ease((start - .26) / .247),
        "--copy-scale": clearOpening ? 1 : 1 - .15 * ease(start / .19) - .105 * ease((start - .21) / .26),
        "--copy-side": clearOpening ? 0 : -1.45 * ease(start / .16),
        "--copy-travel": start * openingSpan * (clearOpening ? .85 : .36) + lag,
        "--action-exit": openingAction,
        "--word-a": ease(dive / .12) * (1 - ease((dive - .201) / .099)),
        "--word-a-travel": ease(dive / .45),
        "--word-b": ease((dive - .30) / .11) * (1 - ease((dive - .53) / .08)),
        "--word-b-travel": ease((dive - .15) / .63),
        "--word-c": ease((dive - .61) / .115),
        "--word-c-travel": ease((dive - .57) / .35),
        "--cart-enter": ease((dive - .935) / .05) * (1 - ease((afterFlight - .64) / .21)),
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
      for (const [name, value] of Object.entries(values)) {
        const text = value.toFixed(4);
        if (previous.get(name) === text) continue;
        previous.set(name, text);
        node.style.setProperty(name, text);
      }
      const skyText = dive.toFixed(4), choiceText = middle.toFixed(4);
      if (flight.dataset.skyProgress !== skyText) flight.dataset.skyProgress = skyText;
      if (select.dataset.formationProgress !== choiceText) select.dataset.formationProgress = choiceText;
      const open = String(openingAction > .06), show = String(values["--word-two"] * fade > .1);
      const exit = String(dive >= .94 && afterFlight < .85);
      if (node.dataset.openVisible !== open) node.dataset.openVisible = open;
      if (node.dataset.choiceVisible !== show) node.dataset.choiceVisible = show;
      if (node.dataset.exitVisible !== exit) node.dataset.exitVisible = exit;
    };
    const read = () => Math.max(0, Math.min(openingSpan + choiceSpan + flightSpan + landingSpan, window.scrollY - origin));
    const sync = () => {
      const actual = read();
      travel.reset(actual);
      draw(actual, actual);
    };
    let restoreFrame = false;
    const measure = () => {
      const header = parseFloat(getComputedStyle(select).scrollMarginTop) || 0;
      const offset = window.scrollY + intro.getBoundingClientRect().top - header;
      const start = Math.max(1, intro.offsetHeight), middle = Math.max(1, select.offsetHeight);
      const land = Math.max(1, view.offsetHeight), fly = Math.max(1, flight.offsetHeight - land);
      const clear = layout === "stacked" || (layout === "poster" && view.clientWidth <= view.clientHeight);
      // Mobile browser chrome can dispatch resize without changing any svh
      // dimensions. Do not finish a gesture merely because it was measured.
      if (Math.abs(origin - offset) < .5 && openingSpan === start && choiceSpan === middle &&
        landingSpan === land && flightSpan === fly && clearOpening === clear) return;
      origin = offset;
      openingSpan = start;
      choiceSpan = middle;
      landingSpan = land;
      flightSpan = fly;
      clearOpening = clear;
      previousDistance = NaN;
      sync();
    };
    const restore = () => {
      measure();
      restoreFrame = true;
      sync();
    };
    measure();
    // Read once just before R3F positions the actors. A second RAF scheduled
    // by a scroll event can otherwise run one paint behind the WebGL clock.
    if (linked) {
      advance.current = (seconds) => {
        const actual = read();
        if (restoreFrame) {
          restoreFrame = false;
          travel.reset(actual);
        }
        const stamp = document.timeline?.currentTime;
        const paintMs = typeof stamp === "number" ? stamp : undefined;
        draw(travel.advance(actual, seconds, openingSpan, direct.matches, paintMs), actual);
        return travel;
      };
    } else {
      window.addEventListener("scroll", sync, { passive: true });
    }
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    resize.observe(view);
    window.addEventListener("pageshow", restore);
    window.addEventListener("resize", measure);
    return () => {
      advance.current = null;
      resize.disconnect();
      window.removeEventListener("scroll", sync);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("resize", measure);
    };
  }, [layout, enhanced, visible, foreground]);

  return <div ref={root} className={styles.story} data-product-motion-hero="" data-primary-brand="on"
    data-loading={failed ? "failed" : enhanced ? "ready" : active ? "loading" : "static"}
    data-travel={layout !== null} data-enhanced={enhanced} data-loaded={enhanced}>
    {active && <div className={styles.canvas} aria-hidden="true">
      <StudioBoundary onFailure={onFailure}>
        <Views key={layout} primaryView={primaryView} advance={advance} introProgress={introProgress} choiceProgress={choiceProgress}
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
              <div className={styles.actions} data-formation-actions=""><Link href="/on" className="btn">浏览商品</Link></div>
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
