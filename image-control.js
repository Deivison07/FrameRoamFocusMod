// Control window for the image on the second screen. The stage shows that screen to scale with
// the image inside it; zooming and dragging here moves the image there. This window owns the
// view and sends it to the display page, which only draws it.
const t = (key, substitutions) => chrome.i18n.getMessage(key, substitutions) || key;
const { readThroughPage, nameFromUrl } = globalThis.FrameRoamImages;
const gallery = globalThis.FrameRoamGallery;
const channel = new BroadcastChannel('frameroam-image');
const stage = document.querySelector('#stage');
const screenBox = document.querySelector('#screen');
const ghost = document.querySelector('#ghost');
const live = document.querySelector('#live');
const message = document.querySelector('#message');
const nameLabel = document.querySelector('#name');
const zoomLabel = document.querySelector('#zoom');
const screenInfo = document.querySelector('#screen-info');
const imageInfo = document.querySelector('#image-info');
const fullscreenButton = document.querySelector('#fullscreen');
const backdrop = document.querySelector('#backdrop');
const backgroundButton = document.querySelector('#background');
const backgroundPanel = document.querySelector('#bg-panel');
const customColor = document.querySelector('#bg-custom');
const backgrounds = globalThis.FrameRoamBackgrounds;

const ZOOM_STEP = 1.25;
// x and y are the offset of the image centre from the screen centre, in the second screen's
// pixels; scale is screen pixels per image pixel. While fit is true the view follows the screen.
const view = { scale: 1, x: 0, y: 0, rotation: 0, fit: true };
let image = null;
let viewport = { width: 1920, height: 1080 };
let viewportKnown = false;
let viewer = null;
let controlId = null;
let monitorNumber = null;
let loadToken = 0;
let objectUrl = null;
let mini = { left: 0, top: 0, width: 0, height: 0, k: 1 };
let drag = null;
let renderFrame = 0;
let background = backgrounds.resolve(null);
let paintedBackground = '';
let backgroundSaveTimer;
const blurPreview = document.createElement('span');
blurPreview.className = 'blur-preview';

