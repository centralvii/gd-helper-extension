import { BuildPackage } from '../types';
import { YOUTRACK_CACHE_KEY } from './youtrackParser';

export interface PackageStorageInfo {
  id: string;
  name: string;
  fileCount: number;
  bytes: number;
  updatedAt?: number;
  isActive: boolean;
}

export interface StorageBreakdown {
  idbPackagesBytes: number;
  tasksBytes: number;
  youtrackBytes: number;
  miscBytes: number;
  totalAppBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
  jsHeapUsedBytes: number | null;
  jsHeapLimitBytes: number | null;
  youtrackIssueCount: number;
  recentUrlsCount: number;
  packages: PackageStorageInfo[];
}

interface ChromiumPerformanceMemory {
  usedJSHeapSize: number;
  jsHeapSizeLimit: number;
}

function getLocalStorageItemBytes(key: string): number {
  try {
    const val = localStorage.getItem(key);
    if (!val) return 0;
    return new Blob([key, val]).size;
  } catch {
    return 0;
  }
}

export function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

/**
 * Inspects real memory/storage usage across IndexedDB packages, localStorage caches,
 * browser storage quota (navigator.storage.estimate), and Chromium JS heap.
 */
export async function inspectAppStorage(
  packages: BuildPackage[],
  activePackageId: string
): Promise<StorageBreakdown> {
  const pkgInfos: PackageStorageInfo[] = packages.map((pkg) => {
    const filesBytes = pkg.files.reduce((sum, f) => sum + (f.file?.size || 0), 0);
    const metaBytes = new Blob([
      pkg.name || '',
      pkg.template || '',
      pkg.readmeContent || '',
      pkg.releasePackageUrl || '',
    ]).size;
    return {
      id: pkg.id,
      name: pkg.name,
      fileCount: pkg.files.length,
      bytes: filesBytes + metaBytes,
      updatedAt: pkg.updatedAt,
      isActive: pkg.id === activePackageId,
    };
  });

  const idbPackagesBytes = pkgInfos.reduce((sum, p) => sum + p.bytes, 0);

  const tasksBytes =
    getLocalStorageItemBytes('gd-helper-implementation-tasks') +
    getLocalStorageItemBytes('gd-helper-implementation-active-task-id');

  const youtrackBytes =
    getLocalStorageItemBytes(YOUTRACK_CACHE_KEY) +
    getLocalStorageItemBytes('gd_youtrack_settings');

  let youtrackIssueCount = 0;
  try {
    const rawYt = localStorage.getItem(YOUTRACK_CACHE_KEY);
    if (rawYt) {
      const parsed = JSON.parse(rawYt) as { issues?: unknown[] };
      if (Array.isArray(parsed.issues)) youtrackIssueCount = parsed.issues.length;
    }
  } catch {
    // ignore
  }

  let recentUrlsCount = 0;
  try {
    const rawUrls = localStorage.getItem('gd_recent_package_urls');
    if (rawUrls) {
      const parsed = JSON.parse(rawUrls);
      if (Array.isArray(parsed)) recentUrlsCount = parsed.length;
    }
  } catch {
    // ignore
  }

  const miscKeys = [
    'gd_recent_package_urls',
    'gd_last_package_url',
    'gd-helper-active-tool',
    'gd_theme_mode',
    'gd_alg_header_settings',
    'gd_ai_settings',
  ];
  const miscBytes = miscKeys.reduce((sum, k) => sum + getLocalStorageItemBytes(k), 0);

  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      browserUsageBytes = typeof est.usage === 'number' ? est.usage : null;
      browserQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // ignore
  }

  let jsHeapUsedBytes: number | null = null;
  let jsHeapLimitBytes: number | null = null;
  try {
    const perf = performance as Performance & { memory?: ChromiumPerformanceMemory };
    if (perf?.memory) {
      jsHeapUsedBytes = perf.memory.usedJSHeapSize;
      jsHeapLimitBytes = perf.memory.jsHeapSizeLimit;
    }
  } catch {
    // ignore
  }

  return {
    idbPackagesBytes,
    tasksBytes,
    youtrackBytes,
    miscBytes,
    totalAppBytes: idbPackagesBytes + tasksBytes + youtrackBytes + miscBytes,
    browserUsageBytes,
    browserQuotaBytes,
    jsHeapUsedBytes,
    jsHeapLimitBytes,
    youtrackIssueCount,
    recentUrlsCount,
    packages: pkgInfos,
  };
}

export function clearYouTrackCacheStorage(): void {
  try {
    localStorage.removeItem(YOUTRACK_CACHE_KEY);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.remove(YOUTRACK_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearRecentUrlsStorage(): void {
  try {
    localStorage.removeItem('gd_recent_package_urls');
    localStorage.removeItem('gd_last_package_url');
  } catch {
    // ignore
  }
}
