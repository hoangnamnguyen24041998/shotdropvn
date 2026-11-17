'use client';

import React from 'react';
import {
  PHOTO_FILTER_PRESETS,
  buildCssFilterString,
  type PhotoFilterId,
} from '@/lib/photoFilters';

interface FilterStripProps {
  selectedFilter: PhotoFilterId;
  intensity: number;
  previewImageUrl?: string;
  onSelectFilter: (filterId: PhotoFilterId) => void;
  onChangeIntensity: (value: number) => void;
  variant?: 'light' | 'dark';
}

export function FilterStrip({
  selectedFilter,
  intensity,
  previewImageUrl,
  onSelectFilter,
  onChangeIntensity,
  variant = 'light',
}: FilterStripProps) {
  const isDark = variant === 'dark';

  return (
    <div className="flex flex-col gap-2 min-w-0 flex-1">
      <div
        role="group"
        aria-label="Chọn bộ lọc màu nhanh cho ảnh"
        className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {PHOTO_FILTER_PRESETS.map((preset) => {
          const isActive = selectedFilter === preset.id;
          const thumbFilter = buildCssFilterString(
            preset.id,
            isActive ? intensity : 85
          );
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectFilter(preset.id)}
              className={`min-h-[40px] pl-1.5 pr-3 py-1 rounded-full border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-all active:scale-[0.97] cursor-pointer shrink-0 ${
                isDark
                  ? isActive
                    ? 'bg-white border-white text-stone-950 shadow-sm'
                    : 'bg-white/12 hover:bg-white/20 border-white/20 text-white'
                  : isActive
                    ? 'bg-stone-900 border-stone-900 text-white shadow-xs'
                    : 'bg-white hover:bg-stone-100 border-stone-200/95 text-stone-800 shadow-2xs'
              }`}
            >
              {previewImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewImageUrl}
                  alt=""
                  aria-hidden="true"
                  style={{ filter: thumbFilter }}
                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-black/15"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full shrink-0 border ${
                    isActive && !isDark ? 'border-white/50' : 'border-black/15'
                  } ${preset.swatchClass}`}
                />
              )}
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {selectedFilter !== 'original' && (
        <div
          className={`flex items-center gap-2.5 px-3 py-1.5 rounded-full border text-[11px] font-bold max-w-xs ${
            isDark
              ? 'bg-white/10 border-white/15 text-white/90'
              : 'bg-white border-stone-200/90 text-stone-700 shadow-2xs'
          }`}
        >
          <span className="shrink-0">Độ đậm</span>
          <input
            type="range"
            min={15}
            max={100}
            step={5}
            value={intensity}
            aria-label="Cường độ bộ lọc"
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            className="w-full h-1.5 accent-emerald-600 cursor-pointer"
          />
          <span className="tabular-nums w-8 text-right shrink-0">
            {intensity}%
          </span>
        </div>
      )}
    </div>
  );
}
