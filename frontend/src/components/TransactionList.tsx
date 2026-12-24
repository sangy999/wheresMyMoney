import { useApp } from '../context/AppContext';
import { t, translateCategory } from '../utils/translations';
import { Transaction } from '../types';
import { generateTransactionId } from '../utils/csvParser';
import { getDuplicateInfo } from '../utils/duplicates';
import { getTransferPairInfo } from '../utils/transferPairs';
import Tooltip from './Tooltip';

interface TransactionListProps {
  transactions: Transaction[];
  emptyLabel?: string;
}

export default function TransactionList({ transactions, emptyLabel }: TransactionListProps) {
  const {
    ignoredTransactions,
    toggleIgnoreTransaction,
    currentLanguage,
    allTransactions,
    sources,
    splitDuplicateKeys,
    splitDuplicate,
    collapseDuplicate,
  } = useApp();

  if (transactions.length === 0) {
    return <div className="no-transactions">{emptyLabel || t('noTransactions', currentLanguage)}</div>;
  }

  return (
    <div className="activity-list">
      {transactions.map((transaction, index) => {
        const id = generateTransactionId(transaction);
        const isIgnored = ignoredTransactions.has(id);
        const isIncome = transaction.type === 'K';
        const title = transaction.beneficiary || transaction.details || t('manualAdditions', currentLanguage);
        const sourceLabel = transaction.isManual
          ? t('manualSource', currentLanguage)
          : transaction.sourceName;
        const duplicateInfo = allTransactions
          ? getDuplicateInfo(transaction, allTransactions, sources, splitDuplicateKeys)
          : null;
        const pairInfo = allTransactions
          ? getTransferPairInfo(transaction, allTransactions, sources)
          : null;

        return (
          <article key={`${id}-${index}`} className={`activity-row ${isIgnored ? 'ignored' : ''}`}>
            <div className="activity-main">
              <div className="activity-title">{title}</div>
              <div className="activity-meta">
                <span>{transaction.dateStr}</span>
                <span>{translateCategory(transaction.category, currentLanguage)}</span>
                {sourceLabel && <span className="source-tag">{sourceLabel}</span>}
                {transaction.details && transaction.beneficiary && (
                  <Tooltip text={transaction.details}>
                    <span className="activity-details">{transaction.details}</span>
                  </Tooltip>
                )}
              </div>
              {pairInfo && (
                <div className="duplicate-meta">
                  <Tooltip help text={t('mappedWithHint', currentLanguage)}>
                    <span>
                      {t('mappedWith', currentLanguage)} {pairInfo.otherSourceName}
                    </span>
                  </Tooltip>
                </div>
              )}
              {duplicateInfo && (
                <div className="duplicate-meta">
                  <Tooltip help text={t('alsoInHint', currentLanguage)}>
                    <span>
                      {t('alsoIn', currentLanguage)} {duplicateInfo.otherSourceNames.join(', ')}
                    </span>
                  </Tooltip>
                  {duplicateInfo.isSplit ? (
                    <Tooltip text={t('countAsOneHint', currentLanguage)}>
                      <button
                        type="button"
                        className="text-btn duplicate-btn"
                        onClick={() => collapseDuplicate(duplicateInfo.key)}
                      >
                        {t('countAsOne', currentLanguage)}
                      </button>
                    </Tooltip>
                  ) : (
                    <Tooltip text={t('countSeparatelyHint', currentLanguage)}>
                      <button
                        type="button"
                        className="text-btn duplicate-btn"
                        onClick={() => splitDuplicate(duplicateInfo.key)}
                      >
                        {t('countSeparately', currentLanguage)}
                      </button>
                    </Tooltip>
                  )}
                </div>
              )}
            </div>
            <div className={`activity-amount ${isIncome ? 'positive' : 'negative'}`}>
              {isIncome ? '+' : '-'}€{transaction.amount.toFixed(2)}
            </div>
            <Tooltip align="end" text={t(isIgnored ? 'unignoreHint' : 'ignoreHint', currentLanguage)}>
              <button
                type="button"
                className={`ignore-btn ${isIgnored ? 'unignore' : ''}`}
                onClick={() => toggleIgnoreTransaction(transaction)}
              >
                {isIgnored ? t('unignore', currentLanguage) : t('ignore', currentLanguage)}
              </button>
            </Tooltip>
          </article>
        );
      })}
    </div>
  );
}
