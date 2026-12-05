(() => {
if (globalThis.FrameRoamGallery) return;

// The image gallery lives in this extension's IndexedDB, so it stays on this computer.
// Record: { id, origin: 'local' | 'web', name, type, size, blob, thumb, width, height,
//           url, pageUrl, pageTitle, addedAt }. Web images the extension could not copy keep
// only their url, with blob set to null.
const DB_NAME = 'frameroam-gallery';
const STORE = 'images';
const CHANNEL = 'frameroam-gallery';
const { describe, fetchImage, isWebAddress, nameFromUrl } = globalThis.FrameRoamImages;
const channel = new BroadcastChannel(CHANNEL);
let connection;

const open = () => {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('addedAt', 'addedAt');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection;
};

// Resolves once the transaction has committed, so readers notified afterwards see the change.
const transact = async (mode, work) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    let value;
    request.onsuccess = () => { value = request.result; };
    transaction.oncomplete = () => resolve(value);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('aborted'));
  });
};

const changed = () => channel.postMessage('changed');

const save = async (record, { quiet = false } = {}) => {
  await transact('readwrite', store => store.put(record));
  if (!quiet) changed();
  return record;
};

const get = id => transact('readonly', store => store.get(id));
const list = () => transact('readonly', store => store.getAll());

const remove = async id => {
  await transact('readwrite', store => store.delete(id));
  changed();
};

const subscribe = callback => {
  const listener = new BroadcastChannel(CHANNEL);
  listener.onmessage = () => callback();
  return () => listener.close();
};

const record = fields => ({
  id: crypto.randomUUID(),
  origin: 'web',
  name: '',
  type: '',
  size: 0,
  blob: null,
  thumb: null,
  width: 0,
  height: 0,
  url: null,
  pageUrl: null,
  pageTitle: '',
  addedAt: Date.now(),
  ...fields
});

const addBlob = async (blob, fields) => save(record({
  ...fields,
  type: blob.type,
  size: blob.size,
  blob,
  ...await describe(blob)
}));

const addFile = file => addBlob(file, { origin: 'local', name: file.name });

// Keeps a copy when the image can be read, otherwise only its web address.
const addWebImage = async ({ url, tabId = null, frameId = 0, pageUrl = null, pageTitle = '' }) => {
  const fields = {
    origin: 'web',
    name: nameFromUrl(url) || pageTitle,
    url: isWebAddress(url) ? url : null,
    pageUrl: isWebAddress(pageUrl) ? pageUrl : null,
    pageTitle
  };
  const blob = await fetchImage({ url, tabId, frameId });
  if (blob) return addBlob(blob, fields);
  return fields.url ? save(record(fields)) : null;
};

globalThis.FrameRoamGallery = Object.freeze({ get, list, save, remove, subscribe, addFile, addWebImage });
})();
