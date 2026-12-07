import styles from './Sidebar.module.css';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../api/client';

export default function Sidebar({
  activeSection,
  onNavigate,
  onOpenNewTransaction,
  onOpenCategories,
  onExportCsv,
  isExporting
}) {
  const { t } = useLanguage();

  const navItems = [
    {
      id: 'overview',
      label: t('nav_overview'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="9" rx="2" />
          <rect x="14" y="3" width="7" height="5" rx="2" />
          <rect x="14" y="12" width="7" height="9" rx="2" />
          <rect x="3" y="16" width="7" height="5" rx="2" />
        </svg>
      )
    },
    {
      id: 'goals',
      label: t('nav_goals'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="6" />
          <circle cx="12" cy="12" r="2" />
        </svg>
      )
    },
    {
      id: 'analytics',
      label: t('nav_analytics'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
          <path d="M22 12A10 10 0 0 0 12 2v10z" />
        </svg>
      )
    },
    {
      id: 'operations',
      label: t('nav_operations'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" fill="currentColor" />
          <circle cx="4" cy="12" r="1" fill="currentColor" />
          <circle cx="4" cy="18" r="1" fill="currentColor" />
        </svg>
      )
    }
  ];

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarTop}>
          <div className={styles.brandRow}>
            <img src="/logo.png" alt="LifeTrack" className={styles.logoImg} />
            <div className={styles.brandText}>
              <span className={styles.brandName}>
                Life<span className={styles.brandAccent}>Track</span>
              </span>
              <span className={styles.brandTag}>FinTech Studio</span>
            </div>
          </div>

          <button
            type="button"
            className={styles.primaryCta}
            onClick={onOpenNewTransaction}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>{t('btn_new_transaction')}</span>
          </button>

          <nav className={styles.navList}>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.navBtn} ${activeSection === item.id ? styles.navBtnActive : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className={styles.sidebarBottom}>
          <div className={styles.divider} />

          <button type="button" className={styles.toolBtn} onClick={onOpenCategories}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
            <span>{t('menu_categories')}</span>
          </button>

          <button type="button" className={styles.toolBtn} onClick={onExportCsv} disabled={isExporting}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{isExporting ? t('exporting') : t('menu_export_csv')}</span>
          </button>

          <a
            href={`${API_BASE_URL}/api/docs`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.toolBtn}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            <span>{t('menu_api_docs')}</span>
          </a>
        </div>
      </aside>

      {/* Mobile Floating Bottom Tab Bar */}
      <nav className={styles.mobileBar}>
        {navItems.slice(0, 2).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${styles.mobileTab} ${activeSection === item.id ? styles.mobileTabActive : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <button
          type="button"
          className={styles.mobileFab}
          onClick={onOpenNewTransaction}
          title={t('btn_new_transaction')}
          aria-label={t('btn_new_transaction')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        {navItems.slice(2, 4).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${styles.mobileTab} ${activeSection === item.id ? styles.mobileTabActive : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
