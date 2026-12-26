// Both the HTML poster and the WebGL model follow the same scroll position.
// No accumulated deltas: a reverse swipe, anchor jump or restored page is exact.
function ease(value: number) {
  const t = Math.max(0, Math.min(1, value || 0));
  return t * t * (3 - 2 * t);
}

export function flightPose(p: number) {
  const t = ease(p);
  const arc = 4 * t * (1 - t);
  return {
    // Offsets are fractions of the product slot, with screen Y pointing down.
    x: .11 * arc * (2 * t - 1),
    y: -.03 * arc,
    scale: 1 - .11 * arc,
    // Radians in model space. Roll is counterclockwise when facing the label.
    roll: .18 + .17 * t + .15 * arc,
    yaw: -.38 * arc,
    pitch: .05 + .08 * arc,
  };
}

// Keep the wide hero's centre line free until the headline has passed.
// The right-hand product stays on screen through all three chapters.
export function wideOpening(intro: number, flight: number) {
  const depart = ease(intro / .50);
  const settle = ease((intro - .34) / .66);
  const pose = flightPose(flight);
  return [
    {
      x: -1.5 - .66 * depart, y: .74 * depart, z: -.75 * depart,
      pitch: 0, yaw: -.37 * depart, roll: -.44 - .41 * depart,
      scale: .39 * (1 - depart),
    },
    {
      x: 1.5 - .49 * settle + pose.x * 1.8,
      y: -.12 * settle - pose.y * 2, z: .45 * settle,
      pitch: pose.pitch * settle,
      yaw: .33 * Math.sin(Math.PI * ease(intro)) + pose.yaw,
      roll: .44 - .26 * settle + pose.roll - .18,
      scale: (.39 + .045 * settle) * pose.scale,
    },
  ];
}

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

// The camera frames the entire sticky chapter. Keep the earlier single-tub
// framing inside its measured grid cell, clear of the title and CTA.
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

// The far banks drift slowly. The nearer pair climbs faster and parts to
// either side. Only one thin wisp crosses in front, low across the base.
export function flightClouds(p: number) {
  const t = ease(p);
  const bank = ease((p - .04) / .3) * ease((.98 - p) / .31);
  const pass = ease((p - .18) / .65);
  return [
    { x: -.29 - .16 * t, y: .29 - .68 * t, z: -2.2, width: 1.48, height: 1.04, roll: -.12, opacity: .86 * bank },
    { x: .49 - .19 * t, y: .19 - .71 * t, z: -1.8, width: 1.38, height: .96, roll: .13, opacity: .9 * bank },
    { x: -.26 - .32 * t, y: .75 - 1.26 * t, z: -1.3, width: 1.6, height: 1.09, roll: -.24, opacity: .95 * bank },
    { x: .24 + .31 * t, y: .84 - 1.28 * t, z: -1.1, width: 1.68, height: 1.15, roll: .21, opacity: .92 * bank },
    { x: .65 - 1.3 * pass, y: .61 - .58 * pass, z: 1.1, width: 1.16, height: .75, roll: .18,
      opacity: .22 * (4 * pass * (1 - pass)) ** 2 },
  ];
}
