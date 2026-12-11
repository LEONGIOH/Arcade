import React, { useRef, useState } from 'react';

interface MobileJoystickProps {
  onChange: (x: number, y: number) => void;
  size?: number;
  label?: string;
}

export const MobileJoystick: React.FC<MobileJoystickProps> = ({
  onChange,
  size = 112,
  label = 'Bewegen',
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const maxRadius = size * 0.34;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    const nx = dx / maxRadius;
    const ny = dy / maxRadius;
    setKnob({ x: dx, y: dy, active: true });
    onChange(Math.abs(nx) < 0.12 ? 0 : nx, Math.abs(ny) < 0.12 ? 0 : ny);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pointerIdRef.current !== null) return;
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          reset();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          reset();
        }}
        style={{ width: size, height: size }}
        className="relative rounded-full bg-[#0E1218] border-2 border-white/15 touch-none flex items-center justify-center"
        aria-label={label}
      >
        {/* Crosshair guide */}
        <div className="absolute inset-x-4 h-px bg-white/10 pointer-events-none" />
        <div className="absolute inset-y-4 w-px bg-white/10 pointer-events-none" />

        {/* Thumb Knob */}
        <div
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
          className={`w-11 h-11 rounded-full border-2 transition-colors pointer-events-none ${
            knob.active
              ? 'bg-[#F97316] border-white/70'
              : 'bg-[#1E293B] border-white/30'
          }`}
        />
      </div>
      <span className="text-[11px] font-medium text-slate-400">{label}</span>
    </div>
  );
};
