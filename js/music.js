const musicLibrary = (() => {
  const cards = $('musicCards');
  const status = $('musicStatus');
  const activeStatus = $('musicActive');
  const edit = $('musicEdit');
  const form = $('musicAdd');
  const slot = $('musicNavSlot');
  const nav = slot.closest('nav');
  const entries = new Map();
  const embedPattern = /^https:\/\/music\.yandex\.(ru|com|kz)\/iframe\/#?(playlists?|album|track)\/[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*\/?$/;

  let collection, unsubscribe, active, dragged, dropTarget;
  let order = [];
  let view = '';
  let ready = false;
  let editing = false;
  let saving = false;
  let session = 0;

  function validUrl(url) {
    return typeof url === 'string' && url.length <= 1024
      && url === url.trim() && embedPattern.test(url);
  }

  function extractUrl(html) {
    // Template content is inert. Only its iframe's src can leave the template.
    const template = document.createElement('template');
    template.innerHTML = html;
    const frames = template.content.querySelectorAll('iframe');
    if (frames.length !== 1) return '';
    const url = frames[0].getAttribute('src')?.trim();
    return validUrl(url) ? url : '';
  }

  function makeFrame(entry) {
    const frame = document.createElement('iframe');
    frame.className = 'music-frame';
    frame.title = entry.heading.textContent;
    frame.allow = 'autoplay; encrypted-media';
    frame.src = entry.url;
    if (entry.frame) entry.frame.replaceWith(frame);
    else entry.card.append(frame);
    entry.frame = frame;
  }

  function positionPinnedFrame() {
    if (slot.hidden) return;
    const rect = slot.getBoundingClientRect();
    cards.style.setProperty('--music-player-x', rect.left + 'px');
    cards.style.setProperty('--music-player-y', rect.top + 'px');
    document.body.style.setProperty('--music-nav-height', nav.offsetHeight + 'px');
  }

  function updateActive() {
    activeStatus.hidden = !active;
    activeStatus.textContent = active ? 'Последний выбранный плеер: ' + active.heading.textContent : '';
    slot.hidden = !(active && view !== 'music' && isGM());
    document.body.classList.toggle('music-player-pinned', !slot.hidden);
    positionPinnedFrame();
  }

  function detect() {
    if (view !== 'music') return;
    const frame = document.activeElement;
    if (frame?.tagName !== 'IFRAME' || !cards.contains(frame)) return;
    const entry = entries.get(frame.closest('.music-card')?.dataset.id);
    if (!entry || entry === active) return;
    const previous = active;
    active = entry;
    entry.card.classList.add('active');
    if (previous) {
      previous.card.classList.remove('active');
      makeFrame(previous);
    }
    updateActive();
  }

  function updateControls() {
    edit.disabled = !ready || saving;
    edit.textContent = editing ? 'Завершить редактирование' : 'Редактировать';
    edit.setAttribute('aria-pressed', String(editing));
    form.hidden = !editing;
    for (const control of form.elements) control.disabled = saving;
    $('musicEmpty').hidden = !ready || order.length !== 0;
    order.forEach((id, index) => {
      const { tools, drag, up, down, rename, remove } = entries.get(id);
      tools.hidden = !editing;
      drag.draggable = editing && !saving;
      up.disabled = saving || index === 0;
      down.disabled = saving || index === order.length - 1;
      rename.disabled = remove.disabled = saving;
    });
  }

  function clearDrag() {
    cards.classList.remove('music-dragging');
    dragged = null;
    dropTarget?.classList.remove('music-drop-target');
    dropTarget = null;
  }

  function canEdit() {
    return view === 'music' && editing && ready && !saving && isGM();
  }

  async function save(write) {
    if (!canEdit()) return false;
    const currentSession = session;
    saving = true;
    status.textContent = 'Сохранение…';
    clearDrag();
    updateControls();
    try {
      await write();
      if (session !== currentSession) return false;
      status.textContent = 'Сохранено.';
      return true;
    } catch (error) {
      if (session === currentSession) status.textContent = 'Не удалось сохранить библиотеку: ' + error.message;
      return false;
    } finally {
      if (session === currentSession) {
        saving = false;
        updateControls();
      }
    }
  }

  function changeOrder(change) {
    const currentSession = session;
    const library = collection.doc('library');
    return fdb.runTransaction(async transaction => {
      const snapshot = await transaction.get(library);
      if (session !== currentSession || !isGM()) throw new Error('Сессия завершена.');
      const ids = snapshot.exists ? snapshot.data().order : [];
      const result = change(ids, transaction);
      if (result !== ids) transaction.set(library, { order: result });
    });
  }

  function move(id, targetId, after) {
    if (!targetId || id === targetId || !canEdit()) return;
    save(() => changeOrder(ids => {
      if (!ids.includes(id) || !ids.includes(targetId)) return ids;
      const next = ids.filter(other => other !== id);
      next.splice(next.indexOf(targetId) + Number(after), 0, id);
      return next;
    }));
  }

  function moveBy(id, direction) {
    move(id, order[order.indexOf(id) + direction], direction > 0);
  }

  function makeEntry(id, data) {
    const card = document.createElement('article');
    card.className = 'music-card';
    card.dataset.id = id;
    const heading = document.createElement('h2');
    heading.textContent = data.title;
    const tools = document.createElement('div');
    tools.className = 'music-card-tools bar';
    tools.hidden = true;

    function button(text, action, label) {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'small';
      element.textContent = text;
      if (label) element.setAttribute('aria-label', label);
      element.onclick = action;
      tools.append(element);
      return element;
    }

    const drag = document.createElement('span');
    drag.className = 'music-drag';
    drag.textContent = '⠿';
    drag.title = 'Перетащить карточку';
    drag.setAttribute('aria-hidden', 'true');
    drag.addEventListener('dragstart', event => {
      if (!canEdit()) {
        event.preventDefault();
        return;
      }
      dragged = id;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
      cards.classList.add('music-dragging');
    });
    drag.addEventListener('dragend', clearDrag);
    tools.append(drag);
    const up = button('↑', () => moveBy(id, -1), 'Переместить раньше');
    const down = button('↓', () => moveBy(id, 1), 'Переместить позже');
    const rename = button('Переименовать', () => {
      if (!canEdit()) return;
      const title = prompt('Название плейлиста', heading.textContent)?.trim();
      if (!title || title === heading.textContent) return;
      if (title.length > 120) {
        status.textContent = 'Название должно содержать не более 120 символов.';
        return;
      }
      save(() => collection.doc(id).update({ title }));
    });
    const remove = button('Удалить', () => {
      if (!canEdit() || !confirm('Удалить плейлист «' + heading.textContent + '»?')) return;
      const ref = collection.doc(id);
      save(() => changeOrder((ids, transaction) => {
        transaction.delete(ref);
        return ids.filter(other => other !== id);
      }));
    });

    card.append(heading, tools);
    const entry = { card, heading, tools, drag, up, down, rename, remove, url: data.url };
    makeFrame(entry);
    return entry;
  }

  let destination;
  function playlists(snapshot) {
    const data = new Map(snapshot.docs.map(doc => [doc.id, doc.data()]));
    const savedOrder = data.get('library')?.order;
    return [...new Set(Array.isArray(savedOrder) ? savedOrder : [])].flatMap(id => {
      const playlist = data.get(id);
      return id !== 'library' && typeof playlist?.title === 'string' && validUrl(playlist.url) ? [[id, playlist]] : [];
    });
  }

  function showDestination() {
    if (view !== 'music' || !destination) return;
    entries.get(destination)?.card.scrollIntoView({ block: 'center' });
    destination = null;
  }

  function render(snapshot) {
    const data = new Map(playlists(snapshot));
    order = Array.from(data.keys());

    const visible = new Set(order);
    for (const [id, entry] of entries) {
      if (visible.has(id)) continue;
      if (entry === active) active = null;
      entry.card.remove();
      entries.delete(id);
    }

    let next = null;
    for (const id of order.slice().reverse()) {
      const playlist = data.get(id);
      let entry = entries.get(id);
      if (!entry) {
        entry = makeEntry(id, playlist);
        entries.set(id, entry);
      }
      entry.heading.textContent = playlist.title;
      entry.frame.title = playlist.title;
      if (entry.url !== playlist.url) {
        entry.url = playlist.url;
        if (entry === active) {
          entry.card.classList.remove('active');
          active = null;
        }
        makeFrame(entry);
      }
      // Moving a connected iframe with insertBefore reloads it. Reorder around the active card.
      if (entry !== active && (entry.card.parentElement !== cards || entry.card.nextSibling !== next)) {
        cards.insertBefore(entry.card, next);
      }
      next = entry.card;
    }

    if (!ready) status.textContent = '';
    ready = true;
    updateActive();
    updateControls();
    showDestination();
  }

  function route(nextView, id) {
    view = nextView;
    destination = id;
    if (ready) showDestination();
    updateActive();
    if (view !== 'music' || unsubscribe || !fdb || !isGM()) return;
    const currentSession = session;
    collection = fdb.collection('music');
    status.textContent = 'Загрузка библиотеки…';
    unsubscribe = collection.onSnapshot(snapshot => {
      if (session === currentSession) render(snapshot);
    }, error => {
      if (session !== currentSession) return;
      reset();
      status.textContent = 'Не удалось загрузить библиотеку: ' + error.message;
    });
  }

  function reset() {
    session++;
    unsubscribe?.();
    unsubscribe = collection = active = null;
    order = [];
    ready = editing = saving = false;
    clearDrag();
    entries.clear();
    cards.replaceChildren();
    form.reset();
    status.textContent = '';
    updateActive();
    updateControls();
  }

  edit.onclick = () => {
    if (!ready || saving || !isGM()) return;
    editing = !editing;
    clearDrag();
    updateControls();
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!canEdit()) return;
    const title = form.elements.title.value.trim();
    const url = extractUrl(form.elements.embed.value);
    if (!title || title.length > 120 || !url) {
      status.textContent = 'Укажите название и вставьте HTML-код с одним iframe Яндекс Музыки.';
      return;
    }
    const ref = collection.doc();
    const saved = await save(() => changeOrder((ids, transaction) => {
      transaction.set(ref, { title, url });
      return [...ids, ref.id];
    }));
    if (saved) form.reset();
  });

  cards.addEventListener('dragover', event => {
    const target = event.target.closest('.music-card');
    if (!dragged || !target || target.dataset.id === dragged) return;
    event.preventDefault();
    if (dropTarget === target) return;
    dropTarget?.classList.remove('music-drop-target');
    dropTarget = target;
    dropTarget.classList.add('music-drop-target');
  });

  cards.addEventListener('drop', event => {
    if (!dragged) return;
    event.preventDefault();
    const target = event.target.closest('.music-card')?.dataset.id;
    move(dragged, target, order.indexOf(dragged) < order.indexOf(target));
    clearDrag();
  });

  window.addEventListener('blur', () => setTimeout(detect, 50));
  setInterval(detect, 150);
  window.addEventListener('resize', positionPinnedFrame);
  new ResizeObserver(positionPinnedFrame).observe(nav);

  return { route, reset, playlists };
})();
