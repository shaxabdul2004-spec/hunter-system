# Hunter System

A self-improvement app in the style of the *Solo Leveling* "System": you get daily quests, earn XP, level up from rank E to S, and face a Penalty Zone if you skip a day. It has two parts, **Учёба** (Study) and **Тренировки** (Workouts), and a switch at the top moves between them. Each part keeps its own level and progress. It runs entirely in the browser. There's no account and no server, and your progress stays on your device.

**Live:** https://shaxabdul2004-spec.github.io/hunter-system/ (add `#study` or `#workout` to open a part directly)

| Part | What it does |
|---|---|
| **Study** (`docs/study/`) | Daily study tasks with a focus timer, flashcards with spaced repetition and quiz mode, gates and a weekly raid boss, a Penalty Zone for missed days, and activity stats (bar chart and heatmap). |
| **Workouts** (`docs/workout/`), "Система" | Daily workout quests with sets and reps, XP, levels and hunter ranks, gates, pets you look after, skins and a shop, and a penalty zone. |

The interface is in Russian.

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

You can also add your own cards in the app.

## Run it

- **Online:** open the live link above.
- **On your computer:** open `docs/index.html` in a browser (double-click it in File Explorer, not in the code editor).

## Your progress

Progress is saved in the browser's `localStorage`, so it belongs to that browser on that device. To move it to another device, use the menu (⋮ in Study; the menu in Workouts) to **export** a save file, then **import** it on the other device.

## Tests

```
pip install -r requirements-dev.txt
python -m playwright install chromium
python -m pytest -v
```

The tests open every page in a real browser (Chromium, phone-sized), click through every tab and fail on any JavaScript error. GitHub Actions runs them on every push.

## Project layout

```
docs/                 the website (GitHub Pages serves this folder)
  index.html          the app: top switch + both parts (each loads the first time you open it)
  study/              Study part + its pictures in assets/
  workout/            Workouts part (one self-contained file)
tests/                browser tests
```

## Credits and licence

Code: MIT, see [LICENSE](LICENSE). The artwork is **not** covered by the MIT licence; see the LICENSE file.

This is a fan-made project. It is not affiliated with or endorsed by the creators or publishers of *Solo Leveling* or *Jujutsu Kaisen*.
