/* Hunter System: build a personal daily plan from a fitness test, goals and a deadline.
   Output is the Study app's plan format, one entry per week, so the load grows week by week:
     entries = [{from:'YYYY-MM-DD', plan:{workout:[{id,name,reps,xp}], rest:[weekdays], study:{0..6:[{id,name,block}]}}}]
   workout reps are the total for a training day, done in sets; rest lists the weekdays (0 = Sunday) without training.
   A day uses the newest entry that started on or before it; after the deadline the last week stays.
   Pure functions, no DOM. Needs core/i18n.js (HS.T) for the names. */
(function(){
  'use strict';
  var HS = window.HS || (window.HS = {});
  var T = HS.T || function(s){ var a = arguments; return String(s).replace(/\{(\d)\}/g, function(m, i){ return a[+i + 1]; }); };

  var GOALS = ['strength', 'fat', 'endurance', 'study', 'language', 'discipline'];
  var LEVELS = {
    beginner:     {push: 8,  pull: 0,  squat: 20, plank: 30},
    intermediate: {push: 25, pull: 5,  squat: 40, plank: 60},
    advanced:     {push: 50, pull: 15, squat: 80, plank: 120}
  };
  var WEEKLY_MAX = 1.15;          /* never more than +15% a week */
  /* training weekdays for 2..6 days a week (0 = Sunday); the other days are rest */
  var TRAIN_DAYS = {2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6]};

  /* how fit the person is now: decides the default number of training days and the extra dumbbell routine */
  function levelOf(f){
    if (f.push >= 40 && (f.pull == null || f.pull >= 8)) return 'advanced';
    if (f.push >= 15 && (f.pull == null || f.pull >= 1)) return 'intermediate';
    return 'beginner';
  }
  var DEFAULT_DAYS = {beginner: 3, intermediate: 4, advanced: 5};
  var MAX_WEEKS = 104;

  function pad(n){ return n < 10 ? '0' + n : '' + n; }
  function keyDate(k){ var p = k.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function fromDate(d){ return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(k, n){ var d = keyDate(k); d.setUTCDate(d.getUTCDate() + n); return fromDate(d); }
  function daysBetween(a, b){ return Math.round((keyDate(b) - keyDate(a)) / 864e5); }
  function weekday(k){ return keyDate(k).getUTCDay(); }
  function isKey(k){ return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && fromDate(keyDate(k)) === k; }
  function int(v, lo, hi, d){ if (v == null || v === '') return d; v = Math.round(Number(v)); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function r5(x){ return Math.max(5, Math.round(x / 5) * 5); }
  function roundReps(x){ return x >= 20 ? r5(x) : Math.max(1, Math.round(x)); }

  /* suggested goal numbers for "strength": about double, at least a clear step up */
  function suggestTargets(f){
    return {
      push:  Math.min(300, Math.max(f.push + 10, Math.round(f.push * 2))),
      pull:  f.pull == null ? null : Math.min(60, Math.max(f.pull + 3, Math.round(f.pull * 2))),
      squat: Math.min(500, Math.max(f.squat + 15, Math.round(f.squat * 1.8))),
      plank: Math.min(600, Math.max(f.plank + 30, Math.round(f.plank * 2)))
    };
  }

  /* makes any profile-like object safe to use */
  function cleanProfile(p){
    p = p || {};
    var f = p.fitness || {};
    var fit = {
      push:  int(f.push, 0, 500, 10),
      pull:  f.pull === null || f.pull === 'none' ? null : int(f.pull, 0, 100, 0),
      squat: int(f.squat, 0, 1000, 20),
      plank: int(f.plank, 0, 1800, 30)
    };
    var goals = (Array.isArray(p.goals) ? p.goals : []).filter(function(g, i, a){ return GOALS.indexOf(g) >= 0 && a.indexOf(g) === i; }).slice(0, 3);
    if (!goals.length) goals = ['strength'];
    var sugg = suggestTargets(fit), t = p.targets || {};
    var targets = {
      push:  int(t.push, 1, 1000, sugg.push),
      pull:  fit.pull == null ? null : int(t.pull, 1, 200, sugg.pull),
      squat: int(t.squat, 1, 2000, sugg.squat),
      plank: int(t.plank, 5, 3600, sugg.plank)
    };
    var lvl = levelOf(fit), days = int(p.days, 2, 6, DEFAULT_DAYS[lvl]);
    var st = p.study || {};
    var subjects = (Array.isArray(st.subjects) ? st.subjects : String(st.subjects || '').split(/[,;\n]/))
      .map(function(s){ return String(s).replace(/\s+/g, ' ').trim().slice(0, 30); })
      .filter(function(s, i, a){ return s && a.indexOf(s) === i; }).slice(0, 8);
    return {
      fitness: fit, goals: goals, targets: targets, level: lvl, days: days,
      study: {hours: Math.min(8, Math.max(0.5, Math.round((Number(st.hours) || 2) * 2) / 2)), subjects: subjects,
              language: String(st.language || '').replace(/\s+/g, ' ').trim().slice(0, 30)},
      goalText: String(p.goalText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      deadline: isKey(p.deadline) ? p.deadline : null
    };
  }

  /* one exercise: start volume from today's max, end volume from the goal, capped by the safe weekly step */
  function exercise(id, name, xp, start, end, weeks, warn, unit){
    var cap = start * Math.pow(WEEKLY_MAX, Math.max(0, weeks - 1));
    if (end > cap * 1.02){ warn.push({id: id, name: name, wanted: Math.round(end), safe: roundReps(cap), unit: unit}); end = cap; }
    if (end < start) end = start;
    return {id: id, name: name, xp: xp, start: roundReps(start), end: roundReps(end), unit: unit};
  }

  function buildWorkout(p, weeks, warn){
    var f = p.fitness, t = p.targets, g = p.goals, has = function(x){ return g.indexOf(x) >= 0; };
    var strength = has('strength'), fat = has('fat'), endur = has('endurance');
    /* without a strength goal the load still grows, just gently */
    var grow = strength ? 1.8 : (fat || endur ? 1.6 : 1.35);
    var soft = function(v0){ return v0 * (1 + (grow - 1) * Math.min(1, weeks / 12)); };
    var list = [];
    /* daily volume ≈ two times the max in a row, done in sets during the day */
    var push0 = Math.max(10, f.push * 2);
    list.push(exercise('w-push', T('Отжимания'), 30, push0, strength ? t.push * 2 : soft(push0), weeks, warn, 'reps'));
    var sq0 = Math.max(15, f.squat * 2);
    list.push(exercise('w-squat', T('Приседания'), 30, sq0, strength ? t.squat * 2 : soft(sq0), weeks, warn, 'reps'));
    if (f.pull != null){
      if (f.pull >= 1){
        var pu0 = Math.max(3, f.pull * 2);
        list.push(exercise('w-pull', T('Подтягивания'), 40, pu0, strength ? t.pull * 2 : soft(pu0), weeks, warn, 'reps'));
      } else {
        /* can't pull up yet: a few slow negatives build the strength for the first one */
        list.push(exercise('w-pullneg', T('Негативные подтягивания'), 40, 3, strength ? 10 : 6, weeks, warn, 'reps'));
      }
    }
    var pl0 = Math.max(20, f.plank * 1.5);
    list.push(exercise('w-plank', T('Планка, секунд'), 25, pl0, strength ? t.plank * 1.5 : soft(pl0), weeks, warn, 'sec'));
    if (fat || endur){
      list.push(exercise('w-burpee', T('Бёрпи'), 30, Math.max(5, f.push * 0.5), Math.max(10, f.push * 0.5) * (endur ? 2.2 : 1.8), weeks, warn, 'reps'));
      list.push(exercise('w-cardio', T('Ходьба или бег, минут'), 30, 15, endur ? 40 : 35, weeks, warn, 'min'));
    }
    if (has('discipline')) list.push({id: 'w-stretch', name: T('Растяжка, минут'), xp: 20, start: 10, end: 15, unit: 'min'});
    return list;
  }

  function buildStudy(p){
    var g = p.goals, has = function(x){ return g.indexOf(x) >= 0; }, out = {};
    for (var wd = 0; wd < 7; wd++) out[wd] = [];
    var push = function(wd, name, block){ if (out[wd].length < 16) out[wd].push({id: 's' + out[wd].length, name: name, block: block}); };
    if (has('study')){
      var subj = p.study.subjects.length ? p.study.subjects : [T('Учёба')];
      var per = Math.max(1, Math.min(14, Math.round(p.study.hours * 2)));     /* 30-minute blocks */
      [1, 2, 3, 4, 5, 6].forEach(function(wd){
        var n = wd === 6 ? Math.max(1, Math.round(per * 0.6)) : per, count = {};
        for (var j = 0; j < n; j++){
          /* each weekday starts with a different subject, so all of them get time */
          var s = subj[(j + (wd - 1)) % subj.length];
          count[s] = (count[s] || 0) + 1;
          push(wd, s, subj.length === 1 || n > subj.length ? count[s] : 0);
        }
        /* a subject that appears once keeps no number */
        out[wd].forEach(function(e){ if (count[e.name] === 1) e.block = 0; });
      });
    }
    if (has('language')){
      var L = p.study.language ? T('Язык: {0}', p.study.language) : T('Иностранный язык');
      for (var d = 0; d < 7; d++) push(d, L, 0);
      if (!has('study')) [1, 3, 5].forEach(function(wd){ push(wd, L + ' · ' + T('слова'), 0); });
    }
    if (has('discipline')) for (var k = 0; k < 7; k++) push(k, T('Чтение'), 0);
    if (has('study')) push(0, T('Отдых и прогулка'), 0);
    return out;
  }

  /* the whole plan: weekly entries from today to the deadline */
  function makePlan(raw, today){
    var p = cleanProfile(raw);
    var deadline = p.deadline && p.deadline > today ? p.deadline : addDays(today, 84);
    var days = daysBetween(today, deadline);
    var weeks = Math.max(1, Math.min(MAX_WEEKS, Math.ceil(days / 7)));
    var warn = [];
    var ex = buildWorkout(p, weeks, warn), study = buildStudy(p);
    var train = TRAIN_DAYS[p.days] || TRAIN_DAYS[3], rest = [0, 1, 2, 3, 4, 5, 6].filter(function(d){ return train.indexOf(d) < 0; });
    var monday = addDays(today, (8 - weekday(today)) % 7 || 7);       /* next Monday */
    var entries = [];
    for (var w = 0; w < weeks; w++){
      var from = w === 0 ? today : addDays(monday, 7 * (w - 1));
      if (from > deadline && w > 0) break;
      var k = weeks > 1 ? w / (weeks - 1) : 1;
      var plan = {workout: ex.map(function(e){ return {id: e.id, name: e.name, reps: Math.min(9999, roundReps(e.start + (e.end - e.start) * k)), xp: e.xp}; }),
                  rest: rest.slice(), study: JSON.parse(JSON.stringify(study))};
      entries.push({from: from, plan: plan});
    }
    /* the first week starts easier, so day one is never the hardest */
    if (entries.length > 1) entries[0].plan.workout.forEach(function(w, i){ w.reps = Math.min(w.reps, ex[i].start); });
    var blocks = 0; for (var d = 0; d < 7; d++) blocks += study[d].length;
    return {profile: p, deadline: deadline, weeks: weeks, entries: entries, exercises: ex, warnings: warn, studyBlocksWeek: blocks,
            level: p.level, trainDays: train, rest: rest};
  }

  /* a sensible split of a day's total into sets that add up to it exactly:
     16 push-ups → 4 × 4, 3 negatives → 2 + 1 (list holds every set; even = all sets the same) */
  function sets(total, unit){
    if (unit === 'min' || !(total > 0)) return null;
    var n = unit === 'sec' ? (total <= 60 ? 2 : 3) : total <= 6 ? 2 : total <= 15 ? 3 : total <= 40 ? 4 : 5;
    var b = Math.floor(total / n), x = total % n, list = [];
    for (var i = 0; i < n; i++){ var v = b + (i < x ? 1 : 0); if (v > 0) list.push(v); }
    return {n: list.length, each: list[0], list: list, even: x === 0};
  }
  function unitOf(id){ return id === 'w-plank' ? 'sec' : id === 'w-cardio' || id === 'w-stretch' ? 'min' : 'reps'; }

  HS.plan = {GOALS: GOALS, LEVELS: LEVELS, cleanProfile: cleanProfile, suggestTargets: suggestTargets, makePlan: makePlan,
             levelOf: levelOf, DEFAULT_DAYS: DEFAULT_DAYS, TRAIN_DAYS: TRAIN_DAYS, sets: sets, unitOf: unitOf,
             addDays: addDays, daysBetween: daysBetween, isKey: isKey};
})();
