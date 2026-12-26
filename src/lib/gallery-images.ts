import { getImageProps } from "next/image";

// The first whey photograph is shared with the 3D formation. Keep that exact
// URL and all other product assets. Only the three large, alternate 2 lb
// cutouts need a screen-size rendition from the site's existing image service.
const alternateWhey = /^\/assets\/optimized\/products\/on\/domestic\/gold-standard-whey\/selector\/2lb\/(extreme-milk-chocolate|delicious-strawberry|vanilla-ice-cream)\/product-cutout\.webp$/;
export function gallerySource(src: string, originals: ReadonlySet<string>) {
  if (originals.has(src) || !alternateWhey.test(src)) return src;
  return getImageProps({ src, alt: "", width: 540, height: 540 }).props.src;
}

// Gallery photos only. Keep the two nearest choices and the active hand-off
// reachable across a client-side detail visit, never a full catalog of bitmaps.
const recent = new Map<string, HTMLImageElement>();
const maximum = 4;

export function galleryImage(src: string, priority: "high" | "low") {
  const known = recent.get(src);
  if (known) {
    if (priority === "high") known.fetchPriority = priority;
    recent.delete(src);
    recent.set(src, known);
    return known;
  }
  const photo = new window.Image();
  photo.crossOrigin = "anonymous";
  photo.fetchPriority = priority;
  photo.onerror = () => {
    if (recent.get(src) === photo) recent.delete(src);
  };
  recent.set(src, photo);
  if (recent.size > maximum) recent.delete(recent.keys().next().value!);
  photo.src = src;
  return photo;
}

export function forgetGalleryImage(src: string, photo: HTMLImageElement) {
  if (recent.get(src) === photo) recent.delete(src);
}

export function allowLookahead(connection?: { saveData?: boolean; effectiveType?: string }, memory?: number) {
  return !connection?.saveData && (memory ?? 8) > 2 && !["slow-2g", "2g"].includes(connection?.effectiveType ?? "");
}
