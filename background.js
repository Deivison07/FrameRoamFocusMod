importScripts('shared/settings.js', 'shared/image-tools.js', 'shared/gallery-store.js');

const { load: loadSettings, computePlacement, pickDisplay, displayAt } = globalThis.FrameRoamSettings;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const getPlayers = async () => (await chrome.storage.session.get('players')).players ?? {};
const setPlayers = players => chrome.storage.session.set({ players });
const popupIds = async () => (await chrome.windows.getAll({ windowTypes: ['popup'] })).map(win => win.id);

// window.open() only gives the page a WindowProxy, so the player's chrome window is
// identified as the popup that did not exist before the page opened it.
const findNewPopup = async known => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const fresh = (await popupIds()).filter(id => !known.includes(id));
    if (fresh.length) return Math.max(...fresh);
    await delay(50);
  }
  return null;
};

const placementFor = async browserWindowId => {
  const [settings, displays, { lastBounds }, browser] = await Promise.all([
    loadSettings(),
    chrome.system.display.getInfo(),
    chrome.storage.local.get('lastBounds'),
    chrome.windows.get(browserWindowId).catch(() => null)
  ]);
  return { settings, ...computePlacement(settings, displays, browser, lastBounds) };
};

const handlers = {
  async FRAMEROAM_PREPARE(message, sender) {
    const [known, placement] = await Promise.all([
      popupIds(),
      placementFor(sender.tab.windowId).catch(() => null)
    ]);
    return { ok: true, known, bounds: placement?.bounds };
  },

  async FRAMEROAM_PLACE(message, sender) {
    const windowId = await findNewPopup(message.known ?? []);
    if (windowId === null) return { ok: false };
    await setPlayers({ ...await getPlayers(), [windowId]: sender.tab.id });

    const { settings, bounds } = await placementFor(sender.tab.windowId);
    await chrome.windows.update(windowId, bounds);
    if (!settings.fullscreen) return { ok: true, windowId, fullscreen: false };
    // Let the window manager finish the move so fullscreen lands on the target monitor.
    await delay(200);
    await chrome.windows.update(windowId, { state: 'fullscreen', focused: true });
    return { ok: true, windowId, fullscreen: true };
  },

  async FRAMEROAM_FULLSCREEN(message, sender) {
    if ((await getPlayers())[message.windowId] !== sender.tab.id) return { ok: false };
    const { state } = await chrome.windows.get(message.windowId);
    const fullscreen = state !== 'fullscreen';
    await chrome.windows.update(message.windowId, { state: fullscreen ? 'fullscreen' : 'normal', focused: true });
    return { ok: true, fullscreen };
  }
};

// Tabs that were already open when the extension was installed or reloaded do not get the
// manifest content scripts, and the copies injected before a reload stop working.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install' && reason !== 'update') return;
  for (const script of chrome.runtime.getManifest().content_scripts ?? []) {
    const tabs = await chrome.tabs.query({ url: script.matches });
    await Promise.all(tabs.map(tab => chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: Boolean(script.all_frames) },
      files: script.js
    }).catch(() => {})));
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!sender.tab || !Object.hasOwn(handlers, message?.type)) return undefined;
  handlers[message.type](message, sender)
    .then(sendResponse, error => sendResponse({ ok: false, message: error.message }));
  return true;
});

const saveTimers = new Map();
chrome.windows.onBoundsChanged.addListener(async win => {
  if (!(win.id in await getPlayers())) return;
  // Entering or leaving fullscreen reports intermediate bounds and a drag fires many events,
  // so save once the window has settled, and only as a normal window.
  clearTimeout(saveTimers.get(win.id));
  saveTimers.set(win.id, setTimeout(async () => {
    saveTimers.delete(win.id);
    const current = await chrome.windows.get(win.id).catch(() => null);
    if (current?.state !== 'normal') return;
    await chrome.storage.local.set({
      lastBounds: { left: current.left, top: current.top, width: current.width, height: current.height }
    });
  }, 500));
});

chrome.windows.onRemoved.addListener(async windowId => {
  const players = await getPlayers();
  if (!(windowId in players)) return;
  delete players[windowId];
  await setPlayers(players);
}, { windowTypes: ['popup'] });

// Image viewer: an image from the context menu or the gallery opens fullscreen on the other
// monitor, with a control window on the browser's monitor that shows that screen to scale for
// zooming and moving it.
const IMAGE_MENU_ID = 'frameroam-image';
const IMAGE_MENU_SCREEN_ID = 'frameroam-image-screen';
const IMAGE_MENU_GALLERY_ID = 'frameroam-image-gallery';
const IMAGE_CONTROL_SIZE = { width: 660, height: 560 };

const getImageViewer = async () => (await chrome.storage.session.get('imageViewer')).imageViewer ?? null;
const windowExists = id => chrome.windows.get(id).then(() => true, () => false);
const clampInto = (bounds, area) => ({
  ...bounds,
  left: Math.round(Math.max(area.left, Math.min(area.left + area.width - bounds.width, bounds.left))),
  top: Math.round(Math.max(area.top, Math.min(area.top + area.height - bounds.height, bounds.top)))
});

const closeImageViewer = async viewer => {
  await chrome.storage.session.remove('imageViewer');
  await Promise.all([viewer.displayId, viewer.controlId].map(id => chrome.windows.remove(id).catch(() => {})));
};

