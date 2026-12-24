import { useApp } from '../context/AppContext';
import Tooltip from './Tooltip';

export default function LanguageSwitcher() {
  const { currentLanguage, setLanguage } = useApp();

  return (
    <div className="language-switcher">
      <Tooltip text="English" placement="bottom">
        <button
          onClick={() => setLanguage('en')}
          className={`lang-btn ${currentLanguage === 'en' ? 'active' : ''}`}
          aria-label="English"
        >
          EN
        </button>
      </Tooltip>
      <Tooltip align="end" text="Lietuvių" placement="bottom">
        <button
          onClick={() => setLanguage('lt')}
          className={`lang-btn ${currentLanguage === 'lt' ? 'active' : ''}`}
          aria-label="Lietuvių"
        >
          LT
        </button>
      </Tooltip>
    </div>
  );
}

