/* Hunter System: one status for the whole player, used by the platform and by both parts.
   - Level and rank come from the XP of Study and Workouts together (one curve, one ladder).
   - Mana is the one currency. Workouts keeps its own balance (it earns and spends mana in its shop);
     on top of it: +1 mana for every 4 XP earned in Study, +100 for every friend who joined through
     your link, minus what was spent on exclusive emblems (profile.spent).
   Reads saves from localStorage only, never writes. Needs core/i18n.js (HS.NS). */
(function(){
  'use strict';
  var HS = window.HS || (window.HS = {});
  var STUDY = 'hunter-system-v1', WORK = 'sys-train-v1';
  var cs = document.currentScript, RBASE = cs && cs.src ? cs.src.replace(/[^\/]*$/, '') + 'ranks/' : 'core/ranks/';
  var RANKS = [
    {k: 'E', min: 1,  c: '#a3adc8'}, {k: 'D', min: 10, c: '#45e08c'}, {k: 'C', min: 20, c: '#4fb8ff'},
    {k: 'B', min: 30, c: '#b07bff'}, {k: 'A', min: 40, c: '#ffc94d'}, {k: 'S', min: 50, c: '#ff4d6d'},
    {k: 'N', min: 70, c: '#ff2d55'}
  ];
  /* each rank has an emblem picture: core/ranks/r0.webp (E, bronze) ... r6.webp (N, crimson) */
  RANKS.forEach(function(r, i){ r.img = RBASE + 'r' + i + '.webp'; });
  function emblem(i, cls){
    var r = RANKS[i] || RANKS[0];
    return '<span class="emb' + (cls ? ' ' + cls : '') + '" style="--rc:' + r.c + '"><img src="' + r.img + '" alt="" decoding="async"></span>';   /* the letter goes beside it, never on it */
  }
  var STUDY_MANA_XP = 4, FRIEND_MANA = 100;
  function ns(){ return HS.NS || 'hs'; }
  function get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }
  function n(x){ x = +x; return isFinite(x) ? x : 0; }
  function total(lv){ return 150 * (lv - 1) + 20 * (lv - 1) * (lv - 2); }      /* XP needed to reach a level */
  function rankIndex(lv){ var r = 0; RANKS.forEach(function(x, i){ if (lv >= x.min) r = i; }); return r; }
  function level(xp){
    xp = Math.max(0, Math.round(n(xp)));
    var lv = 1; while (lv < 999 && total(lv + 1) <= xp) lv++;
    var cur = xp - total(lv), need = total(lv + 1) - total(lv), ri = rankIndex(lv);
    return {xp: xp, level: lv, cur: cur, need: need, pct: need ? cur / need : 1, ri: ri, rank: RANKS[ri], next: RANKS[ri + 1] || null};
  }
  function studyXp(uid){ var s = get(STUDY + ':' + uid) || {}; return Math.max(0, n(s.xp)); }
  function workXp(uid){ var w = get(WORK + ':' + uid) || {}; return Math.max(0, n(w.totalXp)); }
  function info(uid){ return level(studyXp(uid) + workXp(uid)); }
  /* the part of the wallet that Workouts does not hold itself */
  function extraMana(uid){
    var s = get(ns() + '-social-' + uid), p = get(ns() + '-profile-' + uid) || {};
    var inv = s && Array.isArray(s.friends) ? s.friends.filter(function(f){ return f && f.inv; }).length : 0;
    return Math.floor(studyXp(uid) / STUDY_MANA_XP) + inv * FRIEND_MANA - Math.max(0, n(p.spent));
  }
  function mana(uid, workStones){
    if (workStones == null){ var w = get(WORK + ':' + uid) || {}; workStones = n(w.stones); }
    return Math.max(0, Math.round(n(workStones) + extraMana(uid)));
  }
  HS.hunter = {RANKS: RANKS, emblem: emblem, level: level, info: info, rankIndex: rankIndex, mana: mana, extraMana: extraMana,
               STUDY_MANA_XP: STUDY_MANA_XP, FRIEND_MANA: FRIEND_MANA};
})();
