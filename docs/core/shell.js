/* Hunter System platform shell: sign-in -> first-run questions -> the app (Study / Workouts), plus Settings.
   Each part runs in its own frame and gets ?u=<user id>&lang=<code>&ns=<namespace>, so every user has
   separate saves. The shell talks to the parts with postMessage ({hs:1, type:...}). */
(function(){
  'use strict';
  var HS = window.HS, T = HS.T, P = HS.plan, A = HS.auth, NS = HS.NS, S = HS.social;
  var BASES = {study: 'hunter-system-v1', workout: 'sys-train-v1'};
  var APPS = ['study', 'workout'], VIEWS = ['today', 'study', 'workout', 'friends', 'ach'], NAV = ['today', 'study', 'workout', 'friends'];   /* Achievements opens from the profile */
  var KEY_APP = NS + '-app', KEY_LEGACY = NS + '-legacy-claimed';
  var VERSION = '2.1', AUTHOR = 'Shaxriyor Abdulxayrov';
  var ISSUES = 'https://github.com/shaxabdul2004-spec/hunter-system/issues';
  var MIN_AGE = 13;
  /* Privacy Policy and Terms (docs/privacy.html, docs/terms.html), in the reader's language */
  function legalLink(file, text){ return '<a href="' + file + '?lang=' + HS.lang + '" target="_blank" rel="noopener">' + esc(text) + '</a>'; }
  function legalNote(){
    return '<p class="note legal">' + esc(T('Продолжая, ты подтверждаешь, что тебе {0} лет или больше, и принимаешь {1} и {2}.', MIN_AGE, '\u0001', '\u0002'))
      .replace('\u0001', legalLink('terms.html', T('Условия использования'))).replace('\u0002', legalLink('privacy.html', T('Политику конфиденциальности'))) +
      ' <a href="' + feedbackUrl() + '" target="_blank" rel="noopener">' + esc(T('Сообщить о проблеме')) + '</a>' +
      ' · © 2026 <span translate="no">' + AUTHOR + '</span></p>';
  }
  /* the feedback button: a new GitHub issue with the app's version, language and screen filled in (no personal data) */
  function feedbackUrl(){
    var body = 'App: Hunter System ' + VERSION + '\nLanguage: ' + HS.lang + '\nScreen: ' + innerWidth + 'x' + innerHeight +
      '\nBrowser: ' + navigator.userAgent + '\nAccounts: ' + (A.online ? 'online' : 'this device') +
      '\n\nWhat happened:\n\n\nWhat did you expect:\n\n\nSteps to repeat it:\n1.\n';
    return ISSUES + '/new?title=' + encodeURIComponent(T('Проблема: ')) + '&body=' + encodeURIComponent(body);
  }

  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function raw(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }
  function put(k, v){ try{ localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; }catch(e){ return false; } }
  function del(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function pad(n){ return n < 10 ? '0' + n : '' + n; }
  function today(){ var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  var user = null, profile = null, draft = null, steps = [], stepI = 0, editing = false;
  var authMode = 'home', emailTab = 'register';

  function pKey(uid){ return NS + '-profile-' + uid; }
  function boxKey(uid){ return NS + '-planbox-' + uid; }
  function tplanKey(uid){ return NS + '-tplan-' + uid; }
  function putPlan(uid, res){
    var at = Date.now();
    put(boxKey(uid), {at: at, entries: res.entries});
    put(tplanKey(uid), {at: at, lvl: res.level || 'beginner', entries: res.entries.map(function(e){ return {from: e.from, workout: e.plan.workout, rest: e.plan.rest || []}; })});
  }
  /* Study is shown only to players with a study goal (study, a language or discipline with its reading) */
  function hasStudy(){
    var g = profile && Array.isArray(profile.goals) ? profile.goals : null;
    return !g || !g.length || g.some(function(x){ return x === 'study' || x === 'language' || x === 'discipline'; });
  }
  function views(){ return VIEWS.filter(function(v){ return v !== 'study' || hasStudy(); }); }
  function prefKey(uid){ return NS + '-prefs-' + uid; }
  function dataKey(app, uid){ return BASES[app] + ':' + uid; }
  function extraKeys(app, uid){ return app === 'workout' ? ['-bk', '-snap', '-cbk', '-view'].map(function(s){ return dataKey(app, uid) + s; }) : []; }

  var ICON = {
    google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.7c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM13.9 5.1c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.2 1.2.1 2.3-.6 3-1.5z"/></svg>',
    github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.9 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5h17v11h-17z M3.5 7l8.5 6.5L20.5 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var PROVIDER_NAME = {google: 'Google', apple: 'Apple', github: 'GitHub'};

  function errText(code){
    var m = {
      'bad-email': T('Проверь адрес почты.'),
      'weak-password': T('Пароль должен быть не короче 6 символов.'),
      'email-taken': T('Эта почта уже зарегистрирована. Войди во вкладке «Вход».'),
      'no-account': T('Аккаунт с такой почтой не найден.'),
      'wrong-password': T('Неверная почта или пароль.'),
      'mismatch': T('Пароли не совпадают.'),
      'cancelled': T('Вход отменён.'),
      'network': T('Нет связи с сервером. Проверь интернет.'),
      'too-many': T('Слишком много попыток. Подожди немного.'),
      'not-enabled': T('Этот способ входа ещё не включён в Firebase.'),
      'bad-domain': T('Адрес сайта не добавлен в Firebase (Authorized domains).'),
      'no-crypto': T('Этот браузер не умеет безопасно хранить пароль. Войди как гость.'),
      'relogin': T('Для удаления войди в аккаунт заново и повтори.')
    };
    return m[code] || T('Не получилось. Попробуй ещё раз.');
  }
  function kindLabel(k){
    return {guest: T('Гость'), email: T('Почта'), google: 'Google', apple: 'Apple', github: 'GitHub'}[k] || k;
  }
  var toastT = 0;
  function toast(text, bad){
    var el = $('#toast'); el.textContent = text; el.className = 'toast' + (bad ? ' bad' : ''); el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function(){ el.hidden = true; }, 2800);
  }
  function setMsg(id, text, cls){ var el = $('#' + id); if (el){ el.textContent = text || ''; el.className = 'msg' + (cls ? ' ' + cls : ''); } }

  /* ---------- screens ---------- */
  function langSelect(){
    return '<label class="langsel"><span aria-hidden="true">🌐</span><select id="langSel" aria-label="' + esc(T('Язык')) + '">' +
      HS.LANGS.map(function(l){ return '<option value="' + l.code + '"' + (l.code === HS.lang ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join('') +
      '</select></label>';
  }
  function showScreen(html){
    var s = $('#screen'); s.innerHTML = html; s.hidden = false; s.scrollTop = 0;
    $('#bar').hidden = true; APPS.forEach(function(a){ $('#f-' + a).hidden = true; });
    $('#friends').hidden = true; $('#ach').hidden = true; if (S) S.closeDuel();
    document.body.dataset.view = 'screen';
  }
  function busy(){ showScreen('<div class="wrap"><div class="spin" role="status" aria-label="' + esc(T('Загрузка')) + '"></div></div>'); }

  /* ---------- sign-in ---------- */
  function renderAuth(){
    HS.heroes.apply('shadow');
    var online = A.online, provs = A.providers, body;
    if (authMode === 'email'){
      var reg = emailTab === 'register';
      body = '<button class="back" data-act="auth-home">' + ICON.back + T('Назад') + '</button>' +
        '<div class="tabs2" role="tablist"><button role="tab" data-act="etab" data-id="register" aria-selected="' + reg + '">' + T('Регистрация') + '</button>' +
        '<button role="tab" data-act="etab" data-id="login" aria-selected="' + !reg + '">' + T('Вход') + '</button></div>' +
        '<form id="eForm" class="stack" novalidate>' +
        (reg ? '<div class="fld"><label for="eName">' + T('Имя или ник') + '</label><input type="text" id="eName" maxlength="24" autocomplete="nickname"></div>' : '') +
        '<div class="fld"><label for="eMail">' + T('Почта') + '</label><input type="email" id="eMail" maxlength="120" autocomplete="email" inputmode="email"></div>' +
        '<div class="fld"><label for="ePass">' + T('Пароль') + '</label><input type="password" id="ePass" maxlength="128" autocomplete="' + (reg ? 'new-password' : 'current-password') + '"></div>' +
        (reg ? '<div class="fld"><label for="ePass2">' + T('Повтори пароль') + '</label><input type="password" id="ePass2" maxlength="128" autocomplete="new-password"></div>' : '') +
        '<button class="btn solid" type="submit" id="eGo">' + (reg ? T('Создать аккаунт') : T('Войти')) + '</button></form>' +
        (reg ? '' : '<button class="linkbtn" data-act="forgot">' + T('Забыли пароль?') + '</button>') +
        '<p class="note">' + (online ? T('Пароль хранится у Firebase (Google), мы его не видим.') : T('Аккаунт хранится на этом устройстве. Пароль сохраняется только в виде защищённого хеша.')) + '</p>';
    } else {
      body = '<h2>' + T('Вход в систему') + '</h2><p class="sub">' + T('Выбери способ входа. Цель, план и прогресс будут привязаны к аккаунту.') + '</p>' +
        ['google', 'apple', 'github'].filter(function(k){ return online && provs.indexOf(k) >= 0; })   /* without online accounts these can't work, so they are not shown */.map(function(k){
          var on = online && provs.indexOf(k) >= 0;
          return '<button class="btn prov" data-act="oauth" data-id="' + k + '">' + ICON[k] + '<span class="lbl">' + esc(T('Войти через {0}', PROVIDER_NAME[k])) + '</span>' + (on ? '' : '<span class="tag">' + T('онлайн') + '</span>') + '</button>';
        }).join('') +
        (!online || provs.indexOf('email') >= 0 ? '<button class="btn prov" data-act="email">' + ICON.mail + '<span class="lbl">' + T('Почта и пароль') + '</span></button>' : '') +
        (!online || provs.indexOf('guest') >= 0 ? '<div class="or">' + T('или') + '</div><button class="btn" data-act="guest">' + T('Продолжить как гость') + '</button>' : '') +
        '<p class="note">' + (online ? T('С аккаунтом прогресс сохраняется онлайн и доступен на всех устройствах.') : T('Аккаунт и прогресс хранятся на этом устройстве. Копию можно сохранить в Настройках.')) + '</p>';
    }
    var inv = S.pending();
    var invite = inv ? '<div class="invite-note">' + S.avatarHtml(inv.a, inv.n) + '<p>' + esc(T('{0} зовёт тебя в Hunter System. Зарегистрируйся: вы сможете соревноваться, и оба получите +10% опыта за дневные цели.', inv.n)) + '</p></div>' : '';
    var feats = [['<svg viewBox="0 0 24 24"><path d="M20 4l-9.5 9.5M20 4h-4l-8.5 8.5M20 4v4l-8.5 8.5M6 13l5 5M8.5 15.5L4 20"/></svg>', T('Ежедневные квесты'), T('План тренировок и учёбы на каждый день')],
                 ['<svg viewBox="0 0 24 24"><path d="M12 3l7 9-7 9-7-9z"/><path d="M12 8l3 4-3 4-3-4z"/></svg>', T('Ранги от E до N'), T('Опыт, уровни и награды за каждое дело')],
                 ['<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>', T('Сравни прогресс с друзьями'), T('Таблица недели и сравнение один на один')]];
    showScreen('<div class="wrap auth"><div class="topline"><span class="sysmark">' + MARK + '<span translate="no">Hunter <b>System</b></span></span>' + langSelect() + '</div>' +
      '<div class="auth-grid"><div class="hero"><div class="logo"><svg class="bigmk" aria-hidden="true"><use href="#hs-mark"/></svg><small>' + T('Пробуждение игрока') + '</small><b translate="no">HUNTER <br>SYSTEM</b><span>' + T('Учёба и тренировки как в игре: квесты, опыт, ранги') + '</span></div>' +
      '<ul class="feats">' + feats.map(function(f){ return '<li><i aria-hidden="true">' + f[0] + '</i><span><b>' + esc(f[1]) + '</b><small>' + esc(f[2]) + '</small></span></li>'; }).join('') + '</ul></div>' +
      '<div class="authcol">' + invite + '<div class="card stack" id="authCard"><div class="sys-title"><i aria-hidden="true">!</i>' + T('Уведомление') + '</div>' +
      (deviceProgress() ? '<p class="note movenote">' + esc(T('Твой прогресс с этого устройства («{0}») перейдёт в твой аккаунт, когда ты войдёшь или создашь его.', deviceProgress().name)) + '</p>' : '') + body + '<div class="msg" id="aMsg" role="alert"></div>' + legalNote() + '</div></div></div></div>');
    var f = $('#eForm');
    if (f){ f.addEventListener('submit', function(e){ e.preventDefault(); emailGo(); }); var first = $('#eName') || $('#eMail'); if (first) first.focus({preventScroll: true}); }
  }
  var MARK = '<svg class="mk" aria-hidden="true"><use href="#hs-mark"/></svg>';   /* the logo, drawn once in index.html */
  function lockAuth(on){ $$('#authCard button').forEach(function(b){ b.disabled = on; }); }
  /* "Forgot password?": online accounts get a reset email; an account on this device has no server to send one */
  function forgot(){
    if (!A.reset){ setMsg('aMsg', T('Аккаунт на этом устройстве нельзя восстановить: здесь нет сервера, который пришлёт письмо. Если ты скачивал копию прогресса, создай новый аккаунт и загрузи её в Настройках.'), 'bad'); return; }
    var mail = $('#eMail').value;
    if (!A.emailOk(mail)){ setMsg('aMsg', T('Впиши свою почту выше, и мы пришлём ссылку для нового пароля.'), 'bad'); $('#eMail').focus(); return; }
    setMsg('aMsg', T('Проверяю…'));
    A.reset(mail).then(function(){ setMsg('aMsg', T('Если такой аккаунт есть, на {0} придёт письмо со ссылкой для нового пароля.', mail), 'good'); })
      .catch(function(e){ setMsg('aMsg', errText(e && e.code), 'bad'); });
  }
  function emailGo(){
    var reg = emailTab === 'register', mail = $('#eMail').value, pass = $('#ePass').value;
    if (!A.emailOk(mail)){ setMsg('aMsg', errText('bad-email'), 'bad'); $('#eMail').focus(); return; }
    if (pass.length < 6){ setMsg('aMsg', errText('weak-password'), 'bad'); $('#ePass').focus(); return; }
    if (reg && pass !== $('#ePass2').value){ setMsg('aMsg', errText('mismatch'), 'bad'); $('#ePass2').focus(); return; }
    lockAuth(true); setMsg('aMsg', T('Проверяю…'));
    var p = reg ? A.register(mail, pass, $('#eName').value) : A.login(mail, pass);
    p.then(function(u){
      if (reg && A.online) toast(T('Мы отправили письмо: подтверди почту, чтобы засчитывались приглашения друзей.'));
      enter(u, reg ? A.cleanName($('#eName') ? $('#eName').value : '') : '');
    })
     .catch(function(e){ lockAuth(false); setMsg('aMsg', errText(e && e.code), 'bad'); });
  }

  /* ---------- a new language reloads the page: keep where the person was and what they typed ---------- */
  var KEY_KEEP = NS + '-keep', AUTH_FIELDS = ['eName', 'eMail', 'ePass', 'ePass2'];
  function changeLang(code){
    if (code === HS.lang || !HS.setLang(code)) return;
    var k = {at: Date.now(), uid: user ? user.id : null}, onScreen = !$('#screen').hidden;
    if (onScreen && !user){
      k.auth = {mode: authMode, tab: emailTab, f: {}};
      AUTH_FIELDS.forEach(function(id){ var el = $('#' + id); if (el && el.value) k.auth.f[id] = el.value; });
    } else if (onScreen && user && draft){
      var d = Object.assign({}, draft); delete d._res;
      k.q = {draft: d, steps: steps, stepI: stepI, editing: editing};
    } else if (user && !$('#settings').hidden){
      k.settings = {top: $('#settings .sheet-win').scrollTop};
    }
    /* sessionStorage lives only in this tab, and the copy is read back and deleted right after the reload */
    try{ sessionStorage.setItem(KEY_KEEP, JSON.stringify(k)); }catch(e){}
    var url = new URL(location.href);
    if (url.searchParams.has('lang')){ url.searchParams.set('lang', code); location.replace(url.href); }   /* ?lang= in the address wins over the saved choice */
    else location.reload();
  }
  var kept = (function(){
    try{ var k = JSON.parse(sessionStorage.getItem(KEY_KEEP)); sessionStorage.removeItem(KEY_KEEP); return k && Date.now() - k.at < 120000 ? k : null; }catch(e){ return null; }
  })();
  function keptFor(part, u){ var k = kept; if (!k || !k[part] || (k.uid || null) !== (u ? u.id : null)) return null; kept = null; return k[part]; }
  function resumeQuestions(q){
    draft = q.draft; editing = !!q.editing && !!(profile && profile.done);
    if (!draft.fitness || !draft.study || !Array.isArray(draft.goals)) return false;
    buildSteps();
    if (Array.isArray(q.steps) && q.steps.length) steps = q.steps;   /* goals picked but not yet confirmed keep the old steps */
    stepI = Math.max(0, Math.min(steps.length - 1, q.stepI | 0));
    renderStep(); return true;
  }
  function startAuth(){
    var a = keptFor('auth', null);
    if (a){ authMode = a.mode === 'email' ? 'email' : 'home'; emailTab = a.tab === 'login' ? 'login' : 'register'; }
    renderAuth();
    if (a && a.f) AUTH_FIELDS.forEach(function(id){ var el = $('#' + id); if (el && a.f[id]) el.value = a.f[id]; });
  }

  /* ---------- after sign-in ---------- */
  function claimLegacy(uid){
    /* data saved before accounts existed goes to the first account on this device */
    if (raw(KEY_LEGACY)) return;
    APPS.forEach(function(app){
      var old = raw(BASES[app]);
      if (old && !raw(dataKey(app, uid))){
        put(dataKey(app, uid), old);
        ['-bk', '-snap', '-cbk', '-view'].forEach(function(s){ var v = raw(BASES[app] + s); if (v != null) put(dataKey(app, uid) + s, v); });
      }
    });
    put(KEY_LEGACY, '1');
  }
  /* Online accounts switched on later: a player's progress from an account kept on this device moves, once,
     into the first online account that has no progress of its own. Every key of that account is copied
     under the new id; the device account itself is left as it was. */
  function deviceProgress(){
    if (!A.online || !A.local) return null;
    var moved = get(NS + '-moved') || {}, best = null, ses = get(NS + '-session');
    A.local.accounts().forEach(function(a){
      var p = get(pKey(a.id));
      if (!p || !p.done || moved[a.id]) return;
      var at = (a.id === ses ? 1e15 : 0) + (+p.updatedAt || 0);
      if (!best || at > best.at) best = {id: a.id, name: p.name || a.name || '', at: at};
    });
    return best;
  }
  function moveDeviceProgress(uid){
    var from = deviceProgress(); if (!from || from.id === uid) return false;
    var p = get(pKey(uid)); if (p && p.done) return false;          /* this online account has its own progress */
    var keys = [];
    for (var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if (k && k.indexOf(from.id) >= 0) keys.push(k); }
    keys.forEach(function(k){ var v = raw(k); if (v != null) localStorage.setItem(k.split(from.id).join(uid), v); });
    var moved = get(NS + '-moved') || {}; moved[from.id] = uid; put(NS + '-moved', moved);
    DOCS.forEach(queuePush);
    setTimeout(function(){ toast(T('Прогресс с этого устройства перенесён в онлайн-аккаунт.')); }, 600);
    return true;
  }
  function enter(u, nameHint){
    user = u; busy();
    claimLegacy(u.id);
    return syncDown(u).then(function(){
      moveDeviceProgress(u.id);
      profile = get(pKey(u.id));
      var q = keptFor('q', u), st = keptFor('settings', u);
      if (q && resumeQuestions(q)) return;
      if (profile && profile.done){
        showApp();
        if (st){ openSettings(); var w = $('#settings .sheet-win'); if (w) w.scrollTop = st.top || 0; }
        else takeInvite(false);
      }
      else startQuestions(false, nameHint || u.name || '');
    });
  }

  /* a friend's invite link: a new player joins through it (bonus for both), anyone else just adds the friend */
  function takeInvite(isNew){
    var card = S.takePending(); if (!card || !user) return;
    S.accept(card, isNew).then(function(r){
      if (r.error) return;
      show('friends', true); updateMe();
      toast(isNew ? T('{0} теперь в друзьях. Бонус друзей: +{1}%', card.n, S.bonus(user.id)) : T('{0} теперь в друзьях', card.n));
    });
  }

  /* ---------- online sync (Firebase only): newest copy wins, pushes a few seconds after a change ---------- */
  var DOCS = ['profile', 'study', 'workout'], pending = {}, pushT = 0, watching = false;
  /* a copy that could not be read online (no connection, a slow network) is never sent until it has been
     read: else a new device's empty start could replace real progress. It is read again every few seconds. */
  var unsure = {}, unsureT = 0;
  function docKey(n, uid){ return n === 'profile' ? pKey(uid) : dataKey(n, uid); }
  function stamp(n, json){ try{ var o = JSON.parse(json); return Number(n === 'workout' ? o.updated : o.updatedAt) || 0; }catch(e){ return 0; } }
  /* online copy d against this device's copy: the newer one wins. fresh = this device had nothing when
     signing in, so whatever it made since is only an empty start, and the online copy wins. */
  function takeDown(n, uid, d, fresh){
    var loc = raw(docKey(n, uid));
    if (!d || typeof d.json !== 'string'){ if (loc) queuePush(n); return false; }   /* nothing online yet: send this device's copy */
    if (!loc || fresh || stamp(n, d.json) > stamp(n, loc)){ if (loc === d.json) return false; put(docKey(n, uid), d.json); return true; }
    if (stamp(n, loc) > stamp(n, d.json)) queuePush(n);
    return false;
  }
  function retryUnsure(){
    clearTimeout(unsureT);
    unsureT = setTimeout(function(){
      if (!user || !A.online) return;
      var uid = user.id, took = false;
      Promise.all(Object.keys(unsure).map(function(n){
        var had = unsure[n].had;
        return A.pull(uid, n).then(function(d){
          if (!user || user.id !== uid) return;
          delete unsure[n];
          if (takeDown(n, uid, d, !had && d && typeof d.json === 'string')) took = true;
        }).catch(function(){});
      })).then(function(){
        if (!user || user.id !== uid) return;
        if (took){ location.reload(); return; }   /* the real progress arrived: start again with it */
        if (Object.keys(unsure).length) retryUnsure();
      });
    }, typeof window.__hsRetry === 'number' ? window.__hsRetry : 8000);   /* tests make it shorter */
  }
  function syncDown(u){
    if (!A.online) return Promise.resolve();
    unsure = {};
    return Promise.all(DOCS.map(function(n){
      var had = !!raw(docKey(n, u.id));
      return A.pull(u.id, n).then(function(d){ takeDown(n, u.id, d, false); })
        .catch(function(){ unsure[n] = {had: had}; });
    })).then(function(){
      if (Object.keys(unsure).length) retryUnsure();
      if (watching) return; watching = true;
      window.addEventListener('storage', function(e){ if (user) DOCS.forEach(function(n){ if (e.key === docKey(n, user.id)) queuePush(n); }); });
      document.addEventListener('visibilitychange', function(){ if (document.hidden) flush(); });
      window.addEventListener('pagehide', flush);   /* a reload or a closed tab still sends the last change */
    });
  }
  function queuePush(n){ if (!A.online || !user || unsure[n]) return; pending[n] = 1; clearTimeout(pushT); pushT = setTimeout(flush, 2500); }
  function flush(){
    if (!A.online || !user) return;
    Object.keys(pending).forEach(function(n){ var j = raw(docKey(n, user.id)); if (j && !unsure[n]) A.push(user.id, n, j, stamp(n, j) || Date.now()).catch(function(){}); });
    pending = {};
    S.publish(false);
  }
  function saveProfile(){ profile.updatedAt = Date.now(); put(pKey(user.id), profile); queuePush('profile'); }

  /* ---------- the app: bar + two frames ---------- */
  function frameUrl(app){
    var f = $('#f-' + app);
    return f.dataset.src + '?u=' + encodeURIComponent(user.id) + '&lang=' + HS.lang + '&ns=' + NS;
  }
  function pickApp(){
    var V = views(), h = location.hash.slice(1); if (V.indexOf(h) >= 0) return h;
    return V[0];   /* the app always starts on Today; a link with #study and so on still opens that part */
  }
  function show(app, push){
    var V = views(); if (V.indexOf(app) < 0) app = V[0];
    NAV.forEach(function(v){ $('.seg [data-app="' + v + '"]').hidden = V.indexOf(v) < 0; });
    document.body.classList.toggle('no-study', V.indexOf('study') < 0);
    APPS.forEach(function(a){
      var f = $('#f-' + a), on = a === app;
      if (on || (app === 'today' && V.indexOf(a) >= 0)) loadFrame(a);   /* Today reads both parts, so they load behind it */
      f.hidden = !on;
    });
    var td = $('#today'); td.hidden = app !== 'today';
    if (app === 'today'){ renderToday(); tellAll({type: 'today-get'}); }
    NAV.forEach(function(v){ var b = $('.seg [data-app="' + v + '"]'), on = v === app; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on || (app === 'ach' && v === 'today') ? 0 : -1; });
    $$('[data-act="ach"]').forEach(function(b){ b.setAttribute('aria-pressed', app === 'ach' ? 'true' : 'false'); });
    var fr = $('#friends'); fr.hidden = app !== 'friends';
    if (app === 'friends'){ S.render(); S.sync().then(function(changed){ if (changed && !fr.hidden) S.render(); updateMe(); }); }
    else S.closeDuel();
    var ac = $('#ach'); ac.hidden = app !== 'ach';
    if (app === 'ach'){ S.renderAch(); ac.scrollTop = 0; }
    document.body.dataset.view = app;
    put(KEY_APP, app);
    if (push && location.hash !== '#' + app) history.replaceState(null, '', '#' + app);
    document.title = ({today: T('Сегодня'), study: T('Учёба'), workout: T('Тренировки'), friends: T('Друзья'), ach: T('Достижения')})[app] + ' · Hunter System';
  }
  /* while Friends is open, the board fills by itself: new friends and their latest numbers */
  setInterval(function(){
    var fr = $('#friends');
    if (!user || !A.online || document.hidden || !fr || fr.hidden) return;
    S.tick().then(function(ch){ if (ch && !fr.hidden) S.render(); updateMe(); });
  }, typeof window.__hsFriendsPoll === 'number' ? window.__hsFriendsPoll : 30000);   /* tests make it shorter */
  /* load each part the first time it is needed */
  function loadFrame(a){ var f = $('#f-' + a); if (f && !f.dataset.loaded){ f.dataset.loaded = '1'; f.src = frameUrl(a); } }

  /* ---------- keeping progress safe: a guest, or any account without online accounts, lives on this device only.
     A guest sees the reminder on Today from the first visit (link an email or download a copy); an email account
     on this device only, after 2 days. "Later" or a downloaded copy hides it for 2 days. ---------- */
  var SAFE_DAYS = 2;
  function safeKey(){ return NS + '-safe-' + user.id; }
  function deviceOnly(){ return !!user && (user.kind === 'guest' || !A.online); }
  function safeDue(){
    if (!deviceOnly()) return false;
    var k = safeKey(), v = get(k);
    if (!v || typeof v !== 'object' || !(v.last > 0)){
      if (user.kind === 'guest') return true;
      put(k, {last: Date.now()}); return false;
    }
    return Date.now() - v.last >= SAFE_DAYS * 864e5;
  }
  function safeDone(){ if (user) put(safeKey(), {last: Date.now()}); }
  function safeHtml(){
    if (!safeDue()) return '';
    var guest = user.kind === 'guest';
    return '<section class="win alert tdsafe"><div class="win-b"><p>' + (guest ? T('Ты играешь как гость: прогресс хранится только в этом браузере. Привяжи почту или скачай копию, чтобы не потерять его.') :
        T('Прогресс хранится только на этом устройстве. Скачай копию, чтобы не потерять его, если браузер очистится.')) + '</p><div class="row">' +
      '<button class="btn solid" data-act="safe-export">' + T('Скачать копию') + '</button>' +
      (guest ? '<button class="btn" data-act="safe-link">' + T('Привязать почту') + '</button>' : '') +
      '<button class="btn ghost" data-act="safe-later">' + T('Позже') + '</button></div></div></section>';
  }

  /* ---------- Today: the day's study blocks and exercises in one list; the parts send them ({type:'today'}) ---------- */
  var TODAY = {};
  function dayKey(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function todayFresh(a){ var d = TODAY[a]; return d && d.day === dayKey() ? d : null; }
  function tdRow(a, it, locked){
    return '<li><button class="tdi' + (it.done ? ' done' : '') + '" data-act="td-tick" data-app="' + a + '" data-id="' + esc(it.id) + '" role="checkbox" aria-checked="' + !!it.done + '"' + (locked ? ' disabled' : '') + '>' +
      '<i class="bx" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>' +
      '<span class="tx"><b>' + esc(it.n) + '</b><small>' + esc(it.s || '') + '</small></span>' + (it.r ? '<span class="rp">' + esc(it.r) + '</span>' : '') + '</button></li>';
  }
  function tdOpen(a){ return '<button class="btn" data-act="td-open" data-id="' + a + '">' + (a === 'study' ? T('Открыть Учёбу') : T('Открыть Тренировки')) + '</button>'; }
  function renderToday(){
    var el = $('#today'); if (!el || el.hidden) return;
    var V = views(), parts = [], all = 0, got = 0;
    var s = V.indexOf('study') >= 0 ? todayFresh('study') : null, w = todayFresh('workout');
    if (V.indexOf('study') >= 0){
      var sh;
      if (!s) sh = '<p class="note">' + T('Загрузка…') + '</p>';
      else {
        var sd = s.items.filter(function(x){ return x.done; }).length; all += s.items.length; got += sd;
        sh = (s.items.length ? '<ul class="tdl">' + s.items.map(function(x){ return tdRow('study', x, s.closed); }).join('') + '</ul>' : '<p class="note">' + T('На сегодня учебных блоков нет.') + '</p>');
        sh = '<div class="win-h"><span class="tt">' + T('Учёба') + '</span><span class="r">' + sd + ' / ' + s.items.length + '</span></div><div class="win-b">' + sh;
      }
      if (!s) sh = '<div class="win-h"><span class="tt">' + T('Учёба') + '</span></div><div class="win-b">' + sh;
      parts.push('<section class="win tdw">' + sh + '<div class="row">' + tdOpen('study') + '</div></div></section>');
    }
    var wh;
    if (!w) wh = '<div class="win-h"><span class="tt">' + T('Тренировки') + '</span></div><div class="win-b"><p class="note">' + T('Загрузка…') + '</p>';
    else {
      var wd = w.items.filter(function(x){ return x.done; }).length, full = w.items.length > 0 && wd === w.items.length;
      all += w.items.length; got += wd;
      wh = '<div class="win-h"><span class="tt">' + T('Тренировки') + '</span><span class="r">' + (w.rest ? T('день отдыха') : wd + ' / ' + w.items.length) + '</span></div><div class="win-b">' +
        (w.rest ? '<p class="note">' + T('Сегодня отдых: мышцы растут, пока ты отдыхаешь. Серия не собьётся. Следующая тренировка: {0}.', w.next) + '</p>'
          : w.items.length ? '<p class="note">' + T('Число — норма на весь день. Отметь, когда сделал.') + '</p><ul class="tdl">' + w.items.map(function(x){ return tdRow('workout', x, w.claimed); }).join('') + '</ul>' +
            (w.claimed ? '<p class="ok">' + T('Квест дня выполнен. Награда получена.') + '</p>'
              : full ? '<p class="note">' + esc(w.reward) + '</p><button class="btn solid" data-act="td-claim">' + T('Получить награду') + '</button>' : '')
          : '<p class="note">' + T('Упражнений на сегодня нет. Добавь их в Тренировках.') + '</p>');
    }
    parts.push('<section class="win tdw">' + wh + '<div class="row">' + tdOpen('workout') + '</div></div></section>');
    var day = '';
    try{ day = new Intl.DateTimeFormat(HS.locale, {weekday: 'long', day: 'numeric', month: 'long'}).format(new Date()); }catch(e){}
    var pc = all ? Math.round(got / all * 100) : 0, top = el.scrollTop;
    var pens = [s && s.pen ? 'study' : '', w && w.pen ? 'workout' : ''].filter(Boolean);
    var penHtml = pens.length ? '<section class="win alert tdpen"><div class="win-b"><p>' + T('Есть штрафное задание за пропущенный день. Сегодняшние задания открыты, а штраф можно сделать когда удобно.') + '</p><div class="row">' +
      pens.map(function(a){ return '<button class="btn warn" data-act="td-pen" data-id="' + a + '">' + (pens.length > 1 ? (a === 'study' ? T('Пройти штраф Учёбы') : T('Пройти штраф Тренировок')) : T('Пройти штраф')) + '</button>'; }).join('') + '</div></div></section>' : '';
    el.innerHTML = '<div class="td"><section class="win tdh"><div class="win-b"><h2>' + T('Сегодня') + '<small>' + esc(day) + '</small></h2>' +
      '<i class="meter"><i style="width:' + pc + '%"></i></i><p class="note">' + (all ? T('Сделано {0} из {1}. Отмечай здесь или открой нужную часть, там таймер и подробности.', got, all) : T('Задания дня появятся здесь.')) + '</p></div></section>' +
      safeHtml() + penHtml + parts.join('') + '</div>';
    el.scrollTop = top;
  }
  /* the player card in the bar: avatar, name, this week's numbers */
  function updateMe(){
    if (!user || !profile) return;
    var name = profile.name || user.name || '', st = S.stats(user.id), b = S.bonus(user.id);
    $('#meBtn').innerHTML = S.avatarHtml(profile.avatar, name);
    $('#meName').textContent = name;
    var hu = HS.hunter.info(user.id), mana = HS.hunter.mana(user.id);
    $('#meSub').textContent = T('LV {0} · ранг {1} · {2} маны', hu.level, hu.rank.k, HS.num(mana));
    $('#meChip').innerHTML = HS.hunter.emblem(hu.ri, 'sm') + '<b>LV ' + hu.level + '</b><span><i aria-hidden="true"></i>' + HS.num(mana) + '</span>';   /* phones: level and mana next to the avatar */
    $('#sideStats').innerHTML = '<div class="ss"><span>' + T('Сегодня') + '</span><b class="' + (st.today ? 'ok' : '') + '">' + (st.today ? T('цель выполнена') : T('цель ждёт')) + '</b></div>' +
      '<div class="ss"><span>' + T('Целей за неделю') + '</span><b>' + st.wt + '</b></div>' +
      '<div class="ss"><span>' + T('Бонус друзей') + '</span><b class="gold">+' + b + '%</b></div>' +
      '<div class="ss"><span>' + T('Серия') + '</span><b>' + st.st + '</b></div>' +
      '<div class="ss"><span>' + T('Мана') + '</span><b class="gold">' + HS.num(mana) + '</b></div>';
    /* one level for the whole platform: say so when it grows */
    var lk = NS + '-lv-' + user.id, was = +raw(lk) || 0;
    if (hu.level !== was) put(lk, hu.level);
    if (was && hu.level > was){
      toast(HS.hunter.rankIndex(was) < hu.ri ? T('Новый ранг: {0}! Уровень {1}', hu.rank.k, hu.level) : T('Уровень повышен: LV {0}', hu.level));
    }
    /* something new earned: say so (one message, the newest first) */
    var nw = profile.done ? S.fresh() : [];
    if (nw.length){
      var last = nw[nw.length - 1];
      toast((last.gate ? T('Новая эмблема врат: {0}', last.n) : T('Достижение получено: {0}', last.n)) + (nw.length > 1 ? ' ' + T('(и ещё {0})', nw.length - 1) : ''));
      if (!$('#ach').hidden) S.renderAch();
    }
  }
  /* testing on this computer only (file://, never the website): index.html#lv=75 lifts the signed-in
     hunter to that level, like tools/set-level.html, and lets both parts make today's gates again */
  function devLevel(){
    var m = location.protocol === 'file:' && user && /(?:^#|&)lv=(\d{1,3})\b/.exec(location.hash);
    if (!m) return false;
    try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){}
    var lv = Math.min(200, Math.max(2, +m[1])), wk = dataKey('workout', user.id), w = get(wk), sk = dataKey('study', user.id), st = get(sk);
    if (!w || typeof w !== 'object'){ setTimeout(function(){ toast(T('Сначала открой Тренировки один раз.'), true); }, 600); return false; }
    var need = function(l){ return 150 * (l - 1) + 20 * (l - 1) * (l - 2); };
    var have = Math.max(0, +(st && st.xp) || 0) + Math.max(0, +w.totalXp || 0);
    if (have >= need(lv)) return false;
    w.totalXp = Math.max(0, +w.totalXp || 0) + need(lv) - have;
    if ((+w.level || 0) < lv){ w.level = lv; w.xp = 0; }
    if (Array.isArray(w.gates) && !w.gates.some(function(g){ return g && g.st === 'cleared'; })) w.gates = [];
    put(wk, w);
    if (st && st.gates && Array.isArray(st.gates.list) && !st.gates.list.some(function(g){ return g && g.done; })){ st.gates.list = []; put(sk, st); }
    return true;
  }
  function showApp(){
    $('#screen').hidden = true; $('#screen').innerHTML = '';
    if (devLevel()) resetFrames();
    HS.heroes.apply(profile && profile.hero);
    $('#bar').hidden = false;
    updateMe();
    show(pickApp(), false);
  }
  /* a fresh frame: removing the old one lets it finish saving before we touch its data */
  function resetFrames(){
    TODAY = {};
    APPS.forEach(function(a){
      var f = $('#f-' + a), n = f.cloneNode(false);
      n.removeAttribute('src'); delete n.dataset.loaded; n.hidden = true;
      f.parentNode.replaceChild(n, f);
    });
  }
  function tell(app, msg){
    var f = $('#f-' + app);
    if (f && f.dataset.loaded && f.contentWindow){ msg.hs = 1; try{ f.contentWindow.postMessage(msg, '*'); }catch(e){} }
  }
  function tellAll(msg){ APPS.forEach(function(a){ tell(a, Object.assign({}, msg)); }); }

  /* ---------- first-run questions ---------- */
  var gi = function(d){ return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var GICON = {
    strength: gi('<path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/>'),
    fat: gi('<path d="M12 3c1 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1.2 2.5 2.2 2.8C11 9 11 6 12 3z"/>'),
    endurance: gi('<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
    study: gi('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6"/>'),
    language: gi('<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>'),
    discipline: gi('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>')
  };
  var GOAL_INFO = function(){ return {
    strength:   {ico: GICON.strength, name: T('Сила'), hint: T('Больше отжиманий и подтягиваний подряд')},
    fat:        {ico: GICON.fat, name: T('Похудение и рельеф'), hint: T('Больше движения каждый день')},
    endurance:  {ico: GICON.endurance, name: T('Выносливость'), hint: T('Дольше бегать, меньше уставать')},
    study:      {ico: GICON.study, name: T('Учёба и экзамены'), hint: T('Блоки фокуса по предметам')},
    language:   {ico: GICON.language, name: T('Иностранный язык'), hint: T('Каждый день понемногу')},
    discipline: {ico: GICON.discipline, name: T('Дисциплина и режим'), hint: T('Чтение, растяжка, привычки')}
  }; };
  function startQuestions(edit, nameHint, at){
    editing = !!edit;
    var src = edit && profile ? JSON.parse(JSON.stringify(profile)) : {};
    var lv = P.LEVELS.beginner;
    draft = {
      name: src.name || A.cleanName(nameHint || ''),
      avatar: S.avatarOk(src.avatar) ? src.avatar : '', avatarSm: S.avatarOk(src.avatarSm) ? src.avatarSm : '',
      hero: HS.heroes.ok(src.hero) ? src.hero : 'shadow',
      fitness: src.fitness ? Object.assign({}, src.fitness) : {push: lv.push, pull: lv.pull, squat: lv.squat, plank: lv.plank},
      days: src.days || 0,
      goals: src.goals ? src.goals.slice() : [],
      targets: src.targets ? Object.assign({}, src.targets) : null,
      study: src.study ? {hours: src.study.hours, subjects: (src.study.subjects || []).join(', '), language: src.study.language || ''} : {hours: 2, subjects: '', language: ''},
      goalText: src.goalText || '',
      deadline: src.deadline && src.deadline > today() ? src.deadline : P.addDays(today(), 90)
    };
    draft.noBar = draft.fitness.pull == null;
    if (draft.noBar) draft.fitness.pull = 0;
    buildSteps();
    HS.heroes.apply(draft.hero);
    stepI = at ? Math.max(0, steps.indexOf(at)) : 0;
    renderStep();
  }
  function buildSteps(){
    steps = ['name', 'fitness', 'goal', 'details', 'deadline', 'plan'];
  }
  function stepper(k, val, step, max, label, off){
    return '<div class="step' + (off ? ' off' : '') + '" role="group" aria-label="' + esc(label) + '">' +
      '<button type="button" data-act="inc" data-k="' + k + '" data-d="-' + step + '" aria-label="' + esc(T('Меньше')) + '">−</button>' +
      '<input type="number" inputmode="numeric" min="0" max="' + max + '" data-k="' + k + '" value="' + esc(val) + '" aria-label="' + esc(label) + '">' +
      '<button type="button" data-act="inc" data-k="' + k + '" data-d="' + step + '" aria-label="' + esc(T('Больше')) + '">+</button></div>';
  }
  function fitProfile(){
    var f = Object.assign({}, draft.fitness); if (draft.noBar) f.pull = null;
    return {fitness: f, goals: draft.goals, targets: draft.targets, study: draft.study, goalText: draft.goalText, deadline: draft.deadline, name: draft.name, days: draft.days || null};
  }
  function renderStep(msg){
    var s = steps[stepI], body = '', title = '', sub = '';
    var dots = '<div class="dots" aria-hidden="true">' + steps.map(function(x, i){ return '<i class="' + (i === stepI ? 'on' : i < stepI ? 'done' : '') + '"></i>'; }).join('') + '</div>';
    if (s === 'name'){
      title = T('Как тебя называть?'); sub = T('Имя или ник увидишь в профиле охотника.');
      body = '<div class="fld"><label for="qName">' + T('Имя или ник') + '</label><input type="text" id="qName" data-k="name" maxlength="24" autocomplete="nickname" value="' + esc(draft.name) + '" placeholder="' + esc(T('Например: Шадоу')) + '"></div>' +
        '<div class="fld"><span class="lb">' + T('Аватар (необязательно)') + '</span>' + S.avatarPicker(draft.avatar, draft.name) + '</div>' +
        '<div class="fld"><span class="lb">' + T('Твой герой') + '</span>' + heroPicker(draft.hero) + '</div>';
    } else if (s === 'fitness'){
      title = T('Твоя форма сейчас'); sub = T('Сколько получится за один подход с хорошей техникой. Не знаешь — выбери уровень, цифры подставятся.');
      var lv = '<div class="chips">' + ['beginner', 'intermediate', 'advanced'].map(function(k){
        return '<button class="chip" data-act="level" data-id="' + k + '" aria-pressed="false">' + ({beginner: T('Новичок'), intermediate: T('Средний'), advanced: T('Продвинутый')})[k] + '</button>'; }).join('') + '</div>';
      var f = draft.fitness;
      body = lv + '<div>' +
        '<div class="qrow"><div class="ql">' + T('Отжимания') + '<small>' + T('максимум подряд') + '</small></div>' + stepper('f.push', f.push, 1, 500, T('Отжимания')) + '</div>' +
        '<div class="qrow"><div class="ql">' + T('Подтягивания') + '<small>' + T('максимум подряд') + '</small><label class="chk"><input type="checkbox" id="noBar"' + (draft.noBar ? ' checked' : '') + '> ' + T('Нет турника') + '</label></div>' + stepper('f.pull', f.pull, 1, 100, T('Подтягивания'), draft.noBar) + '</div>' +
        '<div class="qrow"><div class="ql">' + T('Приседания') + '<small>' + T('максимум подряд') + '</small></div>' + stepper('f.squat', f.squat, 1, 1000, T('Приседания')) + '</div>' +
        '<div class="qrow"><div class="ql">' + T('Планка') + '<small>' + T('секунд') + '</small></div>' + stepper('f.plank', f.plank, 5, 1800, T('Планка')) + '</div></div>';
    } else if (s === 'goal'){
      title = T('Твоя цель'); sub = T('Выбери до трёх направлений.');
      var G = GOAL_INFO();
      body = '<div class="goals">' + P.GOALS.map(function(k){
        var on = draft.goals.indexOf(k) >= 0;
        return '<button class="goal" data-act="goal" data-id="' + k + '" aria-pressed="' + on + '"><span class="ico" aria-hidden="true">' + G[k].ico + '</span><b>' + esc(G[k].name) + '</b><small>' + esc(G[k].hint) + '</small></button>';
      }).join('') + '</div>' +
        '<div class="fld"><label for="qText">' + T('Цель своими словами (необязательно)') + '</label><textarea id="qText" data-k="goalText" maxlength="140" placeholder="' + esc(T('Например: 15 подтягиваний к лету и сдать сессию')) + '">' + esc(draft.goalText) + '</textarea></div>';
    } else if (s === 'details'){
      title = T('Подробнее о цели'); sub = T('Цифры подставлены сами. Поправь, если хочешь другое.');
      var g = draft.goals, parts = [];
      if (g.indexOf('strength') >= 0){
        if (!draft.targets) draft.targets = P.suggestTargets(fitProfile().fitness);
        var t = draft.targets;
        parts.push('<div><div class="lb">' + T('Хочу уметь подряд') + '</div>' +
          '<div class="qrow"><div class="ql">' + T('Отжимания') + '<small>' + T('сейчас {0}', draft.fitness.push) + '</small></div>' + stepper('t.push', t.push, 1, 1000, T('Цель: отжимания')) + '</div>' +
          (draft.noBar ? '' : '<div class="qrow"><div class="ql">' + T('Подтягивания') + '<small>' + T('сейчас {0}', draft.fitness.pull) + '</small></div>' + stepper('t.pull', t.pull || 1, 1, 200, T('Цель: подтягивания')) + '</div>') +
          '<div class="qrow"><div class="ql">' + T('Приседания') + '<small>' + T('сейчас {0}', draft.fitness.squat) + '</small></div>' + stepper('t.squat', t.squat, 1, 2000, T('Цель: приседания')) + '</div>' +
          '<div class="qrow"><div class="ql">' + T('Планка, секунд') + '<small>' + T('сейчас {0}', draft.fitness.plank) + '</small></div>' + stepper('t.plank', t.plank, 5, 3600, T('Цель: планка')) + '</div></div>');
      }
      if (g.some(function(x){ return x === 'strength' || x === 'fat' || x === 'endurance' || x === 'discipline'; })){
        var lvl = P.levelOf(fitProfile().fitness), dd = draft.days || P.DEFAULT_DAYS[lvl];
        parts.push('<div class="fld"><span class="lb">' + T('Тренировок в неделю') + '</span><div class="chips">' + [2, 3, 4, 5, 6].map(function(n){
          return '<button class="chip" data-act="days" data-id="' + n + '" aria-pressed="' + (dd === n) + '">' + esc(T('{0} дн.', n)) + '</button>'; }).join('') + '</div>' +
          '<p class="note">' + esc(T('Остальные дни — отдых: мышцы растут, пока ты восстанавливаешься. Для твоего уровня советуем {0}.', P.DEFAULT_DAYS[lvl])) + '</p></div>');
      }
      if (g.indexOf('study') >= 0){
        parts.push('<div class="fld"><span class="lb">' + T('Учёба в день') + '</span><div class="chips">' + [1, 2, 3, 4, 6].map(function(h){
          return '<button class="chip" data-act="hours" data-id="' + h + '" aria-pressed="' + (draft.study.hours === h) + '">' + esc(T('{0} ч', h)) + '</button>'; }).join('') + '</div></div>' +
          '<div class="fld"><label for="qSubj">' + T('Предметы через запятую') + '</label><input type="text" id="qSubj" data-k="study.subjects" maxlength="200" value="' + esc(draft.study.subjects) + '" placeholder="' + esc(T('Например: Математика, Физика, История')) + '"></div>');
      }
      if (g.indexOf('language') >= 0){
        parts.push('<div class="fld"><label for="qLang">' + T('Какой язык учишь?') + '</label><input type="text" id="qLang" data-k="study.language" maxlength="30" value="' + esc(draft.study.language) + '" placeholder="' + esc(T('Например: английский')) + '"></div>');
      }
      body = parts.join('<div style="height:6px"></div>');
    } else if (s === 'deadline'){
      title = T('К какому сроку?'); sub = T('План будет расти постепенно и выйдет на цель к этой дате.');
      var w = Math.max(1, Math.ceil(P.daysBetween(today(), draft.deadline) / 7));
      body = '<div class="chips">' + [[30, T('1 месяц')], [90, T('3 месяца')], [182, T('6 месяцев')], [365, T('1 год')]].map(function(o){
        var k = P.addDays(today(), o[0]);
        return '<button class="chip" data-act="dl" data-id="' + o[0] + '" aria-pressed="' + (draft.deadline === k) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>' +
        '<div class="fld"><label for="qDate">' + T('Своя дата') + '</label><input type="date" id="qDate" data-k="deadline" min="' + P.addDays(today(), 7) + '" max="' + P.addDays(today(), 730) + '" value="' + esc(draft.deadline) + '"></div>' +
        '<p class="note" id="dlNote">' + esc(T('Срок: {0} · {1} {2}', HS.fullDate(draft.deadline), w, HS.plural(w, 'неделя', 'недели', 'недель'))) + '</p>';
    } else if (s === 'plan'){
      var res = P.makePlan(fitProfile(), today()), first = res.entries[0].plan, last = res.entries[res.entries.length - 1].plan;
      draft._res = res;
      title = T('Твой план готов'); sub = T('Каждую неделю нагрузка понемногу растёт. Поменять план можно в любой момент.');
      var rows = first.workout.map(function(wk, i){
        var end = last.workout[i] ? last.workout[i].reps : wk.reps, u = P.unitOf(wk.id), st = P.sets(wk.reps, u);
        var how = !st ? '' : st.even ? T('{0} {1} по {2}', st.n, HS.plural(st.n, 'подход', 'подхода', 'подходов'), u === 'sec' ? T('{0} сек', st.each) : st.each)
          : T('Подходы: {0}', st.list.join(' + ') + (u === 'sec' ? ' ' + T('сек') : ''));
        return '<div class="pl"><span class="n">' + esc(wk.name) + (how ? '<small>' + esc(how) + '</small>' : '') + '</span><span class="v">' + HS.num(wk.reps) + (end !== wk.reps ? ' <small>→ ' + HS.num(end) + '</small>' : '') + '</span></div>';
      }).join('');
      var wdShort = HS.weekdays('short'), order = [1, 2, 3, 4, 5, 6, 0];
      var days = '<div class="wk days">' + order.map(function(d){ var r = res.rest.indexOf(d) >= 0;
        return '<div class="' + (r ? 'off' : 'on') + '"><span>' + esc(wdShort[d]) + '</span><b>' + (r ? '–' : '✓') + '</b><small>' + esc(r ? T('отдых') : T('трен.')) + '</small></div>'; }).join('') + '</div>';
      var restName = T('Отдых и прогулка');   /* "rest and a walk" is not a study block: Sunday shows rest, not 1 */
      var wk = '<div class="wk">' + order.map(function(d){ var n = first.study[d].filter(function(e){ return e.name !== restName; }).length;
        return '<div class="' + (n ? 'on' : 'off') + '"><span>' + esc(wdShort[d]) + '</span><b>' + (n || '–') + '</b>' + (n ? '' : '<small>' + esc(T('отдых')) + '</small>') + '</div>'; }).join('') + '</div>';
      var warn = res.warnings.map(function(x){
        return '<div class="warn">' + esc(T('«{0}»: цель {1} к сроку слишком резкая. План растёт безопасно, до {2} в день. Продли срок, если хочешь больше.', x.name, HS.num(Math.round(x.wanted / (x.unit === 'sec' ? 1.5 : 2))), HS.num(x.safe))) + '</div>';
      }).join('');
      var hasStudy = res.studyBlocksWeek > 0;
      body = '<div><div class="lb">' + T('Дни тренировок') + '</div>' + days + '</div>' +
        '<div><div class="lb">' + T('Сколько всего за тренировочный день: сейчас → к сроку') + '</div><div class="plist">' + rows + '</div>' +
        '<p class="note">' + esc(T('Это сумма за весь день, а не за один раз: раздели её на подходы с отдыхом 1–2 минуты между ними.')) + '</p>' +
        '<p class="note safe">' + esc(T('Это не медицинский совет. Если есть болезни или травмы, сначала посоветуйся с врачом. Почувствовал боль или головокружение — сразу остановись.')) + '</p></div>' + warn +
        (hasStudy ? '<div><div class="lb">' + T('Учебные блоки по дням (по 30 минут)') + '</div>' + wk +
          (draft.goals.indexOf('study') >= 0 ? '<p class="note">' + esc(T('Пн–пт: {0} ч в день, как ты выбрал. Суббота легче (около 60%), воскресенье — отдых и прогулка, чтобы не выгореть. Блоки любого дня можно поменять в «Изменить план».', HS.num(draft.study.hours))) + '</p>' : '') +
          '</div>' : '') +
        '<p class="note">' + esc(T('Срок: {0} · недель: {1}', HS.fullDate(res.deadline), res.weeks)) + (draft.goalText ? ' · ' + esc(draft.goalText) : '') + '</p>';
    }
    var lastStep = s === 'plan', canBack = stepI > 0 || editing;
    showScreen('<div class="wrap"><div class="topline">' + (canBack ? '<button class="back" data-act="q-back">' + ICON.back + (stepI > 0 ? T('Назад') : T('Отмена')) + '</button>' : '<span></span>') + langSelect() + '</div>' + dots +
      '<div class="card stack"><div class="sys-title"><i aria-hidden="true">!</i>' + esc(T('Квест · шаг {0} из {1}', stepI + 1, steps.length)) + '</div><div><h2>' + esc(title) + '</h2><p class="sub">' + esc(sub) + '</p></div>' + body + '<div class="msg" id="qMsg" role="alert"></div></div>' +
      '<div class="navrow"><button class="btn solid" data-act="q-next">' + (lastStep ? (editing ? T('Сохранить план') : T('Начать путь')) : T('Дальше')) + '</button></div></div>');
    if (msg) setMsg('qMsg', msg, 'bad');
    var nb = $('#noBar'); if (nb) nb.addEventListener('change', function(){ draft.noBar = nb.checked; draft.targets = null; renderStep(); });
    var inp = $('#qName'); if (inp && !draft.name) inp.focus({preventScroll: true});
  }
  function setPath(k, v){
    var p = k.split('.'), o = draft;
    if (p[0] === 'f') o = draft.fitness; else if (p[0] === 't') o = draft.targets || (draft.targets = {}); else if (p[0] === 'study') o = draft.study;
    o[p.length > 1 ? p[1] : p[0]] = v;
  }
  function getPath(k){ var p = k.split('.'); var o = p[0] === 'f' ? draft.fitness : p[0] === 't' ? (draft.targets || {}) : draft; return o[p[1]]; }
  function nextStep(){
    var s = steps[stepI];
    if (s === 'name'){ draft.name = A.cleanName(draft.name); if (!draft.name){ renderStep(T('Впиши имя или ник.')); return; } }
    if (s === 'goal'){
      if (!draft.goals.length){ renderStep(T('Выбери хотя бы одну цель.')); return; }
      if (draft.goals.indexOf('strength') < 0) draft.targets = null;
    }
    if (s === 'deadline' && !(P.isKey(draft.deadline) && draft.deadline > today())){ renderStep(T('Выбери дату в будущем.')); return; }
    if (s === 'plan'){ finishQuestions(); return; }
    stepI++; renderStep();
  }
  function finishQuestions(){
    var res = draft._res || P.makePlan(fitProfile(), today());
    var first = !profile || !profile.done;
    profile = Object.assign({v: 1}, res.profile, {name: draft.name, avatar: draft.avatar || '', avatarSm: draft.avatarSm || '', hero: draft.hero || 'shadow', done: true, terms: (profile && profile.terms) || {age: MIN_AGE, at: Date.now()}, planStart: today(), deadline: res.deadline, created: (profile && profile.created) || Date.now()});
    saveProfile();
    putPlan(user.id, res);
    A.rename(user.id, draft.name);
    showApp();
    tellAll({type: 'profile', name: profile.name});
    tell('study', {type: 'plan'});
    tell('workout', {type: 'plan'});
    toast(first ? T('Добро пожаловать, {0}! План на сегодня готов.', profile.name) : T('План обновлён с сегодняшнего дня.'));
    if (first) setTimeout(function(){ takeInvite(true); }, 300);
    S.publish(true);
  }
  /* a new avatar: in the questions it waits in the draft, otherwise it is saved at once */
  function setAvatar(av, small){
    if (/^[xg]:/.test(av) && !S.owns(profile, av)) return;               /* exclusive emblems once bought, gate emblems once earned */
    if (!$('#screen').hidden && draft){
      draft.avatar = av; draft.avatarSm = small || '';
      var pk = $('.avpick'); if (pk) pk.outerHTML = S.avatarPicker(draft.avatar, draft.name);
      return;
    }
    if (!profile) return;
    profile.avatar = av; profile.avatarSm = small || ''; saveProfile();
    updateMe(); renderSettings(); setMsg('sMsg', T('Аватар обновлён'), 'good');
    if (!$('#ach').hidden){ S.renderAch(); toast(T('Аватар обновлён')); }
    S.publish(true);
  }

  /* ---------- heroes (core/theme.js): the colour of the interface and the picture on the cards ---------- */
  function heroPicker(sel){
    var H = HS.heroes; sel = H.get(sel).id;
    return '<div class="heropick" role="group" aria-label="' + esc(T('Герой')) + '">' + H.list.map(function(h){
      return '<button type="button" class="hero-c" data-act="hero" data-id="' + h.id + '" aria-pressed="' + (h.id === sel) + '" style="--c:' + h.hex + '" title="' + esc(H.desc(h)) + '">' +
        '<img src="' + H.thumb(h.id) + '" alt="" width="120" height="160" loading="lazy" decoding="async"><span>' + esc(H.name(h)) + '</span></button>';
    }).join('') + '</div><p class="note herodesc">' + esc(H.desc(H.get(sel))) + ' ' + T('Цвет интерфейса меняется под героя.') + '</p>';
  }
  function setHero(id){
    var H = HS.heroes; if (!H.ok(id)) return;
    H.apply(id);
    var show = function(){ $$('.heropick').forEach(function(pk){ var n = pk.nextElementSibling; if (n && n.classList.contains('herodesc')) n.remove(); pk.outerHTML = heroPicker(id); }); };
    if (!$('#screen').hidden && draft){ draft.hero = id; show(); return; }
    if (!profile) return;
    profile.hero = id; saveProfile();
    tellAll({type: 'hero', id: id});
    show(); toast(T('Герой выбран: {0}', H.name(H.get(id))));
  }

  /* ---------- settings ---------- */
  var armed = {};
  function arm(key, btn, label){
    if (armed[key] && Date.now() - armed[key] < 4000){ armed[key] = 0; return true; }
    armed[key] = Date.now(); btn.textContent = label; return false;
  }
  function prefs(){ var p = get(prefKey(user.id)) || {}; var s = get(dataKey('study', user.id)) || {};
    return {sound: p.sound != null ? p.sound : s.sound !== false, music: p.music != null ? p.music : s.ambient !== false,
            timerMode: p.timerMode || s.timerMode || '25', newPerDay: p.newPerDay || (s.cards && s.cards.newPerDay) || 10}; }
  function setPref(patch){
    var p = Object.assign(get(prefKey(user.id)) || {}, patch, {at: Date.now()});
    put(prefKey(user.id), p); tellAll({type: 'prefs', prefs: p});
  }
  function goalSummary(){
    if (!profile) return '';
    var G = GOAL_INFO(), d = profile.deadline, left = d ? P.daysBetween(today(), d) : 0;
    var span = d && profile.planStart ? Math.max(1, P.daysBetween(profile.planStart, d)) : 1, gone = Math.min(1, Math.max(0, 1 - left / span));
    return '<div class="goalbox"><b>' + esc(profile.goals.map(function(g){ return G[g] ? G[g].name : g; }).join(' · ')) + '</b>' +
      (profile.goalText ? '<span>' + esc(profile.goalText) + '</span>' : '') +
      (d ? '<span class="note">' + esc(left > 0 ? T('Срок: {0} · осталось {1} {2}', HS.fullDate(d), left, HS.plural(left, 'день', 'дня', 'дней')) : T('Срок {0} прошёл. Поставь новую цель.', HS.fullDate(d))) + '</span><div class="bar"><i style="width:' + Math.round(gone * 100) + '%"></i></div>' : '') +
      '</div>';
  }
  function renderSettings(){
    var pr = prefs(), name = (profile && profile.name) || user.name || '';
    var sw = function(id, on, label){ return '<div class="tgl"><span id="' + id + 'L">' + esc(label) + '</span><button class="sw" role="switch" data-act="pref" data-id="' + id + '" aria-checked="' + on + '" aria-labelledby="' + id + 'L"></button></div>'; };
    var modes = [['25', '25 + 5'], ['50', '50 + 10'], ['30', T('30 мин')]];
    var html =
      '<div class="sec"><h3>' + T('Профиль') + '</h3><button class="btn solid ach-open" data-act="ach">' + T('Статус и достижения') + '</button><div class="prof">' + S.avatarHtml(profile && profile.avatar, name, 'lg') +
        '<div class="who"><b>' + esc(name || T('Без имени')) + '</b><small>' + esc(kindLabel(user.kind) + (user.email ? ' · ' + user.email : '') + (A.online ? ' · ' + T('онлайн') : ' · ' + T('на этом устройстве'))) + '</small></div></div>' +
        (user.kind === 'guest' ? '<div class="warn">' + T('Гостевой прогресс хранится только в этом браузере. Привяжи почту, чтобы не потерять его.') + '</div><details open><summary class="note" style="cursor:pointer">' + T('Привязать почту, чтобы не потерять прогресс') + '</summary><div class="stack" style="margin-top:10px">' +
          '<input type="email" id="uMail" placeholder="' + esc(T('Почта')) + '" autocomplete="email"><input type="password" id="uPass" placeholder="' + esc(T('Пароль (минимум 6 символов)')) + '" autocomplete="new-password">' +
          '<button class="btn" data-act="s-upgrade">' + T('Привязать') + '</button></div></details>' : '') +
        '<div class="fld"><span class="lb">' + T('Аватар') + '</span>' + S.avatarPicker(profile && profile.avatar, name) + '</div>' +
        '<div class="fld"><span class="lb">' + T('Герой') + '</span>' + heroPicker(profile && profile.hero) + '</div>' +
        '<div class="fld"><label for="sName">' + T('Имя или ник') + '</label><div class="row"><input class="grow" type="text" id="sName" maxlength="24" value="' + esc(name) + '"><button class="btn" data-act="s-name">' + T('Сохранить') + '</button></div></div>' +
        '<div class="msg" id="sMsg"></div></div>' +
      '<div class="sec"><h3>' + T('Цель и план') + '</h3>' + goalSummary() +
        '<div class="row"><button class="btn solid grow" data-act="s-goal">' + T('Изменить цель и план') + '</button><button class="btn grow" data-act="s-test">' + T('Пройти тест заново') + '</button></div>' +
        '<p class="note">' + T('Новый план начнётся сегодня. Прошлые дни и опыт останутся.') + '</p></div>' +
      '<div class="sec"><h3>' + T('Язык') + '</h3><div class="langs">' + HS.LANGS.map(function(l){
        return '<button data-act="s-lang" data-id="' + l.code + '" aria-pressed="' + (l.code === HS.lang) + '" lang="' + l.code + '">' + esc(l.name) + '</button>'; }).join('') + '</div></div>' +
      (A.online ? '<div class="sec"><h3>' + T('Мировой рейтинг') + '</h3>' + sw('world', !profile || profile.world !== false, T('Показывать меня в мировом рейтинге')) +
        '<p class="note">' + T('Все игроки видят твоё имя, аватар и опыт. Выключи, чтобы скрыть себя.') + '</p></div>' : '') +
      '<div class="sec"><h3>' + T('Звук') + '</h3>' + sw('sound', pr.sound, T('Звуковые эффекты')) + sw('music', pr.music, T('Музыка')) + '</div>' +
      '<div class="sec"><h3>' + T('Учёба') + '</h3><div class="fld"><span class="lb">' + T('Таймер по умолчанию') + '</span><div class="chips">' + modes.map(function(m){
        return '<button class="chip" data-act="s-timer" data-id="' + m[0] + '" aria-pressed="' + (pr.timerMode === m[0]) + '">' + esc(m[1]) + '</button>'; }).join('') + '</div></div>' +
        '<div class="fld"><label for="sNpd">' + T('Новых карточек в день') + '</label><select class="in" id="sNpd">' + [5, 10, 15, 20, 30, 50, 100].map(function(n){
          return '<option' + (pr.newPerDay === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="sec"><h3>' + T('Данные') + '</h3><div class="row"><button class="btn grow" data-act="s-export">' + T('Скачать копию') + '</button>' +
        '<label class="btn grow" for="sImport" style="cursor:pointer">' + T('Загрузить копию') + '</label><input type="file" id="sImport" accept=".json,application/json" hidden></div>' +
        '<button class="btn warn" data-act="s-reset" id="sReset">' + T('Сбросить прогресс') + '</button>' +
        '<p class="note">' + T('Сброс обнуляет опыт и историю в обеих частях. Профиль, цель и план останутся.') + '</p><div class="msg" id="dMsg"></div></div>' +
      '<div class="sec"><h3>' + T('Аккаунт') + '</h3><div class="row"><button class="btn grow" data-act="s-logout">' + T('Выйти') + '</button>' +
        '<button class="btn warn grow" data-act="s-delete" id="sDelete">' + T('Удалить аккаунт') + '</button></div>' +
        (user.kind === 'guest' ? '<p class="note">' + T('Гость: после выхода вернуться в этот аккаунт будет нельзя. Сначала привяжи почту в профиле.') + '</p>' : '') + '</div>' +
      '<div class="sec"><h3>' + T('О приложении') + '</h3><p class="note">Hunter System ' + VERSION + '. ' + esc(T('Автор: {0}.', AUTHOR)) + ' ' + T('На телефоне открой сайт и выбери «Добавить на главный экран»: приложение откроется на весь экран и будет работать без интернета.') + '</p>' +
        '<button class="btn" data-act="feedback">' + T('Сообщить о проблеме') + '</button>' +
        '<p class="note">' + legalLink('privacy.html', T('Политика конфиденциальности')) + ' · ' + legalLink('terms.html', T('Условия использования')) + '</p></div>';
    $('#setBody').innerHTML = html;
    $('#sNpd').addEventListener('change', function(e){ setPref({newPerDay: +e.target.value}); toast(T('Сохранено')); });
    $('#sImport').addEventListener('change', importFile);
  }
  function openSettings(){ renderSettings(); $('#settings').hidden = false; var x = $('#settings .x'); if (x) x.focus({preventScroll: true}); }
  function closeSettings(){ $('#settings').hidden = true; }

  function exportAll(){
    var obj = {app: 'hunter-system', kind: 'platform', v: 1, exportedAt: new Date().toISOString(), profile: profile};
    APPS.forEach(function(a){ obj[a] = get(dataKey(a, user.id)); });
    var blob = new Blob([JSON.stringify(obj)], {type: 'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'hunter-system-' + today() + '.json'; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1000);
    setMsg('dMsg', T('Файл сохранён в загрузки.'), 'good');
    safeDone();
    if ($('#settings').hidden) toast(T('Файл сохранён в загрузки.'));
  }
  function importFile(e){
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function(){
      var obj = null; try{ obj = JSON.parse(String(rd.result || '')); }catch(x){}
      if (!obj || typeof obj !== 'object'){ setMsg('dMsg', T('Это не файл Hunter System.'), 'bad'); return; }
      resetFrames();
      if (obj.kind === 'platform'){
        APPS.forEach(function(a){ if (obj[a] && typeof obj[a] === 'object') put(dataKey(a, user.id), obj[a]); });
        if (obj.profile && obj.profile.done){ profile = Object.assign({}, obj.profile); saveProfile(); }
      } else if (obj.app === 'hunter-system' && obj.state){ put(dataKey('study', user.id), obj.state); }
      else if (obj.quest || obj.targets){ put(dataKey('workout', user.id), obj); }
      else { setMsg('dMsg', T('Это не файл Hunter System.'), 'bad'); showApp(); return; }
      DOCS.forEach(queuePush);
      closeSettings(); showApp(); toast(T('Копия загружена.'));
    };
    rd.readAsText(f);
  }
  function resetProgress(){
    resetFrames();
    APPS.forEach(function(a){ del(dataKey(a, user.id)); extraKeys(a, user.id).forEach(del); });
    if (profile){ var res = P.makePlan(profile, today()); profile.planStart = today(); profile.deadline = res.deadline; saveProfile(); putPlan(user.id, res); }
    queuePush('study'); queuePush('workout');
    closeSettings(); showApp(); toast(T('Прогресс сброшен.'));
  }
  function logout(){
    flush(); resetFrames();
    S.closeDuel(); $('#friends').hidden = true; $('#ach').hidden = true;
    A.logout().then(function(){ user = null; profile = null; closeSettings(); authMode = 'home'; renderAuth(); });
  }
  function removeAccount(){
    var uid = user.id;
    resetFrames();
    A.remove(uid).then(function(){
      [pKey(uid), boxKey(uid), tplanKey(uid), prefKey(uid), NS + '-lv-' + uid, NS + '-safe-' + uid].forEach(del); S.forget(uid);
      APPS.forEach(function(a){ del(dataKey(a, uid)); extraKeys(a, uid).forEach(del); });
      user = null; profile = null; closeSettings(); S.closeDuel(); $('#friends').hidden = true; $('#ach').hidden = true; authMode = 'home'; renderAuth(); toast(T('Аккаунт удалён.'));
    }).catch(function(e){ setMsg('dMsg', errText(e && e.code), 'bad'); showApp(); });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act, id = b.dataset.id;
    switch (act){
      case 'oauth':
        if (!A.online){ setMsg('aMsg', T('Вход через {0} появится, когда к сайту подключат онлайн-аккаунты. Пока войди по почте или как гость: всё сохранится на этом устройстве.', PROVIDER_NAME[id])); return; }
        lockAuth(true); setMsg('aMsg', T('Открываю окно входа…'));
        A.oauth(id).then(function(u){ if (u) enter(u, u.name); }).catch(function(x){ lockAuth(false); setMsg('aMsg', errText(x && x.code), 'bad'); });
        break;
      case 'email': authMode = 'email'; renderAuth(); break;
      case 'td-tick': tell(b.dataset.app, {type: 'today-tick', id: id}); break;
      case 'td-claim': tell('workout', {type: 'today-claim'}); break;
      case 'td-open': show(id, true); break;
      case 'ach': if (!$('#settings').hidden) closeSettings(); show('ach', true); break;
      case 'td-pen': show(id, true); tell(id, id === 'study' ? {type: 'open', tab: 'penalty'} : {type: 'open', view: 'penalty'}); break;
      case 'auth-home': authMode = 'home'; renderAuth(); break;
      case 'etab': emailTab = id; renderAuth(); break;
      case 'forgot': forgot(); break;
      case 'feedback': window.open(feedbackUrl(), '_blank', 'noopener'); break;
      case 'guest': lockAuth(true); A.guest().then(function(u){ enter(u, ''); }).catch(function(x){ lockAuth(false); setMsg('aMsg', errText(x && x.code), 'bad'); }); break;
      case 'q-next': nextStep(); break;
      case 'q-back': if (stepI > 0){ stepI--; renderStep(); } else if (editing) showApp(); break;
      case 'inc': {
        var k = b.dataset.k, v = (Number(getPath(k)) || 0) + Number(b.dataset.d), inp = $('input[data-k="' + k + '"]'), max = inp ? +inp.max : 9999;
        v = Math.max(k.charAt(0) === 't' ? 1 : 0, Math.min(max, v)); setPath(k, v); if (inp) inp.value = v;
        if (k.charAt(0) === 'f') draft.targets = null;
        $$('[data-act="level"]').forEach(function(x){ x.setAttribute('aria-pressed', 'false'); });
        break; }
      case 'level': {
        var L = P.LEVELS[id]; draft.fitness = {push: L.push, pull: L.pull, squat: L.squat, plank: L.plank}; draft.targets = null;
        renderStep(); var c = $('[data-act="level"][data-id="' + id + '"]'); if (c){ c.setAttribute('aria-pressed', 'true'); c.focus({preventScroll: true}); }
        break; }
      case 'goal': {
        var i = draft.goals.indexOf(id);
        if (i >= 0) draft.goals.splice(i, 1);
        else if (draft.goals.length < 3) draft.goals.push(id);
        else { setMsg('qMsg', T('Можно выбрать до трёх целей.'), 'bad'); return; }
        b.setAttribute('aria-pressed', i < 0 ? 'true' : 'false'); setMsg('qMsg', '');
        break; }
      case 'days': draft.days = +id; $$('[data-act="days"]').forEach(function(x){ x.setAttribute('aria-pressed', x.dataset.id === id ? 'true' : 'false'); }); break;
      case 'hours': draft.study.hours = +id; $$('[data-act="hours"]').forEach(function(x){ x.setAttribute('aria-pressed', x.dataset.id === id ? 'true' : 'false'); }); break;
      case 'dl': draft.deadline = P.addDays(today(), +id); renderStep(); break;
      case 'me': openSettings(); break;
      case 'av-pick': setAvatar(id || '', ''); break;
      case 'hero': setHero(id); break;
      case 's-close': closeSettings(); break;
      case 's-name': {
        var n = A.cleanName($('#sName').value); if (!n){ setMsg('sMsg', T('Впиши имя или ник.'), 'bad'); return; }
        profile.name = n; saveProfile(); A.rename(user.id, n); tellAll({type: 'profile', name: n});
        updateMe(); renderSettings(); setMsg('sMsg', T('Сохранено'), 'good'); S.publish(true);
        break; }
      case 's-upgrade':
        A.upgrade(user.id, $('#uMail').value, $('#uPass').value).then(function(u){ user = u; renderSettings(); setMsg('sMsg', T('Почта привязана. Теперь можно входить по ней.'), 'good'); })
          .catch(function(x){ setMsg('sMsg', errText(x && x.code), 'bad'); });
        break;
      case 's-goal': closeSettings(); startQuestions(true, '', 'goal'); break;
      case 's-test': closeSettings(); startQuestions(true, '', 'fitness'); break;
      case 's-lang': changeLang(id); break;
      case 'pref': {
        var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on ? 'true' : 'false');
        if (id === 'world'){ profile.world = on; saveProfile(); S.publish(true); toast(T('Сохранено')); break; }
        setPref(id === 'sound' ? {sound: on} : {music: on}); break; }
      case 's-timer': setPref({timerMode: id}); $$('[data-act="s-timer"]').forEach(function(x){ x.setAttribute('aria-pressed', x.dataset.id === id ? 'true' : 'false'); }); toast(T('Сохранено')); break;
      case 's-export': exportAll(); break;
      case 'safe-export': exportAll(); renderToday(); break;
      case 'safe-later': safeDone(); renderToday(); break;
      case 'safe-link': openSettings(); setTimeout(function(){ var m = $('#uMail'); if (m){ m.scrollIntoView({block: 'center'}); m.focus({preventScroll: true}); } }, 60); break;
      case 's-reset': if (arm('reset', b, T('Нажми ещё раз, чтобы сбросить'))) resetProgress(); break;
      case 's-logout': if (user.kind !== 'guest' || arm('logout', b, T('Нажми ещё раз, чтобы выйти'))) logout(); break;
      case 's-delete': if (arm('delete', b, T('Нажми ещё раз: удалить навсегда'))) removeAccount(); break;
    }
  });
  document.addEventListener('input', function(e){
    var el = e.target, k = el.dataset && el.dataset.k; if (!k || !draft) return;
    if (el.type === 'number'){ var v = Math.round(Number(el.value)); if (isFinite(v) && el.value !== ''){ setPath(k, Math.max(0, Math.min(+el.max || 9999, v))); if (k.charAt(0) === 'f') draft.targets = null; } }
    else if (k === 'deadline'){ if (P.isKey(el.value)){ draft.deadline = el.value; var w = Math.max(1, Math.ceil(P.daysBetween(today(), el.value) / 7)); var dn = $('#dlNote'); if (dn) dn.textContent = T('Срок: {0} · {1} {2}', HS.fullDate(el.value), w, HS.plural(w, 'неделя', 'недели', 'недель')); $$('[data-act="dl"]').forEach(function(x){ x.setAttribute('aria-pressed', 'false'); }); } }
    else setPath(k, el.value);
  });
  document.addEventListener('change', function(e){
    if (e.target.id === 'langSel') changeLang(e.target.value);
    if (e.target.id === 'avFile'){
      var file = e.target.files && e.target.files[0]; e.target.value = '';
      S.photoAvatar(file).then(function(r){ setAvatar(r.avatar, r.small); }, function(){ toast(T('Не получилось открыть картинку. Выбери фото в формате JPG или PNG.'), true); });
    }
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && !$('#settings').hidden){ closeSettings(); return; }
    if (e.key === 'Enter' && draft && !$('#screen').hidden && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox'){ e.preventDefault(); nextStep(); }
  });
  $('.seg').addEventListener('click', function(e){ var b = e.target.closest('button'); if (b) show(b.dataset.app, true); });
  $('.seg').addEventListener('keydown', function(e){
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var N = NAV.filter(function(v){ return views().indexOf(v) >= 0; }), sel = $('.seg [aria-selected="true"]'), cur = sel ? sel.dataset.app : N[0];
    var step = e.key === 'ArrowLeft' ? N.length - 1 : 1, next = N[(Math.max(0, N.indexOf(cur)) + step) % N.length];
    show(next, true); $('.seg [data-app="' + next + '"]').focus();
  });
  window.addEventListener('hashchange', function(){
    var card = S.fromAddress();
    if (card){ S.setPending(card); if (user && profile && profile.done) takeInvite(false); return; }
    if (user && profile && $('#screen').hidden) show(pickApp(), false);
  });
  /* the parts save as the player works: refresh the bar and the board (and the online card) */
  var meT = 0;
  window.addEventListener('storage', function(e){
    if (!user || !profile || !e.key || e.key.indexOf(user.id) < 0) return;
    clearTimeout(meT);
    meT = setTimeout(function(){ updateMe(); if (!$('#friends').hidden && $('#duel').hidden && !$('#friends').contains(document.activeElement)) S.render(); if (!$('#ach').hidden) S.renderAch(); S.publish(false); }, 700);
  });
  /* the activity map shows more weeks on wide screens */
  var wideNow = window.innerWidth >= 1024;
  window.addEventListener('resize', function(){ var w = window.innerWidth >= 1024; if (w !== wideNow){ wideNow = w; if (!$('#ach').hidden) S.renderAch(); } });
  /* the parts ask for settings with {hs:1, type:'settings'} */
  window.addEventListener('message', function(e){
    var d = e.data; if (!d || d.hs !== 1 || !user) return;
    if (!APPS.some(function(a){ var f = $('#f-' + a); return f && f.contentWindow === e.source; })) return;
    if (d.type === 'settings') openSettings();
    else if (d.type === 'today' && d.data && Array.isArray(d.data.items)){
      APPS.forEach(function(a){ var f = $('#f-' + a); if (f && f.contentWindow === e.source) TODAY[a] = d.data; });
      renderToday();
    }
    else if (d.type === 'prefs-changed'){   /* sound changed inside one part: the other part follows */
      var p = get(prefKey(user.id));
      if (p) APPS.forEach(function(a){ var f = $('#f-' + a); if (f && f.contentWindow !== e.source) tell(a, {type: 'prefs', prefs: p}); });
    }
  });

  /* ---------- start ---------- */
  HS.tStatic(document.body);
  S.init({user: function(){ return user; }, profile: function(){ return profile; }, toast: toast, changed: function(){ updateMe(); },
    /* hide a player from the world board (id, true), or show all hidden players again (null, false) */
    hide: function(id, on){
      if (!profile) return;
      var h = Array.isArray(profile.hidden) ? profile.hidden.filter(function(x){ return typeof x === 'string' && x !== id; }) : [];
      if (on && id) h.push(String(id).slice(0, 64));
      profile.hidden = id ? h.slice(-500) : [];
      saveProfile();
    },
    buy: function(v, price, name){
      if (!profile || !profile.done){ toast(T('Магазин откроется после первых вопросов.'), true); return; }
      profile.owned = (Array.isArray(profile.owned) ? profile.owned : []).concat([v]);
      profile.spent = (+profile.spent || 0) + price;
      toast(T('Куплено: {0}', name));
      setAvatar(v, '');
    }});
  (function(){ var card = S.fromAddress(); if (card) S.setPending(card); })();
  busy();
  A.current().then(function(u){ if (u) enter(u, u.name); else startAuth(); }).catch(function(){ startAuth(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('sw.js').then(function(reg){
        document.addEventListener('visibilitychange', function(){ if (!document.hidden) reg.update().catch(function(){}); });
      }).catch(function(){});
    });
    /* a new version took over this page: the code running now is the old one, so offer a reload */
    var hadSw = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function(){
      if (!hadSw){ hadSw = true; return; }
      if ($('#updBar')) return;
      var b = document.createElement('div'); b.id = 'updBar'; b.className = 'updbar'; b.setAttribute('role', 'status');
      b.innerHTML = '<span>' + esc(T('Вышла новая версия Hunter System.')) + '</span><button class="btn solid" type="button">' + esc(T('Обновить')) + '</button>';
      b.querySelector('button').addEventListener('click', function(){ location.reload(); });
      document.body.appendChild(b);
    });
  }
  HS.shell = {get user(){ return user; }, get profile(){ return profile; }, openSettings: openSettings};
})();
