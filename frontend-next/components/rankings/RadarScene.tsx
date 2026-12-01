"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface RadarAxis {
  label: string;
  values: number[];
  scaled: number[];
}
export default function RadarScene({ axes, colors, onUnavailable }: {
  axes: RadarAxis[]; colors: string[]; onUnavailable: () => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { onUnavailable(); return; }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    camera.position.set(0.5, 3.2, 3.9);
    controls.enablePan = false;
    controls.minDistance = 2;
    controls.maxDistance = 8;
    controls.target.y = (colors.length - 1) * 0.11;
    controls.update();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const point = (i: number, radius: number, y: number) => {
      const angle = 2 * Math.PI * i / axes.length - Math.PI / 2;
      return new THREE.Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));
    };
    function line(points: THREE.Vector3[], color: string, loop = false) {
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = new THREE.LineBasicMaterial({ color });
      scene.add(loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material));
    }
    const textures: THREE.Texture[] = [];
    const labels = getComputedStyle(host).getPropertyValue("--foreground").trim();
    for (const radius of [0.25, 0.5, 0.75, 1]) line(axes.map((_, i) => point(i, radius, 0)), "#718076", true);
    axes.forEach((_, i) => {
      line([point(i, 0, 0), point(i, 1, 0)], "#718076");
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = labels;
      ctx.font = "bold 46px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), 32, 48);
      const texture = new THREE.CanvasTexture(canvas);
      textures.push(texture);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
      label.position.copy(point(i, 1.15, 0));
      label.scale.setScalar(0.15);
      scene.add(label);
    });
    colors.forEach((color, player) => {
      const y = 0.03 + player * 0.22;
      const points = axes.map((axis, i) => point(i, axis.scaled[player], y));
      line(points, color, true);
      const triangles = points.flatMap((p, i) => [0, y, 0, ...p.toArray(), ...points[(i + 1) % points.length].toArray()]);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles, 3));
      scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })));
    });
    const draw = () => renderer.render(scene, camera);
    function resize() {
      const { clientWidth: w, clientHeight: h } = host!;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    controls.addEventListener("change", draw);
    renderer.domElement.addEventListener("webglcontextlost", onUnavailable);
    resize();
    return () => {
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", onUnavailable);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) object.geometry.dispose();
        if ("material" in object && object.material instanceof THREE.Material) object.material.dispose();
      });
      textures.forEach(t => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [axes, colors, onUnavailable]);
  return <div ref={mount} role="img" aria-label="Rotatable 3D player radar. Exact values follow in the table." className="h-72 w-full cursor-grab active:cursor-grabbing sm:h-96" />;
}
