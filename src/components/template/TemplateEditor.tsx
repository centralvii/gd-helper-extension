import React, { useRef, useState, useEffect } from 'react';
import {
  Sparkles,
  RotateCcw,
  Star,
  Wand2,
  Hash,
  Package,
  Check,
  AlertTriangle,
  History,
  X,
} from 'lucide-react';
import { FileRow, VariableDefinition } from '../../types';
import { parseLastPackageFileNumberFromGreenData, getActiveTabInfo, extractCardIdFromUrl } from '../../utils/tabUtils';
import { Button } from '../ui';
import { useEscapeKey } from '../../hooks/useEscapeKey';

const RECENT_PACKAGE_URLS_KEY = 'gd_recent_package_urls';
const MAX_RECENT_URLS = 5;

function loadRecentPackageUrls(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_PACKAGE_URLS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
      }
    }
  } catch {
    // ignore
  }
  return [];
}

interface TemplateEditorProps {
  template: string;
  primaryTemplate: string;
  startNumber: number;
  variables?: VariableDefinition[];
  firstFile?: FileRow;
  initialPackageUrl?: string;
  releasePackageUrl?: string;
  onSetReleasePackageUrl?: (url: string) => void;
  onReleaseFilesParsed?: (fileNames: string[]) => void;
  linkedTaskNumber?: string;
  onSetTemplate: (template: string) => void;
  onSetPrimaryTemplate: (template: string) => void;
  onSetStartNumber: (num: number) => void;
  onResetTemplate: () => void;
  onShowToast?: (notification: { fileName: string; number: number }) => void;
  /** Дополнительные чипы под шаблоном (теги, README) */
  chips?: React.ReactNode;
  onOpenPresets?: () => void;
  presetsCount?: number;
}

