/* Hunter System accounts.
   Two backends behind one small API (HS.auth):
   - local (always available): guest or email + password, stored on this device. The password is
     never stored, only a salted PBKDF2 hash. Good for one phone or one computer; nothing leaves it.
   - firebase (when core/firebase-config.js has a config): real online accounts with Google, Apple,
     GitHub, email or guest sign-in, and the progress synced to Firestore so it follows the user
     to every device. Setup steps: README, "Online accounts".
   A user is {id, kind:'guest'|'email'|'google'|'apple'|'github', name, email, online:bool}. */
(function(){
  'use strict';
  var HS = window.HS || (window.HS = {});
  var NS = HS.NS || 'hs';
  var K_ACC = NS + '-accounts', K_SES = NS + '-session';
  var FB_VER = '10.12.2';

  function get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }
  function put(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
  function del(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function rid(p){ var a = new Uint8Array(9); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function(_, i){ a[i] = Math.random() * 256; });
    return p + Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 14); }
  function err(code){ var e = new Error(code); e.code = code; return e; }
  function cleanEmail(e){ return String(e || '').trim().toLowerCase(); }
  function emailOk(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120; }
  function cleanName(n){ return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 24); }

  /* ---------- password hashing (Web Crypto; file:// and https are both secure contexts) ---------- */
  function hex(buf){ return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function hashPass(pass, salt){
    if (!(window.crypto && crypto.subtle)) return Promise.reject(err('no-crypto'));
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']).then(function(key){
      return crypto.subtle.deriveBits({name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256'}, key, 256);
    }).then(hex);
  }

  /* ---------- local backend ---------- */
  var local = {
    online: false,
    accounts: function(){ var a = get(K_ACC); return Array.isArray(a) ? a : []; },
    save: function(list){ put(K_ACC, list); },
    public: function(a){ return a ? {id: a.id, kind: a.kind, name: a.name || '', email: a.email || '', online: false} : null; },
    current: function(){
      var id = get(K_SES); if (!id) return Promise.resolve(null);
      var a = local.accounts().filter(function(x){ return x.id === id; })[0];
      return Promise.resolve(local.public(a));
    },
    start: function(a){ put(K_SES, a.id); return local.public(a); },
    guest: function(){
      var list = local.accounts(), a = {id: rid('g'), kind: 'guest', name: '', created: Date.now()};
      list.push(a); local.save(list); return Promise.resolve(local.start(a));
    },
    register: function(email, pass, name){
      email = cleanEmail(email);
      if (!emailOk(email)) return Promise.reject(err('bad-email'));
      if (String(pass || '').length < 6) return Promise.reject(err('weak-password'));
      if (local.accounts().some(function(x){ return x.email === email; })) return Promise.reject(err('email-taken'));
      var salt = rid('s');
      return hashPass(pass, salt).then(function(h){
        var list = local.accounts(), a = {id: rid('l'), kind: 'email', email: email, name: cleanName(name), salt: salt, hash: h, created: Date.now()};
        list.push(a); local.save(list); return local.start(a);
      });
    },
    login: function(email, pass){
      email = cleanEmail(email);
      var a = local.accounts().filter(function(x){ return x.email === email && x.kind === 'email'; })[0];
      if (!a) return Promise.reject(err('no-account'));
      return hashPass(String(pass || ''), a.salt).then(function(h){
        if (h !== a.hash) throw err('wrong-password');
        return local.start(a);
      });
    },
    /* a guest keeps everything and gets an email + password */
    upgrade: function(id, email, pass){
      email = cleanEmail(email);
      if (!emailOk(email)) return Promise.reject(err('bad-email'));
      if (String(pass || '').length < 6) return Promise.reject(err('weak-password'));
      if (local.accounts().some(function(x){ return x.email === email; })) return Promise.reject(err('email-taken'));
      var salt = rid('s');
      return hashPass(pass, salt).then(function(h){
        var list = local.accounts(), a = list.filter(function(x){ return x.id === id; })[0];
        if (!a) throw err('no-account');
        a.kind = 'email'; a.email = email; a.salt = salt; a.hash = h; local.save(list); return local.public(a);
      });
    },
    rename: function(id, name){ var list = local.accounts(), a = list.filter(function(x){ return x.id === id; })[0]; if (a){ a.name = cleanName(name); local.save(list); } return Promise.resolve(); },
    logout: function(){ del(K_SES); return Promise.resolve(); },
    remove: function(id){ local.save(local.accounts().filter(function(x){ return x.id !== id; })); del(K_SES); return Promise.resolve(); },
    oauth: function(){ return Promise.reject(err('needs-online')); }
  };

  /* ---------- firebase backend (loaded only when configured) ---------- */
  function firebase(cfg){
    var base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
    var mods = null, auth = null, db = null;
    function load(){
      if (mods) return Promise.resolve(mods);
      return Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]).then(function(m){
        mods = {app: m[0], auth: m[1], fs: m[2]};
        var app = mods.app.initializeApp(cfg);
        auth = mods.auth.getAuth(app); db = mods.fs.getFirestore(app);
        try{ auth.languageCode = HS.lang || 'en'; }catch(e){}
        return mods;
      });
    }
    function kindOf(u){
      if (!u) return null;
      if (u.isAnonymous) return 'guest';
      var p = (u.providerData && u.providerData[0] && u.providerData[0].providerId) || 'password';
      return p === 'google.com' ? 'google' : p === 'apple.com' ? 'apple' : p === 'github.com' ? 'github' : 'email';
    }
    function pub(u){ return u ? {id: u.uid, kind: kindOf(u), name: cleanName(u.displayName || ''), email: u.email || '', online: true} : null; }
    function mapErr(e){
      var c = String(e && e.code || '').replace('auth/', '');
      var map = {'email-already-in-use': 'email-taken', 'invalid-email': 'bad-email', 'weak-password': 'weak-password',
                 'user-not-found': 'no-account', 'wrong-password': 'wrong-password', 'invalid-credential': 'wrong-password',
                 'invalid-login-credentials': 'wrong-password', 'popup-closed-by-user': 'cancelled', 'cancelled-popup-request': 'cancelled',
                 'network-request-failed': 'network', 'too-many-requests': 'too-many', 'operation-not-allowed': 'not-enabled',
                 'unauthorized-domain': 'bad-domain'};
      throw err(map[c] || c || 'failed');
    }
    function provider(kind){
      var A = mods.auth;
      if (kind === 'google') return new A.GoogleAuthProvider();
      if (kind === 'github') return new A.GithubAuthProvider();
      if (kind === 'apple'){ var p = new A.OAuthProvider('apple.com'); p.addScope('email'); p.addScope('name'); return p; }
      throw err('failed');
    }
    var cardLast = 0, cardWait = null, cardNext = null;
    var fb = {
      online: true,
      current: function(){
        return load().then(function(){
          return new Promise(function(res){
            var off = mods.auth.onAuthStateChanged(auth, function(u){ off(); res(pub(u)); });
          });
        }).catch(function(){ return null; });
      },
      guest: function(){ return load().then(function(){ return mods.auth.signInAnonymously(auth); }).then(function(c){ return pub(c.user); }, mapErr); },
      register: function(email, pass, name){
        email = cleanEmail(email);
        if (!emailOk(email)) return Promise.reject(err('bad-email'));
        return load().then(function(){ return mods.auth.createUserWithEmailAndPassword(auth, email, pass); })
          .then(function(c){
            if (mods.auth.sendEmailVerification) mods.auth.sendEmailVerification(c.user).catch(function(){});
            return (name ? mods.auth.updateProfile(c.user, {displayName: cleanName(name)}) : Promise.resolve()).then(function(){ return pub(c.user); });
          }, mapErr);
      },
      reset: function(email){
        return load().then(function(){ return mods.auth.sendPasswordResetEmail(auth, cleanEmail(email)); })
          .catch(function(e){ if (String(e && e.code).indexOf('user-not-found') >= 0) return; mapErr(e); });   /* never tell whether an account exists */
      },
      /* a confirmed email (Google accounts are confirmed already); guests never are */
      verified: function(){ return !!(auth && auth.currentUser && auth.currentUser.emailVerified && !auth.currentUser.isAnonymous); },
      login: function(email, pass){
        return load().then(function(){ return mods.auth.signInWithEmailAndPassword(auth, cleanEmail(email), pass); }).then(function(c){ return pub(c.user); }, mapErr);
      },
      oauth: function(kind){
        return load().then(function(){
          var p = provider(kind);
          return mods.auth.signInWithPopup(auth, p).catch(function(e){
            if (String(e && e.code).indexOf('popup-blocked') >= 0) return mods.auth.signInWithRedirect(auth, p);
            throw e;
          });
        }).then(function(c){ return c && c.user ? pub(c.user) : null; }, mapErr);
      },
      upgrade: function(id, email, pass){
        return load().then(function(){
          var cred = mods.auth.EmailAuthProvider.credential(cleanEmail(email), pass);
          return mods.auth.linkWithCredential(auth.currentUser, cred);
        }).then(function(c){ return pub(c.user); }, mapErr);
      },
      rename: function(id, name){ return load().then(function(){ return auth.currentUser ? mods.auth.updateProfile(auth.currentUser, {displayName: cleanName(name)}) : null; }).catch(function(){}); },
      logout: function(){ return load().then(function(){ return mods.auth.signOut(auth); }); },
      remove: function(){
        return load().then(function(){
          var u = auth.currentUser; if (!u) return;
          var names = ['profile', 'study', 'workout'];
          var gone = names.map(function(n){ return mods.fs.deleteDoc(mods.fs.doc(db, 'users', u.uid, 'data', n)).catch(function(){}); });
          gone.push(mods.fs.deleteDoc(mods.fs.doc(db, 'cards', u.uid)).catch(function(){}));
          gone.push(mods.fs.getDocs(mods.fs.collection(db, 'users', u.uid, 'friends')).then(function(q){
            var all = []; q.forEach(function(d){ all.push(mods.fs.deleteDoc(d.ref).catch(function(){}), mods.fs.deleteDoc(mods.fs.doc(db, 'users', d.id, 'friends', u.uid)).catch(function(){})); });
            return Promise.all(all);
          }).catch(function(){}));
          return Promise.all(gone)
            .then(function(){ return mods.auth.deleteUser(u); });
        }).catch(function(e){ if (String(e && e.code).indexOf('requires-recent-login') >= 0) throw err('relogin'); throw e; });
      },
      /* cloud copy of one piece of data: {json, at} */
      pull: function(uid, name){
        return load().then(function(){ return mods.fs.getDoc(mods.fs.doc(db, 'users', uid, 'data', name)); })
          .then(function(s){ return s.exists() ? s.data() : null; });
      },
      push: function(uid, name, json, at){
        return load().then(function(){ return mods.fs.setDoc(mods.fs.doc(db, 'users', uid, 'data', name), {json: json, at: at || Date.now()}); });
      },
      /* friends. cards/{uid}: the public friend card {json, at}. users/{uid}/friends/{fid}: {at, by, inv}.
         Adding a friend writes both lists (the rules allow a player to add themself to someone's list);
         inv = true with by = the friend means the friend joined through this player's invite. */
      cardPut: function(uid, json){
        /* the server accepts a card at most every 20 s: a newer one waits and only the latest is sent */
        var gap = (typeof window.__hsCardGap === 'number' ? window.__hsCardGap : 21000) - (Date.now() - cardLast);   /* tests set 0 */
        if (gap > 0){
          cardNext = [uid, json];
          if (!cardWait) cardWait = setTimeout(function(){ cardWait = null; var x = cardNext; cardNext = null; if (x) fb.cardPut(x[0], x[1]).catch(function(){}); }, gap);
          return Promise.resolve();
        }
        cardLast = Date.now();
        var retry = function(e){
          if (String(e && e.code).indexOf('permission-denied') >= 0 && !cardNext){ cardNext = [uid, json]; if (!cardWait) cardWait = setTimeout(function(){ cardWait = null; var x = cardNext; cardNext = null; cardLast = 0; if (x) fb.cardPut(x[0], x[1]).catch(function(){}); }, 21000); }
          throw e;
        };
        return load().then(function(){
          var c = {}; try{ c = JSON.parse(json) || {}; }catch(e){}
          var n = function(v, max){ v = Math.round(+v || 0); return v < 0 ? 0 : v > max ? max : v; };
          var u = auth.currentUser;
          return mods.fs.setDoc(mods.fs.doc(db, 'cards', uid), {json: json, at: Date.now(), ts: mods.fs.serverTimestamp(),
            wx: Math.min(n(c.wx, 25000), n(c.tx, 1e10)), wt: n(c.wt, 14), st: n(c.st, 1e6), tx: n(c.tx, 1e10), vf: !!(u && u.emailVerified && !u.isAnonymous),
            wk: /^\d{4}-\d\d-\d\d$/.test(c.wk) ? c.wk : '', pub: c.pub === true});   /* pub: shown on the world leaderboard */
        }).catch(retry);
      },
      cardGet: function(fid){
        return load().then(function(){ return mods.fs.getDoc(mods.fs.doc(db, 'cards', fid)); })
          .then(function(s){ return s.exists() ? s.data() : null; });
      },
      /* the world leaderboard: the top n players by weekly XP (this week only) or by all-time XP.
         Needs two composite indexes on cards (see the README): pub + wk + wx, and pub + tx. */
      worldTop: function(metric, wk, n){
        return load().then(function(){
          var f = mods.fs, c = [f.where('pub', '==', true)];
          if (metric === 'wx') c.push(f.where('wk', '==', wk));
          c.push(f.orderBy(metric, 'desc'), f.limit(n || 100));
          return f.getDocs(f.query.apply(null, [f.collection(db, 'cards')].concat(c)));
        }).then(function(q){
          var out = [];
          q.forEach(function(d){ var x = d.data() || {}; out.push({id: d.id, json: x.json, wx: x.wx, wt: x.wt, st: x.st, tx: x.tx}); });
          return out;
        });
      },
      /* this player's place: 1 + how many visible players have more */
      worldPlace: function(metric, wk, mine){
        return load().then(function(){
          var f = mods.fs, c = [f.where('pub', '==', true)];
          if (metric === 'wx') c.push(f.where('wk', '==', wk));
          c.push(f.where(metric, '>', mine), f.orderBy(metric, 'desc'));   /* same order as the index */
          return f.getCountFromServer(f.query.apply(null, [f.collection(db, 'cards')].concat(c)));
        }).then(function(r){ return 1 + (+r.data().count || 0); });
      },
      friendsList: function(uid){
        return load().then(function(){ return mods.fs.getDocs(mods.fs.collection(db, 'users', uid, 'friends')); }).then(function(q){
          var out = [];
          q.forEach(function(d){ var x = d.data() || {}; out.push({id: d.id, inv: x.inv === true && x.by === d.id, at: +x.at || 0}); });
          return out;
        });
      },
      friendAdd: function(uid, fid, inv){
        return load().then(function(){
          var at = Date.now(), mine = mods.fs.doc(db, 'users', uid, 'friends', fid), ref = mods.fs.doc(db, 'invites', uid);
          /* an invite counts once per confirmed account, for one friend only: invites/{uid} is written once and never changed */
          var claim = !(inv && fb.verified()) ? Promise.resolve(false) : mods.fs.getDoc(ref).then(function(s){
            if (s.exists()) return (s.data() || {}).to === fid;
            return mods.fs.setDoc(ref, {to: fid, at: at}).then(function(){ return true; });
          }).catch(function(){ return false; });
          return Promise.all([mods.fs.getDoc(mine), claim]).then(function(r){
            return Promise.all([
              r[0].exists() ? null : mods.fs.setDoc(mine, {at: at, by: uid, inv: false}),
              mods.fs.setDoc(mods.fs.doc(db, 'users', fid, 'friends', uid), {at: at, by: uid, inv: r[1]})
            ]);
          });
        });
      },
      friendRemove: function(uid, fid){
        return load().then(function(){
          return Promise.all([mods.fs.deleteDoc(mods.fs.doc(db, 'users', uid, 'friends', fid)), mods.fs.deleteDoc(mods.fs.doc(db, 'users', fid, 'friends', uid))]);
        });
      }
    };
    return fb;
  }

  var cfg = window.HS_FIREBASE;
  var useFb = !!(cfg && cfg.apiKey && cfg.projectId) && /^https?:$/.test(location.protocol);
  HS.auth = useFb ? firebase(cfg) : local;
  HS.auth.local = local;
  HS.auth.providers = useFb ? (Array.isArray(cfg.providers) ? cfg.providers : ['google', 'email', 'guest']) : ['email', 'guest'];
  HS.auth.cleanName = cleanName;
  HS.auth.emailOk = function(e){ return emailOk(cleanEmail(e)); };
})();
