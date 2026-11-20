'use client';

import React from 'react';
import { CheckIcon, FilterPaletteIcon } from './WebIcons';
import {
  PHOTO_FILTER_PRESETS,
  buildCssFilterString,
  getPhotoFilterPreset,
  type PhotoFilterId,
} from '@/lib/photoFilters';

interface FilterStripProps {
  selectedFilter: PhotoFilterId;
  intensity: number;
  previewImageUrl?: string;
  onSelectFilter: (filterId: PhotoFilterId) => void;
  onChangeIntensity: (value: number) => void;
  variant?: 'light' | 'dark';
  compact?: boolean;
}

const PRESET_SHORT_LABEL: Record<PhotoFilterId, string> = {
  original: 'Ảnh gốc',
  skin_soft: 'Da mịn',
  clean_airy: 'Trong trẻo',
  korean: 'Hàn Quốc',
  film_warm: 'Film ấm',
  cinematic: 'Cinema',
  bw: 'Đen trắng',
};

function SampleStudioPreview({ filter }: { filter: string }) {
  return (
    <div
      aria-hidden="true"
      style={{ filter }}
      className="w-full h-full bg-linear-to-br from-rose-200 via-amber-100 to-sky-200 relative overflow-hidden flex items-end justify-center"
    >
      <div className="w-6 h-6 rounded-full bg-amber-800/20 absolute top-1.5 left-1.5 blur-[2px]" />
      <div className="w-5 h-5 rounded-full bg-stone-700/75 mb-3" />
      <div className="w-9 h-4 rounded-t-full bg-stone-800/80 absolute bottom-0" />
    </div>
  );
}

export function FilterStrip({
  selectedFilter,
  intensity,
  previewImageUrl,
  onSelectFilter,
  onChangeIntensity,
  variant = 'light',
  compact = false,
}: FilterStripProps) {
  const isDark = variant === 'dark';
  const activePreset = getPhotoFilterPreset(selectedFilter);

  return (
    <section
      aria-label="Bộ lọc màu nhanh cho ảnh"
      className={`w-full rounded-2xl border p-3 sm:p-3.5 transition ${
        isDark
          ? 'bg-white/8 border-white/15 text-white'
          : 'bg-white border-stone-200/95 text-stone-900 shadow-2xs'
      }`}
    >
      {!compact && (
        <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <FilterPaletteIcon
              className={`w-4 h-4 ${
                isDark ? 'text-emerald-400' : 'text-stone-700'
              }`}
            />
            <span className="text-xs font-extrabold tracking-tight">
              Bộ lọc màu Studio
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                selectedFilter === 'original'
                  ? isDark
                    ? 'bg-white/12 text-white/80'
                    : 'bg-stone-100 text-stone-600'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {activePreset.label}
              {selectedFilter !== 'original' ? ` • ${intensity}%` : ''}
            </span>
          </div>

          {selectedFilter !== 'original' && (
            <button
              type="button"
              onClick={() => onSelectFilter('original')}
              className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                isDark
                  ? 'bg-white/12 hover:bg-white/22 text-white'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
              }`}
            >
              Về ảnh gốc
            </button>
          )}
        </div>
      )}

      {/* Responsive thumbnail card grid — fits all 7 presets without horizontal clipping */}
      <div
        role="group"
        aria-label="Chọn preset màu nhanh"
        className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 sm:gap-2"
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
              className={`group flex flex-col items-center gap-1 p-1 rounded-xl border transition-[background-color,border-color,transform] active:scale-[0.97] cursor-pointer min-w-0 ${
                isDark
                  ? isActive
                    ? 'bg-white/18 border-white ring-1 ring-white/80'
                    : 'bg-white/5 hover:bg-white/12 border-white/12'
                  : isActive
                    ? 'bg-stone-900 border-stone-900 text-white shadow-xs'
                    : 'bg-stone-50/90 hover:bg-stone-100 border-stone-200/80 text-stone-800'
              }`}
            >
              <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-stone-200">
                {previewImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewImageUrl}
                    alt=""
                    aria-hidden="true"
                    style={{ filter: thumbFilter }}
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <SampleStudioPreview filter={thumbFilter} />
                )}
                {isActive && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <CheckIcon className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>

              <span
                className={`text-[11px] font-bold leading-tight whitespace-nowrap truncate max-w-full px-0.5 ${
                  isActive
                    ? 'text-white'
                    : isDark
                      ? 'text-white/85'
                      : 'text-stone-800'
                }`}
              >
                {PRESET_SHORT_LABEL[preset.id]}
              </span>
            </button>
          );
        })}
      </div>

      {selectedFilter !== 'original' && (
        <div
          className={`mt-2.5 flex items-center gap-3 px-3 py-2 rounded-xl border text-xs font-bold ${
            isDark
              ? 'bg-white/8 border-white/15 text-white/95'
              : 'bg-stone-50 border-stone-200/90 text-stone-800'
          }`}
        >
          <span className="shrink-0">Độ đậm màu</span>
          <input
            type="range"
            min={15}
            max={100}
            step={5}
            value={intensity}
            aria-label="Cường độ bộ lọc"
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            className="w-full h-2 accent-emerald-600 cursor-pointer"
          />
          <span className="tabular-nums w-9 text-right shrink-0">
            {intensity}%
          </span>
        </div>
      )}
    </section>
  );
}
