'use strict';
// ===================== ДАННЫЕ =====================
// BASE — препараты из data.js (без изменений). X — препараты, добавленные пользователем (хранятся в браузере).
const LS = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const BASE = DATA.D.map((r, i) => ({ id: i, ch: r[0], grp: r[1], name: r[2], mech: r[3], ind: r[4], ci: r[5], eff: r[6], warn: r[7], dose: r[8] }));
const CH = DATA.CH;
let S = LS.get('pharmS', {});          // статистика: ключ вопроса -> {r: верно, w: ошибок}
let X = LS.get('pharmX', []);          // добавленные препараты
let M = Object.assign({ date: '', sessions: 0, answers: 0, size: 10, examN: 20, chs: null, types: null }, LS.get('pharmM', {}));
let D = [], BY = {};
function rebuild() { D = BASE.concat(X); BY = {}; D.forEach(d => BY[d.id] = d); }
rebuild();
const saveS = () => LS.set('pharmS', S), saveX = () => LS.set('pharmX', X), saveM = () => LS.set('pharmM', M);
const topic = d => CH[d.ch] || String(d.ch);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const GOAL = 3;        // сколько коротких сессий в день считаем достаточным
const REPEAT_OK = 1;   // после ошибки нужно ответить верно столько раз подряд (было 2 — можно вернуть 2)

function day() {
  const n = new Date(), t = n.getFullYear() + '-' + (n.getMonth() + 1) + '-' + n.getDate();
  if (M.date !== t) { M.date = t; M.sessions = 0; M.answers = 0; saveM(); }
}

// ===================== ВОПРОСЫ =====================
const TYPES = { grp: 'Классификация', mech: 'Механизм действия', ind: 'Показания', ci: 'Противопоказания', eff: 'Эффекты', warn: 'Опасно / несовместимо', dose: 'Доза', rev: 'Какой препарат?' };
const CLS_TYPES = { grp: 'К какой группе?', tree_topic: 'Какая тема?', tree_drug: 'Какой препарат в группе?' };
const FQ = {
  grp: n => `К какой группе относится ${n}?`, mech: n => `Механизм действия: ${n}`, ind: n => `Показания: ${n}`,
  ci: n => `Противопоказания: ${n}`, eff: n => `Основные эффекты: ${n}`,
  warn: n => `Что опасно / с чем нельзя: ${n}`, dose: n => `Доза / способ введения: ${n}`
};
const REVQ = { mech: 'Какой препарат имеет такой механизм?', eff: 'Какой препарат даёт такие эффекты?', warn: 'О каком препарате: особые опасности?', ci: 'Для какого препарата такие противопоказания?', ind: 'Для какого препарата такие показания?' };

// Собираем вопрос; возвращает null, если не хватает данных (пустые поля или мало вариантов)
function fin(o, ds) {
  const u = [...new Set(ds)].filter(x => x && x !== o.ans).slice(0, 3);
  if (!u.length) return null;
  o.opts = sh([o.ans, ...u]);
  return o;
}
function mkQ(d, t) {
  const pool = D.filter(x => x.id !== d.id);
  if (t === 'rev') {
    const fs = Object.keys(REVQ).filter(f => d[f]);
    if (!fs.length) return null;
    const f = sh(fs)[0];
    const same = sh(pool.filter(x => x.ch === d.ch)), oth = sh(pool.filter(x => x.ch !== d.ch));
    return fin({ key: d.id + ':rev' + f, d, t, q: REVQ[f] + '\n«' + d[f] + '»', ans: d.name }, [...same, ...oth].map(x => x.name));
  }
  if (t === 'tree_topic') {   // дерево: тема закрыта
    if (!d.grp) return null;
    const ts = sh([...new Set(pool.map(topic))]);
    return fin({ key: d.id + ':tree_topic', d, t, q: `Какая тема?\n📁 ❓\n   └ 📂 ${d.grp}\n        └ 💊 ${d.name}`, ans: topic(d) }, ts);
  }
  if (t === 'tree_drug') {    // дерево: название препарата закрыто
    if (!d.grp) return null;
    const other = pool.filter(x => x.grp !== d.grp);
    const same = sh(other.filter(x => x.ch === d.ch)), oth = sh(other.filter(x => x.ch !== d.ch));
    return fin({ key: d.id + ':tree_drug', d, t, q: `Какой препарат здесь?\n📁 ${topic(d)}\n   └ 📂 ${d.grp}\n        └ 💊 ❓`, ans: d.name }, [...same, ...oth].map(x => x.name));
  }
  if (!d[t]) return null;
  const p2 = pool.filter(x => x[t] && x[t] !== d[t]);
  const same = sh(p2.filter(x => x.ch === d.ch)), oth = sh(p2.filter(x => x.ch !== d.ch));
  // для групп: 2 из той же темы + остальные из других тем (проверяем именно классификацию)
  const ordered = t === 'grp' ? [...same.slice(0, 2), ...oth, ...same.slice(2)] : [...same, ...oth];
  return fin({ key: d.id + ':' + t, d, t, q: FQ[t](d.name), ans: d[t] }, ordered.map(x => x[t]));
}
function feasible(d, t) {
  if (t === 'rev') return Object.keys(REVQ).some(f => d[f]);
  if (t === 'tree_topic' || t === 'tree_drug') return !!d.grp;
  return !!d[t];
}
function chosenDrugs() {
  const set = M.chs ? new Set(M.chs) : null;
  return D.filter(d => !set || set.has(String(d.ch)));
}
// Ошибочные карточки: где ошибок больше, чем верных ответов
function wrongPairs() {
  const out = [], seen = new Set();
  Object.entries(S).forEach(([k, v]) => {
    if (!(v.w > v.r)) return;
    const i = k.indexOf(':'), d = BY[k.slice(0, i)];
    if (!d) return;
    let t = k.slice(i + 1); if (t.startsWith('rev')) t = 'rev';
    const key = d.id + ':' + t;
    if (!seen.has(key) && feasible(d, t)) { seen.add(key); out.push([d, t]); }
  });
  return out;
}

