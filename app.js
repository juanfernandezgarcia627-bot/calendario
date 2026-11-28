(() => {
  'use strict';

  const STORE_KEY = 'calendario.items.v1';
  const TYPES = {
    examen:   { label: 'Examen',   color: 'var(--examen)' },
    estudiar: { label: 'Estudiar', color: 'var(--estudiar)' },
    tarea:    { label: 'Tarea',    color: 'var(--tarea)' },
    otro:     { label: 'Otro',     color: 'var(--otro)' },
  };
  const TYPE_ORDER = ['examen', 'estudiar', 'tarea', 'otro'];

  const $ = (id) => document.getElementById(id);
  const grid = $('grid');

  // ---------- Fechas ----------
  const pad = (n) => String(n).padStart(2, '0');
  const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => toKey(new Date());
  const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

  const fmtMonth = new Intl.DateTimeFormat('es-ES', { month: 'long' });
  const fmtDayLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtShort = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

  // ---------- Datos ----------
  let items = load();
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(validItem) : [];
    } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(items)); }
    catch { toast('No se pudo guardar en este dispositivo'); }
  }
  function validItem(it) {
    return it && typeof it.id === 'string' && typeof it.title === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(it.date) && TYPES[it.type];
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  const sortItems = (a, b) =>
    (a.done - b.done) ||
    ((a.time || '99:99').localeCompare(b.time || '99:99')) ||
    (TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)) ||
    a.title.localeCompare(b.title, 'es');

  const byDate = () => {
    const map = new Map();
    for (const it of items) {
      if (!map.has(it.date)) map.set(it.date, []);
      map.get(it.date).push(it);
    }
    return map;
  };

  // ---------- Estado ----------
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();
  let selected = todayKey();

  // ---------- Render calendario ----------
  function renderCalendar(direction) {
    $('monthLabel').textContent = fmtMonth.format(new Date(viewYear, viewMonth, 1));
    $('yearLabel').textContent = viewYear;

    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7; // lunes = 0
    const start = new Date(viewYear, viewMonth, 1 - offset);
    const map = byDate();
    const tKey = todayKey();

    const frag = document.createDocumentFragment();
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = toKey(d);
      const dayItems = map.get(key) || [];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.key = key;
      btn.setAttribute('role', 'gridcell');
      if (d.getMonth() !== viewMonth) btn.classList.add('out');
      if (key === tKey) btn.classList.add('today');
      if (key === selected) { btn.classList.add('selected'); btn.setAttribute('aria-selected', 'true'); }
      if (dayItems.some((x) => x.type === 'examen' && !x.done)) btn.classList.add('has-exam');

      const label = fmtDayLong.format(d) + (dayItems.length ? `, ${dayItems.length} ${dayItems.length === 1 ? 'entrada' : 'entradas'}` : '');
      btn.setAttribute('aria-label', label);

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = d.getDate();
      btn.appendChild(num);

      const dots = document.createElement('span');
      dots.className = 'dots';
      const types = [...new Set([...dayItems].sort(sortItems).map((x) => x.type))]
        .sort((a, b) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b)).slice(0, 4);
      for (const t of types) {
        const dot = document.createElement('i');
        const allDone = dayItems.filter((x) => x.type === t).every((x) => x.done);
        dot.className = `dot t-${t}${allDone ? ' done' : ''}`;
        dots.appendChild(dot);
      }
      btn.appendChild(dots);
      frag.appendChild(btn);
    }
    grid.replaceChildren(frag);

    if (direction) {
      grid.classList.remove('slide-left', 'slide-right');
      void grid.offsetWidth;
      grid.classList.add(direction > 0 ? 'slide-left' : 'slide-right');
    }
  }

  // ---------- Próximos exámenes ----------
  function renderUpcoming() {
    const tKey = todayKey();
    const exams = items
      .filter((x) => x.type === 'examen' && !x.done && x.date >= tKey)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
      .slice(0, 8);
    const box = $('upcoming');
    box.replaceChildren();
    if (!exams.length) return;

    const lab = document.createElement('span');
    lab.className = 'upcoming-label';
    lab.textContent = 'Exámenes';
    box.appendChild(lab);

    for (const ex of exams) {
      const n = daysBetween(tKey, ex.date);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'exam-chip';
      const count = document.createElement('span');
      count.className = 'count';
      if (n === 0) count.textContent = 'Hoy';
      else if (n === 1) count.textContent = 'Mañana';
      else { count.textContent = n; const s = document.createElement('small'); s.textContent = 'días'; count.appendChild(s); }
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = ex.subject || ex.title;
      const when = document.createElement('span');
      when.className = 'when';
      when.textContent = fmtShort.format(fromKey(ex.date)) + (ex.time ? ` · ${ex.time}` : '');
      b.append(count, name, when);
      b.setAttribute('aria-label', `${ex.title}, ${count.textContent} ${n > 1 ? '' : ''}`.trim());
      b.addEventListener('click', () => selectDay(ex.date, true));
      box.appendChild(b);
    }
  }

  // ---------- Panel del día ----------
  function renderDay() {
    const d = fromKey(selected);
    const tKey = todayKey();
    const diff = daysBetween(tKey, selected);
    let rel = '';
    if (diff === 0) rel = 'Hoy';
    else if (diff === 1) rel = 'Mañana';
    else if (diff === -1) rel = 'Ayer';
    else if (diff > 1) rel = `Dentro de ${diff} días`;
    else rel = `Hace ${-diff} días`;

    $('dayTitle').textContent = fmtDayLong.format(d);
    $('daySub').textContent = rel;

    const list = items.filter((x) => x.date === selected).sort(sortItems);
    const doneCount = list.filter((x) => x.done).length;
    $('progress').textContent = list.length ? `${doneCount}/${list.length}` : '';
    $('empty').hidden = list.length > 0;

    const ul = $('items');
    ul.replaceChildren();
    list.forEach((it, i) => {
      const li = document.createElement('li');
      li.className = 'item' + (it.done ? ' done' : '');
      li.style.setProperty('--i', i);
      li.style.setProperty('--c', TYPES[it.type].color);
      li.dataset.id = it.id;

      const check = document.createElement('button');
      check.type = 'button';
      check.className = 'check';
      check.setAttribute('aria-pressed', String(!!it.done));
      check.setAttribute('aria-label', (it.done ? 'Marcar como pendiente: ' : 'Marcar como hecho: ') + it.title);
      check.innerHTML = '<span class="box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>';
      check.addEventListener('click', () => toggleDone(it.id));

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'item-main';
      main.setAttribute('aria-label', `Editar ${it.title}`);
      const title = document.createElement('span');
      title.className = 'item-title';
      title.textContent = it.title;
      const meta = document.createElement('span');
      meta.className = 'item-meta';
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = TYPES[it.type].label;
      meta.appendChild(tag);
      if (it.subject) { const s = document.createElement('span'); s.textContent = it.subject; meta.appendChild(s); }
      main.append(title, meta);
      if (it.notes) { const n = document.createElement('span'); n.className = 'item-notes'; n.textContent = it.notes; main.appendChild(n); }
      main.addEventListener('click', () => openEditor(it));

      const time = document.createElement('span');
      time.className = 'item-time';
      time.textContent = it.time || '';

      li.append(check, main, time);
      ul.appendChild(li);
    });
  }

  function renderAll(direction) {
    renderCalendar(direction);
    renderUpcoming();
    renderDay();
    renderSubjects();
  }

  function renderSubjects() {
    const set = [...new Set(items.map((x) => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const dl = $('subjects');
    dl.replaceChildren(...set.map((s) => { const o = document.createElement('option'); o.value = s; return o; }));
  }

  // ---------- Acciones ----------
  function selectDay(key, jump) {
    selected = key;
    const d = fromKey(key);
    let dir = 0;
    if (jump && (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth)) {
      dir = (d.getFullYear() * 12 + d.getMonth()) > (viewYear * 12 + viewMonth) ? 1 : -1;
      viewYear = d.getFullYear();
      viewMonth = d.getMonth();
    }
    renderCalendar(dir);
    renderDay();
  }

  function shiftMonth(delta) {
    const d = new Date(viewYear, viewMonth + delta, 1);
    viewYear = d.getFullYear();
    viewMonth = d.getMonth();
    renderCalendar(delta);
  }

  function toggleDone(id) {
    const it = items.find((x) => x.id === id);
    if (!it) return;
    it.done = !it.done;
    save();
    // Actualiza en sitio para que la animación del check se vea
    const li = document.querySelector(`.item[data-id="${CSS.escape(id)}"]`);
    if (li) {
      li.classList.toggle('done', it.done);
      li.querySelector('.check').setAttribute('aria-pressed', String(it.done));
    }
    setTimeout(() => { renderCalendar(); renderUpcoming(); renderDay(); }, 260);
  }

  // ---------- Hojas (dialog) ----------
  function openSheet(dlg) {
    dlg.classList.remove('closing');
    dlg.showModal();
  }
  function closeSheet(dlg) {
    if (!dlg.open) return;
    dlg.classList.add('closing');
    setTimeout(() => { dlg.classList.remove('closing'); dlg.close(); }, 190);
  }
  for (const dlg of [$('editor'), $('menu')]) {
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeSheet(dlg); });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(dlg); });
  }

  let editingId = null;
  const form = $('form');

  function openEditor(it) {
    editingId = it ? it.id : null;
    $('editorTitle').textContent = it ? 'Editar entrada' : 'Nueva entrada';
    $('deleteBtn').hidden = !it;
    form.type.value = it ? it.type : (form.dataset.lastType || 'examen');
    $('fTitle').value = it ? it.title : '';
    $('fSubject').value = it ? (it.subject || '') : '';
    $('fDate').value = it ? it.date : selected;
    $('fTime').value = it ? (it.time || '') : '';
    $('fNotes').value = it ? (it.notes || '') : '';
    openSheet($('editor'));
    if (!it) setTimeout(() => $('fTitle').focus(), 60);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('fTitle').value.trim();
    const date = $('fDate').value;
    if (!title) { $('fTitle').focus(); return; }
    if (!date) { $('fDate').focus(); return; }
    const data = {
      type: form.type.value,
      title,
      subject: $('fSubject').value.trim(),
      date,
      time: $('fTime').value,
      notes: $('fNotes').value.trim(),
    };
    if (editingId) {
      const it = items.find((x) => x.id === editingId);
      Object.assign(it, data);
      toast('Cambios guardados');
    } else {
      items.push({ id: uid(), done: false, created: Date.now(), ...data });
      form.dataset.lastType = data.type;
      toast('Añadido');
    }
    save();
    closeSheet($('editor'));
    selectDay(date, true);
    renderUpcoming();
    renderSubjects();
  });

  $('cancelBtn').addEventListener('click', () => closeSheet($('editor')));

  $('deleteBtn').addEventListener('click', () => {
    const idx = items.findIndex((x) => x.id === editingId);
    if (idx < 0) return;
    const [removed] = items.splice(idx, 1);
    save();
    closeSheet($('editor'));
    renderAll();
    toast('Eliminado', 'Deshacer', () => { items.push(removed); save(); renderAll(); });
  });

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg, actionLabel, action) {
    const t = $('toast');
    t.replaceChildren(document.createTextNode(msg));
    if (actionLabel) {
      const b = document.createElement('button');
      b.textContent = actionLabel;
      b.addEventListener('click', () => { action(); t.classList.remove('show'); });
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), actionLabel ? 4500 : 1800);
  }

  // ---------- Navegación ----------
  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    if (cell.dataset.key === selected) { openEditor(); return; } // doble toque = añadir
    selectDay(cell.dataset.key, true);
  });
  $('prevBtn').addEventListener('click', () => shiftMonth(-1));
  $('nextBtn').addEventListener('click', () => shiftMonth(1));
  $('todayBtn').addEventListener('click', () => selectDay(todayKey(), true));
  $('addBtn').addEventListener('click', () => openEditor());

  // Deslizar para cambiar de mes
  let sx = null, sy = null;
  grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  grid.addEventListener('touchend', (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftMonth(dx < 0 ? 1 : -1);
    sx = sy = null;
  });

  // Teclado
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.target.closest('input, textarea')) return;
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (move) {
      e.preventDefault();
      const d = fromKey(selected);
      d.setDate(d.getDate() + move);
      selectDay(toKey(d), true);
      grid.querySelector('.cell.selected')?.focus();
    } else if (e.key === 'n' || e.key === '+') { e.preventDefault(); openEditor(); }
  });

  // ---------- Menú: instalar / copia ----------
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $('installBtn').hidden = false;
  });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; toast('App instalada'); });

  $('menuBtn').addEventListener('click', () => {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    $('installHint').textContent = standalone ? 'Ya estás usando la app instalada.'
      : deferredPrompt ? ''
      : ios ? 'Para instalarla en iPhone/iPad: pulsa Compartir y luego «Añadir a pantalla de inicio».'
      : 'Para instalarla: abre el menú del navegador y elige «Instalar app» o «Añadir a pantalla de inicio».';
    openSheet($('menu'));
  });
  $('closeMenu').addEventListener('click', () => closeSheet($('menu')));
  $('installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('installBtn').hidden = true;
    closeSheet($('menu'));
  });

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'calendario', version: 1, items }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `calendario-${todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Copia descargada');
  });

  $('importInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = (Array.isArray(data) ? data : data.items || []).filter(validItem);
      const ids = new Set(items.map((x) => x.id));
      let added = 0;
      for (const it of incoming) if (!ids.has(it.id)) { items.push(it); added++; }
      save();
      renderAll();
      closeSheet($('menu'));
      toast(`${added} ${added === 1 ? 'entrada importada' : 'entradas importadas'}`);
    } catch {
      toast('El archivo no es válido');
    }
  });

  // Si la app queda abierta al pasar la medianoche
  let lastToday = todayKey();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && todayKey() !== lastToday) {
      lastToday = todayKey();
      renderAll();
    }
  });

  // ---------- Inicio ----------
  renderAll();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
