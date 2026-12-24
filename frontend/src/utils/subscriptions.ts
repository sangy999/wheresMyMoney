import { Transaction } from '../types';

export type SubscriptionCadence = 'weekly' | 'monthly' | 'yearly';

export interface DetectedSubscription {
  merchant: string;
  cadence: SubscriptionCadence;
  typicalAmount: number;
  charges: number;
  total: number;
  lastDate: string;
  transactionIds: string[];
}

const HINT_PATTERN = /PRENUMERATA|SUBSCRIPTION|RECURRING|APPLE\.COM\/BILL|GOOGLE \*|PAYPAL \*/;

function normalizeText(value: string): string {
  return value
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function merchantLabel(transaction: Transaction): string {
  const beneficiary = transaction.beneficiary.trim();
  if (beneficiary) return beneficiary;
  const details = transaction.details.trim();
  if (details) return details;
  return 'Unknown';
}

function seriesKey(transaction: Transaction): string {
  return normalizeText(merchantLabel(transaction)).replace(/\d{5,}/g, '').trim();
}

function transactionKey(transaction: Transaction): string {
  if (transaction.isManual && transaction.manualEntryId) {
    return `manual_${transaction.manualEntryId}`;
  }
  return `${transaction.sourceId ?? ''}|${transaction.dateStr}|${transaction.beneficiary}|${transaction.details}|${transaction.amount}|${transaction.type}`;
}

function amountsClose(a: number, b: number): boolean {
  const diff = Math.abs(a - b);
  const scale = Math.max(a, b, 0.01);
  return diff <= 1 || diff / scale <= 0.12;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function daysBetween(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((end - start) / 86400000);
}

function cadenceForGap(days: number, loose: boolean): SubscriptionCadence | null {
  if (days >= 6 && days <= 9) return 'weekly';
  if (loose ? days >= 20 && days <= 40 : days >= 25 && days <= 36) return 'monthly';
  if (days >= 350 && days <= 380) return 'yearly';
  return null;
}

function hasHint(transactions: Transaction[]): boolean {
  return transactions.some(transaction =>
    HINT_PATTERN.test(normalizeText(`${transaction.beneficiary} ${transaction.details}`))
  );
}

function clusterByAmount(transactions: Transaction[]): Transaction[][] {
  const sorted = [...transactions].sort((a, b) => a.amount - b.amount);
  const clusters: Transaction[][] = [];

  for (const transaction of sorted) {
    const cluster = clusters.find(group =>
      amountsClose(transaction.amount, median(group.map(item => item.amount)))
    );
    if (cluster) {
      cluster.push(transaction);
    } else {
      clusters.push([transaction]);
    }
  }

  return clusters;
}

function detectCluster(transactions: Transaction[]): DetectedSubscription | null {
  if (transactions.length < 2) return null;

  const sorted = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());
  const amounts = sorted.map(transaction => transaction.amount);
  const typicalAmount = median(amounts);
  if (!amounts.every(amount => amountsClose(amount, typicalAmount))) {
    return null;
  }

  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = daysBetween(sorted[i - 1].date, sorted[i].date);
    if (gap <= 0) continue;
    gaps.push(gap);
  }
  if (gaps.length === 0) return null;

  const loose = hasHint(sorted);
  const medianGap = median(gaps);
  const cadence = cadenceForGap(medianGap, loose);
  if (!cadence) return null;

  const matchingGaps = gaps.filter(gap => cadenceForGap(gap, loose) === cadence).length;
  if (matchingGaps / gaps.length < 0.7) return null;

  const last = sorted[sorted.length - 1];
  return {
    merchant: merchantLabel(sorted[0]),
    cadence,
    typicalAmount,
    charges: sorted.length,
    total: amounts.reduce((sum, amount) => sum + amount, 0),
    lastDate: last.dateStr,
    transactionIds: sorted.map(transactionKey),
  };
}

export function detectSubscriptions(transactions: Transaction[]): DetectedSubscription[] {
  const expenses = transactions.filter(transaction =>
    transaction.type === 'D' &&
    !transaction.isManual &&
    transaction.category !== 'Opening Balance' &&
    transaction.category !== 'Manual Additions' &&
    transaction.category !== 'Investments' &&
    transaction.category !== 'Savings' &&
    transaction.category !== 'Deposits' &&
    transaction.category !== 'Credit card' &&
    transaction.category !== 'Own accounts' &&
    transaction.category !== 'Transfers' &&
    transaction.category !== 'Fees'
  );

  const byMerchant = new Map<string, Transaction[]>();
  for (const expense of expenses) {
    const key = seriesKey(expense);
    if (!key) continue;
    const group = byMerchant.get(key) ?? [];
    group.push(expense);
    byMerchant.set(key, group);
  }

  const detected: DetectedSubscription[] = [];
  for (const group of byMerchant.values()) {
    for (const cluster of clusterByAmount(group)) {
      const series = detectCluster(cluster);
      if (series) detected.push(series);
    }
  }

  return detected.sort((a, b) => b.total - a.total || a.merchant.localeCompare(b.merchant));
}

export function applyDetectedSubscriptions(transactions: Transaction[]): Transaction[] {
  const detectedIds = new Set(
    detectSubscriptions(transactions).flatMap(series => series.transactionIds)
  );

  return transactions.map(transaction => {
    if (transaction.category !== 'Other') return transaction;
    if (!detectedIds.has(transactionKey(transaction))) return transaction;
    return { ...transaction, category: 'Subscriptions' };
  });
}