export const TemplateEditor: React.FC<TemplateEditorProps> = ({
  template,
  primaryTemplate,
  startNumber,
  firstFile,
  initialPackageUrl,
  releasePackageUrl,
  onSetReleasePackageUrl,
  onReleaseFilesParsed,
  linkedTaskNumber,
  onSetTemplate,
  onSetPrimaryTemplate,
  onSetStartNumber,
  onResetTemplate,
  onShowToast,
  chips,
  onOpenPresets,
  presetsCount,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const historyMenuRef = useRef<HTMLDivElement>(null);
  const isPrimary = template === primaryTemplate;
  const [isParsing, setIsParsing] = useState(false);
  const [packageUrl, setPackageUrl] = useState<string>(() => {
    return releasePackageUrl || initialPackageUrl || localStorage.getItem('gd_last_package_url') || '';
  });
  const [recentUrls, setRecentUrls] = useState<string[]>(loadRecentPackageUrls);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [recentPackageFiles, setRecentPackageFiles] = useState<string[]>([]);
  const [parseFeedback, setParseFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEscapeKey(isHistoryOpen, () => setIsHistoryOpen(false));

  useEffect(() => {
    if (!isHistoryOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setIsHistoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isHistoryOpen]);

  useEffect(() => {
    if (releasePackageUrl !== undefined) {
      setPackageUrl(releasePackageUrl);
    } else if (initialPackageUrl && initialPackageUrl.trim() !== '') {
      setPackageUrl(initialPackageUrl.trim());
    }
  }, [releasePackageUrl, initialPackageUrl]);

  const updatePackageUrl = (nextUrl: string) => {
    setPackageUrl(nextUrl);
    onSetReleasePackageUrl?.(nextUrl);
    try {
      localStorage.setItem('gd_last_package_url', nextUrl);
    } catch {
      // ignore
    }
  };

  const rememberRecentUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setRecentUrls((prev) => {
      const next = [trimmed, ...prev.filter((u) => u !== trimmed)].slice(0, MAX_RECENT_URLS);
      try {
        localStorage.setItem(RECENT_PACKAGE_URLS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleFetchUrlFromActiveTab = async () => {
    try {
      const tabInfo = await getActiveTabInfo();
      if (tabInfo?.url) {
        updatePackageUrl(tabInfo.url);
      }
    } catch (e) {
      console.warn('Failed to fetch active tab URL:', e);
    }
  };

  const handleAutoParseNumber = async () => {
    setIsParsing(true);
    setParseFeedback(null);
    setRecentPackageFiles([]);
    try {
      const target = packageUrl.trim() || undefined;
      const res = await parseLastPackageFileNumberFromGreenData(target);
      if (res.success && res.lastNumber !== undefined) {
        onSetStartNumber(res.lastNumber);
        if (onShowToast) {
          onShowToast({
            fileName: res.lastFileName || `Пакет № ${res.lastNumber}`,
            number: res.lastNumber,
          });
        }
        const currentInfo = res.currentLastNumber ? ` (последний: ${res.currentLastNumber})` : '';
        setParseFeedback({
          type: 'success',
          text: `Следующий № ${res.lastNumber}${currentInfo}: ${res.lastFileName || ''}`,
        });
        if (res.allFileNames && res.allFileNames.length > 0) {
          setRecentPackageFiles(res.allFileNames.slice(-4).reverse());
          onReleaseFilesParsed?.(res.allFileNames);
        }
        if (target) {
          rememberRecentUrl(target);
          try {
            localStorage.setItem('gd_last_package_url', target);
          } catch {}
        }
      } else {
        setParseFeedback({
          type: 'error',
          text: res.error || 'В релизном пакете не найдены файлы .guf. Проверьте ссылку',
        });
      }
    } catch (err) {
      console.warn('Error auto-parsing package number:', err);
      setParseFeedback({
        type: 'error',
        text: 'Не удалось получить номер. Откройте карточку релизного пакета и повторите',
      });
    } finally {
      setIsParsing(false);
      setTimeout(() => setParseFeedback(null), 10000);
    }
  };

  return (
    <div>
      <div className="gd-section-title">
        <span className="inline-flex items-center gap-1.5">
          Шаблон имени
          {isPrimary ? (
            <Star
              className="h-3 w-3 fill-[#f59e3b] text-[#f59e3b]"
              aria-label="Основной шаблон"
            />
          ) : (
            <button
              type="button"
              onClick={() => onSetPrimaryTemplate(template)}
              title="Сделать шаблон основным (по умолчанию)"
              className="text-gd-faint hover:text-[#f59e3b] cursor-pointer"
            >
              <Star className="h-3 w-3" />
            </button>
          )}
        </span>
        {onOpenPresets && (
          <button
            type="button"
            onClick={onOpenPresets}
            title="Пресеты шаблонов имён"
            className="normal-case tracking-normal text-[12px] font-semibold text-accent-700 cursor-pointer"
          >
            Пресеты{presetsCount ? ` · ${presetsCount}` : ''}
          </button>
        )}
      </div>

      <div className="gd-group p-2.5 space-y-2.5">
        {/* Шаблон */}
        <div className="flex items-center gap-2 rounded-xl bg-white/70 pl-2.5 pr-1">
          <Wand2 className="h-3.5 w-3.5 flex-shrink-0 text-accent-600" />
          <input
            ref={inputRef}
            type="text"
            value={template}
            onChange={(e) => onSetTemplate(e.target.value)}
            placeholder="{indexPad6}_{type}_{module}_{task}_{cleanName}"
            spellCheck={false}
            aria-label="Шаблон имени файла"
            className="min-w-0 flex-1 bg-transparent py-2 font-mono text-[12px] font-medium text-slate-900 outline-none placeholder:text-gd-faint"
          />
          <button
            type="button"
            onClick={onResetTemplate}
            title="Сбросить к основному шаблону"
            className="icon-btn icon-btn--plain !w-7 !h-7"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Живой предпросмотр имени на выходе */}
        {firstFile && (
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-50/80 border border-gd-border/60 px-2.5 py-1.5 text-[11px] font-mono min-w-0">
            <span className="flex-shrink-0 font-sans font-medium text-gd-muted">На выходе:</span>
            <span
              className="truncate text-slate-800 font-medium"
              title={firstFile.newName || firstFile.originalName}
            >
              {firstFile.newName || firstFile.originalName}
            </span>
          </div>
        )}

        {/* Компактные параметры: начальный номер + чипы */}
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="gd-chip !cursor-text" title="Начальный номер файлов">
            <Hash className="h-3.5 w-3.5 text-accent-600" />
            <input
              type="number"
              min={1}
              value={startNumber}
              onChange={(e) => onSetStartNumber(parseInt(e.target.value, 10) || 1)}
              aria-label="Начальный номер"
              className="w-12 bg-transparent font-mono text-[12px] font-semibold outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
          </label>
          {chips}
        </div>

        {/* Релизный пакет GreenData → автопарсинг номера */}
        <div ref={historyMenuRef} className="relative flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Package className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gd-faint" />
            <input
              type="url"
              value={packageUrl}
              onChange={(e) => updatePackageUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAutoParseNumber();
                }
              }}
              placeholder={linkedTaskNumber ? `Релизный пакет (${linkedTaskNumber})` : 'Ссылка на релизный пакет'}
              aria-label="Ссылка на релизный пакет GreenData"
              className="gd-field !py-1.5 !pl-8 !text-[12px]"
            />
          </div>
          {recentUrls.length > 0 && (
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              title="Недавние релизные пакеты"
              className="icon-btn !w-8 !h-8"
            >
              <History className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleFetchUrlFromActiveTab}
            disabled={isParsing}
            title="Вставить ссылку из активной вкладки"
            className="icon-btn !w-8 !h-8 disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleAutoParseNumber}
            disabled={isParsing}
            isLoading={isParsing}
            title="Получить последний номер файла .guf из релизного пакета и подставить следующий"
            leftIcon={!isParsing ? <Hash className="h-3.5 w-3.5" /> : undefined}
          >
            {isParsing ? '…' : '№'}
          </Button>

          {isHistoryOpen && recentUrls.length > 0 && (
            <div className="gd-menu absolute left-0 right-0 top-full z-40 mt-1.5 p-1.5 space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gd-faint">
                Недавние пакеты
              </div>
              {recentUrls.map((url) => {
                const cardId = extractCardIdFromUrl(url);
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => {
                      updatePackageUrl(url);
                      setIsHistoryOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left text-[11.5px] transition-colors cursor-pointer ${
                      url === packageUrl
                        ? 'bg-gd-accent-light text-accent-800 font-semibold'
                        : 'text-slate-700 hover:bg-gd-fill'
                    }`}
                  >
                    <span className="font-mono truncate flex-1">
                      {cardId ? `Карточка #${cardId}` : url}
                    </span>
                    <span className="text-[10px] text-gd-faint truncate max-w-[140px]">{url}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {parseFeedback && (
          <div
            className={`flex items-center gap-1.5 px-1 text-[12px] font-medium animate-fade-in ${
              parseFeedback.type === 'success' ? 'text-[#0f7a5c]' : 'text-[#b42328]'
            }`}
          >
            {parseFeedback.type === 'success' ? (
              <Check className="h-3.5 w-3.5 flex-shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate">{parseFeedback.text}</span>
          </div>
        )}

        {recentPackageFiles.length > 0 && (
          <div className="rounded-xl bg-gd-fill/70 px-2.5 py-2 space-y-1 animate-fade-in">
            <div className="flex items-center justify-between text-[10.5px] font-semibold text-gd-muted">
              <span>Последние файлы в пакете ({recentPackageFiles.length})</span>
              <button
                type="button"
                onClick={() => setRecentPackageFiles([])}
                className="text-gd-faint hover:text-slate-700 cursor-pointer"
                aria-label="Скрыть список последних файлов"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-0.5">
              {recentPackageFiles.map((name) => (
                <div key={name} className="font-mono text-[10.5px] text-slate-700 truncate" title={name}>
                  {name}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
