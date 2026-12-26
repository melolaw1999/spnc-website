"use client";

/* Adapted from Prismic course-fizzi-next Carousel & AlternatingText, 84b5775,
 * Apache-2.0, see licenses/fizzi-{Apache-2.0,NOTICE}.txt. SPNC 2026-12-26:
 * match six real ranges, swap only after decode, retain native vertical scroll,
 * and limit rotation to the photographed front. All packaging is from our catalog. */
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import type { HomeItem, HomeLine } from "@/data/home-lines";
import { galleryImage, gallerySource, forgetGalleryImage, allowLookahead } from "@/lib/gallery-images";
import { useStoryBridge } from "./useStoryBridge";
import { BuyingGuide } from "./BuyingGuide";
import styles from "./ProductStory.module.css";

type Props = {
  lines: readonly HomeLine[];
  heading: ReactNode;
  versions: ReactNode;
  verify: ReactNode;
};

const lettering = {
  whey: "WHEY", isolate: "ISOLATE", hydro: "HYDRO", creatine: "CREATINE", pre: "PRE", bar: "BAR",
};

// The foreground photo is never recoloured. Only the surrounding set changes.
function palette(id: string) {
  if (id.includes("strawberry")) return ["#ffdadc", "#ad314e"];
  if (id.includes("rich-vanilla")) return ["#f3e4c9", "#805426"];
  if (id.includes("velocity-vanilla")) return ["#e7ebe0", "#485f45"];
  if (id.includes("vanilla")) return ["#fff0c6", "#90600d"];
  if (id.includes("milk-chocolate")) return ["#f6dfc3", "#92471d"];
  if (id.includes("peanut")) return ["#f7e3a7", "#88551c"];
  if (id.includes("cocoa-brownie")) return ["#e7cfc7", "#6e3428"];
  if (id.includes("pre-workout")) return ["#d4defb", "#364da4"];
  if (id.includes("creatine")) return ["#d6f0e2", "#146653"];
  if (id.includes("isolate")) return ["#ead9dd", "#80324a"];
  if (id.includes("hydro")) return ["#dae4ec", "#284d70"];
  return ["#ecd8ca", "#753d2a"];
}

function Arrow({ previous = false }: { previous?: boolean }) {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={previous ? { transform: "scaleX(-1)" } : undefined}>
    <path d="M3 12h17m-7-7 7 7-7 7" />
  </svg>;
}

function Ripples() {
  return <svg aria-hidden="true" className={styles.ripples} viewBox="-250 -250 500 500" fill="none">
    {[165, 182, 198, 212, 225].map((radius, i) =>
      <ellipse key={radius} rx={radius} ry={radius - 20} transform={`rotate(${16 * i - 30})`}
        stroke="currentColor" strokeOpacity={.54 - i * .085} strokeWidth={i === 0 ? 1.5 : 1} />)}
  </svg>;
}

const wrap = (n: number, count: number) => (n + count) % count;
type Switch = { index: number; direction: number };
type Gesture = { id: number; x: number; y: number };

