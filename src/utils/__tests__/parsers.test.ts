import { describe, it, expect } from 'vitest';
import {
  isValidGreenDataCardUrl,
  extractCardIdFromUrl,
  trimGreenDataUrl,
  isSameUrl,
  formatChangeItemMarkdown,
  formatTaskToMarkdown,
  detectFileSection,
  detectGreenDataSection,
  matchSectionForType,
  resolveDetectedTypeName,
  DEFAULT_IMPLEMENTATION_SECTIONS,
} from '../tabUtils';
import { generateAlgorithmId } from '../algorithmIdGenerator';
import { normalizeIssueState, normalizeYouTrackQuery } from '../youtrackParser';
import { extractTfsNumberFromSummary } from '../greenDataTaskFormInjector';
import { formatStorageBytes } from '../storageInspector';

describe('tabUtils URL helpers', () => {
  it('validates and extracts card IDs from GreenData URLs', () => {
    const url = 'https://expo.greendatasoft.ru/#/card/9555317?_k=abc123';
    expect(isValidGreenDataCardUrl(url)).toBe(true);
    expect(extractCardIdFromUrl(url)).toBe('9555317');
    expect(trimGreenDataUrl(url)).toBe('https://expo.greendatasoft.ru/#/card/9555317');
  });

  it('rejects non-card GreenData URLs', () => {
    const url = 'https://expo.greendatasoft.ru/#/CreateUpdate?_k=1';
    expect(isValidGreenDataCardUrl(url)).toBe(false);
    expect(extractCardIdFromUrl(url)).toBeNull();
    expect(trimGreenDataUrl(url)).toBe('');
  });

  it('compares same GreenData card URLs regardless of query or trailing slash', () => {
    expect(
      isSameUrl(
        'https://expo.greendatasoft.ru/#/card/660409?_k=111',
        'https://expo.greendatasoft.ru/#/card/660409'
      )
    ).toBe(true);
  });
});

describe('algorithmIdGenerator', () => {
  it('returns warning on empty input', () => {
    const res = generateAlgorithmId('   ');
    expect(res.generatedId).toBe('');
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('translates lifecycle phrases and abbreviations into uppercase code ID', () => {
    const res = generateAlgorithmId('ЖЦ до сохранения НПП (юл)');
    expect(res.generatedId).toContain('LC');
    expect(res.generatedId).toContain('SAVE');
    expect(res.generatedId).toContain('NPP');
    expect(res.generatedId).toContain('LE');
  });
});

describe('youtrackParser helpers', () => {
  it('normalizes YouTrack issue states', () => {
    expect(normalizeIssueState('Open')).toBe('Открыта');
    expect(normalizeIssueState('Resolved')).toBe('Решена');
    expect(normalizeIssueState('In Progress')).toBe('В работе');
    expect(normalizeIssueState(undefined)).toBe('Открыта');
  });

  it('normalizes YouTrack search queries', () => {
    expect(normalizeYouTrackQuery('проект: РЭЦ_Fin state: open')).toBe('проект: РЭЦ_Fin Состояние: Открыта');
    expect(normalizeYouTrackQuery('#Open')).toBe('#Открыта');
    expect(normalizeYouTrackQuery('')).toBe('');
  });
});

describe('greenDataTaskFormInjector helpers', () => {
  it('extracts TFS number from YouTrack summary', () => {
    expect(extractTfsNumberFromSummary('FINAPP-8269 - Доработка формы')).toBe('FINAPP-8269');
    expect(extractTfsNumberFromSummary('[US-1234] Проверка')).toBe('US-1234');
    expect(extractTfsNumberFromSummary('Обычная задача без номера')).toBe('');
  });
});

describe('markdownFormatter & section detection', () => {
  it('formats change items and full tasks to Markdown with checkboxes', () => {
    expect(
      formatChangeItemMarkdown('Обновлён алгоритм', 'ЖЦ', 'https://example.com/1', true)
    ).toBe('Обновлён алгоритм [ЖЦ](https://example.com/1) — *(Собран)*');

    const md = formatTaskToMarkdown({
      taskNumber: 'FINAPP-100',
      title: 'Тестовая задача',
      summary: 'Краткое описание',
      sections: DEFAULT_IMPLEMENTATION_SECTIONS,
      items: [
        {
          id: 'i1',
          sectionId: 'sec-algorithms',
          description: 'Пункт 1',
          linkTitle: 'АЛГ',
          linkUrl: 'https://example.com/a',
          isCollected: true,
        },
        {
          id: 'i2',
          description: 'Без раздела',
          linkUrl: '',
          isCollected: false,
        },
      ],
    });
    expect(md).toContain('## FINAPP-100: Тестовая задача');
    expect(md).toContain('#### Алгоритмы');
    expect(md).toContain('- [x] Пункт 1 [АЛГ](https://example.com/a) — *(Собран)*');
    expect(md).toContain('- [ ] Без раздела');
  });

  it('detects section by file name', () => {
    const algSec = detectFileSection(
      { originalName: 'Алгоритм_проверки.guf' },
      DEFAULT_IMPLEMENTATION_SECTIONS
    );
    expect(algSec?.id).toBe('sec-algorithms');
  });

  it('extracts missing object type from visual-settings-control label and only matches when section exists', () => {
    const detectedRawType = 'Форма по умолчанию для "Выражение"';
    expect(resolveDetectedTypeName({ detectedRawType })).toBe('Выражение');
    expect(
      matchSectionForType({ detectedRawType }, DEFAULT_IMPLEMENTATION_SECTIONS)
    ).toBeNull();

    const withExpr = [
      ...DEFAULT_IMPLEMENTATION_SECTIONS,
      { id: 'sec-expr', name: 'Выражение', order: 4 },
    ];
    const matched = matchSectionForType({ detectedRawType }, withExpr);
    expect(matched?.section.id).toBe('sec-expr');
  });

  it('does not misclassify card URLs with ?visualId=... as Визуалы', () => {
    const url = 'https://expo.greendatasoft.ru/#/card/9888117?visualId=7346546&_k=3rhw70';
    const detected = detectGreenDataSection('Задача № CHR (000041 - 000045)', url, 'РЭЦ. Описание состава обновлений');
    expect(detected).toBeNull();

    const tabInfo = {
      title: 'Задача № CHR (000041 - 000045)',
      detectedRawType: 'РЭЦ. Описание состава обновлений',
      detectedSectionName: undefined,
    };
    expect(matchSectionForType(tabInfo, DEFAULT_IMPLEMENTATION_SECTIONS)).toBeNull();
    expect(resolveDetectedTypeName(tabInfo)).toBe('РЭЦ. Описание состава обновлений');
  });
});

describe('storageInspector helpers', () => {
  it('formats storage sizes in Russian units', () => {
    expect(formatStorageBytes(512)).toBe('512 Б');
    expect(formatStorageBytes(2048)).toBe('2.0 КБ');
    expect(formatStorageBytes(5 * 1024 * 1024)).toBe('5.0 МБ');
  });
});
