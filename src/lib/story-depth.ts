const turn = 2 * Math.PI;
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// The source rig choreographs the supporting products. The two full tubs
// need their own optics: the original group has already completed its turn
// before the five products have come together. Coordinates use a z=5 camera.
export function storyDepth(intro: number, choice: number, stacked: boolean, tight = 0) {
  const lift = 1 - (1 - intro) ** 14;
  const push = lift * (1 - smooth((intro - .29) / .71));
  const near = Math.sin(Math.PI * smooth((choice - .36) / .64));
  const tilt = Math.sin(turn * choice);
  const retreat = (1 - (1 - intro) ** 8) * (1 - smooth((intro - .47) / .44));
  const turnIn = .36 * intro + .64 * (1 - (1 - intro) ** 4.5);
  const sweep = Math.sin(Math.PI * smooth((intro - .44) / .425));
  const outer = 1 - smooth((intro - .24) / .25);
  const approach = stacked ? 1.22 - .28 * tight * outer : 1.44 - (.05 + .52 * tight) * outer;
  const face = .315 * tilt + .12 * Math.sin(Math.PI * choice);
  return {
    yaw: turnIn * turn + face,
    pitch: -.15 * push + .105 * Math.sin(Math.PI * choice),
    bank: -.18 * push + .07 * tilt,
    nearZ: approach * push + (.46 - .18 * tight) * near,
    nearX: stacked ? -.07 * push - .026 * sweep : -.007 * push - .145 * sweep,
    nearY: (stacked ? -.042 + .063 * tight * outer : -.104) * push - .016 * near,
    farZ: -1.42 * retreat,
    farX: (stacked ? -.028 : -.043) * retreat,
    farY: (stacked ? .082 : .155) * retreat,
    // Keep one name readable as the lead turns its back. The far tub banks
    // toward the viewer, then turns out only as the lead comes round.
    farYaw: .55 * lift - .56 * smooth((intro - .12) / .41) - 2.58 * smooth((intro - .53) / .38),
    farBank: .26 * retreat,
  };
}
