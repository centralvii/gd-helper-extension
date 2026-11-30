import { ShortLogSignals } from '../../types/logs';

/**
 * Normalizes a log/exception message for fuzzy matching:
 * collapses whitespace and replaces dynamic numeric IDs or UUIDs with placeholders.
 */
export function normalizeLogMessage(message: string): string {
  return message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/\b\d{5,}\b/g, '<id>')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}

/**
 * Extracts searchable diagnostic signals from a short GreenData UI error or stack trace.
 */
export function parseShortLog(rawText: string): ShortLogSignals {
  const text = (rawText || '').trim();
  if (!text) {
    return {
      rawText: '',
      exceptionClasses: [],
      exceptionMessages: [],
      normalizedMessages: [],
      stackFrames: [],
      scriptNames: [],
      algorithmIds: [],
      lineNumbers: [],
      objectIds: [],
      timestamps: [],
      keywords: [],
    };
  }

  const lines = text.split(/\r?\n/);
  const exceptionClasses: string[] = [];
  const exceptionMessages: string[] = [];
  const stackFrames: string[] = [];
  const scriptNames: string[] = [];
  const algorithmIds: string[] = [];
  const lineNumbers: number[] = [];
  const objectIds: string[] = [];
  const timestamps: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Timestamps
    const tsMatch = line.match(/\b(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,3})?|\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}:\d{2})\b/);
    if (tsMatch) {
      timestamps.push(tsMatch[1]);
    }

    // Exception class + optional inline message (e.g. "org.springframework.transaction.UnexpectedRollbackException: ...")
    const excMatch = line.match(
      /(?:^|:\s*|Caused by:\s*)((?:[a-zA-Z_][\w$]*\.)*[A-Z][\w$]*(?:Exception|Error|Throwable))(?::\s*(.*))?$/
    );
    if (excMatch) {
      const fullCls = excMatch[1];
      const shortCls = fullCls.includes('.') ? fullCls.slice(fullCls.lastIndexOf('.') + 1) : fullCls;
      exceptionClasses.push(shortCls);
      if (fullCls !== shortCls) exceptionClasses.push(fullCls);

      const inlineMsg = (excMatch[2] || '').trim();
      if (inlineMsg) {
        exceptionMessages.push(inlineMsg);
      } else if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (
          nextLine &&
          !nextLine.startsWith('at ') &&
          !/^Caused by:/i.test(nextLine) &&
          !/^[a-zA-Z_][\w$.]*(?:Exception|Error)/.test(nextLine)
        ) {
          exceptionMessages.push(nextLine);
        }
      }
    }

    // Stack frames: at com.greendata.foo.Bar.baz(Bar.java:123)
    const frameMatch = line.match(/^at\s+([a-zA-Z0-9_$.]+)\(([^)]*)\)/);
    if (frameMatch) {
      stackFrames.push(frameMatch[1]);
      const sourceRef = frameMatch[2];
      const groovyMatch = sourceRef.match(/(Script_algorithm_\d+\.groovy)(?::(\d+))?/i);
      if (groovyMatch) {
        scriptNames.push(groovyMatch[1]);
        if (groovyMatch[2]) lineNumbers.push(parseInt(groovyMatch[2], 10));
      }
    }

    // Script_algorithm_9310898.groovy(:15)
    const scriptMatches = line.matchAll(/(Script_algorithm_(\d+)\.groovy)(?::(\d+))?/gi);
    for (const m of scriptMatches) {
      scriptNames.push(m[1]);
      algorithmIds.push(m[2]);
      if (m[3]) lineNumbers.push(parseInt(m[3], 10));
    }

    // Russian / English line numbers: "Номер строки: 15", "line 15"
    const lineNumMatch = line.match(/(?:Номер строки|строк[аеи]|line)\s*[:=#]?\s*(\d+)/i);
    if (lineNumMatch) {
      const num = parseInt(lineNumMatch[1], 10);
      if (!isNaN(num) && num > 0) lineNumbers.push(num);
    }

    // Algorithm IDs: algorithmId=123456, /algorithms/123456/
    const algMatches = line.matchAll(/(?:algorithm(?:Id)?[=:\s/]+|алгоритм[ауе]?\s*(?:#|id|№)?\s*)(\d{4,})/gi);
    for (const m of algMatches) {
      algorithmIds.push(m[1]);
    }

    // Object IDs: object 9866796, objectId=9866796, id=9866796
    const objMatches = line.matchAll(/(?:object(?:Id)?|объект[ауе]?|card|id)[=:\s#/]+(\d{5,})/gi);
    for (const m of objMatches) {
      objectIds.push(m[1]);
    }

    // General informative line (not boilerplate "Произошла ошибка..." / "Номер строки: null")
    if (
      !line.startsWith('at ') &&
      !/^Произошла ошибка при выполнении алгоритма/i.test(line) &&
      !/^Номер строки:\s*null$/i.test(line) &&
      line.length >= 12 &&
      !excMatch
    ) {
      exceptionMessages.push(line);
    }
  }

  const uniqMessages = unique(exceptionMessages);
  const normalizedMessages = unique(uniqMessages.map(normalizeLogMessage)).filter((m) => m.length >= 6);

  const keywords = unique([
    ...exceptionClasses,
    ...scriptNames,
    ...algorithmIds,
    ...objectIds,
    ...uniqMessages
      .flatMap((m) => m.split(/[^a-zA-Zа-яА-Я0-9_.-]+/))
      .filter((w) => w.length >= 5),
  ]).slice(0, 30);

  return {
    rawText: text,
    exceptionClasses: unique(exceptionClasses),
    exceptionMessages: uniqMessages,
    normalizedMessages,
    stackFrames: unique(stackFrames).slice(0, 10),
    scriptNames: unique(scriptNames),
    algorithmIds: unique(algorithmIds),
    lineNumbers: Array.from(new Set(lineNumbers)),
    objectIds: unique(objectIds),
    timestamps: unique(timestamps),
    keywords,
  };
}
