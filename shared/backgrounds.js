(() => {
if (globalThis.FrameRoamBackgrounds) return;

// Backgrounds shown around the image on the second screen. The photos ship with the extension
// (see backgrounds/CREDITS.md), so choosing one never contacts a website.
const photo = (id, author) => ({ id, kind: 'image', label: `bg_${id}`, file: `backgrounds/${id}.webp`, thumb: `backgrounds/thumbs/${id}.webp`, author });
const PRESETS = Object.freeze([
  { id: 'black', kind: 'color', label: 'bg_black', value: '#000000' },
  { id: 'graphite', kind: 'color', label: 'bg_graphite', value: '#1d1d24' },
  { id: 'gray', kind: 'color', label: 'bg_gray', value: '#6b6b76' },
  { id: 'white', kind: 'color', label: 'bg_white', value: '#ffffff' },
  { id: 'navy', kind: 'color', label: 'bg_navy', value: '#0e1a3a' },
  { id: 'forest', kind: 'color', label: 'bg_forest', value: '#123526' },
  { id: 'wine', kind: 'color', label: 'bg_wine', value: '#3d1020' },
  { id: 'sand', kind: 'color', label: 'bg_sand', value: '#e8dcc8' },
  { id: 'indigo', kind: 'gradient', label: 'bg_indigo', value: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 45%, #0ea5e9 100%)' },
  { id: 'sunset', kind: 'gradient', label: 'bg_sunset', value: 'linear-gradient(135deg, #3b0a45 0%, #b4325a 50%, #f59e0b 100%)' },
  { id: 'ocean', kind: 'gradient', label: 'bg_ocean', value: 'linear-gradient(180deg, #0b1d2e 0%, #0f4c5c 55%, #2a9d8f 100%)' },
  { id: 'blur', kind: 'blur', label: 'bg_blur' },
  photo('fjord', 'Alexey Topolyanskiy'),
  photo('mountains', 'Andrew Ridley'),
  photo('canyon', 'Philippe Wuyts'),
  photo('clouds', 'Susanne Feldt'),
  photo('waves', 'Anna Popović'),
  photo('storm', 'Patrick Fore'),
  photo('aurora', 'Vashishtha Jogi'),
  photo('city', 'Kevin Young')
].map(Object.freeze));

const STORAGE_KEY = 'imageBackground';
const isColor = value => /^#[0-9a-f]{6}$/i.test(value ?? '');

// The saved choice is { id } for a preset or { id: 'custom', color } for a colour picked by hand.
const resolve = choice => (choice?.id === 'custom' && isColor(choice.color)
  ? { id: 'custom', kind: 'color', label: 'backgroundCustom', value: choice.color }
  : PRESETS.find(preset => preset.id === choice?.id) ?? PRESETS[0]);

const load = async () => resolve((await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY]);
const save = choice => chrome.storage.local.set({ [STORAGE_KEY]: choice });
const subscribe = callback => {
  load().then(callback);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) callback(resolve(changes[STORAGE_KEY].newValue));
  });
};

// Paints a background on a screen element. The blurred choice draws the shown image into
// backdrop, an <img> behind it; blur is in that screen's pixels.
const paint = (screen, backdrop, background, { imageSrc = '', blur = 48 } = {}) => {
  screen.style.background = background.kind === 'color' || background.kind === 'gradient'
    ? background.value
    : background.kind === 'image'
      ? `#000 url("${chrome.runtime.getURL(background.file)}") center / cover no-repeat`
      : '#000';
  const blurred = background.kind === 'blur' && Boolean(imageSrc);
  backdrop.hidden = !blurred;
  if (!blurred) {
    backdrop.removeAttribute('src');
    return;
  }
  if (backdrop.getAttribute('src') !== imageSrc) backdrop.src = imageSrc;
  backdrop.style.filter = `blur(${blur}px) brightness(0.55) saturate(1.2)`;
};

globalThis.FrameRoamBackgrounds = Object.freeze({ PRESETS, resolve, load, save, subscribe, paint });
})();
