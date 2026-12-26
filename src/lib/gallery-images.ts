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
