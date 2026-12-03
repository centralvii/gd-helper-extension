import { ImplementationSection, ImplementationChangeItem, GreenDataParsedPackageNumber } from '../types';
import { pluralizeRu, FILE_FORMS } from './pluralize';

export interface TabInfo {
  url: string;
  title: string;
  cleanTitle: string;
  detectedSectionName?: string; // e.g. 'Алгоритмы', 'Типы объекта', 'Визуалы', 'Бизнес-процессы'
  detectedRawType?: string;     // e.g. 'Форма по умолчанию для "Справочник..."', 'Алгоритм', 'Тип объекта'
  breadcrumb?: string;
  activeTabName?: string;
}

export const DEFAULT_IMPLEMENTATION_SECTIONS: ImplementationSection[] = [
  { id: 'sec-algorithms', name: 'Алгоритмы', order: 0 },
  { id: 'sec-object-types', name: 'Типы объекта', order: 1 },
  { id: 'sec-visuals', name: 'Визуалы', order: 2 },
  { id: 'sec-business-processes', name: 'Бизнес-процессы', order: 3 },
];

/**
 * Semantic keyword dictionary for matching GreenData types to sections
 */
export const SECTION_SEMANTIC_GROUPS = {
  visuals: {
    canonical: 'Визуалы',
    keywords: [
      'форма по умолчанию', 'форма', 'формы', 'экранная форма', 'экранные формы',
      'визуал', 'визуалы', 'визуальное представление', 'визуальные представления',
      'visual', 'visuals', 'view', 'views', 'form', 'forms', 'ui', 'интерфейс',
      'карточка', 'карточки', 'виджет', 'виджеты', 'компонент', 'компоненты',
      'разметка', 'layout'
    ],
  },
  algorithms: {
    canonical: 'Алгоритмы',
    keywords: [
      'алгоритм', 'алгоритмы', 'algorithm', 'algorithms', 'algo', 'alg',
      'скрипт', 'скрипты', 'script', 'scripts', 'код', 'code',
      'вычисление', 'расчет', 'calc', 'calculation', 'рассчитать',
      'валидация', 'valid', 'validation',
      'фильтрация', 'filter', 'filtering',
      'обработчик', 'handler', 'событие', 'event',
      'до сохранения', 'после сохранения', 'before_save', 'after_save'
    ],
  },
  objectTypes: {
    canonical: 'Типы объекта',
    keywords: [
      'тип объекта', 'типы объекта', 'типы объектов', 'object type', 'object types',
      'objecttype', 'object-type', 'object_type', 'struct', 'structure', 'структура', 'структуры',
      'сущность', 'сущности', 'entity', 'entities', 'модель данных', 'data model',
      'атрибут', 'атрибуты', 'поле', 'поля', 'свойства'
    ],
  },
  processes: {
    canonical: 'Бизнес-процессы',
    keywords: [
      'бизнес-процесс', 'бизнес процесс', 'бизнес-процессы', 'бизнес процессы',
      'процесс', 'процессы', 'process', 'processes', 'workflow', 'workflows',
      'бп', 'bp', 'маршрут', 'маршруты', 'статус', 'статусы', 'жизненный цикл'
    ],
  },
  reports: {
    canonical: 'Печатные формы',
    keywords: [
      'печатная форма', 'печатные формы', 'print form', 'printform', 'печать',
      'отчет', 'отчеты', 'report', 'reports', 'документ', 'документы',
      'шаблон документа', 'excel', 'word', 'pdf'
    ],
  },
  tables: {
    canonical: 'Справочники и таблицы',
    keywords: [
      'таблица', 'таблицы', 'table', 'tables', 'справочник', 'справочники',
      'dictionary', 'dictionaries', 'dict', 'реестр', 'реестры', 'список', 'списки', 'grid'
    ],
  },
  integrations: {
    canonical: 'Интеграции',
    keywords: [
      'интеграция', 'интеграции', 'integration', 'integrations',
      'api', 'rest', 'soap', 'сервис', 'веб-сервис', 'внешняя система'
    ],
  },
  updatePackages: {
    canonical: 'Пакеты обновления',
    keywords: [
      'пакет обновления', 'пакеты обновления', 'пакет обновлений', 'пакеты обновлений',
      'релизный пакет', 'релизные пакеты', 'релизный', 'пакет', 'пакеты', 'update package', 'release package'
    ],
  },
};

/**
 * Detects if a title, description, or URL corresponds to a GreenData update package / release package
 */
export function isGreenDataUpdatePackage(titleOrDescription?: string | null, url?: string | null): boolean {
  if (!titleOrDescription && !url) return false;
  const combined = `${titleOrDescription || ''} ${url || ''}`.toLowerCase().trim();
  return (
    combined.includes('релизный пакет') ||
    combined.includes('пакет обновления') ||
    combined.includes('пакет обновлений') ||
    (combined.includes('пакет') && combined.includes('релиз')) ||
    isUpdateCreationPage(titleOrDescription)
  );
}

/**
 * Clean up tab title by removing common website suffix/prefixes
 */
export function cleanTabTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  let title = rawTitle.trim();

  // Remove common portal prefixes/suffixes
  title = title
    .replace(/^GreenData\s*[-|–—:]\s*/i, '')
    .replace(/\s*[-|–—:]\s*GreenData$/i, '')
    .replace(/\s*[-|–—:]\s*Jira$/i, '')
    .replace(/\s*[-|–—:]\s*Confluence$/i, '')
    .replace(/\s*[-|–—:]\s*GitLab$/i, '')
    .replace(/\s*[-|–—:]\s*GitHub$/i, '');

  return title.trim() || rawTitle.trim();
}

/**
 * Sanitizes page name or title for safe usage in file names and ZIP archives
 */
export function sanitizeCleanName(name: string): string {
  if (!name) return '';
  let clean = name.trim();

  // Replace colons with " - "
  clean = clean.replace(/\s*:\s*/g, ' - ');

  // Replace slashes and backslashes with hyphens
  clean = clean.replace(/[/\\]+/g, '-');

  // Replace double quotes with Russian typographical quotes « »
  clean = clean.replace(/"([^"]*)"/g, '«$1»').replace(/"/g, '');

  // Remove illegal characters for filesystems: * ? < > |
  clean = clean.replace(/[*?<>|]/g, '');

  // Collapse multiple spaces or dashes
  clean = clean.replace(/\s+/g, ' ');
  clean = clean.replace(/-{2,}/g, '-');

  // Strip leading/trailing dots, hyphens, and whitespace
  clean = clean.replace(/^[-_.\s]+/, '').replace(/[-_.\s]+$/, '');

  return clean;
}

/**
 * Wraps title or description in Russian quotes «...» if not already in quotes
 */
export function formatTitleInQuotes(title: string): string {
  if (!title) return '';
  const trimmed = title.trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('«') && trimmed.endsWith('»')) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed;
  }
  return `«${trimmed}»`;
}

/**
 * Checks whether a URL is a valid GreenData card URL containing /card/<id>
 */
export function isValidGreenDataCardUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  return /(?:#\/card\/|\/card\/)[a-zA-Z0-9_-]+/i.test(trimmed);
}

