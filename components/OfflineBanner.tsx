'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export default function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setIsOnline(navigator.onLine);
    });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="w-full bg-[#B91C1C] text-white px-4 py-2 text-[13px] font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>Hors ligne</span>
    </div>
  );
}
