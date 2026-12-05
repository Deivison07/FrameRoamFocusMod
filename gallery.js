const t = (key, substitutions) => chrome.i18n.getMessage(key, substitutions) || key;
const gallery = globalThis.FrameRoamGallery;
const { isWebAddress } = globalThis.FrameRoamImages;
const locale = t('@@ui_locale').replace('_', '-');
const period = document.querySelector('#period');
const fromInput = document.querySelector('#from');
const toInput = document.querySelector('#to');
const clearFilter = document.querySelector('#clear-filter');
const groups = document.querySelector('#groups');
const count = document.querySelector('#count');
const empty = document.querySelector('#empty');
const fileInput = document.querySelector('#files');
const drop = document.querySelector('#drop');
const toast = document.querySelector('#toast');
const toastText = document.querySelector('#toast-text');
const toastAction = document.querySelector('#toast-action');
const template = document.querySelector('#card-template');

// Periods as [first day, day after the last] counted from today, in local days.
const PRESETS = { today: [0, 1], yesterday: [-1, 0], week: [-6, 1], month: [-29, 1] };
const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
let records = [];
const previews = new Map();
let toastTimer;
let dragDepth = 0;
let loadTimer;

const localize = root => {
  root.querySelectorAll('[data-i18n]').forEach(element => {
    element.textContent = t(element.dataset.i18n);
  });
};

document.documentElement.lang = locale;
document.documentElement.dir = t('@@bidi_dir');
document.title = `${t('galleryTitle')} · ${t('extensionName')}`;
localize(document);
localize(template.content);

const dayStart = (offset = 0, date = new Date()) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
const dayKey = ms => {
  const date = new Date(ms);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};
const keyStart = (key, offset = 0) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day + offset).getTime();
};

function selectedRange() {
  if (period.value === 'custom') {
    if (!fromInput.value && !toInput.value) return null;
    return [fromInput.value ? keyStart(fromInput.value) : -Infinity, toInput.value ? keyStart(toInput.value, 1) : Infinity];
  }
  const preset = PRESETS[period.value];
  return preset ? [dayStart(preset[0]), dayStart(preset[1])] : null;
}

// The date fields always show the days the chosen period covers.
function showPeriodDates() {
  if (period.value !== 'custom') {
    const range = selectedRange();
    fromInput.value = range ? dayKey(range[0]) : '';
    toInput.value = range ? dayKey(range[1] - 1) : '';
  }
  fromInput.max = toInput.value;
  toInput.min = fromInput.value;
}

const dayLabel = key => {
  if (key === dayKey(dayStart())) return t('periodToday');
  if (key === dayKey(dayStart(-1))) return t('periodYesterday');
  return dayFormat.format(keyStart(key));
};

const hostOf = url => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const countLabel = total => (total === 1 ? t('galleryCountOne') : t('galleryCountOther', [String(total)]));

function previewUrl(record) {
  if (!previews.has(record.id)) {
    const blob = record.thumb ?? record.blob;
    previews.set(record.id, blob ? URL.createObjectURL(blob) : record.url);
  }
  return previews.get(record.id);
}

const sizeText = record => (record.width && record.height ? `${record.width}×${record.height}` : '');

// Images the extension could not measure when they were added, such as SVG, get their size
// once this page has shown them.
function fillSize(record, img, sizeLabel) {
  if (record.width || !img.naturalWidth || record.thumb) return;
  record.width = img.naturalWidth;
  record.height = img.naturalHeight;
  sizeLabel.textContent = ` · ${sizeText(record)}`;
  gallery.save(record, { quiet: true }).catch(() => {});
}

function card(record) {
  const node = template.content.firstElementChild.cloneNode(true);
  const name = record.name || hostOf(record.url) || t('imageTitle');
  const thumb = node.querySelector('.thumb');
  const img = node.querySelector('img');
  const meta = node.querySelector('.meta');
  const sendLabel = `${t('gallerySendToScreen')}: ${name}`;

  img.alt = name;
  thumb.title = t('gallerySendToScreen');
  thumb.setAttribute('aria-label', sendLabel);
  node.querySelector('.badge').hidden = Boolean(record.blob);
  node.querySelector('.badge').title = t('galleryLinkOnly');
  node.querySelector('.name').textContent = name;
  node.querySelector('.name').title = name;

  meta.append(timeFormat.format(record.addedAt), ' · ');
  if (record.origin === 'local') {
    meta.append(t('galleryFromComputer'));
  } else {
    const source = record.pageUrl ?? record.url;
    const link = document.createElement('a');
    link.textContent = hostOf(source) || hostOf(record.url) || 'web';
    if (source) {
      link.href = source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = t('galleryOpenSource');
    }
    meta.append(link);
  }
  const sizeLabel = document.createElement('span');
  sizeLabel.textContent = sizeText(record) ? ` · ${sizeText(record)}` : '';
  meta.append(sizeLabel);

  img.addEventListener('load', () => fillSize(record, img, sizeLabel), { once: true });
  img.addEventListener('error', () => node.classList.add('broken'), { once: true });
  img.src = previewUrl(record);

  const send = node.querySelector('.send');
  send.title = sendLabel;
  const remove = node.querySelector('.delete');
  remove.title = t('galleryDelete');
  remove.setAttribute('aria-label', `${t('galleryDelete')}: ${name}`);
  thumb.addEventListener('click', () => sendToScreen(record));
  send.addEventListener('click', () => sendToScreen(record));
  remove.addEventListener('click', () => deleteRecord(record));
  return node;
}

