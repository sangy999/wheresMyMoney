import { useApp } from '../context/AppContext';
import { t, translations } from '../utils/translations';
import Tooltip from './Tooltip';

export default function ThemeSwitcher() {
  const { currentTheme, setTheme, currentLanguage } = useApp();
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  const themesObj = translations[currentLanguage].themes;
  const nextLabel =
    themesObj && typeof themesObj === 'object' && nextTheme in themesObj
      ? (themesObj as Record<string, string>)[nextTheme]
      : nextTheme;

  return (
    <Tooltip align="end" text={`${t('selectTheme', currentLanguage)}: ${nextLabel}`} placement="bottom">
      <button
        type="button"
        className="theme-toggle"
        onClick={() => setTheme(nextTheme)}
        aria-label={t('selectTheme', currentLanguage)}
      >
        {nextLabel}
      </button>
    </Tooltip>
  );
}
