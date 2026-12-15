import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const parts = {
  Housing: "Fins dissipate heat. Inspect for obstruction.",
  Stator:
    "Copper windings create the rotating field. Check insulation and temperature.",
  Rotor:
    "Transfers electromagnetic torque. Imbalance can increase vibration at shaft frequency.",
  Shaft: "Transmits torque. Inspect alignment and runout.",
  Bearing: "Supports the shaft. Repeating impulses can indicate race damage.",
  Covers: "Locate the bearing seats. Inspect fit and alignment.",
  Fan: "Moves cooling air. Reduced airflow can cause overheating.",
  Base: "Anchors the assembly. Inspect for looseness.",
  Bolts: "Clamp the covers. Check for loose fasteners.",
  Sensor:
    "Samples acceleration and temperature. Check signal quality and mounting.",
};
export const offsets: Record<string, number[]> = {
  Housing: [0, 0, -1.6],
  Stator: [0, 0, 1],
  Rotor: [0, 0, 3.2],
  Shaft: [0, 0, 5],
  Bearing: [0, 0, 6],
  Covers: [0, 0, 4.8],
  Fan: [0, 0, -3],
  Base: [0, -1, 0],
  Bolts: [0, 0, 6.6],
  Sensor: [0, 1, -1.6],
};
export function assembly() {
  const root = new T.Group(),
    steel = "#bdc5cd",
    dark = "#30363c",
    black = "#101317",
    titan = "#5f6972",
    mint = "#00ffc3",
    copper = "#e1894c",
    tau = 2 * Math.PI;
  const batches = new Map<string, T.BufferGeometry[]>();
  let name = "Housing";
  function add(g: T.BufferGeometry, c: string, x = 0, y = 0, z = 0, a = 0) {
    g.rotateZ(a);
    g.translate(x, y, z);
    const k = name + " " + c;
    if (!batches.has(k)) batches.set(k, []);
    batches.get(k)!.push(g);
  }
  function ring(
    r: number,
    h: number,
    z: number,
    c: string,
    inner = 0.001,
    x = 0,
    y = 0,
    n = 96,
  ) {
    const profile = [
      [inner, -h / 2],
      [r - 0.009, -h / 2],
      [r, -h * 0.38],
      [r, h * 0.38],
      [r - 0.009, h / 2],
      [inner, h / 2],
      [inner, -h / 2],
    ];
    add(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        n,
      ).rotateX(Math.PI / 2),
      c,
      x,
      y,
      z,
    );
  }
  function radial(
    n: number,
    r: number,
    cb: (x: number, y: number, a: number) => void,
  ) {
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n;
      cb(r * Math.cos(a), r * Math.sin(a), a);
    }
  }
  ring(1.05, 2.43, 0, dark, 0.96);
  radial(60, 1.127, (x, y, a) => {
    add(new T.BoxGeometry(0.17, 0.047, 2.32), dark, x, y, 0, a);
    add(
      new T.BoxGeometry(0.012, 0.046, 2.29),
      titan,
      x * 1.076,
      y * 1.076,
      0,
      a,
    );
  });
  for (const d of [-1, 1]) {
    ring(1.215, 0.09, 1.2 * d, titan, 1);
    ring(1.19, 0.068, 1.28 * d, black, 1);
    ring(1.203, 0.042, 1.31 * d, mint, 1.16);
    ring(1.17, 0.055, 1.35 * d, steel, 1);
  }
  name = "Covers";
  ring(1.15, 0.25, 1.5, dark, 0.87);
  ring(1.135, 0.044, 1.64, titan, 0.88);
  ring(1.105, 0.015, 1.67, steel, 1.08);
  ring(0.895, 0.09, 1.6, black, 0.83);
  ring(0.847, 0.02, 1.65, mint, 0.825);
  ring(0.54, 0.18, 1.65, titan, 0.45);
  radial(8, 0.69, (x, y, a) =>
    add(new T.BoxGeometry(0.36, 0.082, 0.11), dark, x, y, 1.58, a),
  );
  name = "Bolts";
  radial(12, 0.99, (x, y) => {
    ring(0.083, 0.025, 1.672, black, 0.001, x, y);
    ring(0.061, 0.055, 1.71, steel, 0.025, x, y, 6);
  });
  name = "Bearing";
  ring(0.463, 0.23, 1.71, steel, 0.394);
  ring(0.292, 0.23, 1.71, steel, 0.214);
  ring(0.395, 0.06, 1.68, black, 0.28);
  radial(16, 0.344, (x, y) =>
    add(new T.SphereGeometry(0.05, 14, 10), steel, x, y, 1.78),
  );
  name = "Shaft";
  ring(0.215, 4.65, 0.645, steel);
  ring(0.235, 0.23, 1.95, titan, 0.21);
  ring(0.203, 0.018, 2.976, titan, 0.055);
  ring(0.056, 0.02, 2.977, black);
  add(new T.BoxGeometry(0.079, 0.04, 0.72), titan, 0, 0.218, 2.52);
  for (let i = 0; i < 6; i++) ring(0.216, 0.006, 2.83 + i * 0.02, dark, 0.21);
  name = "Rotor";
  ring(0.556, 2.28, 0, titan, 0.215);
  radial(30, 0.555, (x, y, a) =>
    add(new T.BoxGeometry(0.027, 0.04, 2.2), steel, x, y, 0, a),
  );
  name = "Stator";
  ring(0.95, 2.25, 0, dark, 0.602);
  radial(32, 0.75, (x, y, a) => {
    for (let i = 0; i < 5; i++)
      add(
        new T.TorusGeometry(0.11 + i * 0.013, 0.012, 7, 24).scale(1, 0.56, 1),
        x > 0 ? copper : "#c37744",
        x,
        y,
        1.304,
        a + Math.PI / 2,
      );
    add(new T.BoxGeometry(0.28, 0.107, 2.52), copper, x, y, 0, a);
  });
  name = "Fan";
  ring(0.34, 0.24, -1.52, steel, 0.21);
  radial(14, 0.7, (x, y, a) =>
    add(
      new T.BoxGeometry(0.75, 0.12, 0.28).rotateX(0.52),
      titan,
      x,
      y,
      -1.52,
      a,
    ),
  );
  ring(1.105, 0.3, -1.53, dark, 1.07);
  name = "Base";
  for (const d of [-1, 1]) {
    add(new T.BoxGeometry(0.52, 0.16, 2.68), dark, d * 0.78, -1.26, 0);
    add(new T.BoxGeometry(0.21, 0.52, 2), dark, d * 0.68, -1.04, 0, d * 0.41);
    for (const z of [-1, 1])
      add(new T.CylinderGeometry(0.1, 0.1, 0.08, 6), steel, d * 0.89, -1.14, z);
  }
  name = "Sensor";
  add(new T.BoxGeometry(0.56, 0.18, 0.8), black, 0, 1.2, -0.36);
  add(new T.BoxGeometry(0.5, 0.052, 0.74), titan, 0, 1.32, -0.36);
  add(new T.BoxGeometry(0.32, 0.02, 0.05), mint, 0, 1.353, -0.14);
  for (const [k, geos] of batches) {
    const [part, color] = k.split(" ");
    let group = root.getObjectByName(part);
    if (!group) {
      group = new T.Group();
      group.name = part;
      root.add(group);
    }
    const mat = new T.MeshStandardMaterial({
      color,
      metalness: 0.82,
      roughness: color === steel ? 0.23 : 0.37,
      emissive: color === mint ? mint : 0,
    });
    const mesh = new T.Mesh(mergeGeometries(geos), mat);
    mesh.userData = { color, lit: color === mint };
    group.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  return root;
}
