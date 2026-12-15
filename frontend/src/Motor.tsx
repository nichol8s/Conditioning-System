import { Canvas, useFrame, useThree, ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei/core/OrbitControls";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as T from "three";
import { useState, useMemo, useEffect, useRef } from "react";
import { Maximize, RotateCcw } from "lucide-react";
import { assembly, parts, offsets } from "./machine";
type Options = {
  hero?: boolean;
  rpm?: number;
  mode?: string;
  temp?: number | null;
  scenario?: string;
  rms?: number | null;
  speed?: number;
};
type SceneProps = Options & {
  selected: string;
  select: (s: string) => void;
  amount: number;
  view: string;
  reset: number;
  reduce: boolean;
};
const views: Record<string, [number, number, number]> = {
  Isometric: [1, 0.46, 0.77],
  Front: [0, 0, 1],
  Side: [1, 0, 0],
  Top: [0, 1, 0.001],
};
function Scene({
  hero,
  selected,
  select,
  amount,
  mode,
  temp,
  rpm = 0,
  scenario,
  rms,
  speed = 1,
  view,
  reset,
  reduce,
}: SceneProps) {
  const root = useMemo(assembly, []),
    { gl, scene, camera, size } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const [hover, set] = useState("");
  useEffect(() => {
    const env = new RoomEnvironment(),
      generator = new T.PMREMGenerator(gl);
    let map = generator.fromScene(env, 0.04);
    scene.environment = map.texture;
    scene.environmentIntensity = 0.68;
    const restore = () => {
      const room = new RoomEnvironment(),
        pmrem = new T.PMREMGenerator(gl);
      const next = pmrem.fromScene(room, 0.04);
      room.dispose();
      pmrem.dispose();
      map.dispose();
      map = next;
      scene.environment = map.texture;
    };
    gl.domElement.addEventListener("webglcontextrestored", restore);
    gl.localClippingEnabled = true;
    env.dispose();
    generator.dispose();
    return () => {
      gl.domElement.removeEventListener("webglcontextrestored", restore);
      map.dispose();
      root.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.dispose();
        }
      });
    };
  }, [root, gl, scene]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const target = new T.Vector3(0, 0, 0.44);
    if (view === "Focus" && selected)
      new T.Box3()
        .setFromObject(root.getObjectByName(selected)!)
        .getCenter(target);
    c.target.copy(target);
    camera.position
      .set(...(views[view] || views.Isometric))
      .normalize()
      .multiplyScalar(
        (view === "Focus"
          ? selected === "Bearing"
            ? 1.65
            : 4
          : hero
            ? 8.15
            : 8.5) * Math.max(1, (1.29 * size.height) / size.width),
      )
      .add(target);
    c.update();
  }, [view, reset, size.width, size.height, hero, camera, root]);
  useEffect(() => {
    root.children.forEach((group) => {
      const name = group.name,
        outer = ["Housing", "Covers", "Bolts"].includes(name);
      group.children.forEach((obj) => {
        const m = (obj as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>)
          .material;
        m.wireframe = mode === "Wireframe";
        m.transparent = mode === "Transparent" && outer;
        m.opacity = m.transparent ? 0.19 : 1;
        m.depthWrite = !m.transparent;
        m.clippingPlanes =
          mode === "Cutaway" && outer
            ? [new T.Plane(new T.Vector3(-1, -0.35, 0), 0.2)]
            : [];
        m.color.set(obj.userData.color);
        if (mode === "Thermal" && temp != null)
          m.color.setHSL(
            0.64 * (1 - T.MathUtils.clamp((temp - 20) / 70, 0, 1)),
            0.95,
            0.54,
          );
        m.emissive.set(
          obj.userData.lit
            ? "#00f5bc"
            : selected === name
              ? "#00634f"
              : hover === name
                ? "#164234"
                : scenario === "bearing_fault" && name === "Bearing"
                  ? "#b43e00"
                  : 0,
        );
        m.needsUpdate = true;
      });
    });
  }, [hover, selected, mode, temp, scenario, root]);
  const phase = useRef(0),
    delta = useMemo(() => new T.Vector3(), []);
  useFrame(({ pointer }, dt) => {
    const k = reduce ? 1 : 1 - Math.exp(-7 * dt);
    if (!scenario && !hero) phase.current = 0;
    if (!reduce)
      phase.current +=
        (((Math.min(dt, 0.1) * rpm * Math.PI) / 30) * speed) / 30;
    const angle = phase.current;
    root.scale.setScalar(
      root.scale.x + (1 / (1 + amount * 1.34) - root.scale.x) * k,
    );
    root.position.z = (1 - root.scale.x) * -1.5;
    root.position.y =
      mode === "Vibration" && !reduce
        ? Math.sin(angle) * Math.min(0.13, (rms || 0) * 0.12)
        : 0;
    if (hero && !reduce) {
      root.rotation.y +=
        (-pointer.x * 0.105 +
          Math.min(0.3, scrollY * 0.0006) -
          root.rotation.y) *
        k;
      root.rotation.x += (pointer.y * 0.09 - root.rotation.x) * k;
    }
    root.children.forEach((g) => {
      g.position.lerp(
        delta.fromArray(offsets[g.name]).multiplyScalar(amount),
        k,
      );
      if (
        ["Rotor", "Shaft", "Fan"].includes(g.name) &&
        !(g.name === "Fan" && scenario === "cooling_failure")
      )
        g.rotation.z = angle;
      if (g.name === "Shaft" && scenario === "misalignment")
        g.position.y += 0.035 * Math.sin(angle) * k;
      if (g.name === "Rotor" && scenario === "imbalance")
        g.position.x += 0.04 * Math.cos(angle) * k;
      if (g.name === "Base" && scenario === "looseness")
        g.position.y += 0.03 * Math.sin(angle / 2) * k;
    });
  });
  return (
    <>
      <directionalLight position={[2, 6, 4]} intensity={1.65} />
      <directionalLight position={[-4, 2, -3]} intensity={3} color="#d9efff" />
      <directionalLight
        position={[2, -3, -2]}
        color="#31e9c3"
        intensity={1.5}
      />
      <primitive
        object={root}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          set(e.object.parent!.name);
        }}
        onPointerOut={() => set("")}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta < 5) select(e.object.parent!.name);
        }}
      />
      <OrbitControls
        ref={controls}
        enablePan={!hero}
        enableZoom={!hero}
        minDistance={1}
        maxDistance={32}
        enableDamping={!reduce}
      />
    </>
  );
}
export default function Motor(props: Options) {
  const { hero, temp } = props;
  const [selected, select] = useState(""),
    [amount, explode] = useState(0),
    [mode, show] = useState("Solid"),
    [view, look] = useState("Isometric"),
    [reset, bump] = useState(0),
    [quality, qualitySet] = useState("Auto");
  const box = useRef<HTMLDivElement>(null),
    [active, activate] = useState(true);
  const supported = useMemo(() => {
    if (!window.WebGL2RenderingContext) return false;
    const test = document.createElement("canvas").getContext("webgl2");
    test?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!test;
  }, []);
  const reduce =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([e]) =>
      activate(e.isIntersecting),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const current = props.mode || mode;
  return (
    <div className={"motor " + (hero ? "showpiece" : "lab glass")} ref={box}>
      <div className="stage">
        {supported ? (
          <Canvas
            camera={{ fov: 32 }}
            dpr={
              quality === "Auto"
                ? Math.min(devicePixelRatio, innerWidth < 768 ? 1 : 1.5)
                : quality === "High"
                  ? 2
                  : quality === "Low"
                    ? 0.75
                    : 1
            }
            frameloop={active ? "always" : "never"}
            gl={{ antialias: true, alpha: true }}
          >
            <Scene
              {...props}
              mode={current}
              {...{ selected, select, amount, view, reset, reduce }}
            />
          </Canvas>
        ) : (
          <p>WebGL unavailable. Inspect parts using the list below.</p>
        )}
      </div>
      {hero && (
        <div className="modelID">
          VX–01 &nbsp; / &nbsp; {selected || "Induction motor"}
          {current === "Thermal" ? " · illustrative heat" : ""}
        </div>
      )}
      <div className="tools">
        {supported && (
          <>
            <button
              aria-label="Reset camera"
              onClick={() => {
                look("Isometric");
                bump(reset + 1);
              }}
            >
              <RotateCcw size={16} />
            </button>
            {!hero && (
              <>
                <select
                  aria-label="Camera"
                  value={view}
                  onChange={(e) => look(e.target.value)}
                >
                  {Object.keys(views).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                  {view === "Focus" && <option>Focus</option>}
                </select>
                <select
                  aria-label="Render mode"
                  value={mode}
                  onChange={(e) => show(e.target.value)}
                >
                  {[
                    "Solid",
                    "Wireframe",
                    "Transparent",
                    "Cutaway",
                    "Thermal",
                    "Vibration",
                  ].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <select
                  aria-label="Quality"
                  value={quality}
                  onChange={(e) => qualitySet(e.target.value)}
                >
                  {["Auto", "Low", "Medium", "High"].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    look("Isometric");
                    bump(reset + 1);
                    explode(amount ? 0 : 1);
                  }}
                >
                  {amount ? "Reassemble" : "Explode"}
                </button>
                <input
                  aria-label="Exploded view"
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={amount}
                  onChange={(e) => explode(+e.target.value)}
                />
                <button
                  aria-label="Fullscreen"
                  onClick={() =>
                    document.fullscreenElement
                      ? document.exitFullscreen()
                      : box.current?.requestFullscreen()
                  }
                >
                  <Maximize size={16} />
                </button>
              </>
            )}
          </>
        )}
        {(!hero || !supported) && (
          <>
            <select
              aria-label="Component"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Inspect part</option>
              {Object.keys(parts).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            {selected && supported && (
              <button
                onClick={() => {
                  look("Focus");
                  bump(reset + 1);
                }}
              >
                Focus
              </button>
            )}
          </>
        )}
      </div>
      {!hero && (
        <div className="caption">
          {selected && (
            <p>
              <strong>{selected}</strong> ·{" "}
              {parts[selected as keyof typeof parts]} Component measurements
              unavailable.
            </p>
          )}
          {current === "Thermal"
            ? temp == null
              ? "Temperature unavailable"
              : temp.toFixed(1) +
                " °C · Blue 20 → red 90 °C · single reading, no spatial model"
            : current === "Vibration"
              ? "Illustrative displacement × RMS · exaggerated"
              : "Drag to rotate · Right-drag to pan · Scroll to zoom"}{" "}
          · {reduce ? "Motion reduced" : "Rotation at 1/30 speed"}
        </div>
      )}
    </div>
  );
}
