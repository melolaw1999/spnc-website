"use client";

import { type ReactNode, useEffect, useRef } from "react";

export function MobileNavigation({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const node = menu.current;
    if (!node) return;
    const dismiss = (event: Event) => {
      if (node.open && event.target instanceof Node && !node.contains(event.target)) node.open = false;
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return <details ref={menu} className="mobile-nav" onKeyDown={(event) => {
    if (event.key === "Escape" && event.currentTarget.open) {
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  }} onClick={(event) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) {
      event.currentTarget.open = false;
    }
  }}>{children}</details>;
}
