const turn = 2 * Math.PI;
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// The source rig choreographs the supporting products. The two full tubs
// need their own optics: the original group has already completed its turn
// before the five products have come together. Coordinates use a z=5 camera.
export function storyDepth(intro: number, choice: number, stacked: boolean, tight = 0) {
  const lift = 1 - (1 - intro) ** (19 - 4 * tight);
  const push = lift * (1 - smooth((intro - .29) / .71));
  const near = Math.sin(Math.PI * smooth((choice - .36) / .64));
  const tilt = Math.sin(turn * choice);
  const retreat = (1 - (1 - intro) ** 10) * (1 - smooth((intro - .47) / .44));
  const turnIn = .36 * intro + .64 * (1 - (1 - intro) ** 4.5);
  const sweep = Math.sin(Math.PI * smooth((intro - .44) / .425));
  const outer = 1 - smooth((intro - .24) / .25);
  const approach = stacked ? 1.38 - .44 * tight * outer : 1.50 - (.08 + .55 * tight) * outer;
  // One continuous revolution as the supporting packs peel away. Keep
  // the front readable during assembly. Match the incoming .36 tangent
  // and leave at .22, the start of the longer .55 / 2.52 cloud track.
  const face = turn * (.36 * choice - .07 * choice ** 2 + .71 * smooth((choice - .32) / .62));
  return {
    yaw: turnIn * turn + face,
    pitch: -.15 * push + .105 * Math.sin(Math.PI * choice),
    bank: -(stacked ? .18 : .25) * push + .07 * tilt,
    nearZ: approach * push + (.68 - .26 * tight) * near,
    nearX: stacked ? -.078 * push - .026 * sweep : -.002 * push - .145 * sweep,
    nearY: (stacked ? -.053 + .074 * tight * outer : -.104) * push - .016 * near,
    farZ: -2.08 * retreat,
    farX: (-.09 + (stacked ? .025 * tight : 0)) * retreat,
    farY: (stacked ? .144 - .045 * tight : .155) * retreat,
    // Keep one name readable as the lead turns its back. The far tub banks
    // toward the viewer, then turns out only as the lead comes round.
    farYaw: .55 * lift - .56 * smooth((intro - .12) / .41) - 2.58 * smooth((intro - .53) / .38),
    farBank: .26 * retreat,
  };
}

// The main tub is a surface of revolution (OnGoldTub, origin offset .0655).
// Project its support onto the camera and text boundaries. The rim
// and rolled base can approach a plane before the centre reaches it.
// This keeps natural drift inside the stage without pinning exiting packs.
function support(edge: number, side: number, axisZ: number) {
  const slope = edge / 5;
  const axial = side + slope * axisZ;
  const norm2 = 1 + slope * slope;
  const radial = Math.sqrt(Math.max(0, norm2 - axial * axial));
  return .0655 * axial + Math.max(
    .85 * radial - 1.29 * axial + .18 * Math.sqrt(norm2),
    1.034 * radial + .77 * axial,
    .85 * radial + .925 * axial,
    .74 * radial + 1.06 * axial,
    .668 * radial + 1.34 * axial,
  );
}

function softMin(value: number, limit: number, soft = .022) {
  // A tangent join avoids a visible stop as the silhouette grazes a margin.
  const delta = value - limit;
  if (delta <= -soft) return value;
  if (delta >= soft) return limit;
  return value - (delta + soft) ** 2 / (4 * soft);
}

export function frameTub(position: { x: number; y: number; z: number }, scale: number,
  pitch: number, bank: number, width: number, height: number, heading = 0, actions = 1) {
  const { x, y, z } = position;
  const margin = Math.min(width * .032, height * .026);
  const right = width / 2 - margin;
  const top = height * (.5 - heading) - margin;
  const bottom = height * (actions - .5) - margin;
  // ZXY rotation leaves the symmetry axis independent of label yaw.
  const axisZ = Math.sin(pitch), upright = Math.cos(pitch);
  const axisY = Math.cos(bank) * upright;
  const cap = support(top, axisY, axisZ);
  const base = support(bottom, -axisY, axisZ);
  const distance = 1 - z / 5;
  // Preserve camera travel. Only reduce size if no centre can clear
  // both the last line of type and the active shopping control.
  const fitted = softMin(scale, (top + bottom) * distance / (cap + base), .009);
  const maxY = top * distance - fitted * cap;
  const minY = fitted * base - bottom * distance;
  const ease = Math.max(0, Math.min(.022, (maxY - minY) * .5));
  return {
    x: softMin(x, right * distance - fitted * support(right, -Math.sin(bank) * upright, axisZ)),
    y: -softMin(-softMin(y, maxY, ease), -minY, ease),
    scale: fitted,
  };
}
