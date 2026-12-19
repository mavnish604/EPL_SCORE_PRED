"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "./theme-provider";

const surfaces = ".winter-hero, .competition-button, .match-card, [data-snow], main section.bg-card, .analytics-panel";
const step = 6;
type Bank = {
  x: number; y: number; depth: number[]; limit: number[];
  surface: CanvasRenderingContext2D;
  changed: boolean;
};
type Flake = { x: number; y: number; radius: number; vx: number; vy: number };
type FallingFlake = Flake & { gustX: number; gustY: number };

function startSnow(canvas: HTMLCanvasElement, layer: HTMLDivElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const deposits = new Map<Element, Bank>();
  let scrollY = window.scrollY;
  let visible: Bank[] = [];
  let width = 0, height = 0;
  const flakes: FallingFlake[] = [];
  let pointer: { x: number; y: number; fromX: number; fromY: number } | null = null;
  const clearPointer = () => { pointer = null; };
  const spray: Flake[] = [];
  let dirty = true;
  const invalidate = () => { dirty = true; };

  function measure() {
    dirty = false;
    // Read layout together, only when the document changes. Each strip scrolls
    // with the page independently of the fixed particle canvas.
    const rects = new Map(Array.from(document.querySelectorAll(surfaces), el =>
      [el, el.getBoundingClientRect()] as const
    ));
    for (const [el, bank] of deposits) {
      if (!rects.has(el)) {
        bank.surface.canvas.remove();
        deposits.delete(el);
      }
    }
    for (const [el, rect] of rects) {
      const count = Math.floor((rect.width - 24) / step);
      let bank = deposits.get(el);
      if (bank && (!count || bank.depth.length !== count)) {
        bank.surface.canvas.remove();
        deposits.delete(el);
        bank = undefined;
      }
      if (count < 4) continue;
      if (!bank) {
        const surface = document.createElement("canvas").getContext("2d");
        if (!surface) continue;
        const strip = surface.canvas;
        strip.width = count * step;
        strip.height = 14;
        strip.style.position = "absolute";
        const ice = surface.createLinearGradient(0, 8, 0, 14);
        ice.addColorStop(0, "#fff");
        ice.addColorStop(1, "#bde5ff");
        surface.fillStyle = ice;
        const phase = Math.random() * 10;
        const limit = Array.from({ length: count }, (_, i) =>
          Math.min(1, i / 3, (count - 1 - i) / 3) *
          (7 + 2 * Math.sin(i * .32 + phase) + Math.sin(i * .78) + Math.random() * 2)
        );
        bank = { x: 0, y: 0, limit, depth: limit.map(h => h * .55), surface, changed: true };
        deposits.set(el, bank);
        layer.append(strip);
      }
      bank.x = rect.left + 12;
      bank.y = rect.top + scrollY + 1;
      bank.surface.canvas.style.left = bank.x + "px";
      bank.surface.canvas.style.top = (bank.y - 14) + "px";
    }
  }

  function flake(initial = false): FallingFlake {
    const radius = .45 + Math.random() * 1.1;
    return { x: Math.random() * width, y: initial ? Math.random() * height : -4,
      radius, vx: Math.random() * 14 - 7, vy: 22 + radius * 18, gustX: 0, gustY: 0 };
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const scale = Math.min(devicePixelRatio, 1.5);
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx?.setTransform(scale, 0, 0, scale, 0, 0);
    flakes.length = 0;
    for (let i = 0; i < Math.min(190, width / 7); i++) flakes.push(flake(true));
    invalidate();
  }

  function brush({ clientX: x, clientY: y }: PointerEvent) {
    pointer = { x, y, fromX: pointer?.fromX ?? x, fromY: pointer?.fromY ?? y };
    for (const bank of visible) {
      if (Math.abs(y + scrollY - bank.y) > 24) continue;
      const center = (x - bank.x) / step;
      for (let i = Math.max(0, Math.floor(center - 6)); i < Math.min(bank.depth.length, center + 6); i++) {
        const amount = bank.depth[i] * Math.max(0, 1 - Math.abs(i - center) / 6);
        if (amount > 0) bank.changed = true;
        bank.depth[i] -= amount;
        if (amount > .6 && spray.length < 110) {
          spray.push({ x: bank.x + i * step, y: bank.y - scrollY - amount,
            vx: (i - center) * 22, vy: -40 - Math.random() * 95, radius: Math.min(.55 + Math.random() * .75, amount) });
        }
      }
    }
  }

  function drawBank(bank: Bank, dt: number) {
    const { depth, limit, surface: ctx } = bank;
    const y = ctx.canvas.height;
    bank.changed = false;
    ctx.clearRect(0, 0, ctx.canvas.width, y);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let i = 1; i < depth.length; i++) {
      depth[i] = Math.min(limit[i], depth[i] + dt * limit[i] * .04);
      const px = i * step;
      ctx.quadraticCurveTo(px - step, y - depth[i - 1], px - step / 2, y - (depth[i - 1] + depth[i]) / 2);
    }
    ctx.lineTo((depth.length - 1) * step, y);
    ctx.fill();
  }

  let frame = 0;
  let last = performance.now();
  let lastGrowth = last;
  function tick(now: number) {
    if (!ctx) return;
    frame = requestAnimationFrame(tick);
    if (now - last < 30) return;
    const dt = Math.min(.06, (now - last) / 1000);
    last = now;
    const moved = scrollY !== window.scrollY;
    scrollY = window.scrollY;
    if (dirty || moved) {
      if (dirty) measure();
      visible = Array.from(deposits.values()).filter(bank =>
        bank.y >= scrollY && bank.y <= scrollY + height + 14
      );
    }
    ctx.clearRect(0, 0, width, height);
    const grow = now - lastGrowth >= 250;
    const growth = grow ? Math.min(.5, (now - lastGrowth) / 1000) : 0;
    if (grow) lastGrowth = now;
    for (const bank of visible) {
      if (bank.changed || grow) drawBank(bank, growth);
    }

    ctx.fillStyle = "#f4fbffb8";
    ctx.beginPath();
    // Include the whole sweep between frames, even for fast pointer movements.
    const sx = pointer ? pointer.x - pointer.fromX : 0;
    const sy = pointer ? pointer.y - pointer.fromY : 0;
    const lengthSquared = sx * sx + sy * sy;
    const drag = Math.exp(-4 * dt);
    for (const f of flakes) {
      const prev = f.y;
      f.gustX *= drag;
      f.gustY *= drag;
      if (pointer) {
        const x = f.x - pointer.fromX, y = f.y - pointer.fromY;
        const t = lengthSquared ? Math.max(0, Math.min(1, (x * sx + y * sy) / lengthSquared)) : 0;
        const dx = x - t * sx, dy = y - t * sy;
        const distance = Math.hypot(dx, dy);
        if (distance < 135) {
          const force = (1 - distance / 135) ** 2;
          const push = force * dt * 1650 / Math.max(1, distance);
          f.gustX += (dx - dy * .35) * push + force * Math.tanh(sx / 35) * 90;
          f.gustY += (dy + dx * .35) * push + force * Math.tanh(sy / 35) * 90;
        }
      }
      f.y += (f.vy + f.gustY) * dt;
      f.x += (f.vx + f.gustX + Math.sin(now / 1300 + f.radius * 5) * 14) * dt;
      for (const bank of visible) {
        const edge = bank.y - scrollY;
        if (prev > edge || f.y < edge - 14) continue;
        const i = Math.round((f.x - bank.x) / step);
        if (i < 0 || i >= bank.depth.length) continue;
        const top = edge - bank.depth[i];
        if (prev <= top && f.y >= top) {
          bank.changed = true;
          for (let j = i - 1; j <= i + 1; j++) {
            if (j >= 0 && j < bank.depth.length)
              bank.depth[j] = Math.min(bank.limit[j], bank.depth[j] + f.radius / (1 + Math.abs(i - j)));
          }
          Object.assign(f, flake());
          break;
        }
      }
      if (f.y > height || f.x < -5 || f.x > width + 5) Object.assign(f, flake());
      ctx.moveTo(f.x + f.radius, f.y);
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    }
    if (pointer) {
      pointer.fromX = pointer.x;
      pointer.fromY = pointer.y;
    }
    for (let i = spray.length - 1; i >= 0; i--) {
      const f = spray[i];
      f.vy += 380 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.radius -= dt * 1.7;
      if (f.radius <= 0) { spray.splice(i, 1); continue; }
      ctx.moveTo(f.x + f.radius, f.y);
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  resize();
  const layout = new ResizeObserver(invalidate);
  layout.observe(document.body);
  const changes = new MutationObserver(records => {
    if (records.some(record => record.target !== layer)) invalidate();
  });
  changes.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", brush);
  window.addEventListener("pointerdown", brush);
  document.addEventListener("pointerleave", clearPointer);
  window.addEventListener("pointercancel", clearPointer);
  window.addEventListener("blur", clearPointer);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    changes.disconnect();
    layout.disconnect();
    window.removeEventListener("resize", resize);
    layer.replaceChildren();
    window.removeEventListener("pointermove", brush);
    window.removeEventListener("pointerdown", brush);
    document.removeEventListener("pointerleave", clearPointer);
    window.removeEventListener("pointercancel", clearPointer);
    window.removeEventListener("blur", clearPointer);
    ctx.clearRect(0, 0, width, height);
  };
}

export default function Snowfall() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const banks = useRef<HTMLDivElement>(null);
  const { snow } = useTheme();
  useEffect(() => {
    if (!snow || !canvas.current || !banks.current) return;
    const element = canvas.current;
    const layer = banks.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    function update() {
      stop?.();
      stop = motion.matches ? undefined : startSnow(element, layer);
    }
    update();
    motion.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      stop?.();
    };
  }, [snow]);
  return (
    <>
      <div ref={banks} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0" />
      <canvas ref={canvas} className="snowfall" aria-hidden="true" />
    </>
  );
}
