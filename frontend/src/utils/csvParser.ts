import Papa from 'papaparse';
import { Transaction, CustomCategory } from '../types';
import { applyMerchantRefunds, categorizeTransaction } from './categorizer';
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

const MONTH_INDEX: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

function parseStatementDate(value: string): { date: Date; dateStr: string } | null {
  const trimmed = value.trim();
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) {
    const date = parseDate(iso[1]);
    return isNaN(date.getTime()) ? null : { date, dateStr: iso[1] };
  }

  const named = trimmed.match(/^([A-Za-z]{3})\s+(\d{1,2}),\s+(\d{4})$/);
  if (!named) return null;

  const month = MONTH_INDEX[named[1].toUpperCase()];
  if (month === undefined) return null;

  const day = parseInt(named[2], 10);
  const year = parseInt(named[3], 10);
  const date = new Date(year, month, day);
  if (isNaN(date.getTime()) || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }

  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { date, dateStr };
}

function parseMoney(value: string): number {
  const trimmed = (value || '').trim();
  if (!trimmed) return 0;

  const negative = trimmed.includes('-') || /^\(.*\)$/.test(trimmed);
  const digits = trimmed.replace(/[^\d.,]/g, '');
  if (!digits) return NaN;

  let normalized = digits;
  if (digits.includes(',') && digits.includes('.')) {
    normalized = digits.replace(/,/g, '');
  } else if (digits.includes(',')) {
    normalized = digits.replace(',', '.');
  }

  const amount = parseFloat(normalized);
  if (isNaN(amount)) return NaN;
  return negative ? -Math.abs(amount) : amount;
}

function cell(row: string[], index: number): string {
  return index >= 0 && index < row.length ? (row[index] ?? '').trim() : '';
}

function firstHeaderIndex(row: string[], name: string): number {
  return row.findIndex(value => value.trim() === name);
}

function isCurrentAccountHeader(row: string[]): boolean {
  return cell(row, 0) === 'Date'
    && row.some(value => value.trim() === 'Description')
    && row.some(value => value.trim() === 'Money in/out');
}

function isSectionEnd(firstCell: string): boolean {
  return firstCell === '---------'
    || firstCell === 'Investment Services Transaction Statements'
    || firstCell === 'Crypto Transaction Statements'
    || firstCell === 'Current Accounts Summaries';
}

export function isRevolutConsolidatedStatement(text: string): boolean {
  return text.includes('Current Accounts Transaction Statements')
    && text.includes('Money in/out')
    && text.includes('Current Accounts Summaries');
}

function withAccountIban(transaction: Transaction, accountIban: string | undefined): Transaction {
  return accountIban ? { ...transaction, accountIban } : transaction;
}

function normalizeIban(value: string): string | undefined {
  const iban = value.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) ? iban : undefined;
}

function parseConsolidatedAccountRow(
  row: string[],
  columns: { date: number; description: number; amount: number; fees: number },
  customCategories: CustomCategory[],
  accountIban?: string
): Transaction[] {
  const parsedDate = parseStatementDate(cell(row, columns.date));
  const signedAmount = parseMoney(cell(row, columns.amount));
  const fee = Math.abs(parseMoney(cell(row, columns.fees) || '0'));
  const description = cell(row, columns.description);

  if (!parsedDate || isNaN(signedAmount) || isNaN(fee)) {
    return [];
  }

  const transactions: Transaction[] = [];
  const beneficiary = revolutBeneficiary(description);

  if (signedAmount !== 0) {
    const type: 'D' | 'K' = signedAmount < 0 ? 'D' : 'K';
    transactions.push(withAccountIban({
      date: parsedDate.date,
      dateStr: parsedDate.dateStr,
      amount: Math.abs(signedAmount),
      beneficiary,
      details: description,
      type,
      category: categorizeTransaction(beneficiary, description, customCategories, type),
      isManual: false
    }, accountIban));
  }

  if (fee > 0) {
    transactions.push(withAccountIban({
      date: parsedDate.date,
      dateStr: parsedDate.dateStr,
      amount: fee,
      beneficiary: '',
      details: 'Revolut fee',
      type: 'D',
      category: 'Fees',
      isManual: false
    }, accountIban));
  }

  return transactions;
}