// ===================== СЕССИЯ =====================
let ses = null;   // {mode, Q, total, done, right, wrong, cur, finished}
const view = document.getElementById('app'), nav = document.getElementById('nav');
let tab = 'quiz';
const tabs = [['quiz', '🃏', 'Карточки'], ['mech', '🧠', 'Схемы'], ['ref', '📚', 'Справочник'], ['stat', '📊', 'Прогресс'], ['data', '➕', 'Данные']];
function drawNav() {
  nav.innerHTML = tabs.map(t => `<button class="${t[0] === tab ? 'on' : ''}" onclick="go('${t[0]}')"><span>${t[1]}</span>${t[2]}</button>`).join('');
}
function go(t) {
  tab = t; drawNav(); window.scrollTo(0, 0);
  ({ quiz: () => (ses && !ses.finished ? render() : setup()), mech: mechs, ref: ref, stat: stat, data: dataTab })[t]();
}

function setup() {
  day();
  const nw = wrongPairs().length, n = Math.min(M.sessions, GOAL);
  const enough = M.sessions >= GOAL;
  const chs = [...new Set(D.map(d => String(d.ch)))];
  const sel = x => (!M.chs || M.chs.includes(x));
  const tsel = k => (!M.types || M.types.includes(k));
  view.innerHTML = `<div class="card">
<div class="dots" title="Сегодня">${'●'.repeat(n)}${'○'.repeat(GOAL - n)}</div>
${enough ? '<div class="note soft">На сегодня достаточно 💜 Отдых — тоже часть учёбы. Можно и продолжить, если хочется.</div>' : ''}
<button class="btn big" onclick="startSession('std')">▶ Начать · ${M.size} вопросов</button>
<button class="btn big sec" onclick="startSession('cls')">🌳 Только классификация</button>
<button class="btn big sec" onclick="startSession('exam')">📝 Экзамен · ${M.examN}</button>
<button class="btn big sec" ${nw ? '' : 'disabled'} onclick="startSession('redo')">🔁 Повтор · ${nw}</button>
</div>
<details class="card"><summary>⚙ Настройки</summary>
<label>Вопросов в сессии<select id="cs" onchange="setCfg()">${[5, 10, 15, 20].map(v => `<option ${v === M.size ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label>Вопросов в экзамене<select id="ce" onchange="setCfg()">${[10, 20, 30, 40].map(v => `<option ${v === M.examN ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<b>Темы</b>${chs.map(c => `<label><input type="checkbox" class="chk" value="${esc(c)}" ${sel(c) ? 'checked' : ''} onchange="setCfg()">${esc(CH[c] || c)}</label>`).join('')}
<b>Типы вопросов (обычный режим)</b>${Object.entries(TYPES).map(([k, v]) => `<label><input type="checkbox" class="tyk" value="${k}" ${tsel(k) ? 'checked' : ''} onchange="setCfg()">${v}</label>`).join('')}
<p class="small">Всего препаратов: ${D.length}</p></details>`;
}
function setCfg() {
  M.size = +document.getElementById('cs').value; M.examN = +document.getElementById('ce').value;
  const c = [...document.querySelectorAll('.chk')], t = [...document.querySelectorAll('.tyk')];
  M.chs = c.every(x => x.checked) ? null : c.filter(x => x.checked).map(x => x.value);
  M.types = t.every(x => x.checked) ? null : t.filter(x => x.checked).map(x => x.value);
  saveM();
}

function startSession(mode, pairsIn) {
  day();
  let pairs = [];
  if (pairsIn) pairs = pairsIn;
  else if (mode === 'redo') pairs = wrongPairs();
  else {
    const ty = mode === 'cls' ? Object.keys(CLS_TYPES)
      : mode === 'exam' ? [...Object.keys(TYPES), 'tree_topic', 'tree_drug']
      : (M.types || Object.keys(TYPES));
    chosenDrugs().forEach(d => ty.forEach(t => { if (feasible(d, t)) pairs.push([d, t]); }));
  }
  const n = mode === 'exam' ? M.examN : M.size;
  pairs = sh(pairs).slice(0, n);
  if (!pairs.length) { view.innerHTML = '<div class="card"><p>Пока нет подходящих карточек 🙂</p><button class="btn" onclick="go(\'quiz\')">Назад</button></div>'; return; }
  ses = { mode, Q: pairs.map(([d, t]) => ({ d, t, streak: 0, tried: false })), total: pairs.length, done: 0, right: 0, wrong: [], cur: null, finished: false };
  next();
}
function quit() { ses = null; setup(); }

function next() {
  while (ses.Q.length) {
    const it = ses.Q.shift(), q = mkQ(it.d, it.t);
    if (q) { ses.cur = { it, q, locked: false, sel: null }; render(); window.scrollTo(0, 0); return; }
    ses.total--;
  }
  finish();
}

function render() {
  const c = ses.cur, q = c.q, L = 'АБВГ', ex = ses.mode === 'exam';
  const pos = ex ? ses.done + 1 : ses.done;
  view.innerHTML = `<div class="top"><span class="small">${ex ? `Вопрос ${Math.min(pos, ses.total)} из ${ses.total}` : `Выучено ${ses.done} из ${ses.total}`}</span><button class="link" onclick="quit()">Выйти</button></div>
<div class="bar"><i style="width:${100 * ses.done / ses.total}%"></i></div>
<div class="card">${ex ? '' : `<span class="tag">${esc(TYPES[q.t === 'rev' ? 'rev' : q.t] || CLS_TYPES[q.t])}</span>`}
<div class="q">${esc(q.q)}</div>
${q.opts.map((o, i) => `<button class="opt" onclick="pick(${i})"><b>${L[i]}.</b> ${esc(o)}</button>`).join('')}
<div id="fb">${ex ? '<button class="btn big" id="exn" disabled onclick="examNext()">Дальше →</button>' : ''}</div></div>`;
  if (ex && c.sel != null) markSel();
}
function record(key, ok) {
  const s = S[key] || { r: 0, w: 0 };
  if (ok) s.r++; else s.w++;
  S[key] = s; saveS(); day(); M.answers++; saveM();
}
function markSel() {
  document.querySelectorAll('.opt').forEach((b, k) => b.classList.toggle('sel', k === ses.cur.sel));
  document.getElementById('exn').disabled = false;
}

function pick(i) {
  const c = ses.cur;
  if (ses.mode === 'exam') { c.sel = i; markSel(); return; }   // в экзамене ответ можно изменить до «Дальше»
  if (c.locked) return;
  c.locked = true;
  const { q, it } = c, ok = q.opts[i] === q.ans;
  document.querySelectorAll('.opt').forEach((b, k) => {
    if (q.opts[k] === q.ans) b.classList.add('ok'); else if (k === i) b.classList.add('miss');   // без красного
  });
  record(q.key, ok);
  if (ok) { it.streak++; if (!it.tried) ses.right++; } else { it.streak = 0; it.tried = true; }
  if (ok && it.streak >= (it.tried ? REPEAT_OK : 1)) ses.done++;
  else ses.Q.splice(ok ? Math.min(ses.Q.length, 6) : Math.min(ses.Q.length, 3), 0, it);   // ошибочный вопрос вернётся позже
  const d = q.d;
  const fields = [['Группа', d.grp], ['Механизм', d.mech], ['Показания', d.ind], ['Противопоказания', d.ci], ['Эффекты', d.eff], ['Опасно / несовместимо', d.warn], ['Доза', d.dose]].filter(x => x[1]);
  const more = ses.mode === 'cls'
    ? `<div class="note soft">📁 ${esc(topic(d))}<br>└ 📂 ${esc(d.grp)}<br>&nbsp;&nbsp;&nbsp;&nbsp;└ 💊 ${esc(d.name)}</div>`
    : `<details><summary>Всё про: ${esc(d.name)}</summary><div class="back">${fields.map(f => `<h4>${f[0]}</h4><p>${esc(f[1])}</p>`).join('')}</div></details>`;
  document.getElementById('fb').innerHTML =
    `<div class="note ${ok ? 'ok' : 'soft'}">${ok ? 'Верно 👍' : 'Почти! Правильный ответ подсвечен. Мы ещё вернёмся к нему 🙂'}</div>${more}<button class="btn big" onclick="next()">Дальше →</button>`;
}
function examNext() {
  const c = ses.cur; if (c.sel == null) return;
  const ok = c.q.opts[c.sel] === c.q.ans;
  record(c.q.key, ok);
  if (ok) ses.right++; else ses.wrong.push({ q: c.q, mine: c.q.opts[c.sel] });
  ses.done++;
  next();
}

function finish() {
  const s = ses; s.finished = true; day(); M.sessions++; saveM();
  if (!s.total) { view.innerHTML = '<div class="card"><p>Нет подходящих карточек 🙂</p><button class="btn" onclick="quit()">Назад</button></div>'; return; }
  if (s.mode === 'exam') {
    const p = Math.round(100 * s.right / s.total);
    const msg = p >= 80 ? 'Сильный результат 💪' : p >= 50 ? 'Хорошая база, есть что подтянуть 🌱' : 'Это просто срез — повторим то, что вызвало вопросы 🙂';
    view.innerHTML = `<div class="card"><div class="pct">${p}%</div><p style="text-align:center">Верно ${s.right} из ${s.total}. ${msg}</p></div>
${s.wrong.length ? `<div class="card"><h3>Повторить (${s.wrong.length})</h3>${s.wrong.map(w => `<div class="err"><div class="small">${esc(w.q.d.name)}</div><div>${esc(w.q.q)}</div><div>✅ ${esc(w.q.ans)}</div><div class="small">Ты выбрала: ${esc(w.mine)}</div></div>`).join('')}
<button class="btn big" onclick="redoExam()">🔁 Повторить эти вопросы</button></div>` : ''}
<button class="btn big sec" onclick="quit()">Готово</button>`;
    return;
  }
  const enough = M.sessions >= GOAL;
  view.innerHTML = `<div class="card"><h3>Сессия завершена 🎉</h3><p>С первого раза верно: ${s.right} из ${s.total}.</p>
${enough ? '<div class="note soft">На сегодня достаточно 💜 Мозгу нужен отдых, чтобы выученное закрепилось.</div>' : ''}
<button class="btn big" onclick="quit()">${enough ? 'Закончить на сегодня' : 'Готово'}</button>
<button class="btn big sec" onclick="startSession('${s.mode === 'redo' ? 'redo' : s.mode}')">${enough ? 'Ещё одну' : 'Ещё ' + M.size}</button></div>`;
}
function redoExam() {
  const pairs = ses.wrong.map(w => [w.q.d, w.q.t]);
  startSession('redo', pairs);
}

// ===================== СХЕМЫ, СПРАВОЧНИК =====================
function mechs() {
  view.innerHTML = SCH.map(s => `<div class="card"><h3>${esc(s[0])}</h3>${s[1].map((x, i) => `<div class="step"><div class="n">${i + 1}</div><div class="tx">${esc(x)}</div></div>${i < s[1].length - 1 ? '<div class="arr">↓</div>' : ''}`).join('')}<p class="small" style="margin-top:10px">💡 ${esc(s[2])}</p></div>`).join('')
    + `<div class="card"><h3>Рецепторы вегетативной нервной системы</h3><table><tr><th>Рецептор</th><th>Где</th><th>Эффект</th><th>Препараты</th></tr>${RC.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
function ref() {
  view.innerHTML = '<input type="text" id="se" placeholder="Поиск препарата или группы…" oninput="refList()"><div id="rl"></div>';
  refList();
}
function refList() {
  const v = document.getElementById('se').value.toLowerCase();
  const f = x => esc(x || '—');
  document.getElementById('rl').innerHTML = D.filter(d => (d.name + d.grp + topic(d)).toLowerCase().includes(v)).map(d =>
    `<details class="card"><summary><b>${esc(d.name)}</b> <span class="small">${esc(d.grp)}</span></summary><div class="back"><h4>Тема</h4><p>${esc(topic(d))}</p><h4>Механизм</h4><p>${f(d.mech)}</p><h4>Показания</h4><p>${f(d.ind)}</p><h4>Противопоказания</h4><p>${f(d.ci)}</p><h4>Эффекты</h4><p>${f(d.eff)}</p><h4>Опасно / несовместимо</h4><p>${f(d.warn)}</p><h4>Доза</h4><p>${f(d.dose)}</p></div></details>`).join('');
}

// ===================== ПРОГРЕСС =====================
function stat() {
  let r = 0, w = 0; const weak = [];
  Object.entries(S).forEach(([k, v]) => {
    r += v.r; w += v.w;
    if (v.w > v.r) {
      const i = k.indexOf(':'), d = BY[k.slice(0, i)], t = k.slice(i + 1);
      if (d) weak.push(d.name + ' — ' + (t.startsWith('rev') ? TYPES.rev : (TYPES[t] || CLS_TYPES[t] || t)));
    }
  });
  const p = r + w ? Math.round(100 * r / (r + w)) : 0;
  view.innerHTML = `<div class="card"><h3>Прогресс</h3><div class="bar"><i style="width:${p}%"></i></div>
<p>Верных ответов: ${r} · Отвечено всего: ${r + w}</p>
<h4>Стоит повторить (${weak.length})</h4><p class="small">${weak.slice(0, 40).map(esc).join('<br>') || 'пока нет'}</p>
<button class="btn sec" onclick="if(confirm('Сбросить прогресс?')){S={};saveS();stat()}">Сбросить прогресс</button></div>`;
}

// ===================== ДАННЫЕ: ЭКСПОРТ / ИМПОРТ / ПАКЕТНОЕ ДОБАВЛЕНИЕ =====================
const COLS = ['ch', 'grp', 'name', 'mech', 'ind', 'ci', 'eff', 'warn', 'dose'];
const HEAD = 'Тема;Группа;Препарат;Механизм;Показания;Противопоказания;Эффекты;С чем нельзя / где опасно;Доза';
let pending = [];

function dataTab() {
  view.innerHTML = `<div class="card"><h3>Резервная копия</h3>
<p class="small">Прогресс и добавленные препараты хранятся только в этом браузере. На iPhone браузер и иконка на экране хранят данные отдельно — переносите через копию.</p>
<button class="btn" onclick="exportFile()">⬇ Скачать файл</button><button class="btn sec" onclick="exportCopy()">📋 Скопировать</button>
<label>Загрузить из файла<input type="file" id="fi" accept=".json,.txt" onchange="importFile(this)"></label>
<label>Или вставьте текст копии<textarea id="ij" placeholder='{"v":1,...}'></textarea></label>
<button class="btn sec" onclick="importText(document.getElementById('ij').value)">⬆ Импортировать</button><div id="im"></div></div>
<div class="card"><h3>Добавить много препаратов</h3>
<p class="small">Вставьте таблицу из Excel / Google Таблиц (или CSV с разделителем «;»). Колонки по порядку:<br><b>${HEAD.replace(/;/g, ' · ')}</b><br>Можно меньше колонок (минимум три первых) — остальные поля останутся пустыми. Заглавная строка не обязательна. Тема — номер главы (1–12) или свой текст.</p>
<textarea id="bt" placeholder="Вставьте сюда…"></textarea>
<label>Или файл CSV (UTF-8)<input type="file" id="bf" accept=".csv,.tsv,.txt" onchange="bulkFile(this)"></label>
<button class="btn" onclick="bulkCheck()">Проверить</button><button class="btn sec" onclick="copyTpl()">Шаблон</button><div id="bp"></div></div>
<div class="card"><h3>Добавленные (${X.length})</h3>${X.length ? X.map(d => `<div class="err"><b>${esc(d.name)}</b> <span class="small">${esc(d.grp)}</span> <button class="link" onclick="delX(${d.id})">🗑</button></div>`).join('') : '<p class="small">Пока нет</p>'}</div>`;
}
function dl(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}
const dump = () => JSON.stringify({ v: 1, S, X, cfg: { size: M.size, examN: M.examN } });
function exportFile() { dl('pharm-backup.json', dump()); }
function exportCopy() {
  const t = dump();
  const fb = () => { const a = document.getElementById('ij'); a.value = t; a.select(); alert('Скопируйте текст из поля вручную'); };
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => alert('Скопировано'), fb); else fb();
}
function importFile(inp) {
  const f = inp.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => importText(r.result); r.readAsText(f);
}
function importText(txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { alert('Не удалось прочитать. Проверьте, что текст скопирован целиком.'); return; }
  // старый формат: просто объект статистики {"0:grp":{r,w}}
  const newS = o && o.S ? o.S : (o && !o.X && !o.v ? o : null), newX = o && Array.isArray(o.X) ? o.X : null;
  if (!newS && !newX) { alert('Это не похоже на копию приложения'); return; }
  if (!confirm('Заменить текущий прогресс и добавленные препараты данными из копии?')) return;
  if (newS) { S = newS; saveS(); }
  if (newX) { X = newX.filter(d => d && d.name).map((d, i) => Object.assign({ id: 1000 + i, ch: '', grp: '', mech: '', ind: '', ci: '', eff: '', warn: '', dose: '' }, d, { id: 1000 + i })); saveX(); rebuild(); }
  if (o.cfg) { M.size = o.cfg.size || M.size; M.examN = o.cfg.examN || M.examN; saveM(); }
  dataTab(); document.getElementById('im').innerHTML = '<div class="note ok">Готово ✔</div>';
}

// Разбор CSV/TSV с кавычками
function parseTable(text) {
  text = text.replace(/\r/g, '').trim();
  if (!text) return [];
  const first = text.split('\n')[0];
  const delim = text.includes('\t') ? '\t' : (first.split(';').length > 2 ? ';' : ',');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  row.push(f); rows.push(row);
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x));
}
function resolveCh(s) {
  if (/^\d+$/.test(s) && CH[s]) return Number(s);
  const k = Object.keys(CH).find(k => CH[k].toLowerCase() === s.toLowerCase());
  return k ? Number(k) : s;   // свой текст темы
}
function buildBulk(text) {
  let rows = parseTable(text);
  if (rows.length && /тем|препарат/i.test(rows[0][0] + ' ' + (rows[0][2] || '')) && !CH[rows[0][0]]) rows = rows.slice(1);
  const names = new Set(D.map(d => d.name.toLowerCase()));
  const ok = [], skipped = []; let id = Math.max(999, ...X.map(d => d.id)) + 1;
  rows.forEach(r => {
    if (r.length < 3 || !r[2]) { skipped.push((r[2] || r[0] || '?') + ' — мало колонок'); return; }
    if (names.has(r[2].toLowerCase())) { skipped.push(r[2] + ' — уже есть'); return; }
    names.add(r[2].toLowerCase());
    const o = { id: id++ };
    COLS.forEach((c, i) => { o[c] = c === 'ch' ? resolveCh(r[0] || '') : (r[i] || ''); });
    ok.push(o);
  });
  return { ok, skipped };
}
function bulkCheck() {
  const res = buildBulk(document.getElementById('bt').value);
  pending = res.ok;
  document.getElementById('bp').innerHTML = `<div class="note soft">Готово к добавлению: ${res.ok.length}${res.skipped.length ? `<br>Пропущено: ${res.skipped.length}<br><span class="small">${res.skipped.slice(0, 10).map(esc).join('<br>')}</span>` : ''}</div>${res.ok.length ? `<button class="btn" onclick="bulkAdd()">Добавить ${res.ok.length}</button>` : ''}`;
}
function bulkAdd() {
  X = X.concat(pending); pending = []; saveX(); rebuild(); dataTab();
  document.getElementById('bp').innerHTML = '<div class="note ok">Добавлено ✔ Пустые поля в вопросы не попадают.</div>';
}
function bulkFile(inp) {
  const f = inp.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { document.getElementById('bt').value = r.result; bulkCheck(); }; r.readAsText(f, 'utf-8');
}
function copyTpl() {
  const t = HEAD + '\n1;Название группы;Название препарата;;;;;;';
  document.getElementById('bt').value = t;
}
function delX(id) {
  if (!confirm('Удалить этот препарат?')) return;
  X = X.filter(d => d.id !== id); saveX(); rebuild(); dataTab();
}

// ===================== СТАРТ =====================
drawNav(); setup();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
