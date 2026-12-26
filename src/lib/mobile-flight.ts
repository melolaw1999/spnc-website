// One actor from the selection panel to SkyDive. Scroll sets the absolute
// flight path. A separate clock keeps the reveal alive after the swipe ends.
function ease(value: number) {
  const t = Math.max(0, Math.min(1, value || 0));
  return t * t * (3 - 2 * t);
}

const turn = 2 * Math.PI;
export const skyStart = .70;

export function flightPose(p: number, seconds = 0) {
  const fly = ease((p - .06) / .87);
  const tuck = Math.sin(Math.PI * fly);
  const dive = -Math.sin(turn * fly);
  const settle = ease((p - .48) / (skyStart - .48));
  // Bring the elapsed angle back by the shortest route on a reverse swipe.
  const spin = seconds * turn / 1.7;
  const phase = Math.atan2(Math.sin(spin), Math.cos(spin));
  const sway = seconds * turn / 3.4;
  return {
    x: .063 * dive,
    y: .063 * dive - .023 * settle * Math.sin(seconds * .75),
    scale: 1 - .26 * tuck,
    roll: .18 + .32 * fly + .14 * tuck + .055 * settle * Math.sin(sway),
    yaw: turn * fly + phase * settle,
    pitch: .05 + .17 * tuck + .14 * settle * Math.sin(sway),
  };
}

// Preserve the opening's clear headline. The same right-hand actor banks
// inward, flies behind the first cloud and comes forward under “突破”.
export function wideOpening(intro: number, flight: number, seconds = 0, framing = 1) {
  const depart = ease(intro / .50);
  const settle = ease((intro - .34) / .66);
  const center = ease((flight - .12) / .56);
  const through = Math.sin(Math.PI * center);
  const pose = flightPose(flight, seconds);
  const fit = Math.max(.6, framing);
  return [
    {
      x: -1.5 - .66 * depart, y: .74 * depart, z: -.75 * depart,
      pitch: 0, yaw: -.37 * depart, roll: -.44 - .41 * depart,
      scale: .39 * (1 - depart),
    },
    {
      x: (1.5 - .49 * settle) * (1 - center) + pose.x * 2,
      y: -.12 * settle * (1 - center) + (.22 * through - .13 * center - pose.y * 2) / fit,
      z: .45 * settle * (1 - center) - .55 * through,
      pitch: pose.pitch * settle,
      yaw: .33 * Math.sin(Math.PI * ease(intro)) + pose.yaw,
      roll: .44 - .26 * settle + pose.roll - .18,
      scale: ((.39 + .045 * settle) * (1 - center) + .428 * center / fit) * pose.scale,
    },
  ];
}

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function flightLayout(frame: Box, slot: Box, worldHeight: number) {
  const unit = worldHeight / frame.height;
  const width = slot.width * unit, height = slot.height * unit;
  return {
    x: (slot.left - frame.left + (slot.width - frame.width) / 2) * unit,
    y: (frame.top - slot.top + (frame.height - slot.height) / 2) * unit,
    width, height,
    fit: Math.min(width / 3.7, height / 3.95),
  };
}

// Two staggered 75° banks from the original SkyDive. The front cloud crosses
// the label at mid-swipe. Both banks keep travelling at the final anchor.
// Wrap only outside the camera frustum, never when a cloud covers the tub.
export function bankDistance(p: number, seconds: number, bank: number) {
  const drift = seconds * 5;
  const offset = drift - 30 * Math.round(drift / 30);
  const shift = 11 * (.5 - ease(p)) - offset * ease((p - .55) / (skyStart - .55));
  const along = shift + bank * 15;
  return along - 30 * Math.round(along / 30);
}

// A bounded gust moves the side banks after the centre crossing. In this
// shorter pass there is no offscreen loop seam to multiply by a partial
// easing factor when a viewer waits, then reverses direction.
export function storyBankDistance(p: number, seconds: number, bank: number) {
  const crossing = 11 * (.5 - ease(p));
  const drift = .86 * Math.sin(seconds * 1.64) * ease((p - .52) / .20);
  return crossing - drift + bank * 15;
}

// Homepage chapter three enters from the formation and leaves the label
// facing forward. The travelling barrel keeps one continuous transform.
export const storySpinEnd = .78;

// Separate the absolute path from the autonomous spin. Inertia must never
// smooth across the modulo seam of a complete revolution.
export function storyFlightArc(p: number) {
  return turn * (.55 * p * (1 - p) ** 2 + ease(p));
}

export function storyFlightPose(p: number, seconds: number) {
  const land = ease((p - .81) / .19);
  const flight = flightPose(p);
  // Pick equivalent angles on either side of the free-spinning interval.
  // Returning to the shortest angle at both ends can make the tub advance
  // while the wheel moves back. Near the front the base curve already has
  // enough rotation to absorb a small correction without an extra turn.
  const phase = (seconds % 1.7) * turn / 1.7;
  const entry = phase > turn - .32 ? phase - turn : phase;
  const exit = phase > .16 ? phase - turn : phase;
  const finish = ease((p - storySpinEnd) / .19);
  const spin = p < .19 ? entry * ease(p / .19) : p > storySpinEnd ? exit * (1 - finish) : phase;
  return {
    ...flight,
    // Retain the landing and the full revolution, with a non-zero tangent
    // where the formation hands the barrel to the first cloud.
    yaw: storyFlightArc(p) + spin,
    pitch: flight.pitch * (1 - land),
    roll: flight.roll * (1 - land),
    z: -.42 * Math.sin(Math.PI * ease(p)),
    land,
  };
}
