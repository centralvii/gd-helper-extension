export interface DetectedGreenDataError {
  found: boolean;
  errorText?: string;
  sourceUrl?: string;
  detectedAt?: string;
  source?: 'modal' | 'toast' | 'api-failures';
}

/**
 * Safely inspects the active browser tab for an open GreenData error modal/alert
 * or workflow object failures via /api/wf/objects/{cardId}/failures.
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
      func: async () => {
        const errorPattern =
          /Произошла ошибка|Номер строки|Exception|Error|UnexpectedRollback|ForbiddenEditObject|NullPointer|StackTrace/i;

        // 1. Check open modals first
        const modalSelectors = [
          '[role="dialog"]',
          '.e-dialog',
          '.ant-modal-content',
          '.modal-content',
          '.gd-error-modal',
          '.swal2-popup',
        ];
        for (const el of document.querySelectorAll(modalSelectors.join(','))) {
          const style = getComputedStyle(el as HTMLElement);
          const rect = (el as HTMLElement).getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0) {
            continue;
          }
          const text = (el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
          if (text.length >= 15 && errorPattern.test(text)) {
            return { found: true, errorText: text.slice(0, 6000), source: 'modal' as const };
          }
        }

        // 2. Check visible error toasts / alerts / notifications
        const toastSelectors = [
          '.ant-notification-notice',
          '.ant-message-notice',
          '.alert-danger',
          '.toast-error',
          '[role="alert"]',
        ];
        for (const el of document.querySelectorAll(toastSelectors.join(','))) {
          const style = getComputedStyle(el as HTMLElement);
          const rect = (el as HTMLElement).getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0) {
            continue;
          }
          const text = (el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
          if (text.length >= 15 && errorPattern.test(text)) {
            return { found: true, errorText: text.slice(0, 6000), source: 'toast' as const };
          }
        }

        // 3. Top frame fallback: fetch /api/wf/objects/{cardId}/failures if on a card page
        if (window === window.top) {
          const cardId = `${window.location.hash || ''} ${window.location.href || ''}`.match(/\/card\/(\d+)/i)?.[1];
          if (cardId) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 1500);
            try {
              const res = await fetch(`/api/wf/objects/${cardId}/failures`, {
                credentials: 'include',
                signal: controller.signal,
              });
              if (res.ok) {
                const json = await res.json();
                const list = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
                if (list.length > 0) {
                  const formatted = list
                    .slice(0, 10)
                    .map((item: unknown, idx: number) =>
                      typeof item === 'string'
                        ? item
                        : `[Сбой #${idx + 1}] ${JSON.stringify(item, null, 2)}`
                    )
                    .join('\n\n');
                  return {
                    found: true,
                    errorText: formatted.slice(0, 6000),
                    source: 'api-failures' as const,
                  };
                }
              }
            } catch {
              // ignore fetch errors
            } finally {
              clearTimeout(timer);
            }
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
        source: hit.source,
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
