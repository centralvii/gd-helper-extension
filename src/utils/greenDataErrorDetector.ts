export interface DetectedGreenDataError {
  found: boolean;
  errorText?: string;
  sourceUrl?: string;
  detectedAt?: string;
}

/**
 * Safely inspects the active browser tab for an open GreenData error modal/alert
 * without modifying the page or interfering with user actions.
 */
export async function detectGreenDataErrorOnActiveTab(): Promise<DetectedGreenDataError> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    return { found: false };
  }

  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = tabs[0] || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab?.id || !tab.url || /^chrome(-extension)?:|^edge:|^about:/i.test(tab.url)) {
      return { found: false };
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: () => {
        const selectors = [
          '[role="dialog"]',
          '.e-dialog',
          '.ant-modal-content',
          '.modal-content',
          '.gd-error-modal',
          '.swal2-popup',
        ];
        const candidates = document.querySelectorAll(selectors.join(','));
        for (const el of candidates) {
          const style = getComputedStyle(el as HTMLElement);
          const rect = (el as HTMLElement).getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0) {
            continue;
          }
          const text = (el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
          if (
            text.length >= 15 &&
            /Произошла ошибка|Номер строки|Exception|Error|UnexpectedRollback|ForbiddenEditObject/i.test(text)
          ) {
            return { found: true, errorText: text.slice(0, 4000) };
          }
        }
        return { found: false };
      },
    });

    const hit = results?.find((r) => r.result?.found && r.result.errorText)?.result;
    if (hit?.errorText) {
      return {
        found: true,
        errorText: hit.errorText,
        sourceUrl: tab.url,
        detectedAt: new Date().toLocaleTimeString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
    }
  } catch {
    // ignore restricted pages or closed tabs
  }

  return { found: false };
}

/**
 * Opens a GreenData card by ID on the active GreenData origin (fallback: expo.greendatasoft.ru).
 */
export async function openGreenDataCardById(cardId: string): Promise<void> {
  const cleanId = cardId.trim();
  if (!cleanId) return;

  let origin = 'https://expo.greendatasoft.ru';
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const activeUrl = tabs[0]?.url;
      if (activeUrl && /^https?:\/\//i.test(activeUrl) && activeUrl.includes('greendata')) {
        origin = new URL(activeUrl).origin;
      }
    }
  } catch {
    // keep default origin
  }

  const targetUrl = `${origin}/#/card/${encodeURIComponent(cleanId)}`;
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      await chrome.tabs.create({ url: targetUrl });
      return;
    }
  } catch {
    // fallback
  }
  window.open(targetUrl, '_blank');
}