document.documentElement.lang = t('@@ui_locale').replace('_', '-');
document.documentElement.dir = t('@@bidi_dir');
document.title = t('extensionName');
document.querySelectorAll('[data-i18n]').forEach(element => {
  element.textContent = t(element.dataset.i18n);
});
document.querySelectorAll('[data-i18n-aria-label]').forEach(element => {
  element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel));
});
document.querySelectorAll('[data-i18n-title]').forEach(element => {
  element.title = t(element.dataset.i18nTitle);
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const rotatedSize = () => view.rotation % 180 === 0
  ? { width: image.width, height: image.height }
  : { width: image.height, height: image.width };

const fitScale = () => {
  const size = rotatedSize();
  return Math.min(viewport.width / size.width, viewport.height / size.height);
};

const scaleLimits = () => {
  const fit = fitScale();
  return { min: Math.min(fit, 1) / 10, max: Math.max(fit, 1) * 20 };
};

const layoutMini = () => {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  // The margin around the screen shows the faded part of the image that falls outside it.
  const pad = Math.max(24, Math.min(width, height) * 0.12);
  const k = Math.max(0.001, Math.min((width - pad * 2) / viewport.width, (height - pad * 2) / viewport.height));
  mini = {
    k,
    width: viewport.width * k,
    height: viewport.height * k,
    left: (width - viewport.width * k) / 2,
    top: (height - viewport.height * k) / 2
  };
  screenBox.style.left = `${mini.left}px`;
  screenBox.style.top = `${mini.top}px`;
  screenBox.style.width = `${mini.width}px`;
  screenBox.style.height = `${mini.height}px`;
};

const place = (element, centerX, centerY, width, height) => {
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  element.style.transform = `translate(${centerX - width / 2}px, ${centerY - height / 2}px) rotate(${view.rotation}deg)`;
};

function render() {
  renderFrame = 0;
  layoutMini();
  stage.classList.toggle('empty', !image);
  ghost.hidden = !image;
  live.hidden = !image;
  if (image) {
    const width = image.width * view.scale * mini.k;
    const height = image.height * view.scale * mini.k;
    const centerX = mini.width / 2 + view.x * mini.k;
    const centerY = mini.height / 2 + view.y * mini.k;
    place(live, centerX, centerY, width, height);
    place(ghost, mini.left + centerX, mini.top + centerY, width, height);
  }
  // The miniature shows the same background, its blur scaled down with the screen.
  const painted = [background.id, background.value, image?.src, mini.k].join('|');
  if (painted !== paintedBackground) {
    paintedBackground = painted;
    backgrounds.paint(screenBox, backdrop, background, { imageSrc: image?.src ?? '', blur: 48 * mini.k });
  }
  zoomLabel.textContent = image ? `${Math.round(view.scale * 100)}%` : '–';
  const size = `${Math.round(viewport.width)}×${Math.round(viewport.height)}`;
  screenInfo.textContent = viewer?.separate === false
    ? t('imageSameScreen')
    : monitorNumber ? `${t('optionsMonitor')} ${monitorNumber} · ${size}` : size;
  imageInfo.textContent = image ? `${t('imageTitle')} ${image.width}×${image.height}` : '';
}

const scheduleRender = () => {
  if (!renderFrame) renderFrame = requestAnimationFrame(render);
};

// Sent right away rather than on the next frame: the second screen must follow even when this
// window is covered and stops painting.
function sendView() {
  if (!image) return;
  channel.postMessage({
    type: 'view',
    width: image.width * view.scale,
    height: image.height * view.scale,
    x: view.x,
    y: view.y,
    rotation: view.rotation
  });
}

function sendImage() {
  channel.postMessage({ type: 'image', src: image?.src ?? '', name: image?.name ?? '' });
  sendView();
}

function update() {
  sendView();
  scheduleRender();
}

function fitView() {
  if (!image) return;
  Object.assign(view, { scale: fitScale(), x: 0, y: 0, fit: true });
  update();
}

// Zooms around a point of the second screen, given from its centre, so that point stays put.
function zoomAt(factor, pointX = 0, pointY = 0) {
  if (!image) return;
  const { min, max } = scaleLimits();
  const scale = clamp(view.scale * factor, min, max);
  const ratio = scale / view.scale;
  if (ratio === 1) return;
  Object.assign(view, {
    scale,
    x: pointX - (pointX - view.x) * ratio,
    y: pointY - (pointY - view.y) * ratio,
    fit: false
  });
  update();
}

function moveBy(dx, dy) {
  if (!image) return;
  view.x += dx;
  view.y += dy;
  view.fit = false;
  update();
}

function rotate() {
  if (!image) return;
  view.rotation = (view.rotation + 90) % 360;
  if (view.fit) fitView();
  else update();
}

const actualSize = () => zoomAt(image ? 1 / view.scale : 1);

function setViewport(width, height) {
  if (!(width > 0 && height > 0)) return;
  viewport = { width, height };
  if (image && view.fit) Object.assign(view, { scale: fitScale(), x: 0, y: 0 });
  update();
}

async function syncFullscreen() {
  const win = viewer ? await chrome.windows.get(viewer.displayId).catch(() => null) : null;
  fullscreenButton.setAttribute('aria-pressed', String(win?.state === 'fullscreen'));
}

async function toggleFullscreen() {
  const win = viewer ? await chrome.windows.get(viewer.displayId).catch(() => null) : null;
  if (!win) return;
  await chrome.windows.update(win.id, { state: win.state === 'fullscreen' ? 'normal' : 'fullscreen' });
  if (controlId !== null) await chrome.windows.update(controlId, { focused: true }).catch(() => {});
  syncFullscreen();
}

async function closeAll() {
  if (viewer) await chrome.windows.remove(viewer.displayId).catch(() => {});
  if (controlId !== null) await chrome.windows.remove(controlId).catch(() => {});
  else window.close();
}

async function applyViewer(next) {
  if (next && controlId !== null && next.controlId !== controlId) return;
  viewer = next;
  if (!viewportKnown && viewer?.screen) setViewport(viewer.screen.width, viewer.screen.height);
  monitorNumber = null;
  if (viewer?.separate && viewer.targetId) {
    const displays = (await chrome.system.display.getInfo())
      .sort((a, b) => a.bounds.left - b.bounds.left || a.bounds.top - b.bounds.top);
    const index = displays.findIndex(display => display.id === viewer?.targetId);
    monitorNumber = index >= 0 ? index + 1 : null;
  }
  syncFullscreen();
  scheduleRender();
}

const probe = src => new Promise((resolve, reject) => {
  const element = new Image();
  element.onload = () => resolve({ width: element.naturalWidth, height: element.naturalHeight });
  element.onerror = () => reject(new Error('load'));
  element.src = src;
});

const showName = name => {
  nameLabel.textContent = name;
  nameLabel.title = name;
  document.title = `${name} · ${t('extensionName')}`;
};

// A gallery image is read from the gallery; its copy is served to both windows through an
// object URL of this page, which lives as long as they do.
const resolveGallery = async id => {
  const entry = await gallery.get(id);
  if (!entry) throw new Error('missing');
  if (!entry.blob) return { name: entry.name, src: entry.url, owned: false };
  return { name: entry.name, src: URL.createObjectURL(entry.blob), owned: true };
};

async function loadSource(source) {
  const token = ++loadToken;
  image = null;
  Object.assign(view, { scale: 1, x: 0, y: 0, rotation: 0, fit: true });
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  showName(source.galleryId ? t('imageTitle') : nameFromUrl(source.url) || source.title || t('imageTitle'));
  message.textContent = t('imageLoading');
  sendImage();
  scheduleRender();

  let src = source.url;
  let size;
  try {
    if (source.galleryId) {
      const entry = await resolveGallery(source.galleryId);
      if (token !== loadToken) {
        if (entry.owned) URL.revokeObjectURL(entry.src);
        return;
      }
      if (entry.owned) objectUrl = entry.src;
      showName(entry.name || t('imageTitle'));
      src = entry.src;
    }
    size = await probe(src);
  } catch {
    try {
      if (source.galleryId || source.tabId === null) throw new Error('no page to read from');
      src = await readThroughPage(source.tabId, source.frameId, source.url);
      size = await probe(src);
    } catch {
      if (token === loadToken) message.textContent = t('imageLoadFailed');
      return;
    }
  }
  if (token !== loadToken) return;
  const name = nameLabel.textContent;

  // Images without a size of their own, such as some SVGs, take the screen's.
  image = { src, name, width: size.width || viewport.width, height: size.height || viewport.height };
  ghost.src = src;
  live.src = src;
  blurPreview.style.background = `url("${src}") center / cover`;
  live.alt = name;
  message.textContent = '';
  view.scale = fitScale();
  sendImage();
  scheduleRender();
}

const pointOnScreen = event => {
  const rect = stage.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - mini.left - mini.width / 2) / mini.k,
    y: (event.clientY - rect.top - mini.top - mini.height / 2) / mini.k
  };
};

