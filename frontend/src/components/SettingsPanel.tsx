import { useApp } from '../context/AppContext';
import { t } from '../utils/translations';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeSwitcher from './ThemeSwitcher';
import CustomCategoriesManager from './Filters/CustomCategoriesManager';
import ManualEntryForm from './Filters/ManualEntryForm';
import ManualEntriesList from './Filters/ManualEntriesList';
import IgnoredTransactionsList from './Filters/IgnoredTransactionsList';

interface SettingsPanelProps {
  onClose: () => void;
}

export default function SettingsPanel({ onClose }: SettingsPanelProps) {
  const { currentLanguage, data } = useApp();

  return (
    <div className="sheet sheet-settings" role="dialog" aria-modal="true" aria-label={t('settings', currentLanguage)}>
      <div className="panel-header">
        <h2>{t('settings', currentLanguage)}</h2>
        <button type="button" className="ghost-btn" onClick={onClose}>
          {t('close', currentLanguage)}
        </button>
      </div>
      <div className="panel-body">
        <section className="settings-section">
          <h3>{t('language', currentLanguage)}</h3>
          <div className="settings-row">
            <LanguageSwitcher />
          </div>
        </section>

        <section className="settings-section">
          <h3>{t('appearance', currentLanguage)}</h3>
          <div className="settings-row">
            <ThemeSwitcher />
          </div>
        </section>

        <section className="settings-section">
          <h3>{t('customCategories', currentLanguage)}</h3>
          <CustomCategoriesManager />
        </section>

        {data && (
          <>
            <section className="settings-section">
              <h3>{t('manualAdditions', currentLanguage)}</h3>
              <ManualEntryForm />
              <ManualEntriesList />
            </section>

            <section className="settings-section">
              <h3>{t('ignoredTransactions', currentLanguage)}</h3>
              <IgnoredTransactionsList />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
