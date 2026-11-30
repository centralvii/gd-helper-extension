import React from 'react';
import { Archive, ListChecks, SquareCheckBig, ScrollText, Zap, type LucideIcon } from 'lucide-react';
import { clsx } from 'clsx';
import { ActiveTool } from '../../types';

interface TabBarProps {
  activeTool: ActiveTool;
  fileCount: number;
  onSelectTool: (tool: ActiveTool) => void;
}

interface TabItem {
  id: ActiveTool;
  label: string;
  title: string;
  Icon: LucideIcon;
}

const TABS: TabItem[] = [
  { id: 'packer', label: 'Упаковка', title: 'Упаковка файлов .guf (Alt + 1)', Icon: Archive },
  { id: 'implementation', label: 'Задачи', title: 'Описание реализации задач (Alt + 2)', Icon: ListChecks },
  { id: 'youtrack', label: 'YouTrack', title: 'Задачи YouTrack · РЭЦ_Fin (Alt + 3)', Icon: SquareCheckBig },
  { id: 'logs', label: 'Логи', title: 'GD-Trace · анализ логов GreenData (Alt + 4)', Icon: ScrollText },
  { id: 'extra', label: 'Утилиты', title: 'Генератор ID алгоритмов (Alt + 5)', Icon: Zap },
];

/**
 * Верхняя навигация-рейл «Cobalt Workbench» с 2px-индикатором активного раздела.
 * Освобождает нижнюю часть экрана под рабочую область и списки.
 */
export const TabBar: React.FC<TabBarProps> = ({ activeTool, fileCount, onSelectTool }) => (
  <nav
    className="mx-auto w-full max-w-2xl px-4 pb-2"
    aria-label="Разделы"
  >
    <div className="flex items-center border border-gd-border bg-gd-surface rounded-xl px-1.5 shadow-sm">
      {TABS.map(({ id, label, title, Icon }) => {
        const isActive = activeTool === id;
        const badge = id === 'packer' && fileCount > 0 ? fileCount : null;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTool(id)}
            title={title}
            aria-current={isActive ? 'page' : undefined}
            className={clsx(
              'relative flex flex-1 items-center justify-center gap-1.5 py-2 px-1 text-[11.5px] tracking-[-0.01em] cursor-pointer select-none transition-colors',
              isActive
                ? 'text-gd-text font-semibold'
                : 'text-gd-muted font-medium hover:text-gd-text'
            )}
          >
            <Icon className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={isActive ? 2.2 : 1.9} />
            <span className="truncate">{label}</span>
            {badge !== null && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-gd-accent text-white text-[9.5px] font-semibold leading-4 text-center tabular-nums font-mono">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-2 right-2 bottom-0 h-[2px] rounded-full bg-gd-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  </nav>
);
