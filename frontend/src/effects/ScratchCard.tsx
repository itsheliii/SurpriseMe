// Scratch-off foil. Rub it with a mouse or finger; at about half cleared it opens.
import { useEffect, useRef, type ReactNode } from "react";
import { playScratchTick } from "./sound";

export function ScratchCard({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const finished = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    ctx.scale(ratio, ratio);

    const foil = ctx.createLinearGradient(0, 0, width, height);
    foil.addColorStop(0, "#e2b755");
    foil.addColorStop(0.5, "#f8e7ab");
    foil.addColorStop(1, "#c4912f");
    ctx.fillStyle = foil;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(31, 58, 51, 0.6)";
    ctx.font = "700 22px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Scratch to reveal", width / 2, height / 2);

    let last: { x: number; y: number } | null = null;
    let lastTick = 0;
    let lastCheck = 0;

    const point = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const cleared = () => {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < pixels.length; i += 64) { total += 1; if (pixels[i] === 0) clear += 1; }
      return total ? clear / total : 0;
    };
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      ctx.clearRect(0, 0, width, height);
      doneRef.current();
    };
    const scratch = (event: PointerEvent) => {
      if (!last || finished.current) return;
      const next = point(event);
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 44;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      last = next;
      const now = performance.now();
      if (now - lastTick > 90) { lastTick = now; playScratchTick(); }
      if (now - lastCheck > 150) { lastCheck = now; if (cleared() > 0.5) finish(); }
    };
    const down = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      last = point(event);
      playScratchTick();
      scratch(event);
    };
    const up = () => { last = null; if (cleared() > 0.5) finish(); };

    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", scratch);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", scratch);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  return <div className="scratch-card">
    <div className="scratch-under">{children}</div>
    <canvas ref={canvasRef} className="scratch-foil" aria-hidden="true" />
  </div>;
}
