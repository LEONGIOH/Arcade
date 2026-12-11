import React, { useRef, useState } from 'react';

export type SkillKind = 'bump' | 'spike' | 'set' | 'dive' | 'jump';

interface SkillActionCardProps {
  kind: SkillKind;
  label: string;
  keyBadge: string;
  activeGlow?: boolean;
  disabled?: boolean;
  onTrigger: () => void;
}

const SkillArt: React.FC<{ kind: SkillKind }> = ({ kind }) => {
  if (kind === 'bump') {
    return (
      <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
        <circle cx="44" cy="18" r="9" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2.2" />
        <path d="M37 15 Q44 18 51 14 M41 10 Q45 18 42 26" stroke="#94A3B8" strokeWidth="1.5" fill="none" />
        <rect x="17" y="13" width="13" height="13" rx="3" fill="#FDBA74" stroke="#0F172A" strokeWidth="2" />
        <path d="M16 17 L31 17 L30 12 L17 12 Z" fill="#991B1B" />
        <rect x="14" y="27" width="18" height="22" rx="3" fill="#0F172A" stroke="#F97316" strokeWidth="1.5" />
        <path d="M18 28 L23 36 L28 28" fill="#F97316" />
        <rect x="26" y="24" width="15" height="7" rx="2.5" transform="rotate(-24 26 24)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === 'spike') {
    return (
      <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
        {/* Dynamic Overhead Smash Spark */}
        <path d="M46 10 L55 18 L48 25" fill="none" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="43" cy="20" r="8.5" fill="#FACC15" stroke="#0F172A" strokeWidth="2.2" />
        <rect x="16" y="16" width="12" height="12" rx="3" fill="#FDBA74" stroke="#0F172A" strokeWidth="2" />
        <rect x="14" y="29" width="17" height="20" rx="3" fill="#0F172A" stroke="#FBBF24" strokeWidth="1.6" />
        {/* Raised overhead spiking arm */}
        <rect x="24" y="8" width="7" height="19" rx="2.5" transform="rotate(28 24 8)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === 'set') {
    return (
      <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
        <circle cx="32" cy="15" r="9" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2.2" />
        <path d="M24 14 Q32 17 40 13 M31 7 Q34 15 30 23" stroke="#94A3B8" strokeWidth="1.5" fill="none" />
        <rect x="14" y="20" width="7" height="17" rx="2.5" transform="rotate(-18 14 20)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.6" />
        <rect x="43" y="18" width="7" height="17" rx="2.5" transform="rotate(18 43 18)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.6" />
        <rect x="25" y="27" width="14" height="13" rx="3" fill="#FDBA74" stroke="#0F172A" strokeWidth="2" />
        <rect x="24" y="25" width="16" height="5" rx="2" fill="#451A03" />
        <rect x="21" y="41" width="22" height="15" rx="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'dive') {
    return (
      <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
        <path d="M6 34 L16 34 M8 41 L18 41" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
        <rect x="15" y="34" width="14" height="7" rx="2.5" fill="#1E293B" stroke="#0F172A" strokeWidth="1.5" />
        <rect x="26" y="31" width="17" height="11" rx="2.5" fill="#0F172A" stroke="#F97316" strokeWidth="1.5" />
        <rect x="42" y="27" width="10" height="10" rx="2.5" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.8" />
        <rect x="45" y="36" width="14" height="6" rx="2.5" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.6" />
        <circle cx="51" cy="18" r="6.5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
      <path
        d="M20 20 L32 10 L44 20"
        fill="none"
        stroke="#38BDF8"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="26" y="21" width="12" height="12" rx="3" fill="#FDBA74" stroke="#0F172A" strokeWidth="2" />
      <rect x="22" y="34" width="20" height="15" rx="3" fill="#1D4ED8" stroke="#38BDF8" strokeWidth="1.5" />
      <rect x="14" y="23" width="6.5" height="15" rx="2.5" transform="rotate(-20 14 23)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.5" />
      <rect x="44" y="21" width="6.5" height="15" rx="2.5" transform="rotate(20 44 21)" fill="#FDBA74" stroke="#0F172A" strokeWidth="1.5" />
    </svg>
  );
};

export const SkillActionCard: React.FC<SkillActionCardProps> = ({
  kind,
  label,
  keyBadge,
  activeGlow = false,
  disabled = false,
  onTrigger,
}) => {
  const activePointersRef = useRef<Set<number>>(new Set());
  const [pressed, setPressed] = useState(false);

  const releasePointer = (pointerId: number, el: HTMLElement) => {
    if (el.hasPointerCapture?.(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
    activePointersRef.current.delete(pointerId);
    if (activePointersRef.current.size === 0) {
      setPressed(false);
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (disabled) return;
        activePointersRef.current.add(e.pointerId);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setPressed(true);
        onTrigger();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        releasePointer(e.pointerId, e.currentTarget);
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        releasePointer(e.pointerId, e.currentTarget);
      }}
      className={`relative group flex flex-col items-center justify-end w-[58px] h-[68px] sm:w-[76px] sm:h-[86px] rounded-xl border-2 transition-transform select-none touch-none overflow-hidden cursor-pointer ${
        pressed ? 'scale-95 brightness-125' : ''
      } ${
        activeGlow || pressed
          ? 'bg-gradient-to-b from-[#7C2D12]/90 via-[#431407]/90 to-[#F97316]/75 border-[#FBBF24] shadow-[0_0_16px_rgba(249,115,22,0.65)]'
          : 'bg-gradient-to-b from-[#1C1613]/85 via-[#291B12]/85 to-[#7C2D12]/80 border-[#EA580C]/85 hover:border-[#FBBF24]'
      }`}
    >
      <span className="absolute -top-0.5 -left-0.5 px-1.5 py-0.5 rounded-br-lg bg-[#E2E8F0] text-[#0F172A] font-mono font-extrabold text-[9px] sm:text-[10px] leading-none shadow pointer-events-none">
        {keyBadge}
      </span>

      <div className="flex-1 flex items-center justify-center pt-1.5 pointer-events-none">
        <SkillArt kind={kind} />
      </div>

      <span
        className="w-full pb-1 text-center font-display font-black uppercase tracking-wider text-[10px] sm:text-xs text-white leading-none pointer-events-none"
        style={{ textShadow: '0 1.5px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }}
      >
        {label}
      </span>
    </button>
  );
};
