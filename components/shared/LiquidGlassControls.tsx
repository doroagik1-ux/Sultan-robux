'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Check, ChevronDown, X } from 'lucide-react';

export interface LiquidSelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface LiquidGlassSelectProps<T extends string> {
  id?: string;
  value: T;
  options: LiquidSelectOption<T>[];
  onChange: (next: T) => void;
  ariaLabel?: string;
  testId?: string;
}

export function LiquidGlassSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  testId,
}: LiquidGlassSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected =
    options.find((opt) => opt.value === value) ?? options[0] ?? null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full rounded-xl liquid-glass-input px-3.5 py-2.5 text-sm font-bold text-slate-900 flex items-center justify-between gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          open ? 'ring-2 ring-blue-500/80 border-blue-300' : 'hover:border-blue-300'
        }`}
      >
        <span className="truncate">{selected?.label ?? ''}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#1C6EF2] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={2.2}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-2xl liquid-glass-popover p-1.5 space-y-0.5 max-h-60 overflow-y-auto"
          >
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full rounded-xl px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50/95 text-[#1C6EF2] font-extrabold'
                        : 'text-slate-700 hover:bg-white/90 hover:text-slate-900 font-semibold'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm truncate">{opt.label}</span>
                      {opt.description && (
                        <span className="block text-[11px] font-medium text-slate-500 truncate">
                          {opt.description}
                        </span>
                      )}
                    </span>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-[#1C6EF2] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Check className="w-3 h-3" strokeWidth={2.8} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

interface LiquidGlassSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  testId?: string;
}

export function LiquidGlassSwitch({
  checked,
  onChange,
  ariaLabel,
  testId,
}: LiquidGlassSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className={`relative w-[52px] h-[30px] rounded-full p-[3px] transition-all duration-200 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
        checked
          ? 'bg-gradient-to-r from-[#3B93FF] via-[#1C72F5] to-[#125CE0] shadow-[inset_0_1px_2px_rgba(255,255,255,0.4),0_4px_12px_-3px_rgba(28,110,242,0.45)]'
          : 'bg-slate-200/90 border border-white shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`block w-6 h-6 rounded-full bg-gradient-to-b from-white to-[#F2F7FF] border border-white shadow-[0_3px_8px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,1)] ${
          checked ? 'ml-auto' : 'ml-0'
        }`}
      />
    </button>
  );
}

interface LiquidGlassSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (next: number) => void;
  ariaLabel: string;
  testId?: string;
}

export function LiquidGlassSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  ariaLabel,
  testId,
}: LiquidGlassSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.min(max, Math.max(min, value));
  const percent = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  const updateFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    const snapped = Math.round((raw - min) / step) * step + min;
    const next = Math.min(max, Math.max(min, snapped));
    onChange(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, clamped + step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, clamped - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clamped}
      data-testid={testId}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className="relative h-9 flex items-center select-none touch-none cursor-pointer focus-visible:outline-none group"
    >
      {/* Frosted Liquid Glass Rail */}
      <div className="relative w-full h-3 rounded-full bg-white/85 border border-blue-100/90 shadow-[inset_0_2px_4px_rgba(37,99,235,0.12),0_1px_1px_rgba(255,255,255,0.9)] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#5EA8FF] via-[#2575FC] to-[#125CE0] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)]"
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Tactile Liquid Glass Pill Thumb */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-6 rounded-full bg-gradient-to-b from-white via-[#F6FAFF] to-[#E6F0FF] border border-white shadow-[0_6px_16px_-2px_rgba(28,110,242,0.34),0_2px_6px_rgba(15,23,42,0.14),inset_0_1.5px_1.5px_rgba(255,255,255,1)] flex items-center justify-center transition-transform group-focus-visible:ring-2 group-focus-visible:ring-blue-500 ${
          dragging ? 'scale-110' : 'group-hover:scale-105'
        }`}
        style={{ left: `${percent}%` }}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#3B93FF] to-[#125CE0] shadow-xs" />
      </div>
    </div>
  );
}

interface LiquidGlassConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function LiquidGlassConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'danger',
  onConfirm,
  onCancel,
}: LiquidGlassConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onCancel}
          className="fixed inset-0 z-50 liquid-glass-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm liquid-glass-surface rounded-t-[30px] sm:rounded-[30px] p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  tone === 'danger'
                    ? 'bg-rose-50 text-rose-600 border border-rose-100'
                    : 'bg-blue-50 text-[#1C6EF2] border border-blue-100'
                }`}
              >
                <AlertTriangle className="w-5 h-5" strokeWidth={2} />
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Tutup dialog konfirmasi"
                className="w-9 h-9 rounded-full bg-white/85 border border-slate-200/70 text-slate-600 hover:text-slate-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                {title}
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                {description}
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="w-full sm:flex-1 h-11 rounded-full bg-white/90 hover:bg-white border border-slate-200/80 text-slate-700 text-sm font-bold shrink-0 cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`w-full sm:flex-1 h-11 rounded-full text-white text-sm font-extrabold shrink-0 cursor-pointer ${
                  tone === 'danger'
                    ? 'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 shadow-[0_10px_22px_-6px_rgba(225,29,72,0.45)]'
                    : 'btn-primary-blue'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
