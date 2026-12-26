"use client";

import { useEffect, useRef } from "react";

function ease(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Visible width / photographic frame height, accounting for alpha margins.
// The label remains entirely visible even where the buyer can still change flavour.
const packWidths: Record<string, number> = {
  whey: .57, isolate: .66, hydro: .63, pre: .72, creatine: .77,
};

// A single photograph travels between its two measured slots. The controls
// move aside but remain at their natural tap size. Reverse scroll retraces the arc.
export function useStoryBridge(isBar: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = stage.current;
    if (!root || !window.ResizeObserver) return;
    const pick = root.querySelector<HTMLElement>("#on-flavors");
    const guide = root.querySelector<HTMLElement>('[data-story-chapter="5"]');
    const source = root.querySelector<HTMLElement>("[data-pack-source]");
    const dock = root.querySelector<HTMLElement>("[data-pack-dock]");
    const rail = root.querySelector<HTMLElement>("[data-story-rail]");
    const from = root.querySelector<HTMLElement>("[data-bridge-stage]");
    const detail = root.querySelector<HTMLElement>("[data-bridge-detail]");
    if (!pick || !guide || !source || !dock || !rail || !from || !detail) return;
    const title = detail.querySelector<HTMLElement>("[aria-live]");
    const arrows = from.querySelectorAll("button");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 511px)");
    const stacked = window.matchMedia("(max-width: 800px)");
    let last = NaN, header = 0, height = 0, dy = 0, ratio = 1, width = 0;
    let lane = 0, gap = 0, passScale = 1, titleScale = 1, lift = 0, railHeight = 0;

    const move = () => {
      if (!height) return;
      const top = pick.getBoundingClientRect().top;
      const p = Math.max(-1, Math.min(1, (header - top) / height));
      if (last === p) return;
      last = p;
      const mobile = stacked.matches;
      const arrival = ease((p + .82) / .72);
      const enter = ease((p + .72) / .65);
      const cross = ease((p - .08) / .85);
      const clear = ease((p - .035) / .21);
      const slide = ease((p - .075) / .225);
      const dockIn = ease((p - .57) / .38);
      const pass = clear * (1 - dockIn);
      const x = lane * slide * (1 - dockIn) + (mobile ? 0 : Math.min(width * .24, 313) * dockIn);
      const y = (1 - enter) * -36 + cross * dy;
      const scale = (1 - .34 * (1 - enter)) * (1 + (passScale - 1) * clear + (ratio - passScale) * dockIn);
      const bank = mobile && isBar ? -54 : 7;
      const angle = -16 * (1 - enter) + bank * pass - (mobile ? 6 : 10) * dockIn;
      const liftCopy = ease((p - .31) / .21);
      // Clear the ring before passing the text. The name, actions and swatches
      // form one left-aligned group during the pass, keeping links clickable.
      const yieldSpace = ease((p - .04) / .22);
      const copyY = mobile ? 15 * yieldSpace - 62 * liftCopy : -24 * liftCopy;
      detail.style.translate = `${-gap * yieldSpace}px ${copyY}px`;
      if (title) title.style.scale = String(1 - (1 - titleScale) * yieldSpace);
      arrows.forEach(arrow => { arrow.style.translate = `0 ${-lift * clear}px`; });
      // The package is still beside the picker on narrow screens. Bring
      // version guidance into this space before the package docks above it.
      const readAhead = mobile ? Math.min(railHeight, (1 - p) * height * .69) : 0;
      guide.style.setProperty("--read-ahead", readAhead.toFixed(2) + "px");
      root.dataset.bridge = p >= 1 ? "docked" : "flying";
      pick.style.setProperty("--arrival", String(1 - arrival));
      pick.style.setProperty("--approach", String(1 - enter));
      source.style.transform = `translate3d(${x}px,${y}px,0) rotate(${angle}deg) scale(${scale})`;
    };

    const reset = () => {
      height = 0;
      delete root.dataset.bridge;
      source.style.removeProperty("transform");
      pick.style.removeProperty("--arrival");
      pick.style.removeProperty("--approach");
      guide.style.removeProperty("--read-ahead");
      detail.style.removeProperty("translate");
      title?.style.removeProperty("scale");
      arrows.forEach(arrow => arrow.style.removeProperty("translate"));
    };
    const measure = () => {
      if (!motion.matches || !dock.offsetHeight || !source.offsetHeight) {
        reset();
        return;
      }
      header = parseFloat(getComputedStyle(pick).scrollMarginTop) || 0;
      height = pick.offsetHeight;
      width = pick.offsetWidth;
      railHeight = rail.offsetHeight;
      dy = guide.offsetTop - pick.offsetTop + railHeight / 2 - from.offsetTop - from.offsetHeight / 2;
      const packWidth = source.querySelector("img")?.offsetWidth || 1;
      ratio = isBar
        ? (dock.querySelector("img")?.offsetWidth || 1) / packWidth
        : dock.offsetHeight / source.offsetHeight;
      if (stacked.matches) {
        // Measure actual text and control widths, not the full-width flex row.
        // An unusually long translated label must never push the buttons offscreen.
        title?.style.removeProperty("scale");
        const text = document.createRange();
        const widest = Math.max(1, ...Array.from(detail.querySelectorAll("[aria-live] p, h3"), node => {
          text.selectNodeContents(node);
          return text.getBoundingClientRect().width;
        }));
        const controls = detail.querySelector<HTMLElement>('a[href="/on"]')?.parentElement;
        const buttons = controls ? Array.from(controls.children) as HTMLElement[] : [];
        const controlWidth = buttons.reduce((sum, button) => sum + button.offsetWidth, 0)
          + (controls ? parseFloat(getComputedStyle(controls).columnGap) || 0 : 0);
        titleScale = Math.max(.86, Math.min(1, Math.max(controlWidth, width * .59) / widest));
        const copyWidth = Math.max(controlWidth, widest * titleScale);
        gap = Math.max(0, Math.min(width * .18, (width - copyWidth) / 2 - 10));
        const freeWidth = width / 2 + gap - copyWidth / 2;
        const profile = isBar ? packWidth * .75 : source.offsetHeight * ((packWidths[pick.dataset.line || ""] ?? .77) + .09);
        passScale = Math.max(.36, Math.min(.72, (freeWidth - 16) / profile));
        lane = Math.min(width * .36, width / 2 - profile * passScale / 2 - 7);
        lift = from.offsetHeight * .27;
      } else {
        gap = Math.min(72, width * .078);
        lane = Math.min(366, width * .28);
        passScale = isBar ? .59 : .73;
        titleScale = 1;
        lift = from.offsetHeight * .23;
      }
      last = NaN;
      move();
    };
    measure();
    // The turntable and dock share a single CSS phase. Keep it through a
    // flavour selection, and pause both when the product leaves the view.
    let inView = false;
    const connection = (navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean };
    }).connection;
    const wake = () => {
      root.dataset.floating = String(inView && !document.hidden && !connection?.saveData);
    };
    const visibility = window.IntersectionObserver ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      wake();
    }) : null;
    visibility?.observe(root);
    document.addEventListener("visibilitychange", wake);
    connection?.addEventListener?.("change", wake);
    const observer = new ResizeObserver(measure);
    for (const node of [pick, source, dock, rail, detail]) observer.observe(node);
    const selection = new MutationObserver(measure);
    selection.observe(pick, { attributes: true, attributeFilter: ["data-variant"] });
    window.addEventListener("scroll", move, { passive: true });
    window.addEventListener("pageshow", measure);
    motion.addEventListener("change", measure);
    stacked.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      visibility?.disconnect();
      document.removeEventListener("visibilitychange", wake);
      connection?.removeEventListener?.("change", wake);
      delete root.dataset.floating;
      selection.disconnect();
      window.removeEventListener("scroll", move);
      window.removeEventListener("pageshow", measure);
      motion.removeEventListener("change", measure);
      stacked.removeEventListener("change", measure);
      reset();
    };
  }, [isBar]);
  return stage;
}