function parseConsolidatedEurOpening(rows: string[][]): number | null {
  let inEurAccount = false;

  for (const rawRow of rows) {
    const row = rawRow.map(value => (value ?? '').replace(/^\uFEFF/, '').trim());
    const firstCell = cell(row, 0);

    if (firstCell === 'Current Accounts Transaction Statements') {
      break;
    }

    if (firstCell === 'Personal Account (EUR)') {
      inEurAccount = true;
      continue;
    }

    if (firstCell.startsWith('Personal Account') || firstCell === 'Investment Services Summaries') {
      inEurAccount = false;
    }

    if (!inEurAccount) continue;

    const openingIndex = row.findIndex(value => value.trim() === 'Opening balance');
    if (openingIndex === -1) continue;

    const amount = parseMoney(cell(row, openingIndex + 1));
    if (!isNaN(amount)) return amount;
  }

  return null;
}

function parseConsolidatedEurIban(rows: string[][]): string | undefined {
  let inEurAccount = false;

  for (const rawRow of rows) {
    const row = rawRow.map(value => (value ?? '').replace(/^\uFEFF/, '').trim());
    const firstCell = cell(row, 0);

    if (firstCell === 'Current Accounts Transaction Statements') {
      break;
    }

    if (firstCell === 'Personal Account (EUR)') {
      inEurAccount = true;
      continue;
    }

    if (firstCell.startsWith('Personal Account') || firstCell === 'Investment Services Summaries') {
      inEurAccount = false;
    }

    if (!inEurAccount) continue;

    if (firstCell === 'Account Number (IBAN)') {
      return normalizeIban(cell(row, 1));
    }
  }

  return undefined;
}

function openingBalanceTransaction(amount: number, dateStr: string, accountIban?: string): Transaction {
  return withAccountIban({
    date: parseDate(dateStr),
    dateStr,
    amount,
    beneficiary: '',
    details: 'Opening balance',
    type: 'K',
    category: 'Opening Balance',
    isManual: false,
  }, accountIban);
}

export function parseRevolutConsolidatedStatement(
  text: string,
  customCategories: CustomCategory[] = []
): Transaction[] {
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: false,
  });

  const transactions: Transaction[] = [];
  let inCurrentAccounts = false;
  let columns: { date: number; description: number; amount: number; fees: number } | null = null;
  const openingAmount = parseConsolidatedEurOpening(parsed.data);
  const accountIban = parseConsolidatedEurIban(parsed.data);

  for (const rawRow of parsed.data) {
    const row = rawRow.map(value => (value ?? '').replace(/^\uFEFF/, '').trim());
    const firstCell = cell(row, 0);

    if (firstCell === 'Current Accounts Transaction Statements') {
      inCurrentAccounts = true;
      columns = null;
      continue;
    }

    if (!inCurrentAccounts) continue;

    if (isSectionEnd(firstCell) && firstCell !== '---------') {
      break;
    }

    if (firstCell === '---------' || firstCell === 'Total' || firstCell.startsWith('Personal Account')) {
      columns = null;
      continue;
    }

    if (isCurrentAccountHeader(row)) {
      columns = {
        date: firstHeaderIndex(row, 'Date'),
        description: firstHeaderIndex(row, 'Description'),
        amount: firstHeaderIndex(row, 'Money in/out'),
        fees: firstHeaderIndex(row, 'Fees'),
      };
      continue;
    }

    if (!columns) continue;
    transactions.push(...parseConsolidatedAccountRow(row, columns, customCategories, accountIban));
  }

  if (openingAmount !== null && transactions.length > 0) {
    const years = Array.from(new Set(transactions.map(transaction => transaction.dateStr.slice(0, 4))));
    const dateStr = years.length === 1 ? `${years[0]}-01-01` : transactions[0].dateStr;
    transactions.unshift(openingBalanceTransaction(openingAmount, dateStr, accountIban));
  }

  return transactions;
}

