// Двигатель Toyota 3VZ-FE в разборе. Данные в parts.js, модель в model.js.
const SAVED = {}, GLB = {}, ROOT = document.getElementById('root'), SKIN = ROOT.innerHTML; let KILL = null;
function load(name) { // разобрать модель один раз и хранить
  return GLB[name] = GLB[name] || new Promise((ok, no) => { const s = atob(MODELS[name]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); MODELS[name] = null; new THREE.GLTFLoader().parse(b.buffer, '', g => ok(g.scene.children.slice()), no); });
}
function start(mode) {
if (KILL) KILL(); ROOT.innerHTML = SKIN; const CAR = mode === 'car'; let dead = false;
const $ = id => document.getElementById(id), P = JSON.parse(JSON.stringify(DATA[mode])), by = {}, V3 = THREE.Vector3;
P.forEach((p, i) => { by[p.id] = p; p.i = i; p.t = 0; p.users = []; });
P.forEach(p => p.needs.forEach(q => by[q].users.push(p.id)));       // кто не снимется раньше p
const LAST = P.length - 1;                                          // последний элемент (блок) остаётся на месте
const off = new Set(), away = new Set(); let sel = null, hot = null, auto = false, xray = false, follow = true, playing = 0, dirty = 2;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ---------- положение деталей ----------
const ease = t => t * t * (3 - 2 * t);
const Z = [0, 0, 0], GAP = CAR ? 40 : 14, ENV = [[-150, -190, -120], [300, 330, 120]];
P.forEach(p => { p.kids = P.filter(q => q.parent === p.id); p.a = Z; p.b = Z; p.t = 1; p.cur = Z; });
// ---------- стол: у каждой детали своё постоянное место ----------
const FLOOR = -230, TX = 700, TW = 2000;
{ let x = 0, z = 0, row = 0; const fp = p => { const b = [p.bb, ...p.kids.map(k => k.bb)]; return [0, 2].map(i => [Math.min(...b.map(q => q[0][i])), Math.max(...b.map(q => q[1][i]))]); };
  const L = P.slice(0, LAST).map(p => [p, fp(p)]).sort((a, b) => (b[1][1][1] - b[1][1][0]) - (a[1][1][1] - a[1][1][0]));
  L.forEach(([p, [fx, fz]]) => { const w = fx[1] - fx[0] + 26, d = fz[1] - fz[0] + 26; if (x + w > TW) { x = 0; z += row; row = 0; } row = Math.max(row, d); p.slot = [TX + x + 13 - fx[0], FLOOR - p.bb[0][1], z + 13 - fz[0]]; x += w; });
  const depth = z + row; P.forEach(p => p.slot && (p.slot[2] -= depth / 2)); P.depth = depth; }
const shift = (b, o) => b.map(r => r.map((v, i) => v + o[i]));
function clear(u, q, d) { // сколько ехать вдоль d, чтобы коробка u вышла за коробку q; 0, если не встретятся
  let a = 0, b = 1e9;
  for (let k = 0; k < 3; k++) { const lo = q[0][k] - u[1][k] + .5, hi = q[1][k] - u[0][k] - .5; if (Math.abs(d[k]) < .02) { if (lo >= 0 || hi <= 0) return 0; continue; } const x = lo / d[k], y = hi / d[k]; a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y)); }
  return b > a && b < 1e9 ? b : 0;
}
const hull = bs => [0, 1].map(k => [0, 1, 2].map(i => Math[k ? 'max' : 'min'](...bs.map(b => b[k][i]))));
const COS = Math.sqrt(3) / 2, loc = (v, f) => { const s = f === 'R' ? -1 : 1; return [v[0], COS * v[1] + s * .5 * v[2], -.5 * v[1] + s * COS * v[2]]; }; // мир -> система ряда цилиндров
function layout() { // куда положить снятые детали, чтобы они не пересекались
  const T = {}, own = p => off.has(p.id) ? p.off : Z, placed = [], near = p => off.has(p.id) && !away.has(p.id);
  const put = (p, o) => { const ks = p.kids.filter(k => !away.has(k.id)), bs = [shift(p.bb, o), ...ks.map(k => shift(k.bb, own(k).map((v, i) => v + o[i])))]; const e = { w: hull(bs) }; if (p.fr) { const lo = loc(o, p.fr); e.fr = p.fr; e.f = hull([shift(p.fb, lo), ...ks.filter(k => k.fr === p.fr).map(k => shift(k.fb, loc(own(k), p.fr).map((v, i) => v + lo[i])))]); } placed.push(e); };
  P.forEach(p => { if (!p.parent && !off.has(p.id)) { T[p.id] = Z; put(p, Z); } });
  for (let n = LAST - 1; n >= 0; n--) {
    const p = P[n]; if (p.parent || !near(p)) continue;
    const ks = p.kids.filter(k => !away.has(k.id)), w = hull([p.bb, ...ks.map(k => shift(k.bb, own(k)))]), f = p.fr && hull([p.fb, ...ks.filter(k => k.fr === p.fr).map(k => shift(k.fb, loc(own(k), p.fr)))]), fd = p.fr && loc(p.dir, p.fr);
    let m = Math.abs(p.dir[1]) > .9 ? 0 : clear(w, ENV, p.dir) + GAP; if (p.fr) m = 0;
    for (const q of placed) { const c = f && q.fr === p.fr ? clear(f, q.f, fd) : clear(w, q.w, p.dir); if (c) m = Math.max(m, c + GAP); }
    const o = p.dir.map(v => v * m); T[p.id] = o; put(p, o);
  }
  P.forEach(p => { if (!p.parent && away.has(p.id)) T[p.id] = p.slot; });
  P.forEach(p => { if (p.parent) T[p.id] = away.has(p.id) ? p.slot.map((v, i) => v - T[p.parent][i]) : own(p); });
  P.forEach(p => { const g = T[p.id]; if (g.some((v, i) => Math.abs(v - p.b[i]) > .01)) { p.a = p.cur; p.b = g; p.t = 0; } });
}
function step(p) {
  const f = (a, b, t) => a + (b - a) * ease(Math.max(0, Math.min(1, t))), t = p.t, out = off.has(p.id);
  p.cur = p.lift && !away.has(p.id) ? [f(p.a[0], p.b[0], out ? t * 1.6 - .6 : t * 1.6), f(p.a[1], p.b[1], out ? t * 2 : t * 2 - 1), f(p.a[2], p.b[2], out ? t * 1.6 - .6 : t * 1.6)] : p.a.map((v, i) => f(v, p.b[i], t));
}
// ---------- сцена ----------
const view = $('view'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, CAR ? .05 : .02, 90);
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.outputEncoding = THREE.sRGBEncoding; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = .78;
view.prepend(gl.domElement);
const ctl = new THREE.OrbitControls(cam, view); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = .12; ctl.maxDistance = 30; ctl.zoomSpeed = .9;
ctl.addEventListener('change', () => dirty = 2); ctl.addEventListener('start', () => fly = null);
{ // мягкая студия для отражений металла
  const s = new THREE.Scene(), box = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box('#8b919c', .55, 0, 0, 0, 20, 12, 20); box('#fff', 9, 0, 5.8, 0, 9, .1, 5); box('#fff', 5, -9.7, 1, 2, .1, 6, 7); box('#fff', 4, 5, 1, 9.7, 8, 5, .1); box('#dfe8ff', 3, 9.7, 2, -4, .1, 5, 7); box('#20242c', 1, 0, -5.8, 0, 19, .1, 19);
  const g = new THREE.PMREMGenerator(gl); scene.environment = g.fromScene(s, .03).texture;
}
const sun = new THREE.DirectionalLight('#fff', 1.3); sun.position.set(-2, 4, 3); scene.add(sun);
const eng = new THREE.Group(); scene.add(eng);
const desk = new THREE.Mesh(new THREE.BoxGeometry((TW + 40) / 1000, .012, (P.depth + 40) / 1000), new THREE.MeshStandardMaterial({ color: '#c9d4ea', roughness: .9, metalness: 0, envMapIntensity: .55 })); desk.position.set((TX + TW / 2) / 1000, (FLOOR - 8) / 1000, 0); scene.add(desk);
const size = () => { const w = view.clientWidth, h = view.clientHeight; gl.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = 2; };
const ro = new ResizeObserver(size); ro.observe(view);