function render() {
  const range = selectedRange();
  const shown = range ? records.filter(record => record.addedAt >= range[0] && record.addedAt < range[1]) : records;
  count.textContent = range
    ? t('galleryShowing', [String(shown.length), String(records.length)])
    : countLabel(records.length);
  clearFilter.hidden = !range;

  empty.hidden = shown.length > 0;
  document.querySelector('#empty-title').textContent = t(records.length ? 'galleryNoMatch' : 'galleryEmpty');
  document.querySelector('#empty-text').textContent = records.length ? '' : t('galleryEmptyHint');

  const days = new Map();
  for (const record of shown) {
    const key = dayKey(record.addedAt);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(record);
  }
  const sections = [...days].map(([key, items]) => {
    const section = document.createElement('section');
    section.className = 'day';
    const heading = document.createElement('h2');
    const label = document.createElement('span');
    label.className = 'day-label';
    label.textContent = dayLabel(key);
    const total = document.createElement('span');
    total.className = 'day-count';
    total.textContent = String(items.length);
    heading.append(label, total);
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.append(...items.map(card));
    section.append(heading, grid);
    return section;
  });
  groups.replaceChildren(...sections);

  const ids = new Set(records.map(record => record.id));
  for (const [id, url] of previews) {
    if (ids.has(id)) continue;
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    previews.delete(id);
  }
}

async function load() {
  records = (await gallery.list()).sort((a, b) => b.addedAt - a.addedAt);
  render();
}

// Several changes in a row, such as a batch of files, refresh the page once.
const scheduleLoad = () => {
  clearTimeout(loadTimer);
  loadTimer = setTimeout(load, 80);
};

function showToast(text, action) {
  clearTimeout(toastTimer);
  toastText.textContent = text;
  toastAction.hidden = !action;
  toastAction.textContent = action?.label ?? '';
  toastAction.onclick = action ? () => { toast.hidden = true; action.run(); } : null;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, action ? 6000 : 3500);
}

async function sendToScreen(record) {
  const result = await chrome.runtime.sendMessage({ type: 'FRAMEROAM_IMAGE_OPEN', galleryId: record.id }).catch(() => null);
  if (!result?.ok) showToast(t('galleryOpenFailed'));
}

async function deleteRecord(record) {
  await gallery.remove(record.id);
  showToast(t('galleryDeleted'), { label: t('galleryUndo'), run: () => gallery.save(record) });
}

function report(added, skipped) {
  const parts = [];
  if (added) parts.push(added === 1 ? t('galleryAddedOne') : t('galleryAddedOther', [String(added)]));
  if (skipped) parts.push(t('gallerySkipped', [String(skipped)]));
  if (parts.length) showToast(parts.join(' · '));
}

async function addFiles(fileList) {
  const files = [...fileList];
  const images = files.filter(file => file.type.startsWith('image/'));
  for (const file of images) await gallery.addFile(file);
  report(images.length, files.length - images.length);
}

async function addUrls(urls) {
  let added = 0;
  for (const url of urls) {
    if (await gallery.addWebImage({ url }).catch(() => null)) added++;
  }
  report(added, urls.length - added);
}

// An image dragged from another tab brings its HTML, whose <img> holds the image address; the
// plain link may point to the page the image links to instead.
const droppedImageUrls = data => {
  const html = data.getData('text/html');
  if (html) {
    const sources = [...new DOMParser().parseFromString(html, 'text/html').images]
      .map(img => img.getAttribute('src'))
      .filter(isWebAddress);
    if (sources.length) return sources;
  }
  return data.getData('text/uri-list').split(/\r?\n/).filter(line => isWebAddress(line.trim())).map(line => line.trim());
};

const carriesImages = event => [...event.dataTransfer.types].some(type => ['Files', 'text/uri-list', 'text/html'].includes(type));

document.addEventListener('dragenter', event => {
  if (!carriesImages(event)) return;
  event.preventDefault();
  dragDepth++;
  drop.hidden = false;
});
document.addEventListener('dragover', event => {
  if (!carriesImages(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) drop.hidden = true;
});
document.addEventListener('drop', event => {
  event.preventDefault();
  dragDepth = 0;
  drop.hidden = true;
  if (event.dataTransfer.files.length) {
    addFiles(event.dataTransfer.files);
    return;
  }
  const urls = droppedImageUrls(event.dataTransfer);
  if (urls.length) addUrls(urls);
});

document.addEventListener('paste', event => {
  const files = [...event.clipboardData.files].filter(file => file.type.startsWith('image/'));
  if (!files.length) return;
  event.preventDefault();
  addFiles(files);
});

document.querySelector('#add').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  await addFiles(fileInput.files);
  fileInput.value = '';
});

period.addEventListener('change', () => {
  showPeriodDates();
  render();
});
for (const input of [fromInput, toInput]) {
  input.addEventListener('input', () => {
    period.value = 'custom';
    showPeriodDates();
    render();
  });
}
clearFilter.addEventListener('click', () => {
  period.value = 'all';
  showPeriodDates();
  render();
});

gallery.subscribe(scheduleLoad);
// Labels such as "Today" move on at midnight.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    showPeriodDates();
    render();
  }
});

showPeriodDates();
load();
