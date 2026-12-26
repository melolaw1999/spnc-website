// Scroll distances are in CSS pixels. Browser scrolling, focus and anchors
// stay native. Only the shared 3D/copy presentation interpolates a wheel step.
export class StoryTravel {
  position = 0;
  target = 0;
  private remaining = 0;
  private quiet = Infinity;
  private brake = 0;
  private pivot = 0;
  private fastTouch = false;
  private lastPaintMs: number | undefined;

  reset(distance: number) {
    this.position = this.target = distance;
    this.remaining = 0;
    this.quiet = Infinity;
    this.brake = 0;
    this.fastTouch = false;
    this.lastPaintMs = undefined;
  }

  advance(distance: number, seconds: number, span: number, direct: boolean, paintMs?: number) {
    const step = distance - this.target;
    // Restoring an anchor or resuming an inactive tab is not a new gesture.
    if (seconds > .25 || Math.abs(step) > span * .96) {
      this.reset(distance);
      return distance;
    }
    // A busy callback may start late even when the display ticks steadily.
    // Drive easing with the browser's frame timestamp, not that scheduling
    // jitter. Repeated/quantised stamps use the renderer clock instead.
    const gap = paintMs !== undefined && this.lastPaintMs !== undefined ? paintMs - this.lastPaintMs : NaN;
    this.lastPaintMs = gap <= 0 ? undefined : paintMs;
    const dt = Math.min(.04, Math.max(0, gap > 0 && gap < 80 ? gap / 1000 : seconds));
    this.quiet += dt;
    if (step !== 0) {
      // A single coarse wheel notch needs intermediate poses. Trackpads and
      // fingers already send a stream of small deltas, so shorten the tail.
      const streaming = this.quiet < .075;
      const reversing = step * (this.target - this.position) < 0;
      const ahead = Math.abs(distance - this.position) / span;
      // Only continued, large finger deltas get extra travel. A lone
      // jump (including the first frame of a reversal) stays bounded.
      this.fastTouch = direct && streaming && !reversing && Math.abs(step) > span * .065 && ahead > .175;
      const follow = (.145 + Math.min(.23, Math.abs(step) * .004)) / Math.max(1, 4 * ahead);
      const large = Math.min(1, Math.max(0, (Math.abs(step) / span - .12) / .21));
      const notch = .48 + Math.min(.14, Math.abs(step) * .0013);
      if (direct) this.remaining = .095;
      else if (reversing || streaming) this.remaining = Math.max(.10, follow);
      else this.remaining = notch + (.32 - notch) * large;
      // A quick correction can still leave the document ahead of the
      // displayed pose. Brake the pending motion instead of accelerating
      // in the wrong direction while the user turns back.
      if (step * (distance - this.position) < 0) {
        this.brake = .06;
        this.pivot = Math.max(0, this.position + Math.sign(step) * Math.min(3, Math.abs(step) * .14));
        this.remaining = direct ? .12 : .32;
      } else this.brake = 0;
      this.target = distance;
      this.quiet = 0;
    }
    if (this.brake > 0) {
      this.position = this.pivot + (this.position - this.pivot) * Math.max(0, 1 - dt / this.brake) ** 2;
      this.brake = Math.max(0, this.brake - dt);
      return this.position;
    }
    if (this.position === this.target) return this.position;

    // Cubic segments integrate to the same endpoint at any refresh rate.
    const remaining = this.remaining;
    const residual = remaining > dt ? (1 - dt / remaining) ** 3 : 0;
    const next = this.target + (this.position - this.target) * residual;
    const direction = Math.sign(next - this.position);
    // Bound the speed of the near turn, not the size of a finger gesture.
    // More pixels are safe per frame once the steep opening arc flattens.
    const radius = span * .19 + Math.min(this.position, span);
    const limit = radius * Math.abs(Math.expm1(direction * (this.fastTouch ? 7.6 : 5.6) * dt));
    if (Math.abs(next - this.position) > limit) {
      this.position += direction * limit;
      this.remaining = Math.max(.06, remaining - dt);
    } else {
      this.position = next;
      this.remaining = Math.max(0, remaining - dt);
    }
    return this.position;
  }
}
