/* Hunter System languages.
   Russian is the source language: code calls HS.T('Русский текст'). A dictionary in core/lang/<code>.js
   maps a short hash of the Russian text to its translation, so code stays readable and the
   dictionaries stay small. Missing translations fall back to the Russian text.
   Load this file with a normal <script src> before any other script: it writes the dictionary
   script into the page, so the translations are ready when the app code runs. */
(function(){
  'use strict';
  var LANGS = [
    {code:'ru', name:'Русский',  locale:'ru-RU'},
    {code:'en', name:'English',  locale:'en-US'},
    {code:'es', name:'Español',  locale:'es-ES'},
    {code:'zh', name:'中文',      locale:'zh-CN'},
    {code:'hi', name:'हिन्दी',     locale:'hi-IN'},
    {code:'uz', name:'Oʻzbekcha', locale:'uz-Latn-UZ'}
  ];
  var CODES = LANGS.map(function(l){return l.code;});
  var params = new URLSearchParams(location.search);
  /* NS separates this copy's keys from other copies opened from the same disk (file:// shares storage) */
  var NS = /^[a-z]{1,8}$/.test(params.get('ns')||'') ? params.get('ns') : (window.HS_NS || 'hs');

  function stored(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function pickLang(){
    var q = params.get('lang'); if (CODES.indexOf(q) >= 0) return q;
    var s = stored(NS + '-lang'); if (CODES.indexOf(s) >= 0) return s;
    var nav = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < nav.length; i++){
      var c = String(nav[i] || '').toLowerCase().slice(0, 2);
      if (CODES.indexOf(c) >= 0) return c;
    }
    return 'en';
  }
  var lang = pickLang();
  var meta = LANGS[CODES.indexOf(lang)];
  var D = {};

  function hash(s){
    var x = 0x811c9dc5;
    for (var i = 0; i < s.length; i++){ x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    return x.toString(36);
  }
  function fill(s, args){
    return args.length ? s.replace(/\{(\d)\}/g, function(m, i){ return args[+i] != null ? String(args[+i]) : m; }) : s;
  }
  /* T('Выполнено {0} из {1}', done, total) */
  function T(s){
    var args = Array.prototype.slice.call(arguments, 1);
    if (s == null) return '';
    s = String(s);
    if (lang !== 'ru'){ var t = D[hash(s)]; if (t != null) s = t; }
    return fill(s, args);
  }
  /* plural(n, 'день', 'дня', 'дней'): Russian has three forms, the other languages use the first and the last */
  function plural(n, one, few, many){
    n = Math.abs(n);
    if (lang === 'ru'){
      var m10 = n % 10, m100 = n % 100;
      return m10 === 1 && m100 !== 11 ? one : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
    }
    if (lang === 'zh') return T(many);
    return n === 1 ? T(one) : T(many);
  }
  function num(n){ try{ return Number(n).toLocaleString(meta.locale); }catch(e){ return String(n); } }
  var REF_SUNDAY = Date.UTC(2024, 0, 7, 12);   /* a Sunday */
  function weekdays(style){
    var out = [];
    for (var i = 0; i < 7; i++){
      try{ out.push(new Intl.DateTimeFormat(meta.locale, {weekday: style, timeZone: 'UTC'}).format(new Date(REF_SUNDAY + i * 864e5))); }
      catch(e){ out.push(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i]); }
    }
    return out.map(function(w){ return w.charAt(0).toUpperCase() + w.slice(1); });
  }
  /* 'YYYY-MM-DD' -> '21 December' / 'December 21' / '12月21日' */
  function dayMonth(key, style){
    var p = String(key).split('-');
    try{ return new Intl.DateTimeFormat(meta.locale, {day: 'numeric', month: style || 'long', timeZone: 'UTC'}).format(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12))); }
    catch(e){ return key; }
  }
  function fullDate(key){
    var p = String(key).split('-');
    try{ return new Intl.DateTimeFormat(meta.locale, {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12))); }
    catch(e){ return key; }
  }
  /* translate the text already in the page (static markup): text nodes and a few attributes */
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  function tStatic(root){
    if (lang === 'ru' || !root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function(node){
      var p = node.parentNode; if (!p || /^(SCRIPT|STYLE)$/.test(p.nodeName)) return;
      var v = node.nodeValue, core = v.trim(); if (!core) return;
      var t = D[hash(core)]; if (t != null) node.nodeValue = v.replace(core, t);
    });
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[aria-label],[title],[alt]') : [];
    Array.prototype.forEach.call(els, function(el){
      ATTRS.forEach(function(a){ var v = el.getAttribute(a); if (v){ var t = D[hash(v.trim())]; if (t != null) el.setAttribute(a, t); } });
    });
    if (root === document.body || root === document.documentElement){
      var tt = D[hash(document.title)]; if (tt != null) document.title = tt;
    }
  }
  /* safety net for text drawn by the apps: a text node (or label attribute) that is exactly a known Russian
     phrase is replaced with its translation. Numbers may differ: "Осталось 3 дня" matches "Осталось {0} дня".
     Elements marked translate="no" (user content) are left alone. */
  var CYR = /[А-Яа-яЁё]/, NUM = /\d+(?:[.,]\d+)?/g;
  function lookup(core){
    var t = D[hash(core)];
    if (t != null) return t;
    var nums = [], key = core.replace(NUM, function(m){ nums.push(m); return '{' + (nums.length - 1) + '}'; });
    if (!nums.length || nums.length > 9) return null;
    t = D[hash(key)];
    return t == null ? null : fill(t, nums);
  }
  var SKIP_SEL = '[translate="no"],script,style,textarea';
  function blocked(el){ return !el || (el.closest && el.closest(SKIP_SEL)); }
  function trText(node){
    var v = node.nodeValue; if (!v || !CYR.test(v) || blocked(node.parentNode)) return;
    var core = v.trim(), t = lookup(core);
    if (t != null) node.nodeValue = v.replace(core, t);
  }
  function trAttrs(el){
    for (var i = 0; i < ATTRS.length; i++){
      var v = el.getAttribute(ATTRS[i]);
      if (v && CYR.test(v)){ var t = lookup(v.trim()); if (t != null) el.setAttribute(ATTRS[i], t); }
    }
  }
  function trTree(n){
    if (n.nodeType === 3){ trText(n); return; }
    if (n.nodeType !== 1 || blocked(n)) return;
    trAttrs(n);
    var w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {acceptNode: function(x){
      return x.nodeType === 1 && x.matches(SKIP_SEL) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }}), x;
    while ((x = w.nextNode())){
      if (x.nodeType === 3){ var v = x.nodeValue; if (v && CYR.test(v)){ var c = v.trim(), t = lookup(c); if (t != null) x.nodeValue = v.replace(c, t); } }
      else trAttrs(x);
    }
  }
  function observe(root){
    if (lang === 'ru' || !root || !window.MutationObserver) return;
    trTree(root);
    new MutationObserver(function(list){
      for (var i = 0; i < list.length; i++){
        var m = list[i];
        if (m.type === 'characterData') trText(m.target);
        else if (m.type === 'attributes') trAttrs(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) trTree(m.addedNodes[j]);
      }
    }).observe(root, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS});
  }
  function setLang(code){
    if (CODES.indexOf(code) < 0) return false;
    try{ localStorage.setItem(NS + '-lang', code); }catch(e){}
    return true;
  }

  window.HS = window.HS || {};
  var HS = window.HS;
  HS.LANGS = LANGS; HS.lang = lang; HS.locale = meta.locale; HS.NS = NS;
  HS.T = T; HS.plural = plural; HS.num = num; HS.hash = hash; HS.fill = fill;
  HS.weekdays = weekdays; HS.dayMonth = dayMonth; HS.fullDate = fullDate;
  HS.tStatic = tStatic; HS.setLang = setLang; HS.observe = observe;
  HS.params = params;
  HS.dict = function(obj){ for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) D[k] = obj[k]; };
  HS.has = function(s){ return lang === 'ru' || D[hash(String(s))] != null; };
  document.documentElement.lang = lang;
  // Devanagari letters join into clusters: spaced-out headings break them apart.
  if (lang === 'hi'){
    var hs = document.createElement('style');
    hs.textContent = '*,*::before,*::after{letter-spacing:normal!important}';
    (document.head || document.documentElement).appendChild(hs);
  }

  if (lang !== 'ru'){
    var me = document.currentScript && document.currentScript.src;
    var base = me ? me.replace(/[^\/]*$/, '') : 'core/';
    document.write('<script src="' + base + 'lang/' + lang + '.js"><\/script>');
  }
})();
