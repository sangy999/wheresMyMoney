import { CsvSource, Transaction } from '../types';

export function getDuplicateKey(transaction: Transaction): string {
  return `${transaction.dateStr}|${transaction.beneficiary}|${transaction.details}|${transaction.amount}|${transaction.type}`;
}

export function collapseCrossFileDuplicates(
  transactions: Transaction[],
  sourceOrder: string[],
  splitDuplicateKeys: Set<string>
): Transaction[] {
  const groups = new Map<string, Transaction[]>();

  for (const transaction of transactions) {
    if (transaction.isManual || !transaction.sourceId) continue;
    const key = getDuplicateKey(transaction);
    const group = groups.get(key) ?? [];
    group.push(transaction);
    groups.set(key, group);
  }

  const hidden = new Set<Transaction>();

  for (const [key, group] of groups) {
    const sourceIds = Array.from(new Set(group.map(transaction => transaction.sourceId as string)));
    if (sourceIds.length < 2) continue;
    if (splitDuplicateKeys.has(key)) continue;

    const primarySourceId = sourceOrder.find(sourceId => sourceIds.includes(sourceId)) ?? sourceIds[0];
    for (const transaction of group) {
      if (transaction.sourceId !== primarySourceId) {
        hidden.add(transaction);
      }
    }
  }

  return transactions.filter(transaction => !hidden.has(transaction));
}

export interface DuplicateInfo {
  key: string;
  otherSourceNames: string[];
  isPrimary: boolean;
  isSplit: boolean;
}

export function getDuplicateInfo(
  transaction: Transaction,
  allTransactions: Transaction[],
  sources: CsvSource[],
  splitDuplicateKeys: Set<string>
): DuplicateInfo | null {
  if (transaction.isManual || !transaction.sourceId) return null;

  const key = getDuplicateKey(transaction);
  const copies = allTransactions.filter(
    other => !other.isManual && other.sourceId && getDuplicateKey(other) === key
  );
  const sourceIds = Array.from(new Set(copies.map(copy => copy.sourceId as string)));
  if (sourceIds.length < 2) return null;

  const sourceOrder = sources.map(source => source.id);
  const primarySourceId = sourceOrder.find(sourceId => sourceIds.includes(sourceId)) ?? sourceIds[0];
  const otherSourceNames = sources
    .filter(source => sourceIds.includes(source.id) && source.id !== transaction.sourceId)
    .map(source => source.name);

  return {
    key,
    otherSourceNames,
    isPrimary: transaction.sourceId === primarySourceId,
    isSplit: splitDuplicateKeys.has(key),
  };
}
