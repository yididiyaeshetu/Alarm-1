import { useState } from 'react';

interface BrandEmblemProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandEmblem({ size = 'md', className = '' }: BrandEmblemProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 rounded-xl'
      : size === 'lg'
        ? 'w-28 h-28 sm:w-32 sm:h-32 rounded-3xl'
        : 'w-16 h-16 rounded-2xl';

  if (failed) {
    return (
      <div
        className={`${dims} bg-[#121212] flex items-center justify-center border border-[#D6A84F]/40 shrink-0 ${className}`}
        aria-label="WAKE THE BEAST emblem"
      >
        <svg viewBox="0 0 64 64" className="w-2/3 h-2/3" fill="none" aria-hidden="true">
          <path
            d="M14 48L18 18L28 28L32 14L36 28L46 18L50 48L32 54L14 48Z"
            stroke="#D6A84F"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M24 36L32 42L40 36" stroke="#FF5A1F" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`${dims} overflow-hidden bg-[#121212] shrink-0 shadow-lg shadow-black/15 ${className}`}>
      <img
        src="/src/assets/images/beast_crest_1797286695191.jpg"
        alt="WAKE THE BEAST geometric wolf emblem"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
