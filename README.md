# Hunter System

**Author:** Shaxriyor Abdulxayrov

A self-improvement app that works like the "System" of a game: you get daily quests, earn XP, level up from rank E to N, and face a Penalty Zone if you skip a day. It has two parts, **Study** and **Workouts**, plus **Today**, one list of everything due today, and **Friends**: invite people, compare progress on a weekly table and get bonus XP for every friend who joins. On a phone one bar at the bottom switches between the parts, and each part shows its sections as tabs along the top; on a laptop the bar becomes a panel on the left. The logo, a **glowing gate shaped like an H**, and the name **Hunter System** are the same on every screen and on the app icon. Both parts feed **one level and rank**: XP from Study and from Workouts adds up. It runs entirely in the browser.

**Live:** https://shaxabdul2004-spec.github.io/hunter-system/ (add `#today`, `#study`, `#workout` or `#friends` to open a part directly)

| Part | What it does |
|---|---|
| **Today** (`docs/core/shell.js`) | The app always opens here (a link with `#study` and so on still opens that part): today's study blocks and today's exercises in one list. Tick them right there (the XP is the same as in the part: a study block ticked by hand pays half, see **XP for study blocks** below), claim the Workouts reward once every exercise is done, or open a part for the timer and the details. On a rest day it says so and names the next workout. If your progress lives only on this device (a guest, or accounts without the online option), Today reminds you to keep it safe: a guest sees the reminder from the first visit (link an email or download a copy), an email account on this device after 2 days. **Later** or a downloaded copy hides it for 2 days. |
| **Study** (`docs/study/`) | Study only: your study blocks for each weekday with a focus timer, a study "main quest" of the 1–3 things that matter most today, flashcards with spaced repetition and quiz mode, your own decks (the ready-made ones are in Russian and say so in other languages), gates and a weekly raid boss in **Trials**, a Penalty Zone for missed days, and study stats. Inside the app it has four tabs: **Tasks** (where it opens), **Cards**, **Trials** and **Progress**; the Penalty tab appears only while a penalty is open. If you picked only training goals at the start, the Study tab is hidden. |
| **Workouts** (`docs/workout/`) | The **daily quest**: your plan's exercises for today, with real rest days, each number split into sets. Beginners start gently (no pull-ups yet means a few slow negatives, not daily pull-ups). An optional **dumbbell program** can be switched on in Workouts settings; it is scaled to your level. Gates, the shop, pets and more **unlock as your level grows**, so the first days stay simple. Inside the app it has four tabs: **Quest**, **Gates**, **Shop** and **Status**; the two-week log opens from Status. |

**Mana** is the one currency of the whole System. You get it from Workouts tasks, from the Workouts daily quest, from studying (+1 for every 4 XP) and from friends who join through your link (+100). You spend it in the Workouts shop and on exclusive emblems.

## Languages

Русский, English, Español, 中文 (Chinese), हिन्दी (Hindi) and Oʻzbekcha (Uzbek). The app picks your browser's language the first time (English if your language isn't one of these). Change it any time with 🌐 on the sign-in screen or in **Settings → Language**.

The ready-made flashcard decks are in Russian (see below). In the other languages they start hidden; show them in Cards → **Create or hide**.

## Getting started

1. **Sign in.** Choose one way:
   - **Email and password.** Works everywhere. Without online accounts (see below) the account lives on this device and the password is stored only as a salted hash (PBKDF2).
   - **Guest.** No email needed. Your progress stays only in this browser, so link an email soon: it is the first thing in Settings, right under your name. A guest who logs out can't get back into that guest account, so the app warns first.
   - **Google, Apple, GitHub.** These buttons appear only once online accounts are switched on (see below), so there is never a button that does nothing.
2. **Answer a few questions:**
   - your name or nickname, an avatar if you like (one of 12 emblems or your own photo) and your **hero**;
   - your current form (push-ups, pull-ups, squats, plank), or pick a level and the numbers fill in;
   - up to three goals (strength, weight loss, endurance, study, a foreign language, discipline), plus an optional goal in your own words;
   - details: target numbers, **workouts per week** (2–6; the other days are rest days, and the app suggests a number for your level), study hours per day, subjects, the language you're learning;
   - a deadline.
