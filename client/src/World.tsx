import { useEffect, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { useDesktop } from "./desktop";
import { useStore, action, safe } from "./store";
import type { Avatar as AvatarType, Player } from "../../shared/src/types";
const zero = { x: 0, z: 0 };
function Box({
  at,
  size,
  color,
  rotation = 0,
}: {
  at: [number, number, number];
  size: [number, number, number];
  color: string;
  rotation?: number;
}) {
  return (
    <mesh position={at} rotation={[0, rotation, 0]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}
function Plant({ at }: { at: [number, number, number] }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.25, 0.6, 8]} />
        <meshStandardMaterial color="#f6b39a" />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <dodecahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#7cba92" />
      </mesh>
    </group>
  );
}
export function Avatar({
  avatar,
  animate = false,
  sitting = false,
}: {
  avatar: AvatarType;
  animate?: boolean;
  sitting?: boolean;
}) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (animate && g.current)
      g.current.rotation.y = Math.sin(clock.elapsedTime * 0.7) * 0.4;
  });
  return (
    <group ref={g}>
      <Box
        at={[-0.18, sitting ? 0.65 : 0.25, sitting ? 0.25 : 0]}
        size={sitting ? [0.27, 0.25, 0.7] : [0.27, 0.5, 0.3]}
        color="#32364d"
      />
      <Box
        at={[0.18, sitting ? 0.65 : 0.25, sitting ? 0.25 : 0]}
        size={sitting ? [0.27, 0.25, 0.7] : [0.27, 0.5, 0.3]}
        color="#32364d"
      />
      <Box at={[0, 0.9, 0]} size={[0.75, 0.85, 0.44]} color={avatar.color} />
      <Box
        at={[-0.49, 0.95, 0]}
        size={[0.2, 0.65, 0.25]}
        color={avatar.color}
      />
      <Box at={[0.49, 0.95, 0]} size={[0.2, 0.65, 0.25]} color={avatar.color} />
      <mesh position={[0, 1.65, 0]} castShadow>
        <boxGeometry args={[0.65, 0.65, 0.6]} />
        <meshStandardMaterial color="#f5c5a6" />
      </mesh>
      {avatar.hair !== "none" && (
        <>
          <Box at={[0, 2, 0]} size={[0.69, 0.2, 0.65]} color="#3c3048" />
          {avatar.hair === "tuft" && (
            <Box
              at={[-0.12, 2.14, 0]}
              size={[0.3, 0.22, 0.35]}
              color="#3c3048"
              rotation={0.25}
            />
          )}
        </>
      )}
      {avatar.hat && (
        <>
          <Box at={[0, 2.12, 0]} size={[0.8, 0.14, 0.8]} color="#e7bd72" />
          <Box at={[0, 2.3, 0]} size={[0.5, 0.3, 0.5]} color="#e7bd72" />
        </>
      )}
      <Box at={[-0.15, 1.67, 0.31]} size={[0.07, 0.08, 0.02]} color="#332f42" />
      <Box at={[0.15, 1.67, 0.31]} size={[0.07, 0.08, 0.02]} color="#332f42" />
    </group>
  );
}
type LabelRefs = RefObject<Map<string, HTMLDivElement>>;
function Person({ p, labels }: { p: Player; labels: LabelRefs }) {
  const ref = useRef<THREE.Group>(null);
  const reduced = useStore((s) => s.user?.settings.reducedMotion);
  useFrame(({ clock, camera, size }, dt) => {
    const g = ref.current;
    if (!g) return;
    const t = 1 - Math.exp(-dt * 12);
    g.position.lerp(
      new THREE.Vector3(p.x, p.y + (p.emote === "sit" ? -0.4 : 0), p.z),
      t,
    );
    g.rotation.y = THREE.MathUtils.lerp(
      g.rotation.y,
      p.rotation +
        (p.emote === "dance" && !reduced ? clock.elapsedTime * 2 : 0),
      t,
    );
    g.rotation.z =
      p.emote === "dance" && !reduced
        ? Math.sin(clock.elapsedTime * 5) * 0.12
        : 0;
    const label = labels.current.get(p.id);
    if (label) {
      const point = g.position
        .clone()
        .add(new THREE.Vector3(0, 2.7, 0))
        .project(camera);
      label.style.transform = `translate(${(point.x * 0.5 + 0.5) * size.width}px,${(-point.y * 0.5 + 0.5) * size.height}px) translate(-50%,-50%)`;
      label.style.visibility = point.z > 1 ? "hidden" : "visible";
    }
  });
  return (
    <group ref={ref} position={[p.x, p.y, p.z]}>
      <Avatar avatar={p.avatar} sitting={p.emote === "sit"} />
    </group>
  );
}
function House({ garden }: { garden: boolean }) {
  return (
    <group>
      <Box
        at={[0, -0.2, 0]}
        size={[16, 0.4, 12]}
        color={garden ? "#99b58e" : "#c3a78a"}
      />
      {Array.from({ length: 11 }, (_, i) => (
        <Box
          key={i}
          at={[0, 0.007, i - 5]}
          size={[15.8, 0.012, 0.025]}
          color={garden ? "#92ac86" : "#b59a80"}
        />
      ))}
      <Box at={[0, 1.6, -6]} size={[16, 3.2, 0.25]} color="#d9d4e4" />
      <Box at={[-8, 1.6, 0]} size={[0.25, 3.2, 12]} color="#c3bed2" />
      <Box at={[-4, 0.12, 0]} size={[5.5, 0.04, 4.5]} color="#9b96bd" />
      <Box at={[-4, 0.42, -3.7]} size={[3.8, 0.6, 1.35]} color="#6e8f91" />
      <Box at={[-4, 1, -4.2]} size={[3.8, 1.2, 0.35]} color="#65888c" />
      <Box at={[-6, 0.8, -3.7]} size={[0.4, 0.95, 1.5]} color="#65888c" />
      <Box at={[-2, 0.8, -3.7]} size={[0.4, 0.95, 1.5]} color="#65888c" />
      <Box
        at={[-5.1, 0.9, -3.6]}
        size={[0.7, 0.45, 0.6]}
        color="#e6b6ac"
        rotation={0.15}
      />
      <Box
        at={[-3, 0.9, -3.6]}
        size={[0.7, 0.45, 0.6]}
        color="#dac794"
        rotation={-0.15}
      />
      <Box at={[-4, 0.55, -0.4]} size={[2, 0.15, 1.2]} color="#dfc49f" />
      <Box at={[-4, 0.27, -0.4]} size={[0.5, 0.55, 0.5]} color="#9b826f" />
      <Box at={[3, 1, -1]} size={[3, 0.15, 2.3]} color="#c39b77" />
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <Box
            key={x + "," + z}
            at={[3 + x, 0.45, -1 + z * 0.75]}
            size={[0.15, 0.9, 0.15]}
            color="#8d7165"
          />
        )),
      )}
      <Box at={[3, 1.13, -1]} size={[1.3, 0.08, 1.1]} color="#6b7b9f" />
      <Box at={[3, 1.7, -5.7]} size={[3.3, 1.9, 0.2]} color="#383b55" />
      <Box at={[3, 1.7, -5.55]} size={[3, 0.05, 0.01]} color="#b4a1f3" />
      <Box at={[-7.75, 2, -1]} size={[0.1, 1.7, 2.4]} color="#a6d3e2" />
      <Box at={[-7.67, 2, -1]} size={[0.1, 1.7, 0.08]} color="#f5eadc" />
      <Box at={[4, 0.04, 3.1]} size={[4, 0.05, 2.5]} color="#b4a3ce" />
      <Plant at={[-7, 0, -5]} />
      <Plant at={[6.8, 0, -4.8]} />
      <Plant at={[-7, 0, 4.5]} />
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          at={[i * 1.1 + 3, 0.1, 3.2]}
          size={[0.9, 0.12, 0.9]}
          color={["#9b8cff", "#65d7c3", "#f390b3"][i]}
        />
      ))}
    </group>
  );
}
function Scene({ labels }: { labels: LabelRefs }) {
  const room = useStore((s) => s.room);
  return (
    <>
      <color attach="background" args={["#242638"]} />
      <ambientLight intensity={1.6} />
      <directionalLight
        position={[5, 12, 8]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <House garden={room?.map === "garden"} />
      {room?.players.map((p) => (
        <Person key={p.id} p={p} labels={labels} />
      ))}
      <ContactShadows
        frames={1}
        position={[0, 0.02, 0]}
        scale={24}
        opacity={0.2}
        blur={2}
        far={5}
      />
      <OrbitControls
        target={[0, 0, 0]}
        maxPolarAngle={Math.PI / 2.3}
        minDistance={9}
        maxDistance={25}
        enablePan={false}
        mouseButtons={{
          LEFT: THREE.MOUSE.ROTATE,
          RIGHT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
        }}
      />
    </>
  );
}
export default function World() {
  const visible = useDesktop(
    (s) =>
      s.active === "room" && !s.windows.find((w) => w.id === "room")?.minimized,
  );
  const labels = useRef(new Map<string, HTMLDivElement>());
  const players = useStore((s) => s.room?.players ?? []);
  const joy = useRef(zero);
  const [failed, setFailed] = useState(false);
  const user = useStore((s) => s.user);
  useEffect(() => {
    const keys = new Set<string>();
    const down = (e: KeyboardEvent) => {
      if (useDesktop.getState().active !== "room") return;
      if (
        (e.target as HTMLElement).matches("input,textarea,select") ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "Space"].includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
      }
      if (e.code === "KeyE") safe(action("emote", { emote: "sit" }));
    };
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => {
      keys.clear();
      joy.current = zero;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    const timer = setInterval(() => {
      if (!useStore.getState().connected) return;
      if (useDesktop.getState().active !== "room") {
        keys.clear();
        joy.current = zero;
        return;
      }
      safe(
        action("move", {
          x:
            (keys.has("KeyD") ? 1 : 0) -
            (keys.has("KeyA") ? 1 : 0) +
            joy.current.x,
          z:
            (keys.has("KeyS") ? 1 : 0) -
            (keys.has("KeyW") ? 1 : 0) +
            joy.current.z,
          jump: keys.has("Space"),
        }),
      );
    }, 100);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  return (
    <div className="world-canvas">
      {failed ? (
        <div className="canvas-fallback">
          3D недоступно на этом устройстве. Чат и мини-игры продолжают работать.
        </div>
      ) : (
        <Canvas
          frameloop={visible ? "always" : "never"}
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [14, 14, 18], fov: 42 }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener("webglcontextlost", () =>
              setFailed(true),
            );
          }}
          fallback={
            <div className="canvas-fallback">
              Для 3D нужен WebGL. Вы можете играть в Draw и Quiz.
            </div>
          }
        >
          <Scene labels={labels} />
        </Canvas>
      )}
      <div className="world-names">
        {players.map((p) => (
          <div
            key={p.id}
            ref={(element) => {
              if (element) labels.current.set(p.id, element);
              else labels.current.delete(p.id);
            }}
            className={"nametag " + (p.id === user?.id ? "self" : "")}
          >
            {p.emote === "wave" ? "👋 " : p.emote === "happy" ? "✨ " : ""}
            {p.name}
            {!p.online ? " · reconnecting" : ""}
          </div>
        ))}
      </div>
      <div className="world-caption">
        <span className="live-dot" />
        PLAYNEST HOUSE <span>• {user?.name}</span>
      </div>
      <div className="world-help">
        <kbd>W A S D</kbd> движение <kbd>Space</kbd> прыжок <kbd>E</kbd> сесть ·
        мышь — камера
      </div>
      <div
        className="joystick"
        aria-label="Джойстик движения"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          joy.current = {
            x: Math.max(-1, Math.min(1, (e.clientX - r.left - 50) / 35)),
            z: Math.max(-1, Math.min(1, (e.clientY - r.top - 50) / 35)),
          };
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const r = e.currentTarget.getBoundingClientRect();
          joy.current = {
            x: Math.max(-1, Math.min(1, (e.clientX - r.left - 50) / 35)),
            z: Math.max(-1, Math.min(1, (e.clientY - r.top - 50) / 35)),
          };
        }}
        onPointerUp={() => (joy.current = zero)}
        onPointerCancel={() => (joy.current = zero)}
      >
        <span>✥</span>
      </div>
      <div className="world-emotes">
        {[
          ["wave", "👋"],
          ["dance", "💃"],
          ["happy", "✨"],
          ["", "🚶"],
        ].map(([emote, label]) => (
          <button
            key={emote}
            aria-label={emote || "Встать"}
            onClick={() => safe(action("emote", { emote }))}
          >
            {label}
          </button>
        ))}
        <button
          className="mobile-action"
          onClick={() => safe(action("emote", { emote: "sit" }))}
        >
          Сесть
        </button>
        <button
          className="mobile-action"
          onPointerDown={() => safe(action("move", { x: 0, z: 0, jump: true }))}
        >
          ↑
        </button>
      </div>
    </div>
  );
}
