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
  copiedLabel = 'Đã chép link!',
}: ShareLinkButtonProps) {
  return (
    <button
      type="button"
      onClick={onCopy}
      className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-stone-100 hover:bg-stone-200/80 text-xs font-bold text-stone-800 border border-stone-200/90 inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
    >
      {copied ? (
        <>
          <CheckIcon className="w-3.5 h-3.5 text-emerald-700" />
          <span className="text-emerald-800">{copiedLabel}</span>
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
