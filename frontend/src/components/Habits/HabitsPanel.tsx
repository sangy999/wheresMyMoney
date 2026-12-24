import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { analyzeHabits } from '../../utils/habits';
import { t, translations } from '../../utils/translations';
import Tooltip from '../Tooltip';

function weekdayName(index: number, language: 'en' | 'lt'): string {
  const names = translations[language].weekdayNames;
  if (Array.isArray(names) && names[index]) return names[index];
  const fallback = translations.en.weekdayNames;
  return Array.isArray(fallback) ? fallback[index] : String(index);
}

function cadenceLabel(cadence: 'weekly' | 'monthly' | 'yearly', language: 'en' | 'lt'): string {
  if (cadence === 'weekly') return t('cadenceWeekly', language);
  if (cadence === 'yearly') return t('cadenceYearly', language);
  return t('cadenceMonthly', language);
}

export default function HabitsPanel() {
  const { visibleTransactions, ignoredTransactions, filterState, currentLanguage } = useApp();

  const habits = useMemo(
    () => analyzeHabits(
      visibleTransactions,
      ignoredTransactions,
      filterState.dateFrom,
      filterState.dateTo
    ),
    [visibleTransactions, ignoredTransactions, filterState.dateFrom, filterState.dateTo]
  );

  if (!habits) {
    return (
      <div className="habits-panel">
        <h2 className="section-title">{t('spendingHabits', currentLanguage)}</h2>
        <div className="no-transactions">{t('noHabitExpenses', currentLanguage)}</div>
      </div>
    );
  }

  const maxDaySpend = Math.max(...habits.byWeekday.map(day => day.total), 1);
  const weekdayShare = habits.totalSpend > 0 ? (habits.weekday.total / habits.totalSpend) * 100 : 0;
  const weekendShare = habits.totalSpend > 0 ? (habits.weekend.total / habits.totalSpend) * 100 : 0;

  return (
    <div className="habits-panel">
      <h2 className="section-title">{t('spendingHabits', currentLanguage)}</h2>

      <section className="panel-card habits-kpis">
        <div className="hero-metrics habits-metrics">
          <div>
            <Tooltip help text={t('weekdayAvgHint', currentLanguage)}>
              <span className="metric-label">{t('weekdayAvg', currentLanguage)}</span>
            </Tooltip>
            <strong>€{habits.weekday.avgPerDay.toFixed(2)}</strong>
          </div>
          <div>
            <Tooltip help text={t('weekendAvgHint', currentLanguage)}>
              <span className="metric-label">{t('weekendAvg', currentLanguage)}</span>
            </Tooltip>
            <strong>€{habits.weekend.avgPerDay.toFixed(2)}</strong>
          </div>
          <div>
            <Tooltip help text={t('expensesPerWeekHint', currentLanguage)}>
              <span className="metric-label">{t('expensesPerWeek', currentLanguage)}</span>
            </Tooltip>
            <strong>{habits.expensesPerWeek.toFixed(1)}</strong>
          </div>
          <div>
            <Tooltip help text={t('avgTicketHint', currentLanguage)}>
              <span className="metric-label">{t('avgTicket', currentLanguage)}</span>
            </Tooltip>
            <strong>€{habits.avgTicket.toFixed(2)}</strong>
          </div>
        </div>
      </section>

      <section className="habits-grid">
        <div className="panel-card">
          <h3 className="section-title">{t('weekdayVsWeekend', currentLanguage)}</h3>
          <div className="habit-split">
            <div>
              <span className="metric-label">{t('weekdaysLabel', currentLanguage)}</span>
              <strong>€{habits.weekday.total.toFixed(2)}</strong>
              <em>{habits.weekday.count} · {weekdayShare.toFixed(0)}%</em>
            </div>
            <div>
              <span className="metric-label">{t('weekendLabel', currentLanguage)}</span>
              <strong>€{habits.weekend.total.toFixed(2)}</strong>
              <em>{habits.weekend.count} · {weekendShare.toFixed(0)}%</em>
            </div>
          </div>
        </div>

        <div className="panel-card">
          <h3 className="section-title">{t('howOften', currentLanguage)}</h3>
          <div className="habit-stats">
            <div>
              <span className="metric-label">{t('habitExpenseCount', currentLanguage)}</span>
              <strong>{habits.expenseCount}</strong>
            </div>
            <div>
              <Tooltip help text={t('avgDaysBetweenHint', currentLanguage)}>
                <span className="metric-label">{t('avgDaysBetween', currentLanguage)}</span>
              </Tooltip>
              <strong>
                {habits.avgDaysBetweenSpendDays === null
                  ? '—'
                  : habits.avgDaysBetweenSpendDays.toFixed(1)}
              </strong>
            </div>
            <div>
              <Tooltip help text={t('activeDayShareHint', currentLanguage)}>
                <span className="metric-label">{t('activeDayShare', currentLanguage)}</span>
              </Tooltip>
              <strong>{(habits.activeDayShare * 100).toFixed(0)}%</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <h3 className="section-title">{t('busiestDays', currentLanguage)}</h3>
        <div className="spend-bars">
          {habits.byWeekday.map(day => {
            const width = `${Math.max((day.total / maxDaySpend) * 100, day.total > 0 ? 4 : 0)}%`;
            const isBusiest = habits.busiestWeekday === day.weekday && day.total > 0;
            return (
              <div
                key={day.weekday}
                className={`spend-bar habit-day ${isBusiest ? 'busiest' : ''}`}
              >
                <div className="spend-bar-top">
                  <span>
                    {weekdayName(day.weekday, currentLanguage)}
                    {isBusiest ? ` · ${t('busiest', currentLanguage)}` : ''}
                  </span>
                  <span>€{day.total.toFixed(2)} · {day.count}</span>
                </div>
                <div className="spend-bar-track">
                  <div className="spend-bar-fill" style={{ width }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel-card">
        <h3 className="section-title">
          <Tooltip help text={t('subscriptionsHint', currentLanguage)}>
            {t('detectedSubscriptions', currentLanguage)}
          </Tooltip>
        </h3>
        {habits.detectedSubscriptions.length === 0 ? (
          <div className="no-transactions">{t('noDetectedSubscriptions', currentLanguage)}</div>
        ) : (
          <div className="habit-merchants">
            {habits.detectedSubscriptions.map(subscription => (
              <div key={`${subscription.merchant}-${subscription.typicalAmount}-${subscription.cadence}`} className="habit-merchant">
                <Tooltip text={subscription.merchant}>
                  <div className="habit-merchant-name">{subscription.merchant}</div>
                </Tooltip>
                <div className="habit-merchant-meta">
                  {cadenceLabel(subscription.cadence, currentLanguage)}
                  {' · '}
                  {subscription.charges} {t('subscriptionCharges', currentLanguage)}
                  {' · '}
                  {t('typicalAmount', currentLanguage)} €{subscription.typicalAmount.toFixed(2)}
                </div>
                <div className="habit-merchant-total">€{subscription.total.toFixed(2)}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel-card">
        <h3 className="section-title">
          <Tooltip help text={t('recurringHint', currentLanguage)}>
            {t('recurringMerchants', currentLanguage)}
          </Tooltip>
        </h3>
        {habits.recurringMerchants.length === 0 ? (
          <div className="no-transactions">{t('noRecurringMerchants', currentLanguage)}</div>
        ) : (
          <div className="habit-merchants">
            {habits.recurringMerchants.map(merchant => (
              <div key={merchant.merchant} className="habit-merchant">
                <Tooltip text={merchant.merchant}>
                  <div className="habit-merchant-name">{merchant.merchant}</div>
                </Tooltip>
                <div className="habit-merchant-meta">
                  {merchant.visits} {t('visits', currentLanguage)}
                  {' · '}
                  {merchant.months} {t('monthsSeen', currentLanguage)}
                  {' · '}
                  {t('avgTicket', currentLanguage)} €{merchant.average.toFixed(2)}
                </div>
                <div className="habit-merchant-total">€{merchant.total.toFixed(2)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
