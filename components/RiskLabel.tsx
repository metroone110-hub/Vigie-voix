'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { RiskLevel } from '@/lib/types';
import { getRiskLabel } from '@/lib/security-logic';

interface RiskLabelProps {
  level: RiskLevel;
  size?: 'sm' | 'md';
}

export default function RiskLabel({ level, size = 'md' }: RiskLabelProps) {
  const label = getRiskLabel(level);

  const toneClass =
    level === 'critique'
      ? 'text-[#B91C1C]'
      : level === 'attention'
        ? 'text-[#B45309]'
        : 'text-[#15803D]';

  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${toneClass} ${textSize}`}>
      {level === 'critique' ? (
        <ShieldAlert className={iconSize} strokeWidth={2} aria-hidden="true" />
      ) : level === 'attention' ? (
        <AlertTriangle className={iconSize} strokeWidth={2} aria-hidden="true" />
      ) : (
        <CheckCircle2 className={iconSize} strokeWidth={2} aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
