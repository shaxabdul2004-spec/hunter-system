/* Hunter System heroes.
   The player picks a hero (profile.hero). The hero gives the whole interface its colour and puts
   its picture on the Quest, Status and Tasks cards. Loaded by the platform and by both parts.
   How the colour works: the styles write the blue "System" colours as var(--ha, 79,216,255) and so on.
   A hero sets these variables on <html> (each "r,g,b"):
     --ha / --hal  main colour / its light tint      --hb / --hbl  second colour / its light tint
     --hd          deep shade (panels)               --hv          background glow
     --hh / --hk   hue (OKLCH degrees) and colour strength for the dark navy panels and backgrounds:
                   those are written as oklch(from <navy> l calc(c * var(--hk,1)) var(--hh,h))
   The default hero (the Shadow Hunter) sets nothing, so the look stays the original blue. */
(function(){
  'use strict';
  var HS = window.HS || (window.HS = {});
  var cs = document.currentScript;
  var BASE = cs && cs.src ? cs.src.replace(/[^\/]*$/, '') + 'heroes/' : 'core/heroes/';
  var VARS = ['ha', 'hal', 'hb', 'hbl', 'hd', 'hv', 'hh', 'hk'];
  var HEROES = [
    {id: 'shadow', hex: '#4fd8ff', n: 'Теневой охотник', d: 'Тени и воля. Холодный синий свет Системы.'},
    {id: 'owl', hex: '#2fe88c', n: 'Изумрудный целитель', d: 'Дух совы. Знания, медицина и исцеление.',
      ha: '47,232,140', hal: '190,255,222', hb: '24,178,104', hbl: '168,240,200', hd: '10,72,46', hv: '16,128,86', hh: '155', hk: '1.25'},
    {id: 'tiger', hex: '#ffd23f', n: 'Громовой кулак', d: 'Дух тигра. Сила, скорость и гром.',
      ha: '255,210,63', hal: '255,240,190', hb: '236,168,20', hbl: '255,224,150', hd: '84,60,8', hv: '160,104,8', hh: '91', hk: '1.25'},
    {id: 'phoenix', hex: '#ff5a3c', n: 'Огненная танцовщица', d: 'Дух феникса. Огонь, который возрождается.',
      ha: '255,90,60', hal: '255,208,194', hb: '226,48,40', hbl: '255,176,160', hd: '96,18,16', hv: '168,28,36', hh: '33', hk: '1.25'},
    {id: 'dragon', hex: '#3cebe1', n: 'Владыка глубин', d: 'Дух морского дракона. Спокойствие и стойкость.',
      ha: '60,235,225', hal: '200,255,250', hb: '20,168,190', hbl: '168,238,244', hd: '8,66,78', hv: '18,104,148', hh: '189', hk: '1.25'},
    {id: 'deer', hex: '#a6bcff', n: 'Лунная лучница', d: 'Дух лунного оленя. Точность и терпение.',
      ha: '166,188,255', hal: '226,234,255', hb: '112,132,240', hbl: '200,210,255', hd: '30,36,108', hv: '88,88,196', hh: '270', hk: '1.25'},
    {id: 'golem', hex: '#ff8c28', n: 'Лавовый страж', d: 'Дух каменного голема. Выносливость и упорство.',
      ha: '255,140,40', hal: '255,220,180', hb: '228,92,20', hbl: '255,190,140', hd: '88,34,10', hv: '150,50,12', hh: '55', hk: '1.25'},
    {id: 'whale', hex: '#b482ff', n: 'Звёздный мудрец', d: 'Дух звёздного кита. Вселенная знаний.',
      ha: '180,130,255', hal: '230,212,255', hb: '130,80,240', hbl: '210,190,255', hd: '48,20,108', hv: '118,50,220', hh: '300', hk: '1.25'}
  ];
  function T(s){ return HS.T ? HS.T.apply(null, arguments) : s; }
  function get(id){ for (var i = 0; i < HEROES.length; i++) if (HEROES[i].id === id) return HEROES[i]; return HEROES[0]; }
  function name(h){ return T(h.n); }
  function desc(h){ return T(h.d); }
  function thumb(id){ return BASE + get(id).id + '-s.webp'; }
  function art(id){ var h = get(id); return h.id === 'shadow' ? '' : BASE + h.id + '.webp'; }
  var cur = 'shadow';
  function apply(id){
    var h = get(id), st = document.documentElement.style;
    cur = h.id;
    VARS.forEach(function(v){ if (h[v]) st.setProperty('--' + v, h[v]); else st.removeProperty('--' + v); });
    if (art(h.id)) st.setProperty('--hero-img', 'url("' + art(h.id) + '")'); else st.removeProperty('--hero-img');
    document.documentElement.setAttribute('data-hero', h.id);
    return h;
  }
  HS.heroes = {list: HEROES, get: get, name: name, desc: desc, thumb: thumb, art: art, apply: apply,
    current: function(){ return cur; }, ok: function(id){ return HEROES.some(function(h){ return h.id === id; }); }};

  /* inside a part: take the hero from the player's profile, and follow changes from the platform */
  var uid = HS.params && HS.params.get ? (HS.params.get('u') || '').replace(/[^\w-]/g, '').slice(0, 64) : '';
  if (uid && window.parent !== window){
    try{ var p = JSON.parse(localStorage.getItem((HS.NS || 'hs') + '-profile-' + uid)) || {}; apply(p.hero); }catch(e){ apply('shadow'); }
    window.addEventListener('message', function(e){
      var d = e.data;
      if (e.source === window.parent && d && d.hs && d.type === 'hero') apply(d.id);
    });
  }
})();