/**
 * Extracts card ID from a GreenData card URL (the value after /card/)
 * e.g. "https://expo.greendatasoft.ru/#/card/9555317" -> "9555317"
 * e.g. "https://expo.greendatasoft.ru/#/card/660409?_k=123" -> "660409"
 */
export function extractCardIdFromUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const match = rawUrl.match(/(?:#\/card\/|\/card\/)([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : null;
}

/**
 * Trims a GreenData card URL to its base card route (e.g. https://expo.greendatasoft.ru/#/card/660409)
 * stripping subroutes, query params, or extra fragments after the card ID.
 * Returns empty string if the URL does not contain a valid /card/ route.
 */
export function trimGreenDataUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // 1. GreenData card hash route: ...#/card/<id>
  const cardMatch = trimmed.match(/^(https?:\/\/[^#?]+).*?(#\/card\/[a-zA-Z0-9_-]+)/i);
  if (cardMatch) {
    const base = cardMatch[1].replace(/\/+$/, '');
    const cardPart = cardMatch[2];
    return `${base}/${cardPart}`;
  }

  // 2. GreenData card path route (without hash): .../card/<id>
  const pathCardMatch = trimmed.match(/^(https?:\/\/[^#?]+.*?\/card\/[a-zA-Z0-9_-]+)/i);
  if (pathCardMatch) {
    return pathCardMatch[1];
  }

  // If there is no "/card" in the URL (e.g. #/CreateUpdate?_k=...), do not attach it
  return '';
}

/**
 * Normalizes a URL by trimming, converting host/path to lowercase, and stripping trailing slash
 */
export function normalizeUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = trimGreenDataUrl(rawUrl);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}${parsed.hash}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

/**
 * Checks whether two URLs point to the same resource
 */
export function isSameUrl(url1?: string, url2?: string): boolean {
  if (!url1 || !url2) return false;
  const n1 = normalizeUrl(url1);
  const n2 = normalizeUrl(url2);
  return Boolean(n1 && n2 && n1 === n2);
}

/**
 * Formats a GreenData URL for concise UI display (e.g. expo.greendatasoft.ru/#/card/9555317)
 */
export function formatSourceUrlDisplay(url?: string): string {
  if (!url) return '';
  const trimmed = trimGreenDataUrl(url);
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * Determines whether a string refers to a visual presentation, default form, or UI view
 */
export function isVisualOrForm(text?: string): boolean {
  if (!text) return false;
  const low = text.toLowerCase();
  return (
    low.includes('форма по умолчанию') ||
    low.includes('экранная форма') ||
    low.includes('экранные формы') ||
    low.includes('визуальное представление') ||
    low.includes('визуальные представления') ||
    low.includes('форма') ||
    low.includes('формы') ||
    low.includes('визуал') ||
    low.includes('визуалы')
  );
}

/**
 * Extracts target entity/category name from visual or form titles like:
 * - 'Форма по умолчанию для "Тип объекта"' -> 'Тип объекта'
 * - '«Форма по умолчанию для "Тип объекта"»' -> 'Тип объекта'
 * - 'Форма для «Клиент»' -> 'Клиент'
 * - 'Форма "Тип объекта"' -> 'Тип объекта'
 * - 'Визуальное представление для "Договор"' -> 'Договор'
 */
export function extractVisualQuotedTarget(text?: string): string | null {
  if (!text) return null;
  const raw = text.trim();
  if (!raw) return null;

  // 1. Direct match for pattern: (для)? ["'«“‘]([^"'»”’]+)["'»”’]
  const dlaMatch = raw.match(/(?:по\s*умолчанию\s*)?для\s+(?:[^"'«“‘\n\r]{0,30}?)["'«“‘]([^"'»”’]+)["'»”’]/i);
  if (dlaMatch && dlaMatch[1]?.trim()) {
    return dlaMatch[1].trim();
  }

  // 2. Pattern: (форма|визуал|представление) ... ["'«“‘]([^"'»”’]+)["'»”’]
  const formMatch = raw.match(/(?:форма|визуал|представление)[^"'«“‘]*?["'«“‘]([^"'»”’]+)["'»”’]/i);
  if (formMatch && formMatch[1]?.trim()) {
    const content = formMatch[1].trim();
    // If outer quotes were captured around the entire phrase (e.g. «Форма по умолчанию для "Тип объекта"»)
    if (content.toLowerCase().startsWith('форма') || content.toLowerCase().startsWith('визуал')) {
      const innerMatch =
        content.match(/для\s+(?:[^"'«“‘\n\r]{0,30}?)["'«“‘]([^"'»”’]+)["'»”’]/i) ||
        content.match(/["'«“‘]([^"'»”’]+)["'»”’]/);
      if (innerMatch && innerMatch[1]?.trim()) {
        return innerMatch[1].trim();
      }
    } else {
      return content;
    }
  }

  return null;
}

/**
 * Searches existing sections for a section matching the target name extracted from quotes.
 * Supports exact match, normalized clean match, semantic groups (e.g. "Тип объекта" -> "Типы объекта"),
 * and word stem / substring match.
 */
export function findSectionForQuotedTarget(
  target: string,
  sections: ImplementationSection[]
): ImplementationSection | null {
  if (!target || !sections || sections.length === 0) return null;
  const targetLow = target.toLowerCase().trim();

  // 1. Exact or clean match with section name
  for (const sec of sections) {
    const sName = sec.name.toLowerCase().trim();
    const sNameClean = sName.replace(/\s*\([^)]*\)/g, '').trim();
    if (sName === targetLow || sNameClean === targetLow) {
      return sec;
    }
  }

  // 2. Semantic category check:
  // e.g. target is "Тип объекта" -> matches group 'objectTypes' (keywords contain 'тип объекта')
  // -> finds section matching 'Типы объекта' or canonical group name
  for (const group of Object.values(SECTION_SEMANTIC_GROUPS)) {
    const targetMatchesGroup = group.keywords.some(
      (kw) => kw.length >= 3 && (targetLow === kw || targetLow.includes(kw))
    );
    if (targetMatchesGroup) {
      const groupCanonical = group.canonical.toLowerCase();
      const matched = sections.find((sec) => {
        const sName = sec.name.toLowerCase();
        return (
          sec.id === `sec-${groupCanonical}` ||
          sName.includes(groupCanonical) ||
          group.keywords.some((kw) => kw.length >= 3 && sName.includes(kw))
        );
      });
      if (matched) {
        return matched;
      }
    }
  }

  // 3. Substring containment or token stem overlap
  // e.g. target "Тип объекта" vs section "Типы объекта"
  // e.g. target "Справочник" vs section "Справочники и таблицы"
  // e.g. target "Договор" vs section "Договоры"
  for (const sec of sections) {
    const sName = sec.name.toLowerCase().trim();
    const sNameClean = sName.replace(/\s*\([^)]*\)/g, '').trim();

    if (
      sName.includes(targetLow) ||
      targetLow.includes(sName) ||
      sNameClean.includes(targetLow) ||
      targetLow.includes(sNameClean)
    ) {
      return sec;
    }

    const sTokens = sName.split(/[\s/(),.\-_"]+/).filter((t) => t.length >= 3);
    const targetTokens = targetLow.split(/[\s/(),.\-_"]+/).filter((t) => t.length >= 3);
    const hasTokenOverlap =
      targetTokens.length > 0 &&
      targetTokens.every((tt) =>
        sTokens.some((st) => st === tt || st.startsWith(tt) || tt.startsWith(st))
      );
    if (hasTokenOverlap) {
      return sec;
    }
  }

  return null;
}

/**
 * Match raw detected type or title/URL string against standard GreenData categories
 */
export function detectGreenDataSection(
  title: string,
  url: string,
  domTypeHint?: string
): { sectionName: string; rawType?: string } | null {
  const urlWithoutQuery = url.split('?')[0];
  const combined = `${domTypeHint || ''} ${title} ${urlWithoutQuery}`.toLowerCase();

  // 1. Check if this is a visual / default form with a quoted entity
  // e.g. 'Форма по умолчанию для "Тип объекта"' -> target is 'Тип объекта'
  const visualCandidate = domTypeHint || title || '';
  if (isVisualOrForm(visualCandidate)) {
    const quotedTarget = extractVisualQuotedTarget(visualCandidate);
    if (quotedTarget) {
      const qLow = quotedTarget.toLowerCase().trim();
      for (const group of Object.values(SECTION_SEMANTIC_GROUPS)) {
        if (group.keywords.some((kw) => kw.length >= 3 && (qLow === kw || qLow.includes(kw)))) {
          return { sectionName: group.canonical, rawType: domTypeHint || title };
        }
      }
    }
    // If no quoted target, or target doesn't match standard non-visual category:
    // Rule: "если его нет - то это визуал"
    return { sectionName: 'Визуалы', rawType: domTypeHint || title };
  }

  // Check DOM Type Hint first
  if (domTypeHint) {
    const hintLow = domTypeHint.toLowerCase().trim();
    for (const group of Object.values(SECTION_SEMANTIC_GROUPS)) {
      if (group.keywords.some((kw) => hintLow.includes(kw) || kw.includes(hintLow))) {
        return { sectionName: group.canonical, rawType: domTypeHint };
      }
    }
    // If domTypeHint didn't match standard groups but starts with "Форма"
    if (hintLow.includes('форм') || hintLow.includes('визуал')) {
      return { sectionName: 'Визуалы', rawType: domTypeHint };
    }
  }

  // Check Title & URL heuristics
  for (const group of Object.values(SECTION_SEMANTIC_GROUPS)) {
    if (group.keywords.some((kw) => kw.length >= 4 && combined.includes(kw))) {
      return { sectionName: group.canonical, rawType: domTypeHint || group.canonical };
    }
  }

  return null;
}

/**
 * Extracts clean object type name from tabInfo (e.g. 'Форма по умолчанию для "Выражение"' -> 'Выражение').
 */
export function resolveDetectedTypeName(tabInfo: {
  detectedRawType?: string;
  detectedSectionName?: string;
  title?: string;
  cleanTitle?: string;
}): string | null {
  const raw = (tabInfo.detectedRawType || '').trim();
  const quoted =
    extractVisualQuotedTarget(raw) ||
    extractVisualQuotedTarget(tabInfo.cleanTitle || tabInfo.title);
  if (quoted) {
    return quoted;
  }
  if (raw && !/^без названия$/i.test(raw)) {
    return raw;
  }
  const sec = (tabInfo.detectedSectionName || '').trim();
  if (sec) return sec;
  return null;
}

/**
 * Intelligently scores and matches a detected GreenData type, tab info, or file name
 * against the user's actual created sections in the current task.
 */
export function matchSectionForType(
  input: {
    detectedRawType?: string;
    detectedSectionName?: string;
    title?: string;
    url?: string;
    fileName?: string;
    breadcrumb?: string;
    activeTab?: string;
  },
  sections: ImplementationSection[]
): { section: ImplementationSection; reason: string } | null {
  if (!sections || sections.length === 0) return null;

  const candidateText = input.title || input.detectedRawType || input.fileName || '';

  // Priority Rule for Visuals / Forms:
  // "название визуала будет как Форма по умолчанию для 'Тип объекта'.
  // Название в этом случае находится в ковычках, и по нему нужно тоже распределять"
  if (isVisualOrForm(candidateText) || isVisualOrForm(input.detectedRawType) || isVisualOrForm(input.title)) {
    const quotedTarget =
      extractVisualQuotedTarget(input.detectedRawType) ||
      extractVisualQuotedTarget(input.title) ||
      extractVisualQuotedTarget(candidateText);

    if (quotedTarget) {
      const matchedSection = findSectionForQuotedTarget(quotedTarget, sections);
      if (matchedSection) {
        return {
          section: matchedSection,
          reason: `Название «${quotedTarget}» → раздел «${matchedSection.name}»`,
        };
      }
      // If a concrete object type in quotes (e.g. "Выражение") has no matching section yet,
      // return null unless the quoted target itself explicitly refers to visuals/forms.
      if (!/форм|визуал|представлен|view|form|visual/i.test(quotedTarget)) {
        return null;
      }
    }

    // No quoted target (or explicitly visual/form): map to Visuals section
    const visualsSection = sections.find(
      (s) =>
        s.id === 'sec-visuals' ||
        s.name.toLowerCase() === 'визуалы' ||
        s.name.toLowerCase().includes('визуал') ||
        s.name.toLowerCase().includes('форм')
    );
    if (visualsSection) {
      return {
        section: visualsSection,
        reason: quotedTarget
          ? `Раздела для «${quotedTarget}» нет → как визуал, раздел «${visualsSection.name}»`
          : `Визуальная форма → раздел «${visualsSection.name}»`,
      };
    }
  }

  let bestSection: ImplementationSection | null = null;
  let bestScore = 0;
  let bestReason = '';

  const rawType = (input.detectedRawType || '').toLowerCase().trim();
  const secName = (input.detectedSectionName || '').toLowerCase().trim();
  const title = (input.title || '').toLowerCase().trim();
  const fileName = (input.fileName || '').toLowerCase().trim();
  const breadcrumb = (input.breadcrumb || '').toLowerCase().trim();
  const activeTab = (input.activeTab || '').toLowerCase().trim();

  // Primary search targets
  const allInputText = `${rawType} ${secName} ${title} ${fileName} ${breadcrumb} ${activeTab}`.toLowerCase();

  for (const sec of sections) {
    const sName = sec.name.toLowerCase().trim();
    let score = 0;
    const matchReasons: string[] = [];

    // 1. Exact match with section name
    if (rawType && (sName === rawType || sName.replace(/\s*\([^)]*\)/g, '').trim() === rawType)) {
      score += 150;
      matchReasons.push(`точное совпадение с «${input.detectedRawType}»`);
    } else if (secName && (sName === secName || sName.replace(/\s*\([^)]*\)/g, '').trim() === secName)) {
      score += 120;
      matchReasons.push(`совпадение с категорией «${input.detectedSectionName}»`);
    }

    // 2. Substring containment
    // e.g. section "Форма по умолчанию (визуалы)" contains "Форма по умолчанию"
    if (rawType && rawType.length >= 3 && sName.includes(rawType)) {
      score += 110;
      matchReasons.push(`раздел содержит «${input.detectedRawType}»`);
    } else if (rawType && rawType.length >= 3 && rawType.includes(sName)) {
      score += 90;
      matchReasons.push(`тип содержит «${sec.name}»`);
    }

    // Substring containment between clean section name (without parenthesis) and rawType
    const sNameClean = sName.replace(/\s*\([^)]*\)/g, '').trim();
    if (rawType && sNameClean.length >= 4 && (rawType.includes(sNameClean) || sNameClean.includes(rawType))) {
      score += 95;
      matchReasons.push(`совпадение с «${sec.name}»`);
    }

    // 3. Multi-token overlap (e.g. "Форма", "по", "умолчанию", "визуалы")
    const sTokens = sName.split(/[\s/(),.\-_"]+/).filter((t) => t.length >= 3);
    const inputTokens = allInputText.split(/[\s/(),.\-_"]+/).filter((t) => t.length >= 3);

    for (const st of sTokens) {
      for (const it of inputTokens) {
        if (st === it) {
          score += 40;
          matchReasons.push(`совпадение слова «${st}»`);
        } else if (st.startsWith(it) || it.startsWith(st)) {
          score += 25;
          matchReasons.push(`совпадение корня «${st}»`);
        }
      }
    }

    // 4. Semantic group matching
    for (const group of Object.values(SECTION_SEMANTIC_GROUPS)) {
      const inputHasGroup = group.keywords.some((kw) => kw.length >= 3 && allInputText.includes(kw));
      const sectionHasGroup = group.keywords.some((kw) => kw.length >= 3 && sName.includes(kw));

      if (inputHasGroup && sectionHasGroup) {
        score += 65;
        matchReasons.push(`семантическая группа «${group.canonical}»`);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestSection = sec;
      bestReason = matchReasons[0] || `Совпадение с разделом «${sec.name}»`;
    }
  }

  if (bestSection && bestScore >= 20) {
    return { section: bestSection, reason: bestReason };
  }

  return null;
}

/**
 * Automatically determines the appropriate section for a package file
 */
export function detectFileSection(
  file: { newName?: string; cleanName?: string; originalName: string },
  sections: ImplementationSection[]
): ImplementationSection | null {
  const name = file.newName || file.cleanName || file.originalName;
  const matchResult = matchSectionForType({ fileName: name, title: name }, sections);
  return matchResult ? matchResult.section : null;
}

/**
 * Retrieves the currently active browser tab in Chrome and thoroughly inspects GreenData DOM
 */
export async function getActiveTabInfo(): Promise<TabInfo | null> {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const activeTab = tabs[0] || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

      if (activeTab && activeTab.url && activeTab.id) {
        let rawTitle = activeTab.title || activeTab.url;
        let clean = cleanTabTitle(rawTitle);

        let domTypeHint: string | undefined;
        let domBreadcrumb: string | undefined;
        let domActiveTab: string | undefined;

        // Inspect GreenData DOM if chrome.scripting is available
        if (chrome.scripting && !activeTab.url.startsWith('chrome://') && !activeTab.url.startsWith('edge://')) {
          try {
            const results = await chrome.scripting.executeScript({
              target: { tabId: activeTab.id },
              func: async () => {
                let typeHint = '';
                let backendTypeName = '';
                let titleHint = '';
                let breadcrumbHint = '';
                let activeTabHint = '';

                // 0. Backend API lookup for exact object type name (cached on window)
                try {
                  const hashOrHref = `${window.location.hash || ''} ${window.location.href || ''}`;
                  const typeId = hashOrHref.match(/\/type\/(\d+)/i)?.[1];
                  const cardId = hashOrHref.match(/\/card\/(\d+)/i)?.[1];
                  const w = window as unknown as { __gdObjTypeCache?: Record<string, string> };
                  if (!w.__gdObjTypeCache) w.__gdObjTypeCache = {};

                  if (typeId && w.__gdObjTypeCache[typeId]) {
                    backendTypeName = w.__gdObjTypeCache[typeId];
                  } else if (typeId) {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 1500);
                    try {
                      const res = await fetch('/api/sys/objTypes/list', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ids: [Number(typeId)] }),
                        credentials: 'include',
                        signal: controller.signal,
                      });
                      if (res.ok) {
                        const json = await res.json();
                        const entry = json?.[typeId] || json?.[Number(typeId)] || json?.data?.[typeId];
                        const resolved = entry?.localeNames?.ru || entry?.name;
                        if (typeof resolved === 'string' && resolved.trim()) {
                          backendTypeName = resolved.trim();
                          w.__gdObjTypeCache[typeId] = backendTypeName;
                        }
                      }
                    } finally {
                      clearTimeout(timer);
                    }
                  }

                  if (!backendTypeName && cardId) {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 1500);
                    try {
                      const res = await fetch(`/api/sys/dynamicObjects/${cardId}/visuals/active`, {
                        credentials: 'include',
                        signal: controller.signal,
                      });
                      if (res.ok) {
                        const json = await res.json();
                        const ownerType = json?.ownerType || json?.data?.ownerType;
                        const resolved = ownerType?.localeNames?.ru || ownerType?.name;
                        if (typeof resolved === 'string' && resolved.trim()) {
                          backendTypeName = resolved.trim();
                          if (ownerType?.id) {
                            w.__gdObjTypeCache[String(ownerType.id)] = backendTypeName;
                          }
                        }
                      }
                    } finally {
                      clearTimeout(timer);
                    }
                  }

                  if (!backendTypeName && cardId) {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 1500);
                    try {
                      const res = await fetch(`/api/sys/dynamicObjects/${cardId}`, {
                        credentials: 'include',
                        signal: controller.signal,
                      });
                      if (res.ok) {
                        const json = await res.json();
                        const typeValues = json?.values?.TYPE_ID?.value?.[0]?.values;
                        const resolved = typeValues?.NAME?.locales?.ru || typeValues?.NAME?.value;
                        if (typeof resolved === 'string' && resolved.trim()) {
                          backendTypeName = resolved.trim();
                          const resolvedId = typeValues?.ID?.value;
                          if (resolvedId) {
                            w.__gdObjTypeCache[String(resolvedId)] = backendTypeName;
                          }
                        }
                      }
                    } finally {
                      clearTimeout(timer);
                    }
                  }
                } catch {
                  // fallback to DOM inspection below
                }

                // 1. Direct inspection of GreenData visualSettingsControl / visual-settings-control
                const vsElements = document.querySelectorAll(
                  '.visualSettingsControl, .visual-settings-control, [class*="visualSettings"], [class*="visual-settings"]'
                );
                for (const vsControl of Array.from(vsElements)) {
                  // A. Find label span inside visual-settings-control
                  const labelSpan = vsControl.querySelector(
                    'span[class*="LJdGz"], span[class*="zhI7f"], div[class*="_12uCt"], span[id], [class*="visual-settings"] span'
                  );
                  if (labelSpan) {
                    const clone = labelSpan.cloneNode(true) as HTMLElement;
                    clone
                      .querySelectorAll(
                        'span[class*="_2I0rRBp"], [class*="tooltip"], button, i, svg'
                      )
                      .forEach((e) => e.remove());
                    const t = (clone.textContent || '').trim();
                    if (
                      t &&
                      !t.includes('Выбрать элемент') &&
                      !t.includes('Редактировать визуальное') &&
                      !t.includes('Дополнительные действия')
                    ) {
                      typeHint = t;
                      break;
                    }
                  }

                  // B. If not found in span, inspect text in vsControl
                  if (!typeHint) {
                    const clone = vsControl.cloneNode(true) as HTMLElement;
                    clone
                      .querySelectorAll(
                        'button, .btn, span[class*="_2I0rRBp"], [class*="tooltip"], i, svg'
                      )
                      .forEach((e) => e.remove());
                    const raw = (clone.textContent || '').trim();
                    if (raw) {
                      const match = raw.match(/Для\s*["'«“‘]([^"'»”’]+)["'»”’]/i);
                      if (match && match[1]) {
                        typeHint = match[1].trim();
                        break;
                      } else {
                        const firstLine = raw.split(/[\n\r]+/)[0]?.trim();
                        if (
                          firstLine &&
                          firstLine.length > 1 &&
                          firstLine.length < 80 &&
                          !firstLine.includes('Редактировать')
                        ) {
                          typeHint = firstLine;
                          break;
                        }
                      }
                    }
                  }
                }

                // 2. Look for active selected item in GreenData selects
                if (!typeHint) {
                  const activeSelects = document.querySelectorAll(
                    '.ant-select-selection-item, .ant-select-selection-selected-value, [class*="selected-value"], [class*="selection-item"], [data-qa*="visual"], [data-qa*="form"]'
                  );
                  for (const s of Array.from(activeSelects)) {
                    const text = (s.textContent || '').trim();
                    if (
                      text &&
                      (text.includes('Форма') ||
                        text.includes('форма') ||
                        text.includes('Визуал') ||
                        text.includes('Алгоритм') ||
                        text.includes('Процесс') ||
                        text.includes('Отчет') ||
                        text.includes('Справочник'))
                    ) {
                      typeHint = text;
                      break;
                    }
                  }
                }

                // 3. Badges and entity indicators
                const badges = document.querySelectorAll(
                  '.object-type-badge, .gd-type-badge, [class*="type-badge"], [class*="typeBadge"], [class*="objectType"], [class*="object-type"], [data-type], [data-object-type]'
                );
                for (const b of Array.from(badges)) {
                  const val = b.getAttribute('data-type') || b.getAttribute('data-object-type') || b.textContent || '';
                  if (val.trim()) {
                    typeHint = typeHint || val.trim();
                    break;
                  }
                }

                // 4. Breadcrumbs
                const breadcrumbs = document.querySelectorAll(
                  '.ant-breadcrumb, .breadcrumb, .breadcrumbs, [class*="breadcrumb"], .page-header, .header-title'
                );
                for (const b of Array.from(breadcrumbs)) {
                  const text = (b.textContent || '').trim();
                  if (text) {
                    breadcrumbHint = text;
                    break;
                  }
                }

                // 5. Active tabs
                const activeTabs = document.querySelectorAll(
                  '.ant-tabs-tab-active, .tab-header.active, .active-tab, [role="tab"][aria-selected="true"]'
                );
                for (const at of Array.from(activeTabs)) {
                  const text = (at.textContent || '').trim();
                  if (text) {
                    activeTabHint = text;
                    break;
                  }
                }

                // 6. Header / title element in page (Priority: bold .base-theme-input, then .page-name-wrapper .page-h)
                const boldInputs = Array.from(
                  document.querySelectorAll<HTMLInputElement>(
                    '.control .full-width-tooltip input.base-theme-input, .full-width-tooltip input.base-theme-input'
                  )
                );
                for (const input of boldInputs) {
                  const w = input.style?.fontWeight?.toLowerCase() || '';
                  if (w === 'bold' || w === '700' || Number(w) >= 600 || input.getAttribute('style')?.toLowerCase().includes('font-weight: bold')) {
                    const v = (input.value || input.getAttribute('value') || '').trim();
                    if (v) {
                      titleHint = v;
                      break;
                    }
                  }
                }

                const pageNameElem = !titleHint ? document.querySelector(
                  '.page-name-wrapper .page-h, [class*="page-name-wrapper"] [class*="page-h"], .page-name-wrapper [title], .page-name-wrapper span, .page-name-wrapper, .page-h, [class*="page-h"]'
                ) : null;
                if (pageNameElem) {
                  const titleAttr = pageNameElem.getAttribute('title')?.trim();
                  if (titleAttr) {
                    titleHint = titleAttr;
                  } else {
                    const clone = pageNameElem.cloneNode(true) as HTMLElement;
                    clone.querySelectorAll('button, svg, [class*="tooltip"], i').forEach((e) => e.remove());
                    const t = clone.textContent?.trim();
                    if (t) titleHint = t;
                  }
                }

                if (!titleHint) {
                  const h1 = document.querySelector(
                    'h1, h2, .title, .form-title, .page-header-title, [class*="page-title"], [class*="pageTitle"], [class*="card-title"], [class*="cardTitle"]'
                  );
                  if (h1 && h1.textContent) {
                    titleHint = h1.textContent.trim();
                  }
                }

                // 7. Input fields for Name / Title
                if (!titleHint) {
                  const nameInput = document.querySelector(
                    'input[name="name"], input[name="title"], input[placeholder*="название"], input[placeholder*="Наименование"], input[placeholder*="Имя"]'
                  );
                  if (nameInput && (nameInput as HTMLInputElement).value) {
                    titleHint = (nameInput as HTMLInputElement).value.trim();
                  }
                }

                return {
                  typeHint: backendTypeName || typeHint || null,
                  titleHint: titleHint || null,
                  breadcrumbHint: breadcrumbHint || null,
                  activeTabHint: activeTabHint || null,
                };
              },
            });

            if (results && results[0] && results[0].result) {
              const res = results[0].result as {
                typeHint: string | null;
                titleHint: string | null;
                breadcrumbHint: string | null;
                activeTabHint: string | null;
              };
              if (res.typeHint) domTypeHint = res.typeHint;
              if (res.breadcrumbHint) domBreadcrumb = res.breadcrumbHint;
              if (res.activeTabHint) domActiveTab = res.activeTabHint;
              if (res.titleHint) {
                clean = cleanTabTitle(res.titleHint);
                rawTitle = res.titleHint;
              }
            }
          } catch {
            // Scripting may be restricted on some domains, fallback to title/url regex
          }
        }

        const detected = detectGreenDataSection(clean, activeTab.url, domTypeHint);

        return {
          url: activeTab.url,
          title: rawTitle,
          cleanTitle: clean,
          detectedSectionName: detected?.sectionName,
          detectedRawType: domTypeHint || detected?.rawType,
          breadcrumb: domBreadcrumb,
          activeTabName: domActiveTab,
        };
      }
    }
  } catch (error) {
    console.warn('Could not query active Chrome tab:', error);
  }

  // Fallback for development / mock
  if (typeof window !== 'undefined' && window.location) {
    const rawTitle = document.title || 'Текущая страница';
    const clean = cleanTabTitle(rawTitle);
    const detected = detectGreenDataSection(clean, window.location.href);
    return {
      url: window.location.href,
      title: rawTitle,
      cleanTitle: clean,
      detectedSectionName: detected?.sectionName,
      detectedRawType: detected?.rawType,
    };
  }

  return null;
}

/**
 * Detects if a text, page name, or URL corresponds to GreenData update package creation
 */
export function isUpdateCreationPage(text?: string | null): boolean {
  if (!text) return false;
  const low = text.toLowerCase().trim();
  return (
    low.includes('создание обновлен') ||
    low.includes('создание пакета обновлен') ||
    low.includes('создания обновлен') ||
    low === 'пакет обновления' ||
    low === 'пакет обновлений'
  );
}

/**
 * Injected function to extract the GreenData page name directly from the DOM
 * Target markup: <div class="flex-auto page-name-wrapper"><span class="page-h ... title="...">...</span></div>
 */
export function extractGreenDataPageNameFromDom(): string | null {
  const stripVersionDateSuffix = (str: string): string =>
    str.replace(/\s*\(Версия\s*№?\s*\d+\s+от\s+\d{4}[-.]\d{2}[-.]\d{2}\)\s*$/i, '').trim();

  const checkUpdateCreation = (str: string | null | undefined): string | null => {
    if (!str) return null;
    const cleaned = stripVersionDateSuffix(str);
    if (!cleaned) return null;
    const low = cleaned.toLowerCase();
    if (
      low.includes('создание обновлен') ||
      low.includes('создание пакета обновлен') ||
      low.includes('создания обновлен') ||
      low === 'пакет обновления' ||
      low === 'пакет обновлений'
    ) {
      return 'Пакет обновления';
    }
    return cleaned;
  };

  // 0. Primary object title input in GreenData card:
  // <div class="control"><span class="... full-width-tooltip"><input class="... base-theme-input" value="..." style="... font-weight: bold;">
  const titleInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>(
      '.control .full-width-tooltip input.base-theme-input, .full-width-tooltip input.base-theme-input'
    )
  );
  for (const input of titleInputs) {
    const inlineWeight = input.style?.fontWeight?.toLowerCase() || '';
    const isBold =
      inlineWeight === 'bold' ||
      inlineWeight === '700' ||
      Number(inlineWeight) >= 600 ||
      input.getAttribute('style')?.toLowerCase().includes('font-weight: bold');
    if (isBold) {
      const val = (input.value || input.getAttribute('value') || '').trim();
      if (val) return checkUpdateCreation(val);
    }
  }

  // 1. Primary: .page-name-wrapper .page-h
  const selectors = [
    '.page-name-wrapper .page-h',
    '.page-name-wrapper [title]',
    '[class*="page-name-wrapper"] [class*="page-h"]',
    '[class*="page-name-wrapper"] [title]',
    '.page-name-wrapper span',
    '.page-name-wrapper',
    '.page-h',
    '[class*="page-h"]',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) {
      const titleAttr = el.getAttribute('title')?.trim();
      if (titleAttr) return checkUpdateCreation(titleAttr);
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('button, svg, [class*="tooltip"], i').forEach((e) => e.remove());
      const text = clone.textContent?.trim();
      if (text) return checkUpdateCreation(text);
    }
  }

  // 2. Secondary: page-header-title, form-title, h1
  const secondary = [
    '.page-header-title',
    '.form-title',
    'h1',
    '[class*="page-title"]',
    '[class*="pageTitle"]',
    '[class*="card-title"]',
  ];
  for (const sel of secondary) {
    const el = document.querySelector(sel);
    if (el) {
      const titleAttr = el.getAttribute('title')?.trim();
      if (titleAttr) return checkUpdateCreation(titleAttr);
      const text = el.textContent?.trim();
      if (text) return checkUpdateCreation(text);
    }
  }

  // 3. Fallback: document.title without portal suffixes
  if (document.title) {
    let t = document.title.trim();
    t = t
      .replace(/^GreenData\s*[-|–—:]\s*/i, '')
      .replace(/\s*[-|–—:]\s*GreenData$/i, '')
      .trim();
    if (t && t !== 'Главная' && !t.toLowerCase().includes('greendata')) {
      return checkUpdateCreation(t);
    }
  }

  return null;
}

/**
 * Queries active browser tab and retrieves sanitized GreenData page name
 */
export async function getActiveGreenDataPageName(): Promise<string | null> {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.scripting) {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const activeTab = tabs[0] || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

      if (
        activeTab &&
        activeTab.id &&
        activeTab.url &&
        !activeTab.url.startsWith('chrome://') &&
        !activeTab.url.startsWith('edge://')
      ) {
        if (isUpdateCreationPage(activeTab.title) || isUpdateCreationPage(activeTab.url)) {
          return 'Пакет обновления';
        }

        const results = await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          func: extractGreenDataPageNameFromDom,
        });

        if (results && results[0] && typeof results[0].result === 'string') {
          const raw = results[0].result.trim();
          if (raw) {
            return isUpdateCreationPage(raw) ? 'Пакет обновления' : sanitizeCleanName(raw);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not extract GreenData page name from active tab:', err);
  }
  return null;
}

/**
 * Injected DOM extractor function to parse GUF file names and numbers from GreenData attachments table ("Прикрепленные файлы")
 * Target selector: td[data-cell="Наименование"]
 * Example: <td class="e-rowcell e-gridtooltip" data-cell="Наименование" ... title="  000380_CHR_REC_FINAPP-8241_Размер комиссии.guf  ">000380_CHR_REC_FINAPP-8241_Размер комиссии.guf</td>
 */
export function extractPackageFilesFromDom(): {
  found: boolean;
  lastNumber?: number;
  lastNumberPadded?: string;
  nextNumber?: number;
  nextNumberPadded?: string;
  currentLastNumber?: number;
  currentLastNumberPadded?: string;
  lastFileName?: string;
  totalGufFiles?: number;
  allFileNames?: string[];
  error?: string;
} {
  // Query all candidate cells in GreenData attachments grid
  const cells = document.querySelectorAll(
    'td[data-cell="Наименование"], td.e-rowcell[data-cell="Наименование"], [data-cell="Наименование"], td.e-rowcell'
  );

  const fileMap = new Map<string, { rawName: string; number: number; padded: string }>();

  const processText = (rawText: string, allowSixDigitPrefixWithoutExt = false) => {
    if (!rawText || rawText.length > 400) return;
    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    const hasGufExt = /\.guf\b/i.test(cleaned);
    if (!hasGufExt && !(allowSixDigitPrefixWithoutExt && /^\d{6}[_\-]/.test(cleaned))) return;

    // 1. Prefer full filename starting with digits (e.g. "000380_CHR_REC_...guf" or "000161_REC_FIN_...")
    const directMatch = hasGufExt
      ? cleaned.match(/^(\d+)[_\-\s.](.+\.guf)\b/i)
      : cleaned.match(/^(\d{6})[_\-](.+)$/);
    if (directMatch) {
      const num = parseInt(directMatch[1], 10);
      if (!isNaN(num) && !fileMap.has(cleaned)) {
        fileMap.set(cleaned, {
          rawName: cleaned,
          number: num,
          padded: directMatch[1],
        });
      }
      return;
    }

    if (!hasGufExt) return;

    // 2. Fallback: extract "<digits>_...guf" embedded inside text (e.g. icon + filename)
    const embeddedMatch = cleaned.match(/(?:^|\s)(\d{2,}[_\-\s.][^\n]*?\.guf)\b/i);
    if (embeddedMatch) {
      const fileName = embeddedMatch[1].trim();
      const numMatch = fileName.match(/^(\d+)/);
      if (numMatch) {
        const num = parseInt(numMatch[1], 10);
        if (!isNaN(num) && !fileMap.has(fileName)) {
          fileMap.set(fileName, {
            rawName: fileName,
            number: num,
            padded: numMatch[1],
          });
        }
      }
    }
  };

  cells.forEach((cell) => {
    const titleAttr = cell.getAttribute('title')?.trim();
    if (titleAttr) processText(titleAttr, true);
    const ariaAttr = cell.getAttribute('aria-label')?.trim();
    if (ariaAttr) processText(ariaAttr, true);
    const text = cell.textContent?.trim();
    if (text) processText(text, true);
  });

  // Fallback: search all table rows, gridcells, links, and leaf text elements containing .guf
  if (fileMap.size === 0) {
    const tableNodes = document.querySelectorAll(
      '.e-row, tr, [role="row"], [role="gridcell"], td, a, span, div'
    );
    tableNodes.forEach((node) => {
      const titleAttr = node.getAttribute('title')?.trim();
      if (titleAttr) processText(titleAttr);
      const ariaAttr = node.getAttribute('aria-label')?.trim();
      if (ariaAttr) processText(ariaAttr);
      if ((node.tagName === 'DIV' || node.tagName === 'SPAN') && node.children.length > 2) {
        return;
      }
      const text = node.textContent?.trim();
      if (text) processText(text);
    });
  }

  const files = Array.from(fileMap.values());
  if (files.length === 0) {
    return { found: false, error: 'Файлы .guf в таблице «Прикрепленные файлы» не найдены' };
  }

  // Sort by number ascending to find the maximum/last file
  files.sort((a, b) => a.number - b.number);
  const lastItem = files[files.length - 1];
  const currentMax = lastItem.number;
  const nextNum = currentMax + 1;
  const padLength = lastItem.padded ? lastItem.padded.length : 6;
  const nextPadded = String(nextNum).padStart(padLength, '0');

  return {
    found: true,
    lastNumber: nextNum, // Сразу возвращаем последующее число (+1) для подстановки в стартовый номер
    lastNumberPadded: nextPadded,
    nextNumber: nextNum,
    nextNumberPadded: nextPadded,
    currentLastNumber: currentMax,
    currentLastNumberPadded: lastItem.padded,
    lastFileName: lastItem.rawName,
    totalGufFiles: files.length,
    allFileNames: files.map((f) => f.rawName),
  };
}

/**
 * Queries the GreenData tab (active, open matching targetUrl, or newly created in background)
 * and parses the last/highest package GUF file number from "Прикрепленные файлы"
 */
export async function parseLastPackageFileNumberFromGreenData(
  targetUrl?: string
): Promise<GreenDataParsedPackageNumber> {
  let cleanUrl = (targetUrl || '').trim();
  if (cleanUrl) {
    if (/^\d+$/.test(cleanUrl)) {
      cleanUrl = `https://expo.greendatasoft.ru/#/card/${cleanUrl}`;
    } else if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`;
    }
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.scripting) {
      let targetTabId: number | undefined;
      let targetTabUrl: string | undefined;
      let isTemporaryTab = false;

      // 1. Check if any tab is ALREADY open matching targetUrl or cardId (prefer active tab)
      const targetCardId = cleanUrl ? extractCardIdFromUrl(cleanUrl) : null;
      const allTabs = await chrome.tabs.query({});
      const sortedTabs = [...allTabs].sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)));

      if (targetCardId) {
        const matching = sortedTabs.find(
          (t) => t.url && (t.url.includes(`/card/${targetCardId}`) || t.url.includes(`#/card/${targetCardId}`))
        );
        if (matching && matching.id) {
          targetTabId = matching.id;
          targetTabUrl = matching.url;
        }
      } else if (cleanUrl) {
        const matching = sortedTabs.find((t) => t.url && t.url.startsWith(cleanUrl));
        if (matching && matching.id) {
          targetTabId = matching.id;
          targetTabUrl = matching.url;
        }
      }

      // 2. If no tab found, but a cleanUrl was provided: open a background tab
      if (!targetTabId && cleanUrl) {
        try {
          const createdTab = await chrome.tabs.create({ url: cleanUrl, active: false });
          if (createdTab && createdTab.id) {
            targetTabId = createdTab.id;
            isTemporaryTab = true;
            targetTabUrl = cleanUrl;

            // Wait until tab completes loading (or max 12s)
            await new Promise<void>((resolve) => {
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                try {
                  chrome.tabs.onUpdated.removeListener(listener);
                } catch {
                  // ignore
                }
                resolve();
              };

              const timeout = setTimeout(finish, 12000);

              const listener = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
                if (tabId === createdTab.id && changeInfo.status === 'complete') {
                  finish();
                }
              };
              chrome.tabs.onUpdated.addListener(listener);

              // Check if already complete before listener attached
              chrome.tabs.get(createdTab.id!).then((tabInfo) => {
                if (tabInfo?.status === 'complete') finish();
              }).catch(() => {});
            });
          }
        } catch (tabCreateErr) {
          console.warn('Could not create background tab for URL:', tabCreateErr);
        }
      }

      // 3. If still no targetTabId and NO cleanUrl was provided: fallback to current active tab
      if (!targetTabId && !cleanUrl) {
        const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const activeTab = tabs[0] || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
        if (activeTab && activeTab.id) {
          targetTabId = activeTab.id;
          targetTabUrl = activeTab.url;
        }
      }

      // 4. If we have a target tab: poll extractPackageFilesFromDom
      if (targetTabId) {
        try {
          const maxAttempts = isTemporaryTab ? 25 : 10;
          const intervalMs = 600;
          let lastResult: ReturnType<typeof extractPackageFilesFromDom> | null = null;
          let lastExecError = '';

          for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
              const results = await chrome.scripting.executeScript({
                target: { tabId: targetTabId, allFrames: true },
                func: extractPackageFilesFromDom,
              });

              if (results && results.length > 0) {
                for (const frameResult of results) {
                  if (!frameResult?.result) continue;
                  const res = frameResult.result as ReturnType<typeof extractPackageFilesFromDom>;
                  lastResult = res;
                  if (res.found && res.lastNumber !== undefined) {
                    return {
                      success: true,
                      lastNumber: res.lastNumber,
                      lastNumberPadded: res.lastNumberPadded,
                      nextNumber: res.nextNumber,
                      nextNumberPadded: res.nextNumberPadded,
                      currentLastNumber: res.currentLastNumber,
                      currentLastNumberPadded: res.currentLastNumberPadded,
                      lastFileName: res.lastFileName,
                      totalGufFiles: res.totalGufFiles,
                      allFileNames: res.allFileNames,
                      sourceUrl: targetTabUrl || cleanUrl,
                    };
                  }
                }
              }
            } catch (execErr) {
              lastExecError = execErr instanceof Error ? execErr.message : String(execErr);
            }

            // Wait before next attempt
            if (attempt < maxAttempts) {
              await new Promise((r) => setTimeout(r, intervalMs));
            }
          }

          if (lastResult) {
            return {
              success: false,
              error: lastResult.error || 'В таблице «Прикрепленные файлы» не найдены файлы .guf с номерами',
              sourceUrl: targetTabUrl || cleanUrl,
            };
          }

          if (lastExecError) {
            return {
              success: false,
              error: `Не удалось прочитать вкладку (${targetTabUrl || cleanUrl}): ${lastExecError}`,
              sourceUrl: targetTabUrl || cleanUrl,
            };
          }
        } finally {
          // If we created a temporary background tab, clean it up
          if (isTemporaryTab && targetTabId) {
            try {
              await chrome.tabs.remove(targetTabId);
            } catch {
              // Tab could already be closed
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not parse package file numbers from GreenData tab:', err);
    return {
      success: false,
      error: 'Нет доступа к вкладке браузера: ' + (err instanceof Error ? err.message : String(err)),
    };
  }

  // Fallback for mock/development environment
  if (typeof chrome === 'undefined' || !chrome.tabs) {
    return {
      success: true,
      lastNumber: 381,
      lastNumberPadded: '000381',
      nextNumber: 381,
      nextNumberPadded: '000381',
      currentLastNumber: 380,
      currentLastNumberPadded: '000380',
      lastFileName: '000380_CHR_REC_FINAPP-8241_Размер комиссии.guf',
      totalGufFiles: 1,
      allFileNames: ['000380_CHR_REC_FINAPP-8241_Размер комиссии.guf'],
      sourceUrl: cleanUrl || 'https://expo.greendatasoft.ru/#/card/9634532',
    };
  }

  return {
    success: false,
    error: 'Вкладка с релизным пакетом GreenData не найдена. Откройте карточку пакета или укажите ссылку на неё',
  };
}

/**
 * Formats a change description and optional link into Markdown / text
 */
export function formatChangeItemMarkdown(
  description: string,
  linkTitle?: string,
  linkUrl?: string,
  isCollected?: boolean
): string {
  const desc = description.trim();
  const title = (linkTitle || '').trim();
  const url = (linkUrl || '').trim();

  let text = desc;
  if (url) {
    const label = title || url;
    text = `${desc} [${label}](${url})`.trim();
  }

  if (isCollected) {
    return `${text} — *(Собран)*`;
  }

  return text;
}

/**
 * Formats a full implementation task into Markdown, grouping items by sections
 */
export function formatTaskToMarkdown(task: {
  taskNumber: string;
  title: string;
  summary: string;
  packageId?: string;
  sections?: ImplementationSection[];
  items: ImplementationChangeItem[];
  linkedPackage?: { name: string; files?: { newName?: string; originalName: string; order: number }[] };
  linkedPackages?: { name: string; files?: { newName?: string; originalName: string; order: number }[] }[];
}): string {
  const lines: string[] = [];

  const totalItems = task.items ? task.items.length : 0;
  const collectedItems = task.items ? task.items.filter((i) => i.isCollected).length : 0;
  const isAllCollected = totalItems > 0 && collectedItems === totalItems;

  // Header
  const headerParts = [task.taskNumber.trim(), task.title.trim()].filter(Boolean);
  if (headerParts.length > 0) {
    lines.push(`## ${headerParts.join(': ')}`);
    lines.push('');
  }

  // Linked Packages info (1 task -> N packages)
  const allLinked = task.linkedPackages || (task.linkedPackage ? [task.linkedPackage] : []);
  if (allLinked.length > 0) {
    lines.push('### Пакеты обновления .guf');
    allLinked.forEach((pkg) => {
      const count = pkg.files?.length || 0;
      const pkgStatus = isAllCollected
        ? ' — ✅ **Все файлы собраны**'
        : totalItems > 0 && collectedItems > 0
        ? ` — ⚠️ **В процессе сбора (${collectedItems}/${totalItems})**`
        : '';
      lines.push(`- **Пакет:** \`${pkg.name}\` (${count} ${pluralizeRu(count, FILE_FORMS)})${pkgStatus}`);
      if (pkg.files && pkg.files.length > 0) {
        pkg.files.forEach((file) => {
          const fileName = file.newName || file.originalName;
          const fileStatus = isAllCollected ? ' — *(Собран)*' : '';
          lines.push(`  - \`${fileName}\`${fileStatus}`);
        });
      }
    });
    lines.push('');
  } else if (isAllCollected) {
    lines.push('### Статус готовности');
    lines.push('✅ **Все объекты реализации собраны** (готов к упаковке/релизу)');
    lines.push('');
  }

  // Summary
  if (task.summary && task.summary.trim()) {
    lines.push('### Описание реализации');
    lines.push(task.summary.trim());
    lines.push('');
  }

  // Changes
  if (task.items && task.items.length > 0) {
    const changesHeader = isAllCollected
      ? `### Внесённые изменения (Все объекты собраны ✅ ${collectedItems}/${totalItems})`
      : collectedItems > 0
      ? `### Внесённые изменения (Собрано: ${collectedItems}/${totalItems})`
      : '### Внесённые изменения';
    lines.push(changesHeader);

    const sections = task.sections || DEFAULT_IMPLEMENTATION_SECTIONS;
    const sortedSections = [...sections].sort((a, b) => a.order - b.order);

    const sectionMap = new Map<string, ImplementationChangeItem[]>();
    const unsectioned: ImplementationChangeItem[] = [];

    // Group items by sectionId
    task.items.forEach((item) => {
      if (item.sectionId) {
        const list = sectionMap.get(item.sectionId) || [];
        list.push(item);
        sectionMap.set(item.sectionId, list);
      } else {
        unsectioned.push(item);
      }
    });

    let hasAnyGrouped = false;

    // Output grouped sections in order
    sortedSections.forEach((sec) => {
      const items = sectionMap.get(sec.id);
      if (items && items.length > 0) {
        hasAnyGrouped = true;
        lines.push(`#### ${sec.name}`);
        items.forEach((item) => {
          const formatted = formatChangeItemMarkdown(
            item.description,
            item.linkTitle,
            item.linkUrl,
            item.isCollected
          );
          if (formatted) {
            lines.push(`- [${item.isCollected ? 'x' : ' '}] ${formatted}`);
          }
        });
        lines.push('');
      }
    });

    // Output any remaining items without section
    if (unsectioned.length > 0) {
      if (hasAnyGrouped) {
        lines.push('#### Прочее / Без раздела');
      }
      unsectioned.forEach((item) => {
        const formatted = formatChangeItemMarkdown(
          item.description,
          item.linkTitle,
          item.linkUrl,
          item.isCollected
        );
        if (formatted) {
          lines.push(`- [${item.isCollected ? 'x' : ' '}] ${formatted}`);
        }
      });
      lines.push('');
    }
  }

  return lines.join('\n').trim();
}