export function parseCsvText(text: string, customCategories: CustomCategory[] = []): Transaction[] {
  if (isRevolutConsolidatedStatement(text)) {
    return parseRevolutConsolidatedStatement(text, customCategories);
  }

  const results = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header, index) => {
      const trimmed = header.replace(/^\uFEFF/, '').trim();
      return trimmed || `COLUMN_${index}`;
    },
  });

  const transactions: Transaction[] = [];
  for (const row of results.data) {
    transactions.push(...parseCSVRows(row, customCategories));
  }
  return transactions;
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
  const accountIban = normalizeIban(getColumnValue(row, ['Account Number', 'IBAN', 'Account']));

  if (signedAmount !== 0) {
    const type: 'D' | 'K' = signedAmount < 0 ? 'D' : 'K';
    const amount = Math.abs(signedAmount);
    transactions.push(withAccountIban({
      date,
      dateStr,
      amount,
      beneficiary,
      details,
      type,
      category: categorizeTransaction(beneficiary, details, customCategories, type),
      isManual: false
    }, accountIban));
  }

  if (fee > 0) {
    transactions.push(withAccountIban({
      date,
      dateStr,
      amount: fee,
      beneficiary: '',
      details: 'Revolut fee',
      type: 'D',
      category: 'Fees',
      isManual: false
    }, accountIban));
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
  
  // Skip turnover, closing balance, and accrued-interest lines
  if (details.includes('TURNOVER') || details.includes('APYVARTA') || 
      details.includes('CLOSING BALANCE') || details.includes('LIKUTIS PABAIGAI') ||
      details.includes('ACCRUED INTEREST') || details.includes('SUKAUPTOS PALUKANOS') ||
      details.includes('SUKAUPTOS PALŪKANOS')) {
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
  const accountIban = normalizeIban(getColumnValue(normalized, ['Account No', 'Sąskaitos Nr.', 'Saskaitos Nr.', 'Sąskaita']));
  
  // Check if this is an opening balance line
  const isOpeningBalance = details.includes('OPENING BALANCE') || 
                          details.includes('LIKUTIS PRADŽIAI');
  
  if (isNaN(amount) || isNaN(date.getTime())) {
    return null;
  }
  
  return withAccountIban({
    date,
    dateStr,
    amount,
    beneficiary,
    details: detailsOriginal,
    type: isOpeningBalance ? 'K' : type as 'D' | 'K',
    category: isOpeningBalance ? 'Opening Balance' : categorizeTransaction(beneficiary, detailsOriginal, customCategories, isOpeningBalance ? 'K' : type as 'D' | 'K'),
    isManual: false
  }, accountIban);
}

function currencyConversionFee(details: string, amount: number): number {
  const match = details.match(/VALIUTOS KEITIMO MOK\s+([\d.,]+)\s*EUR/i);
  if (!match) return 0;
  const fee = parseAmount(match[1]);
  if (!fee || fee <= 0 || fee >= amount) return 0;
  return fee;
}

export function parseCSVRows(row: Record<string, string>, customCategories: CustomCategory[] = []): Transaction[] {
  const normalized = normalizeRow(row);
  if (isRevolutRow(normalized)) {
    return parseRevolutRows(normalized, customCategories);
  }

  const transaction = parseCSVRow(normalized, customCategories);
  if (!transaction) return [];

  const fee = transaction.type === 'D' ? currencyConversionFee(transaction.details, transaction.amount) : 0;
  if (fee <= 0) return [transaction];

  return [
    { ...transaction, amount: Math.round((transaction.amount - fee) * 100) / 100 },
    {
      ...transaction,
      amount: fee,
      beneficiary: '',
      details: 'Currency conversion fee',
      category: 'Fees',
    },
  ];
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
  return applyDetectedSubscriptions(applyMerchantRefunds(categorized));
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