const imageLayout = (settings, displays, browser) => {
  if (!displays.length) {
    return { separate: false, targetId: null, display: { width: 960, height: 720 }, control: { ...IMAGE_CONTROL_SIZE } };
  }
  const home = displayAt(displays, browser) ?? displays.find(display => display.isPrimary) ?? displays[0];
  const target = pickDisplay(settings, displays, browser);
  if (target.id !== home.id) {
    const area = home.workArea;
    const size = {
      width: Math.min(IMAGE_CONTROL_SIZE.width, area.width),
      height: Math.min(IMAGE_CONTROL_SIZE.height, area.height)
    };
    const around = browser && displayAt(displays, browser) === home ? browser : area;
    return {
      separate: true,
      targetId: target.id,
      screen: { width: target.bounds.width, height: target.bounds.height },
      display: { ...target.workArea },
      control: clampInto({
        ...size,
        left: around.left + (around.width - size.width) / 2,
        top: around.top + (around.height - size.height) / 2
      }, area)
    };
  }
  // Only one monitor to use: a fullscreen image would cover the control window, so both
  // open as normal windows side by side.
  const area = home.workArea;
  const width = Math.min(IMAGE_CONTROL_SIZE.width, Math.round(area.width * 0.4));
  const height = Math.min(IMAGE_CONTROL_SIZE.height, area.height);
  return {
    separate: false,
    targetId: home.id,
    screen: { width: area.width - width, height: area.height },
    display: { left: area.left + width, top: area.top, width: area.width - width, height: area.height },
    control: { left: area.left, top: Math.round(area.top + (area.height - height) / 2), width, height }
  };
};

// source is { url, tabId, frameId, title } for a web image or { galleryId } for the gallery.
const openImage = async (source, browserWindowId) => {
  // The control window reads the image from here and loads each new one it is sent.
  await chrome.storage.session.set({ imageSource: { ...source, openedAt: Date.now() } });

  const viewer = await getImageViewer();
  if (viewer) {
    if (await windowExists(viewer.controlId) && await windowExists(viewer.displayId)) {
      await chrome.windows.update(viewer.controlId, { focused: true });
      return;
    }
    await closeImageViewer(viewer);
  }

  const [settings, displays, browser] = await Promise.all([
    loadSettings(),
    chrome.system.display.getInfo(),
    browserWindowId === undefined ? null : chrome.windows.get(browserWindowId).catch(() => null)
  ]);
  const layout = imageLayout(settings, displays, browser);
  const display = await chrome.windows.create({ url: 'image-display.html', type: 'popup', focused: false, ...layout.display });
  if (layout.separate) {
    // Let the window manager finish the move so fullscreen lands on the target monitor.
    await delay(200);
    await chrome.windows.update(display.id, { state: 'fullscreen' });
  }
  const control = await chrome.windows.create({ url: 'image-control.html', type: 'popup', focused: true, ...layout.control });
  await chrome.storage.session.set({
    imageViewer: {
      controlId: control.id,
      displayId: display.id,
      targetId: layout.targetId,
      separate: layout.separate,
      screen: layout.screen ?? null
    }
  });
};

// One image at a time, so two quick clicks cannot open two pairs of windows.
let imageQueue = Promise.resolve();
const queueImage = (source, browserWindowId) => {
  imageQueue = imageQueue.then(() => openImage(source, browserWindowId)).catch(error => console.error(error));
  return imageQueue;
};

// The toolbar icon confirms an image added from the context menu.
let badgeTimer;
const flashBadge = async (text, color) => {
  clearTimeout(badgeTimer);
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
  badgeTimer = setTimeout(() => chrome.action.setBadgeText({ text: '' }), 2500);
};

const addToGallery = async (info, tab) => {
  try {
    const added = await globalThis.FrameRoamGallery.addWebImage({
      url: info.srcUrl,
      tabId: tab?.id ?? null,
      frameId: info.frameId ?? 0,
      pageUrl: info.pageUrl ?? tab?.url ?? null,
      pageTitle: tab?.title ?? ''
    });
    await flashBadge(added ? '✓' : '!', added ? '#2e9e6b' : '#d9534f');
    return added;
  } catch (error) {
    await flashBadge('!', '#d9534f');
    throw error;
  }
};

handlers.FRAMEROAM_IMAGE_OPEN = async (message, sender) => {
  if (!sender.url?.startsWith(chrome.runtime.getURL('')) || typeof message.galleryId !== 'string') return { ok: false };
  queueImage({ galleryId: message.galleryId }, sender.tab.windowId);
  return { ok: true };
};

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  const ignoreError = () => void chrome.runtime.lastError;
  const t = key => chrome.i18n.getMessage(key);
  chrome.contextMenus.create({ id: IMAGE_MENU_ID, title: t('extensionName'), contexts: ['image'] }, ignoreError);
  chrome.contextMenus.create({
    id: IMAGE_MENU_SCREEN_ID, parentId: IMAGE_MENU_ID, title: t('imageMenuScreen'), contexts: ['image']
  }, ignoreError);
  chrome.contextMenus.create({
    id: IMAGE_MENU_GALLERY_ID, parentId: IMAGE_MENU_ID, title: t('imageMenuGallery'), contexts: ['image']
  }, ignoreError);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!info.srcUrl) return;
  if (info.menuItemId === IMAGE_MENU_SCREEN_ID) {
    queueImage({ url: info.srcUrl, tabId: tab?.id ?? null, frameId: info.frameId ?? 0, title: tab?.title ?? '' }, tab?.windowId);
  } else if (info.menuItemId === IMAGE_MENU_GALLERY_ID) {
    addToGallery(info, tab).catch(error => console.error(error));
  }
});

// The two windows work as one: closing either closes the other.
chrome.windows.onRemoved.addListener(async windowId => {
  const viewer = await getImageViewer();
  if (!viewer || (windowId !== viewer.controlId && windowId !== viewer.displayId)) return;
  await closeImageViewer(viewer);
}, { windowTypes: ['popup'] });