stage.addEventListener('wheel', event => {
  event.preventDefault();
  if (!image) return;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? stage.clientHeight
      : 1;
  // Trackpad pinches arrive as wheel events with ctrlKey and small deltas.
  const speed = event.ctrlKey ? 0.01 : 0.0015;
  const point = pointOnScreen(event);
  zoomAt(Math.exp(-event.deltaY * unit * speed), point.x, point.y);
}, { passive: false });

stage.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !image) return;
  stage.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stage.classList.add('dragging');
});

stage.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = (event.clientX - drag.x) / mini.k;
  const dy = (event.clientY - drag.y) / mini.k;
  drag.x = event.clientX;
  drag.y = event.clientY;
  moveBy(dx, dy);
});

const endDrag = event => {
  if (drag?.id !== event.pointerId) return;
  drag = null;
  stage.classList.remove('dragging');
};
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('dblclick', () => fitView());

function syncBackgroundPanel() {
  backgroundPanel.querySelectorAll('.swatch').forEach(swatch => {
    swatch.setAttribute('aria-pressed', String(swatch.dataset.id === background.id));
  });
  document.querySelector('#bg-custom-row').classList.toggle('selected', background.id === 'custom');
  if (background.kind === 'color') customColor.value = background.value;
}

// Shown here at once; the second screen follows through the saved choice.
function chooseBackground(choice) {
  background = backgrounds.resolve(choice);
  syncBackgroundPanel();
  scheduleRender();
  clearTimeout(backgroundSaveTimer);
  backgroundSaveTimer = setTimeout(() => {
    backgroundSaveTimer = null;
    backgrounds.save(choice);
  }, choice.id === 'custom' ? 120 : 0);
}

