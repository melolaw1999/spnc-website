// Product motion lives in camera space. Native scrolling, copy and buttons
// have their own exact endpoints. Resolve all angles before wrapping to 2π.
const smooth = (t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};

function residual(last: number, change: number, damping: number, gain: number, max: number) {
  // Another stroke may arrive during the coast. Keep the current angle but
  // stop spending old momentum as soon as the new stroke opposes it.
  if (change * last < 0) return Math.min(max, Math.max(-max, last + change * gain));
  const held = last * damping;
  const room = max - Math.abs(held);
  return held - Math.sign(change) * room * Math.expm1(-Math.abs(change) * gain / max);
}

// Follow at a constant exponential rate while the input continues. Finish
// on a parabola with the same tangent: speed decreases continuously through
// the join and is exactly zero at one second. Do not restart from rest when
// another event arrives midway through that last arc.
const rate = 3.7;
const join = 1 - 2 / rate;
function decay(from: number, to: number, dt: number) {
  if (to <= join || to <= from) return Math.exp(-rate * dt);
  const start = Math.max(from, join);
  return Math.exp(-rate * (start - from)) * ((1 - to) / (1 - start)) ** 2;
}

export class StoryCoast {
  private previousHeading = 0;
  private previousDepth = 0;
  private epoch = -1;
  private elapsed = 0;
  private angle = 0;
  private depth = 0;

  // Keep a bounded fraction of each turn and dolly for the follow-through.
  // A finite smooth taper lets the package reach its exact pose within 1 s.
  follow(heading: number, z: number, dt: number, idle: number, epoch: number, continuous: boolean) {
    if (epoch !== this.epoch || idle >= 1) {
      this.angle = 0;
      this.depth = 0;
    } else {
      const damping = decay(this.elapsed, idle, dt);
      this.angle = residual(this.angle, heading - this.previousHeading, damping, continuous ? .63 : .39, 1.12);
      this.depth = residual(this.depth, z - this.previousDepth, damping, .38, .53);
    }
    this.epoch = epoch;
    this.previousHeading = heading;
    this.previousDepth = z;
    this.elapsed = idle;
    return { angle: this.angle, depth: this.depth };
  }
}

// Maintain one clock through the formation. Offsets are in world units and
// radians. Roll, breathing room and camera depth have different phases so
// the group never moves like a single cut-out, even with a stationary mouse.
export function hoverPose(age: number, index: number, room: number, yawClock = age) {
  const phase = index * 2.39996;
  const drift = age * (1.08 + index * .051) + phase;
  const sway = age * (.79 + index * .025) + phase;
  const strength = room * smooth(age / .82);
  return {
    x: strength * .016 * Math.cos(sway),
    y: strength * .043 * Math.sin(drift),
    z: strength * .092 * Math.sin(sway + .7),
    yaw: strength * .074 * Math.sin(yawClock * (.79 + index * .025) + phase - .35),
    pitch: strength * .055 * Math.cos(drift + .3),
    bank: strength * .045 * Math.sin(drift - 1.08),
  };
}

// The lead floats about a moving heading. Where packaging stays close to
// front-on, a short gesture also excites this slow sway. It runs with the
// ambient clock and cannot change the page, flight path or resting label.
export class HeadingSway {
  private angle = 0;
  private aim = 0;
  private last = 0;
  private start = 0;
  private direction = 0;
  private epoch = -1;
  private idle = Infinity;

  advance(distance: number, dt: number, idle: number, epoch: number) {
    const step = distance - this.last;
    this.last = distance;
    if (this.epoch !== epoch) {
      this.epoch = epoch;
      this.direction = this.angle = this.aim = 0;
    } else if (idle < 1) {
      if (step !== 0) {
        // Start a fresh stroke at the current angle, even halfway through
        // recovery. Cancel the old pull immediately when changing direction.
        if (this.idle > .24 || step * this.direction <= 0) {
          this.start = this.aim = this.angle;
          this.direction = Math.sign(step);
        }
        // A large jump has enough motion of its own. Do not spend the
        // next light stroke's travel on an anchor jump or a page key.
        const magnitude = Math.abs(step);
        const pull = -Math.expm1(-68 * magnitude) * (1 - smooth((magnitude - .075) / .105));
        const end = Math.min(.53, Math.max(-.53, this.start + this.direction * .38));
        this.aim += (end - this.aim) * pull;
      }
      // Angular velocity and position are continuous at the crest.
      const from = Math.max(0, idle - dt);
      const to = from + dt;
      const remaining = ((1 - to) / (1 - from)) ** 2 * (1 + .4 * to) / (1 + .4 * from);
      this.angle = this.aim + (this.angle - this.aim) * remaining;
    } else {
      this.angle = this.aim * (1 - smooth((idle - 1) / 2.8));
    }
    this.idle = idle;
    return this.angle;
  }
}
