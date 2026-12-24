import { Transaction, CustomCategory } from '../types';
import { categorizeTransaction } from './categorizer';
import { applyDetectedSubscriptions } from './subscriptions';

export function getColumnValue(row: Record<string, string>, columnMappings: string[]): string {
  for (const columnName of columnMappings) {
    if (row[columnName] !== undefined && row[columnName] !== null && row[columnName] !== '') {
      return row[columnName];
    }
  }
  return '';
}

export function parseDate(dateStr: string): Date {
  const datePart = dateStr.trim().slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length === 3) {
    return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  }
  return new Date(dateStr);
}

function normalizeRow(row: Record<string, string>): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[key.replace(/^\uFEFF/, '').trim()] = value;
  }
  return normalized;
}

function toDateOnly(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : trimmed;
}

function isRevolutRow(row: Record<string, string>): boolean {
  return ('Started Date' in row || 'Completed Date' in row)
    && 'Description' in row
    && 'Amount' in row;
}

function revolutBeneficiary(description: string): string {
  const trimmed = description.trim();
  const namedParty = trimmed.match(/^(?:Transfer|Payment)\s+(?:to|from)\s+(.+)$/i)
    || trimmed.match(/^(?:To|From)\s+(.+)$/i);
  return namedParty ? namedParty[1].trim() : trimmed;
}

function parseAmount(value: string): number {
  return parseFloat((value || '0').replace(',', '.'));
}

export function formatMonth(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatDateForInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseRevolutRows(row: Record<string, string>, customCategories: CustomCategory[]): Transaction[] {
  const state = getColumnValue(row, ['State']).trim().toUpperCase();
  if (state && state !== 'COMPLETED') {
    return [];
  }

  const rawDate = getColumnValue(row, ['Completed Date', 'Started Date']);
  const dateStr = toDateOnly(rawDate);
  const date = parseDate(dateStr);
  const signedAmount = parseAmount(getColumnValue(row, ['Amount']));
  const fee = Math.abs(parseAmount(getColumnValue(row, ['Fee']) || '0'));
  const description = getColumnValue(row, ['Description']).trim();
  const revolutType = getColumnValue(row, ['Type']).trim();

  if (isNaN(date.getTime()) || isNaN(signedAmount) || isNaN(fee)) {
    return [];
  }

  const transactions: Transaction[] = [];
  const beneficiary = revolutBeneficiary(description);
  const details = description || revolutType;

  if (signedAmount !== 0) {
    const type: 'D' | 'K' = signedAmount < 0 ? 'D' : 'K';
    const amount = Math.abs(signedAmount);
    transactions.push({
      date,
      dateStr,
      amount,
      beneficiary,
      details,
      type,
      category: categorizeTransaction(beneficiary, details, customCategories, type),
      isManual: false
    });
  }

  if (fee > 0) {
    transactions.push({
      date,
      dateStr,
      amount: fee,
      beneficiary: '',
      details: 'Revolut fee',
      type: 'D',
      category: 'Fees',
      isManual: false
    });
  }

  return transactions;
}

export function parseCSVRow(row: Record<string, string>, customCategories: CustomCategory[] = []): Transaction | null {
  const normalized = normalizeRow(row);
  if (isRevolutRow(normalized)) {
    return parseRevolutRows(normalized, customCategories)[0] ?? null;
  }

  const type = getColumnValue(normalized, ['D/K', 'D/K']);
  const details = getColumnValue(normalized, ['Details', 'Paaiškinimai']).trim().toUpperCase();
  
  // Skip turnover and closing balance lines
  if (details.includes('TURNOVER') || details.includes('APYVARTA') || 
      details.includes('CLOSING BALANCE') || details.includes('LIKUTIS PABAIGAI')) {
    return null;
  }
  
  if (type !== 'D' && type !== 'K') {
    return null;
  }
  
  const dateStr = getColumnValue(normalized, ['Date', 'Data']);
  const amount = parseAmount(getColumnValue(normalized, ['Amount', 'Suma']) || '0');
  const beneficiary = getColumnValue(normalized, ['Beneficiary', 'Gavėjas']).trim();
  const detailsOriginal = getColumnValue(normalized, ['Details', 'Paaiškinimai']).trim();
  const date = parseDate(dateStr);
  
  // Check if this is an opening balance line
  const isOpeningBalance = details.includes('OPENING BALANCE') || 
                          details.includes('LIKUTIS PRADŽIAI');
  
  if (isNaN(amount) || isNaN(date.getTime())) {
    return null;
  }
  
  return {
    date,
    dateStr,
    amount,
    beneficiary,
    details: detailsOriginal,
    type: isOpeningBalance ? 'K' : type as 'D' | 'K',
    category: isOpeningBalance ? 'Opening Balance' : categorizeTransaction(beneficiary, detailsOriginal, customCategories, isOpeningBalance ? 'K' : type as 'D' | 'K'),
    isManual: false
  };
}

export function parseCSVRows(row: Record<string, string>, customCategories: CustomCategory[] = []): Transaction[] {
  const normalized = normalizeRow(row);
  if (isRevolutRow(normalized)) {
    return parseRevolutRows(normalized, customCategories);
  }

  const transaction = parseCSVRow(normalized, customCategories);
  return transaction ? [transaction] : [];
}

// Helper function to re-categorize existing transactions
export function recategorizeTransactions(transactions: Transaction[], customCategories: CustomCategory[]): Transaction[] {
  const categorized = transactions.map(t => {
    // Don't re-categorize manual entries or opening balance
    if (t.isManual || t.category === 'Opening Balance' || t.category === 'Manual Additions') {
      return t;
    }
    return {
      ...t,
      category: categorizeTransaction(t.beneficiary, t.details, customCategories, t.type)
    };
  });
  return applyDetectedSubscriptions(categorized);
}

export function generateTransactionId(transaction: Transaction): string {
  // For manual entries, use the manual entry ID to ensure uniqueness
  if (transaction.isManual && transaction.manualEntryId) {
    return `manual_${transaction.manualEntryId}`;
  }
  
  // For CSV transactions, create a unique identifier based on transaction properties
  const key = `${transaction.sourceId ?? ''}|${transaction.dateStr}|${transaction.beneficiary}|${transaction.details}|${transaction.amount}|${transaction.type}`;
  
  // Use a simple hash function to create a unique ID that handles Unicode characters
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    const char = key.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  
  // Return a positive hash value as string
  return Math.abs(hash).toString(36);
}