function buildBackgroundPanel() {
  const swatch = preset => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.dataset.id = preset.id;
    const label = preset.author ? t('backgroundPhotoBy', [t(preset.label), preset.author]) : t(preset.label);
    button.title = label;
    button.setAttribute('aria-label', label);
    if (preset.kind === 'color' || preset.kind === 'gradient') button.style.background = preset.value;
    else if (preset.kind === 'image') button.style.backgroundImage = `url("${chrome.runtime.getURL(preset.thumb)}")`;
    else button.append(blurPreview);
    button.addEventListener('click', () => chooseBackground({ id: preset.id }));
    return button;
  };
  const flat = ['color', 'gradient'];
  document.querySelector('#bg-colors').append(...backgrounds.PRESETS.filter(preset => flat.includes(preset.kind)).map(swatch));
  document.querySelector('#bg-images').append(...backgrounds.PRESETS.filter(preset => !flat.includes(preset.kind)).map(swatch));
}

function toggleBackgroundPanel(open = backgroundPanel.hidden) {
  backgroundPanel.hidden = !open;
  backgroundButton.setAttribute('aria-expanded', String(open));
  if (open) (backgroundPanel.querySelector('[aria-pressed="true"]') ?? customColor).focus();
}

backgroundButton.addEventListener('click', () => toggleBackgroundPanel());
customColor.addEventListener('input', () => chooseBackground({ id: 'custom', color: customColor.value }));
document.addEventListener('pointerdown', event => {
  if (backgroundPanel.hidden || backgroundPanel.contains(event.target) || backgroundButton.contains(event.target)) return;
  toggleBackgroundPanel(false);
});
buildBackgroundPanel();
backgrounds.subscribe(next => {
  // A choice still waiting to be saved is newer than what storage reports.
  if (backgroundSaveTimer) return;
  background = next;
  syncBackgroundPanel();
  scheduleRender();
});

addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape' && !backgroundPanel.hidden) {
    event.preventDefault();
    toggleBackgroundPanel(false);
    backgroundButton.focus();
    return;
  }
  if (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' ')) return;
  const step = event.shiftKey ? 100 : 20;
  const actions = {
    '+': () => zoomAt(ZOOM_STEP),
    '=': () => zoomAt(ZOOM_STEP),
    '-': () => zoomAt(1 / ZOOM_STEP),
    _: () => zoomAt(1 / ZOOM_STEP),
    0: fitView,
    1: actualSize,
    r: rotate,
    f: toggleFullscreen,
    b: () => toggleBackgroundPanel(),
    escape: closeAll,
    arrowleft: () => moveBy(-step, 0),
    arrowright: () => moveBy(step, 0),
    arrowup: () => moveBy(0, -step),
    arrowdown: () => moveBy(0, step)
  };
  const action = actions[event.key.toLowerCase()];
  if (!action) return;
  event.preventDefault();
  action();
});

document.querySelector('#zoom-in').addEventListener('click', () => zoomAt(ZOOM_STEP));
document.querySelector('#zoom-out').addEventListener('click', () => zoomAt(1 / ZOOM_STEP));
document.querySelector('#fit').addEventListener('click', () => fitView());
document.querySelector('#actual').addEventListener('click', () => actualSize());
document.querySelector('#rotate').addEventListener('click', () => rotate());
fullscreenButton.addEventListener('click', () => toggleFullscreen());
document.querySelector('#close').addEventListener('click', () => closeAll());

channel.addEventListener('message', ({ data }) => {
  if (data?.type !== 'hello' && data?.type !== 'viewport') return;
  viewportKnown = true;
  setViewport(data.width, data.height);
  if (data.type === 'hello') sendImage();
  syncFullscreen();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'session') return;
  if ('imageViewer' in changes) applyViewer(changes.imageViewer.newValue ?? null);
  if (changes.imageSource?.newValue) loadSource(changes.imageSource.newValue);
});

new ResizeObserver(scheduleRender).observe(stage);

(async () => {
  const [stored, current] = await Promise.all([
    chrome.storage.session.get(['imageSource', 'imageViewer']),
    chrome.windows.getCurrent()
  ]);
  controlId = current.id;
  await applyViewer(stored.imageViewer ?? null);
  if (stored.imageSource) loadSource(stored.imageSource);
  channel.postMessage({ type: 'ping' });
})();
