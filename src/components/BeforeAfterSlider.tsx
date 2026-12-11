import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { BeforeAfterPair, Language } from '../types/platform';
import { MediaImage } from './MediaImage';

interface BeforeAfterSliderProps {
  pair: BeforeAfterPair;
  language: Language;
}

export function BeforeAfterSlider({ pair, language }: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(4, Math.min(96, raw));
    setPercent(clamped);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      setDragging(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const beforeLabel = language === 'en' ? pair.beforeLabelEn : pair.beforeLabelAr;
  const afterLabel = language === 'en' ? pair.afterLabelEn : pair.afterLabelAr;
  const durationBadge = language === 'en' ? pair.durationBadgeEn : pair.durationBadgeAr;

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative aspect-[16/10] sm:aspect-[16/9] w-full rounded-xl overflow-hidden border border-white/15 bg-[#0E1014] select-none touch-none cursor-ew-resize"
      >
        {/* Base Layer: AFTER (Right / Revealed side) */}
        <MediaImage
          src={pair.afterImageUrl}
          alt={afterLabel}
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {/* Clipped Top Layer: BEFORE (Left side up to percent%) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <MediaImage
            src={pair.beforeImageUrl}
            alt={beforeLabel}
            draggable={false}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Corner Labels */}
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-md bg-[#0E1014]/85 border border-white/15 text-xs font-semibold text-neutral-100 pointer-events-none backdrop-blur-sm">
          {beforeLabel}
        </div>
        <div className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-md bg-[#F5B800]/95 text-xs font-bold text-[#0E1014] pointer-events-none">
          {afterLabel}
        </div>

        {/* Bottom Technical Spec Strip */}
        <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded bg-[#0E1014]/80 border border-white/10 text-[11px] font-semibold text-neutral-200 backdrop-blur-sm">
            {durationBadge}
          </span>
          <span className="px-2.5 py-1 rounded bg-[#0E1014]/80 border border-white/10 text-[11px] font-mono-num text-[#F5B800] backdrop-blur-sm">
            {pair.gaugeSpec}
          </span>
        </div>

        {/* Vertical Split Line & Draggable Handle */}
        <div
          className="absolute top-0 bottom-0 z-20 w-0.5 bg-[#F5B800] pointer-events-none"
          style={{ left: `${percent}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[#F5B800] text-[#0E1014] border-2 border-[#0E1014] flex items-center justify-center shadow-lg">
            <MoveHorizontal className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Keyboard / Fine-grained Accessible Range Slider */}
      <div className="flex items-center gap-3 px-1" dir="ltr">
        <span className="text-[11px] font-mono-num text-neutral-400 shrink-0">
          {language === 'en' ? 'BEFORE' : 'قبل'}
        </span>
        <input
          type="range"
          min={4}
          max={96}
          value={Math.round(percent)}
          onChange={(e) => setPercent(Number(e.target.value))}
          aria-label={language === 'en' ? 'Before and after comparison slider' : 'مؤشر المقارنة بين قبل وبعد'}
          className="flex-1 accent-[#F5B800] cursor-pointer h-1.5 bg-white/15 rounded-lg"
        />
        <span className="text-[11px] font-mono-num text-[#F5B800] font-semibold shrink-0">
          {language === 'en' ? 'AFTER' : 'بعد'}
        </span>
      </div>
    </div>
  );
}