const pos = (p, live = true) => { const k = live ? 'cur' : 'b', q = by[p.parent]; return q ? p[k].map((v, i) => v + q[k][i]) : p[k]; };
const center = (p, home) => { const o = home ? Z : pos(p, false); return new V3(...[0, 1, 2].map(i => ((p.bb[0][i] + p.bb[1][i]) / 2 + o[i]) / 1000)); };
let fly = null;
function flyTo(tgt, dir, dist) { const to = tgt.clone().add(dir.clone().normalize().multiplyScalar(dist)); if (calm) { ctl.target.copy(tgt); cam.position.copy(to); dirty = 2; } else fly = { a: cam.position.clone(), b: to, c: ctl.target.clone(), d: tgt.clone(), t: 0 }; }
function bounds(tab) { const b = new THREE.Box3(); P.forEach(p => { if (away.has(p.id) !== !!tab) return; const o = pos(p, false); for (const k of [0, 1]) b.expandByPoint(new V3(...p.bb[k].map((v, i) => (v + o[i]) / 1000))); }); return b; }
function fit(dir, tab) { const b = bounds(tab); if (b.isEmpty()) return; const s = b.getSize(new V3()), f = Math.tan(cam.fov * Math.PI / 360), d = Math.max(s.y / f / 2 * 1.24, Math.hypot(s.x, s.z) / f / 2 / cam.aspect * 1.02) + Math.max(s.x, s.z) * .35; flyTo(b.getCenter(new V3()), dir || new V3(-.72, .42, 1), d * (tab ? 1.6 : s.y > 1.5 ? 1.3 : 1.1)); }
function look(p, home) {
  const s = Math.hypot(...[0, 1, 2].map(i => p.bb[1][i] - p.bb[0][i])) / 1000, d = p.dir;
  const dir = new V3(Math.abs(d[0]) > .1 ? d[0] * .9 : -.45, Math.abs(d[1]) > .6 ? d[1] * .8 : .42, Math.abs(d[2]) > .1 ? Math.sign(d[2]) : (d[0] ? .85 : .9));
  flyTo(center(p, home), dir, Math.min(CAR ? 6 : 2.6, Math.max(CAR ? 1.3 : .62, s * 3.1)) * Math.max(1, 1 / cam.aspect));
}

