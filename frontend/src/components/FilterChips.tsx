import { useApp } from '../context/AppContext';
import { t } from '../utils/translations';
import { countActiveFilters, isNarrowedDateRange, visibleSelectedCategories } from '../utils/filters';
import { formatDateForInput, parseDate } from '../utils/csvParser';
import Tooltip from './Tooltip';

interface FilterChipsProps {
  filtersOpen: boolean;
  onToggleFilters: () => void;
}

export default function FilterChips({ filtersOpen, onToggleFilters }: FilterChipsProps) {
  const { data, originalData, allTransactions, manualEntries, filterState, resetFilters, currentLanguage, sources } = useApp();

  if (!data || !originalData) return null;

  const expenseCategories = Object.keys(originalData.expenses_by_category);
  const incomeCategories = Object.keys(originalData.income_by_category);
  const dates = [
    ...(allTransactions ?? []).map(transaction => transaction.date),
    ...manualEntries.map(entry => parseDate(entry.date)),
  ].sort((a, b) => a.getTime() - b.getTime());
  const fullDateFrom = dates.length > 0 ? formatDateForInput(dates[0]) : '';
  const fullDateTo = dates.length > 0 ? formatDateForInput(dates[dates.length - 1]) : '';
  const activeCount = countActiveFilters(
    filterState,
    expenseCategories,
    incomeCategories,
    fullDateFrom,
    fullDateTo,
    sources.map(source => source.id)
  );
  const selectedExpenses = visibleSelectedCategories(filterState.selectedExpenseCategories, expenseCategories);
  const chips: { key: string; label: string; hint?: string }[] = [];

  if (isNarrowedDateRange(filterState.dateFrom, filterState.dateTo, fullDateFrom, fullDateTo)) {
    chips.push({
      key: 'dates',
      label: `${filterState.dateFrom || '…'} – ${filterState.dateTo || '…'}`,
      hint: t('dateRange', currentLanguage),
    });
  }
  if (filterState.filterExpenses && !filterState.filterIncome) {
    chips.push({ key: 'expenses', label: t('expensesOnly', currentLanguage) });
  }
  if (!filterState.filterExpenses && filterState.filterIncome) {
    chips.push({ key: 'income', label: t('incomeOnly', currentLanguage) });
  }
  if (filterState.amountMin !== null || filterState.amountMax !== null) {
    chips.push({
      key: 'amount',
      label: `€${filterState.amountMin ?? 0} – ${filterState.amountMax ?? '∞'}`,
      hint: t('amountRange', currentLanguage),
    });
  }
  if (
    selectedExpenses.length > 0 &&
    selectedExpenses.length < expenseCategories.length
  ) {
    chips.push({
      key: 'categories',
      label: `${selectedExpenses.length}/${expenseCategories.length}`,
      hint: t('filterCategoriesHint', currentLanguage),
    });
  }
  const selectedSources = sources.filter(source => filterState.selectedSourceIds.includes(source.id));
  if (sources.length > 0 && selectedSources.length !== sources.length) {
    chips.push({
      key: 'sources',
      label: `${selectedSources.length}/${sources.length} ${t('csvFiles', currentLanguage)}`,
      hint: t('filterSourcesHint', currentLanguage),
    });
  }

  return (
    <div className="filter-chips">
      <Tooltip
        text={filtersOpen ? t('hideFilters', currentLanguage) : t('showFilters', currentLanguage)}
        placement="bottom"
      >
        <button
          type="button"
          className={`ghost-btn ${filtersOpen ? 'active' : ''}`}
          aria-expanded={filtersOpen}
          onClick={onToggleFilters}
        >
          {t('filters', currentLanguage)}
          {activeCount > 0 ? ` · ${activeCount}` : ''}
        </button>
      </Tooltip>
      {chips.map(chip => (
        <Tooltip key={chip.key} text={chip.hint ?? ''} placement="bottom">
          <span className="chip">{chip.label}</span>
        </Tooltip>
      ))}
      {chips.length === 0 && (
        <span className="chip muted">{t('allCategories', currentLanguage)}</span>
      )}
      {activeCount > 0 && (
        <button type="button" className="text-btn" onClick={resetFilters}>
          {t('clearFilters', currentLanguage)}
        </button>
      )}
    </div>
  );
}
