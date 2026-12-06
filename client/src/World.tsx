import { t, L } from "./locale";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useDesktop } from "./desktop";
import { DESKS, WORLD_NAMES } from "../../shared/src/world";
import type { WorldMap } from "../../shared/src/types";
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
  const reduced = useStore((s) => s.user?.settings.reducedMotion);
  const bodyColor =
    avatar.clothing === "suit"
      ? "#42454f"
      : avatar.clothing === "jacket"
        ? "#5b746b"
        : avatar.color;
  useFrame(({ clock }) => {
    if (animate && !reduced && g.current)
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
      <Box at={[0, 0.9, 0]} size={[0.75, 0.85, 0.44]} color={bodyColor} />
      <Box at={[-0.49, 0.95, 0]} size={[0.2, 0.65, 0.25]} color={bodyColor} />
      <Box at={[0.49, 0.95, 0]} size={[0.2, 0.65, 0.25]} color={bodyColor} />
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
      {avatar.glasses && (
        <>
          <Box
            at={[-0.16, 1.67, 0.33]}
            size={[0.26, 0.19, 0.04]}
            color="#363039"
          />
          <Box
            at={[0.16, 1.67, 0.33]}
            size={[0.26, 0.19, 0.04]}
            color="#363039"
          />
          <Box at={[0, 1.67, 0.34]} size={[0.08, 0.04, 0.04]} color="#363039" />
        </>
      )}
      {avatar.accessory === "badge" && (
        <Box at={[0.17, 1.1, 0.24]} size={[0.16, 0.19, 0.02]} color="#e0ca85" />
      )}
      {avatar.clothing === "suit" && (
        <Box at={[0, 0.9, 0.23]} size={[0.1, 0.7, 0.03]} color="#343940" />
      )}
      {avatar.clothing === "jacket" && (
        <Box at={[0, 0.9, 0.23]} size={[0.04, 0.8, 0.03]} color="#d9d3ba" />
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
function Computer({ at, use }: { at: [number, number]; use: () => void }) {
  return (
    <group position={[at[0], 0, at[1]]} onClick={use}>
      <Box at={[0, 0.88, 0]} size={[2.1, 0.15, 1.3]} color="#685c50" />
      {[-0.85, 0.85].map((x) => (
        <Box key={x} at={[x, 0.4, 0]} size={[0.12, 0.8, 0.9]} color="#33383d" />
      ))}
      <Box at={[0.15, 1.5, -0.15]} size={[0.8, 0.65, 0.3]} color="#9e9d8b" />
      <Box at={[0.15, 1.5, 0.01]} size={[0.62, 0.45, 0.03]} color="#748e82" />
      <Box at={[0.15, 1.5, 0.035]} size={[0.44, 0.015, 0.01]} color="#c7dbb2" />
      <Box at={[0.1, 1, -0.05]} size={[0.3, 0.22, 0.25]} color="#8d8e82" />
      <Box at={[0.1, 0.99, 0.42]} size={[0.7, 0.05, 0.22]} color="#b4b1a3" />
      <Box at={[-0.7, 1.13, 0.3]} size={[0.18, 0.25, 0.18]} color="#a49b88" />
    </group>
  );
}
function House({
  map,
  interact,
}: {
  map: WorldMap;
  interact: (target: "computer" | "sofa" | "lights" | "secret") => void;
}) {
  const floors = {
    office: "#66615b",
    club: "#343942",
    apartment: "#807061",
    chill: "#444d52",
    studio: "#50534f",
    house: "#807061",
    garden: "#444d52",
  };
  return (
    <group>
      <Box at={[0, -0.18, 0]} size={[16, 0.35, 12]} color={floors[map]} />
      <Box at={[0, 1.7, -6]} size={[16, 3.4, 0.22]} color="#333637" />
      <Box at={[-8, 1.7, 0]} size={[0.22, 3.4, 12]} color="#383a3b" />
      {[-6, -2, 2, 6].map((x) => (
        <group key={x}>
          <Box at={[x, 2.1, -5.85]} size={[2.6, 1.6, 0.12]} color="#17252d" />
          <Box at={[x, 2.1, -5.75]} size={[0.06, 1.6, 0.03]} color="#666967" />
        </group>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <Box
          key={i}
          at={[i * 2 - 7, 0.007, 0]}
          size={[0.025, 0.01, 11.8]}
          color="#292c2d"
        />
      ))}
      <group onClick={() => interact("sofa")}>
        <Box
          at={[-4, 0.42, -3.7]}
          size={[3.8, 0.6, 1.35]}
          color={map === "chill" ? "#716487" : "#61716a"}
        />
        <Box at={[-4, 1, -4.2]} size={[3.8, 1.2, 0.35]} color="#4d5a58" />
        <Box at={[-6, 0.8, -3.7]} size={[0.4, 0.95, 1.5]} color="#4d5a58" />
        <Box at={[-2, 0.8, -3.7]} size={[0.4, 0.95, 1.5]} color="#4d5a58" />
      </group>
      <Box
        at={[3, 0.95, -1]}
        size={[3, 0.15, 2.3]}
        color={map === "office" ? "#817a6e" : "#625c61"}
      />
      {[-1, 1].map((x) => (
        <Box
          key={x}
          at={[3 + x, 0.42, -1]}
          size={[0.15, 0.85, 1.8]}
          color="#303537"
        />
      ))}
      <Plant at={[-7, 0, 4.7]} />
      <Plant at={[7, 0, -5]} />
      {DESKS[map].map((at, i) => (
        <Computer key={i} at={at} use={() => interact("computer")} />
      ))}
      <group onClick={() => interact("lights")}>
        <Box at={[-7, 1.3, -2]} size={[0.12, 0.35, 0.3]} color="#c4c0af" />
        <Box at={[-6.9, 1.3, -2]} size={[0.05, 0.15, 0.1]} color="#786583" />
      </group>
      <group onClick={() => interact("secret")}>
        <Box at={[-6.8, 0.5, -5]} size={[0.5, 1, 0.5]} color="#242729" />
        <Box
          at={[-6.8, 0.85, -4.74]}
          size={[0.25, 0.12, 0.02]}
          color="#b291e1"
        />
      </group>
      {map === "office" && (
        <>
          {[-0.8, 1.4].map((x) => (
            <Box
              key={x}
              at={[x, 1.2, -4]}
              size={[0.1, 1.5, 2]}
              color="#60656a"
            />
          ))}
          <Box at={[3, 2, -5.65]} size={[2.3, 1, 0.06]} color="#c3c0ab" />
          <Box at={[3, 2, -5.59]} size={[1.5, 0.04, 0.01]} color="#64605c" />
        </>
      )}
      {map === "club" && (
        <>
          <Box at={[0, 2.9, -5.6]} size={[5, 0.08, 0.08]} color="#a78bfa" />
          <Box at={[7.6, 1.3, 0]} size={[0.4, 2.6, 3]} color="#24232d" />
          {[-0.8, 0, 0.8].map((z) => (
            <Box
              key={z}
              at={[7.35, 1.8, z]}
              size={[0.03, 0.12, 0.4]}
              color="#788bac"
            />
          ))}
        </>
      )}
      {(map === "apartment" || map === "house") && (
        <>
          <Box at={[-7.6, 1.3, 0]} size={[0.2, 2.4, 2]} color="#72614e" />
          <Box at={[-7.4, 1.8, 0]} size={[0.25, 0.12, 1.6]} color="#baa783" />
          <Box at={[3, 0.08, 3]} size={[4, 0.04, 2]} color="#74627f" />
        </>
      )}
      {(map === "chill" || map === "garden") && (
        <>
          <Box at={[3, 0.05, 3]} size={[4, 0.04, 2]} color="#5b6379" />
          <Box at={[5, 1.5, -5.8]} size={[2.5, 1.5, 0.1]} color="#485d68" />
          <Box at={[5, 1.5, -5.7]} size={[1.5, 0.06, 0.03]} color="#8cafac" />
        </>
      )}
      {map === "studio" && (
        <>
          <Box at={[6, 1, -4]} size={[1.4, 2, 0.8]} color="#34363c" />
          <Box at={[6, 1.6, -3.58]} size={[1, 0.3, 0.03]} color="#6e8f91" />
          <Box at={[0, 0.03, 3.7]} size={[3.5, 0.04, 1.8]} color="#5d6e5f" />
        </>
      )}
    </group>
  );
}
function Scene({
  labels,
  menu,
  interact,
  quality,
}: {
  labels: LabelRefs;
  menu: boolean;
  quality: string;
  interact: (target: "computer" | "sofa" | "lights" | "secret") => void;
}) {
  const room = useStore((s) => s.room);
  const reduced = useStore((s) => s.user?.settings.reducedMotion);
  return (
    <>
      <color attach="background" args={["#141719"]} />
      <ambientLight intensity={room?.event?.kind === "lights" ? 0.35 : 1.3} />
      <directionalLight
        position={[5, 12, 8]}
        intensity={room?.event?.kind === "lights" ? 0.35 : 2.1}
        color={room?.event?.kind === "atmosphere" ? "#ac9ee5" : "#ede2ca"}
        castShadow={quality !== "low"}
        shadow-mapSize={quality === "high" ? [2048, 2048] : [1024, 1024]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <House map={room?.map ?? "office"} interact={interact} />
      {menu && (
        <group position={[-2, 0, 1]}>
          <Avatar
            avatar={{ color: "#7a7190", hair: "short", hat: false }}
            animate
          />
        </group>
      )}
      {room?.players.map((p) => (
        <Person key={p.id} p={p} labels={labels} />
      ))}
      <OrbitControls
        autoRotate={menu && !reduced}
        autoRotateSpeed={0.22}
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
export default function World({
  menu = false,
  active = true,
}: {
  menu?: boolean;
  active?: boolean;
}) {
  const visible = active;
  const quality = useDesktop((s) => s.preferences.quality);
  const nearest = () => {
    const r = useStore.getState().room;
    const p = r?.players.find((p) => p.id === useStore.getState().user?.id);
    if (!r || !p) return null;
    const objects = [
      ...DESKS[r.map].map(([x, z]) => ({ target: "computer" as const, x, z })),
      { target: "sofa" as const, x: -4, z: -3.5 },
      { target: "lights" as const, x: -7, z: -2 },
      { target: "secret" as const, x: -6.8, z: -5 },
    ];
    return (
      objects
        .map((o) => ({ ...o, d: Math.hypot(p.x - o.x, p.z - o.z) }))
        .filter((o) => o.d < 2.8)
        .sort((a, b) => a.d - b.d)[0] ?? null
    );
  };

  const interact = (target: "computer" | "sofa" | "lights" | "secret") => {
    if (menu) return;
    safe(
      action("world:interact", { target }).then((result) => {
        if (result.app)
          window.dispatchEvent(
            new CustomEvent("playnest:computer", { detail: result.app }),
          );
      }),
    );
  };
  const labels = useRef(new Map<string, HTMLDivElement>());
  const players = useStore((s) => s.room?.players) ?? [];
  const joy = useRef(zero);
  const [failed, setFailed] = useState(false);
  const user = useStore((s) => s.user);
  useEffect(() => {
    const keys = new Set<string>();
    const down = (e: KeyboardEvent) => {
      if (!active || menu) return;
      if (
        (e.target as HTMLElement).matches("input,textarea,select") ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "Space"].includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
      }
      if (e.code === "KeyE") {
        const object = nearest();
        if (object) interact(object.target);
      }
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
      if (!active || menu) {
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
  }, [active, menu]);
  return (
    <div className={"world-canvas " + (menu ? "menu-scene" : "")}>
      {failed ? (
        <div className="canvas-fallback">
          {t(
            " 3D недоступно на этом устройстве. Чат и мини-игры продолжают работать. ",
          )}
        </div>
      ) : (
        <Canvas
          frameloop={visible ? "always" : "never"}
          shadows={quality !== "low"}
          dpr={quality === "low" ? 1 : quality === "high" ? [1, 2] : [1, 1.25]}
          camera={{ position: [14, 14, 18], fov: 42 }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener("webglcontextlost", () =>
              setFailed(true),
            );
          }}
          fallback={
            <div className="canvas-fallback">
              {t(" Для 3D нужен WebGL. Вы можете играть в Draw и Quiz. ")}
            </div>
          }
        >
          <Scene
            labels={labels}
            menu={menu}
            interact={interact}
            quality={quality}
          />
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
            data-world-x={p.x}
            data-world-z={p.z}
            data-self={p.id === user?.id ? "true" : "false"}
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
        {WORLD_NAMES[useStore.getState().room?.map ?? "office"]}{" "}
        <span>• {user?.name}</span>
      </div>
      <div className="world-help">
        <kbd>W A S D</kbd>
        {t(" движение ")}
        <kbd>Space</kbd>
        {t(" прыжок ")}
        <kbd>E</kbd>
        {t(" компьютер · мышь — камера ")}
      </div>
      <div
        className="joystick"
        aria-label={t("Джойстик движения")}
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
      {!menu && nearest() && (
        <button
          className="world-interact"
          aria-label="Interact"
          onClick={() => {
            const object = nearest();
            if (object) interact(object.target);
          }}
        >
          E ·{" "}
          {nearest()!.target === "computer"
            ? "PlayNest OS"
            : nearest()!.target === "sofa"
              ? L("Сесть", "Sit")
              : nearest()!.target === "lights"
                ? L("Свет", "Lights")
                : L("Неизвестный терминал", "Unknown terminal")}
        </button>
      )}
      <div className="world-emotes">
        {[
          ["wave", "👋"],
          ["dance", "💃"],
          ["happy", "✨"],
          ["", "🚶"],
        ].map(([emote, label]) => (
          <button
            key={emote}
            aria-label={emote || t("Встать")}
            onClick={() => safe(action("emote", { emote }))}
          >
            {label}
          </button>
        ))}
        <button
          className="mobile-action"
          onClick={() => safe(action("emote", { emote: "sit" }))}
        >
          {t(" Сесть ")}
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
