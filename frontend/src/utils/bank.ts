export type BankId =
  | 'swedbank'
  | 'seb'
  | 'luminor'
  | 'revolut'
  | 'citadele'
  | 'siauliu'
  | 'unknown';

export interface BankInfo {
  id: BankId;
  name: string;
}

const LT_BANK_CODES: Record<string, BankInfo> = {
  '73000': { id: 'swedbank', name: 'Swedbank' },
  '70440': { id: 'seb', name: 'SEB' },
  '21400': { id: 'luminor', name: 'Luminor' },
  '40100': { id: 'luminor', name: 'Luminor' },
  '32500': { id: 'revolut', name: 'Revolut' },
  '70700': { id: 'revolut', name: 'Revolut' },
  '70701': { id: 'revolut', name: 'Revolut' },
  '72900': { id: 'citadele', name: 'Citadele' },
  '71800': { id: 'siauliu', name: 'Šiaulių bankas' },
};

const UNKNOWN_BANK: BankInfo = { id: 'unknown', name: 'Bank' };

export function bankFromIban(iban: string | null | undefined): BankInfo {
  if (!iban) return UNKNOWN_BANK;
  const normalized = iban.replace(/\s+/g, '').toUpperCase();
  if (!normalized.startsWith('LT') || normalized.length < 9) return UNKNOWN_BANK;
  return LT_BANK_CODES[normalized.slice(4, 9)] ?? UNKNOWN_BANK;
}

export function bankFromAccount(iban: string | null | undefined, label: string): BankInfo {
  const fromIban = bankFromIban(iban);
  if (fromIban.id !== 'unknown') return fromIban;

  const text = label.toUpperCase();
  if (text.includes('REVOLUT') || text.includes('CONSOLIDATED-STATEMENT')) {
    return { id: 'revolut', name: 'Revolut' };
  }
  if (text.includes('SWEDBANK')) return { id: 'swedbank', name: 'Swedbank' };
  if (text.includes('SEB')) return { id: 'seb', name: 'SEB' };
  if (text.includes('LUMINOR')) return { id: 'luminor', name: 'Luminor' };
  return UNKNOWN_BANK;
}