// ---------- правила разборки ----------
const blockOff = p => p.needs.filter(q => !off.has(q)), blockOn = p => p.users.filter(q => off.has(q));
const chain = (p, f, s = new Set()) => { f(p).forEach(q => { if (!s.has(q)) { s.add(q); chain(by[q], f, s); } }); return s; };
function take(p) { [...chain(p, blockOff)].sort((a, b) => by[a].i - by[b].i).concat(p.id).forEach(q => add(q)); done(p); }
const add = q => { off.add(q); if (auto) away.add(q); }, del = q => { off.delete(q); away.delete(q); };
function give(p) { chain(p, blockOn).forEach(del); del(p.id); done(p); }
function done(p, mv = true) { sel = p; layout(); if (mv && follow) look(p, away.has(p.id)); ui(); }
function aside(p, on) { on ? away.add(p.id) : away.delete(p.id); layout(); if (follow) look(p, on); ui(); }
const nextP = () => P.slice(0, LAST).find(p => !off.has(p.id) && !blockOff(p).length), prevP = () => P.slice(0, LAST).reverse().find(p => off.has(p.id) && !blockOn(p).length);
function setN(n) { P.forEach((p, i) => i < n ? off.has(p.id) || add(p.id) : del(p.id)); sel = n ? P[n - 1] : null; ui(); }
function stop() { clearInterval(playing); playing = 0; ui(); }
$('next').onclick = () => { stop(); const p = nextP(); p && take(p); };
$('back').onclick = () => { stop(); const p = prevP(); p && give(p); };
$('range').max = LAST; $('range').oninput = e => { clearInterval(playing); playing = 0; setN(+e.target.value); }; $('range').onchange = () => follow && fit();
$('play').onclick = () => {
  if (playing) return stop(); const up = off.size < LAST;
  if (follow) { const keep = [...off], ka = [...away]; if (up) P.slice(0, LAST).forEach(p => off.has(p.id) || add(p.id)); else { off.clear(); away.clear(); } const sv = P.map(p => [p.a, p.b, p.t]); layout(); fit(); P.forEach((p, i) => [p.a, p.b, p.t] = sv[i]); off.clear(); away.clear(); keep.forEach(q => off.add(q)); ka.forEach(q => away.add(q)); }
  playing = setInterval(() => { const p = up ? nextP() : prevP(); if (!p) { stop(); follow && fit(); return; } up ? add(p.id) : del(p.id); sel = p; ui(); }, 420); ui();
};
$('fit').onclick = () => fit();
const tog = (id, f) => $(id).onclick = e => { const v = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', v); f(v); paint(); };
tog('auto', v => { auto = v; off.forEach(q => v ? away.add(q) : away.delete(q)); if (follow) { layout(); fit(); } ui(); }); $('table').onclick = () => { layout(); fit(new V3(-.15, .95, 1), true); }; tog('xray', v => xray = v); tog('follow', v => follow = v);
const keys = e => { if (/INPUT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') $('next').click(); if (e.key === 'ArrowLeft') $('back').click(); };
addEventListener('keydown', keys);

// ---------- панель ----------
const norm = t => t.toLowerCase().replace(/[\s-]/g, ''), nums = p => [...p.oem, ...p.more].flatMap(o => [o.n, o.r]).filter(Boolean);
const oemRow = o => `<li><button class="num" data-copy="${esc(o.n)}" title="Скопировать номер">${esc(o.n)}</button>${o.t ? `<em>${esc(o.t)}</em>` : ''}${o.d && o.d !== '09.1991' ? `<em>с ${esc(o.d)}</em>` : ''}${o.r ? `<span>замена <button class="num" data-copy="${esc(o.r)}" title="Скопировать номер">${esc(o.r)}</button></span>` : ''}</li>`;
async function copy(b) { const t = b.dataset.copy; let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch (_) {} a.remove(); }
  if (!ok) return; b.textContent = 'Скопировано'; setTimeout(() => b.textContent = t, 1100); }
const groups = [...new Set(P.map(p => p.group))];
$('list').innerHTML = groups.map(g => `<section><h3>${esc(g)}</h3>${P.filter(p => p.group === g).map(p => `<button data-id="${p.id}"><i></i><span>${esc(p.name)}<b>${p.oem[0] ? esc(p.oem[0].n) + (p.oem.length > 1 ? ` и ещё ${p.oem.length - 1}` : '') : 'без номера'}</b></span><small>${p.qty > 1 ? p.qty + ' шт.' : ''}</small></button>`).join('')}</section>`).join('');
const rows = {}; $('list').querySelectorAll('button').forEach(b => { rows[b.dataset.id] = b; b.onclick = () => { stop(); done(by[b.dataset.id]); if (innerWidth <= 860) scrollTo({ top: 0, behavior: 'smooth' }); }; });
$('q').oninput = e => { const s = e.target.value.trim().toLowerCase(), c = norm(s); P.forEach(p => rows[p.id].hidden = !!s && !(p.name.toLowerCase().includes(s) || (/\d/.test(c) && (norm(p.num).includes(c) || nums(p).some(n => norm(n).includes(c)))))); $('none').hidden = P.some(p => !rows[p.id].hidden); $('list').querySelectorAll('section').forEach(x => x.hidden = ![...x.querySelectorAll('button')].some(b => !b.hidden)); $('list').querySelectorAll('[hidden]').forEach(x => x.style.display = 'none'); $('list').querySelectorAll('button:not([hidden]),section:not([hidden])').forEach(x => x.style.display = ''); };
function card() {
  const p = sel, c = $('card');
  if (!p) { c.innerHTML = `<h2>Разберите мотор</h2><p class="n">Позиций: ${P.length}, у ${P.filter(p => p.oem.length).length} есть номер Toyota</p><p>Кнопка «Снять» снимает детали по порядку. Можно нажать на любую деталь и снять её: если что-то мешает, пособие подскажет, что убрать раньше.</p><p>Номер детали виден в карточке и в списке. Нажмите на номер, чтобы скопировать. Искать можно и по номеру.</p><p>Номера взяты из каталога для Camry VCV10 (США, 1991–1993, автомат). Перед заказом сверьте их по VIN своей машины. Формы и размеры деталей приблизительные.</p><p>Вращение: потяните. Приближение: колесо или два пальца. Стрелки на клавиатуре: шаг вперёд и назад.</p>`; return; }
  const is = off.has(p.id), b = is ? blockOn(p) : blockOff(p), all = [...chain(p, is ? blockOn : blockOff)], base = p.i === LAST;
  c.innerHTML = `<h2>${esc(p.name)}</h2><p class="n">${p.qty > 1 ? `В модели: ${p.qty} шт. ` : ''}${p.num ? `Код в каталоге: ${esc(p.num)}` : ''}</p>${p.oem.length ? `<h4>Номер Toyota</h4><ul class="oem">${p.oem.map(oemRow).join('')}</ul>` : '<p class="nonum">Отдельного номера в каталоге нет.</p>'}${p.more.length ? `<h4>Связанные номера</h4><ul class="oem">${p.more.map(oemRow).join('')}</ul>` : ''}<p>${esc(p.desc)}</p>`
    + (b.length && !base ? `<p class="stop">${is ? 'Сначала верните на место' : 'Сначала снимите'}:<br>${b.map(q => `<button data-go="${q}">${esc(by[q].name)}</button>`).join('')}</p>` : '')
    + `<div class="acts">${base ? '' : `<button class="main" id="do">${is ? 'Поставить на место' : 'Снять деталь'}${all.length ? ` и ещё ${all.length}` : ''}</button>`}${is ? `<button id="aside">${away.has(p.id) ? 'Вернуть со стола' : 'Убрать на стол'}</button>` : ''}<button id="show">Показать</button>${p.id === 'powertrain' ? '<button id="inside">Разобрать двигатель</button>' : ''}</div>`
    + `<p class="src"><a href="${SHEETS[p.sheet][1]}" target="_blank" rel="noopener">Схема «${esc(SHEETS[p.sheet][0])}» в каталоге</a></p>`;
  if (!base) $('do').onclick = () => { stop(); is ? give(p) : take(p); }; $('show').onclick = () => look(p); if (p.id === 'powertrain') $('inside').onclick = () => start('engine'); if (is) $('aside').onclick = () => { stop(); aside(p, !away.has(p.id)); };
  c.querySelectorAll('[data-go]').forEach(x => x.onclick = () => done(by[x.dataset.go]));
  c.querySelectorAll('[data-copy]').forEach(x => x.onclick = () => copy(x)); c.scrollTop = 0;
}
function ui() {
  layout();  card(); $('range').value = off.size; $('count').textContent = `Снято ${off.size} из ${LAST}`; $('play').textContent = playing ? 'Пауза' : off.size < LAST ? 'Разобрать всё' : 'Собрать всё';
  $('next').disabled = off.size >= LAST; $('back').disabled = !off.size; $('table').disabled = !away.size; $('table').textContent = away.size ? `Стол: ${away.size}` : 'Стол'; desk.visible = away.size > 0;
  P.forEach(p => { rows[p.id].classList.toggle('off', off.has(p.id)); rows[p.id].classList.toggle('away', away.has(p.id)); rows[p.id].firstChild.title = away.has(p.id) ? 'на столе' : off.has(p.id) ? 'снята' : 'на моторе'; rows[p.id].setAttribute('aria-current', p === sel); });
  if (sel) { const r = rows[sel.id], l = $('list'); if (innerWidth > 860 && (r.offsetTop < l.scrollTop + l.offsetTop + 40 || r.offsetTop > l.scrollTop + l.offsetTop + l.clientHeight - 60)) l.scrollTop = r.offsetTop - l.offsetTop - l.clientHeight / 2; }
  paint();
}
function paint() {
  P.forEach(p => p.mats && p.mats.forEach(m => {
    const s = p === sel, h = p === hot; m.emissive.set(s ? '#ff5a00' : h ? '#2f6bff' : '#000'); m.emissiveIntensity = s ? .42 : .22;
    const g = xray && !s; if (m.transparent !== g) { m.transparent = g; m.needsUpdate = true; } m.opacity = g ? .16 : 1; m.depthWrite = !g;
  })); dirty = 2;
}

// ---------- мышь и касания ----------
const ray = new THREE.Raycaster(), tip = $('tip'); let down = null, mv = null;
function pick(e) { const r = view.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); const h = ray.intersectObjects(P.filter(p => p.obj && p.obj.visible).map(p => p.obj), true)[0]; return h ? h.object.userData.p : null; }
const inView = e => e.target === gl.domElement || e.target === view;
view.addEventListener('pointerdown', e => { down = inView(e) ? [e.clientX, e.clientY] : null; });
view.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const p = pick(e); stop(); sel = p; ui(); } down = null; });
view.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mv = e; }); view.addEventListener('pointerleave', () => { mv = null; if (hot) { hot = null; paint(); } tip.style.display = 'none'; });
view.addEventListener('dblclick', e => { if (!inView(e)) return; const p = pick(e); if (p && p.i !== LAST) off.has(p.id) ? give(p) : take(p); });
function hover() { const e = mv; mv = null; if (!e || down) return; const p = inView(e) ? pick(e) : null; if (p !== hot) { hot = p; paint(); } tip.style.display = p ? 'block' : 'none'; if (p) { const r = view.getBoundingClientRect(); tip.textContent = p.name + (p.oem[0] ? ' · ' + p.oem[0].n : ''); tip.style.left = Math.min(e.clientX - r.left, r.width - tip.offsetWidth - 20) + 'px'; tip.style.top = e.clientY - r.top + 'px'; } }

