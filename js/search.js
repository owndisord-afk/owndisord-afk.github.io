const campaignSearch = (() => {
  const button = $('campaignSearchOpen');
  const dialog = $('campaignSearch');
  const input = $('campaignSearchInput');
  const status = $('campaignSearchStatus');
  const results = $('campaignSearchResults');
  const limit = 40;
  let generation = 0, started = false, pending = 0, entries = [], failed = [];

  const allowed = () => authReady && isGM();
  const clean = value => typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  const key = value => value.toLowerCase().replace(/ё/g, 'е');
  const href = (section, ...parts) => '#' + [section, ...parts.map(encodeURIComponent)].join('/');
  function entry(title, type, url, body = '') {
    title = clean(title);
    body = clean(body);
    return { title, type, url, body, titleKey: key(title), bodyKey: key(body) };
  }

  function textFromArticle(html) {
    const template = document.createElement('template');
    template.innerHTML = articleSafe(html);
    template.content.querySelectorAll('br,p,div,li,td,th,blockquote,h1,h2,h3,h4,h5,h6').forEach(element => {
      element.after(document.createTextNode(' '));
    });
    return template.content.textContent;
  }

  function sheet(n, section, type) {
    const actions = [n.abilities, n.attacks, n.lactions].flatMap(list => Array.isArray(list) ? list : []);
    const spells = Object.values(n.spells || {}).flatMap(value => Array.isArray(value) ? value.flatMap(spell => [spell?.name, spell?.url]) : [value]);
    const body = [n.initiativeName, n.desc, ...spells,
      ...[n.skills, n.imm, n.res, n.vul, n.lang].flatMap(list => Array.isArray(list) ? list : []),
      ...actions.flatMap(action => [action?.name, action?.text, action?.note])];
    return entry(n.name || 'Без имени', type, href(section, n.id), body.filter(text => typeof text === 'string').join(' · '));
  }

  function canvasEntries(canvas) {
    const title = canvas.title || 'Без названия';
    const cards = (Array.isArray(canvas.nodes) ? canvas.nodes : []).flatMap(node => {
      const body = clean(node?.text || node?.label);
      if (!body || !node.id) return [];
      const heading = clean(String(node.text || node.label).split('\n').find(line => line.trim()) || '').replace(/^#+\s+/, '');
      const label = heading.length > 100 ? heading.slice(0, 100) + '…' : heading;
      return [entry(label, 'MindMap · ' + title, href('mindmap', canvas.id, node.id), body)];
    });
    return [entry(title, 'MindMap', href('mindmap', canvas.id)), ...cards];
  }

  function localEntries() {
    const sections = Array.from($('navMenu').querySelectorAll('a[data-n]'))
      .filter(link => link.dataset.n !== 'mindmap' || !mobileNavigation.matches)
      .map(link => entry(link.textContent, 'Раздел', link.hash));
    const places = campaignCities.flatMap(city => [
      entry(city.name, 'Карты', href('cities', city.id)),
      ...city.items.map(item => {
        const [, name, note] = item.txt.match(/^([^(]*)(.*)$/);
        return entry(name, 'Карты · ' + city.name, href('cities', item.id), note);
      })
    ]);
    return [...sections, ...places,
      ...S.creatures.filter(creature => creature.active).map(creature => entry(creature.name, 'Текущий бой', '#tracker'))];
  }

  function render() {
    const query = key(clean(input.value));
    results.replaceChildren();
    if (!query) {
      status.textContent = 'Введите название или фразу.';
      return;
    }
    const words = query.split(' ');
    const matches = entries.flatMap(item => {
      if (!words.every(word => item.titleKey.includes(word) || item.bodyKey.includes(word))) return [];
      const score = item.titleKey === query ? 0 : item.titleKey.startsWith(query) ? 1
        : item.titleKey.includes(query) ? 2 : words.every(word => item.titleKey.includes(word)) ? 3 : 4;
      return [{ item, score }];
    });
    matches.sort((a, b) => a.score - b.score || a.item.title.localeCompare(b.item.title, 'ru'));
    const shown = matches.slice(0, limit);
    const messages = [];
    if (matches.length) messages.push(matches.length > limit ? 'Показано ' + limit + ' из ' + matches.length : 'Найдено: ' + matches.length);
    if (pending) messages.push('Загрузка…');
    if (!matches.length && !pending) messages.push('Ничего не найдено.');
    if (failed.length) messages.push('Не удалось загрузить: ' + failed.join(', ') + '.');
    status.textContent = messages.join(' · ');

    for (const { item } of shown) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      const title = document.createElement('strong');
      const type = document.createElement('small');
      link.href = item.url;
      title.textContent = item.title;
      type.textContent = item.type;
      link.append(title, type);
      if (item.body) {
        const phrase = item.bodyKey.indexOf(query);
        const word = words.find(value => item.bodyKey.includes(value));
        const match = phrase >= 0 ? phrase : word ? item.bodyKey.indexOf(word) : 0;
        const start = Math.max(0, match - 48);
        const preview = document.createElement('span');
        preview.textContent = (start ? '…' : '') + item.body.slice(start, start + 170) + (item.body.length > start + 170 ? '…' : '');
        link.append(preview);
      }
      row.append(link);
      results.append(row);
    }
  }

  function load() {
    if (started) return;
    started = true;
    entries = localEntries();
    const revision = generation;
    const read = async (name, getEntries) => {
      try {
        const loaded = await getEntries();
        if (revision === generation && allowed()) entries = entries.concat(loaded);
      } catch {
        if (revision === generation && allowed()) failed.push(name);
      } finally {
        if (revision === generation && allowed()) {
          pending--;
          render();
        }
      }
    };
    const collection = async name => docs(await fdb.collection(name).get());
    const sources = [
      ['NPC', async () => (NPCS || await collection('npcs')).map(n => sheet(n, 'npc', 'NPC'))],
      ['Персонажи', async () => (PCS || await collection('pcs')).map(n => sheet(n, 'pcs', 'Персонажи'))],
      ['Лор', async () => (await collection('lore')).filter(doc => Object.hasOwn(NAMES, doc.id))
        .map(doc => entry(NAMES[doc.id], 'Лор', '#wiki-' + doc.id, doc.text))],
      ['Статьи', async () => (await collection('articles'))
        .map(doc => entry(doc.title || 'Без названия', 'Статьи', href('articles', doc.id), textFromArticle(doc.html)))],
      ['Календарь', async () => {
        const snapshot = await fdb.collection('calendar').doc('state').get();
        const data = snapshot.data() || {};
        return Object.entries(data.notes || {}).flatMap(([day, note]) => {
          if (!/^\d{1,7}$/.test(day) || !clean(note)) return [];
          const date = calImperialDate(Number(day), data.leapOverrides || {});
          return date ? [entry(calFormatImperial(date), 'Календарь', href('calendar', day), note)] : [];
        });
      }],
      ['Музыка', async () => musicLibrary.playlists(await fdb.collection('music').get())
        .map(([id, playlist]) => entry(playlist.title, 'Музыка', href('music', id)))],
      ['Статистика', async () => (await collection('combatHistory')).filter(doc => !doc.deleted && Number.isFinite(doc.startedAt))
        .map(doc => entry(historyTitle(doc), 'Журнал боёв', href('statistics', doc.id),
          historyTimeFormat.format(new Date(doc.startedAt)) + ' · ' + (doc.endedAt ? 'Завершён' : 'Не завершён')))]
    ];
    if (!mobileNavigation.matches) sources.push(['MindMap', async () => (await collection('mindmaps')).flatMap(canvasEntries)]);
    pending = sources.length;
    for (const [name, getEntries] of sources) read(name, getEntries);
  }

  function clear() {
    generation++;
    started = false;
    pending = 0;
    entries = [];
    failed = [];
    input.value = '';
    render();
  }

  button.addEventListener('click', () => {
    if (!allowed() || dialog.open) return;
    clear();
    dialog.showModal();
    input.focus();
  });
  input.addEventListener('input', () => {
    if (!allowed()) return;
    if (clean(input.value)) load();
    render();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) results.querySelector('a')?.click();
  });
  results.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (!allowed()) {
      event.preventDefault();
      return;
    }
    const samePage = link.hash === location.hash;
    dialog.close();
    if (samePage && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) route();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  });
  dialog.addEventListener('close', () => { if (!dialog.open) clear(); });
  return {
    syncRole() {
      button.hidden = !allowed();
      if (!allowed()) {
        if (dialog.open) dialog.close();
        clear();
      }
    },
    reset() {
      if (dialog.open) dialog.close();
      clear();
    }
  };
})();
