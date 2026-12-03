import React, { useEffect, useState } from 'react';
import { Database, Maximize2, Monitor, Moon, Search, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { MOD_KEY_LABEL } from '../../utils/shortcuts';
import { ThemeMode } from '../../hooks/useTheme';

interface HeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  /** Открыть командную палитру (⌘K) */
  onOpenPalette?: () => void;
  /** Переключение темы оформления */
  themeMode?: ThemeMode;
  onCycleTheme?: () => void;
  /** Открыть раздел «Память и кэш» */
  onOpenStorage?: () => void;
  hasStorageWarning?: boolean;
  /** Дополнительные круглые кнопки справа */
  actions?: React.ReactNode;
}

const COLLAPSE_AT_PX = 24;

/**
 * Шапка Aurora Glass: заголовок раздела с подзаголовком и стеклянные кнопки
 * (⌘K, «Во весь экран»). При прокрутке сжимается в плавающую стеклянную капсулу.
 * Прокручивается #root (см. src/index.css), поэтому слушаем его.
 */
export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onOpenPalette,
  themeMode = 'light',
  onCycleTheme,
  onOpenStorage,
  hasStorageWarning = false,
  actions,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const ThemeIcon = themeMode === 'dark' ? Moon : themeMode === 'system' ? Monitor : Sun;
  const themeLabel =
    themeMode === 'dark'
      ? 'Тема: тёмная (нажмите для смены)'
      : themeMode === 'system'
      ? 'Тема: как в системе (нажмите для смены)'
      : 'Тема: светлая (нажмите для смены)';

  useEffect(() => {
    const scroller = document.getElementById('root');
    if (!scroller) return;
    const onScroll = () => setIsCollapsed(scroller.scrollTop > COLLAPSE_AT_PX);
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  const handleOpenFullscreen = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
    } else {
      window.open(window.location.href, '_blank');
    }
  };

  return (
    <header className="mx-auto w-full max-w-2xl px-3 sm:px-4 pt-2.5 pb-1">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1
            className={clsx(
              'truncate font-bold tracking-[-0.03em] text-slate-900 transition-[font-size] duration-200',
              isCollapsed ? 'text-[17px] leading-[1.2]' : 'text-[22px] leading-[1.15]'
            )}
          >
            {title}
          </h1>
          {subtitle && (
            <div
              className={clsx(
                'overflow-hidden truncate text-[12px] text-gd-muted transition-[height,opacity] duration-200',
                isCollapsed ? 'h-0 opacity-0' : 'h-4 opacity-100'
              )}
            >
              {subtitle}
            </div>
          )}
        </div>
        {actions}
        {onOpenStorage && (
          <button
            type="button"
            onClick={onOpenStorage}
            title="Память и кэш приложения"
            aria-label="Память и кэш приложения"
            className="icon-btn relative"
          >
            <Database className="h-[15px] w-[15px]" />
            {hasStorageWarning && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-gd-warn"
              />
            )}
          </button>
        )}
        {onCycleTheme && (
          <button
            type="button"
            onClick={onCycleTheme}
            title={themeLabel}
            aria-label={themeLabel}
            className="icon-btn"
          >
            <ThemeIcon className="h-[15px] w-[15px]" />
          </button>
        )}
        {onOpenPalette && (
          <button
            type="button"
            onClick={onOpenPalette}
            title={`Командная палитра (${MOD_KEY_LABEL} + K)`}
            aria-label="Командная палитра"
            className="icon-btn min-[430px]:!w-auto min-[430px]:gap-1.5 min-[430px]:px-2.5"
          >
            <Search className="h-[15px] w-[15px]" />
            <span className="hidden min-[430px]:inline font-mono text-[10.5px] text-gd-muted">{MOD_KEY_LABEL} K</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleOpenFullscreen}
          title="Открыть в отдельной вкладке во весь экран"
          aria-label="Во весь экран"
          className="icon-btn"
        >
          <Maximize2 className="h-[15px] w-[15px]" />
        </button>
      </div>
    </header>
  );
};
