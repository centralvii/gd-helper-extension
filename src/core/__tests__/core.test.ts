import { describe, it, expect } from 'vitest';
import {
  getBaseName,
  getExtension,
  getNameWithoutExtension,
  parseFileName,
} from '../nameCleaner';
import { applyTemplate, recalculateAllNames, DEFAULT_TEMPLATE } from '../templateEngine';
import { validateFiles } from '../validation';
import { buildReadmeContent } from '../zipHandler';
import { FileRow } from '../../types';

function makeFileRow(overrides: Partial<FileRow> = {}): FileRow {
  return {
    id: overrides.id ?? 'f1',
    order: overrides.order ?? 1,
    originalPath: overrides.originalPath ?? 'test.guf',
    originalName: overrides.originalName ?? 'test.guf',
    extension: overrides.extension ?? 'guf',
    file: overrides.file ?? new Blob(['test'], { type: 'application/octet-stream' }),
    detectedDate: overrides.detectedDate ?? '2026-04-08',
    detectedTime: overrides.detectedTime ?? '14-30-00',
    cleanName: overrides.cleanName ?? 'Test_Object',
    variables: overrides.variables ?? {},
    newName: overrides.newName ?? '000001_2026-04-08_14-30-00_Test_Object.guf',
    description: overrides.description ?? '',
    ...overrides,
  };
}

describe('nameCleaner', () => {
  it('extracts baseName, extension, and nameWithoutExtension', () => {
    expect(getBaseName('folder/sub/000012_MyFile.guf')).toBe('000012_MyFile.guf');
    expect(getExtension('archive.tar.guf')).toBe('guf');
    expect(getExtension('README')).toBe('');
    expect(getNameWithoutExtension('000012_MyFile.guf')).toBe('000012_MyFile');
  });

  it('parses date, time, and service prefix from GreenData filename', () => {
    const parsed = parseFileName('2026-04-08_12-45-10_ДО. Алгоритм_проверки.guf');
    expect(parsed.detectedDate).toBe('2026-04-08');
    expect(parsed.detectedTime).toBe('12-45-10');
    expect(parsed.cleanName).toBe('Алгоритм_проверки');
  });

  it('returns empty date/time and cleanName when no date/time is present', () => {
    const parsed = parseFileName('Simple_Object_Name.guf');
    expect(parsed.detectedDate).toBe('');
    expect(parsed.detectedTime).toBe('');
    expect(parsed.cleanName).toBe('Simple_Object_Name');
  });
});

describe('templateEngine', () => {
  it('applies default template with indexPad6, global variables, cleanName, and extension', () => {
    const row = makeFileRow({
      order: 42,
      cleanName: 'Contract_Form',
      extension: 'guf',
    });
    const result = applyTemplate(DEFAULT_TEMPLATE, row, {
      type: 'Визуал',
      module: 'ФИН',
      task: 'FINAPP-100',
    });
    expect(result).toBe('000042_Визуал_ФИН_FINAPP-100_Contract_Form.guf');
  });

  it('applies global variables and recalculates sequential orders from startNumber', () => {
    const files = [
      makeFileRow({ id: '1', cleanName: 'First', order: 2 }),
      makeFileRow({ id: '2', cleanName: 'Second', order: 1 }),
    ];
    const updated = recalculateAllNames(
      files,
      '{indexPad6}_{task}_{cleanName}',
      10,
      { task: 'FIN-123' }
    );
    expect(updated[0].order).toBe(10);
    expect(updated[0].newName).toBe('000010_FIN-123_First.guf');
    expect(updated[1].order).toBe(11);
    expect(updated[1].newName).toBe('000011_FIN-123_Second.guf');
  });
});

describe('validation', () => {
  it('passes valid unique files', () => {
    const summary = validateFiles([
      makeFileRow({ id: '1', newName: '000001_A.guf', cleanName: 'A' }),
      makeFileRow({ id: '2', newName: '000002_B.guf', cleanName: 'B' }),
    ]);
    expect(summary.hasErrors).toBe(false);
    expect(summary.errors).toHaveLength(0);
    expect(summary.errorFileIds.size).toBe(0);
  });

  it('detects empty name, invalid characters, and duplicate newName', () => {
    const summary = validateFiles([
      makeFileRow({ id: '1', newName: '', cleanName: '' }),
      makeFileRow({ id: '2', newName: '000001_Bad:Name.guf', cleanName: 'Bad:Name' }),
      makeFileRow({ id: '3', newName: '000001_Bad:Name.guf', cleanName: 'Bad:Name' }),
    ]);
    expect(summary.hasErrors).toBe(true);
    expect(summary.errorFileIds.has('1')).toBe(true);
    expect(summary.duplicateFileIds.has('2')).toBe(true);
    expect(summary.duplicateFileIds.has('3')).toBe(true);
    expect(summary.errors.some((e) => e.type === 'empty')).toBe(true);
    expect(summary.errors.some((e) => e.type === 'invalid_chars')).toBe(true);
    expect(summary.errors.some((e) => e.type === 'duplicate')).toBe(true);
  });
});

describe('zipHandler.buildReadmeContent', () => {
  it('builds a readable README with file descriptions and custom notes', () => {
    const files = [
      makeFileRow({
        order: 1,
        newName: '000001_First.guf',
        originalName: 'first.guf',
        description: 'Алгоритм проверки',
      }),
      makeFileRow({
        order: 2,
        newName: '000002_Second.guf',
        originalName: 'second.guf',
        description: '',
      }),
    ];
    const readme = buildReadmeContent(files, 'Инструкция по установке');
    expect(readme).toContain('000001_First.guf: Алгоритм проверки');
    expect(readme).toContain('Инструкция по установке');
  });
});
