// 以章节自身的可滚动距离归一化；动态地址栏不参与画框高度。
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (n: number) => { const t = clamp01(n); return t * t * (3 - 2 * t); };
export function sectionProgress(top: number, height: number, frame: number, header: number) {
  return clamp01((header - top) / Math.max(1, height - frame));
}
export function ovodanPose(progress: number, secondary = false, flavorBlend = 0) {
  const sweep = smooth((progress - .03) / .52);
  const settle = smooth((progress - .47) / .28);
  const lift = Math.sin(Math.PI * sweep);

  // Both bottles stay half an orbit apart, including during a flavor change.
  const angle = 1.12 - 2.18 * sweep + .21 * settle
    + Math.PI * (clamp01(flavorBlend) + Number(secondary));
  const side = Math.sin(angle);
  const depth = Math.cos(angle);
  const front = (depth + 1) / 2;
  const scale = .80 + .24 * front;

  return {
    x: 1.27 * side,
    y: -1.56 + 1.58 * scale + lift * (.10 + .46 * (1 - front)),
    z: 1.02 * depth,
    tilt: side * (.21 - .14 * settle) - .11 * depth * lift,
    yaw: .15 * side + depth * (.97 * (1 - sweep) - .42 * lift + .09 * settle),
    scale,
  };
}
