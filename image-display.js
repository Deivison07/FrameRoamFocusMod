// Shows the image on the second screen exactly as the control window places it. The control
// window owns the view; this page only reports its size and draws what it receives.
const t = (key, substitutions) => chrome.i18n.getMessage(key, substitutions) || key;
const channel = new BroadcastChannel('frameroam-image');
const image = document.querySelector('#image');
const backdrop = document.querySelector('#backdrop');
const backgrounds = globalThis.FrameRoamBackgrounds;
let background = backgrounds.resolve(null);
let source = '';
let view = null;
let idleTimer;

document.documentElement.lang = t('@@ui_locale').replace('_', '-');
document.documentElement.dir = t('@@bidi_dir');

const paintBackground = () => backgrounds.paint(document.body, backdrop, background, { imageSrc: source });

function render() {
  image.hidden = !source || !view;
  if (image.hidden) return;
  const left = innerWidth / 2 + view.x - view.width / 2;
  const top = innerHeight / 2 + view.y - view.height / 2;
  image.style.width = `${view.width}px`;
  image.style.height = `${view.height}px`;
  image.style.transform = `translate(${left}px, ${top}px) rotate(${view.rotation}deg)`;
}

const announce = type => channel.postMessage({ type, width: innerWidth, height: innerHeight });

channel.addEventListener('message', ({ data }) => {
  if (data?.type === 'image') {
    source = data.src || '';
    view = null;
    if (source) image.src = source;
    else image.removeAttribute('src');
    image.alt = data.name || '';
    document.title = data.name ? `${data.name} · ${t('extensionName')}` : t('extensionName');
    paintBackground();
    render();
  } else if (data?.type === 'view') {
    view = data;
    render();
  } else if (data?.type === 'ping') {
    announce('hello');
  }
});

addEventListener('resize', () => {
  render();
  announce('viewport');
});

// Nobody controls the image from this screen, so the pointer stays out of the way.
addEventListener('mousemove', () => {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 1500);
}, { passive: true });

addEventListener('keydown', async event => {
  const key = event.key.toLowerCase();
  if (key !== 'f' && key !== 'escape') return;
  const current = await chrome.windows.getCurrent();
  const fullscreen = current.state === 'fullscreen';
  if (key === 'escape' && !fullscreen) return;
  await chrome.windows.update(current.id, { state: fullscreen ? 'normal' : 'fullscreen' });
});

backgrounds.subscribe(next => {
  background = next;
  paintBackground();
});

document.body.classList.add('idle');
announce('hello');
