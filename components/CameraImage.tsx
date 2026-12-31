'use client';

import React, { useState } from 'react';
import { VideoOff } from 'lucide-react';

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
        className="w-full h-full flex items-center justify-center bg-[#F3F4F6] text-[#6B7280]"
        role="img"
        aria-label={alt}
      >
        <VideoOff className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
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
