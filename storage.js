(() => {
  const DB_NAME = 'bookmark-library';
  const STORE_NAME = 'bookmarks';

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('Local browser storage is unavailable.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local storage.'));
    });
  }

  async function withStore(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      let result;
      try { result = operation(store); }
      catch (error) { db.close(); reject(error); return; }
      transaction.oncomplete = () => { db.close(); resolve(result); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not save local data.')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Local storage operation was cancelled.')); };
    });
  }

  async function all() {
    const db = await openDatabase();
    const items = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Could not read bookmarks.'));
    });
    db.close();
    return items;
  }

  async function putMany(items) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      items.forEach((item) => store.put(item));
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not import bookmarks.')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Bookmark import was cancelled.')); };
    });
  }

  window.BookmarkStore = {
    all,
    put: (item) => withStore('readwrite', (store) => store.put(item)),
    putMany,
    remove: (id) => withStore('readwrite', (store) => store.delete(id))
  };
})();
