import React from 'react';
import { CheckIcon, CopyLinkIcon } from './WebIcons';

interface ShareLinkButtonProps {
  copied: boolean;
  onCopy: () => void;
  label?: string;
  copiedLabel?: string;
}

export function ShareLinkButton({
  copied,
  onCopy,
  label = 'Sao chép link album',
  copiedLabel = 'Đã chép link album',
}: ShareLinkButtonProps) {
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-live="polite"
      className={`min-h-[40px] px-4 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-2 transition-[background-color,border-color,color,box-shadow,transform] active:scale-[0.97] cursor-pointer shrink-0 ${
        copied
          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
          : 'bg-white hover:bg-stone-50 border-stone-200/95 hover:border-stone-300 text-stone-900 shadow-2xs hover:shadow-xs'
      }`}
    >
      {copied ? (
        <>
          <CheckIcon className="w-3.5 h-3.5 text-white" />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <CopyLinkIcon className="w-3.5 h-3.5 text-stone-600" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
