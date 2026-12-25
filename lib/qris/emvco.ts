/**
 * EMVCo MPM / Bank Indonesia QRIS Static-to-Dynamic Converter
 *
 * - Parses TLV (Tag-Length-Value) cleanly without brittle string splits.
 * - Sets Tag 01 (Point of Initiation Method) = "12" (Dynamic QRIS).
 * - Sets/replaces Tag 54 (Transaction Amount) = exact integer Rupiah amount.
 * - Recalculates Tag 63 (CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF).
 */

export interface EmvTlvField {
  tag: string;
  value: string;
}

export interface ParsedQrisInfo {
  valid: boolean;
  error?: string;
  normalizedPayload?: string;
  merchantName: string;
  merchantCity: string;
  nmid: string;
  isStatic: boolean;
  existingAmount: number | null;
  crcValid: boolean;
  fields?: EmvTlvField[];
}

export type DynamicQrisResult =
  | {
      ok: true;
      payload: string;
      amount: number;
      merchantName: string;
      merchantCity: string;
      nmid: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * ISO/IEC 13239 CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF).
 * Standard check value: computeCrc16Ccitt("123456789") === "29B1".
 */
export function computeCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseEmvTlv(payload: string): EmvTlvField[] {
  const fields: EmvTlvField[] = [];
  let cursor = 0;

  while (cursor < payload.length) {
    if (cursor + 4 > payload.length) {
      throw new Error('Format kode QRIS terpotong atau tidak lengkap.');
    }
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      throw new Error('Format kode QRIS tidak sesuai standar EMVCo.');
    }
    const len = Number(lenStr);
    const valStart = cursor + 4;
    const valEnd = valStart + len;
    if (valEnd > payload.length) {
      throw new Error('Panjang data di dalam kode QRIS tidak valid.');
    }
    const value = payload.slice(valStart, valEnd);
    fields.push({ tag, value });
    cursor = valEnd;
  }

  return fields;
}

export function serializeEmvTlv(fields: EmvTlvField[]): string {
  return fields
    .map((field) => {
      const lenStr = String(field.value.length).padStart(2, '0');
      return `${field.tag}${lenStr}${field.value}`;
    })
    .join('');
}

function extractNmidFromFields(fields: EmvTlvField[]): string {
  // Primary QRIS NMID lives in Tag 51 -> sub-tag 02 (ID.CO.QRIS.WWW)
  const tag51 = fields.find((f) => f.tag === '51');
  if (tag51) {
    try {
      const subFields = parseEmvTlv(tag51.value);
      const sub02 = subFields.find((sf) => sf.tag === '02');
      if (sub02?.value) return sub02.value;
    } catch {
      // Fall through to merchant account scan
    }
  }

  // Secondary check across merchant account info tags 26..50
  for (const field of fields) {
    const tagNum = Number(field.tag);
    if (tagNum >= 26 && tagNum <= 50) {
      try {
        const subFields = parseEmvTlv(field.value);
        const nmidCandidate = subFields.find(
          (sf) => sf.tag === '02' && /^ID\d{8,}$/i.test(sf.value)
        );
        if (nmidCandidate?.value) return nmidCandidate.value;
      } catch {
        // Ignore non-TLV sub-fields
      }
    }
  }

  return '';
}

export function parseQrisPayload(rawPayload: string): ParsedQrisInfo {
  const clean = rawPayload.replace(/[\r\n]+/g, '').trim();
  if (!clean || clean.length < 32) {
    return {
      valid: false,
      error: 'Kode QRIS terlalu pendek atau kosong.',
      merchantName: '',
      merchantCity: '',
      nmid: '',
      isStatic: true,
      existingAmount: null,
      crcValid: false,
    };
  }

  let fields: EmvTlvField[];
  try {
    fields = parseEmvTlv(clean);
  } catch (err) {
    return {
      valid: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gambar ini bukan kode QRIS yang valid.',
      merchantName: '',
      merchantCity: '',
      nmid: '',
      isStatic: true,
      existingAmount: null,
      crcValid: false,
    };
  }

  const tag00 = fields.find((f) => f.tag === '00')?.value;
  if (tag00 !== '01') {
    return {
      valid: false,
      error: 'Kode QR ini bukan QRIS pembayaran (format EMV tidak cocok).',
      merchantName: '',
      merchantCity: '',
      nmid: '',
      isStatic: true,
      existingAmount: null,
      crcValid: false,
    };
  }

  const tag58 = fields.find((f) => f.tag === '58')?.value;
  const tag53 = fields.find((f) => f.tag === '53')?.value;
  const hasMerchantTag = fields.some((f) => {
    const num = Number(f.tag);
    return num >= 26 && num <= 51;
  });

  if (!hasMerchantTag && !fields.some((f) => f.tag === '59')) {
    return {
      valid: false,
      error: 'Data merchant QRIS tidak ditemukan di kode QR ini.',
      merchantName: '',
      merchantCity: '',
      nmid: '',
      isStatic: true,
      existingAmount: null,
      crcValid: false,
    };
  }

  if (tag58 && tag58.toUpperCase() !== 'ID' && tag53 && tag53 !== '360') {
    return {
      valid: false,
      error: 'QR ini bukan QRIS Indonesia (mata uang bukan IDR).',
      merchantName: '',
      merchantCity: '',
      nmid: '',
      isStatic: true,
      existingAmount: null,
      crcValid: false,
    };
  }

  const tag01 = fields.find((f) => f.tag === '01')?.value;
  const merchantName = fields.find((f) => f.tag === '59')?.value?.trim() || '';
  const merchantCity = fields.find((f) => f.tag === '60')?.value?.trim() || '';
  const nmid = extractNmidFromFields(fields);

  const tag54 = fields.find((f) => f.tag === '54')?.value;
  const parsedExisting =
    tag54 && /^\d+(\.\d+)?$/.test(tag54) ? Number(tag54) : null;

  const lastField = fields[fields.length - 1];
  let crcValid = false;
  if (lastField?.tag === '63' && lastField.value.length === 4) {
    const bodyWithoutCrcVal = clean.slice(0, clean.length - 4);
    const expectedCrc = computeCrc16Ccitt(bodyWithoutCrcVal);
    crcValid = expectedCrc === lastField.value.toUpperCase();
  }

  return {
    valid: true,
    normalizedPayload: clean,
    merchantName,
    merchantCity,
    nmid,
    isStatic: tag01 !== '12',
    existingAmount: parsedExisting,
    crcValid,
    fields,
  };
}

