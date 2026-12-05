(() => {
if (globalThis.FrameRoamImages) return;

const THUMB_SIZE = 480;

// Runs inside the page that showed the image (injected with chrome.scripting), so it reads what
// that page can read: its own images, blob: URLs and images behind the site's cookies.
async function readInPage(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Needs access to the tab, which a context menu click grants for that tab.
const readThroughPage = async (tabId, frameId, url) => {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId ?? 0] },
    func: readInPage,
    args: [url]
  });
  if (typeof injection?.result !== 'string') throw new Error('unreadable');
  return injection.result;
};

const isWebAddress = url => /^https?:\/\//i.test(url ?? '');

const nameFromUrl = url => {
  if (!isWebAddress(url)) return '';
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '');
  } catch {
    return '';
  }
};

// Width, height and a small preview. Decoding fails for SVG outside a page, which leaves the
// size at 0 for the gallery page to fill in once it shows the image.
const describe = async blob => {
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return { width: 0, height: 0, thumb: null };
  }
  const { width, height } = bitmap;
  let thumb = null;
  const ratio = THUMB_SIZE / Math.max(width, height);
  if (ratio < 1) {
    try {
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      thumb = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
    } catch {
      thumb = null;
    }
  }
  bitmap.close();
  return { width, height, thumb };
};

const looksLikeImage = async blob => {
  if (!blob.size) return false;
  if (blob.type.startsWith('image/')) return true;
  if (blob.type && blob.type !== 'application/octet-stream') return false;
  return (await describe(blob)).width > 0;
};

// A copy of a web image, or null when neither the extension nor the page may read it.
const fetchImage = async ({ url, tabId = null, frameId = 0 }) => {
  try {
    const response = await fetch(url);
    if (response.ok) {
      const blob = await response.blob();
      if (await looksLikeImage(blob)) return blob;
    }
  } catch {
    // Other sites only share their images with this extension when they allow it (CORS).
  }
  if (tabId === null) return null;
  try {
    const blob = await (await fetch(await readThroughPage(tabId, frameId, url))).blob();
    return await looksLikeImage(blob) ? blob : null;
  } catch {
    return null;
  }
};

globalThis.FrameRoamImages = Object.freeze({ readThroughPage, isWebAddress, nameFromUrl, describe, fetchImage });
})();
