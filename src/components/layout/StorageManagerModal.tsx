import React, { useCallback, useEffect, useState } from 'react';
import { Check, Database, HardDrive, RefreshCw, Trash2 } from 'lucide-react';
import { BuildPackage } from '../../types';
import {
  clearRecentUrlsStorage,
  clearYouTrackCacheStorage,
  formatStorageBytes,
  inspectAppStorage,
  StorageBreakdown,
} from '../../utils/storageInspector';
import { pluralizeRu, FILE_FORMS } from '../../utils/pluralize';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

interface StorageManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  packages: BuildPackage[];
  activePackageId: string;
  onDeletePackage: (id: string) => void;
  onClearInactivePackages: () => void;
}

export const StorageManagerModal: React.FC<StorageManagerModalProps> = ({
  isOpen,
  onClose,
  packages,
  activePackageId,
  onDeletePackage,
  onClearInactivePackages,
}) => {
  const [report, setReport] = useState<StorageBreakdown | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refreshReport = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const next = await inspectAppStorage(packages, activePackageId);
      setReport(next);
    } finally {
      setIsRefreshing(false);
    }
  }, [packages, activePackageId]);

  useEffect(() => {
    if (isOpen) {
      void refreshReport();
    }
  }, [isOpen, refreshReport]);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleClearYouTrack = () => {
    clearYouTrackCacheStorage();
    showNotice('Кэш задач YouTrack очищен');
    void refreshReport();
  };

  const handleClearRecentUrls = () => {
    clearRecentUrlsStorage();
    showNotice('История ссылок релизных пакетов очищена');
    void refreshReport();
  };

  const total = report?.totalAppBytes || 0;
  const pct = (part: number) => (total > 0 ? Math.max(part > 0 ? 2 : 0, Math.round((part / total) * 100)) : 0);
  const inactiveCount = report ? report.packages.filter((p) => !p.isActive).length : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Память и кэш"
      maxWidth="md"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refreshReport()}
            isLoading={isRefreshing}
            leftIcon={!isRefreshing ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
          >
            Обновить
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Готово
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {feedback && (
          <div className="rounded-xl bg-gd-accent-light border border-gd-border-accent px-3 py-2 flex items-center gap-2 text-accent-800 font-medium animate-fade-in">
            <Check className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Сводка хранилища и RAM */}
        <div className="gd-group p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {report ? formatStorageBytes(report.totalAppBytes) : '…'}
              </div>
              <div className="text-[11px] text-gd-muted">
                Занято данными приложения
                {report?.browserQuotaBytes
                  ? ` · квота ${formatStorageBytes(report.browserQuotaBytes)}`
                  : ''}
              </div>
            </div>
            {report?.jsHeapUsedBytes !== null && report?.jsHeapUsedBytes !== undefined && (
              <Badge variant="success" size="xs" className="font-mono">
                RAM: {formatStorageBytes(report.jsHeapUsedBytes)}
              </Badge>
            )}
          </div>

          {report && (
            <>
              <div className="w-full h-2.5 rounded-full bg-gd-fill overflow-hidden flex gap-0.5">
                <div
                  className="h-full bg-gd-accent transition-all duration-300"
                  style={{ width: `${pct(report.idbPackagesBytes)}%` }}
                  title="Пакеты .guf (IndexedDB)"
                />
                <div
                  className="h-full bg-gd-warn transition-all duration-300"
                  style={{ width: `${pct(report.youtrackBytes)}%` }}
                  title="Кэш YouTrack"
                />
                <div
                  className="h-full bg-gd-success transition-all duration-300"
                  style={{ width: `${pct(report.tasksBytes)}%` }}
                  title="Задачи реализации"
                />
                <div
                  className="h-full bg-slate-400 transition-all duration-300"
                  style={{ width: `${pct(report.miscBytes)}%` }}
                  title="Настройки и история"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-gd-accent flex-shrink-0" />
                  <span className="text-gd-muted">Пакеты (IDB):</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatStorageBytes(report.idbPackagesBytes)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-gd-warn flex-shrink-0" />
                  <span className="text-gd-muted">YouTrack:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatStorageBytes(report.youtrackBytes)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-gd-success flex-shrink-0" />
                  <span className="text-gd-muted">Задачи:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatStorageBytes(report.tasksBytes)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400 flex-shrink-0" />
                  <span className="text-gd-muted">Прочее:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatStorageBytes(report.miscBytes)}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Пакеты в IndexedDB */}
        <div>
          <div className="gd-section-title">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-gd-accent" />
              Пакеты .guf в IndexedDB ({report?.packages.length ?? packages.length})
            </span>
            {inactiveCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearInactivePackages();
                  showNotice(`Удалено неактивных пакетов: ${inactiveCount}`);
                }}
                className="normal-case tracking-normal text-[11.5px] font-semibold text-gd-red hover:underline cursor-pointer"
              >
                Очистить неактивные ({inactiveCount})
              </button>
            )}
          </div>

          <div className="gd-group max-h-48 overflow-y-auto">
            {(report?.packages ?? []).map((pkg) => (
              <div key={pkg.id} className="gd-row justify-between gap-2 !py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 truncate">{pkg.name}</div>
                  <div className="text-[10.5px] font-mono text-gd-muted">
                    {pkg.fileCount} {pluralizeRu(pkg.fileCount, FILE_FORMS)} · {formatStorageBytes(pkg.bytes)}
                  </div>
                </div>
                {pkg.isActive ? (
                  <Badge variant="info" size="xs">Активный</Badge>
                ) : (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      onDeletePackage(pkg.id);
                      showNotice(`Пакет «${pkg.name}» удалён`);
                    }}
                    className="text-gd-red hover:bg-rose-500/10"
                    leftIcon={<Trash2 className="w-3 h-3" />}
                  >
                    Удалить
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Точечный сброс кэшей */}
        <div>
          <div className="gd-section-title">
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-gd-accent" />
              Кэш модулей и история
            </span>
          </div>

          <div className="gd-group">
            <div className="gd-row justify-between gap-2 !py-2">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-900">Кэш задач YouTrack</div>
                <div className="text-[10.5px] font-mono text-gd-muted">
                  {report ? `${report.youtrackIssueCount} задач · ${formatStorageBytes(report.youtrackBytes)}` : '…'}
                </div>
              </div>
              <Button
                variant="secondary"
                size="xs"
                onClick={handleClearYouTrack}
                disabled={!report || report.youtrackIssueCount === 0}
              >
                Сбросить
              </Button>
            </div>

            <div className="gd-row justify-between gap-2 !py-2">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-900">История ссылок релизных пакетов</div>
                <div className="text-[10.5px] font-mono text-gd-muted">
                  {report ? `Сохранённых ссылок: ${report.recentUrlsCount}` : '…'}
                </div>
              </div>
              <Button
                variant="secondary"
                size="xs"
                onClick={handleClearRecentUrls}
                disabled={!report || report.recentUrlsCount === 0}
              >
                Очистить
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
