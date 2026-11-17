import React from 'react';

interface GalleryStatusCardProps {
  icon: React.ReactNode;
  badgeLabel: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}

/**
 * Shared empty/standby/ended state card template so gallery status views stay consistent without duplicate markup.
 */
export function GalleryStatusCard({
  icon,
  badgeLabel,
  title,
  description,
  actions,
}: GalleryStatusCardProps) {
  return (
    <div className="py-14 sm:py-20 px-5 rounded-3xl bg-white border border-stone-200/90 shadow-2xs text-center flex flex-col items-center justify-center mt-2 max-w-lg mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-stone-100 border border-stone-200/80 flex items-center justify-center text-stone-700 mb-3.5 shadow-2xs">
        {icon}
      </div>

      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 border border-stone-200 mb-2">
        <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
        <span>{badgeLabel}</span>
      </div>

      <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 tracking-tight">
        {title}
      </h2>

      <p className="text-xs sm:text-sm text-stone-600 mt-2 leading-relaxed max-w-md">
        {description}
      </p>

      {actions && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
          {actions}
        </div>
      )}
    </div>
  );
}
