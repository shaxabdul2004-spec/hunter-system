/* Hunter System friends: avatars, the friend card (a few public numbers), invite links, the weekly battle board.

   Two ways to stay connected:
   - online (core/firebase-config.js has a config): every player's card lives in Firestore and the board
     updates by itself;
   - on this device only: the card travels inside the invite link (index.html#join=...). Opening a friend's
     link adds them or refreshes their numbers; the board shows the last card each friend sent.

   Invite bonus: every friend who joined through your link, and joining through someone's link yourself,
   adds +10% to the XP for a finished daily target (at most +50%). The parts read it from the
   <ns>-social-<uid> key ({bonus}) at the moment the target is finished. */
(function(){
  'use strict';
  var HS = window.HS, T = HS.T, A = HS.auth, NS = HS.NS;
  var STUDY = 'hunter-system-v1', WORK = 'sys-train-v1';
  var BONUS_STEP = 10, BONUS_MAX = 50, KEY_INVITE = NS + '-invite';

  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }
  function put(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
  function del(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function pad(n){ return n < 10 ? '0' + n : '' + n; }
  function keyOf(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(k){ var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function today(){ return keyOf(new Date()); }
  function addDays(k, n){ var d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); }
  function weekStart(k){ return addDays(k, -((parse(k).getDay() + 6) % 7)); }   /* Monday */
  function isKey(k){ return typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k); }
  function cleanId(x){ return String(x || '').replace(/[^\w-]/g, '').slice(0, 64); }
  function num(x, max){ x = Math.round(+x); return isFinite(x) ? Math.max(0, Math.min(max, x)) : 0; }

  /* ---------- avatars ---------- */
  /* Avatar emblems are pictures in core/avatars/ (original art by the project's author):
     a0..a11 free ('p:0'..'p:11'), x0..x7 exclusive, bought with mana ('x:0'..'x:7'),
     g0..g7 earned by clearing gates ('g:0'..'g:7'). */
  var cs = document.currentScript, ABASE = (cs && cs.src ? cs.src.replace(/[^\/]*$/, '') : 'core/') + 'avatars/';
  var FREE_N = 12, FREE = [];
  for (var fi = 0; fi < FREE_N; fi++) FREE.push(fi);
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
  function avatarOk(a){ return typeof a === 'string' && (/^p:\d{1,2}$/.test(a) ? +a.slice(2) < FREE_N : /^[xg]:\d$/.test(a) ? +a.slice(2) < 8 : a.length < 60000 && PHOTO.test(a)); }
  function pic(name){ return '<img class="emp" src="' + ABASE + name + '.webp" alt="" decoding="async">'; }
  function presetSvg(i){ return pic('a' + i); }
  /* exclusive emblems, bought with mana, the one currency of the platform (see core/hunter.js; once it was
     credits: +10 for every finished daily target, +100 for every friend
     who joined through your link). What a player owns is kept in their profile: {owned: ['x:0', ...], spent}. */
  var EXCL = [
    {price: 150, name: function(){ return T('Корона тени'); }},
    {price: 200, name: function(){ return T('Ледяной клинок'); }},
    {price: 250, name: function(){ return T('Золотой лев'); }},
    {price: 300, name: function(){ return T('Чёрный дракон'); }},
    {price: 400, name: function(){ return T('Грозовой орёл'); }},
    {price: 500, name: function(){ return T('Кровавая луна'); }},
    {price: 700, name: function(){ return T('Изумрудный змей'); }},
    {price: 1000, name: function(){ return T('Звёздный феникс'); }}
  ];
  function exclSvg(i){ return pic('x' + i); }
  /* gate emblems: not sold and not free, they are earned by clearing gates (in Study or Workouts).
     'g:0'..'g:5' a gate of rank E..S (or higher), 'g:6' a red gate, 'g:7' 50 gates in all. */
  var RANK_L = ['E', 'D', 'C', 'B', 'A', 'S'];
  var GATES = [0, 1, 2, 3, 4, 5, 6, 7];      /* E, D, C, B, A, S, red gate, gate lord */
  function gateSvg(i){ return pic('g' + i); }
  var GATE_LORD = 50;
  function gateName(i){ return i < 6 ? T('Врата ранга {0}', RANK_L[i]) : i === 6 ? T('Красные врата') : T('Владыка врат'); }
  function gateNeed(i){
    return i === 0 ? T('Пройди любые врата') : i < 6 ? T('Пройди врата ранга {0} или выше', RANK_L[i]) :
      i === 6 ? T('Пройди красные врата в Тренировках') : T('Пройди {0} врат', GATE_LORD);
  }
  /* [have, need] for each gate emblem */
  function gateProg(g){
    return GATES.map(function(_, i){
      if (i === 0) return [g.t, 1];
      if (i < 6){ var n = 0; for (var j = i; j < 6; j++) n += g.rk[j]; return [n, 1]; }
      return i === 6 ? [g.red, 1] : [g.t, GATE_LORD];
    });
  }
  function gatesWon(uid){ return gateProg(stats(uid).g).map(function(x, i){ return x[0] >= x[1] ? 'g:' + i : ''; }).filter(Boolean); }

  function owned(p){ return (p && Array.isArray(p.owned) ? p.owned : []).filter(function(x){ return /^x:\d$/.test(x) && +x.slice(2) < EXCL.length; }); }
  /* the wallet: Workouts' own mana + mana from Study XP + friends who joined, minus emblems bought */
  function credits(uid){ return HS.hunter ? HS.hunter.mana(uid) : 0; }
  /* av: 'p:<n>' (a ready-made emblem), 'x:<n>' (an exclusive one), a photo (data URL) or nothing (the first letter of the name) */
  function avatarHtml(av, name, cls){
    var inner;
    var ex = avatarOk(av) && av.charAt(0) === 'x', gt = avatarOk(av) && av.charAt(0) === 'g';
    if (avatarOk(av) && av.charAt(0) === 'p') inner = presetSvg(+av.slice(2));
    else if (ex) inner = exclSvg(+av.slice(2));
    else if (gt) inner = gateSvg(+av.slice(2));
    else if (avatarOk(av)) inner = '<img src="' + av + '" alt="">';
    else inner = '<b>' + esc((String(name || '?').trim().charAt(0) || '?').toUpperCase()) + '</b>';
    return '<span class="av' + (ex ? ' ex' : gt ? ' gt' : '') + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + inner + '</span>';
  }
  function avatarPicker(cur, name){
    var u = me(), p = prof(), have = owned(p), bal = u ? credits(u.id, p) : 0;
    var shop = EXCL.map(function(x, i){
      var v = 'x:' + i, mine = have.indexOf(v) >= 0, nm = x.name();
      return mine ? '<button type="button" class="avp ex" data-act="av-pick" data-id="' + v + '" aria-pressed="' + (cur === v) + '" aria-label="' + esc(nm) + '" title="' + esc(nm) + '">' + avatarHtml(v) + '<small>' + esc(nm) + '</small></button>'
        : '<button type="button" class="avp ex locked' + (bal >= x.price ? ' can' : '') + '" data-act="av-buy" data-id="' + v + '" aria-label="' + esc(T('{0}: купить за {1} маны', nm, x.price)) + '" title="' + esc(nm) + '">' + avatarHtml(v) +
          '<small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v10h-13z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>' + HS.num(x.price) + '</small></button>';
    }).join('');
    var excl = '<div class="exhead"><span class="lb">' + T('Эксклюзивные') + '</span><b class="cr">' + esc(T('Мана: {0}', HS.num(bal))) + '</b></div>' +
      '<p class="note">' + esc(T('Мана — общая валюта Системы. Её дают задания Тренировок, учёба (+1 за каждые {0} XP) и друзья, которые пришли по твоей ссылке (+{1}).', HS.hunter ? HS.hunter.STUDY_MANA_XP : 4, HS.hunter ? HS.hunter.FRIEND_MANA : 100)) + '</p>' +
      '<div class="avpick shop" role="group" aria-label="' + esc(T('Эксклюзивные')) + '">' + shop + '</div><div class="msg" id="shopMsg" role="status"></div>';
    var cells = FREE.map(function(i, n){
      var v = 'p:' + i;
      return '<button type="button" class="avp" data-act="av-pick" data-id="' + v + '" aria-pressed="' + (cur === v) + '" aria-label="' + esc(T('Эмблема {0}', n + 1)) + '">' + avatarHtml(v) + '</button>';
    }).join('');
    if (p.done && u) excl = '<span class="lb exl">' + T('Эмблемы врат') + '</span>' + gatePicker(u.id, cur, 'shopMsg') + excl;
    var photo = avatarOk(cur) && cur.charAt(0) === 'd';
    return '<div class="avpick" role="group" aria-label="' + esc(T('Аватар')) + '">' +
      '<button type="button" class="avp" data-act="av-pick" data-id="" aria-pressed="' + !avatarOk(cur) + '" aria-label="' + esc(T('Первая буква имени')) + '">' + avatarHtml('', name) + '</button>' + cells +
      '<label class="avp up' + (photo ? ' on' : '') + '" for="avFile" title="' + esc(T('Своё фото')) + '">' + (photo ? avatarHtml(cur) : '<span class="av"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span>') +
      '<small>' + T('Фото') + '</small></label><input type="file" id="avFile" accept="image/*" hidden></div>' + (p.done ? excl : '');
  }
  /* the gate emblems as buttons: earned ones are put on, locked ones say how to earn them */
  function gatePicker(uid, cur, msgId){
    var pr = gateProg(stats(uid).g);
    return '<div class="avpick gates" role="group" aria-label="' + esc(T('Эмблемы врат')) + '">' + GATES.map(function(_, i){
      var v = 'g:' + i, nm = gateName(i), ok = pr[i][0] >= pr[i][1];
      return ok ? '<button type="button" class="avp gt" data-act="av-pick" data-id="' + v + '" aria-pressed="' + (cur === v) + '" aria-label="' + esc(nm) + '" title="' + esc(nm) + '">' + avatarHtml(v) + '<small>' + esc(nm) + '</small></button>'
        : '<button type="button" class="avp gt locked" data-act="av-gate" data-id="' + i + '" data-msg="' + msgId + '" aria-label="' + esc(nm + ': ' + gateNeed(i)) + '" title="' + esc(gateNeed(i)) + '">' + avatarHtml(v) +
          '<small>' + ICO.lock + (pr[i][1] > 1 ? HS.num(pr[i][0]) + '/' + HS.num(pr[i][1]) : esc(i < 6 ? RANK_L[i] : '!')) + '</small></button>';
    }).join('') + '</div>';
  }
  /* buying: the first tap shows the price, the second one buys */
  function buy(btn, v){
    var u = me(), p = prof(), i = +v.slice(2), x = EXCL[i]; if (!u || !x || !ctx.buy) return;
    var bal = credits(u.id, p), msg = $('#shopMsg');
    if (bal < x.price){ if (msg){ msg.textContent = T('Не хватает маны: нужно {0}, у тебя {1}.', HS.num(x.price), HS.num(bal)); msg.className = 'msg bad'; } return; }
    if (!(btn.dataset.armed && Date.now() - +btn.dataset.armed < 4000)){
      btn.dataset.armed = Date.now();
      if (msg){ msg.textContent = T('«{0}» за {1} маны. Нажми ещё раз, чтобы купить.', x.name(), HS.num(x.price)); msg.className = 'msg'; }
      return;
    }
    ctx.buy(v, x.price, x.name());
  }
  /* a square crop of a picture as a JPEG data URL */
  function squareJpeg(src, size, q){
    return new Promise(function(res, rej){
      var img = new Image();
      img.onload = function(){
        var s = Math.min(img.naturalWidth, img.naturalHeight); if (!s) return rej(new Error('image'));
        var c = document.createElement('canvas'); c.width = c.height = size;
        var g = c.getContext('2d'); g.fillStyle = '#0b1038'; g.fillRect(0, 0, size, size);
        g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        res(c.toDataURL('image/jpeg', q));
      };
      img.onerror = function(){ rej(new Error('image')); };
      img.src = src;
    });
  }
  /* a picked photo -> {avatar: 160 px, small: 48 px for invite links} */
  function photoAvatar(file){
    if (!file || !/^image\//.test(file.type || '') || file.size > 25e6) return Promise.reject(new Error('image'));
    var url = URL.createObjectURL(file);
    return squareJpeg(url, 160, .84).then(function(big){
      URL.revokeObjectURL(url);
      return squareJpeg(big, 48, .7).then(function(small){ return {avatar: big, small: small}; });
    }, function(e){ URL.revokeObjectURL(url); throw e; });
  }

  /* ---------- numbers for the board, read from the two parts' saves ---------- */
  function stats(uid){
    var s = get(STUDY + ':' + uid) || {}, w = get(WORK + ':' + uid) || {};
    var t = today(), mon = weekStart(t), wx = 0, wt = 0, done = {};
    function inWeek(k){ return isKey(k) && k >= mon && k <= t; }
    var tt = 0;
    function hit(k){ done[k] = 1; tt++; if (inWeek(k)) wt++; }
    var xl = s.xpLog && typeof s.xpLog === 'object' ? s.xpLog : {};
    Object.keys(xl).forEach(function(k){ if (inWeek(k)) wx += +xl[k] || 0; });
    var sd = s.days && typeof s.days === 'object' ? s.days : {};
    Object.keys(sd).forEach(function(k){ if (sd[k] && sd[k].bonus && isKey(k)) hit(k); });
    (Array.isArray(w.history) ? w.history : []).forEach(function(h){
      if (!h || !isKey(h.d) || h.d === w.day) return;
      if (inWeek(h.d)) wx += +h.xp || 0;
      if (h.q || h.m) hit(h.d);
    });
    if (isKey(w.day)){ if (inWeek(w.day)) wx += +w.todayXp || 0; if ((w.quest && w.quest.claimed) || (w.mq && w.mq.d === w.day && w.mq.claimed)) hit(w.day); }
    var st = 0, k = done[t] ? t : addDays(t, -1);
    while (done[k] && st < 4000){ st++; k = addDays(k, -1); }
    var best = 0, run = 0, prev = '';
    Object.keys(done).sort().forEach(function(d){ run = prev && addDays(prev, 1) === d ? run + 1 : 1; prev = d; if (run > best) best = run; });
    /* gates: Study keeps gates.total and gates.rk (by rank E..S), Workouts gatesCleared, redCleared and gr (E..S, N) */
    var sg = s.gates && typeof s.gates === 'object' ? s.gates : {}, srk = Array.isArray(sg.rk) ? sg.rk : [], wrk = Array.isArray(w.gr) ? w.gr : [];
    var rk = RANK_L.map(function(_, i){ return num(srk[i], 1e6) + num(wrk[i], 1e6) + (i === 5 ? num(wrk[6], 1e6) : 0); });
    var gs = num(sg.total, 1e6), gw = num(w.gatesCleared, 1e6);
    var g = {t: Math.max(gs + gw, rk.reduce(function(a, b){ return a + b; }, 0)), s: gs, w: gw, red: num(w.redCleared, 1e6), rk: rk};
    return {wk: mon, wx: Math.max(0, Math.round(wx)), wt: wt, st: st, tx: Math.max(0, Math.round((+s.xp || 0) + (+w.totalXp || 0))), tt: tt, best: Math.max(best, st), g: g, today: !!done[t]};
  }

  /* ---------- this player's friends ---------- */
  function sKey(uid){ return NS + '-social-' + uid; }
  function cleanCard(c){
    if (!c || typeof c !== 'object') return null;
    var id = cleanId(c.id); if (!id) return null;
    return {v: 1, id: id, n: A.cleanName(c.n) || '?', a: avatarOk(c.a) ? c.a : '', wk: isKey(c.wk) ? c.wk : '',
      wx: num(c.wx, 1e8), wt: num(c.wt, 14), st: num(c.st, 1e5), tx: num(c.tx, 1e10), at: num(c.at, 9e15), inv: cleanId(c.inv)};
  }
  function load(uid){
    var s = get(sKey(uid)); if (!s || typeof s !== 'object') s = {};
    s.friends = (Array.isArray(s.friends) ? s.friends : []).map(function(f){
      var c = f && cleanCard(f.card); return c ? {id: c.id, card: c, since: num(f.since, 9e15), inv: f.inv === true, owe: f.owe === true} : null;
    }).filter(Boolean);
    s.invitedBy = cleanId(s.invitedBy);
    s.sort = ['wx', 'wt', 'st', 'tx'].indexOf(s.sort) >= 0 ? s.sort : 'wx';
    return s;
  }
  function bonusOf(s){ return Math.min(BONUS_MAX, BONUS_STEP * (s.friends.filter(function(f){ return f.inv; }).length + (s.invitedBy ? 1 : 0))); }
  function save(uid, s){ s.bonus = bonusOf(s); s.at = Date.now(); put(sKey(uid), s); return s; }

  /* ---------- links ---------- */
  function b64e(str){ var b = new TextEncoder().encode(str), out = ''; for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]); return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(str){ str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; var bin = atob(str), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }
  function siteUrl(){ return location.href.replace(/[?#].*$/, ''); }
  function linkFor(card){ return siteUrl() + '#join=' + b64e(JSON.stringify(card)); }
  /* a friend's link (or just its code) -> their card, or null */
  function readLink(text){
    var t = String(text || '').trim(), m = t.match(/#join=([A-Za-z0-9_-]{8,90000})/) || t.match(/^([A-Za-z0-9_-]{8,90000})$/);
    if (!m) return null;
    try{ return cleanCard(JSON.parse(b64d(m[1]))); }catch(e){ return null; }
  }

  /* ---------- the module ---------- */
  var ctx = null, view = {open: null, wopen: null, link: '', scope: 'friends', world: {k: 'wx', at: 0, rows: null, place: 0, err: '', busy: false}}, lastPub = 0, syncing = null;
  function me(){ return ctx && ctx.user(); }
  function changed(){ if (ctx && ctx.changed) ctx.changed(); }
  function prof(){ return (ctx && ctx.profile()) || {}; }
  function myCard(){
    var u = me(), p = prof(), st = stats(u.id), s = load(u.id);
    var a = avatarOk(p.avatar) && /^[pxg]:/.test(p.avatar) ? p.avatar : avatarOk(p.avatarSm) ? p.avatarSm : '';
    return {v: 1, id: u.id, n: p.name || u.name || '?', a: a, wk: st.wk, wx: st.wx, wt: st.wt, st: st.st, tx: st.tx, at: Date.now(), inv: s.invitedBy || '', pub: p.world !== false};
  }
  function myLink(){ return linkFor(myCard()); }

  /* add a friend from their card, or refresh their numbers. isNew: this player is joining through that card */
  function accept(card, isNew){
    var u = me(); card = cleanCard(card);
    if (!u || !card) return Promise.resolve({error: 'bad'});
    if (card.id === u.id) return Promise.resolve({error: 'self'});
    var s = load(u.id), f = s.friends.filter(function(x){ return x.id === card.id; })[0], added = !f;
    if (!f){ f = {id: card.id, card: card, since: Date.now(), inv: false, owe: !A.online && card.inv !== u.id}; s.friends.push(f); }   /* someone who joined through this player's link has them already */
    else if (card.at >= f.card.at) f.card = card;
    if (card.inv === u.id) f.inv = true;                          /* they joined through this player's link */
    if (isNew && !s.invitedBy && added) s.invitedBy = card.id;
    save(u.id, s); changed();
    var done = A.online && A.friendAdd ? A.friendAdd(u.id, card.id, !!isNew && s.invitedBy === card.id).then(function(){ return publish(true); }).catch(function(){}) : Promise.resolve();
    return done.then(function(){ return {added: added, friend: f, name: card.n}; });
  }
  function removeFriend(id){
    var u = me(); if (!u) return;
    var s = load(u.id); s.friends = s.friends.filter(function(f){ return f.id !== id; }); save(u.id, s); changed();
    if (A.online && A.friendRemove) A.friendRemove(u.id, id).catch(function(){});
  }
  /* online: send this player's card (at most once a minute unless forced) */
  function publish(force){
    var u = me();
    if (!A.online || !A.cardPut || !u || !prof().done) return Promise.resolve();
    if (!force && Date.now() - lastPub < 60000) return Promise.resolve();
    lastPub = Date.now();
    return A.cardPut(u.id, JSON.stringify(myCard())).catch(function(){});
  }
  /* online: the friend list and every friend's latest card */
  /* quiet = the regular check while Friends is open: the card is sent at most once a minute,
     and the answer says whether anything on the board changed */
  function sync(quiet){
    var u = me();
    if (!A.online || !A.friendsList || !u) return Promise.resolve(false);
    if (syncing) return syncing;
    var before = JSON.stringify(load(u.id).friends);
    var s0 = load(u.id), claim = s0.invitedBy && !s0.invOk && A.verified && A.verified() && A.friendAdd
      ? A.friendAdd(u.id, s0.invitedBy, true).then(function(){ var s1 = load(u.id); s1.invOk = true; save(u.id, s1); }).catch(function(){}) : Promise.resolve();
    syncing = claim.then(function(){ return publish(!quiet); }).then(function(){ return A.friendsList(u.id); }).then(function(list){
      return Promise.all(list.map(function(x){
        return A.cardGet(x.id).then(function(d){
          var c = null; try{ c = d && cleanCard(JSON.parse(d.json)); }catch(e){}
          if (c) ['wx', 'wt', 'st', 'tx'].forEach(function(k){ if (typeof d[k] === 'number') c[k] = d[k]; });   /* checked by the server rules */
          return {x: x, card: c};
        }).catch(function(){ return {x: x, card: null}; });
      }));
    }).then(function(rows){
      var s = load(u.id), old = {};
      s.friends.forEach(function(f){ old[f.id] = f; });
      s.friends = rows.map(function(r){
        var o = old[r.x.id], c = r.card || (o && o.card);
        return c && c.id === r.x.id ? {id: c.id, card: c, since: r.x.at || (o && o.since) || Date.now(), inv: r.x.inv, owe: false} : null;
      }).filter(Boolean);
      var now = JSON.stringify(s.friends);
      if (now === before && quiet) return false;
      save(u.id, s); changed();
      return true;
    }).catch(function(){ return false; }).then(function(v){ syncing = null; return v; });
    return syncing;
  }

  /* an invite link opened before signing in waits here until the new player has finished the questions */
  function setPending(card){ put(KEY_INVITE, {card: card, at: Date.now()}); }
  function pending(){ var p = get(KEY_INVITE); var c = p && Date.now() - (+p.at || 0) < 7 * 864e5 ? cleanCard(p.card) : null; if (!c) del(KEY_INVITE); return c; }
  function takePending(){ var c = pending(); del(KEY_INVITE); return c; }
  /* #join=... in the address: read it once and take it out of the address */
  function fromAddress(){
    var m = location.hash.match(/^#join=([A-Za-z0-9_-]+)/); if (!m) return null;
    try{ history.replaceState(null, '', location.href.replace(/#.*$/, '')); }catch(e){}
    return readLink('#join=' + m[1]);
  }

  /* ---------- the Friends screen ---------- */
  var METRICS = function(){ return {
    wx: {name: T('Опыт за неделю'), short: T('XP за неделю'), unit: 'XP'},
    wt: {name: T('Цели за неделю'), short: T('Цели'), unit: ''},
    st: {name: T('Серия дней'), short: T('Серия'), unit: ''},
    tx: {name: T('Опыт за всё время'), short: T('Всего XP'), unit: 'XP'}
  }; };
  /* a friend's weekly numbers count only for the week they were sent in */
  function val(c, k){ if ((k === 'wx' || k === 'wt') && c.wk !== weekStart(today())) return 0; return +c[k] || 0; }
  function ago(at){
    var d = Math.floor((Date.now() - at) / 864e5);
    if (!at) return '';
    if (d <= 0) return T('обновлено сегодня');
    if (d === 1) return T('обновлено вчера');
    return T('обновлено {0} {1} назад', d, HS.plural(d, 'день', 'дня', 'дней'));
  }
  function weekLeft(){
    var end = parse(addDays(weekStart(today()), 7)); end.setHours(0, 0, 0, 0);
    var ms = Math.max(0, end - Date.now()), d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5);
    return T('{0} д {1} ч', d, h);
  }
  function rows(){
    var u = me(), s = load(u.id), mine = myCard();
    var list = [{me: true, card: mine}].concat(s.friends.map(function(f){ return {me: false, card: f.card, f: f}; }));
    var k = s.sort;
    list.sort(function(a, b){ return val(b.card, k) - val(a.card, k) || (b.me ? 1 : 0) - (a.me ? 1 : 0) || a.card.n.localeCompare(b.card.n); });
    return {s: s, list: list, k: k, mine: mine};
  }
  var ICO = {
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v10h-13z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    fire: '<svg viewBox="0 0 24 24" aria-hidden="true" class="fi"><path d="M12 22c-4.2 0-7-2.8-7-6.6 0-3.9 3.2-5.9 3.8-10 2.6 1.6 3.9 3.9 4.1 5.8 1-1 1.6-2.4 1.7-3.7 2.6 2 4.4 5 4.4 7.9 0 3.8-2.8 6.6-7 6.6z" fill="currentColor"/></svg>'
  };
  function render(){
    var el = $('#friends'); if (!el || !me()) return;
    var typed = ($('#frPaste') || {}).value || '';
    var r = rows(), M = METRICS(), k = r.k, top = Math.max(1, val(r.list[0].card, k)), u = me();
    var board = r.list.map(function(x, i){
      var c = x.card, v = val(c, k), pct = Math.round(v / top * 100), place = i + 1;
      return '<li><button class="brow' + (x.me ? ' mine' : '') + (place <= 3 && v > 0 ? ' p' + place : '') + '" data-act="fr-open" data-id="' + esc(c.id) + '">' +
        '<span class="pos">' + place + '</span>' + avatarHtml(c.a, c.n) +
        '<span class="who"><b translate="no">' + esc(c.n) + (x.me ? ' <em>' + T('ты') + '</em>' : '') + '</b>' +
        '<small>' + ICO.fire + HS.num(val(c, 'st')) + ' · ' + esc(T('целей: {0}', val(c, 'wt'))) + (x.me ? '' : ' · ' + esc(ago(c.at))) + '</small></span>' +
        '<span class="val"><b>' + HS.num(v) + '</b>' + (M[k].unit ? '<small>' + M[k].unit + '</small>' : '') + '</span>' +
        '<i class="meter"><i style="width:' + pct + '%"></i></i></button></li>';
    }).join('');
    var lonely = r.s.friends.length === 0;
    var owe = r.s.friends.filter(function(f){ return f.owe; });
    var bonus = bonusOf(r.s), invited = r.s.friends.filter(function(f){ return f.inv; }).length;
    view.link = myLink();
    var scope = '<div class="chips scope" role="tablist" aria-label="' + esc(T('Рейтинг')) + '">' + [['friends', T('Друзья')], ['world', T('Весь мир')]].map(function(x){
      return '<button class="chip" role="tab" data-act="fr-scope" data-id="' + x[0] + '" aria-selected="' + (view.scope === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
    el.innerHTML = '<div class="fr">' + scope + (view.scope === 'world' ? worldHtml() :
      '<section class="win battle"><div class="win-h"><span class="tt">' + T('Сравни прогресс') + '</span><span class="r">' + esc(T('Конец через {0}', weekLeft())) + '</span></div>' +
        '<div class="win-b"><div class="chips sortby" role="group" aria-label="' + esc(T('Сортировка')) + '">' + ['wx', 'wt', 'st', 'tx'].map(function(m){
          return '<button class="chip" data-act="fr-sort" data-id="' + m + '" aria-pressed="' + (m === k) + '">' + esc(M[m].short) + '</button>'; }).join('') + '</div>' +
        '<ol class="board">' + board + '</ol>' +
        (lonely ? '<p class="note empty">' + T('Пока здесь только ты. Пригласи друзей: кто наберёт больше опыта за неделю, тот и победил.') + '</p>' : '<p class="note">' + T('Нажми на друга, чтобы сравнить вас один на один.') + (A.online ? '' : ' ' + T('Цифры друга обновляются, когда он присылает новую ссылку.')) + '</p>') +
      '</div></section>') +
      (owe.length ? '<section class="win alert"><div class="win-b"><p>' + esc(T('Отправь свою ссылку: {0}. Тогда ты появишься и в их таблице.', owe.map(function(f){ return f.card.n; }).join(', '))) + '</p>' +
        '<div class="row"><button class="btn solid grow" data-act="fr-share">' + ICO.share + T('Отправить ссылку') + '</button><button class="btn" data-act="fr-owe-ok">' + T('Готово') + '</button></div></div></section>' : '') +
      '<section class="win invite"><div class="win-h"><span class="tt">' + T('Пригласи друзей') + '</span><span class="r">' + esc(T('бонус +{0}%', bonus)) + '</span></div><div class="win-b">' +
        '<div class="bonus"><b>+' + bonus + '%</b><span>' + esc(T('к опыту за выполненную дневную цель')) + '<i class="meter"><i style="width:' + Math.round(bonus / BONUS_MAX * 100) + '%"></i></i><small>' + esc(T('Пришли по твоей ссылке: {0}. Максимум +{1}%.', invited, BONUS_MAX)) + '</small></span></div>' +
        '<p class="note">' + esc(T('Каждый друг, который зарегистрируется по твоей ссылке, даёт +{0}% опыта за каждую выполненную дневную цель в Учёбе и Тренировках. Друг тоже получает +{0}%.', BONUS_STEP)) + '</p>' +
        '<div class="row"><button class="btn solid grow" data-act="fr-share">' + ICO.share + T('Пригласить') + '</button><button class="btn grow" data-act="fr-copy">' + ICO.copy + T('Копировать') + '</button></div>' +
        '<input class="linkbox" id="frLink" readonly value="' + esc(view.link) + '" aria-label="' + esc(T('Твоя ссылка')) + '" translate="no">' +
        '<div class="msg" id="frMsg" role="status"></div>' +
      '</div></section>' +
      '<section class="win add"><div class="win-h"><span class="tt">' + T('Добавить друга') + '</span></div><div class="win-b">' +
        '<div class="row"><input class="grow" type="text" id="frPaste" placeholder="' + esc(T('Вставь ссылку друга')) + '" autocomplete="off" spellcheck="false"><button class="btn" data-act="fr-add">' + T('Добавить') + '</button></div>' +
        '<p class="note">' + (A.online ? T('Онлайн: цифры друзей обновляются сами.') : T('Аккаунты хранятся на этом устройстве, поэтому цифры друга обновляются, когда он присылает свою ссылку заново. С онлайн-аккаунтами таблица обновляется сама.')) + '</p>' +
      '</div></section>' +
    '</div>';
    if (typed) $('#frPaste').value = typed;
    if (view.open) duel(view.open);
  }
  function duel(id){
    var r = rows(), you = r.mine, f = r.s.friends.filter(function(x){ return x.id === id; })[0];
    var box = $('#duel'); if (!box) return;
    if (!f){ box.hidden = true; view.open = null; return; }
    view.open = id;
    var them = f.card, M = METRICS(), score = [0, 0];
    var lines = ['wx', 'wt', 'st', 'tx'].map(function(k){
      var a = val(you, k), b = val(them, k), max = Math.max(1, a, b);
      if (a > b) score[0]++; else if (b > a) score[1]++;
      return '<div class="dl"><div class="dn">' + esc(M[k].name) + '</div>' +
        '<div class="dv' + (a > b ? ' win' : '') + '"><b>' + HS.num(a) + '</b><i class="meter l"><i style="width:' + Math.round(a / max * 100) + '%"></i></i></div>' +
        '<div class="dv r' + (b > a ? ' win' : '') + '"><i class="meter"><i style="width:' + Math.round(b / max * 100) + '%"></i></i><b>' + HS.num(b) + '</b></div></div>';
    }).join('');
    var verdict = score[0] > score[1] ? T('Ты впереди') : score[0] < score[1] ? T('{0} впереди', them.n) : T('Ничья');
    box.innerHTML = '<div class="sheet-win duel-win"><div class="sh-h"><h2 id="duelTitle">' + T('Дуэль') + '</h2><button class="x" data-act="fr-close" aria-label="' + esc(T('Закрыть')) + '"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg></button></div>' +
      '<div class="duel"><div class="vs"><div class="side">' + avatarHtml(you.a, you.n, 'xl') + '<b translate="no">' + esc(you.n) + '</b></div><div class="mid"><span class="score">' + score[0] + ' : ' + score[1] + '</span><span class="verdict' + (score[0] > score[1] ? ' up' : score[0] < score[1] ? ' down' : '') + '" translate="no">' + esc(verdict) + '</span></div>' +
      '<div class="side">' + avatarHtml(them.a, them.n, 'xl') + '<b translate="no">' + esc(them.n) + '</b></div></div>' + lines +
      '<p class="note">' + esc(ago(them.at)) + (f.inv ? ' · ' + esc(T('по твоему приглашению')) : r.s.invitedBy === them.id ? ' · ' + esc(T('ты здесь по приглашению друга')) : '') + '</p>' +
      '<div class="row"><button class="btn solid grow" data-act="fr-share">' + ICO.share + T('Отправить мою ссылку') + '</button><button class="btn warn grow" data-act="fr-remove" data-id="' + esc(them.id) + '">' + T('Удалить из друзей') + '</button></div></div></div>';
    box.hidden = false;
  }
  function share(){
    var url = myLink(), text = T('Сразимся в Hunter System? Кто наберёт больше опыта за неделю. Моя ссылка:');
    var inp = $('#frLink'); if (inp) inp.value = url;
    if (navigator.share && /^https:$/.test(location.protocol)){
      return navigator.share({title: 'Hunter System', text: text, url: url}).then(function(){ return 'shared'; }, function(e){ return e && e.name === 'AbortError' ? 'cancel' : copy(); });
    }
    return copy();
  }
  function copy(){
    var url = myLink(), inp = $('#frLink'); if (inp){ inp.value = url; }
    var done = function(){ say(T('Ссылка скопирована. Отправь её другу.'), 'good'); return 'copied'; };
    var manual = function(){ if (inp){ inp.focus(); inp.select(); } say(T('Скопируй ссылку из поля выше.')); return 'shown'; };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(url).then(done, function(){
      try{ if (inp){ inp.select(); if (document.execCommand('copy')) return done(); } }catch(e){}
      return manual();
    });
    return Promise.resolve(manual());
  }
  function say(text, cls){ var m = $('#frMsg'); if (m){ m.textContent = text; m.className = 'msg' + (cls ? ' ' + cls : ''); } }
  function addFromText(text){
    var card = readLink(text);
    if (!card){ say(T('Это не ссылка Hunter System.'), 'bad'); return; }
    accept(card, false).then(function(r){
      if (r.error === 'self'){ say(T('Это твоя собственная ссылка.'), 'bad'); return; }
      var inp = $('#frPaste'); if (inp) inp.value = '';
      render();
      ctx.toast(r.added ? T('{0} теперь в друзьях', card.n) : T('Цифры {0} обновлены', card.n));
    });
  }

  document.addEventListener('click', function(e){
    var sb = e.target.closest('[data-act="av-buy"]'); if (sb && me()){ buy(sb, sb.dataset.id); return; }
    var gb = e.target.closest('[data-act="av-gate"]');
    if (gb && me()){ var m = document.getElementById(gb.dataset.msg); if (m){ m.textContent = gateName(+gb.dataset.id) + ': ' + gateNeed(+gb.dataset.id); m.className = 'msg'; } return; }
    var b = e.target.closest('[data-act^="fr-"]'); if (!b || !me()) return;
    var id = b.dataset.id, u = me();
    switch (b.dataset.act){
      case 'fr-sort': { var s = load(u.id); s.sort = id; save(u.id, s); render(); break; }
      case 'fr-scope': view.scope = id === 'world' ? 'world' : 'friends'; render(); if (view.scope === 'world') worldLoad(); break;
      case 'fr-wsort': if (view.world.k !== id){ view.world.k = id === 'tx' ? 'tx' : 'wx'; view.world.rows = null; } render(); break;
      case 'fr-open': if (id !== u.id) duel(id); break;
      case 'fr-close': view.open = null; wclose(); break;
      case 'fr-wopen': if (id !== u.id) wplayer(id); break;
      case 'fr-hide': hideOne(view.wopen); ctx.toast(T('Игрок скрыт')); break;
      case 'fr-report': wplayer(view.wopen, 'why'); break;
      case 'fr-wback': wplayer(view.wopen); break;
      case 'fr-why': sendReport(id); break;
      case 'fr-unhide': if (ctx.hide) ctx.hide(null, false); render(); ctx.toast(T('Скрытые игроки снова видны')); break;
      case 'fr-share': share(); break;
      case 'fr-card': rankCard(); break;
      case 'fr-cshare': cardShare(); break;
      case 'fr-csave': cardSave(); break;
      case 'fr-copy': copy(); break;
      case 'fr-add': addFromText(($('#frPaste') || {}).value); break;
      case 'fr-owe-ok': { var s2 = load(u.id); s2.friends.forEach(function(f){ f.owe = false; }); save(u.id, s2); render(); break; }
      case 'fr-remove':
        if (b.dataset.armed && Date.now() - +b.dataset.armed < 4000){ removeFriend(id); view.open = null; $('#duel').hidden = true; render(); ctx.toast(T('Друг удалён')); }
        else { b.dataset.armed = Date.now(); b.textContent = T('Нажми ещё раз, чтобы удалить'); }
        break;
    }
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Enter' && e.target && e.target.id === 'frPaste'){ e.preventDefault(); addFromText(e.target.value); }
    if (e.key === 'Escape' && $('#duel') && !$('#duel').hidden){ view.open = null; wclose(); }
  });

  /* ---------- the world leaderboard (online accounts only) ---------- */
  var WORLD_N = 100;
  function worldLoad(force){
    var w = view.world, u = me();
    if (!A.online || !A.worldTop || !u || w.busy) return;
    if (!force && w.rows && Date.now() - w.at < 60000) return;
    w.busy = true; w.err = '';
    var k = w.k, wk = weekStart(today()), mine = stats(u.id)[k] || 0;
    publish(true).then(function(){
      return Promise.all([A.worldTop(k, wk, WORLD_N), A.worldPlace ? A.worldPlace(k, wk, mine).catch(function(){ return 0; }) : 0]);
    }).then(function(r){
      w.rows = r[0].map(function(d){
        var c = null; try{ c = cleanCard(JSON.parse(d.json)); }catch(e){}
        if (c) ['wx', 'wt', 'st', 'tx'].forEach(function(m){ if (typeof d[m] === 'number') c[m] = d[m]; });
        return c;
      }).filter(Boolean);
      w.place = r[1]; w.at = Date.now();
    }, function(e){ w.err = String(e && e.code || e && e.message || 'error'); w.rows = w.rows || []; })
      .then(function(){ w.busy = false; if (view.scope === 'world') render(); });
  }
  function worldHtml(){
    var w = view.world, u = me(), M = METRICS(), k = w.k;
    var sort = '<div class="chips sortby" role="group" aria-label="' + esc(T('Сортировка')) + '">' + ['wx', 'tx'].map(function(m){
      return '<button class="chip" data-act="fr-wsort" data-id="' + m + '" aria-pressed="' + (m === k) + '">' + esc(M[m].short) + '</button>'; }).join('') + '</div>';
    var head = '<section class="win world"><div class="win-h"><span class="tt">' + T('Мировой рейтинг') + '</span><span class="r">' +
      esc(k === 'wx' ? T('Конец через {0}', weekLeft()) : T('Всё время')) + '</span></div><div class="win-b">';
    if (!A.online) return head + '<p class="note empty">' + T('Мировой рейтинг работает с онлайн-аккаунтами: здесь соревнуются все игроки Hunter System. Сейчас аккаунты хранятся только на этом устройстве.') + '</p></div></section>';
    if (prof().world === false) return head + sort + '<p class="note empty">' + T('Ты скрыл себя из мирового рейтинга. Включить можно в Настройках.') + '</p></div></section>';
    if (!w.rows){ worldLoad(); return head + sort + '<p class="note">' + T('Загружаю рейтинг…') + '</p></div></section>'; }
    if (Date.now() - w.at > 60000) worldLoad();
    var list = w.rows, top = Math.max(1, list.length ? val(list[0], k) : 1), meIn = false, hid = hiddenIds();
    var rowHtml = function(c, place, mine){
      var v = val(c, k), tag = mine ? 'div' : 'button';
      return '<li><' + tag + ' class="brow' + (mine ? ' mine' : '') + (place <= 3 && v > 0 ? ' p' + place : '') + '"' +
        (mine ? '' : ' data-act="fr-wopen" data-id="' + esc(c.id) + '"') + '>' +
        '<span class="pos">' + place + '</span>' + avatarHtml(c.a, c.n) +
        '<span class="who"><b translate="no">' + esc(c.n) + (mine ? ' <em>' + T('ты') + '</em>' : '') + '</b>' +
        '<small>' + ICO.fire + HS.num(val(c, 'st')) + ' · ' + esc(T('целей: {0}', val(c, 'wt'))) + '</small></span>' +
        '<span class="val"><b>' + HS.num(v) + '</b><small>XP</small></span>' +
        '<i class="meter"><i style="width:' + Math.round(v / top * 100) + '%"></i></i></' + tag + '></li>';
    };
    var rows = list.map(function(c, i){
      var mine = c.id === u.id; if (mine) meIn = true;
      return !mine && hid.indexOf(c.id) >= 0 ? '' : rowHtml(c, i + 1, mine);
    }).join('');
    if (!meIn && w.place){ var my = myCard(); rows += '<li class="gap" aria-hidden="true">…</li>' + rowHtml(my, w.place, true); }
    return head + sort + (w.err ? '<p class="msg bad">' + esc(T('Рейтинг сейчас недоступен. Попробуй позже.')) + '</p>' : '') +
      (list.length ? '<ol class="board world">' + rows + '</ol>' : '<p class="note empty">' + T('Пока никого нет. Стань первым!') + '</p>') +
      '<p class="note">' + esc(T('Топ-{0} игроков со всего мира. Обновляется раз в минуту. Скрыть себя можно в Настройках.', WORLD_N)) + ' ' +
        esc(T('Нажми на игрока, чтобы скрыть его или пожаловаться.')) + '</p>' +
      (hid.length ? '<p class="note">' + esc(T('Скрытых игроков: {0}.', hid.length)) + ' <button class="linkbtn" data-act="fr-unhide">' + T('Показать снова') + '</button></p>' : '') +
      '</div></section>';
  }
  /* players this player hid from the world board (kept in the profile, so every device hides them) */
  function hiddenIds(){ var h = prof().hidden; return Array.isArray(h) ? h.map(cleanId).filter(Boolean) : []; }
  var WHY = function(){ return [['name', T('Плохое имя')], ['pic', T('Плохая картинка')], ['cheat', T('Нечестный опыт')], ['other', T('Другое')]]; };
  /* the window for another player on the world board: hide them, or report them */
  function wplayer(id, step){
    var c = (view.world.rows || []).filter(function(x){ return x.id === id; })[0], box = $('#duel');
    if (!box) return;
    if (!c){ box.hidden = true; view.wopen = null; return; }
    view.wopen = id;
    var body = step === 'why'
      ? '<p class="note">' + T('Что не так с этим игроком?') + '</p><div class="chips why">' + WHY().map(function(x){
          return '<button class="chip" data-act="fr-why" data-id="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
        '<p class="note">' + T('Мы проверим жалобу. Этот игрок тоже исчезнет из твоего рейтинга.') + '</p>' +
        '<div class="msg" id="wMsg" role="status"></div><div class="row"><button class="btn grow" data-act="fr-wback">' + T('Назад') + '</button></div>'
      : '<div class="row"><button class="btn grow" data-act="fr-hide">' + T('Скрыть игрока') + '</button><button class="btn warn grow" data-act="fr-report">' + T('Пожаловаться') + '</button></div>' +
        '<p class="note">' + T('Скрытый игрок пропадёт из твоего мирового рейтинга. Вернуть его можно под рейтингом.') + '</p>';
    box.innerHTML = '<div class="sheet-win duel-win"><div class="sh-h"><h2 id="duelTitle">' + T('Игрок') + '</h2><button class="x" data-act="fr-close" aria-label="' + esc(T('Закрыть')) + '"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg></button></div>' +
      '<div class="duel"><div class="vs one"><div class="side">' + avatarHtml(c.a, c.n, 'xl') + '<b translate="no">' + esc(c.n) + '</b>' +
        '<small class="note">' + ICO.fire + HS.num(val(c, 'st')) + ' · ' + HS.num(val(c, 'tx')) + ' XP</small></div></div>' + body + '</div></div>';
    box.hidden = false;
  }
  function wclose(){ view.wopen = null; var b = $('#duel'); if (b) b.hidden = true; }
  function hideOne(id){ if (ctx.hide) ctx.hide(id, true); wclose(); render(); }
  function sendReport(why){
    var u = me(), id = view.wopen, c = (view.world.rows || []).filter(function(x){ return x.id === id; })[0];
    if (!u || !c || !A.report) return;
    var m = $('#wMsg'), chips = Array.prototype.slice.call(document.querySelectorAll('#duel [data-act="fr-why"]'));
    if (m){ m.textContent = T('Отправляю…'); m.className = 'msg'; }
    chips.forEach(function(b){ b.disabled = true; });
    A.report(u.id, id, why, c.n, c.a).then(function(r){
      hideOne(id);
      ctx.toast(r === 'again' ? T('Ты уже жаловался на этого игрока. Он скрыт.') : T('Спасибо. Мы проверим этого игрока. Он скрыт.'));
    }, function(){
      chips.forEach(function(b){ b.disabled = false; });
      if (m){ m.textContent = T('Не получилось отправить. Проверь интернет и попробуй ещё раз.'); m.className = 'msg bad'; }
    });
  }

  /* ---------- "share my rank": a picture of this player's status, with the invite link beside it ---------- */
  var CARD_FILE = 'hunter-system-rank.png';
  function loadPic(src){ return new Promise(function(res){ if (!src){ res(null); return; } var i = new Image(); i.onload = function(){ res(i); }; i.onerror = function(){ res(null); }; i.src = src; }); }
  function avatarSrc(a){
    if (!avatarOk(a)) return '';
    var t = a.charAt(0), n = +a.slice(2);
    return t === 'p' ? ABASE + 'a' + n + '.webp' : t === 'x' ? ABASE + 'x' + n + '.webp' : t === 'g' ? ABASE + 'g' + n + '.webp' : a;
  }
  /* this week's world place, if the player is on the world board; 0 when unknown (offline, hidden, no XP this week, slow) */
  function placeNow(uid){
    var w = view.world, mine = stats(uid).wx;
    if (!A.online || !A.worldPlace || prof().world === false || !mine) return Promise.resolve(0);
    if (w.k === 'wx' && w.place && Date.now() - w.at < 60000) return Promise.resolve(w.place);
    var ask = publish(true).then(function(){ return A.worldPlace('wx', weekStart(today()), mine); }).then(function(p){ return +p || 0; }, function(){ return 0; });
    return Promise.race([ask, new Promise(function(res){ setTimeout(function(){ res(0); }, 4000); })]);
  }
  function round(c, x, y, w, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* the largest font size (down to min) at which text fits in maxW */
  function fit(c, text, weight, size, min, maxW, F){ do { c.font = weight + ' ' + size + 'px ' + F; } while (c.measureText(text).width > maxW && --size > min); return text; }
  function cut(c, text, maxW){ text = String(text); if (c.measureText(text).width <= maxW) return text; while (text.length > 1 && c.measureText(text + '…').width > maxW) text = text.slice(0, -1); return text + '…'; }
  function drawCard(uid, place){
    var H = HS.hunter, h = H.info(uid), R = h.rank, st = stats(uid), p = prof(), u = me(), name = p.name || u.name || '?';
    var W = 1080, HT = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = HT;
    var c = cv.getContext('2d'), F = "'Montserrat','Noto Sans Devanagari','Microsoft YaHei','PingFang SC',system-ui,sans-serif";
    var up = function(s){ try{ return s.toLocaleUpperCase(HS.locale); }catch(e){ return s.toUpperCase(); } };
    var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('900 40px "Montserrat"'), document.fonts.load('700 40px "Montserrat"')]).catch(function(){}) : Promise.resolve();
    var av = avatarOk(p.avatar) && /^[pxg]:/.test(p.avatar) ? p.avatar : avatarOk(p.avatarSm) ? p.avatarSm : p.avatar;
    return fonts.then(function(){ return Promise.all([loadPic(R.img), loadPic(avatarSrc(av)), loadPic(ABASE.replace(/avatars\/$/, '') + 'logo.webp')]); }).then(function(img){
      var emb = img[0], face = img[1], logo = img[2], g;
      c.fillStyle = '#040a1e'; c.fillRect(0, 0, W, HT);
      c.strokeStyle = 'rgba(120,150,255,.06)'; c.lineWidth = 1;
      for (var x = 0; x <= W; x += 60){ c.beginPath(); c.moveTo(x, 0); c.lineTo(x, HT); c.stroke(); }
      for (var y = 0; y <= HT; y += 60){ c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      g = c.createRadialGradient(W / 2, 420, 40, W / 2, 420, 640); g.addColorStop(0, R.c + '55'); g.addColorStop(1, 'rgba(4,10,30,0)'); c.fillStyle = g; c.fillRect(0, 0, W, HT);
      /* frame with corner brackets */
      c.strokeStyle = R.c; c.lineWidth = 3; c.shadowColor = R.c; c.shadowBlur = 24; round(c, 40, 40, W - 80, HT - 80, 18); c.stroke();
      c.lineWidth = 8; [[40, 40, 1, 1], [W - 40, 40, -1, 1], [40, HT - 40, 1, -1], [W - 40, HT - 40, -1, -1]].forEach(function(k){ c.beginPath(); c.moveTo(k[0], k[1] + 70 * k[3]); c.lineTo(k[0], k[1]); c.lineTo(k[0] + 70 * k[2], k[1]); c.stroke(); });
      c.shadowBlur = 0;
      /* top line: logo, name of the app, date */
      if (logo) c.drawImage(logo, 84, 78, 64, 64);
      c.fillStyle = '#fff'; c.font = '900 38px ' + F; c.textBaseline = 'middle'; c.fillText('HUNTER SYSTEM', logo ? 166 : 84, 112);
      c.textAlign = 'right'; c.fillStyle = '#8ea3c4'; c.font = '600 24px ' + F;
      var date = ''; try{ date = new Date().toLocaleDateString(HS.locale, {day: '2-digit', month: '2-digit', year: 'numeric'}); }catch(e){}
      c.fillText(date, W - 84, 112); c.textAlign = 'center';
      /* the rank emblem, rank and level */
      if (emb){ c.shadowColor = R.c; c.shadowBlur = 70; c.drawImage(emb, W / 2 - 190, 200, 380, 380); c.shadowBlur = 0; }
      c.fillStyle = R.c; c.shadowColor = R.c; c.shadowBlur = 30; fit(c, up(T('Ранг {0}', R.k)), 900, 96, 40, W - 200, F); c.fillText(up(T('Ранг {0}', R.k)), W / 2, 668); c.shadowBlur = 0;
      c.fillStyle = '#fff'; var lv = up(T('Уровень')) + ' ' + h.level; fit(c, lv, 800, 54, 28, W - 200, F); c.fillText(lv, W / 2, 752);
      var bx = 160, bw = W - 320, by = 800;
      round(c, bx, by, bw, 18, 9); c.fillStyle = 'rgba(120,150,255,.16)'; c.fill();
      if (h.pct > 0){ round(c, bx, by, Math.max(18, bw * Math.min(1, h.pct)), 18, 9); c.fillStyle = R.c; c.shadowColor = R.c; c.shadowBlur = 16; c.fill(); c.shadowBlur = 0; }
      c.font = '600 24px ' + F; c.fillStyle = '#8ea3c4'; c.textAlign = 'left'; c.fillText(T('Опыт {0} / {1}', HS.num(h.cur), HS.num(h.need)), bx, by + 50);
      c.textAlign = 'right'; c.fillText(T('до LV {0}', h.level + 1), bx + bw, by + 50);
      /* the player */
      var ax = 220, ay = 966, ar = 62;
      c.save(); c.beginPath(); c.arc(ax, ay, ar + 5, 0, 7); c.fillStyle = R.c; c.shadowColor = R.c; c.shadowBlur = 24; c.fill(); c.restore();
      c.save(); c.beginPath(); c.arc(ax, ay, ar, 0, 7); c.clip(); c.fillStyle = '#0a1840'; c.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
      if (face){ var s = Math.max(ar * 2 / face.width, ar * 2 / face.height); c.drawImage(face, ax - face.width * s / 2, ay - face.height * s / 2, face.width * s, face.height * s); }
      else { c.fillStyle = '#fff'; c.font = '800 60px ' + F; c.textAlign = 'center'; c.fillText((String(name).trim().charAt(0) || '?').toUpperCase(), ax, ay + 4); }
      c.restore();
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '800 54px ' + F; c.fillText(cut(c, name, W - 420), 312, place ? 944 : 966);
      if (place){ c.fillStyle = R.c; fit(c, T('Место в мире за неделю: {0}', '#' + HS.num(place)), 700, 30, 20, W - 420, F); c.fillText(T('Место в мире за неделю: {0}', '#' + HS.num(place)), 312, 996); }
      /* four numbers */
      var nums = [[HS.num(st.tx), T('Всего XP')], [HS.num(st.wx), T('XP за неделю')], [HS.num(st.best), T('лучшая серия')], [HS.num(st.g.t), T('врат пройдено')]];
      var gx = 80, gw = (W - 160 - 3 * 16) / 4;
      nums.forEach(function(n, i){
        var x0 = gx + i * (gw + 16), y0 = 1070;
        round(c, x0, y0, gw, 132, 12); c.fillStyle = 'rgba(57,194,255,.07)'; c.fill(); c.strokeStyle = R.c + '66'; c.lineWidth = 2; c.stroke();
        c.textAlign = 'center'; c.fillStyle = '#fff'; fit(c, n[0], 900, 50, 26, gw - 24, F); c.fillText(n[0], x0 + gw / 2, y0 + 56);
        c.fillStyle = '#8ea3c4'; var lb = up(n[1]); fit(c, lb, 700, 20, 13, gw - 20, F); c.fillText(lb, x0 + gw / 2, y0 + 102);
      });
      /* the challenge and where to play */
      c.textAlign = 'center'; c.fillStyle = '#fff'; var ch = T('Догонишь меня?'); fit(c, ch, 800, 38, 24, W - 200, F); c.fillText(ch, W / 2, 1252);
      c.fillStyle = R.c; c.font = '700 26px ' + F; c.fillText(siteUrl().replace(/^https?:\/\//, '').replace(/\/(index\.html)?$/, ''), W / 2, 1294);
      return cv;
    });
  }
  function canShareFiles(){
    try{ return !!(navigator.canShare && /^https:$/.test(location.protocol) && navigator.canShare({files: [new File([new Blob(['x'], {type: 'image/png'})], CARD_FILE, {type: 'image/png'})]})); }catch(e){ return false; }
  }
  function rankCard(){
    var u = me(); if (!u || view.card === 'busy') return;
    view.card = 'busy'; ctx.toast(T('Рисую карточку…'));
    placeNow(u.id).then(function(place){ return drawCard(u.id, place); }).then(function(cv){
      return new Promise(function(res, rej){ cv.toBlob(function(b){ if (b) res(b); else rej(new Error('blob')); }, 'image/png'); });
    }).then(function(blob){
      var box = $('#duel'); view.card = null; if (!box || !me()) return;
      if (view.cardUrl) URL.revokeObjectURL(view.cardUrl);
      view.cardBlob = blob; view.cardUrl = URL.createObjectURL(blob);
      var share = canShareFiles();
      box.innerHTML = '<div class="sheet-win duel-win"><div class="sh-h"><h2 id="duelTitle">' + T('Мой ранг') + '</h2><button class="x" data-act="fr-close" aria-label="' + esc(T('Закрыть')) + '"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg></button></div>' +
        '<div class="duel"><img class="rcard" src="' + view.cardUrl + '" alt="' + esc(T('Карточка охотника')) + '">' +
        '<p class="note">' + esc(share ? T('Отправь картинку друзьям. Твоя ссылка-приглашение будет в подписи: кто придёт по ней, получит бонус, и ты тоже.') : T('Скачай картинку и отправь её друзьям. Твоя ссылка-приглашение скопируется: вставь её в подпись.')) + '</p>' +
        '<div class="msg" id="cardMsg" role="status"></div>' +
        '<div class="row">' + (share ? '<button class="btn solid grow" data-act="fr-cshare">' + ICO.share + T('Поделиться') + '</button>' : '') +
        '<button class="btn' + (share ? '' : ' solid') + ' grow" data-act="fr-csave">' + T('Скачать PNG') + '</button></div></div></div>';
      box.hidden = false;
    }, function(){ view.card = null; ctx.toast(T('Не получилось нарисовать карточку')); });
  }
  function cardText(){ return T('Мой ранг в Hunter System. Догонишь? Моя ссылка:') + ' ' + myLink(); }
  function cardSay(text, cls){ var m = $('#cardMsg'); if (m){ m.textContent = text; m.className = 'msg' + (cls ? ' ' + cls : ''); } }
  function cardShare(){
    if (!view.cardBlob) return;
    var f = new File([view.cardBlob], CARD_FILE, {type: 'image/png'});
    navigator.share({files: [f], title: 'Hunter System', text: cardText()}).then(function(){}, function(e){ if (!(e && e.name === 'AbortError')) cardSave(); });
  }
  function cardSave(){
    if (!view.cardUrl) return;
    var a = document.createElement('a'); a.href = view.cardUrl; a.download = CARD_FILE; document.body.appendChild(a); a.click(); a.remove();
    var said = function(ok){ cardSay(ok ? T('Картинка сохранена, ссылка скопирована. Вставь ссылку в подпись.') : T('Картинка сохранена.'), 'good'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cardText()).then(function(){ said(true); }, function(){ said(false); });
    else said(false);
  }

  /* ---------- achievements ---------- */
  function ACH(uid){
    var st = stats(uid), g = st.g, fs = load(uid).friends, inv = fs.filter(function(f){ return f.inv; }).length;
    var ex = owned(prof()).length;
    function a(id, ico, n, d, v, goal){ return {id: id, ico: ico, n: n, d: d, v: Math.min(v, goal), goal: goal, ok: v >= goal}; }
    return [
      {h: T('Врата'), list: [
        a('g1', 'gate', T('Первые врата'), T('Пройди любые врата'), g.t, 1),
        a('g10', 'gate', T('Десять врат'), T('Пройди {0} врат', 10), g.t, 10),
        a('g50', 'gate', T('Пятьдесят врат'), T('Пройди {0} врат', 50), g.t, 50),
        a('g100', 'gate', T('Сто врат'), T('Пройди {0} врат', 100), g.t, 100),
        a('gs', 'gate', T('Высший ранг'), T('Пройди врата ранга {0} или выше', 'S'), g.rk[5], 1),
        a('red1', 'red', T('Красный свет'), T('Пройди красные врата в Тренировках'), g.red, 1),
        a('red10', 'red', T('Покоритель красных врат'), T('Пройди {0} красных врат', 10), g.red, 10)]},
      {h: T('Дневные цели'), list: [
        a('t1', 'check', T('Первая цель'), T('Выполни дневную цель'), st.tt, 1),
        a('t10', 'check', T('Десять целей'), T('Выполни {0} дневных целей', 10), st.tt, 10),
        a('t50', 'check', T('Полсотни целей'), T('Выполни {0} дневных целей', 50), st.tt, 50),
        a('t100', 'check', T('Сотня целей'), T('Выполни {0} дневных целей', 100), st.tt, 100),
        a('s3', 'fire', T('Разогрев'), T('Выполняй цель {0} дн. подряд', 3), st.best, 3),
        a('s7', 'fire', T('Неделя без пропусков'), T('Выполняй цель {0} дн. подряд', 7), st.best, 7),
        a('s30', 'fire', T('Месяц воли'), T('Выполняй цель {0} дн. подряд', 30), st.best, 30)]},
      {h: T('Опыт и друзья'), list: [
        a('x1k', 'star', T('Тысяча опыта'), T('Набери {0} XP за всё время', HS.num(1000)), st.tx, 1000),
        a('x10k', 'star', T('Десять тысяч опыта'), T('Набери {0} XP за всё время', HS.num(10000)), st.tx, 10000),
        a('f1', 'users', T('Первый союзник'), T('Добавь друга'), fs.length, 1),
        a('f5', 'users', T('Своя гильдия'), T('Добавь {0} друзей', 5), fs.length, 5),
        a('inv1', 'users', T('Вербовщик'), T('Друг пришёл по твоей ссылке'), inv, 1),
        a('ex1', 'crown', T('Коллекционер'), T('Купи эксклюзивную эмблему'), ex, 1)]}
    ];
  }
  var AICO = {
    gate: '<ellipse cx="12" cy="12" rx="6.5" ry="8.5"/><path d="M12 6.5c3 .5 4.3 3 3.6 5.6S12 16 10 14.5s-1.4-4.3.7-5 3 1.4 1.8 2.4"/>',
    red: '<ellipse cx="12" cy="12" rx="6.5" ry="8.5"/><path d="M12 8v4.5M12 15.5v.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    fire: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.3 2.7-5 3.2-8.4 2.2 1.4 3.3 3.3 3.5 4.9.9-.8 1.4-2 1.4-3.1 2.2 1.7 3.9 4.2 3.9 6.7 0 3.2-2.4 5.5-6 5.5z"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
    users: '<path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.5-3.3 2.6-5.2 5.5-5.2s5 1.9 5.5 5.2M16 5.4a3 3 0 0 1 0 5.4M17.5 13.9c1.7.7 2.7 2.3 3 4.8"/>',
    crown: '<path d="M4.5 17.5 3.5 7.5l5 4 3.5-6 3.5 6 5-4-1 10z"/>'
  };
  function aKey(uid){ return NS + '-ach-' + uid; }
  /* names of what was earned since the last look; the first look only remembers */
  function fresh(){
    var u = me(); if (!u) return [];
    var got = [], names = {};
    ACH(u.id).forEach(function(grp){ grp.list.forEach(function(x){ if (x.ok){ got.push(x.id); names[x.id] = x.n; } }); });
    gatesWon(u.id).forEach(function(v){ got.push(v); names[v] = gateName(+v.slice(2)); });
    var seen = get(aKey(u.id));
    put(aKey(u.id), got);
    if (!Array.isArray(seen)) return [];
    return got.filter(function(x){ return seen.indexOf(x) < 0; }).map(function(x){ return {id: x, n: names[x], gate: x.charAt(0) === 'g'}; });
  }
  /* activity: 12 weeks of both parts. Level by the day's XP (Study + Workouts), a frame when a daily target was met */
  function wideMap(){ return window.innerWidth >= 1024; }
  function activity(uid){
    var s = get(STUDY + ':' + uid) || {}, w = get(WORK + ':' + uid) || {}, t = today(), xp = {}, hit = {};
    var xl = s.xpLog && typeof s.xpLog === 'object' ? s.xpLog : {};
    Object.keys(xl).forEach(function(k){ if (isKey(k)) xp[k] = (xp[k] || 0) + Math.max(0, +xl[k] || 0); });
    var sd = s.days && typeof s.days === 'object' ? s.days : {};
    Object.keys(sd).forEach(function(k){ if (sd[k] && sd[k].bonus && isKey(k)) hit[k] = 1; });
    (Array.isArray(w.history) ? w.history : []).forEach(function(h){
      if (!h || !isKey(h.d) || h.d === w.day) return;
      xp[h.d] = (xp[h.d] || 0) + Math.max(0, +h.xp || 0); if (h.q || h.m) hit[h.d] = 1;
    });
    if (isKey(w.day)){ xp[w.day] = (xp[w.day] || 0) + Math.max(0, +w.todayXp || 0); if ((w.quest && w.quest.claimed) || (w.mq && w.mq.d === w.day && w.mq.claimed)) hit[w.day] = 1; }
    var N = wideMap() ? 26 : 12, start = addDays(weekStart(t), -7 * (N - 1)), cols = '', prevM = -1;   /* laptops: half a year fills the wide card */
    for (var c = 0; c < N; c++){
      var first = addDays(start, c * 7), m = +first.split('-')[1];
      if (c === 0 && +addDays(start, 7).split('-')[1] !== m) prevM = m;   /* no label squeezed against the next month's */
      cols += '<div class="acol"><span class="am">' + (m !== prevM ? esc(HS.dayMonth ? HS.dayMonth(first, 'short').replace(/^\d+\s*/, '').replace(/\.$/, '') : m) : '') + '</span>';
      prevM = m;
      for (var d = 0; d < 7; d++){
        var k = addDays(first, d), v = xp[k] || 0, lv = k > t ? 'fut' : v >= 300 ? 'l4' : v >= 150 ? 'l3' : v >= 60 ? 'l2' : v > 0 ? 'l1' : '';
        cols += '<i class="ac ' + lv + (hit[k] ? ' hit' : '') + (k === t ? ' now' : '') + '" title="' + esc((HS.dayMonth ? HS.dayMonth(k, 'short') : k) + ' · ' + v + ' XP' + (hit[k] ? ' · ' + T('цель выполнена') : '')) + '"></i>';
      }
      cols += '</div>';
    }
    return '<div class="amap' + (N > 12 ? ' wide' : '') + '" style="--wk:' + N + '" role="img" aria-label="' + esc(N > 12 ? T('Активность за полгода: Учёба и Тренировки') : T('Активность за 12 недель: Учёба и Тренировки')) + '">' + cols + '</div>' +
      '<div class="aleg"><span>' + T('меньше') + '</span><i class="ac"></i><i class="ac l1"></i><i class="ac l2"></i><i class="ac l3"></i><i class="ac l4"></i><span>' + T('больше') + '</span><span class="r"><i class="ac l2 hit"></i>' + T('цель выполнена') + '</span></div>';
  }
  function statusHtml(uid){
    var H = HS.hunter; if (!H) return '';
    var h = H.info(uid), R = H.RANKS, ladder = R.map(function(x, i){
      return '<span class="rk' + (i === h.ri ? ' now' : i < h.ri ? ' past' : '') + '" style="--c:' + x.c + '">' + H.emblem(i) + '<small><b>' + x.k + '</b> ' + x.min + '+</small></span>';
    }).join('');
    return '<section class="win hstat" style="--rc:' + h.rank.c + '"><div class="win-h"><span class="tt">' + T('Статус охотника') + '</span><span class="r">' + esc(T('Мана: {0}', HS.num(H.mana(uid)))) + '</span></div><div class="win-b">' +
      '<div class="hs-top"><div class="hs-rank" role="img" aria-label="' + esc(T('Ранг {0}', h.rank.k)) + '">' + H.emblem(h.ri, 'big') + '<b class="rkl">' + esc(T('Ранг {0}', h.rank.k)) + '</b></div><div class="hs-lv"><span>' + T('Уровень') + '</span><b>' + h.level + '</b></div>' +
      '<div class="hs-xp"><div class="barmeta"><span>' + esc(T('Опыт {0} / {1}', HS.num(h.cur), HS.num(h.need))) + '</span><span>' + esc(T('до LV {0}', h.level + 1)) + '</span></div><i class="meter"><i style="width:' + Math.round(h.pct * 100) + '%"></i></i>' +
      '<small class="note">' + esc(T('Всего опыта: {0}. Один уровень на всю Систему: Учёба и Тренировки вместе.', HS.num(h.xp))) + (h.next ? ' ' + esc(T('Ранг {0} — с уровня {1}.', h.next.k, h.next.min)) : '') + '</small></div></div>' +
      '<div class="ladder2">' + ladder + '</div>' +
      '<div class="row hs-share"><button class="btn solid grow" data-act="fr-card">' + ICO.share + T('Поделиться рангом') + '</button></div>' +
      '<div class="exhead"><span class="lb">' + (wideMap() ? T('Активность · полгода') : T('Активность · 12 недель')) + '</span></div>' + activity(uid) +
      '</div></section>';
  }
  function renderAch(){
    var el = $('#ach'), u = me(); if (!el || !u) return;
    var st = stats(u.id), g = st.g, groups = ACH(u.id), all = 0, ok = 0, cur = prof().avatar;
    groups.forEach(function(x){ x.list.forEach(function(y){ all++; if (y.ok) ok++; }); });
    var pr = gateProg(g), won = pr.filter(function(x){ return x[0] >= x[1]; }).length;
    var known = g.rk.reduce(function(a, b){ return a + b; }, 0);
    var tiles = RANK_L.map(function(L, i){
      return '<div class="gtile r' + i + (g.rk[i] ? ' on' : '') + '"><b>' + L + '</b><span>' + HS.num(g.rk[i]) + '</span></div>';
    }).join('') + '<div class="gtile red' + (g.red ? ' on' : '') + '"><b>!</b><span>' + HS.num(g.red) + '</span></div>';
    var list = groups.map(function(grp){
      return '<h3 class="ach-h">' + esc(grp.h) + '</h3><ul class="alist">' + grp.list.map(function(x){
        return '<li class="ach' + (x.ok ? ' ok' : '') + '"><span class="aico ' + x.ico + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + AICO[x.ico] + '</svg></span>' +
          '<span class="at"><b>' + esc(x.n) + '</b><small>' + esc(x.d) + '</small>' +
          (x.ok ? '' : '<i class="meter"><i style="width:' + Math.round(x.v / x.goal * 100) + '%"></i></i>') + '</span>' +
          '<span class="av2">' + (x.ok ? '<svg viewBox="0 0 24 24" aria-label="' + esc(T('Получено')) + '"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : HS.num(x.v) + '/' + HS.num(x.goal)) + '</span></li>';
      }).join('') + '</ul>';
    }).join('');
    el.innerHTML = '<div class="fr achs">' + statusHtml(u.id) +
      '<section class="win top"><div class="win-h"><span class="tt">' + T('Достижения') + '</span><span class="r">' + ok + '/' + all + '</span></div><div class="win-b">' +
        '<i class="meter big"><i style="width:' + Math.round(ok / all * 100) + '%"></i></i>' +
        '<div class="kpis"><div><b>' + HS.num(g.t) + '</b><span>' + T('врат пройдено') + '</span></div><div><b>' + HS.num(st.tt) + '</b><span>' + T('дневных целей') + '</span></div>' +
        '<div><b>' + HS.num(st.best) + '</b><span>' + T('лучшая серия') + '</span></div></div></div></section>' +
      '<section class="win gatesw"><div class="win-h"><span class="tt">' + T('Пройденные врата') + '</span><span class="r">' + esc(T('Учёба {0} · Тренировки {1}', HS.num(g.s), HS.num(g.w))) + '</span></div><div class="win-b">' +
        '<div class="gtiles">' + tiles + '</div>' +
        (g.t > known ? '<p class="note">' + esc(T('Пройдено до начала подсчёта рангов: {0}.', HS.num(g.t - known))) + '</p>' : '') +
        '<div class="exhead"><span class="lb">' + T('Эмблемы врат') + '</span><b class="cr">' + won + '/' + GATES.length + '</b></div>' +
        '<p class="note">' + T('Проходи врата, чтобы получить эти эмблемы. Нажми на полученную, чтобы поставить её аватаром.') + '</p>' +
        gatePicker(u.id, cur, 'achMsg') + '<div class="msg" id="achMsg" role="status"></div>' +
      '</div></section>' +
      '<section class="win alls"><div class="win-b">' + list + '</div></section>' +
    '</div>';
  }

  HS.social = {
    init: function(c){ ctx = c; },
    avatarHtml: avatarHtml, avatarPicker: avatarPicker, avatarOk: avatarOk, photoAvatar: photoAvatar,
    owns: function(p, v){ var u = me(); return /^g:/.test(v) ? !!u && gatesWon(u.id).indexOf(v) >= 0 : owned(p).indexOf(v) >= 0; }, credits: credits, mana: credits,
    renderAch: renderAch, fresh: fresh,
    stats: stats, bonus: function(uid){ return bonusOf(load(uid)); }, load: load, save: save,
    render: render, sync: sync, publish: publish, accept: accept,
    /* every 30 s while Friends is on screen: new friends and their numbers, or the world board (once a minute) */
    tick: function(){ if (view.scope === 'world'){ worldLoad(); return Promise.resolve(false); } return sync(true); },
    readLink: readLink, myLink: myLink, fromAddress: fromAddress, setPending: setPending, pending: pending, takePending: takePending,
    forget: function(uid){ del(sKey(uid)); del(aKey(uid)); },
    closeDuel: function(){ view.open = null; var d = $('#duel'); if (d) d.hidden = true; }
  };
})();