let last = performance.now();
function frame(now) {
  if (dead) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; let moved = false;
  for (const p of P) { if (p.t < 1) { p.t = calm ? 1 : Math.min(1, p.t + dt / .8); step(p); moved = true; } }
  if (moved || dirty) for (const p of P) if (p.obj) { const v = pos(p); p.obj.position.set(v[0] / 1000, v[1] / 1000, v[2] / 1000);  }
  if (fly) { fly.t = Math.min(1, fly.t + dt / .9); const e = ease(fly.t); cam.position.lerpVectors(fly.a, fly.b, e); ctl.target.lerpVectors(fly.c, fly.d, e); if (fly.t === 1) fly = null; dirty = 2; }
  ctl.update(); if (mv) hover(); if (moved || dirty) { gl.render(scene, cam); if (dirty) dirty--; }
}

ui(); size();
KILL = () => { dead = true; SAVED[mode] = { off: [...off], away: [...away], auto }; clearInterval(playing); ro.disconnect(); removeEventListener('keydown', keys); ctl.dispose(); P.forEach(p => p.mats && p.mats.forEach(m => m.dispose())); gl.dispose(); gl.forceContextLoss(); };
{ const v = SAVED[mode]; if (v) { v.off.forEach(q => off.add(q)); v.away.forEach(q => away.add(q)); auto = v.auto; $('auto').setAttribute('aria-pressed', auto); ui(); P.forEach(p => { p.t = 1; step(p); }); } }
$('sub').textContent = 'V6 3.0, четыре распредвала, 24 клапана'; $('fit').textContent = CAR ? 'Вся машина' : 'Весь двигатель';
const use = (p, o) => { o.traverse(m => { m.userData.p = p; if (m.isMesh) { m.material = m.material.clone(); m.material.envMapIntensity = 1.1; p.mats.push(m.material); } }); };
setTimeout(() => Promise.all(CAR ? [load('car'), load('engine')] : [load('engine')]).then(([main, eng2]) => {
  if (dead) return; P.forEach(p => p.mats = []);
  main.forEach(m => { const p = by[m.name]; if (!p) return; p.obj = m.clone(true); eng.add(p.obj); use(p, p.obj); });
  if (CAR) { const p = by.powertrain; p.obj = new THREE.Group(); eng2.forEach(m => p.obj.add(m.clone(true))); eng.add(p.obj); use(p, p.obj); }
  const miss = P.filter(p => !p.obj); if (miss.length) console.error('нет моделей', miss.map(p => p.id).join());
  fit(); if (fly) { cam.position.copy(fly.b); ctl.target.copy(fly.d); fly = null; } $('load').remove(); paint(); requestAnimationFrame(frame);
}).catch(e => { if (dead) return; $('load').textContent = 'Не удалось загрузить модель'; console.error(e); }), 30);
window.__t = { P, by, off, away, aside, take, give, setN, fit, nextP, prevP, blockOff, chain, layout, ui, start, T: () => P.map(p => [p.id, pos(p, false)]) };
}
start('engine');
