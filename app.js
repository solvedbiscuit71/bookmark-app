(() => {
  const form = document.querySelector('#bookmark-form');
  const urlInput = document.querySelector('#url-input');
  const titleInput = document.querySelector('#title-input');
  const tagsInput = document.querySelector('#tags-input');
  const grid = document.querySelector('#bookmark-grid');
  const emptyState = document.querySelector('#empty-state');
  const count = document.querySelector('#bookmark-count');
  const importButton = document.querySelector('#import-button');
  const exportButton = document.querySelector('#export-button');
  const importInput = document.querySelector('#import-input');
  const toastRegion = document.querySelector('#toast-region');
  const searchBackdrop = document.querySelector('#search-backdrop');
  const searchInput = document.querySelector('#search-input');
  const searchResults = document.querySelector('#search-results');
  const editBackdrop = document.querySelector('#edit-backdrop');
  const editForm = document.querySelector('#edit-form');
  const editUrlInput = document.querySelector('#edit-url');
  const editNameInput = document.querySelector('#edit-name');
  const editTagsInput = document.querySelector('#edit-tags');
  const cardMenu = document.querySelector('#card-menu');
  let bookmarks = [];
  let selectedResult = 0;
  let menuBookmark = null;
  let editingBookmarkId = null;
  let currentResults = [];
  let currentSearchAction = null;

  const normalizeUrl = (value) => {
    const trimmed = value.trim();
    const parsed = new URL(trimmed);
    if (!['http:', 'https:', 'file:'].includes(parsed.protocol)) throw new Error('Use an http, https, or file URL.');
    if (parsed.protocol === 'file:' && !trimmed.toLowerCase().startsWith('file:///')) throw new Error('File URLs must start with file:/// .');
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.hostname) throw new Error('Enter a valid web URL.');
    return parsed.href;
  };

  function toast(message, type = 'success', action = null) {
    const item = document.createElement('div');
    item.className = `toast ${type}${action ? ' undo-toast' : ''}`;
    item.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = message;
    item.append(text);
    if (action) {
      const button = document.createElement('button');
      button.className = 'toast-undo';
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await action.run();
          item.remove();
          toast('Bookmark restored.');
        } catch (error) {
          button.disabled = false;
          toast(`Couldn’t restore bookmark: ${error.message}`, 'error');
        }
      });
      item.append(button);
    }
    toastRegion.append(item);
    window.setTimeout(() => item.remove(), action ? 7000 : 3600);
  }

  async function deleteBookmark(bookmark) {
    await BookmarkStore.remove(bookmark.id);
    bookmarks = bookmarks.filter((item) => item.id !== bookmark.id);
    renderBookmarks();
    toast('Bookmark deleted.', 'success', {
      label: 'Undo',
      run: async () => {
        await BookmarkStore.put(bookmark);
        if (!bookmarks.some((item) => item.id === bookmark.id)) bookmarks.push(bookmark);
        renderBookmarks();
      }
    });
  }

  async function recordClick(bookmark) {
    const updated = { ...bookmark, clickCount: (Number(bookmark.clickCount) || 0) + 1 };
    await BookmarkStore.put(updated);
    bookmarks = bookmarks.map((item) => item.id === updated.id ? updated : item);
    renderBookmarks();
  }

  function closeCardMenu() {
    cardMenu.hidden = true;
    menuBookmark = null;
  }

  function openEditDialog(bookmark) {
    editingBookmarkId = bookmark.id;
    editUrlInput.value = bookmark.url;
    editNameInput.value = bookmark.title;
    editTagsInput.value = bookmark.tags.join(', ');
    editBackdrop.hidden = false;
    closeCardMenu();
    editUrlInput.focus();
  }

  function closeEditDialog() {
    editBackdrop.hidden = true;
    editingBookmarkId = null;
  }

  function fallbackIcon(title) {
    const span = document.createElement('span');
    span.className = 'bookmark-favicon';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = (title.trim()[0] || '↗').toUpperCase();
    return span;
  }

  function renderBookmarks() {
    grid.replaceChildren();
    const ranked = [...bookmarks].sort((a, b) => (Number(b.clickCount) || 0) - (Number(a.clickCount) || 0) || b.createdAt - a.createdAt);
    const topBookmarks = ranked.slice(0, 9);
    topBookmarks.forEach((bookmark) => {
      const card = document.createElement('a');
      card.className = 'bookmark-card';
      card.href = bookmark.url;
      card.title = bookmark.url;
      card.addEventListener('click', async (event) => {
        if (event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          recordClick(bookmark).catch((error) => toast(`Couldn’t update click count: ${error.message}`, 'error'));
          return;
        }
        event.preventDefault();
        try { await recordClick(bookmark); }
        catch (error) { toast(`Couldn’t update click count: ${error.message}`, 'error'); }
        window.location.assign(bookmark.url);
      });
      card.addEventListener('auxclick', (event) => {
        if (event.button === 1) recordClick(bookmark).catch((error) => toast(`Couldn’t update click count: ${error.message}`, 'error'));
      });
      card.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        menuBookmark = bookmark;
        cardMenu.hidden = false;
        const menuRect = cardMenu.getBoundingClientRect();
        cardMenu.style.left = `${Math.min(event.clientX, window.innerWidth - menuRect.width - 8)}px`;
        cardMenu.style.top = `${Math.min(event.clientY, window.innerHeight - menuRect.height - 8)}px`;
        cardMenu.querySelector('[data-action="edit"]').focus();
      });
      const icon = fallbackIcon(bookmark.title);
      const info = document.createElement('div');
      info.className = 'bookmark-info';
      const title = document.createElement('p');
      title.className = 'bookmark-title';
      title.textContent = bookmark.title;
      const domain = document.createElement('p');
      domain.className = 'bookmark-domain';
      domain.textContent = getDomain(bookmark.url);
      info.append(title, domain);
      if (bookmark.tags.length) {
        const tagList = document.createElement('div');
        tagList.className = 'bookmark-tags';
        bookmark.tags.forEach((tag) => {
          const chip = document.createElement('span');
          chip.className = 'tag';
          chip.textContent = tag;
          tagList.append(chip);
        });
        info.append(tagList);
      }
      card.append(icon, info);
      grid.append(card);
    });
    count.textContent = String(bookmarks.length);
    emptyState.hidden = bookmarks.length > 0;
  }

  function getDomain(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'file:' ? `Local file · ${parsed.pathname.split('/').filter(Boolean).pop() || 'file'}` : parsed.hostname.replace(/^www\./, '');
    } catch { return value; }
  }

  cardMenu.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    const bookmark = menuBookmark;
    if (!action || !bookmark) return;
    closeCardMenu();
    if (action === 'edit') openEditDialog(bookmark);
    else if (action === 'delete') {
      try { await deleteBookmark(bookmark); }
      catch (error) { toast(`Couldn’t delete bookmark: ${error.message}`, 'error'); }
    }
  });

  document.addEventListener('click', (event) => {
    if (!cardMenu.hidden && !cardMenu.contains(event.target)) closeCardMenu();
  });
  window.addEventListener('resize', closeCardMenu);
  window.addEventListener('scroll', closeCardMenu, true);

  document.querySelector('#close-edit').addEventListener('click', closeEditDialog);
  document.querySelector('#cancel-edit').addEventListener('click', closeEditDialog);
  editBackdrop.addEventListener('click', (event) => {
    if (event.target === editBackdrop) closeEditDialog();
  });
  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const current = bookmarks.find((bookmark) => bookmark.id === editingBookmarkId);
    if (!current) { closeEditDialog(); return; }
    let url;
    try { url = normalizeUrl(editUrlInput.value); }
    catch (error) { toast(error.message, 'error'); editUrlInput.focus(); return; }
    const updated = {
      ...current,
      url,
      title: (editNameInput.value.trim() || getDomain(url)).slice(0, 160),
      tags: [...new Set(editTagsInput.value.split(',').map((tag) => tag.trim()).filter(Boolean))].slice(0, 12)
    };
    const saveButton = editForm.querySelector('[type="submit"]');
    saveButton.disabled = true;
    try {
      await BookmarkStore.put(updated);
      bookmarks = bookmarks.map((bookmark) => bookmark.id === updated.id ? updated : bookmark);
      renderBookmarks();
      closeEditDialog();
      toast('Bookmark updated.');
    } catch (error) { toast(`Couldn’t update bookmark: ${error.message}`, 'error'); }
    finally { saveButton.disabled = false; }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    let url;
    try { url = normalizeUrl(urlInput.value); }
    catch (error) { toast(error.message, 'error'); urlInput.focus(); return; }
    const title = titleInput.value.trim() || getDomain(url);
    const tags = [...new Set(tagsInput.value.split(',').map((tag) => tag.trim()).filter(Boolean))].slice(0, 12);
    const button = form.querySelector('.add-button');
    button.disabled = true;
    button.innerHTML = '<span aria-hidden="true">↻</span> Saving…';
    try {
      const bookmark = { id: crypto.randomUUID(), url, title: title.slice(0, 160), tags, favicon: null, clickCount: 0, createdAt: Date.now() };
      await BookmarkStore.put(bookmark);
      bookmarks.push(bookmark);
      renderBookmarks();
      form.reset();
      toast('Bookmark added to your library.');
    } catch (error) {
      toast(`Couldn’t save bookmark: ${error.message}`, 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = '<span aria-hidden="true">＋</span> Add bookmark';
    }
  });

  function csvCell(value) {
    return `"${String(value ?? '').replaceAll('"', '""')}"`;
  }

  function exportCsv() {
    const header = ['url', 'title', 'tags', 'favicon', 'createdAt'];
    const rows = bookmarks.map((bookmark) => [bookmark.url, bookmark.title, bookmark.tags.join('|'), bookmark.favicon || '', bookmark.createdAt]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'bookmarks.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    toast(`Exported ${bookmarks.length} bookmark${bookmarks.length === 1 ? '' : 's'} to CSV.`);
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const source = text.replace(/^\uFEFF/, '');
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (quoted) {
        if (char === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"' && cell.length === 0) quoted = true;
      else if (char === ',') { row.push(cell); cell = ''; }
      else if (char === '\n' || char === '\r') {
        if (char === '\r' && source[index + 1] === '\n') index += 1;
        row.push(cell);
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        cell = '';
      } else cell += char;
    }
    if (quoted) throw new Error('CSV has an unclosed quoted field.');
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
    return rows;
  }

  function normalizeImportedRow(record, index) {
    const url = normalizeUrl(record.url || '');
    const tags = String(record.tags || '').split(/[|,;]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 12);
    const createdAtValue = Number(record.createdAt);
    return {
      id: crypto.randomUUID(),
      url,
      title: String(record.title || getDomain(url)).trim().slice(0, 160),
      tags,
      favicon: null,
      clickCount: 0,
      createdAt: Number.isFinite(createdAtValue) && createdAtValue > 0 ? createdAtValue : Date.now() + index
    };
  }

  async function importCsv(file) {
    const rows = parseCsv(await file.text());
    if (rows.length < 2) throw new Error('CSV must include a header row and at least one bookmark.');
    const headers = rows[0].map((header) => header.trim().toLowerCase());
    if (!headers.includes('url')) throw new Error('CSV is missing the required "url" column.');
    const records = rows.slice(1).map((row, index) => {
      const values = Object.fromEntries(headers.map((header, column) => [header, row[column] || '']));
      try { return normalizeImportedRow(values, index); }
      catch (error) { throw new Error(`Row ${index + 2}: ${error.message}`); }
    });
    await BookmarkStore.putMany(records);
    bookmarks.push(...records);
    renderBookmarks();
    toast(`Imported ${records.length} bookmark${records.length === 1 ? '' : 's'}.`);
  }

  importButton.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => {
    const [file] = importInput.files || [];
    if (!file) return;
    importButton.disabled = true;
    try { await importCsv(file); }
    catch (error) { toast(`Couldn’t import CSV: ${error.message}`, 'error'); }
    finally { importButton.disabled = false; importInput.value = ''; }
  });
  exportButton.addEventListener('click', exportCsv);

  function searchPriority(bookmark, query) {
    if (bookmark.title.toLowerCase().includes(query)) return 0;
    if (bookmark.tags.some((tag) => tag.toLowerCase().includes(query))) return 1;
    if (getDomain(bookmark.url).toLowerCase().includes(query)) return 2;
    return -1;
  }

  function domainUrl(query) {
    if (!query || /\s/.test(query)) return null;
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(query) ? query : `https://${query}`;
    try {
      const url = new URL(candidate);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
      const hostname = url.hostname.replace(/^\[|\]$/g, '');
      if (!hostname.includes('.') && hostname !== 'localhost') return null;
      if (!hostname.split('.').every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label))) return null;
      return url.href;
    } catch { return null; }
  }

  function renderSearchResults() {
    const rawQuery = searchInput.value.trim();
    const googleQuery = rawQuery.startsWith('?') ? rawQuery.slice(1).trim() : '';
    const websiteQuery = rawQuery.startsWith('/') ? rawQuery.slice(1).trim() : '';
    const query = rawQuery.toLowerCase();
    currentResults = bookmarks
      .map((bookmark) => ({ bookmark, priority: query ? searchPriority(bookmark, query) : 0 }))
      .filter(({ priority }) => priority >= 0)
      .sort((a, b) => a.priority - b.priority || (Number(b.bookmark.clickCount) || 0) - (Number(a.bookmark.clickCount) || 0) || b.bookmark.createdAt - a.bookmark.createdAt)
      .slice(0, 30)
      .map(({ bookmark }) => bookmark);
    selectedResult = Math.min(selectedResult, Math.max(currentResults.length - 1, 0));
    searchResults.replaceChildren();
    currentSearchAction = null;

    if (rawQuery.startsWith('?') && googleQuery) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'search-action selected';
      action.innerHTML = '<span class="search-action-icon" aria-hidden="true">G</span><span class="search-result-copy"><span class="search-result-title">Search Google for <strong></strong></span><span class="search-result-domain">Opens Google in this tab</span></span><span class="search-result-enter">↵</span>';
      action.querySelector('strong').textContent = googleQuery;
      currentSearchAction = (newTab) => openGoogleSearch(googleQuery, newTab);
      action.addEventListener('click', (event) => openGoogleSearch(googleQuery, event.metaKey || event.ctrlKey));
      searchResults.append(action);
      return;
    }

    if (rawQuery.startsWith('/') && websiteQuery) {
      const directUrl = domainUrl(websiteQuery);
      if (directUrl) {
        const action = document.createElement('button');
        action.type = 'button';
        action.className = 'search-action selected';
        action.innerHTML = '<span class="search-action-icon" aria-hidden="true">↗</span><span class="search-result-copy"><span class="search-result-title">Open website</span><span class="search-result-domain"></span></span><span class="search-result-enter">↵</span>';
        action.querySelector('.search-result-domain').textContent = directUrl;
        currentSearchAction = (newTab) => openWebsite(directUrl, newTab);
        action.addEventListener('click', (event) => openWebsite(directUrl, event.metaKey || event.ctrlKey));
        searchResults.append(action);
      } else {
        const empty = document.createElement('div');
        empty.className = 'no-results';
        empty.textContent = `Couldn’t open “${websiteQuery}” as a website.`;
        searchResults.append(empty);
      }
      currentResults = [];
      return;
    }

    if (!currentResults.length) {
      const empty = document.createElement('div');
      empty.className = 'no-results';
      empty.textContent = rawQuery ? 'No bookmarks match that search.' : 'Add a bookmark to see it here.';
      searchResults.append(empty);
      return;
    }
    currentResults.forEach((bookmark, index) => {
      const result = document.createElement('button');
      result.type = 'button';
      result.className = `search-result${index === selectedResult ? ' selected' : ''}`;
      const copy = document.createElement('span');
      copy.className = 'search-result-copy';
      const title = document.createElement('span');
      title.className = 'search-result-title';
      title.textContent = bookmark.title;
      const domain = document.createElement('span');
      domain.className = 'search-result-domain';
      domain.textContent = `${getDomain(bookmark.url)}${bookmark.tags.length ? ` · ${bookmark.tags.join(', ')}` : ''}`;
      copy.append(title, domain);
      result.append(copy);
      const enter = document.createElement('span');
      enter.className = 'search-result-enter';
      enter.textContent = '↵';
      result.append(enter);
      result.addEventListener('mouseenter', () => {
        selectedResult = index;
        updateSelectedResult();
      });
      result.addEventListener('click', (event) => openResult(bookmark, event.metaKey || event.ctrlKey));
      searchResults.append(result);
    });
  }

  function openSearchUrl(url, newTab = false) {
    if (newTab) window.open(url, '_blank', 'noopener,noreferrer');
    else {
      closeSearch();
      window.location.assign(url);
    }
  }

  function openGoogleSearch(query, newTab = false) {
    openSearchUrl(`https://www.google.com/search?q=${encodeURIComponent(query)}`, newTab);
  }

  function openWebsite(url, newTab = false) {
    openSearchUrl(url, newTab);
  }

  function updateSelectedResult() {
    searchResults.querySelectorAll('.search-result').forEach((element, index) => element.classList.toggle('selected', index === selectedResult));
  }

  async function openResult(bookmark, newTab) {
    if (newTab) {
      window.open(bookmark.url, '_blank', 'noopener,noreferrer');
      recordClick(bookmark).catch((error) => toast(`Couldn’t update click count: ${error.message}`, 'error'));
      return;
    }
    closeSearch();
    try { await recordClick(bookmark); }
    catch (error) { toast(`Couldn’t update click count: ${error.message}`, 'error'); }
    window.location.assign(bookmark.url);
  }

  function openSearch() {
    searchBackdrop.hidden = false;
    searchInput.value = '';
    selectedResult = 0;
    renderSearchResults();
    window.requestAnimationFrame(() => searchInput.focus());
  }

  function closeSearch() {
    searchBackdrop.hidden = true;
    document.querySelector('#open-search').focus();
  }

  document.querySelector('#open-search').addEventListener('click', openSearch);
  document.querySelector('#open-search-mobile').addEventListener('click', openSearch);
  searchInput.addEventListener('input', () => { selectedResult = 0; renderSearchResults(); });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectedResult = Math.min(selectedResult + 1, Math.max(currentResults.length - 1, 0));
      updateSelectedResult();
      searchResults.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectedResult = Math.max(selectedResult - 1, 0);
      updateSelectedResult();
      searchResults.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && currentSearchAction) {
      event.preventDefault();
      currentSearchAction(event.metaKey || event.ctrlKey);
    } else if (event.key === 'Enter' && currentResults[selectedResult]) {
      event.preventDefault();
      openResult(currentResults[selectedResult], event.metaKey || event.ctrlKey);
    } else if (event.key === 'Escape') closeSearch();
  });
  searchBackdrop.addEventListener('click', (event) => { if (event.target === searchBackdrop) closeSearch(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!editBackdrop.hidden) closeEditDialog();
      if (!cardMenu.hidden) closeCardMenu();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      if (searchBackdrop.hidden) openSearch();
      else searchInput.focus();
    }
    if (event.key === 'Escape' && !searchBackdrop.hidden) closeSearch();
  });

  window.addEventListener('DOMContentLoaded', async () => {
    openSearch();
    try {
      bookmarks = await BookmarkStore.all();
      renderBookmarks();
    } catch (error) {
      renderBookmarks();
      toast(`Couldn’t load local bookmarks: ${error.message}`, 'error');
    }
    renderSearchResults();
  });
})();
