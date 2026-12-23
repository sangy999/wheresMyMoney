import { useApp } from '../context/AppContext';
import { t, translations } from '../utils/translations';

export default function ThemeSwitcher() {
  const { currentTheme, setTheme, currentLanguage } = useApp();
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  const themesObj = translations[currentLanguage].themes;
  const nextLabel =
    themesObj && typeof themesObj === 'object' && nextTheme in themesObj
      ? (themesObj as Record<string, string>)[nextTheme]
      : nextTheme;

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => setTheme(nextTheme)}
      aria-label={t('selectTheme', currentLanguage)}
      title={t('selectTheme', currentLanguage)}
    >
      {nextLabel}
    </button>
  );
}
