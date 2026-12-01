"use client";

import { useEffect, useRef } from "react";
import { OrthographicCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Projection } from "@/lib/positionAnalysis";

// Project the 3D scene onto a canvas so the point map also works without a GPU.
export default function PlayerCloud({ model, active, select }: {
  model: Projection; active: number; select: (index: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const selected = useRef(active);
  const repaint = useRef<() => void>(() => {});
  useEffect(() => { selected.current = active; repaint.current(); }, [active]);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const camera = new OrthographicCamera(-2,2,2,-2,0.01,50);
    camera.position.set(2,1.6,3);
    const controls = new OrbitControls(camera,el);
    controls.enablePan = false;
    controls.minZoom = 0.7;
    controls.maxZoom = 6;
    controls.update();
    const extent = model.points.reduce((m,p) => Math.max(m,Math.hypot(...p.coords)),0) || 1;
    const points = model.points.map(({coords,player},i) => ({
      v:new Vector3(coords[0], coords[2], coords[1]).divideScalar(extent),
      i, score:player.calculated_score, x:0, y:0, z:0,
    }));
    const order = [...points];
    const tmp = new Vector3();
    let w=1, h=1;
    const a = new Vector3(), b = new Vector3();
    function draw() {
      if (!ctx || !el) return;
      const style = getComputedStyle(el);
      ctx.clearRect(0,0,w,h);
      camera.updateMatrixWorld();
      const px = (v: Vector3) => (v.x+1)*w/2;
      const py = (v: Vector3) => (1-v.y)*h/2;
      const line = (from: Vector3, to: Vector3) => {
        from.project(camera); to.project(camera);
        ctx.beginPath(); ctx.moveTo(px(from),py(from)); ctx.lineTo(px(to),py(to)); ctx.stroke();
      };
      ctx.strokeStyle=style.getPropertyValue("--border");
      for(let n=-4;n<=4;n++){
        line(a.set(n/4,-0.6,-1), b.set(n/4,-0.6,1));
        line(a.set(-1,-0.6,n/4), b.set(1,-0.6,n/4));
      }
      ctx.strokeStyle=style.getPropertyValue("--muted-foreground");
      ctx.fillStyle=ctx.strokeStyle;
      ctx.font="600 12px system-ui";
      [[1,0,0],[0,0,1],[0,1,0]].forEach(([x,y,z],i) => {
        if(i>=model.variance.length) return;
        line(a.set(-x,-y,-z),b.set(x,y,z));
        ctx.fillText("PC"+(i+1), Math.max(3,Math.min(w-30,px(b)+2)), Math.max(14,Math.min(h-4,py(b))));
      });
      for(const p of points){
        tmp.copy(p.v).project(camera);
        p.x=px(tmp); p.y=py(tmp); p.z=tmp.z;
      }
      const colors = ["--muted-foreground","--chart-1","--primary"].map(k => style.getPropertyValue(k));
      order.sort((a,b)=>b.z-a.z);
      for(const p of order){
        ctx.fillStyle=p.score===null ? colors[0] : p.score>=750 ? colors[2] : p.score>=400 ? colors[1] : colors[0];
        ctx.globalAlpha=0.8;
        ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      const chosen=points[selected.current];
      if(chosen){
        ctx.strokeStyle=style.getPropertyValue("--foreground");
        ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(chosen.x,chosen.y,7,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;
      }
    }
    function resize(){
      if(!el || !ctx) return;
      w=el.clientWidth; h=el.clientHeight;
      if(!w||!h) return;
      const ratio=Math.min(devicePixelRatio,2);
      el.width=Math.round(w*ratio); el.height=Math.round(h*ratio); ctx.setTransform(ratio,0,0,ratio,0,0);
      const unit=1.16;
      camera.left=-unit*Math.max(1,w/h); camera.right=-camera.left;
      camera.top=unit*Math.max(1,h/w);camera.bottom=-camera.top;
      camera.updateProjectionMatrix();draw();
    }
    let downX=0,downY=0;
    const down=(e:PointerEvent)=>{downX=e.clientX;downY=e.clientY;};
    const up=(e:PointerEvent)=>{
      if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)return;
      const rect=el.getBoundingClientRect();
      let best=12, hit=-1;
      for(const p of order){
        const d=Math.hypot(p.x-(e.clientX-rect.left),p.y-(e.clientY-rect.top));
        if(d<=best){best=d;hit=p.i;}
      }
      if(hit>=0)select(hit);
    };
    const observer=new ResizeObserver(resize);
    observer.observe(el);
    const theme=new MutationObserver(draw);
    theme.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
    controls.addEventListener("change",draw);
    el.addEventListener("pointerdown",down);el.addEventListener("pointerup",up);
    repaint.current=draw;resize();
    return ()=>{
      repaint.current=()=>{};observer.disconnect();theme.disconnect();controls.dispose();
      el.removeEventListener("pointerdown",down);el.removeEventListener("pointerup",up);
    };
  },[model,select]);
  return <canvas ref={canvas} aria-label="3D position map. Select a dot or choose a player from the list." className="block h-72 w-full cursor-grab touch-none active:cursor-grabbing sm:h-96"/>;
}
