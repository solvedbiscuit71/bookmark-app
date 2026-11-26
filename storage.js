(() => {
  const DB_NAME = 'bookmark-library';
  const STORE_NAME = 'bookmarks';
  const GROUP_STORE_NAME = 'groups';
  const HISTORY_STORE_NAME = 'history';


  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('Local browser storage is unavailable.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, 3);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(GROUP_STORE_NAME)) db.createObjectStore(GROUP_STORE_NAME, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
      };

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

  async function allGroups() {
    const db = await openDatabase();
    const groups = await new Promise((resolve, reject) => {
      const request = db.transaction(GROUP_STORE_NAME, 'readonly').objectStore(GROUP_STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Could not read bookmark groups.'));
    });
    db.close();
    return groups;
  }
  async function allHistory() {
    const db = await openDatabase();
    const history = await new Promise((resolve, reject) => {
      const request = db.transaction(HISTORY_STORE_NAME, 'readonly').objectStore(HISTORY_STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Could not read search history.'));
    });
    db.close();
    return history;
  }

  async function putHistory(item) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(HISTORY_STORE_NAME);
      store.put(item);
      const request = store.getAll();
      request.onsuccess = () => {
        request.result
          .sort((a, b) => b.visitedAt - a.visitedAt)
          .slice(30)
          .forEach((entry) => store.delete(entry.id));
      };
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not save search history.')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Search history update was cancelled.')); };
    });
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

  function withGroupStore(mode, operation) {
    return openDatabase().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(GROUP_STORE_NAME, mode);
      let result;
      try { result = operation(transaction.objectStore(GROUP_STORE_NAME)); }
      catch (error) { db.close(); reject(error); return; }
      transaction.oncomplete = () => { db.close(); resolve(result); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not save bookmark group.')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Bookmark group operation was cancelled.')); };
    }));
  }

  window.BookmarkStore = {
    all,
    allGroups,
    allHistory,
    put: (item) => withStore('readwrite', (store) => store.put(item)),
    putGroup: (group) => withGroupStore('readwrite', (store) => store.put(group)),
    removeGroup: (id) => withGroupStore('readwrite', (store) => store.delete(id)),
    putMany,
    putHistory,
    remove: (id) => withStore('readwrite', (store) => store.delete(id))
  };
})();
