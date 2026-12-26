// A full navigation can make the picker interactive long before pageshow.
// Replaying the old history entry then would cancel a click or an image decode.
export function watchGalleryHistory(
  choices: readonly { item: { id: string } }[],
  committed: { readonly current: number },
  select: (index: number) => void,
) {
  const restore = () => {
    const id: unknown = window.history.state?.spncHomeItem;
    if (typeof id !== "string" || choices[committed.current]?.item.id === id) return;
    const index = choices.findIndex(({ item }) => item.id === id);
    if (index >= 0) select(index);
  };
  const resume = (event: PageTransitionEvent) => {
    if (event.persisted) restore();
  };
  restore();
  window.addEventListener("pageshow", resume);
  window.addEventListener("popstate", restore);
  return () => {
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("popstate", restore);
  };
}