3. **Get your daily plan.** It starts near your current level and grows a little every week until it reaches the goal by the deadline. It won't ramp up faster than is safe; if the goal is too steep for the deadline, it says so. The plan screen shows your training days, and each number is the **total for a training day**, with a hint how to split it into sets (for example "4 sets of 4"). The study row shows the blocks for each weekday; Sunday is a rest day with a walk, so it shows "rest", not a block.

Each account has its own progress, profile and plan. Several people can use the same device.

You must be **13 or older** to use Hunter System (in the EU and UK, under 16 only with a parent's permission). The sign-in screen links the [Terms of Use](docs/terms.html) and the [Privacy Policy](docs/privacy.html), in all six languages; the profile remembers when they were accepted.

**Forgot your password?** The sign-in form has a **Forgot password?** link. With online accounts it sends a reset email. An account kept only on this device can't be recovered, because there is no server to send the email, and the link says so.

**Health and safety.** The workouts are general exercise suggestions, not medical advice. If you have an illness or injury, ask a doctor first, and stop at once if you feel pain or dizziness. The plan screen and each day's workout say this too.

## Friends

- **Invite.** Friends → **Invite** shares your link (or **Copy** it). Whoever opens it sees that you invited them.
- **Bonus.** Every friend who signs up through your link gives you **+10% XP for each finished daily target** (all of a day's Study tasks, or the Workouts quest), up to +50%. The friend who joined gets +10% too.
- **Compare progress.** A weekly table of you and your friends only: XP this week, daily targets this week, day streak, or all-time XP. It resets every Monday.
- **Duel.** Tap a friend to compare the two of you head to head.
- **World leaderboard.** The **World** tab ranks every online player: the top 100 by XP this week or of all time, plus your own place if you're further down. It refreshes once a minute. Everyone is shown by default; **Settings → World leaderboard** hides you. Tap another player to **hide** them from your own board (the list is kept in your profile, so every device hides them; "Show again" under the board brings them back) or to **report** them (bad name, bad picture, cheating on XP, or something else). It needs online accounts (and the two indexes from the setup below).
- **Add a friend** by pasting their link. Remove one from the duel window (two taps).

How the numbers stay fresh depends on the accounts:

- **Online accounts** (see below): the board updates by itself. While the Friends tab is open, it checks every 30 seconds for new friends and their latest numbers (the World tab once a minute).
- **Accounts on this device** (the default): there is no server, so your numbers travel inside your link. A friend's row updates when they send you their link again, and the app reminds a new friend to send theirs back.

## Settings

Tap your avatar (top left on a phone, in the side panel on a laptop). Settings has:

- **Profile.** Pick an emblem or upload a photo (it is cropped to a small square), change your name in both parts at once, and link an email to a guest account.
- **Exclusive emblems.** Under the avatars there are 8 exclusive emblems (Shadow Crown, Ice Blade, Golden Lion, Black Dragon, Storm Eagle, Blood Moon, Emerald Serpent, Star Phoenix), bought with mana. Tap a locked emblem once to see its price and again to buy it. Bought emblems stay yours even after a progress reset. Your mana is also shown in the side panel on a laptop.
- **Gate emblems.** 8 more emblems can't be bought: you earn them by clearing gates in Study or Workouts. There is one for a gate of each rank E to S (that rank or higher; an N gate counts as S), one for a red gate and one for 50 gates (a crowned gate among many portals).
- All avatar emblems are pictures in `docs/core/avatars/` (a0–a11 free, x0–x7 exclusive, g0–g7 gates), 384 px.
- **Goal and plan.** See your goal and deadline, change the goal and plan, or retake the fitness test. A new plan starts today; past days and XP stay.
- **Language.**
- **Sound.** Sound effects and music for both parts.
- **Study.** The default focus timer (25 + 5 to start with, or 50 + 10, or 30 minutes) and new flashcards per day. You can also switch a block's timer in Tasks at any moment, even while it runs: the time already done is kept.
- **Data.** Download or load a backup file, or reset progress (the profile and plan stay).
- **Account.** Log out, or delete the account and all its data.
- **About.** **Report a problem** opens a new GitHub issue with the app version, language, screen size and browser already filled in (nothing personal). The Privacy Policy and Terms are linked here too.

Both parts also open these Settings from their own menus.

## XP for study blocks

A study block pays its **full XP when the focus timer finishes it**. Ticking it by hand, without the timer, pays **half**. If you tick it first and the timer finishes it later, the rest is added. The timer keeps counting while the phone is locked or the app is closed: when you come back, the finished block is closed and paid. Each block shows both numbers (for example "+20 XP with the timer, +10 by hand"). Finishing every block of the day still gives the day bonus.

## Gates

A gate pays its XP only once its task is done. In Study (Trials) each gate is a task the app can count: right answers in a quiz, flashcards reviewed, or minutes on the focus timer, all for today. The gate shows how far you are (for example 6 / 10) and a button that starts the task; **Clear the gate** unlocks when the number is reached. In Workouts you enter a gate, tick each of its exercises, and then clear it.

## Penalty Zone

The same rule in both parts. Miss a day's quest and that part gives you a **penalty task**. Nothing gets locked: today's tasks stay open, and you can do the penalty whenever it suits you. Today shows a **Clear penalty** button that goes straight to it.

- **Study:** two extra focus blocks.
- **Workouts:** half of the missed day's exercises. No XP for the penalty, and the streak starts again.
- Rest days and your **first 3 days** are never punished.
- **Sick or injured?** Both penalties have a **Sick or injured — skip** button. Tap it twice and the penalty is gone, with no XP. Rest first.

Days end at **your own midnight**, in your phone's time zone, and weeks start on Monday. On the friends board, numbers from an older week count as 0 until that friend plays this week. Workouts' **Time left** chip counts down live.

## Updates

The app works offline once it has been opened. When a new version is published, the page shows **A new version of Hunter System is out** with an **Update** button; tapping it reloads into the new version. Nothing you have saved is lost.

## Unlocks in Workouts

| Level | Opens |
|---|---|
| 1 | Status, the daily quest, the log |
| 2 | Daily care and the daily login reward |
| 3 | Gates and the secret task |
| 4 | Shop and the weekly challenges |
| 5 | Pets and the Tempering Circle of the Obsidian Colossus |

A locked tab shows a small lock and says at which level it opens.

## Heroes

Pick one of 8 heroes in the first questions or later in Settings → Profile. The hero gives the **whole interface its colour** (frames, buttons, glows, the background) in the platform and in both parts, and its picture appears on the Quest, Status and Tasks cards. A change shows at once, even in a part that is open.

| Hero | Colour |
|---|---|
| Shadow Hunter (default) | the original blue; 6 pictures and 6 study scenes, a new one picked at random each time you open the app |
| Emerald Healer (owl) | green |
| Thunder Fist (tiger) | yellow |
| Fire Dancer (phoenix) | red |
| Lord of the Deep (sea dragon) | aqua |
| Moon Archer (moon stag) | ice blue |
| Lava Guardian (stone golem) | orange |
| Star Sage (star whale) | purple |

The hero sets the colours everywhere, so the Workouts shop sells no skins (a skin bought before this change gave its mana back). Hero pictures move gently: a slow drift and zoom, a soft breathing light and a faint light sweep (switched off when the device asks for reduced motion). Rank emblems carry only a small letter in the corner; the emblem itself shows the rank.

How it works: the heroes are listed in `docs/core/theme.js`. The styles write the blue accent colours as `var(--ha, 79,216,255)` and so on; a hero sets those variables on the page. The default hero sets none, so the original look stays exactly as it was.

## Achievements and status

Tap your name or your level (in the profile card, or the LV chip on a phone), or **Status and achievements** in Settings. This page starts with your **hunter status**: one level and rank for the whole System, the rank ladder (each rank has its own emblem: E bronze, D silver, C gold, B amethyst, A sapphire, S legend, N crimson; 512 px pictures, with the rank letter written beside the emblem, never on it), and **one activity map** of the last 12 weeks, or half a year on a laptop so it fills the card (Study and Workouts together; a gold frame marks a day you hit your target).

**Share my rank** draws a picture of your status (1080×1350 PNG): rank emblem and colour, level, name and avatar, total and weekly XP, best streak, gates cleared, and your place on this week's world board when you are on it. On a phone it opens the share sheet (Telegram, Instagram and so on) with your invite link in the caption, so friends who join through it give you both the invite bonus. On a computer it downloads the picture and copies the invite text.

Below it are your achievements: 20 of them (gates, daily targets, streaks, XP, friends, emblems), each with its progress. It also shows how many gates you cleared of each rank, plus red gates, and the gate emblems you have earned. Tap an earned emblem to make it your avatar. When you earn something new, a short message says so.

## Make it yours

- **Daily plan.** Tasks → **Edit plan**. Start from the plan made from your goal, a template (medical student, universal, or empty), or build your own study blocks for each weekday. Exercises and training days are changed in Workouts → Quest → **Edit exercises**. A change starts today; past days keep the plan they had, so your history and streaks stay correct. Ticks on a task you remove give their XP back.
- **Main quest.** Pick the 1–3 most important things for today from your plan, or type your own.
- **Decks.** Cards → **Create or hide**. Create your own decks (name and colour), rename or delete them, and hide any ready-made deck you don't need. Your own cards can be edited.

## Flashcard decks (Study app)

The ready-made decks are in Russian and written for a first-year medical student:

- Латынь (Latin)
- Анатомия (Anatomy)
- Анатомия · устный контроль (Anatomy, module 1 oral exam: 120 questions with answers based on the Sapin and Sinelnikov textbooks)
- Анатомия · латынь (Anatomy, Latin terms)
- Химия (Chemistry)
- Физика (Physics)
- Биология (Biology)
- Хирургия и уход (Surgery and patient care)

You can hide any of them and make your own decks and cards in any language.

## Run it

- **Online:** open the live link above.
- **On your phone:** open the live link, then add it to the home screen (Android Chrome: ⋮ → *Add to Home screen* / *Install app*; iPhone Safari: Share → *Add to Home Screen*). It then opens full screen like an app and also works offline.
- **On your computer:** open `docs/index.html` in a browser (double-click it in File Explorer, not in the code editor).

## Your progress

Without online accounts, everything (accounts, profiles, progress) is saved in the browser's `localStorage`, so it belongs to that browser on that device. To move it, use **Settings → Data → Download a copy** and load the file on the other device.

With online accounts switched on, progress is also saved in the cloud and follows you to every device you sign in on. The newest copy wins.

**Moving from a device account.** When the site switches to online accounts, the sign-in screen tells players who already have progress on that device that it will move. The first time they sign in or create an online account that has no progress yet, the device progress (the account that was last used, or else the newest one) is copied into it once. The device copy stays as it was.

## Online accounts (optional)

Sign-in with Google, Apple or GitHub, and syncing between devices, need a free [Firebase](https://firebase.google.com/) project. The app works without one. You only need these steps if you want those features.

**This site has them switched on.** The Firebase project is `hunter-system-d8f8d` (Firestore in `eur3`), with Google, Email/Password and Anonymous sign-in. The rules and both indexes below are deployed. To run your own copy, make your own project with the steps below and put its values in `docs/core/firebase-config.js`, or set it back to `null` to keep everything on the device.

1. Go to the [Firebase console](https://console.firebase.google.com/) and click **Add project**. Google Analytics isn't needed.
2. Open **Build → Authentication → Get started → Sign-in method** and turn on what you want to offer:
   - **Email/Password** and **Anonymous** (this is "guest").
   - **Google:** one switch.
   - **GitHub:** create an OAuth app on GitHub (Settings → Developer settings → OAuth Apps), use the callback URL that Firebase shows, and paste the app's Client ID and Client secret into Firebase.
   - **Apple:** needs a paid Apple Developer account. Follow Firebase's instructions on that page.
3. Open **Authentication → Settings → Authorized domains** and add the site's domain, for example `shaxabdul2004-spec.github.io`.
4. Open **Build → Firestore Database → Create database** (production mode). Then, in **Rules**, replace everything with the rules below and click **Publish**. They let each person read and write only their own data. The only shared things are each player's friend card (name, avatar and the leaderboard numbers), which signed-in players can read, and friend lists, where a player may add or remove only themself:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function signedIn() { return request.auth != null; }
       function verified() { return request.auth.token.email_verified == true; }

       match /users/{uid}/data/{doc} {
         allow read, delete: if signedIn() && request.auth.uid == uid;
         allow create, update: if signedIn() && request.auth.uid == uid
           && doc in ['profile', 'study', 'workout']
           && request.resource.data.keys().hasOnly(['json', 'at'])
           && request.resource.data.json is string
           && request.resource.data.json.size() < 900000;
       }

       // The friend card. The board reads wx, wt, st and tx from these checked fields,
       // not from the text in json, so a changed number in the page is refused here.
       // c0, x0, s0 = when the card was made and its XP and streak then (never change).
       // w0 = the total XP when this week's card started: weekly XP can't be more than was earned since.
       function cardOk(d) {
         return d.keys().hasOnly(['json', 'at', 'ts', 'wx', 'wt', 'st', 'tx', 'vf', 'wk', 'pub', 'c0', 'x0', 's0', 'w0'])
           && d.keys().hasAll(['json', 'at', 'ts', 'wx', 'wt', 'st', 'tx', 'vf', 'wk', 'pub', 'c0', 'x0', 's0', 'w0'])
           && d.wk is string && d.wk.size() <= 10 && d.pub is bool
           && d.json is string && d.json.size() < 40000
           && d.at is int
           && d.ts == request.time
           && d.wx is int && d.wx >= 0 && d.wx <= 25000
           && d.wt is int && d.wt >= 0 && d.wt <= 14
           && d.st is int && d.st >= 0
           && d.tx is int && d.tx >= d.wx
           && d.c0 is timestamp && d.x0 is int && d.s0 is int
           && d.w0 is int && d.w0 >= 0 && (d.wx == 0 || d.wx <= d.tx - d.w0)
           && d.vf == (verified() && request.auth.token.firebase.sign_in_provider != 'anonymous');
       }
       // A new card starts small: at most 3000 XP and a 30-day streak.
       function freshOk(d) {
         return d.c0 == request.time && d.x0 == d.tx && d.s0 == d.st && d.tx <= 3000 && d.st <= 30;
       }
       // After that, XP can grow by 1 every 20 seconds (4320 a day) since the card was made, the streak
       // by one a day, and a card is saved at most every 20 seconds. Saving more often gives nothing extra.
       function growthOk(n, o) {
         return request.time > o.ts + duration.value(20, 's')
           && n.c0 == o.c0 && n.x0 == o.x0 && n.s0 == o.s0
           && n.tx <= o.x0 + 3000 + (request.time.toMillis() - o.c0.toMillis()) / 20000
           && n.st <= o.s0 + 1 + (request.time.toMillis() - o.c0.toMillis()) / 86400000
           && ((n.wk == o.wk && n.w0 == o.w0) || (n.wk != o.wk && n.w0 >= o.tx));
       }
       match /cards/{uid} {
         allow read: if signedIn();
         allow delete: if signedIn() && request.auth.uid == uid;
         allow create: if signedIn() && request.auth.uid == uid
           && cardOk(request.resource.data) && freshOk(request.resource.data);
         allow update: if signedIn() && request.auth.uid == uid && cardOk(request.resource.data)
           && (('c0' in resource.data && growthOk(request.resource.data, resource.data))
               || (!('c0' in resource.data) && freshOk(request.resource.data)));   // cards from before these rules
       }

       // Each confirmed account can be counted as an invite once, for one friend only.
       match /invites/{uid} {
         allow read: if signedIn() && request.auth.uid == uid;
         allow create: if signedIn() && request.auth.uid == uid && verified()
           && request.auth.token.firebase.sign_in_provider != 'anonymous'
           && request.resource.data.keys().hasOnly(['to', 'at'])
           && request.resource.data.to is string && request.resource.data.to != uid;
       }

       // Reports of players on the world board. Anyone signed in can send one report per player
       // (the doc id is reporter_reported). Nobody can read, change or delete them from the app:
       // only the project owner sees them, in the Firebase console.
       match /reports/{rid} {
         allow create: if signedIn()
           && rid == request.auth.uid + '_' + request.resource.data.who
           && request.resource.data.keys().hasOnly(['by', 'who', 'why', 'n', 'a', 'at'])
           && request.resource.data.keys().hasAll(['by', 'who', 'why', 'n', 'a', 'at'])
           && request.resource.data.by == request.auth.uid
           && request.resource.data.who is string && request.resource.data.who.size() <= 64
           && request.resource.data.who != request.auth.uid
           && request.resource.data.why in ['name', 'pic', 'cheat', 'other']
           && request.resource.data.n is string && request.resource.data.n.size() <= 60
           && request.resource.data.a is string && request.resource.data.a.size() <= 60000
           && request.resource.data.at == request.time;
       }

       match /users/{uid}/friends/{fid} {
         allow read: if signedIn() && request.auth.uid == uid;
         allow delete: if signedIn() && (request.auth.uid == uid || request.auth.uid == fid);
         allow create, update: if signedIn() && (request.auth.uid == uid || request.auth.uid == fid)
           && request.resource.data.keys().hasOnly(['at', 'by', 'inv'])
           && request.resource.data.by == request.auth.uid
           && request.resource.data.inv is bool
           && (request.resource.data.inv == false
               || (request.auth.uid == fid && verified()
                   && get(/databases/$(database)/documents/invites/$(fid)).data.to == uid));
       }
     }
   }
   ```

   What these rules protect, and what they can't: a player can't write other people's data, can't give themself a huge XP number or a long streak at once (a new card starts with at most 3000 XP and grows by at most 3000 more, then 4320 XP a day; weekly XP can't be more than was earned since the week started; the app cuts an honest card to these limits, so it is never refused and catches up by itself), and can't fake invites from made-up or guest accounts, because an invite counts only from a confirmed email, once per account. They can't stop a patient cheater who raises their numbers slowly, staying under those limits, because the game runs on the player's own device. Stopping that would need the server to check each finished task (Cloud Functions, a paid Firebase plan). The `invites` record keeps only two random account ids and stays after an account is deleted, so the same email can't be used to claim a second invite.
   Also, in **Authentication → Templates**, you can change the language and text of the confirmation and password reset emails.

   **Indexes for the world leaderboard.** Open **Firestore Database → Indexes → Composite → Create index** and make these two (Query scope: Collection):
   - Collection `cards`: `pub` Ascending, `wk` Ascending, `wx` Descending.
   - Collection `cards`: `pub` Ascending, `tx` Descending.

   Each takes a few minutes to build. Until they are ready, the World tab says the leaderboard is unavailable.
5. Open **Project settings** (⚙) → **Your apps** → the web icon `</>`, register the app, and copy the values from `firebaseConfig`.
6. Paste them into `docs/core/firebase-config.js` in place of `null`:

   ```js
   window.HS_FIREBASE = {
     apiKey: "…",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "…",
     providers: ["google", "github", "email", "guest"]   // the buttons to show
   };
   ```

   These web keys are not secret: anyone can see them in the page. The rules from step 4 are what protect the data.
7. Publish the site. Online accounts only work on the website (`https://`) or on `http://localhost`, not when you open the file from your disk. Sign-in with Google works only on the domains from step 3.

## Author

Hunter System is designed and built by **Shaxriyor Abdulxayrov**. Contact: huntersystem.support@gmail.com.

## App stores

The site is an installable web app (PWA), so app stores can take it as it is:

- `docs/manifest.webmanifest` has what stores read: `id`, name, description, `orientation`, `categories`, icons (including a maskable one) and screenshots (`docs/screenshots/`: four phone pictures 1080×2340 and two laptop pictures 1920×1200, in English).
- The service worker keeps the whole app and the Firebase sign-in code, so a signed-in player can open and reload the app with no connection.
- **Microsoft Store:** create a Partner Center account and reserve the name, then package the site with [PWABuilder](https://www.pwabuilder.com/) (Windows package, using the Package ID and Publisher ID that Partner Center shows) and upload it.
- **Player reports.** Reports from the world board arrive in **Firebase console → Firestore Database → `reports`**. Each one has who sent it (`by`), who it is about (`who`), the reason (`why`: `name`, `pic`, `cheat` or `other`) and that player's name (`n`) and avatar (`a`) at the time. Check them regularly: if a name or picture breaks the rules, delete that player's card in `cards/<who>` (or the whole account in **Authentication**). Delete each report once it's handled; the Privacy Policy promises at most 90 days. Google Play requires this report and hide feature for apps where players see each other's names and pictures.
- **Google Play:** the account deletion page is `docs/delete-account.html` (link it in Play Console). The Android package (PWABuilder or Bubblewrap) needs a Digital Asset Links file at the root of the domain: `https://shaxabdul2004-spec.github.io/.well-known/assetlinks.json`. That root belongs to a separate repository named `shaxabdul2004-spec.github.io`, and the file needs the app's SHA-256 signing fingerprint, which Play Console shows after the first upload.

## Translations

Russian is the source language. In the code, text to translate is written in Russian inside `$t('…')` (in the two parts) or `T('…')` (in `docs/core/`). Each language has a file `tools/i18n/<code>.txt` with one line per phrase: `hash|translation`.

After you change or add Russian text:

```
python tools/i18n.py extract      # collect every phrase into tools/i18n/source.tsv
python tools/i18n.py todo en      # list what English is missing (also es, zh, hi)
# add the missing lines to tools/i18n/<code>.txt
python tools/i18n.py build        # check them and write docs/core/lang/<code>.js
```

The build refuses a translation if its HTML tags, `{0}` placeholders or punctuation at the start or end differ from the Russian. A test fails while any phrase is missing in any language.

`tools/i18n_wrap.py FILE START END` puts `$t()` around new Russian text in a range of lines. It leaves anything that looks like data alone and lists what it skipped. Check its changes before you keep them. Names that stay Russian inside the Workouts save, such as exercises and titles, are listed in `tools/workout-ids.txt`. They are translated where they are shown.

To add a language: add it to `LANGS` in `docs/core/i18n.js` and `tools/i18n.py`, create `tools/i18n/<code>.txt`, run the commands above, and add `core/lang/<code>.js` to the list in `docs/sw.js`.

## Seeing a high level (testing)

To look at high-rank gates and unlocked sections without playing for weeks: open the app from this folder (`docs/index.html`) and sign in, close its tab, open `tools/set-level.html` in the same browser, choose a level and press **Set level**. Then open the app again. It changes only the account on this computer.

## Tests

```
pip install -r requirements-dev.txt
python -m playwright install chromium
python -m pytest -v
```

The tests open every page in a real browser (Chromium, phone-sized) and fail on any JavaScript error. They cover:

- **Accounts:** email sign-up and log-in (wrong password, an unknown email, an email used twice), guest log-in, and two accounts on one device keeping separate progress. Also reset, logout (with the guest warning), and deleting an account with all its data.
- **First run:** the questions build a plan that grows towards the goal: study blocks in Study, exercises in the Workouts daily quest. A player who chose only training goals doesn't see Study.
- **Beginners and rest days:** with 0 pull-ups the plan starts with a few negatives, the chosen number of training days leaves real rest days, the step counter never changes, and the plan screen explains that numbers are a day's total in sets.
- **Today:** today's study blocks and exercises in one list; ticking one there counts in the part, the Workouts reward can be claimed there, a rest day shows no exercises, and a guest is reminded from the first visit to link an email or save a copy ("Later" hides it for 2 days).
- **Study XP:** a block closed by the timer pays full XP, one ticked by hand pays half (topped up if the timer finishes it later); a 25-minute block pays +20 XP even when the page sleeps through the end (a locked phone); the plan screen shows Sunday as rest.
- **Inside the platform:** Study opens on its tasks with no notice to accept, and the Workouts picture leaves the first exercise on screen.
- **Workouts:** a rest day asks nothing (no progress ring, no countdown), a missed training day (after the first 3 days) gives a penalty task with half of its exercises while today's quest stays open, and locked tabs say at which level they open.
- **Heroes and ranks:** the shop has no skins and a bought skin gives its mana back; rank emblems are sharp 512 px pictures with no letter or frame on them (the letter stands beside them); the hero chosen in the questions colours the platform and both parts and shows on the cards; changing it in Settings reaches an open part at once; the default hero changes nothing; rank emblems load.
- **Gates and levels:** `tools/set-level.html` lifts a signed-in hunter to level 75, and then both parts show high-rank gates, each with its own picture.
- **One menu style:** four sections in one bar at the bottom of the phone (Achievements opens from the profile), four tabs at the top of each part (Study opens on Tasks, Penalty appears only when needed); the sign-in screen offers only ways in that work; an empty Cards tab offers to create the first deck.
- **Settings:** a new name and the sound setting reach both parts.
- **Avatars and friends:** choosing an emblem picture or a photo (all 28 avatar pictures load), an invite link from one player to another, the leaderboard, the duel, the +10% bonus on a finished day (and taking it back), buying an exclusive emblem with mana (and being refused without enough), the achievements page with gates counted by rank and gate emblems earned by clearing gates, removing a friend, and the same with online accounts (against a stand-in for Firebase).
- **Languages:** switching language, following the browser's language, and no Russian left in any tab in English, Spanish, Chinese, Hindi and Uzbek. Every phrase must have every translation.
- **The two parts:** every tab, a custom plan, past days and old saves keeping their plan, decks (create, edit, hide, delete), and switching the focus timer while it runs.
- **Phones and files:** nothing scrolls sideways on a 360 px phone (also in Spanish and Hindi), and the phone-install and offline files are complete.
- **Changing the language** keeps everything typed so far (sign-in form, questions, open Settings).
- **Before launch:** the age, Terms and Privacy links on the sign-in screen (and both pages in every language), Forgot password on this device and online, the feedback button, the safety notes, skipping a penalty when sick in both parts, the live **Time left** chip, guests not counting as invites, a confirmed email counting once, the checked numbers on the friend card, the Share my rank picture, and days and friend weeks in the UTC+14 and UTC−11 time zones.

GitHub Actions runs them on every push.

## Project layout

```
docs/                 the website (GitHub Pages serves this folder)
  index.html          the platform: sign-in, first-run questions, the bar / side panel, settings
  core/               shared code: shell.js (screens, settings), social.js (avatars, friends, leaderboard),
                      shell.css (the look), auth.js (accounts), plan.js (goal → daily plan),
                      i18n.js (languages), lang/*.js (dictionaries, generated), firebase-config.js,
                      theme.js (heroes and their colours), logo.webp, hunter/*.webp (the Shadow Hunter: 6 portraits p0-p5, 6 study scenes w0-w5), gates/*.webp (one gate picture per rank colour),
                      heroes/*.webp (hero pictures, -s = picker card), ranks/r0..r6.webp (rank emblems E..N), avatars/*.webp (avatar emblems)
  manifest.webmanifest, sw.js, icons/   phone install and offline support
  study/              Study part
  workout/            Workouts part (one self-contained file)
tools/                i18n.py, i18n_wrap.py and the translation files in i18n/;
                      set-level.html (testing: lifts the signed-in local account to any level)
tests/                browser tests
```

## Credits and licence

Code: MIT, see [LICENSE](LICENSE). The artwork is **not** covered by the MIT licence; see the LICENSE file.

All pictures are original AI-generated art made by the author for this project: the logo (`docs/core/logo.webp` and the app icons), the Shadow Hunter pictures (`docs/core/hunter/`), the gates (`docs/core/gates/`), the avatar emblems (`docs/core/avatars/`), the other heroes (`docs/core/heroes/`) and the rank emblems (`docs/core/ranks/`). All sounds are made by the code with the Web Audio API; no recorded sound files are used.
