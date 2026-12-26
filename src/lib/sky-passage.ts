// The continuous 75° crossing and two staggered banks adapt Prismic's
// SkyDive/Scene.tsx (course-fizzi-next 84b5775, Apache-2.0). 2026-12-26:
// separate the wind from the travel of the SPNC tub, fit the shorter
// camera and keep the loop seam outside the frustum, including on phones.
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

export const skyPeriod = 6;
const turn = Math.PI * 2;
const span = 30;
const tilt = 75 * Math.PI / 180;

// Add the scroll component BEFORE wrapping. Multiplying a wrapped distance
// by an entrance fade would teleport the entire bank through the viewport.
export function storyBankDistance(progress: number, age: number, bank: number) {
  const track = 6 * (.5 - smooth(progress));
  const distance = track + span * ((1 + bank) / 2 - age / skyPeriod);
  return distance - span * Math.floor(distance / span + .5);
}

export function skyPassage(progress: number, age: number) {
  const opacity = smooth((progress - .026) / .222) * (1 - smooth((progress - .755) / .2));
  const front = storyBankDistance(progress, age, 0);
  const back = storyBankDistance(progress, age, 1);
  // 5 units/s in the source camera. Our 30° and 34° scenes have less
  // vertical space. Keep the period, fit the path to the field of view.
  const k = .7;
  const phase = front * turn / span;
  const across = Math.cos(phase * 2);
  const shade = smooth((across - .60) / .40);
  return {
    opacity,
    ax: k * Math.cos(tilt) * front, ay: -k * Math.sin(tilt) * front,
    bx: k * Math.cos(tilt) * back, by: -k * Math.sin(tilt) * back,
    // The main light moves with the product. Rotate the original softboxes
    // very gently around the plastic shoulder as the nearer cloud passes.
    lamp: 23.2 * opacity,
    azimuth: opacity * (.48 * Math.sin(phase + .42) + .12 * Math.sin(phase * 2)),
    bounce: 1 + opacity * (.16 - .42 * shade),
  };
}

export const cloudPathSlope = Math.cos(tilt) / Math.sin(tilt);
