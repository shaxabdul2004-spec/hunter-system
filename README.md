# Hunter System

A self-improvement app in the style of the *Solo Leveling* "System": you get daily quests, earn XP, level up from rank E to S, and face a Penalty Zone if you skip a day. It has two parts, **Учёба** (Study) and **Тренировки** (Workouts), and a switch at the top moves between them. Each part keeps its own level and progress. It runs entirely in the browser. There's no account and no server, and your progress stays on your device.

**Live:** https://shaxabdul2004-spec.github.io/hunter-system/ (add `#study` or `#workout` to open a part directly)

| Part | What it does |
|---|---|
| **Study** (`docs/study/`) | Your own daily plan (workout + study blocks per weekday) with a focus timer, a "main quest" of the 1–3 things that matter most today, flashcards with spaced repetition and quiz mode, your own decks, gates and a weekly raid boss, a Penalty Zone for missed days, and activity stats (bar chart and heatmap). |
| **Workouts** (`docs/workout/`), "Система" | Daily workout quests with sets and reps, XP, levels and hunter ranks, gates, pets you look after, skins and a shop, and a penalty zone. |

The interface is in Russian.

## Make it yours (Study app)

- **Daily plan.** Tasks → **Настроить план**. Start from a template (medical student, universal, or empty), then add or remove exercises and their reps, and study blocks for each weekday. A new user is asked to choose a plan right after the welcome screen. A change starts today; past days keep the plan they had, so your history and streaks stay correct. Ticks on a task you remove give their XP back.
- **Main quest.** Pick the 1–3 most important things for today from your plan, or type your own.
- **Decks.** Cards → **Создать или скрыть**. Create your own decks (name and colour), rename or delete them, and hide any ready-made deck you don't need. Your own cards can be edited.

## Flashcard decks (Study app)

The decks are written for a first-year medical student:

- Латынь (Latin)
- Анатомия (Anatomy)
- Анатомия · устный контроль (Anatomy, module 1 oral exam: 120 questions with answers based on the Sapin and Sinelnikov textbooks)
- Анатомия · латынь (Anatomy, Latin terms)
- Химия (Chemistry)
- Физика (Physics)
- Биология (Biology)
- Хирургия и уход (Surgery and patient care)

You can hide any of them and make your own decks and cards.

## Run it

- **Online:** open the live link above.
- **On your phone:** open the live link, then add it to the home screen (Android Chrome: ⋮ → *Add to Home screen* / *Install app*; iPhone Safari: Share → *Add to Home Screen*). It then opens full screen like an app and also works offline.
- **On your computer:** open `docs/index.html` in a browser (double-click it in File Explorer, not in the code editor).

## Your progress

Progress is saved in the browser's `localStorage`, so it belongs to that browser on that device. To move it to another device, use the menu (⋮ in Study; the menu in Workouts) to **export** a save file, then **import** it on the other device.

## Tests

```
pip install -r requirements-dev.txt
python -m playwright install chromium
python -m pytest -v
```

The tests open every page in a real browser (Chromium, phone-sized), click through every tab and fail on any JavaScript error. They also build a custom plan, check that past days and old saves keep their plan, create, edit, hide and delete decks, check that nothing scrolls sideways on a 360 px phone, and check the phone-install files. GitHub Actions runs them on every push.

## Project layout

```
docs/                 the website (GitHub Pages serves this folder)
  index.html          the app: top switch + both parts (each loads the first time you open it)
  manifest.webmanifest, sw.js, icons/   phone install and offline support
  study/              Study part + its pictures in assets/
  workout/            Workouts part (one self-contained file)
tests/                browser tests
```

## Credits and licence

Code: MIT, see [LICENSE](LICENSE). The artwork is **not** covered by the MIT licence; see the LICENSE file.

This is a fan-made project. It is not affiliated with or endorsed by the creators or publishers of *Solo Leveling* or *Jujutsu Kaisen*.
