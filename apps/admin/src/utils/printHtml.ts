import { apiClient } from '../lib/api-client';

function waitForImages(doc: Document, timeoutMs = 4000): Promise<void> {
  const images = Array.from(doc.querySelectorAll('img')).filter((img) => !img.complete);
  if (images.length === 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let remaining = images.length;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };

    const onDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        finish();
      }
    };

    const timer = window.setTimeout(finish, timeoutMs);

    images.forEach((img) => {
      img.addEventListener('load', onDone, { once: true });
      img.addEventListener('error', onDone, { once: true });
    });
  });
}

function waitForFonts(doc: Document, timeoutMs = 1000): Promise<void> {
  const fonts = (doc as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
  if (!fonts?.ready) {
    return Promise.resolve();
  }

  return Promise.race([
    fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * Prints an HTML string using a hidden off-screen iframe so the native
 * browser Print Dialog opens directly over the current page without new tabs.
 */
export function printHtmlDocument(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    iframe.setAttribute('aria-hidden', 'true');

    let cleanedUp = false;
    let fallbackTimer: number | undefined;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
      window.removeEventListener('afterprint', cleanup);
      iframe.parentNode?.removeChild(iframe);
    };

    iframe.addEventListener(
      'load',
      async () => {
        try {
          const win = iframe.contentWindow;
          const doc = iframe.contentDocument;
          if (!win || !doc) {
            cleanup();
            reject(new Error('Could not initialize print frame.'));
            return;
          }

          await Promise.all([waitForImages(doc), waitForFonts(doc)]);

          win.addEventListener('afterprint', cleanup, { once: true });
          window.addEventListener('afterprint', cleanup, { once: true });
          fallbackTimer = window.setTimeout(cleanup, 60_000);

          win.focus();
          win.print();
          resolve();
        } catch (err) {
          cleanup();
          reject(err instanceof Error ? err : new Error('Failed to open print dialog.'));
        }
      },
      { once: true }
    );

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}

/**
 * Fetches rendered HTML from an authenticated API endpoint and opens
 * the native browser Print Dialog via a hidden iframe.
 */
export async function printHtmlFromEndpoint(path: string): Promise<void> {
  const html = await apiClient.get<string>(path, { responseType: 'text' });
  if (!html || !html.trim()) {
    throw new Error('Server returned an empty document for printing.');
  }
  await printHtmlDocument(html);
}
