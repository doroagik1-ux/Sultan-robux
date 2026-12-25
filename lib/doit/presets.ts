import type { DoitRail } from '../types';

export interface DoitPresetChannel {
  id: string;
  kind: 'qris' | 'bank';
  rail: DoitRail;
  bankCode?: string;
  name: string;
  shortName: string;
  badge: string;
  sortOrder: number;
}

export const DOIT_PRESET_CHANNELS: DoitPresetChannel[] = [
  {
    id: 'doit-qris',
    kind: 'qris',
    rail: 'qris',
    name: 'QRIS Otomatis',
    shortName: 'QRIS Instan',
    badge: 'Otomatis · Instan',
    sortOrder: 1,
  },
  {
    id: 'doit-va-mandiri',
    kind: 'bank',
    rail: 'va',
    bankCode: 'bmri',
    name: 'Virtual Account Mandiri',
    shortName: 'VA Mandiri',
    badge: 'Otomatis · 24 Jam',
    sortOrder: 2,
  },
  {
    id: 'doit-va-bni',
    kind: 'bank',
    rail: 'va',
    bankCode: 'bnia',
    name: 'Virtual Account BNI',
    shortName: 'VA BNI',
    badge: 'Otomatis · 24 Jam',
    sortOrder: 3,
  },
  {
    id: 'doit-va-bri',
    kind: 'bank',
    rail: 'va',
    bankCode: 'brin',
    name: 'Virtual Account BRI',
    shortName: 'VA BRI',
    badge: 'Otomatis · 24 Jam',
    sortOrder: 4,
  },
  {
    id: 'doit-va-bsi',
    kind: 'bank',
    rail: 'va',
    bankCode: 'bsyi',
    name: 'Virtual Account BSI',
    shortName: 'VA BSI',
    badge: 'Otomatis · 24 Jam',
    sortOrder: 5,
  },
];
