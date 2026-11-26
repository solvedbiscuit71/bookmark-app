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
  const groupMenu = document.querySelector('#group-menu');
  const groupPickerSearch = document.querySelector('#group-picker-search');
  const groupGrid = document.querySelector('#group-grid');
  const groupCount = document.querySelector('#group-count');
  const groupsEmpty = document.querySelector('#groups-empty');
  const groupBackdrop = document.querySelector('#group-backdrop');
  const groupForm = document.querySelector('#group-form');
  const groupNameInput = document.querySelector('#group-name');
  const groupPicker = document.querySelector('#group-bookmark-picker');
  let bookmarks = [];
  let groups = [];
  let editingGroupId = null;
  let groupSelection = new Set();
  let historyItems = [];
  let selectedResult = 0;
  let menuBookmark = null;
  let menuGroup = null;
  let editingBookmarkId = null;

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

  function positionMenu(menu, event) {
    menu.hidden = false;
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(event.clientX, window.innerWidth - rect.width - 8)}px`;
    menu.style.top = `${Math.min(event.clientY, window.innerHeight - rect.height - 8)}px`;
  }

  function closeCardMenu() {
    cardMenu.hidden = true;
    menuBookmark = null;
  }

  function closeGroupMenu() {
    groupMenu.hidden = true;
    menuGroup = null;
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
        closeGroupMenu();
        menuBookmark = bookmark;
        positionMenu(cardMenu, event);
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
    renderGroupPicker();
    renderGroups();
  }

  function renderGroupPicker(selectedIds = [...groupSelection]) {
    groupSelection = new Set(selectedIds);
    groupPicker.replaceChildren();
    const filter = groupPickerSearch.value.trim().toLowerCase();
    if (!bookmarks.length) {
      const empty = document.createElement('p');
      empty.className = 'picker-empty';
      empty.textContent = 'Add bookmarks to your library before creating a group.';
      groupPicker.append(empty);
      return;
    }
    const filteredBookmarks = bookmarks.filter((bookmark) => `${bookmark.title} ${getDomain(bookmark.url)} ${bookmark.tags.join(' ')}`.toLowerCase().includes(filter));
    filteredBookmarks.forEach((bookmark) => {
      const label = document.createElement('label');
      label.className = 'group-bookmark-option';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'bookmarkIds';
      checkbox.value = bookmark.id;
      checkbox.checked = groupSelection.has(bookmark.id);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) groupSelection.add(bookmark.id);
        else groupSelection.delete(bookmark.id);
      });
      const copy = document.createElement('span');
      copy.className = 'group-bookmark-copy';
      const title = document.createElement('span');
      title.className = 'group-bookmark-title';
      title.textContent = bookmark.title;
      const domain = document.createElement('span');
      domain.className = 'group-bookmark-domain';
      domain.textContent = getDomain(bookmark.url);
      copy.append(title, domain);
      label.append(checkbox, copy);
      groupPicker.append(label);
    });
    if (!filteredBookmarks.length) {
      const empty = document.createElement('p');
      empty.className = 'picker-empty';
      empty.textContent = 'No bookmarks match this filter.';
      groupPicker.append(empty);
    }
  }

  function renderGroups() {
    groupGrid.replaceChildren();
    groups.forEach((group) => {
      const items = (group.bookmarkIds || []).map((id) => bookmarks.find((bookmark) => bookmark.id === id)).filter(Boolean);
      const card = document.createElement('article');
      card.className = 'group-card';
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Open all links in ${group.name} in new tabs`);
      card.addEventListener('click', (event) => {
        if (!event.target.closest('button')) openGroupLinks(group);
      });
      card.addEventListener('keydown', (event) => {
        if (event.target === card && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          openGroupLinks(group);
        }
      });
      const header = document.createElement('div');
      header.className = 'group-card-heading';
      const copy = document.createElement('div');
      copy.className = 'group-card-copy';
      const title = document.createElement('h3');
      title.textContent = group.name;
      const detail = document.createElement('p');
      detail.textContent = `${items.length} link${items.length === 1 ? '' : 's'}`;
      copy.append(title, detail);
      const icon = document.createElement('span');
      icon.className = 'group-card-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = (group.name.trim()[0] || '↗').toUpperCase();
      header.prepend(icon);
      header.append(copy);
      const links = document.createElement('p');
      links.className = 'group-card-links';
      links.textContent = items.map((bookmark) => bookmark.title).join(' · ') || 'No saved links';
      card.append(header, links);
      card.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        closeCardMenu();
        menuGroup = group;
        positionMenu(groupMenu, event);
        groupMenu.querySelector('[data-action="edit"]').focus();
      });
      groupGrid.append(card);
    });
    groupCount.textContent = String(groups.length);
    groupsEmpty.hidden = groups.length > 0;
  }

  function openGroupDialog(group = null) {
    editingGroupId = group?.id || null;
    document.querySelector('#group-dialog-title').textContent = group ? 'Edit link group' : 'New link group';
    groupForm.querySelector('[type="submit"]').textContent = group ? 'Save changes' : 'Save group';
    groupNameInput.value = group?.name || '';
    groupPickerSearch.value = '';
    renderGroupPicker(group?.bookmarkIds || []);
    groupBackdrop.hidden = false;
    groupNameInput.focus();
  }

  function closeGroupDialog() {
    groupBackdrop.hidden = true;
    editingGroupId = null;
    groupSelection.clear();
    groupPickerSearch.value = '';
    groupForm.reset();
  }

  function getDomain(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'file:' ? `Local file · ${parsed.pathname.split('/').filter(Boolean).pop() || 'file'}` : parsed.hostname.replace(/^www\./, '');
    } catch { return value; }
  }

  groupMenu.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    const group = menuGroup;
    if (!action || !group) return;
    closeGroupMenu();
    if (action === 'edit') openGroupDialog(group);
    else if (action === 'delete') {
      if (!window.confirm(`Delete the group “${group.name}”? The bookmarks themselves will stay in your library.`)) return;
      try {
        await BookmarkStore.removeGroup(group.id);
        groups = groups.filter((item) => item.id !== group.id);
        renderGroups();
        toast('Group deleted.');
      } catch (error) { toast(`Couldn’t delete group: ${error.message}`, 'error'); }
    }
  });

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
    if (!groupMenu.hidden && !groupMenu.contains(event.target)) closeGroupMenu();
  });
  window.addEventListener('resize', () => { closeCardMenu(); closeGroupMenu(); });
  window.addEventListener('scroll', () => { closeCardMenu(); closeGroupMenu(); }, true);

  groupPickerSearch.addEventListener('input', () => renderGroupPicker());
  document.querySelector('#create-group').addEventListener('click', () => openGroupDialog());
  document.querySelector('#close-group').addEventListener('click', closeGroupDialog);
  document.querySelector('#cancel-group').addEventListener('click', closeGroupDialog);
  groupBackdrop.addEventListener('click', (event) => {
    if (event.target === groupBackdrop) closeGroupDialog();
  });
  groupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const bookmarkIds = [...groupSelection];
    if (!bookmarkIds.length) { toast('Choose at least one bookmark for the group.', 'error'); return; }
    const existing = groups.find((group) => group.id === editingGroupId);
    const group = {
      id: editingGroupId || crypto.randomUUID(),
      name: groupNameInput.value.trim().slice(0, 80),
      bookmarkIds,
      createdAt: existing?.createdAt || Date.now()
    };
    const saveButton = groupForm.querySelector('[type="submit"]');
    saveButton.disabled = true;
    try {
      await BookmarkStore.putGroup(group);
      groups = existing ? groups.map((item) => item.id === group.id ? group : item) : [...groups, group];
      renderGroups();
      closeGroupDialog();
      toast(existing ? 'Group updated.' : 'Group created.');
    } catch (error) { toast(`Couldn’t save group: ${error.message}`, 'error'); }
    finally { saveButton.disabled = false; }
  });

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
    const prefixedQuery = rawQuery.startsWith('?') ? googleQuery : rawQuery.startsWith('/') ? websiteQuery : rawQuery;
    const query = rawQuery.toLowerCase();
    const bookmarkResults = bookmarks
      .map((bookmark) => ({ bookmark, priority: query ? searchPriority(bookmark, query) : 0 }))
      .filter(({ priority }) => priority >= 0)
      .sort((a, b) => a.priority - b.priority || (Number(b.bookmark.clickCount) || 0) - (Number(a.bookmark.clickCount) || 0) || b.bookmark.createdAt - a.bookmark.createdAt)
      .slice(0, 30)
      .map(({ bookmark }) => bookmark);
    const matchingHistory = historyItems
      .filter((entry) => {
        if (!rawQuery.startsWith('?') && !rawQuery.startsWith('/')) return false;
        if (rawQuery.startsWith('?') && entry.kind !== 'search') return false;
        if (rawQuery.startsWith('/') && entry.kind !== 'website') return false;
        return !prefixedQuery || entry.value.toLowerCase().includes(prefixedQuery.toLowerCase());
      })
      .sort((a, b) => b.visitedAt - a.visitedAt)
      .slice(0, 10);

    searchResults.replaceChildren();
    currentSearchItems = [];

    if (rawQuery.startsWith('?') && googleQuery) {
      currentSearchItems.push({ type: 'action', item: { kind: 'search', value: googleQuery } });
      currentSearchItems.push(...matchingHistory.map((item) => ({ type: 'history', item })));
    } else if (rawQuery.startsWith('/') && websiteQuery) {
      const directUrl = domainUrl(websiteQuery);
      if (directUrl) currentSearchItems.push({ type: 'action', item: { kind: 'website', value: directUrl } });
      currentSearchItems.push(...matchingHistory.map((item) => ({ type: 'history', item })));
      if (!directUrl && !currentSearchItems.length) {
        const empty = document.createElement('div');
        empty.className = 'no-results';
        empty.textContent = `Couldn’t open “${websiteQuery}” as a website.`;
        searchResults.append(empty);
        return;
      }
    } else {
      const queryText = rawQuery.toLowerCase();
      const matchingGroups = groups.filter((group) => {
        const memberText = (group.bookmarkIds || [])
          .map((id) => bookmarks.find((bookmark) => bookmark.id === id))
          .filter(Boolean)
          .map((bookmark) => `${bookmark.title} ${getDomain(bookmark.url)} ${bookmark.tags.join(' ')}`)
          .join(' ');
        return `${group.name} ${memberText}`.toLowerCase().includes(queryText);
      });
      const bookmarkItems = bookmarkResults.map((bookmark) => ({ type: 'bookmark', item: bookmark }));
      const groupItems = matchingGroups.map((group) => ({ type: 'group', item: group }));
      const historyResults = matchingHistory.map((item) => ({ type: 'history', item }));
      currentSearchItems = rawQuery
        ? [...bookmarkItems, ...groupItems, ...historyResults]
        : [...historyResults, ...bookmarkItems, ...groupItems];
    }

    selectedResult = Math.min(selectedResult, Math.max(currentSearchItems.length - 1, 0));
    if (!currentSearchItems.length) {
      const empty = document.createElement('div');
      empty.className = 'no-results';
      empty.textContent = rawQuery ? 'No bookmarks, groups, or history match that search.' : 'Add a bookmark or group, or use / or ? to build your history.';
      searchResults.append(empty);
      return;
    }

    currentSearchItems.forEach(({ type, item }, index) => {
      const result = document.createElement('button');
      result.type = 'button';
      result.className = `${type === 'action' ? 'search-action' : 'search-result'}${type === 'group' ? ' search-group-result' : ''}${type === 'history' ? ' search-history-result' : ''}${index === selectedResult ? ' selected' : ''}`;
      const icon = document.createElement('span');
      icon.className = type === 'group' ? 'search-group-icon' : type === 'action' ? 'search-action-icon' : 'search-result-icon';
      icon.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('span');
      copy.className = 'search-result-copy';
      const title = document.createElement('span');
      title.className = 'search-result-title';
      const domain = document.createElement('span');
      domain.className = 'search-result-domain';
      const enter = document.createElement('span');
      enter.className = 'search-result-enter';

      if (type === 'action') {
        const isSearch = item.kind === 'search';
        icon.textContent = isSearch ? 'G' : '↗';
        title.textContent = isSearch ? 'Search Google for ' : 'Open website';
        if (isSearch) {
          const strong = document.createElement('strong');
          strong.textContent = item.value;
          title.append(strong);
        }
        domain.textContent = isSearch ? 'Opens Google in this tab' : item.value;
        enter.textContent = '↵';
      } else if (type === 'history') {
        icon.textContent = item.kind === 'search' ? 'G' : '↗';
        title.textContent = item.value;
        domain.textContent = item.kind === 'search' ? 'Recent Google search' : `Recently opened · ${getDomain(item.value)}`;
        enter.textContent = '↵';
      } else {
        icon.textContent = (type === 'group' ? item.name : item.title).trim()[0]?.toUpperCase() || '↗';
        title.textContent = item.title || item.name;
        if (type === 'group') {
          const linkCount = (item.bookmarkIds || []).filter((id) => bookmarks.some((bookmark) => bookmark.id === id)).length;
          domain.textContent = `Link group · ${linkCount} link${linkCount === 1 ? '' : 's'} · opens all in new tabs`;
        } else {
          domain.textContent = `${getDomain(item.url)}${item.tags.length ? ` · ${item.tags.join(', ')}` : ''}`;
        }
        enter.textContent = type === 'group' ? '↗' : '↵';
      }

      copy.append(title, domain);
      result.append(icon, copy, enter);
      result.addEventListener('mouseenter', () => {
        selectedResult = index;
        updateSelectedResult();
      });
      result.addEventListener('click', (event) => activateSearchItem(type, item, event.metaKey || event.ctrlKey));
      if (type === 'bookmark' || type === 'group') {
        result.addEventListener('contextmenu', (event) => {
          event.preventDefault();
          closeCardMenu();
          closeGroupMenu();
          if (type === 'group') {
            menuGroup = item;
            positionMenu(groupMenu, event);
            groupMenu.querySelector('[data-action="edit"]').focus();
          } else {
            menuBookmark = item;
            positionMenu(cardMenu, event);
            cardMenu.querySelector('[data-action="edit"]').focus();
          }
        });
      }
      searchResults.append(result);
    });
  }

  function activateSearchItem(type, item, newTab = false) {
    if (type === 'action') {
      if (item.kind === 'search') openGoogleSearch(item.value, newTab);
      else openWebsite(item.value, newTab);
    } else if (type === 'history') {
      if (item.kind === 'search') openGoogleSearch(item.value, newTab);
      else openWebsite(item.value, newTab);
    } else if (type === 'group') openGroupLinks(item);
    else openResult(item, newTab);
  }


  function openGroupLinks(group, closeCurrentTab = false) {
    const items = (group.bookmarkIds || []).map((id) => bookmarks.find((bookmark) => bookmark.id === id)).filter(Boolean);
    if (!items.length) {
      toast('This group has no saved bookmarks.', 'error');
      return;
    }

    const openedTabs = items.map((bookmark) => {
      const tab = window.open('about:blank', '_blank');
      if (tab) {
        tab.location.href = bookmark.url;
        tab.opener = null;
        recordClick(bookmark).catch((error) => toast(`Couldn’t update click count: ${error.message}`, 'error'));
      }
      return tab;
    });
    const opened = openedTabs.filter(Boolean).length;

    if (opened === items.length) {
      if (closeCurrentTab) window.close();
    } else {
      toast(`Opened ${opened} of ${items.length} links. Your browser blocked some tabs; allow multiple pop-ups for this page.`, 'error');
    }
  }

  async function recordHistory(kind, value) {
    const normalizedValue = kind === 'search' ? value.trim() : value;
    const id = `${kind}:${normalizedValue.toLowerCase()}`;
    const entry = { id, kind, value: normalizedValue, visitedAt: Date.now() };
    await BookmarkStore.putHistory(entry);
    historyItems = [entry, ...historyItems.filter((item) => item.id !== id)]
      .sort((a, b) => b.visitedAt - a.visitedAt)
      .slice(0, 30);
    renderSearchResults();
  }

  async function openSearchUrl(url, newTab = false, historyKind, historyValue) {
    if (newTab) {
      window.open(url, '_blank', 'noopener,noreferrer');
      recordHistory(historyKind, historyValue).catch((error) => toast(`Couldn’t save search history: ${error.message}`, 'error'));
    } else {
      closeSearch();
      try { await recordHistory(historyKind, historyValue); }
      catch (error) { toast(`Couldn’t save search history: ${error.message}`, 'error'); }
      window.location.assign(url);
    }
  }

  function openGoogleSearch(query, newTab = false) {
    openSearchUrl(`https://www.google.com/search?q=${encodeURIComponent(query)}`, newTab, 'search', query);
  }

  function openWebsite(url, newTab = false) {
    openSearchUrl(url, newTab, 'website', url);
  }

  function updateSelectedResult() {
    searchResults.querySelectorAll('.search-result, .search-action').forEach((element, index) => element.classList.toggle('selected', index === selectedResult));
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
      selectedResult = Math.min(selectedResult + 1, Math.max(currentSearchItems.length - 1, 0));
      updateSelectedResult();
      searchResults.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectedResult = Math.max(selectedResult - 1, 0);
      updateSelectedResult();
      searchResults.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && currentSearchItems[selectedResult]) {
      event.preventDefault();
      const selected = currentSearchItems[selectedResult];
      activateSearchItem(selected.type, selected.item, event.metaKey || event.ctrlKey);
    } else if (event.key === 'Escape') closeSearch();
  });

  searchBackdrop.addEventListener('click', (event) => { if (event.target === searchBackdrop) closeSearch(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!editBackdrop.hidden) closeEditDialog();
      if (!groupBackdrop.hidden) closeGroupDialog();
      if (!cardMenu.hidden) closeCardMenu();
      if (!groupMenu.hidden) closeGroupMenu();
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
      [bookmarks, groups] = await Promise.all([BookmarkStore.all(), BookmarkStore.allGroups()]);
      renderBookmarks();
    } catch (error) {
      renderBookmarks();
      renderGroups();
      toast(`Couldn’t load local bookmarks: ${error.message}`, 'error');
    }
    try { historyItems = await BookmarkStore.allHistory(); }
    catch (error) { toast(`Couldn’t load search history: ${error.message}`, 'error'); }
    renderSearchResults();
  });
})();
