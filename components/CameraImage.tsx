'use client';

import React, { useState } from 'react';
import { Camera } from 'lucide-react';

interface CameraImageProps {
  src: string;
  alt: string;
  className?: string;
}

export default function CameraImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
}: CameraImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#141923] text-slate-300 px-4 text-center"
        role="img"
        aria-label={alt}
      >
        <Camera className="w-7 h-7 text-slate-400" strokeWidth={1.6} aria-hidden="true" />
        <span className="text-xs font-medium text-slate-300 line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