export function ProductStory({ lines, heading, versions, verify }: Props) {
  const choices = useMemo(() => lines.flatMap(line => line.items.map(item => ({ line, item }))), [lines]);
  const [current, setCurrent] = useState(0);
  const [target, setTarget] = useState<Switch>({ index: 0, direction: 1 });
  const [decoded, setDecoded] = useState<Switch | null>(null);
  const turntable = useRef<HTMLDivElement>(null);
  const nextFace = useRef<HTMLImageElement>(null);
  const [message, setMessage] = useState("");
  const [originals, setOriginals] = useState<ReadonlySet<string>>(() => new Set());
  const [ready, setReady] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const { item, line } = choices[current];
  const [ground, ink] = palette(item.id);
  const moving = current !== target.index;
  const leaving = moving && decoded === target;
  const incoming = choices[target.index];
  const displayedSrc = gallerySource(item.src, originals);
  const pendingSrc = gallerySource(incoming.item.src, originals);
  const [nextGround, nextInk] = palette(incoming.item.id);
  const stage = useStoryBridge(line.key === "bar");

  useEffect(() => {
    const restore = () => {
      const index = choices.findIndex(({ item }) => item.id === history.state?.spncHomeItem);
      if (index >= 0) {
        setCurrent(index);
        setTarget({ index, direction: 1 });
      }
      setReady(true);
    };
    restore();
    window.addEventListener("pageshow", restore);
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("popstate", restore);
    };
  }, [choices]);

  // Start the adjacent pair as the visitor approaches the cloud scene.
  // A slow or metered connection downloads only the chosen photograph.
  useEffect(() => {
    const root = stage.current;
    if (!root || !ready || !window.IntersectionObserver) return;
    const device = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || document.hidden || !allowLookahead(device.connection, device.deviceMemory)) return;
      const direction = target.direction;
      const targetIndex = target.index;
      // Low-priority speculative fetches never change the selected pack.
      for (const offset of [direction, -direction]) {
        const { item: neighbour } = choices[wrap(targetIndex + offset, choices.length)];
        if (neighbour.id !== item.id) galleryImage(gallerySource(neighbour.src, originals), "low");
      }
    }, { rootMargin: "0px 0px 1800px 0px" });
    observer.observe(root);
    return () => observer.disconnect();
  }, [stage, choices, target, ready, item.id, originals]);

  // Keep the previous photo, title and link together until the new image is ready.
  // A quick reversal invalidates the old callback, including its pending midpoint.
  useEffect(() => {
    if (!moving) return;
    setMessage("");
    const next = choices[target.index].item;
    // Wait for the actual incoming DOM face. A detached prefetch completing
    // alone does not guarantee that WebKit has drawn a newly mounted image.
    const image = nextFace.current;
    if (!image) return;
    let live = true;
    const prepared = galleryImage(pendingSrc, "high");
    const fail = () => {
      if (!live) return;
      live = false;
      forgetGalleryImage(pendingSrc, prepared);
      // Never advance the title, guide or URL until the exact photo has
      // decoded. An unavailable rendition gets one try at its catalog source.
      if (pendingSrc !== next.src) {
        setOriginals(previous => new Set(previous).add(next.src));
        return;
      }
      setTarget({ index: current, direction: target.direction });
      setMessage("这张包装图暂时无法加载，请重试或进入 ON 商品专区。");
    };
    const timeout = window.setTimeout(fail, pendingSrc === next.src ? 8000 : 4500);
    image.decode().then(() => {
      if (!live) return;
      window.clearTimeout(timeout);
      setDecoded(target);
    }).catch(fail);
    return () => {
      live = false;
      window.clearTimeout(timeout);
    };
  }, [current, choices, target, moving, pendingSrc]);

  // Fizzi Carousel rotates its can, tints the set and switches the product at
  // the midpoint. Here two verified fronts orbit a shared vertical axis. The
  // second one is already facing the viewer before the first one is removed.
  useLayoutEffect(() => {
    const node = turntable.current;
    if (!leaving || !node) return;
    const commitSelection = () => {
      setCurrent(target.index);
      setDecoded(null);
      try {
        history.replaceState({ ...history.state, spncHomeItem: incoming.item.id }, "");
      } catch {
        // A restricted history API must not block the user's selection.
      }
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      commitSelection();
      return;
    }
    const tl = gsap.timeline();
    tl.fromTo(node, { "--spin": 0 }, { "--spin": 1, duration: .365, ease: "power2.inOut" }, 0)
      .call(commitSelection);
    return () => {
      tl.kill();
      node.style.removeProperty("--spin");
    };
  }, [leaving, incoming, target]);

  const step = (direction: number) => {
    setTarget(previous => ({ index: wrap(previous.index + direction, choices.length), direction }));
  };

  const choose = (candidate: HomeItem) => {
    const index = choices.findIndex(({ item }) => item.id === candidate.id);
    if (index >= 0) setTarget({ index, direction: index >= current ? 1 : -1 });
  };

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("a,button")) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    gesture.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 32 && Math.abs(dx) > 1.25 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  }

  return <div ref={stage} className={styles.flow}>
    <section id="on-flavors" className={styles.picker} aria-labelledby="on-gallery-title"
      data-story-chapter="4" data-line={line.key} data-variant={item.id} data-ready={ready}
      data-leaving={leaving} data-busy={moving} aria-roledescription="商品轮播"
      style={{ "--ground": leaving ? nextGround : ground, "--accent": ink, "--ripple": leaving ? nextInk : ink,
        "--direction": target.direction } as CSSProperties}
      onKeyDown={event => {
        if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      {heading}
      <div className={styles.lines} role="group" aria-label="选择产品系列">
        {lines.map(series => <button key={series.key} type="button" disabled={!ready} data-line-choice={series.key}
          aria-pressed={line.key === series.key} onClick={() => choose(line.key === series.key ? item : series.items[0])}>
          {series.shortName}
        </button>)}
      </div>
      <div className={styles.stage} data-bridge-stage="" onPointerDown={startDrag} onPointerUp={endDrag}
        onPointerCancel={() => { gesture.current = null; }} onLostPointerCapture={() => { gesture.current = null; }}>
        <Ripples />
        <span className={styles.word} aria-hidden="true" key={line.key}>{lettering[line.key]}</span>
        <div className={styles.actor} ref={turntable} data-pack-source="">
          <div className={styles.turn} key={item.id} data-line={line.key} data-variant={item.id} data-white={item.white}>
            <Image className={styles.pack} src={displayedSrc} width={item.width} height={item.height}
              alt={`${line.name} ${item.size} ${item.flavor}正面`} draggable={false} unoptimized
              crossOrigin="anonymous" loading="eager" priority={current === 0} fetchPriority="high"
              onError={() => {
                if (displayedSrc !== item.src) setOriginals(previous => new Set(previous).add(item.src));
                else setMessage("包装图加载失败，可在商品详情中查看。");
              }} />
          </div>
          {/* Preserve this exact node when the preview becomes the selected face. */}
          {moving && <div className={styles.preview} key={incoming.item.id} aria-hidden="true" data-line={incoming.line.key}
            data-variant={incoming.item.id} data-white={incoming.item.white}>
            <Image ref={nextFace} className={styles.pack} src={pendingSrc} width={incoming.item.width} height={incoming.item.height}
              alt="" draggable={false} unoptimized crossOrigin="anonymous" loading="eager" fetchPriority="high" />
          </div>}
        </div>
        <button className={styles.back} disabled={!ready} type="button" aria-label="上一款" onClick={() => step(-1)}><Arrow previous /></button>
        <button className={styles.next} disabled={!ready} type="button" aria-label="下一款" onClick={() => step(1)}><Arrow /></button>
      </div>
      <div className={styles.detail} data-bridge-detail="">
        <div aria-live="polite" aria-atomic="true">
          <div className={styles.name} key={item.id}>
            <p>{line.version} · {line.name.replace("（中国制造）", "").replace(/^国产/, "")} · {item.size}</p>
            <h3>{item.flavor}</h3>
          </div>
        </div>
        <div className={styles.swatches} role="group" aria-label="选择口味">
          {line.items.length > 1 ? line.items.map(flavor => <button type="button" key={flavor.id}
            aria-label={flavor.flavor} title={flavor.flavor} aria-pressed={item.id === flavor.id} disabled={!ready}
            onClick={() => choose(flavor)}>
            <span style={{ backgroundColor: palette(flavor.id)[1] }} />
          </button>) : <span className={styles.count}>{String(current + 1).padStart(2, "0")} / {choices.length}</span>}
        </div>
        <div className={styles.actions}>
          {moving ? <span role="link" aria-disabled="true" aria-busy="true">切换中 <Arrow /></span> :
            line.key === "bar" ? <a href={item.href} aria-label={`查看这一款 · ${line.shortName} ${item.flavor} ${item.size}`}>查看这一款 <Arrow /></a> :
            <Link href={item.href} prefetch={false} aria-label={`查看这一款 · ${line.shortName} ${item.flavor} ${item.size}`}>查看这一款 <Arrow /></Link>}
          <Link href="/on">全部 ON 商品</Link>
        </div>
        <p role="status" className={styles.message}>{message}</p>
      </div>
      <noscript><nav aria-label="按系列浏览" className={styles.noScript}>
        {lines.map(series => <Link key={series.key} href={`/products/${series.slug}`}>{series.shortName}</Link>)}
      </nav></noscript>
    </section>
    <BuyingGuide moving={moving} line={line} item={item.src === displayedSrc ? item : { ...item, src: displayedSrc }}
      versions={versions} verify={verify} />
  </div>;
}
