import { useApp } from '../context/AppContext';
import { isAllocationCategory, isNeutralCategory } from '../utils/cashflow';
import { t, translateCategory, sortCategoriesByOrder, EXPENSE_CATEGORY_ORDER } from '../utils/translations';
import TransactionList from './TransactionList';

interface OverviewDashboardProps {
  onShowActivity: () => void;
}

export default function OverviewDashboard({ onShowActivity }: OverviewDashboardProps) {
  const { data, visibleTransactions, currentLanguage, updateFilterState } = useApp();

  if (!data) return null;

  const savingsRate = data.summary.total_income > 0
    ? (data.summary.net_balance / data.summary.total_income) * 100
    : null;
  const keptPositive = data.summary.net_balance >= 0;
  const categories = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) =>
      !isAllocationCategory(category) && !isNeutralCategory(category)
    ),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const setAside = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) => isAllocationCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const creditCard = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) => isNeutralCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const maxSpend = Math.max(...categories.map(([, amount]) => amount as number), 1);
  const recent = visibleTransactions.filter(transaction => transaction.type === 'D').slice(0, 8);

  const focusCategory = (category: string) => {
    updateFilterState({
      filterExpenses: true,
      filterIncome: false,
      selectedExpenseCategories: [category],
    });
    onShowActivity();
  };

  return (
    <div className="overview">
      <section className="hero-panel">
        <p className="hero-kicker">
          {keptPositive ? t('youKept', currentLanguage) : t('youOverspent', currentLanguage)}
        </p>
        <p className={`hero-amount ${keptPositive ? 'positive' : 'negative'}`}>
          €{Math.abs(data.summary.net_balance).toFixed(2)}
        </p>
        <div className="hero-metrics">
          <div>
            <span>{t('spentShort', currentLanguage)}</span>
            <strong className="negative">€{data.summary.total_expenses.toFixed(2)}</strong>
          </div>
          <div>
            <span>{t('incomeShort', currentLanguage)}</span>
            <strong className="positive">€{data.summary.total_income.toFixed(2)}</strong>
          </div>
          <div>
            <span>{t('setAsideShort', currentLanguage)}</span>
            <strong>€{data.summary.total_allocated.toFixed(2)}</strong>
          </div>
          <div>
            <span>{t('savingsRateShort', currentLanguage)}</span>
            <strong>{savingsRate === null ? '—' : `${savingsRate.toFixed(0)}%`}</strong>
          </div>
        </div>
      </section>

      <section className="overview-grid">
        <div className="panel-card">
          <h2 className="section-title">{t('whereItWent', currentLanguage)}</h2>
          {categories.length === 0 ? (
            <div className="no-transactions">{t('noTransactions', currentLanguage)}</div>
          ) : (
            <div className="spend-bars">
              {categories.map(([category, amount]) => {
                const value = amount as number;
                const width = `${Math.max((value / maxSpend) * 100, 4)}%`;
                const share = data.summary.total_expenses > 0
                  ? ((value / data.summary.total_expenses) * 100).toFixed(0)
                  : '0';
                return (
                  <button
                    key={category}
                    type="button"
                    className="spend-bar"
                    onClick={() => focusCategory(category)}
                  >
                    <div className="spend-bar-top">
                      <span>{translateCategory(category, currentLanguage)}</span>
                      <span>€{value.toFixed(2)} · {share}%</span>
                    </div>
                    <div className="spend-bar-track">
                      <div className="spend-bar-fill" style={{ width }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {creditCard.length > 0 && (
            <div className="set-aside-block">
              <h3 className="section-title">{translateCategory('Credit card', currentLanguage)}</h3>
              <div className="spend-bars">
                {creditCard.map(([category, amount]) => {
                  const value = amount as number;
                  return (
                    <button
                      key={category}
                      type="button"
                      className="spend-bar"
                      onClick={() => focusCategory(category)}
                    >
                      <div className="spend-bar-top">
                        <span>{translateCategory(category, currentLanguage)}</span>
                        <span>€{value.toFixed(2)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {setAside.length > 0 && (
            <div className="set-aside-block">
              <h3 className="section-title">{t('setAside', currentLanguage)}</h3>
              <div className="spend-bars">
                {setAside.map(([category, amount]) => {
                  const value = amount as number;
                  return (
                    <button
                      key={category}
                      type="button"
                      className="spend-bar"
                      onClick={() => focusCategory(category)}
                    >
                      <div className="spend-bar-top">
                        <span>{translateCategory(category, currentLanguage)}</span>
                        <span>€{value.toFixed(2)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="panel-card">
          <div className="panel-card-header">
            <h2 className="section-title">{t('recentActivity', currentLanguage)}</h2>
            <button type="button" className="text-btn" onClick={onShowActivity}>
              {t('seeAllActivity', currentLanguage)}
            </button>
          </div>
          <TransactionList transactions={recent} />
        </div>
      </section>
    </div>
  );
}
