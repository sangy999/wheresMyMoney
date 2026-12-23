import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/translations';
import TransactionList from './TransactionList';

interface ActivityViewProps {
  query: string;
  onQueryChange: (query: string) => void;
}

export default function ActivityView({ query, onQueryChange }: ActivityViewProps) {
  const { visibleTransactions, currentLanguage } = useApp();

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return visibleTransactions;
    return visibleTransactions.filter(transaction => {
      const haystack = `${transaction.beneficiary} ${transaction.details} ${transaction.category} ${transaction.sourceName ?? ''}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [query, visibleTransactions]);

  return (
    <div className="activity-view">
      <div className="activity-toolbar">
        <h2 className="section-title">{t('activity', currentLanguage)}</h2>
        <input
          className="search-input"
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t('searchTransactions', currentLanguage)}
        />
      </div>
      <TransactionList
        transactions={filtered}
        emptyLabel={query ? t('noMatchingTransactions', currentLanguage) : t('noTransactions', currentLanguage)}
      />
    </div>
  );
}
