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
  /* 12 emblems in the style of the System: hunter rank badges, gates, shadow daggers, a hooded shadow,
     a horned shadow knight and the System's own "!" window. Each is drawn here, on a dark glowing tile. */
  var HEX = 'M24 6.5 39.2 15.2V32.8L24 41.5 8.8 32.8V15.2Z';
  function rank(letter, c){
    return function(id){
      return '<path d="' + HEX + '" fill="' + c + '" opacity=".22" filter="url(#' + id + 'b)"/>' +
        '<path d="' + HEX + '" fill="url(#' + id + 'h)" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M24 10.5 35.7 17.2V30.8L24 37.5 12.3 30.8V17.2Z" fill="none" stroke="' + c + '" stroke-opacity=".45" stroke-width=".8"/>' +
        '<text x="24" y="30.5" text-anchor="middle" font-family="Rajdhani,Montserrat,Arial,sans-serif" font-weight="700" font-size="20" fill="#fff" filter="url(#' + id + 'g)">' + letter + '</text>' +
        '<defs><linearGradient id="' + id + 'h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".35"/><stop offset="1" stop-color="#05081c"/></linearGradient></defs>';
    };
  }
  function gate(c1, c2){
    return function(id){
      return '<defs><radialGradient id="' + id + 'p"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="' + c1 + '"/><stop offset=".7" stop-color="' + c2 + '" stop-opacity=".55"/><stop offset="1" stop-color="' + c2 + '" stop-opacity="0"/></radialGradient></defs>' +
        '<ellipse cx="24" cy="24" rx="17" ry="20" fill="url(#' + id + 'p)" filter="url(#' + id + 'b)" opacity=".8"/>' +
        '<ellipse cx="24" cy="24" rx="12" ry="16" fill="url(#' + id + 'p)"/>' +
        '<g fill="none" stroke="#fff" stroke-linecap="round" stroke-opacity=".75" stroke-width="1.3">' +
        '<path d="M24 12c6 1 9 6 7.5 11.5S24 32 19.5 29s-3-9 1.5-10.5 6.5 3 4 5"/><path d="M14 18c-2.5 6 0 13 5 16" stroke-opacity=".4"/><path d="M34 30c2-5 1-11-3-14.5" stroke-opacity=".4"/></g>';
    };
  }
  var EMBLEMS = [
    rank('E', '#a3adc8'), rank('D', '#45e08c'), rank('C', '#4fb8ff'), rank('B', '#b07bff'), rank('A', '#ffc94d'), rank('S', '#ff4d6d'),
    gate('#7fe3ff', '#1a5cff'),                                                                                  /* blue gate */
    gate('#ff8a8a', '#c4001f'),                                                                                  /* red gate */
    function(id){                                                                                                /* twin shadow daggers */
      var d = '<path d="M33.5 8.5 36 11 19 28l-2.5-.5-.5-2.5z" fill="url(#' + id + 'k)"/><path d="M15 25.5l7.5 7.5M14.5 30.5l3-3" stroke="#d9c8ff" stroke-width="2.2" stroke-linecap="round"/><path d="M14.8 30.2 11 34" stroke="#3a2470" stroke-width="3.2" stroke-linecap="round"/>';
      return '<defs><linearGradient id="' + id + 'k" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#c9a8ff"/><stop offset="1" stop-color="#6a2cff"/></linearGradient></defs>' +
        '<circle cx="24" cy="24" r="15" fill="#7b3cff" opacity=".35" filter="url(#' + id + 'b)"/>' +
        '<g filter="url(#' + id + 'g)">' + d + '<g transform="matrix(-1 0 0 1 48 0)">' + d + '</g></g>';
    },
    function(id){                                                                                                /* hooded shadow, glowing eyes */
      return '<ellipse cx="24" cy="27" rx="15" ry="17" fill="#6a2cff" opacity=".45" filter="url(#' + id + 'b)"/>' +
        '<path d="M24 7c-8 0-12.5 7-12.5 15 0 6-3 10-5.5 15 5 3 11 4.5 18 4.5S37 40 42 37c-2.5-5-5.5-9-5.5-15C36.5 14 32 7 24 7z" fill="#05040f"/>' +
        '<path d="M24 12.5c-5 0-8 4.5-8 10s3.5 9 8 9 8-3.5 8-9-3-10-8-10z" fill="#000"/>' +
        '<g fill="#8fe8ff" filter="url(#' + id + 'g)"><path d="M17.8 22.6l4.4 1.3-.4 1.3-4.3-.8z"/><path d="M30.2 22.6l-4.4 1.3.4 1.3 4.3-.8z"/></g>' +
        '<path d="M24 7c-8 0-12.5 7-12.5 15" fill="none" stroke="#9b7bff" stroke-opacity=".6" stroke-width=".9"/>';
    },
    function(id){                                                                                                /* horned shadow knight */
      return '<ellipse cx="24" cy="26" rx="15" ry="16" fill="#3b6bff" opacity=".4" filter="url(#' + id + 'b)"/>' +
        '<path d="M10 9c1 6 4 9 8 10.5M38 9c-1 6-4 9-8 10.5" fill="none" stroke="#5a4bb0" stroke-width="3.4" stroke-linecap="round" filter="url(#' + id + 'g)"/>' +
        '<path d="M24 12c-6.5 0-10.5 4.5-10.5 11v9l4 7h13l4-7v-9C34.5 16.5 30.5 12 24 12z" fill="#070a1e" stroke="#5b74c9" stroke-width="1.1"/>' +
        '<path d="M24 12v27" stroke="#5b74c9" stroke-opacity=".5" stroke-width=".8"/>' +
        '<path d="M16.5 24.5h15l-1.5 2.6h-12z" fill="#000"/>' +
        '<g fill="#8fe8ff" filter="url(#' + id + 'g)"><rect x="18" y="24.8" width="4.6" height="1.5" rx=".7"/><rect x="25.4" y="24.8" width="4.6" height="1.5" rx=".7"/></g>';
    },
    function(id){                                                                                                /* the System window */
      return '<rect x="8" y="11" width="32" height="26" rx="2" fill="#4fd8ff" opacity=".25" filter="url(#' + id + 'b)"/>' +
        '<rect x="8.5" y="11.5" width="31" height="25" rx="2" fill="#071a3e" fill-opacity=".9" stroke="#6fe4ff" stroke-width="1.4"/>' +
        '<path d="M8.5 16.5h31" stroke="#6fe4ff" stroke-opacity=".6" stroke-width=".9"/>' +
        '<circle cx="24" cy="26.5" r="6.2" fill="none" stroke="#fff" stroke-width="1.6" filter="url(#' + id + 'g)"/>' +
        '<path d="M24 23v4.2" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="24" cy="29.6" r="1" fill="#fff"/>';
    }
  ];
  var FREE = [0, 1, 2, 3, 4, 5, 8, 9, 10, 11];       /* 6 and 7 (the gates) are earned now, see GATES */
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
  function avatarOk(a){ return typeof a === 'string' && (/^p:\d{1,2}$/.test(a) ? +a.slice(2) < EMBLEMS.length : /^[xg]:\d$/.test(a) ? +a.slice(2) < 8 : a.length < 60000 && PHOTO.test(a)); }
  function presetSvg(i){
    var id = 'em' + i;
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><defs>' +
      '<radialGradient id="' + id + 'bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#14204e"/><stop offset="1" stop-color="#02030a"/></radialGradient>' +
      '<filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>' +
      '<filter id="' + id + 'g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs><rect width="48" height="48" fill="url(#' + id + 'bg)"/>' + EMBLEMS[i](id) + '</svg>';
  }
  /* exclusive emblems, bought with mana, the one currency of the platform (see core/hunter.js; once it was
     credits: +10 for every finished daily target, +100 for every friend
     who joined through your link). What a player owns is kept in their profile: {owned: ['x:0', ...], spent}. */
  var EXCL = [
    {price: 150, name: function(){ return T('Корона тени'); }, draw: function(id){
      return '<defs><linearGradient id="' + id + 'k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3d2ff"/><stop offset=".55" stop-color="#8a4dff"/><stop offset="1" stop-color="#2a0f66"/></linearGradient></defs>' +
        '<path d="M14 16c1-5 4-7 3-11 4 3 4 7 2 10M34 16c-1-5-4-7-3-11-4 3-4 7-2 10M24 13c-2-4 0-8 2-10 1 4 3 6 1 10" fill="#a26bff" opacity=".7" filter="url(#' + id + 'b)"/>' +
        '<path d="M10.5 33l-2.5-16 8.5 6.5L24 12l7.5 11.5L40 17l-2.5 16z" fill="url(#' + id + 'k)" stroke="#e3d2ff" stroke-width="1.1" filter="url(#' + id + 'g)"/>' +
        '<rect x="10.5" y="33" width="27" height="4.5" rx="1" fill="#2a0f66" stroke="#c9a8ff" stroke-width="1"/>' +
        '<g fill="#fff" filter="url(#' + id + 'g)"><circle cx="24" cy="27" r="2.2"/><circle cx="16.5" cy="29" r="1.3"/><circle cx="31.5" cy="29" r="1.3"/></g>'; }},
    {price: 200, name: function(){ return T('Ледяной клинок'); }, draw: function(id){
      return '<defs><linearGradient id="' + id + 'k" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bff4ff"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#4fc8ff"/></linearGradient></defs>' +
        '<ellipse cx="24" cy="22" rx="8" ry="17" fill="#4fd8ff" opacity=".45" filter="url(#' + id + 'b)"/>' +
        '<path d="M24 4.5l3.2 4.5-.6 21h-5.2l-.6-21z" fill="url(#' + id + 'k)" filter="url(#' + id + 'g)"/><path d="M24 7v22" stroke="#4fb8ff" stroke-width=".8"/>' +
        '<path d="M15 30.5h18l-2 2.6H17z" fill="#7fe3ff"/><rect x="22.6" y="33" width="2.8" height="7" fill="#123a66"/><circle cx="24" cy="41.5" r="2" fill="#bff4ff"/>' +
        '<g fill="#dff8ff" filter="url(#' + id + 'g)"><path d="M12 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/><path d="M36 22l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z"/><path d="M33 9l.6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6z"/></g>'; }},
    {price: 250, name: function(){ return T('Маска демона'); }, draw: function(id){
      return '<ellipse cx="24" cy="26" rx="15" ry="15" fill="#ff2d4d" opacity=".4" filter="url(#' + id + 'b)"/>' +
        '<path d="M15 19C11 15 9 9 11 4c2 5 5 8 9 10M33 19c4-4 6-10 4-15-2 5-5 8-9 10" fill="#7a0d22" stroke="#ff6b7f" stroke-width=".9"/>' +
        '<path d="M24 14c-7 0-11 5-11 11 0 6 4 13 11 16 7-3 11-10 11-16 0-6-4-11-11-11z" fill="#1a0509" stroke="#ff4d6d" stroke-width="1.2"/>' +
        '<g fill="#ff3355" filter="url(#' + id + 'g)"><path d="M16.5 23.5l6 2-1 1.6-5-1.5z"/><path d="M31.5 23.5l-6 2 1 1.6 5-1.5z"/></g>' +
        '<path d="M19 33l2 2.5 1.5-2 1.5 2.5 1.5-2.5 1.5 2 2-2.5" fill="none" stroke="#ffb3bf" stroke-width="1.1" stroke-linejoin="round"/>'; }},
    {price: 300, name: function(){ return T('Обелиск рун'); }, draw: function(id){
      return '<ellipse cx="24" cy="25" rx="11" ry="18" fill="#2f8cff" opacity=".45" filter="url(#' + id + 'b)"/>' +
        '<path d="M20 7h8l3.5 33h-15z" fill="#0b1636" stroke="#6fb8ff" stroke-width="1.1"/><path d="M20 7l4-3 4 3" fill="#0b1636" stroke="#6fb8ff" stroke-width="1.1"/>' +
        '<g fill="none" stroke="#7fe8ff" stroke-width="1.3" stroke-linecap="round" filter="url(#' + id + 'g)"><path d="M22 12l2 2 2-2M24 14v3"/><path d="M21.5 21h5M24 19v5l2 1"/><path d="M22 28l4 3M26 28l-4 3"/><path d="M23 35h2v2"/></g>' +
        '<path d="M12 41h24" stroke="#6fb8ff" stroke-opacity=".6" stroke-width="1.2"/>'; }},
    {price: 400, name: function(){ return T('Крылья пламени'); }, draw: function(id){
      return '<defs><linearGradient id="' + id + 'k" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3d1f"/><stop offset=".6" stop-color="#ffb02e"/><stop offset="1" stop-color="#fff3b0"/></linearGradient></defs>' +
        '<ellipse cx="24" cy="26" rx="17" ry="13" fill="#ff7a1f" opacity=".45" filter="url(#' + id + 'b)"/>' +
        '<path d="M22 32C14 32 7 26 5 15c4 4 7 5 10 5-2-3-3-6-2-10 3 5 6 8 9 10z" fill="url(#' + id + 'k)" filter="url(#' + id + 'g)"/>' +
        '<path d="M26 32c8 0 15-6 17-17-4 4-7 5-10 5 2-3 3-6 2-10-3 5-6 8-9 10z" fill="url(#' + id + 'k)" filter="url(#' + id + 'g)"/>' +
        '<path d="M24 41c-4 0-6-3-6-6 0-4 3-6 4-10 2 2 3 4 3 6 1-1 2-2 2-4 2 2 3 5 3 8 0 3-2 6-6 6z" fill="#fff3b0" stroke="#ff8a2e" stroke-width=".8"/>'; }},
    {price: 500, name: function(){ return T('Глаз Системы'); }, draw: function(id){
      return '<path d="' + HEX + '" fill="#ffc94d" opacity=".3" filter="url(#' + id + 'b)"/>' +
        '<path d="' + HEX + '" fill="#120d02" stroke="#ffd36b" stroke-width="1.8"/>' +
        '<path d="M11 24s5.5-8 13-8 13 8 13 8-5.5 8-13 8-13-8-13-8z" fill="#2a1d03" stroke="#ffe7ad" stroke-width="1.2"/>' +
        '<circle cx="24" cy="24" r="5.2" fill="#ffc94d" filter="url(#' + id + 'g)"/><path d="M24 19.5c-1 1.5-1.4 3-1.4 4.5s.4 3 1.4 4.5c1-1.5 1.4-3 1.4-4.5s-.4-3-1.4-4.5z" fill="#1a1000"/>'; }},
    {price: 700, name: function(){ return T('Владыка теней'); }, draw: function(id){
      return '<ellipse cx="24" cy="27" rx="17" ry="18" fill="#7b2cff" opacity=".6" filter="url(#' + id + 'b)"/>' +
        '<path d="M24 12c-7.5 0-11.5 6.5-11.5 14 0 5.5-2.5 9-5 13.5 5 2.5 10.5 3.5 16.5 3.5s11.5-1 16.5-3.5c-2.5-4.5-5-8-5-13.5 0-7.5-4-14-11.5-14z" fill="#05030d"/>' +
        '<path d="M24 17c-4.5 0-7 4-7 8.5s3 8 7 8 7-3.5 7-8-2.5-8.5-7-8.5z" fill="#000"/>' +
        '<g fill="#b98cff" filter="url(#' + id + 'g)"><path d="M18.2 25l4.2 1.2-.4 1.3-4-.8z"/><path d="M29.8 25l-4.2 1.2.4 1.3 4-.8z"/></g>' +
        '<path d="M15.5 13.5l-1.5-8 5 4 5-6 5 6 5-4-1.5 8z" fill="#ffc94d" stroke="#fff0c2" stroke-width=".8" filter="url(#' + id + 'g)"/>'; }},
    {price: 1000, name: function(){ return T('Золотой S-ранг'); }, draw: function(id){
      return '<path d="' + HEX + '" fill="#ffc94d" opacity=".45" filter="url(#' + id + 'b)"/>' +
        '<path d="M4 22c3-2 5-2 7 0M3 27c3-2 6-2 8 0M44 22c-3-2-5-2-7 0M45 27c-3-2-6-2-8 0" fill="none" stroke="#ffe7ad" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path d="' + HEX + '" fill="#1d1402" stroke="#ffd36b" stroke-width="2.2"/>' +
        '<path d="M24 10.5 35.7 17.2V30.8L24 37.5 12.3 30.8V17.2Z" fill="none" stroke="#ffd36b" stroke-width="1"/>' +
        '<text x="24" y="31" text-anchor="middle" font-family="Rajdhani,Montserrat,Arial,sans-serif" font-weight="700" font-size="21" fill="#fff3c4" filter="url(#' + id + 'g)">S</text>'; }}
  ];
  function exclSvg(i){
    var id = 'ex' + i;
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><defs>' +
      '<radialGradient id="' + id + 'bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#1c1640"/><stop offset="1" stop-color="#030208"/></radialGradient>' +
      '<filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>' +
      '<filter id="' + id + 'g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs><rect width="48" height="48" fill="url(#' + id + 'bg)"/>' + EXCL[i].draw(id) + '</svg>';
  }
  /* gate emblems: not sold and not free, they are earned by clearing gates (in Study or Workouts).
     'g:0'..'g:5' a gate of rank E..S (or higher), 'g:6' a red gate, 'g:7' 50 gates in all. */
  var RANK_L = ['E', 'D', 'C', 'B', 'A', 'S'];
  function rankMark(c, letter){
    return function(){
      return '<rect x="17" y="35.5" width="14" height="10" rx="2" fill="#04060f" stroke="' + c + '" stroke-width="1.1"/>' +
        '<text x="24" y="43.6" text-anchor="middle" font-family="Rajdhani,Montserrat,Arial,sans-serif" font-weight="700" font-size="9.5" fill="' + c + '">' + letter + '</text>';
    };
  }
  var GATES = [
    {c1: '#dfe5f7', c2: '#4a5580', mark: rankMark('#c3cbe4', 'E')},
    {c1: '#a8ffcc', c2: '#0f8f4c', mark: rankMark('#45e08c', 'D')},
    {c1: '#7fe3ff', c2: '#1a5cff', mark: rankMark('#4fb8ff', 'C')},
    {c1: '#dcc2ff', c2: '#6a2cff', mark: rankMark('#b07bff', 'B')},
    {c1: '#ffe9a8', c2: '#d98a00', mark: rankMark('#ffc94d', 'A')},
    {c1: '#ffd0da', c2: '#ff2d6d', mark: rankMark('#ff4d6d', 'S')},
    {c1: '#ff8a8a', c2: '#8a0012', mark: function(id){                                      /* red gate: cracks + "!" */
      return '<g stroke="#ff3355" stroke-width="1.3" fill="none" stroke-linecap="round" filter="url(#' + id + 'g)"><path d="M7 10l4 3-1 4 3 2"/><path d="M41 12l-3.5 2.5 1 4-3 2.5"/><path d="M9 39l3.5-3 3 1"/></g>' +
        rankMark('#ff4d6d', '!')(); }},
    {c1: '#fff3c4', c2: '#ff9d00', mark: function(id){                                      /* gate lord: a crown over the gate */
      return '<path d="M15.5 9.5 14 3.5l4.5 3 5.5-5 5.5 5 4.5-3-1.5 6z" fill="#ffc94d" stroke="#fff0c2" stroke-width=".8" filter="url(#' + id + 'g)"/>' +
        '<ellipse cx="24" cy="24" rx="15.5" ry="19" fill="none" stroke="#ffd36b" stroke-width="1.2" stroke-dasharray="2 2.5"/>'; }}
  ];
  function gateSvg(i){
    var id = 'gt' + i, x = GATES[i];
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><defs>' +
      '<radialGradient id="' + id + 'bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#0f1a40"/><stop offset="1" stop-color="#02030a"/></radialGradient>' +
      '<filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>' +
      '<filter id="' + id + 'g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs><rect width="48" height="48" fill="url(#' + id + 'bg)"/>' + gate(x.c1, x.c2)(id) + x.mark(id) + '</svg>';
  }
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
    if (FREE.indexOf(+String(cur).slice(2)) < 0 && /^p:/.test(cur || '') && avatarOk(cur))      /* an old gate emblem someone already wears */
      cells += '<button type="button" class="avp" data-act="av-pick" data-id="' + cur + '" aria-pressed="true">' + avatarHtml(cur) + '</button>';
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
  var ctx = null, view = {open: null, link: ''}, lastPub = 0, syncing = null;
  function me(){ return ctx && ctx.user(); }
  function changed(){ if (ctx && ctx.changed) ctx.changed(); }
  function prof(){ return (ctx && ctx.profile()) || {}; }
  function myCard(){
    var u = me(), p = prof(), st = stats(u.id), s = load(u.id);
    var a = avatarOk(p.avatar) && /^[pxg]:/.test(p.avatar) ? p.avatar : avatarOk(p.avatarSm) ? p.avatarSm : '';
    return {v: 1, id: u.id, n: p.name || u.name || '?', a: a, wk: st.wk, wx: st.wx, wt: st.wt, st: st.st, tx: st.tx, at: Date.now(), inv: s.invitedBy || ''};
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
  function sync(){
    var u = me();
    if (!A.online || !A.friendsList || !u) return Promise.resolve(false);
    if (syncing) return syncing;
    var s0 = load(u.id), claim = s0.invitedBy && !s0.invOk && A.verified && A.verified() && A.friendAdd
      ? A.friendAdd(u.id, s0.invitedBy, true).then(function(){ var s1 = load(u.id); s1.invOk = true; save(u.id, s1); }).catch(function(){}) : Promise.resolve();
    syncing = claim.then(function(){ return publish(true); }).then(function(){ return A.friendsList(u.id); }).then(function(list){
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
    el.innerHTML = '<div class="fr">' +
      '<section class="win battle"><div class="win-h"><span class="tt">' + T('Сравни прогресс') + '</span><span class="r">' + esc(T('Конец через {0}', weekLeft())) + '</span></div>' +
        '<div class="win-b"><div class="chips sortby" role="group" aria-label="' + esc(T('Сортировка')) + '">' + ['wx', 'wt', 'st', 'tx'].map(function(m){
          return '<button class="chip" data-act="fr-sort" data-id="' + m + '" aria-pressed="' + (m === k) + '">' + esc(M[m].short) + '</button>'; }).join('') + '</div>' +
        '<ol class="board">' + board + '</ol>' +
        (lonely ? '<p class="note empty">' + T('Пока здесь только ты. Пригласи друзей: кто наберёт больше опыта за неделю, тот и победил.') + '</p>' : '<p class="note">' + T('Нажми на друга, чтобы сравнить вас один на один.') + (A.online ? '' : ' ' + T('Цифры друга обновляются, когда он присылает новую ссылку.')) + '</p>') +
      '</div></section>' +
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
      case 'fr-open': if (id !== u.id) duel(id); break;
      case 'fr-close': view.open = null; $('#duel').hidden = true; break;
      case 'fr-share': share(); break;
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
    if (e.key === 'Escape' && $('#duel') && !$('#duel').hidden){ view.open = null; $('#duel').hidden = true; }
  });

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
      return '<span class="rk' + (i === h.ri ? ' now' : i < h.ri ? ' past' : '') + '" style="--c:' + x.c + '">' + H.emblem(i) + '<small>' + x.min + '+</small></span>';
    }).join('');
    return '<section class="win hstat" style="--rc:' + h.rank.c + '"><div class="win-h"><span class="tt">' + T('Статус охотника') + '</span><span class="r">' + esc(T('Мана: {0}', HS.num(H.mana(uid)))) + '</span></div><div class="win-b">' +
      '<div class="hs-top"><div class="hs-rank" role="img" aria-label="' + esc(T('Ранг {0}', h.rank.k)) + '">' + H.emblem(h.ri, 'big') + '</div><div class="hs-lv"><span>' + T('Уровень') + '</span><b>' + h.level + '</b></div>' +
      '<div class="hs-xp"><div class="barmeta"><span>' + esc(T('Опыт {0} / {1}', HS.num(h.cur), HS.num(h.need))) + '</span><span>' + esc(T('до LV {0}', h.level + 1)) + '</span></div><i class="meter"><i style="width:' + Math.round(h.pct * 100) + '%"></i></i>' +
      '<small class="note">' + esc(T('Всего опыта: {0}. Один уровень на всю Систему: Учёба и Тренировки вместе.', HS.num(h.xp))) + (h.next ? ' ' + esc(T('Ранг {0} — с уровня {1}.', h.next.k, h.next.min)) : '') + '</small></div></div>' +
      '<div class="ladder2">' + ladder + '</div>' +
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
    readLink: readLink, myLink: myLink, fromAddress: fromAddress, setPending: setPending, pending: pending, takePending: takePending,
    forget: function(uid){ del(sKey(uid)); del(aKey(uid)); },
    closeDuel: function(){ view.open = null; var d = $('#duel'); if (d) d.hidden = true; }
  };
})();
