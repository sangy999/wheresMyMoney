import { useApp } from '../../context/AppContext';
import { t } from '../../utils/translations';
import MonthlyStatsContent from './MonthlyStatsContent';

export default function MonthlyStatsPanel() {
  const { data, currentLanguage } = useApp();

  if (!data) return null;

  return (
    <div className="monthly-stats-panel">
      <h2 className="section-title">{t('monthlyStatistics', currentLanguage)}</h2>
      <MonthlyStatsContent />
    </div>
  );
}