/**
 * Converts a Static (or existing Dynamic) QRIS payload into a Dynamic QRIS
 * locked to the exact transaction amount in Rupiah (IDR).
 */
export function generateDynamicQris(
  staticPayload: string,
  amountIdr: number
): DynamicQrisResult {
  const safeAmount = Math.round(amountIdr);
  if (!Number.isFinite(safeAmount) || safeAmount < 1 || safeAmount > 999999999) {
    return {
      ok: false,
      error: 'Nominal transaksi QRIS tidak valid.',
    };
  }

  const parsed = parseQrisPayload(staticPayload);
  if (!parsed.valid || !parsed.fields) {
    return {
      ok: false,
      error: parsed.error ?? 'Kode QRIS toko belum valid.',
    };
  }

  // Strip existing Point of Initiation (01), Amount (54), and CRC (63)
  const baseFields = parsed.fields.filter(
    (f) => f.tag !== '01' && f.tag !== '54' && f.tag !== '63'
  );

  // Ensure currency tag 53 (360 = IDR) exists
  const hasTag53 = baseFields.some((f) => f.tag === '53');

  const nextFields: EmvTlvField[] = [];
  let insertedTag01 = false;
  let insertedTag54 = false;
  const amountField: EmvTlvField = { tag: '54', value: String(safeAmount) };

  for (const field of baseFields) {
    if (!insertedTag54 && Number(field.tag) > 54) {
      if (!hasTag53) {
        nextFields.push({ tag: '53', value: '360' });
      }
      nextFields.push(amountField);
      insertedTag54 = true;
    }

    nextFields.push(field);

    if (field.tag === '00' && !insertedTag01) {
      nextFields.push({ tag: '01', value: '12' });
      insertedTag01 = true;
    }

    if (field.tag === '53' && !insertedTag54) {
      nextFields.push(amountField);
      insertedTag54 = true;
    }
  }

  if (!insertedTag01) {
    nextFields.unshift({ tag: '01', value: '12' });
  }
  if (!insertedTag54) {
    if (!hasTag53) {
      nextFields.push({ tag: '53', value: '360' });
    }
    nextFields.push(amountField);
  }

  const payloadWithoutCrc = `${serializeEmvTlv(nextFields)}6304`;
  const crc = computeCrc16Ccitt(payloadWithoutCrc);

  return {
    ok: true,
    payload: `${payloadWithoutCrc}${crc}`,
    amount: safeAmount,
    merchantName: parsed.merchantName || 'SULTAN STORE',
    merchantCity: parsed.merchantCity || 'INDONESIA',
    nmid: parsed.nmid,
  };
}

/**
 * Generates a spec-valid static EMVCo QRIS template for initial store setup
 * until the admin uploads their real merchant QRIS image.
 */
export function buildStaticQrisTemplate(options?: {
  merchantName?: string;
  merchantCity?: string;
  nmid?: string;
}): string {
  const merchantName = (options?.merchantName || 'SULTAN STORE ROBUX')
    .trim()
    .slice(0, 25);
  const merchantCity = (options?.merchantCity || 'JAKARTA').trim().slice(0, 15);
  const nmid = (options?.nmid || 'ID1026884910294').trim().slice(0, 25);

  const tag26Value = serializeEmvTlv([
    { tag: '00', value: 'ID.CO.QRIS.WWW' },
    { tag: '01', value: '9360001400008820194' },
    { tag: '02', value: nmid },
    { tag: '03', value: 'UMI' },
  ]);

  const tag51Value = serializeEmvTlv([
    { tag: '00', value: 'ID.CO.QRIS.WWW' },
    { tag: '02', value: nmid },
    { tag: '03', value: 'UMI' },
  ]);

  const body = `${serializeEmvTlv([
    { tag: '00', value: '01' },
    { tag: '01', value: '11' },
    { tag: '26', value: tag26Value },
    { tag: '51', value: tag51Value },
    { tag: '52', value: '5816' },
    { tag: '53', value: '360' },
    { tag: '58', value: 'ID' },
    { tag: '59', value: merchantName },
    { tag: '60', value: merchantCity },
    { tag: '61', value: '10110' },
  ])}6304`;

  return `${body}${computeCrc16Ccitt(body)}`;
}
