"use client";

import { useEffect, useRef, useState } from "react";
import { LAND_GRID_STEP, LAND_MASK } from "./landMask";

type City = { id: string; name: string; lat: number; lon: number; timeZone: string };

/** Places on the globe. Only used to show local time: no claim that clinics are there. */
const CITIES: City[] = [
  { id: "delhi", name: "New Delhi", lat: 28.61, lon: 77.21, timeZone: "Asia/Kolkata" },
  { id: "kochi", name: "Kochi", lat: 9.93, lon: 76.27, timeZone: "Asia/Kolkata" },
  { id: "pune", name: "Pune", lat: 18.52, lon: 73.86, timeZone: "Asia/Kolkata" },
  { id: "kathmandu", name: "Kathmandu", lat: 27.72, lon: 85.32, timeZone: "Asia/Kathmandu" },
  { id: "colombo", name: "Colombo", lat: 6.93, lon: 79.86, timeZone: "Asia/Colombo" },
  { id: "dubai", name: "Dubai", lat: 25.2, lon: 55.27, timeZone: "Asia/Dubai" },
  { id: "singapore", name: "Singapore", lat: 1.35, lon: 103.82, timeZone: "Asia/Singapore" },
  { id: "london", name: "London", lat: 51.51, lon: -0.13, timeZone: "Europe/London" },
  { id: "berlin", name: "Berlin", lat: 52.52, lon: 13.4, timeZone: "Europe/Berlin" },
  { id: "newyork", name: "New York", lat: 40.71, lon: -74.01, timeZone: "America/New_York" },
  { id: "saopaulo", name: "São Paulo", lat: -23.55, lon: -46.63, timeZone: "America/Sao_Paulo" },
  { id: "sydney", name: "Sydney", lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" },
];
const QUICK_PICKS = ["delhi", "kathmandu", "dubai", "london", "newyork", "sydney"];
const DEFAULT_CITY = "delhi";

const DEG = Math.PI / 180;
const MAX_PITCH = 60 * DEG;
const AUTO_SPIN = 0.0011; // radians per 60 Hz frame (a full turn in ~95 s)

/** Unit vectors (x, y, z) of every land cell; must mirror the generator's grid exactly. */
function decodeLand(): Float32Array {
  const bin = atob(LAND_MASK);
  const out: number[] = [];
  const rows = Math.round(180 / LAND_GRID_STEP);
  let k = 0;
  for (let i = 0; i < rows; i++) {
    const latDeg = -90 + LAND_GRID_STEP / 2 + i * LAND_GRID_STEP;
    const cols = Math.max(1, Math.round((360 * Math.cos((latDeg * Math.PI) / 180)) / LAND_GRID_STEP));
    const lat = latDeg * DEG;
    for (let j = 0; j < cols; j++, k++) {
      if (bin.charCodeAt(k >> 3) & (1 << (k & 7))) {
        const lon = (-180 + ((j + 0.5) * 360) / cols) * DEG;
        out.push(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
      }
    }
  }
  return new Float32Array(out);
}

function toVec(lat: number, lon: number): [number, number, number] {
  const la = lat * DEG;
  const lo = lon * DEG;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function localTime(timeZone: string, now: number) {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  let offset = "";
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")?.value;
    offset = part ? part.replace("GMT", "UTC").replace(/^UTC$/, "UTC+0") : "";
  } catch {
    offset = "";
  }
  return { time, offset };
}

export function Globe() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<((id: string) => void) | null>(null);

  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(DEFAULT_CITY);
  const [now, setNow] = useState<number | null>(null);

  // Clock for the local-time readouts (client only, so server and browser HTML match).
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const tip = tipRef.current;
    if (!wrap || !canvas || !tip) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const land = decodeLand();
    const cities = CITIES.map((c) => ({ ...c, v: toVec(c.lat, c.lon), sx: 0, sy: 0, z: -1 }));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const home = CITIES.find((c) => c.id === DEFAULT_CITY)!;
    const s = {
      // start a little west of India so it turns into view; centred when motion is off
      yaw: -home.lon * DEG + (reduceMotion ? 0 : 0.35),
      pitch: 18 * DEG,
      vYaw: 0,
      vPitch: 0,
      dragging: false,
      moved: 0,
      lastX: 0,
      lastY: 0,
      lastMove: 0,
      idleUntil: 0,
      fly: null as null | { y0: number; p0: number; dy: number; dp: number; t0: number; ms: number },
      size: 0,
      dpr: 1,
      hoverId: null as string | null,
      visible: true,
      raf: 0,
      prev: 0,
    };

    const resize = () => {
      const size = Math.max(160, Math.floor(wrap.clientWidth));
      s.size = size;
      s.dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(size * s.dpr);
      canvas.height = Math.round(size * s.dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      draw();
    };

    function draw() {
      const { size, dpr } = s;
      if (!size || !ctx) return;
      const R = size * 0.46;
      const cx = size / 2;
      const cy = size / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // The sphere itself: soft light from the upper left, thin rim.
      const body = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      body.addColorStop(0, "rgba(46, 84, 68, 0.55)");
      body.addColorStop(1, "rgba(9, 22, 17, 0.9)");
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(233, 196, 128, 0.28)";
      ctx.stroke();

      const cyw = Math.cos(s.yaw);
      const syw = Math.sin(s.yaw);
      const cp = Math.cos(s.pitch);
      const sp = Math.sin(s.pitch);
      const dot = Math.max(0.9, R / 190);

      // Land dots, batched into depth bands (nearer = larger and brighter).
      const BANDS = 6;
      const paths: Path2D[] = Array.from({ length: BANDS }, () => new Path2D());
      const back = new Path2D();
      for (let i = 0; i < land.length; i += 3) {
        const x = land[i];
        const y = land[i + 1];
        const z = land[i + 2];
        const x1 = x * cyw + z * syw;
        const z1 = -x * syw + z * cyw;
        const y2 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;
        const px = cx + R * x1;
        const py = cy - R * y2;
        if (z2 > 0) {
          const band = Math.min(BANDS - 1, Math.floor(z2 * BANDS));
          const r = dot * (0.55 + 0.45 * z2);
          paths[band].moveTo(px + r, py);
          paths[band].arc(px, py, r, 0, Math.PI * 2);
        } else if (z2 > -0.6) {
          back.moveTo(px + dot * 0.5, py);
          back.arc(px, py, dot * 0.5, 0, Math.PI * 2);
        }
      }
      ctx.fillStyle = "rgba(244, 236, 220, 0.05)";
      ctx.fill(back);
      for (let b = 0; b < BANDS; b++) {
        ctx.fillStyle = `rgba(244, 236, 220, ${(0.18 + 0.72 * ((b + 0.5) / BANDS)).toFixed(3)})`;
        ctx.fill(paths[b]);
      }

      // City markers.
      let tipShown = false;
      for (const c of cities) {
        const [x, y, z] = c.v;
        const x1 = x * cyw + z * syw;
        const z1 = -x * syw + z * cyw;
        const y2 = y * cp - z1 * sp;
        c.z = y * sp + z1 * cp;
        c.sx = cx + R * x1;
        c.sy = cy - R * y2;
        if (c.z <= 0.02) continue;
        const a = Math.min(1, c.z * 1.4);
        const active = c.id === s.hoverId;
        ctx.beginPath();
        ctx.arc(c.sx, c.sy, active ? 9 : 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(232, 178, 82, ${(a * (active ? 0.95 : 0.6)).toFixed(3)})`;
        ctx.lineWidth = active ? 1.5 : 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c.sx, c.sy, active ? 3 : 2.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240, 186, 90, ${a.toFixed(3)})`;
        ctx.fill();
        if (active && c.z > 0.15 && tip) {
          tip.style.transform = `translate(${Math.round(c.sx + 14)}px, ${Math.round(c.sy - 14)}px)`;
          tip.style.opacity = "1";
          tipShown = true;
        }
      }
      if (!tipShown && tip) tip.style.opacity = "0";
    }

    function step(t: number) {
      const dt = s.prev ? Math.min(64, t - s.prev) / (1000 / 60) : 1;
      s.prev = t;
      if (s.fly) {
        const k = Math.min(1, (t - s.fly.t0) / s.fly.ms);
        const e = easeInOut(k);
        s.yaw = s.fly.y0 + s.fly.dy * e;
        s.pitch = s.fly.p0 + s.fly.dp * e;
        if (k >= 1) s.fly = null;
      } else if (!s.dragging) {
        if (Math.abs(s.vYaw) > 1e-5 || Math.abs(s.vPitch) > 1e-5) {
          s.yaw += s.vYaw * dt;
          s.pitch = clamp(s.pitch + s.vPitch * dt, -MAX_PITCH, MAX_PITCH);
          const decay = Math.pow(0.93, dt);
          s.vYaw *= decay;
          s.vPitch *= decay;
        } else if (!reduceMotion && t > s.idleUntil) {
          s.yaw += AUTO_SPIN * dt;
          // ease the tilt back to a comfortable angle
          s.pitch += (18 * DEG - s.pitch) * 0.01 * dt;
        }
      }
      draw();
      s.raf = s.visible ? requestAnimationFrame(step) : 0;
    }

    const start = () => {
      if (!s.raf && s.visible && !document.hidden) {
        s.prev = 0;
        s.raf = requestAnimationFrame(step);
      }
    };
    const stop = () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    };

    // Pointer: drag to turn (horizontal drags only on touch, so the page still scrolls).
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      s.dragging = true;
      s.moved = 0;
      s.fly = null;
      s.vYaw = 0;
      s.vPitch = 0;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.lastMove = performance.now();
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (s.dragging) {
        const R = s.size * 0.46;
        const dx = e.clientX - s.lastX;
        const dy = e.clientY - s.lastY;
        const nowT = performance.now();
        const frames = Math.max(1, (nowT - s.lastMove) / (1000 / 60));
        s.moved += Math.abs(dx) + Math.abs(dy);
        s.yaw += dx / R;
        s.pitch = clamp(s.pitch + dy / R, -MAX_PITCH, MAX_PITCH);
        if (!reduceMotion) {
          s.vYaw = dx / R / frames;
          s.vPitch = dy / R / frames;
        }
        s.lastX = e.clientX;
        s.lastY = e.clientY;
        s.lastMove = nowT;
        s.idleUntil = nowT + 4000;
        if (!s.raf) draw();
        return;
      }
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let best: string | null = null;
      let bestD = 18 * 18;
      for (const c of cities) {
        if (c.z < 0.15) continue;
        const d = (c.sx - mx) ** 2 + (c.sy - my) ** 2;
        if (d < bestD) {
          bestD = d;
          best = c.id;
        }
      }
      if (best !== s.hoverId) {
        s.hoverId = best;
        setHovered(best);
        canvas.style.cursor = best ? "pointer" : "grab";
        if (!s.raf) draw();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!s.dragging) return;
      s.dragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      canvas.style.cursor = "grab";
      // a quick release after a pause should not fling
      if (performance.now() - s.lastMove > 80) {
        s.vYaw = 0;
        s.vPitch = 0;
      }
    };
    const onLeave = () => {
      if (s.dragging) return;
      s.hoverId = null;
      setHovered(null);
      if (!s.raf) draw();
    };
    const onClick = () => {
      if (s.moved > 4) return; // that was a drag, not a click
      if (s.hoverId) {
        setSelected(s.hoverId);
        fly(s.hoverId);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const stepA = 12 * DEG;
      const map: Record<string, [number, number]> = {
        ArrowLeft: [stepA, 0],
        ArrowRight: [-stepA, 0],
        ArrowUp: [0, stepA],
        ArrowDown: [0, -stepA],
      };
      const m = map[e.key];
      if (!m) return;
      e.preventDefault();
      s.fly = null;
      s.vYaw = 0;
      s.vPitch = 0;
      s.yaw += m[0];
      s.pitch = clamp(s.pitch + m[1], -MAX_PITCH, MAX_PITCH);
      s.idleUntil = performance.now() + 6000;
      if (!s.raf) draw();
    };

    function fly(id: string) {
      const c = CITIES.find((x) => x.id === id);
      if (!c) return;
      const targetYaw = -c.lon * DEG;
      const targetPitch = clamp(c.lat * DEG, -MAX_PITCH, MAX_PITCH);
      s.vYaw = 0;
      s.vPitch = 0;
      s.idleUntil = performance.now() + 8000;
      if (reduceMotion) {
        s.yaw = targetYaw;
        s.pitch = targetPitch;
        s.fly = null;
        draw();
        return;
      }
      s.fly = {
        y0: s.yaw,
        p0: s.pitch,
        dy: wrapAngle(targetYaw - s.yaw),
        dp: targetPitch - s.pitch,
        t0: performance.now(),
        ms: 1100,
      };
      start();
    }
    flyRef.current = fly;

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("keydown", onKey);

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io = new IntersectionObserver(
      ([entry]) => {
        s.visible = entry.isIntersecting;
        if (s.visible) start();
        else stop();
      },
      { threshold: 0 },
    );
    io.observe(wrap);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    resize();
    start();

    return () => {
      stop();
      flyRef.current = null;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("keydown", onKey);
    };
  }, []);

  const activeId = hovered ?? selected;
  const active = CITIES.find((c) => c.id === activeId) ?? CITIES[0];
  const hoveredCity = hovered ? CITIES.find((c) => c.id === hovered) : null;
  const activeTime = now === null ? null : localTime(active.timeZone, now);
  const hoverTime = hoveredCity && now !== null ? localTime(hoveredCity.timeZone, now) : null;

  return (
    <figure className="m-0 w-full">
      <div ref={wrapRef} className="relative aspect-square w-full select-none">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label="Globe showing local time in cities around the world. Drag, or use the arrow keys, to turn it."
          className="absolute inset-0 h-full w-full cursor-grab rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#e8b25a]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#0e1d17]"
          style={{ touchAction: "pan-y" }}
        />
        <div
          ref={tipRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-[3px] border border-[#e8b25a]/30 bg-[#0b1813]/90 px-2.5 py-1.5 opacity-0 transition-opacity duration-150"
        >
          <span className="block font-[family-name:var(--hp-sans)] text-[13px] text-[#f4ecdc]">{hoveredCity?.name ?? ""}</span>
          <span className="block font-[family-name:var(--hp-mono)] text-[11px] tracking-wide text-[#e8b25a]">
            {hoverTime ? `${hoverTime.time} · ${hoverTime.offset}` : ""}
          </span>
        </div>
      </div>

      <figcaption className="mt-6 border-t border-[#f4ecdc]/12 pt-4">
        <div className="flex items-baseline justify-between gap-4 font-[family-name:var(--hp-mono)] text-[12px] uppercase tracking-[0.14em] text-[#f4ecdc]/60">
          <span aria-live="polite">
            <span className="text-[#f4ecdc]">{active.name}</span>
            <span className="mx-2 text-[#f4ecdc]/30">/</span>
            <span className="tabular-nums text-[#e8b25a]">{activeTime ? activeTime.time : "--:--"}</span>
            {activeTime?.offset ? <span className="ml-2 normal-case tracking-normal">{activeTime.offset}</span> : null}
          </span>
          <span className="hidden sm:inline">Drag to turn</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Turn the globe to a city">
          {QUICK_PICKS.map((id) => {
            const c = CITIES.find((x) => x.id === id)!;
            const on = selected === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setSelected(id);
                  flyRef.current?.(id);
                }}
                className={`rounded-[3px] border px-2.5 py-1 font-[family-name:var(--hp-sans)] text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8b25a] ${
                  on
                    ? "border-[#e8b25a]/60 bg-[#e8b25a]/10 text-[#f4ecdc]"
                    : "border-[#f4ecdc]/15 text-[#f4ecdc]/65 hover:border-[#f4ecdc]/35 hover:text-[#f4ecdc]"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </figcaption>
    </figure>
  );
}
