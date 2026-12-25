'use client';

import React from 'react';

interface RobuxCubeProps {
  variant?: 'single' | 'double' | 'stack' | 'mega' | 'frosted' | 'brand';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function DarkTile({
  className = '',
  innerClassName = '',
}: {
  className?: string;
  innerClassName?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`shrink-0 aspect-square rounded-[22%] bg-gradient-to-br from-[#525866] via-[#2B303A] to-[#111419] shadow-[0_10px_20px_-6px_rgba(15,23,42,0.52),inset_0_1px_1px_rgba(255,255,255,0.45)] flex items-center justify-center ${className}`}
    >
      <div
        className={`aspect-square rounded-[18%] bg-gradient-to-br from-[#F8FAFC] to-[#CBD5E1] shadow-[inset_0_1px_3px_rgba(15,23,42,0.45)] ${innerClassName}`}
      />
    </div>
  );
}

export function RobuxCube({
  variant = 'single',
  size = 'md',
  className = '',
}: RobuxCubeProps) {
  if (variant === 'brand') {
    const dim =
      size === 'sm' ? 'w-9 h-9 rounded-xl' : 'w-11 h-11 rounded-[14px]';
    return (
      <div
        aria-hidden="true"
        className={`relative shrink-0 aspect-square flex items-center justify-center bg-gradient-to-br from-[#5CA8FF] via-[#2575FC] to-[#1351D8] shadow-[0_6px_16px_-4px_rgba(28,110,242,0.5),inset_0_1px_1px_rgba(255,255,255,0.6)] ${dim} ${className}`}
      >
        <div className="w-[54%] h-[54%] rotate-[14deg] rounded-[22%] bg-white shadow-[0_2px_6px_rgba(15,23,42,0.2)] flex items-center justify-center">
          <div className="w-[34%] h-[34%] rounded-[18%] bg-[#1C6EF2]" />
        </div>
      </div>
    );
  }

  if (variant === 'frosted') {
    return (
      <div
        aria-hidden="true"
        className={`relative w-28 h-28 sm:w-40 sm:h-40 flex items-center justify-center shrink-0 ${className}`}
      >
        <div className="absolute w-24 h-24 sm:w-36 sm:h-36 rounded-[24px] sm:rounded-[28px] rotate-[28deg] translate-x-2 translate-y-1.5 bg-gradient-to-br from-white/45 via-sky-200/35 to-blue-400/35 border border-white/60 backdrop-blur-md shadow-[0_18px_36px_-12px_rgba(37,99,235,0.28)]" />
        <div className="absolute w-22 h-22 sm:w-32 sm:h-32 rounded-[22px] sm:rounded-[26px] rotate-[8deg] -translate-x-2.5 -translate-y-1.5 bg-gradient-to-br from-white/55 via-sky-100/40 to-blue-300/35 border border-white/70 backdrop-blur-md" />
        <div className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-[18px] sm:rounded-[22px] rotate-[18deg] bg-gradient-to-br from-white via-[#F1F6FF] to-[#D8E7FF] border border-white shadow-[0_16px_32px_-10px_rgba(28,110,242,0.38),inset_0_2px_4px_rgba(255,255,255,0.95)] flex items-center justify-center">
          <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-[5px] sm:rounded-[6px] bg-gradient-to-br from-[#6EA8FE] to-[#3B82F6] shadow-[inset_0_2px_4px_rgba(15,23,42,0.22)]" />
        </div>
      </div>
    );
  }

  const sizeMap = {
    xs: { box: 'w-7 h-7', tile: 'w-5 h-5', inner: 'w-[6px] h-[6px]' },
    sm: { box: 'w-9 h-9', tile: 'w-6 h-6', inner: 'w-[7px] h-[7px]' },
    md: { box: 'w-12 h-12', tile: 'w-9 h-9', inner: 'w-2.5 h-2.5' },
    lg: { box: 'w-28 h-20', tile: 'w-12 h-12', inner: 'w-3.5 h-3.5' },
    xl: { box: 'w-40 h-28', tile: 'w-18 h-18', inner: 'w-5 h-5' },
  }[size];

  if (variant === 'single') {
    return (
      <div
        className={`relative shrink-0 flex items-center justify-center ${sizeMap.box} ${className}`}
      >
        <DarkTile
          className={`${sizeMap.tile} rotate-[14deg]`}
          innerClassName={sizeMap.inner}
        />
      </div>
    );
  }

  if (variant === 'double') {
    return (
      <div
        className={`relative shrink-0 flex items-center justify-center ${sizeMap.box} ${className}`}
      >
        <DarkTile
          className={`${sizeMap.tile} absolute -translate-x-[34%] -translate-y-[8%] rotate-[15deg] opacity-95`}
          innerClassName={sizeMap.inner}
        />
        <DarkTile
          className={`${sizeMap.tile} absolute translate-x-[34%] translate-y-[10%] rotate-[14deg]`}
          innerClassName={sizeMap.inner}
        />
      </div>
    );
  }

  if (variant === 'stack') {
    return (
      <div
        className={`relative shrink-0 flex items-center justify-center ${sizeMap.box} ${className}`}
      >
        <DarkTile
          className={`${sizeMap.tile} absolute -translate-x-[34%] translate-y-[6%] rotate-[16deg] scale-[0.88] opacity-85`}
          innerClassName={sizeMap.inner}
        />
        <DarkTile
          className={`${sizeMap.tile} absolute translate-x-[26%] -translate-y-[12%] rotate-[12deg] scale-[0.9] opacity-90`}
          innerClassName={sizeMap.inner}
        />
        <DarkTile
          className={`${sizeMap.tile} absolute translate-x-[4%] translate-y-[10%] rotate-[14deg]`}
          innerClassName={sizeMap.inner}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 flex items-center justify-center ${sizeMap.box} ${className}`}
    >
      <DarkTile
        className={`${sizeMap.tile} absolute -translate-x-[38%] translate-y-[2%] rotate-[18deg] scale-[0.85] opacity-85`}
        innerClassName={sizeMap.inner}
      />
      <DarkTile
        className={`${sizeMap.tile} absolute translate-x-[38%] -translate-y-[2%] rotate-[10deg] scale-[0.85] opacity-85`}
        innerClassName={sizeMap.inner}
      />
      <DarkTile
        className={`${sizeMap.tile} absolute -translate-x-[4%] -translate-y-[14%] rotate-[14deg] scale-[0.92] opacity-95`}
        innerClassName={sizeMap.inner}
      />
      <DarkTile
        className={`${sizeMap.tile} absolute translate-x-[6%] translate-y-[12%] rotate-[14deg]`}
        innerClassName={sizeMap.inner}
      />
    </div>
  );
}
