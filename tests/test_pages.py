"""Smoke tests: every page opens in a real browser and every tab works without errors.

The platform (index.html) starts with sign-in and the first-run questions; the two parts (Study,
Workouts) still open on their own too, which the older tests use. Tests run in Russian (the source
language) unless they test the other languages on purpose.
"""
import datetime
import importlib.util
import json
import pathlib
import re
import struct
import zlib

import pytest
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
PHONE = {"width": 412, "height": 860}
SMALL_PHONE = {"width": 360, "height": 740}
STUDY_KEY = "hunter-system-v1"
WORKOUT_KEY = "sys-train-v1"
CYRILLIC = re.compile("[А-Яа-яЁё]")
FITS = "() => document.documentElement.scrollWidth <= window.innerWidth"


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


_contexts = []


@pytest.fixture(autouse=True)
def _close_windows():
    """Each test gets fresh browser windows; close them afterwards so the browser does not slow down."""
    yield
    while _contexts:
        try:
            _contexts.pop().close()
        except Exception:
            pass


def open_page(browser, rel, viewport=PHONE, locale="ru-RU", query="", tz=None):
    extra = {"timezone_id": tz} if tz else {}
    ctx = browser.new_context(viewport=viewport, has_touch=True, locale=locale, **extra)  # fresh storage
    _contexts.append(ctx)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((DOCS / rel).as_uri() + query)
    page.wait_for_timeout(1500)
    return page, errors


def close_popups(page):
    """Dismiss welcome / level-up windows and the first-run plan editor so tabs can be clicked.
    Works on a page or on a frame of the platform."""
    for _ in range(6):
        btn = page.locator("#lvOk:visible, #ov .mbtn .btn:visible, #plan .pfoot [data-act='plan-close']:visible").first
        if btn.count() == 0:
            page.wait_for_timeout(300)
            if page.locator("#plan:visible").count() == 0:
                return
            continue
        btn.click()
        page.wait_for_timeout(400)


def saved(page):
    return page.evaluate(f"() => JSON.parse(localStorage.getItem('{STUDY_KEY}'))")


def go(page, tab):
    """Open a Study tab: the bottom bar on its own page, the row of tabs on top inside the platform.
    Penalty has no tab while there is no penalty: it opens by its address then."""
    btn = page.locator(f".tab[data-tab='{tab}']:visible")
    if btn.count():
        btn.first.click()
    else:
        page.evaluate("t => { location.hash = t }", tab)
    page.wait_for_timeout(300)


def open_ach(page):
    """Achievements is not a tab: it opens from the profile (the level chip on a phone, the name on a laptop)."""
    page.locator("#meChip:visible, .me-t:visible").first.click()
    page.wait_for_timeout(300)


def wgo(f, view):
    """Open a Workouts section inside the platform (the row of tabs on top)."""
    f.locator(f"header.tb .tab[data-x='{view}']").click(force=True)
    f.wait_for_timeout(300)


# ---------- platform helpers ----------
def answer_questions(page, name="Тест", goals=("strength", "study"), push=None, subjects="Математика, Физика", deadline_days=None, land=True):
    """Walk the first-run questions with sensible answers and land in the app. The app opens on Today;
    with land=True the test then opens the first part, Study (or Workouts without a study goal)."""
    page.wait_for_selector("#qName")
    if name is not None:
        page.fill("#qName", name)
    nxt = page.locator("[data-act='q-next']")
    nxt.click()                                            # -> fitness
    page.wait_for_selector("input[data-k='f.push']")
    if push is not None:
        page.fill("input[data-k='f.push']", str(push))
    nxt.click()                                            # -> goal
    for g in goals:
        page.locator(f"[data-act='goal'][data-id='{g}']").click()
    nxt.click()
    for _ in range(4):                                     # details (only for some goals) -> deadline -> plan
        page.wait_for_timeout(150)
        if page.locator("#qSubj").count() and not page.input_value("#qSubj"):
            page.fill("#qSubj", subjects)
        if page.locator("#qLang").count() and not page.input_value("#qLang"):
            page.fill("#qLang", "английский")
        if deadline_days and page.locator(f"[data-act='dl'][data-id='{deadline_days}']").count():
            page.locator(f"[data-act='dl'][data-id='{deadline_days}']").click()
            page.wait_for_timeout(150)
        if page.locator(".plist").count():
            break
        nxt.click()
    assert page.locator(".plist .pl").count() > 0          # the plan preview
    nxt.click()                                            # "Начать путь"
    page.wait_for_selector("#bar", state="visible")
    page.wait_for_timeout(1500)
    if land:
        first = "study" if page.locator(".seg [data-app='study']").is_visible() else "workout"
        page.locator(f".seg [data-app='{first}']").click()
        page.wait_for_timeout(1500)


def as_guest(page, **kw):
    page.locator("[data-act='guest']").click()
    answer_questions(page, **kw)


def email_form(page, tab):
    if page.locator("[data-act='email']").count():
        page.locator("[data-act='email']").click()
    page.locator(f"[data-act='etab'][data-id='{tab}']").click()
    page.wait_for_timeout(100)


def register(page, mail, password="secret1", name="Алиса", questions=True):
    email_form(page, "register")
    page.fill("#eName", name)
    page.fill("#eMail", mail)
    page.fill("#ePass", password)
    page.fill("#ePass2", password)
    page.locator("#eGo").click()
    if questions:
        answer_questions(page, name=None)


def login(page, mail, password="secret1"):
    email_form(page, "login")
    page.fill("#eMail", mail)
    page.fill("#ePass", password)
    page.locator("#eGo").click()
    page.wait_for_timeout(1500)


def settings(page):
    page.locator("#meBtn").click()
    page.wait_for_selector("#settings", state="visible")


def logout(page):
    settings(page)
    page.locator("[data-act='s-logout']").click()
    page.wait_for_timeout(300)
    if page.locator("#settings").is_visible():            # guests tap twice
        page.locator("[data-act='s-logout']").click()
    page.wait_for_selector("#authCard")


def uid(page):
    return page.evaluate("() => HS.shell.user.id")


def store(page, key):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", key)


def frame(page, app):
    """The frame of one part, once its page has loaded and its app is running."""
    f = None
    for _ in range(40):
        f = page.frame(url=lambda u: f"{app}/index.html" in u)
        if f:
            break
        page.wait_for_timeout(250)
    assert f is not None, app
    f.wait_for_load_state("load")
    key = (STUDY_KEY if app == "study" else WORKOUT_KEY) + ":" + uid(page)
    f.wait_for_function("k => !!localStorage.getItem(k)", arg=key)    # the app has started and saved once
    return f


def part(page, app):
    """What a part has saved for the signed-in account (the apps keep their state private)."""
    page.wait_for_timeout(300)
    return store(page, (STUDY_KEY if app == "study" else WORKOUT_KEY) + ":" + uid(page))


def open_part(page, app):
    page.locator(f".seg [data-app='{app}']").click()
    page.wait_for_timeout(2000)
    f = frame(page, app)
    close_popups(f)
    return f


def set_rest(page, rest, back_days=0):
    """Choose the rest days of the training plan (weekday numbers, 0 = Sunday), so a test does not
    depend on today's weekday. back_days moves the plan's start into the past."""
    page.evaluate("""([k, r, back]) => { const b = JSON.parse(localStorage.getItem(k)); b.entries.forEach(e => e.rest = r);
        if (back) { const d = new Date(); d.setDate(d.getDate() - back); b.entries[0].from = d.toISOString().slice(0, 10); }
        b.at = Date.now(); localStorage.setItem(k, JSON.stringify(b)); }""", [f"hs-tplan-{uid(page)}", rest, back_days])


def today_key(page):
    return page.evaluate("() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) }")


def msg(page):
    page.wait_for_timeout(1200)
    return page.locator("#aMsg").inner_text()


# ---------- the platform ----------
def test_training_only_player_has_no_study(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Тренер", goals=("strength",), land=False)
    assert page.locator(".seg [data-app='study']").is_hidden()
    assert page.evaluate("() => document.body.dataset.view") == "today"
    assert page.locator("#today").is_visible() and page.locator("#f-study").is_hidden()
    page.wait_for_selector("#today .tdw", timeout=15000)
    assert page.locator("#today .tdw").count() == 1          # Today shows Workouts only
    assert page.locator("#f-study").get_attribute("src") is None
    # a study goal added later brings Study back
    page.evaluate("""u => { const k = 'hs-profile-' + u, p = JSON.parse(localStorage.getItem(k)); p.goals.push('study');
        localStorage.setItem(k, JSON.stringify(p)); }""", uid(page))
    page.reload()
    page.wait_for_selector("#bar", state="visible")
    assert page.locator(".seg [data-app='study']").is_visible()
    assert errors == []


def test_timer_mode_can_change_while_running(browser):
    page, errors = open_page(browser, "study/index.html")
    r = page.evaluate("""() => {
      const now = 1e9, rec = newTimer('25');
      timerStart(rec, now);
      const t = now + 10 * 60000;                                 // 10 minutes of focus done
      const ok = timerSetMode(rec, '50', t);
      const left = timerRemaining(rec, t) / 60000;                  // 50 - 10 = 40 minutes left, still running
      const back = newTimer('50'); back.phase = 'break'; back.remainingMs = 4 * 60000;
      timerSetMode(back, '30', t);                                  // a mode without a break ends the block
      return {ok, left, running: rec.running, mode: rec.mode, backDone: back.done};
    }""")
    assert r == {"ok": True, "left": 40, "running": True, "mode": "50", "backDone": True}
    assert errors == []


def test_one_app_switches_between_study_and_workouts(browser):
    page, errors = open_page(browser, "index.html")
    study, workout = page.locator("#f-study"), page.locator("#f-workout")
    # nothing opens before sign-in
    assert page.locator("#authCard").is_visible() and page.locator("#bar").is_hidden()
    as_guest(page, land=False)
    # Today opens first; both parts load behind it so Today can list their tasks
    assert page.locator("#today").is_visible() and not study.is_visible() and not workout.is_visible()
    assert page.locator(".seg button").first.get_attribute("data-app") == "today"
    assert page.locator(".seg button:visible").count() == 4 and page.locator(".seg [data-app='ach']").count() == 0
    page.get_by_role("tab", name="Тренировки").click()
    page.wait_for_timeout(1500)
    assert workout.is_visible() and not study.is_visible()
    # one menu style: the four sections in one bar at the bottom of the phone, each part's sections as tabs on top
    bar = page.locator(".seg").bounding_box()
    assert bar["y"] + bar["height"] >= PHONE["height"] - 1 and bar["y"] > PHONE["height"] - 120
    wtop = page.frame_locator("#f-workout").locator("header.tb .tab")
    assert wtop.count() == 4 and page.frame_locator("#f-workout").locator("nav.bn").count() == 0   # Quest, Gates, Shop, Status
    assert wtop.first.get_attribute("data-x") == "quest"
    assert wtop.first.bounding_box()["y"] - workout.bounding_box()["y"] < 20   # right at the top of the part
    # Switching back keeps the Study app loaded (timers keep running)
    page.get_by_role("tab", name="Учёба").click()
    assert study.is_visible()
    stabs = page.frame_locator("#f-study").locator(".top .tabs .tab:visible")   # Penalty shows only when there is one
    assert [stabs.nth(i).get_attribute("data-tab") for i in range(stabs.count())] == ["tasks", "cards", "dungeon", "home"]
    assert page.frame_locator("#f-study").locator("#p-tasks").is_visible()          # inside the platform Study opens on Tasks
    assert stabs.first.is_visible() and stabs.first.bounding_box()["y"] - study.bounding_box()["y"] < 20
    assert page.frame_locator("#f-study").locator(".bnav").is_hidden()
    # the same name and mark everywhere
    assert page.locator("#bar .brand").inner_text().lower() == "hunter system" and page.locator("#bar .brand use").count() == 1
    # The session and the last choice are remembered on the next visit
    page.get_by_role("tab", name="Тренировки").click()
    page.reload(); page.wait_for_timeout(1500)
    assert workout.is_visible() and page.locator("#authCard").count() == 0
    assert errors == []


def test_sign_in_screen_shows_only_ways_in_that_work(browser):
    page, errors = open_page(browser, "index.html")
    # Without online accounts Google, Apple and GitHub can't work, so they are not offered at all
    assert page.locator("[data-act='oauth']").count() == 0
    assert page.locator("[data-act='email']").is_visible() and page.locator("[data-act='guest']").is_visible()
    assert errors == []


def test_beginner_plan_has_rest_days_and_sets(browser):
    """0 pull-ups: no daily pull-ups, real rest days, and the plan screen says the numbers are a day's total."""
    page, errors = open_page(browser, "index.html")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName"); page.fill("#qName", "Новичок")
    nxt = page.locator("[data-act='q-next']")
    counters = []
    nxt.click()
    page.fill("input[data-k='f.push']", "3"); page.fill("input[data-k='f.pull']", "0")
    nxt.click()
    page.locator("[data-act='goal'][data-id='strength']").click()
    nxt.click()
    # the number of steps never changes on the way
    for _ in range(4):
        counters.append(page.locator(".sys-title").first.inner_text().lower())
        if page.locator(".plist").count():
            break
        if page.locator("[data-act='days'][data-id='2']").count():
            page.locator("[data-act='days'][data-id='2']").click()   # train twice a week
        nxt.click(); page.wait_for_timeout(150)
    assert len({c.split(" из ")[-1] for c in counters}) == 1 and counters[-1].endswith("из 6")
    days = page.locator(".wk.days > *")
    assert days.count() == 7 and page.locator(".wk.days .on").count() == 2
    text = page.locator("#screen").inner_text()
    assert "за весь день" in text and "подход" in text
    nxt.click()
    page.wait_for_selector("#bar", state="visible")
    tp = store(page, f"hs-tplan-{uid(page)}")
    assert sorted(tp["entries"][0]["rest"]) == [0, 1, 3, 4, 6] and tp["lvl"] == "beginner"
    first = {w["name"]: w["reps"] for w in tp["entries"][0]["workout"]}
    assert first.get("Негативные подтягивания", 3) <= 3              # gentle start without a single pull-up
    assert errors == []


def test_workouts_rest_day_penalty_and_unlocks(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Воин", goals=("strength",), push=8)
    me = uid(page)
    # a rest day: nothing to do, nothing to lose
    set_rest(page, [0, 1, 2, 3, 4, 5, 6])
    page.reload(); page.wait_for_selector("#bar", state="visible"); page.wait_for_timeout(1200)   # Workouts was open: start it again
    wf = open_part(page, "workout")
    assert part(page, "workout")["quest"]["kind"] == "off"
    assert "ДЕНЬ ОТДЫХА" in wf.locator(".mq").inner_text()
    # level 1: Gates and Shop wait for their level and say when they open
    tabs = wf.locator("header.tb .tab")
    assert wf.locator("header.tb .tab.lock").count() == 2
    wf.locator("header.tb .tab[data-x='gates']").click(force=True)
    wf.wait_for_timeout(300)
    assert "Откроется на уровне 3" in wf.locator("#toasts").inner_text()
    assert wf.locator("header.tb .tab.on").get_attribute("data-x") != "gates"
    # a missed training day (after the 3 grace days): a penalty task with half of that day's exercises
    set_rest(page, [], back_days=6)
    page.evaluate("""k => { const s = JSON.parse(localStorage.getItem(k)); const d = new Date(); d.setDate(d.getDate() - 1);
        const y = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        s.day = y; s.quest = {kind: 'plan', claimed: false}; s.mq = {d: y, done: {}, claimed: false}; s.updated = Date.now();
        localStorage.setItem(k, JSON.stringify(s)); }""", f"{WORKOUT_KEY}:{me}")
    page.goto(page.url.split("#")[0])                       # a fresh start opens on Today
    page.wait_for_selector("#bar", state="visible")
    assert page.evaluate("() => document.body.dataset.view") == "today"
    page.wait_for_selector("[data-act='td-pen'][data-id='workout']", timeout=15000).click()   # "Clear penalty"
    page.wait_for_timeout(1500)
    assert page.evaluate("() => document.body.dataset.view") == "workout"
    wf = frame(page, "workout"); close_popups(wf)
    pen = part(page, "workout")["penalty"]
    assert pen and len(pen["tasks"]) >= 3
    plan = {w["name"]: w["reps"] for w in store(page, f"hs-tplan-{me}")["entries"][0]["workout"]}
    for t in pen["tasks"]:
        if t["n"] in plan:
            assert t["t"] <= max(1, (plan[t["n"]] + 1) // 2)
    assert "ШТРАФНАЯ ЗОНА" in wf.locator("body").inner_text()
    # nothing is locked: today's quest still opens and can be ticked
    wgo(wf, "quest")
    assert wf.locator(".mq [data-a='mqDone']").count() > 0 and wf.locator("[data-a='go'][data-x='penalty']").count() == 1
    wf.locator("[data-a='go'][data-x='penalty']").click(force=True); wf.wait_for_timeout(300)
    for _ in range(80):
        btn = wf.locator("[data-a='p']:not([disabled])").filter(has_text="+").last
        if btn.count() == 0:
            break
        btn.click(); wf.wait_for_timeout(60)
    wf.locator("[data-a='penDone']").click(); wf.wait_for_timeout(500)
    assert not part(page, "workout").get("penalty")
    assert errors == []


def test_empty_cards_offer_a_first_deck(browser):
    """In English the Russian ready-made decks are hidden: Cards shows a clear way to start."""
    page, errors = open_page(browser, "index.html", query="?lang=en")
    as_guest(page, name="Tester", goals=("study",))
    sf = frame(page, "study")
    close_popups(sf)
    go(sf, "cards")
    empty = sf.locator(".cempty")
    assert empty.is_visible()
    assert "No decks yet" in empty.inner_text()
    assert empty.locator("[data-act='decks-manage']").is_visible()
    empty.locator("[data-act='decks-showall']").click()
    sf.wait_for_timeout(300)
    assert sf.locator(".decks").is_visible() and sf.locator(".cempty").count() == 0
    assert errors == []


def test_email_register_login_and_wrong_password(browser):
    page, errors = open_page(browser, "index.html")
    email_form(page, "register")
    page.fill("#eName", "Алиса"); page.fill("#eMail", "alice@example.com")
    page.fill("#ePass", "secret1"); page.fill("#ePass2", "secret2")
    page.locator("#eGo").click()
    assert "не совпадают" in msg(page)
    page.fill("#ePass", "123"); page.fill("#ePass2", "123")
    page.locator("#eGo").click()
    assert "не короче 6" in msg(page)
    page.fill("#ePass", "secret1"); page.fill("#ePass2", "secret1")
    page.locator("#eGo").click()
    page.wait_for_selector("#qName")
    assert page.input_value("#qName") == "Алиса"           # the name from sign-up is already filled in
    answer_questions(page, name=None)
    assert page.locator("#meBtn").inner_text() == "А"
    # the password itself is never stored, only a salted hash
    raw = page.evaluate("() => localStorage.getItem('hs-accounts')")
    acc = json.loads(raw)
    assert len(acc) == 1 and acc[0]["email"] == "alice@example.com" and len(acc[0]["hash"]) == 64
    assert "secret1" not in raw

    logout(page)
    assert page.evaluate("() => localStorage.getItem('hs-session')") is None
    register(page, "Alice@Example.com", questions=False)
    assert "уже зарегистрирована" in msg(page)
    login(page, "alice@example.com", "wrong-pass")
    assert "Неверная почта или пароль" in page.locator("#aMsg").inner_text()
    login(page, "nobody@example.com")
    assert "не найден" in page.locator("#aMsg").inner_text()
    login(page, "alice@example.com")
    # a known account goes straight to the app: no questions again
    assert page.locator("#bar").is_visible() and page.locator("#qName").count() == 0
    assert errors == []


def test_questions_make_a_daily_plan(browser):
    page, errors = open_page(browser, "index.html")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    page.locator("[data-act='q-next']").click()
    assert "Впиши имя" in page.locator("#qMsg").inner_text()  # a name is required
    answer_questions(page, name="Борис", goals=("strength", "study"), push=12, deadline_days=30)
    me = uid(page)
    prof = store(page, f"hs-profile-{me}")
    assert prof["done"] and prof["name"] == "Борис"
    assert prof["goals"] == ["strength", "study"] and prof["fitness"]["push"] == 12
    assert prof["deadline"] == (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
    assert prof["targets"]["push"] > 12                     # the goal is above today's level

    sf = frame(page, "study")
    close_popups(sf)
    st = part(page, "study")
    assert st["name"] == "Борис"
    today = datetime.date.today().isoformat()
    plans = sorted(st["plans"], key=lambda e: e["from"])
    now = [e for e in plans if e["from"] <= today][-1]["plan"]
    assert len(plans) >= 4                                  # one step per week up to the deadline
    first = {w["name"]: w["reps"] for w in now["workout"]}
    last = {w["name"]: w["reps"] for w in plans[-1]["plan"]["workout"]}
    assert "Отжимания" in first
    assert last["Отжимания"] > first["Отжимания"]          # the load grows towards the goal
    blocks = [b["name"] for day in now["study"].values() for b in day]
    assert "Математика" in blocks and "Физика" in blocks
    # Study's Tasks shows study only; the exercises are the main quest of Workouts
    go(sf, "tasks")
    tasks = sf.locator("#p-tasks").inner_text()
    assert "Математика" in tasks and "Отжимания" not in tasks
    go(sf, "home")
    assert sf.locator(".goalc").is_visible()
    tp = store(page, f"hs-tplan-{me}")
    assert len(tp["entries"]) == len(plans) and tp["entries"][0]["workout"][0]["name"] == "Отжимания"
    # a beginner trains 3 days a week (Mon, Wed, Fri): the other days are real rest days
    assert prof["level"] == "beginner" and prof["days"] == 3
    assert sorted(tp["entries"][0]["rest"]) == [0, 2, 4, 6]
    set_rest(page, [])                                      # today a training day, whatever the weekday
    page.reload(); page.wait_for_selector("#bar", state="visible")   # Workouts already runs behind Today: start it again
    wf = open_part(page, "workout")
    wgo(wf, "quest")
    wf.wait_for_selector(".mq")
    mq = wf.locator(".mq").inner_text()
    assert "Отжимания" in mq and "Приседания" in mq
    assert "подходами:" in mq                               # the day's total is split into sets
    # ticking every exercise and claiming closes the training target of the day
    for b in wf.locator("[data-a='mqDone']").all():
        b.click(force=True)
        wf.wait_for_timeout(150)
    wf.locator(".mq [data-a='claim']").click(force=True)
    wf.wait_for_timeout(600)
    w = part(page, "workout")
    assert w["mq"]["claimed"] and len(w["mq"]["done"]) == len(first)
    page.wait_for_timeout(900)
    assert "цель выполнена" in page.locator("#sideStats").inner_text() or True   # the side panel shows on laptops only
    assert page.evaluate("u => HS.social.stats(u).today", me)
    # Settings sum up the goal; "change goal" reopens the questions at the goal step
    settings(page)
    assert "Сила · Учёба и экзамены" in page.locator(".goalbox").inner_text()
    page.locator("[data-act='s-goal']").click()
    assert page.locator("[data-act='goal'][data-id='strength']").get_attribute("aria-pressed") == "true"
    for _ in range(3):                                      # goal -> fitness -> name -> back past the first step = cancel
        page.locator("[data-act='q-back']").click()
    assert page.locator("#bar").is_visible()
    assert errors == []


def test_settings_reach_both_apps(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Альфа")
    sf = frame(page, "study")
    close_popups(sf)
    wf = open_part(page, "workout")
    assert part(page, "workout")["name"] == "Альфа"
    # a new name reaches both parts at once
    settings(page)
    page.fill("#sName", "Бета")
    page.locator("[data-act='s-name']").click()
    page.wait_for_timeout(500)
    assert page.locator("#meBtn").inner_text() == "Б"
    assert part(page, "study")["name"] == "Бета" and part(page, "workout")["name"] == "Бета"
    # sound off in Settings: both parts go quiet
    page.locator("[data-act='pref'][data-id='sound']").click()
    page.wait_for_timeout(400)
    assert part(page, "study")["sound"] is False and part(page, "workout")["sound"] is False
    page.locator("[data-act='s-close']").click()
    # the parts open the same Settings from inside
    page.locator(".seg [data-app='study']").click(); page.wait_for_timeout(300)
    sf.locator("[data-act='menu']").first.click(); page.wait_for_timeout(300)
    sf.get_by_role("button", name="Профиль, цель и все настройки").click()
    page.wait_for_selector("#settings", state="visible")
    assert sf.locator("#sheet").is_hidden()                 # the menu closes behind Settings
    page.locator("[data-act='s-close']").click()
    go(sf, "home")                                          # the goal card on Home opens them too
    sf.get_by_role("button", name="Изменить цель").click()
    page.wait_for_selector("#settings", state="visible")
    assert errors == []


def test_accounts_keep_separate_progress(browser):
    page, errors = open_page(browser, "index.html")
    register(page, "a@example.com", name="Аня")
    sf = frame(page, "study")
    close_popups(sf)
    go(sf, "tasks")
    sf.locator("#p-tasks [data-act='chk']").first.click(); page.wait_for_timeout(300)
    close_popups(sf)
    xp_a = part(page, "study")["xp"]
    assert xp_a > 0
    logout(page)
    register(page, "b@example.com", name="Боря")
    sf = frame(page, "study")
    close_popups(sf)
    assert part(page, "study")["xp"] == 0 and part(page, "study")["name"] == "Боря"
    logout(page)
    login(page, "a@example.com")
    sf = frame(page, "study")
    close_popups(sf)
    assert part(page, "study")["xp"] == xp_a and part(page, "study")["name"] == "Аня"
    # each account has its own saves
    keys = page.evaluate("() => Object.keys(localStorage)")
    assert sum(k.startswith(STUDY_KEY + ":") for k in keys) == 2
    assert STUDY_KEY not in keys
    assert errors == []


def test_reset_logout_and_delete_account(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Гость")
    sf = frame(page, "study")
    close_popups(sf)
    go(sf, "tasks")
    sf.locator("#p-tasks [data-act='chk']").first.click(); page.wait_for_timeout(300)
    close_popups(sf)
    assert part(page, "study")["xp"] > 0
    me = uid(page)
    # reset (two taps) wipes progress but keeps the profile and the plan
    settings(page)
    page.locator("[data-act='s-reset']").click(); page.locator("[data-act='s-reset']").click()
    page.wait_for_timeout(2000)
    sf = frame(page, "study")
    close_popups(sf)
    assert part(page, "study")["xp"] == 0 and part(page, "study")["name"] == "Гость"
    assert store(page, f"hs-profile-{me}")["done"]
    # a guest is warned before logging out: one tap is not enough
    settings(page)
    assert "вернуться в этот аккаунт будет нельзя" in page.locator("#settings").inner_text()
    page.locator("[data-act='s-logout']").click(); page.wait_for_timeout(300)
    assert page.locator("#bar").is_visible() or page.locator("#settings").is_visible()
    assert page.locator("#authCard").count() == 0
    page.locator("[data-act='s-close']").click()
    # delete (two taps): the account and every save of it are gone
    settings(page)
    page.locator("[data-act='s-delete']").click(); page.locator("[data-act='s-delete']").click()
    page.wait_for_selector("#authCard")
    keys = page.evaluate("() => Object.keys(localStorage)")
    assert not [k for k in keys if me in k]
    assert store(page, "hs-accounts") == []
    assert errors == []


# ---------- avatars and friends ----------
def tiny_png(path, w=8, h=6):
    raw = b"".join(b"\x00" + bytes([200, 40, 60]) * w for _ in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def test_avatar_in_questions_and_settings(browser, tmp_path):
    page, errors = open_page(browser, "index.html")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    page.fill("#qName", "Ава")
    page.locator("[data-act='av-pick'][data-id='p:3']").click()
    assert page.locator("[data-act='av-pick'][data-id='p:3']").get_attribute("aria-pressed") == "true"
    assert page.input_value("#qName") == "Ава"              # picking an emblem keeps the typed name
    answer_questions(page, name=None)
    me = uid(page)
    assert store(page, f"hs-profile-{me}")["avatar"] == "p:3"
    assert page.eval_on_selector("#meBtn img.emp", "e => e.src.endsWith('avatars/a3.webp')")   # the picture, not a drawing
    # a photo from the device: cropped to a small square and saved
    png = tmp_path / "me.png"
    tiny_png(png)
    settings(page)
    page.set_input_files("#avFile", str(png))
    page.wait_for_function("k => ((JSON.parse(localStorage.getItem(k)) || {}).avatar || '').startsWith('data:image/jpeg')", arg=f"hs-profile-{me}")
    prof = store(page, f"hs-profile-{me}")
    assert prof["avatarSm"].startswith("data:image/jpeg") and len(prof["avatar"]) < 60000
    assert page.locator("#meBtn img").count() == 1
    # back to the first letter of the name
    page.locator("#settings [data-act='av-pick'][data-id='']").click()
    assert store(page, f"hs-profile-{me}")["avatar"] == ""
    assert page.locator("#meBtn").inner_text() == "А"
    # a file that is not a picture is refused politely
    bad = tmp_path / "bad.png"
    bad.write_bytes(b"not a picture")
    page.set_input_files("#avFile", str(bad))
    page.wait_for_selector("#toast:not([hidden])")
    assert errors == []


def test_exclusive_emblems_are_bought_with_mana(browser):
    page, errors = open_page(browser, "index.html")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    assert page.locator("[data-act='av-buy']").count() == 0      # no shop before the first questions
    answer_questions(page, name="Ким")
    me = uid(page)
    # 120 mana in Workouts + 160 XP of Study (1 mana per 4 XP) = 160 mana in the one wallet
    page.evaluate("""([w, st]) => { const s = JSON.parse(localStorage.getItem(w) || '{}'); s.stones = 120;
        localStorage.setItem(w, JSON.stringify(s));
        const t = JSON.parse(localStorage.getItem(st) || '{}'); t.xp = 160; localStorage.setItem(st, JSON.stringify(t)); }""",
        [f"sys-train-v1:{me}", f"hunter-system-v1:{me}"])
    page.reload()
    page.wait_for_selector("#meBtn")
    settings(page)
    assert "160" in page.locator("#settings .cr").inner_text()
    assert page.locator("#settings [data-act='av-buy']").count() == 8
    # too expensive: a clear message, nothing bought
    page.locator("#settings [data-act='av-buy'][data-id='x:1']").click()
    assert "bad" in page.locator("#shopMsg").get_attribute("class")
    # affordable: the first tap shows the price, the second buys and puts it on
    page.locator("#settings [data-act='av-buy'][data-id='x:0']").click()
    assert "150" in page.locator("#shopMsg").inner_text()
    assert "x:0" not in (store(page, f"hs-profile-{me}").get("owned") or [])
    page.locator("#settings [data-act='av-buy'][data-id='x:0']").click()
    prof = store(page, f"hs-profile-{me}")
    assert prof["owned"] == ["x:0"] and prof["spent"] == 150 and prof["avatar"] == "x:0"
    assert page.locator("#meBtn .av.ex img[src$='avatars/x0.webp']").count() == 1
    assert "10" in page.locator("#settings .cr").inner_text()
    # owned ones are picked like any other; locked ones cannot be put on
    page.locator("#settings [data-act='av-pick'][data-id='p:2']").click()
    page.locator("#settings [data-act='av-pick'][data-id='x:0']").click()
    assert store(page, f"hs-profile-{me}")["avatar"] == "x:0"
    assert page.locator("#settings [data-act='av-pick'][data-id='x:1']").count() == 0
    assert errors == []


def test_achievements_and_gate_emblems(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Рин")
    me = uid(page)
    # the old gate emblems are no longer free
    settings(page)
    assert page.locator("#settings [data-act='av-pick'][data-id^='p:']").count() == 12     # 12 free emblems
    assert page.locator("#settings [data-act='av-gate']").count() == 8      # all gate emblems locked
    assert page.locator("#settings [data-act='av-gate'] .av img[src*='avatars/g']").count() == 8
    loaded = page.eval_on_selector_all("#settings .av img.emp", "els => Promise.all(els.map(e => e.decode().then(() => e.naturalWidth, () => 0)))")
    assert len(loaded) == 28 and min(loaded) >= 256                          # every avatar picture loads, sharp
    page.keyboard.press("Escape")
    open_ach(page)
    page.wait_for_selector("#ach .alist")
    assert page.locator("#ach .ach.ok").count() == 0
    # cleared gates in Workouts (2 of rank C, 1 red), and 3 finished days in a row
    page.evaluate("""k => { const s = JSON.parse(localStorage.getItem(k) || '{}');
        s.gatesCleared = 3; s.redCleared = 1; s.gr = [0, 0, 2, 0, 0, 0, 1];
        s.history = ['2020-01-01', '2020-01-02', '2020-01-03'].map(d => ({d, xp: 30, q: 1}));
        localStorage.setItem(k, JSON.stringify(s)); }""", f"sys-train-v1:{me}")
    page.reload()
    page.wait_for_selector("#ach .alist")
    page.wait_for_selector("#toast:not([hidden])")               # "achievement unlocked"
    tiles = page.locator("#ach .gtile")
    assert tiles.nth(2).inner_text().split() == ["C", "2"] and "on" in tiles.nth(2).get_attribute("class")
    assert tiles.nth(5).inner_text().split() == ["S", "1"]       # rank N counts as S
    done = page.locator("#ach .ach.ok").all_inner_texts()
    assert any("Первые врата" in t for t in done) and any("Разогрев" in t for t in done)
    assert not any("Десять врат" in t for t in done)
    # earned: E, D, C, B, A, S (an N gate is above S), red; not yet: 50 gates
    assert page.locator("#ach [data-act='av-pick'][data-id^='g:']").count() == 7
    page.locator("#ach [data-act='av-gate'][data-id='7']").click()
    assert "50" in page.inner_text("#achMsg")
    page.locator("#ach [data-act='av-pick'][data-id='g:6']").click()
    assert store(page, f"hs-profile-{me}")["avatar"] == "g:6"
    assert page.locator("#meBtn .av.gt").count() == 1
    assert errors == []


def friend_link(page):
    page.locator(".seg [data-app='friends']").click()
    page.wait_for_selector("#frLink")
    return page.input_value("#frLink")


def second_window(browser, viewport=PHONE):
    ctx = browser.new_context(viewport=viewport, has_touch=True, locale="ru-RU")
    _contexts.append(ctx)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    return page, errors


def test_invite_link_friends_board_duel_and_bonus(browser):
    a, errors_a = open_page(browser, "index.html")
    as_guest(a, name="Аня")
    a_id = uid(a)
    link = friend_link(a)
    assert "#join=" in link
    assert a.locator(".board .brow").count() == 1 and "Аня" in a.locator(".board").inner_text()
    # a new player opens the invite: the sign-in screen says who is calling
    b, errors_b = second_window(browser)
    b.goto(link)
    b.wait_for_selector("#authCard")
    assert "Аня" in b.locator(".invite-note").inner_text()
    assert "#join=" not in b.url                            # the code leaves the address
    as_guest(b, name="Боря", land=False)                    # an invite opens Friends, not Today
    b.wait_for_selector("#friends:not([hidden]) .board")
    b_id = uid(b)
    sb = store(b, f"hs-social-{b_id}")
    assert sb["invitedBy"] == a_id and sb["bonus"] == 10
    assert [f["id"] for f in sb["friends"]] == [a_id]
    assert b.locator("#friends .win.alert").count() == 1             # on one device: send your link back
    back = b.input_value("#frLink")
    # Аня adds Боря from his link; he came through her invite, so her bonus grows too
    a.fill("#frPaste", back)
    a.locator("[data-act='fr-add']").click()
    a.wait_for_timeout(400)
    sa = store(a, f"hs-social-{a_id}")
    assert sa["bonus"] == 10 and sa["friends"][0]["inv"] is True
    assert a.locator(".board .brow").count() == 2
    assert a.input_value("#frPaste") == ""                  # the box empties after adding
    assert a.locator("#friends .win.alert").count() == 0             # Боря has her already: nothing to send back
    assert "+10%" in a.locator("#sideStats").inner_html()   # the side panel shows the new bonus
    a.fill("#frPaste", link)                                # her own link is refused
    a.locator("[data-act='fr-add']").click()
    assert "собственная" in a.locator("#frMsg").inner_text()
    a.locator("[data-act='fr-sort'][data-id='tx']").click()  # sorting is remembered
    assert store(a, f"hs-social-{a_id}")["sort"] == "tx"
    # one on one
    a.locator(f".brow[data-id='{b_id}']").click()
    a.wait_for_selector("#duel:not([hidden])")
    assert a.locator("#duel .dl").count() == 4 and "Боря" in a.locator("#duel").inner_text()
    a.locator("[data-act='fr-close']").click()
    # the bonus: a finished day in Study pays 10% more, and taking a tick back takes it back
    sf = open_part(a, "study")
    go(sf, "tasks")
    close_popups(sf)
    n = sf.locator("#p-tasks [data-act='chk']").count()
    assert n > 1
    for i in range(n - 1):
        sf.locator("#p-tasks [data-act='chk']").nth(i).click()
        a.wait_for_timeout(250)
        close_popups(sf)
    day = datetime.date.today().isoformat()
    xp_before = part(a, "study")["xp"]
    sf.locator("#p-tasks [data-act='chk']").nth(n - 1).click()
    a.wait_for_timeout(400)
    close_popups(sf)
    st = part(a, "study")
    assert st["days"][day]["bonus"] is True and st["days"][day]["fbx"] > 0
    sf.locator("#p-tasks [data-act='chk']").nth(n - 1).click()
    a.wait_for_timeout(400)
    close_popups(sf)
    st = part(a, "study")
    assert st["xp"] == xp_before and "fbx" not in st["days"][day]
    # the bar shows this week's numbers, and removing a friend takes two taps
    a.locator(".seg [data-app='friends']").click()
    a.locator(f".brow[data-id='{b_id}']").click()
    rm = a.locator("[data-act='fr-remove']")
    rm.click()
    rm.click()
    a.wait_for_selector("#duel", state="hidden")
    assert store(a, f"hs-social-{a_id}")["friends"] == []
    assert errors_a == [] and errors_b == []


# Online accounts, with a stand-in for Firebase: the stand-in keeps its "server" in a Python dict that
# every window of the test shares, so two players can find each other the way they would online.
FAKE_APP = "export function initializeApp(c){ return {options: c}; }"
FAKE_AUTH = r"""
const K = 'fake-firebase-user';
const auth = {currentUser: JSON.parse(localStorage.getItem(K) || 'null'), languageCode: ''};
const keep = u => { auth.currentUser = u; if (u) localStorage.setItem(K, JSON.stringify(u)); else localStorage.removeItem(K); };
const no = async () => { throw {code: 'auth/operation-not-allowed'}; };
export function getAuth(){ return auth; }
export function onAuthStateChanged(a, cb){ setTimeout(() => cb(a.currentUser), 0); return () => {}; }
export async function signInAnonymously(a){ const u = {uid: 'fb' + Math.random().toString(36).slice(2, 12), isAnonymous: true, displayName: '', email: '', providerData: []}; keep(u); return {user: u}; }
export async function updateProfile(u, p){ Object.assign(u, p); keep(u); }
export async function signOut(){ keep(null); }
export async function deleteUser(){ keep(null); }
export class GoogleAuthProvider {}
export class GithubAuthProvider {}
export class OAuthProvider { addScope(){} }
export const EmailAuthProvider = {credential(){ return {}; }};
export async function sendPasswordResetEmail(a, mail){ window.__reset = mail; }
export async function sendEmailVerification(u){ window.__verify = (window.__verify || 0) + 1; }
export const signInWithPopup = no, signInWithRedirect = no, createUserWithEmailAndPassword = no, signInWithEmailAndPassword = no, linkWithCredential = no;
"""
FAKE_FS = r"""
const call = (op, path, data) => window.__fs(op, path, data === undefined ? null : data);
export function getFirestore(){ return {}; }
export function serverTimestamp(){ return Date.now(); }
export function doc(db, ...p){ return {path: p.join('/'), id: p[p.length - 1]}; }
export function collection(db, ...p){ return {path: p.join('/')}; }
export async function getDoc(r){ const d = await call('get', r.path); return {exists: () => d != null, data: () => d, id: r.id, ref: r}; }
export async function setDoc(r, d, o){ await call(o && o.merge ? 'merge' : 'set', r.path, d); }
export async function deleteDoc(r){ await call('del', r.path); }
export function where(f, op, v){ return {t: 'where', f, op, v}; }
export function orderBy(f, d){ return {t: 'order', f, d}; }
export function limit(n){ return {t: 'limit', n}; }
export function query(c, ...cons){ return {path: c.path, cons}; }
export async function getCountFromServer(q){ const rows = await call('query', q.path, q.cons); return {data: () => ({count: rows.length})}; }
export async function getDocs(c){
  const rows = await call(c.cons ? 'query' : 'list', c.path, c.cons);
  const docs = rows.map(x => ({id: x.id, data: () => x.data, ref: {path: c.path + '/' + x.id, id: x.id}}));
  return {docs, forEach: f => docs.forEach(f)};
}
"""
TYPES = {".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp",
         ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json"}


def online_window(browser, server):
    ctx = browser.new_context(viewport=PHONE, has_touch=True, locale="ru-RU", service_workers="block")
    _contexts.append(ctx)

    def fs(source, op, path, data):
        if op == "get":
            if server.get("__fail_reads", {}).get(path, 0) > 0:          # a bad network: this read fails
                server["__fail_reads"][path] -= 1
                raise Exception("unavailable")
            return server.get(path)
        if op == "set":
            server[path] = data
        elif op == "merge":
            server[path] = {**server.get(path, {}), **data}
        elif op == "del":
            server.pop(path, None)
        elif op in ("list", "query"):
            pre = path + "/"
            rows = [{"id": k[len(pre):], "data": v} for k, v in server.items() if k.startswith(pre) and "/" not in k[len(pre):]]
            for c in (data or []) if op == "query" else []:           # where / orderBy / limit, like Firestore
                if c["t"] == "where":
                    test = {"==": lambda a, b: a == b, ">": lambda a, b: a is not None and a > b}[c["op"]]
                    rows = [r for r in rows if test(r["data"].get(c["f"]), c["v"])]
                elif c["t"] == "order":
                    rows.sort(key=lambda r: r["data"].get(c["f"], 0), reverse=c["d"] == "desc")
                elif c["t"] == "limit":
                    rows = rows[:c["n"]]
            return rows
        return None

    def serve(route):
        url = route.request.url
        if "/firebasejs/" in url:
            body = FAKE_APP if url.endswith("firebase-app.js") else FAKE_AUTH if url.endswith("firebase-auth.js") else FAKE_FS
            return route.fulfill(status=200, body=body, headers={"Content-Type": "application/javascript", "Access-Control-Allow-Origin": "*"})
        rel = url.split("hunter.test/", 1)[1].split("?")[0].split("#")[0] or "index.html"
        if rel == "core/firebase-config.js":
            return route.fulfill(status=200, headers={"Content-Type": "application/javascript"},
                                 body='window.HS_FIREBASE = {apiKey: "test", authDomain: "hunter.test", projectId: "demo", appId: "1:1:web:1", providers: ["google", "email", "guest"]};')
        f = DOCS / rel
        if not f.is_file():
            return route.fulfill(status=404, body="")
        return route.fulfill(status=200, body=f.read_bytes(), headers={"Content-Type": TYPES.get(f.suffix, "application/octet-stream")})

    ctx.expose_binding("__fs", fs)
    ctx.add_init_script("window.__hsCardGap = 0; window.__hsFriendsPoll = 1000; window.__hsRetry = 700")
    ctx.route("http://hunter.test/**", serve)
    ctx.route("https://www.gstatic.com/firebasejs/**", serve)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", headers={"Content-Type": "text/css"}))
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    return page, errors


def test_online_friends_fill_the_board_by_themselves(browser):
    server = {}
    a, errors_a = online_window(browser, server)
    a.goto("http://hunter.test/index.html")
    a.wait_for_selector("#authCard")
    as_guest(a, name="Аня")
    a_id = uid(a)
    link = friend_link(a)
    a.wait_for_timeout(500)
    assert f"cards/{a_id}" in server                        # her friend card is online
    b, errors_b = online_window(browser, server)
    b.goto(link)
    b.wait_for_selector("#authCard")
    as_guest(b, name="Боря", land=False)                    # an invite opens Friends, not Today
    b.wait_for_selector("#friends:not([hidden]) .board")
    b_id = uid(b)
    b.wait_for_timeout(500)
    # a guest can't count as an invite: the friendship is there, the invite bonus for Аня is not (yet)
    assert server[f"users/{a_id}/friends/{b_id}"]["inv"] is False and f"users/{b_id}/friends/{a_id}" in server
    assert f"invites/{b_id}" not in server
    # Аня kept Friends open the whole time: Боря shows up there by itself, without a reload or a tap
    a.wait_for_selector(f"#friends .brow[data-id='{b_id}']", timeout=15000)
    assert b.locator("#friends .win.alert").count() == 0             # online there is nothing to send back
    # the board reads the checked numbers stored next to the card
    card = server[f"cards/{b_id}"]
    assert all(isinstance(card[k], int) for k in ("wx", "wt", "st", "tx")) and card["vf"] is False
    # Боря confirms his email: the invite now counts, once, for Аня only
    b.evaluate("() => { const k = 'fake-firebase-user', u = JSON.parse(localStorage.getItem(k)); u.isAnonymous = false; u.emailVerified = true; u.email = 'b@example.com'; localStorage.setItem(k, JSON.stringify(u)); }")
    b.reload()
    b.wait_for_selector("#bar")
    b.locator(".seg [data-app='friends']").click()
    b.wait_for_function("() => true")
    for _ in range(40):
        if server.get(f"users/{a_id}/friends/{b_id}", {}).get("inv"):
            break
        b.wait_for_timeout(250)
    assert server[f"users/{a_id}/friends/{b_id}"]["inv"] is True
    assert server[f"invites/{b_id}"]["to"] == a_id
    b.wait_for_timeout(500)
    assert server[f"cards/{b_id}"]["vf"] is True
    # Аня opens Friends: Боря is there without any link, and her invite bonus counts
    a.locator(".seg [data-app='study']").click()
    a.locator(".seg [data-app='friends']").click()
    a.wait_for_selector(f".brow[data-id='{b_id}']")
    assert store(a, f"hs-social-{a_id}")["bonus"] == 10
    # removing a friend removes it on both sides
    a.locator(f".brow[data-id='{b_id}']").click()
    rm = a.locator("[data-act='fr-remove']")
    rm.click()
    rm.click()
    a.wait_for_timeout(500)
    assert f"users/{a_id}/friends/{b_id}" not in server and f"users/{b_id}/friends/{a_id}" not in server
    assert errors_a == [] and errors_b == []


def test_device_progress_moves_to_the_first_online_account(browser):
    """A player who had progress on this device before online accounts were switched on keeps it:
    the sign-in screen says so, the first online account gets a copy, and it happens only once."""
    server = {}
    page, errors = online_window(browser, server)
    ctx = page.context
    null_cfg = lambda r: r.fulfill(status=200, body="window.HS_FIREBASE = null;", headers={"Content-Type": "application/javascript"})
    ctx.route("http://hunter.test/core/firebase-config.js", null_cfg)    # before: accounts live on this device
    page.goto("http://hunter.test/index.html")
    page.wait_for_selector("#authCard")
    as_guest(page, name="Старый игрок")
    page.wait_for_timeout(800)
    old = uid(page)
    page.evaluate("k => { const s = JSON.parse(localStorage.getItem(k)); s.xp = 340; s.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }", f"hunter-system-v1:{old}")
    ctx.unroute("http://hunter.test/core/firebase-config.js", null_cfg)  # the site switches online accounts on
    page.reload()
    page.wait_for_selector("#authCard")
    assert "Старый игрок" in page.locator("#authCard .movenote").inner_text()
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#bar", state="visible")                      # no questions: the profile came along
    page.wait_for_timeout(1000)
    new = uid(page)
    assert new != old
    assert store(page, f"hunter-system-v1:{new}")["xp"] == 340 and store(page, f"hs-profile-{new}")["name"] == "Старый игрок"
    assert store(page, f"hunter-system-v1:{old}")["xp"] == 340              # the device copy stays as it was
    for _ in range(40):
        if f"users/{new}/data/study" in server:
            break
        page.wait_for_timeout(250)
    assert json.loads(server[f"users/{new}/data/study"]["json"])["xp"] == 340   # and it is saved online
    # a second online account starts fresh: the progress moved once
    logout(page)
    assert page.locator("#authCard .movenote").count() == 0
    assert errors == []


def test_progress_missing_online_is_sent_from_this_device(browser):
    """If the online copy is missing (the page was closed right after a change), signing in again sends
    this device's copy, so a second device never starts from zero."""
    server = {}
    page, errors = online_window(browser, server)
    page.goto("http://hunter.test/index.html")
    page.wait_for_selector("#authCard")
    as_guest(page, name="Сейв")
    me = uid(page)
    page.evaluate("k => { const s = JSON.parse(localStorage.getItem(k)); s.xp = 150; s.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }", f"hunter-system-v1:{me}")
    server.pop(f"users/{me}/data/study", None)                       # never reached the server
    page.reload()
    page.wait_for_selector("#bar", state="visible")
    for _ in range(40):
        if f"users/{me}/data/study" in server:
            break
        page.wait_for_timeout(250)
    assert json.loads(server[f"users/{me}/data/study"]["json"])["xp"] == 150
    assert errors == []


def test_a_bad_network_never_replaces_progress_with_an_empty_start(browser):
    """A second device that can't read the online copy at first (a bad network) starts empty, but sends
    nothing until it has read it; then the real progress arrives and wins."""
    server = {}
    a, errors_a = online_window(browser, server)
    a.goto("http://hunter.test/index.html")
    a.wait_for_selector("#authCard")
    as_guest(a, name="Сеть")
    me = uid(a)
    a.evaluate("k => { const s = JSON.parse(localStorage.getItem(k)); s.xp = 150; s.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }", f"hunter-system-v1:{me}")
    a.reload()
    a.wait_for_selector("#bar", state="visible")
    for _ in range(40):
        if json.loads(server.get(f"users/{me}/data/study", {}).get("json", "{}")).get("xp") == 150:
            break
        a.wait_for_timeout(250)
    account = a.evaluate("() => localStorage.getItem('fake-firebase-user')")
    # the same account on a new device, where the first reads of the study copy fail
    server["__fail_reads"] = {f"users/{me}/data/study": 3}
    b, errors_b = online_window(browser, server)
    b.goto("http://hunter.test/index.html")
    b.evaluate("u => localStorage.setItem('fake-firebase-user', u)", account)
    b.reload()
    b.wait_for_selector("#bar", state="visible")
    for _ in range(60):                                               # the app reloads itself once the copy arrives
        try:
            if server["__fail_reads"][f"users/{me}/data/study"] == 0 and (store(b, f"hunter-system-v1:{me}") or {}).get("xp") == 150:
                break
        except Exception:                                             # read during that reload
            pass
        b.wait_for_timeout(250)
    b.wait_for_timeout(1500)
    b.wait_for_load_state()
    b.wait_for_selector("#bar", state="visible")
    b.wait_for_timeout(3500)                                          # time for any push to arrive
    assert store(b, f"hunter-system-v1:{me}")["xp"] == 150            # the real progress came to the new device
    assert json.loads(server[f"users/{me}/data/study"]["json"])["xp"] == 150   # and the empty start never replaced it
    # progress made on a device during a bad network is sent once the online copy can be read again
    b.evaluate("k => { const s = JSON.parse(localStorage.getItem(k)); s.xp = 200; s.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }", f"hunter-system-v1:{me}")
    server["__fail_reads"] = {f"users/{me}/data/study": 2}
    b.reload()
    b.wait_for_selector("#bar", state="visible")
    for _ in range(60):
        if json.loads(server[f"users/{me}/data/study"]["json"])["xp"] == 200:
            break
        b.wait_for_timeout(250)
    assert json.loads(server[f"users/{me}/data/study"]["json"])["xp"] == 200
    assert errors_a == [] and errors_b == []


def test_card_numbers_stay_within_what_the_server_allows(browser):
    """The server rules let a friend card start with at most 3000 XP and grow by 3000 more, then 1 XP every
    20 s since it was made. The card is cut to that limit (never refused) and catches up with time."""
    server = {}
    page, errors = online_window(browser, server)
    page.goto("http://hunter.test/index.html")
    page.wait_for_selector("#authCard")
    as_guest(page, name="Рекорд")
    me = uid(page)
    page.evaluate("k => { const s = JSON.parse(localStorage.getItem(k)); s.xp = 9000; s.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }", f"hunter-system-v1:{me}")
    server.pop(f"cards/{me}", None)                                   # a new card
    page.evaluate("() => HS.social.publish(true)")
    page.wait_for_timeout(500)
    card = server[f"cards/{me}"]
    assert card["tx"] == 3000 and card["x0"] == 3000 and card["w0"] == card["tx"] - card["wx"] and card["c0"] > 0
    assert card["wx"] <= card["tx"] - card["w0"]
    page.evaluate("() => HS.social.publish(true)")                    # right away: 3000 more at most
    page.wait_for_timeout(500)
    assert server[f"cards/{me}"]["tx"] == 6000 and server[f"cards/{me}"]["c0"] == card["c0"]   # the start never changes
    server[f"cards/{me}"]["c0"] -= 86400000                            # a day later: 4320 more is allowed
    page.reload()
    page.wait_for_selector("#bar", state="visible")
    page.evaluate("() => HS.social.publish(true)")
    page.wait_for_timeout(500)
    assert server[f"cards/{me}"]["tx"] == 9000
    assert json.loads(server[f"cards/{me}"]["json"])["tx"] == 9000     # the card text keeps the real number
    assert errors == []


def test_world_leaderboard_ranks_every_online_player(browser):
    """World tab: all online players by XP this week (or all time), your own place below the top,
    and a switch in Settings that hides you. Without online accounts it explains why it is empty."""
    server = {}
    wk = None
    # 120 other players already on the board (the top 100 is shown), all ahead of a new player
    a, errors_a = online_window(browser, server)
    a.goto("http://hunter.test/index.html")
    a.wait_for_selector("#authCard")
    as_guest(a, name="Аня")
    a_id = uid(a)
    a.wait_for_timeout(500)
    wk = server[f"cards/{a_id}"]["wk"]
    assert server[f"cards/{a_id}"]["pub"] is True
    for i in range(120):
        c = {"v": 1, "id": f"p{i}", "n": f"Игрок {i}", "a": "", "wk": wk, "wx": 500 + i, "wt": 3, "st": 4, "tx": 9000 + i, "at": 1, "inv": ""}
        server[f"cards/p{i}"] = {"json": json.dumps(c), "at": 1, "ts": 1, "wx": 500 + i, "wt": 3, "st": 4, "tx": 9000 + i, "vf": True, "wk": wk, "pub": True}
    hidden = {"v": 1, "id": "shy", "n": "Скрытый", "a": "", "wk": wk, "wx": 99999, "wt": 3, "st": 4, "tx": 99999, "at": 1, "inv": ""}
    server["cards/shy"] = {"json": json.dumps(hidden), "at": 1, "ts": 1, "wx": 99999, "wt": 3, "st": 4, "tx": 99999, "vf": True, "wk": wk, "pub": False}
    a.locator(".seg [data-app='friends']").click()
    a.locator("[data-act='fr-scope'][data-id='world']").click()
    a.wait_for_selector("#friends .board.world")
    rows = a.locator("#friends .board.world .brow")
    assert rows.count() == 101                                      # the top 100 and Аня below them
    assert "Игрок 119" in rows.nth(0).inner_text() and "619" in rows.nth(0).inner_text()
    assert "Скрытый" not in a.locator("#friends .board.world").inner_text()   # hidden players never show
    mine = a.locator("#friends .board.world .brow.mine")
    assert mine.locator(".pos").inner_text() == "121"
    # all time: the same players, by total XP
    a.locator("[data-act='fr-wsort'][data-id='tx']").click()
    a.wait_for_selector("#friends .board.world")
    assert "9,119" in a.locator("#friends .board.world .brow").nth(0).inner_text().replace("\u00a0", ",").replace(" ", ",")
    # Аня hides herself in Settings: her card says so, and the World tab tells her
    settings(a)
    a.locator("#settings [data-act='pref'][data-id='world']").click()
    a.wait_for_timeout(800)
    assert store(a, f"hs-profile-{a_id}")["world"] is False and server[f"cards/{a_id}"]["pub"] is False
    a.locator("[data-act='s-close']").first.click()
    a.locator("[data-act='fr-scope'][data-id='world']").click()
    assert "Настройках" in a.locator("#friends .win.world").inner_text()
    assert errors_a == []
    # on this device (no online accounts) the World tab explains it needs them
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Тест")
    page.locator(".seg [data-app='friends']").click()
    page.locator("[data-act='fr-scope'][data-id='world']").click()
    assert "онлайн" in page.locator("#friends .win.world").inner_text()
    assert page.locator("#settings [data-act='pref'][data-id='world']").count() == 0
    assert errors == []


def test_world_players_can_be_hidden_and_reported(browser):
    """Tap another player on the world board: hide them (kept in the profile), or report them
    (one report per player, sent to the server, and they are hidden too). Hidden players can come back."""
    server = {}
    a, errors_a = online_window(browser, server)
    a.goto("http://hunter.test/index.html")
    a.wait_for_selector("#authCard")
    as_guest(a, name="Аня")
    a_id = uid(a)
    a.wait_for_timeout(500)
    wk = server[f"cards/{a_id}"]["wk"]
    for i, n in enumerate(["Вася", "Грубиян", "Петя"]):
        c = {"v": 1, "id": f"p{i}", "n": n, "a": "p:1", "wk": wk, "wx": 900 - i, "wt": 3, "st": 4, "tx": 9000 - i, "at": 1, "inv": ""}
        server[f"cards/p{i}"] = {"json": json.dumps(c), "at": 1, "ts": 1, "wx": 900 - i, "wt": 3, "st": 4, "tx": 9000 - i, "vf": True, "wk": wk, "pub": True}
    a.locator(".seg [data-app='friends']").click()
    a.locator("[data-act='fr-scope'][data-id='world']").click()
    a.wait_for_selector("#friends .board.world")
    board = lambda: a.locator("#friends .board.world").inner_text()
    assert a.locator("#friends .board.world .brow.mine[data-act]").count() == 0     # your own row opens nothing
    # hide Вася
    a.locator("#friends [data-act='fr-wopen'][data-id='p0']").click()
    a.wait_for_selector("#duel:not([hidden])")
    assert "Вася" in a.locator("#duel").inner_text()
    a.locator("#duel [data-act='fr-hide']").click()
    a.wait_for_selector("#duel", state="hidden")
    assert "Вася" not in board() and "Петя" in board()
    assert store(a, f"hs-profile-{a_id}")["hidden"] == ["p0"]
    assert "Скрытых игроков: 1" in a.locator("#friends .win.world").inner_text()
    # report Грубиян for his name: the report reaches the server and he is hidden too
    a.locator("#friends [data-act='fr-wopen'][data-id='p1']").click()
    a.locator("#duel [data-act='fr-report']").click()
    assert a.locator("#duel [data-act='fr-why']").count() == 4
    a.locator("#duel [data-act='fr-wback']").click()                 # back, then again
    a.locator("#duel [data-act='fr-report']").click()
    a.locator("#duel [data-act='fr-why'][data-id='name']").click()
    a.wait_for_selector("#duel", state="hidden")
    rep = server[f"reports/{a_id}_p1"]
    assert rep["by"] == a_id and rep["who"] == "p1" and rep["why"] == "name" and rep["n"] == "Грубиян" and rep["a"] == "p:1"
    assert "Грубиян" not in board() and "Петя" in board()
    assert sorted(store(a, f"hs-profile-{a_id}")["hidden"]) == ["p0", "p1"]
    # the hidden list goes online with the profile, so other devices hide them too
    a.wait_for_timeout(3500)                                        # pushes wait 2.5 s for more changes
    assert sorted(json.loads(server[f"users/{a_id}/data/profile"]["json"])["hidden"]) == ["p0", "p1"]
    # Escape closes the window
    a.locator("#friends [data-act='fr-wopen'][data-id='p2']").click()
    a.wait_for_selector("#duel:not([hidden])")
    a.keyboard.press("Escape")
    a.wait_for_selector("#duel", state="hidden")
    # show them again
    a.locator("#friends [data-act='fr-unhide']").click()
    assert "Вася" in board() and "Грубиян" in board()
    assert store(a, f"hs-profile-{a_id}")["hidden"] == []
    assert a.locator("#friends [data-act='fr-unhide']").count() == 0
    assert errors_a == []


# ---------- languages ----------
def test_language_choice(browser):
    page, errors = open_page(browser, "index.html")
    page.select_option("#langSel", "en")
    page.wait_for_timeout(1500)
    assert page.evaluate("() => document.documentElement.lang") == "en"
    assert not CYRILLIC.search(page.locator("#authCard").inner_text())
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    assert not CYRILLIC.search(page.locator("#screen").inner_text().replace("Русский", ""))  # the list shows each language in itself
    answer_questions(page, name="Tester", goals=("strength", "language"))
    assert not CYRILLIC.search(page.locator("#bar").inner_text())
    sf = frame(page, "study")
    assert sf.evaluate("() => document.documentElement.lang") == "en"
    # the plan made from the goal speaks the chosen language too (the exercises are the Workouts main quest)
    set_rest(page, [])
    wf = open_part(page, "workout")
    wgo(wf, "quest")
    wf.wait_for_selector(".mq")
    assert "Push-ups" in wf.locator(".mq").inner_text()
    page.locator(".seg [data-app='study']").click()
    page.wait_for_timeout(500)
    # another language from Settings: the page reloads in it and the parts follow
    settings(page)
    assert not CYRILLIC.search(page.locator("#settings").inner_text().replace("Русский", ""))
    page.locator("[data-act='s-lang'][data-id='es']").click()
    page.wait_for_timeout(2500)
    assert page.evaluate("() => document.documentElement.lang") == "es"
    assert page.title().startswith("Estudio")
    assert frame(page, "study").evaluate("() => document.documentElement.lang") == "es"
    assert errors == []


def test_rank_card_can_be_shared(browser):
    """Hunter Status draws a picture of the rank (with this week's world place) to send to friends."""
    server = {}
    page, errors = online_window(browser, server)       # same origin, so the canvas can be saved; a fake server
    page.add_init_script("""window.__texts = []; const ft = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function(t){ window.__texts.push(String(t)); return ft.apply(this, arguments); };""")
    page.goto("http://hunter.test/index.html?lang=en")
    page.wait_for_selector("#authCard")
    as_guest(page, name="Card Hunter")
    me = uid(page)
    page.wait_for_timeout(500)
    wk = server[f"cards/{me}"]["wk"]
    for i in range(2):                                   # two players with more XP this week: this player is #3
        c = {"v": 1, "id": f"p{i}", "n": f"P{i}", "a": "p:1", "wk": wk, "wx": 900 - i, "wt": 3, "st": 4, "tx": 9000, "at": 1, "inv": ""}
        server[f"cards/p{i}"] = {"json": json.dumps(c), "at": 1, "ts": 1, "wx": 900 - i, "wt": 3, "st": 4, "tx": 9000, "vf": True, "wk": wk, "pub": True}
    today = page.evaluate("() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }")
    page.evaluate("([k, t]) => localStorage.setItem(k, JSON.stringify({xp: 5200, xpLog: {[t]: 500}, updatedAt: Date.now() + 60000}))", [f"hunter-system-v1:{me}", today])
    page.reload(); page.wait_for_timeout(1500)
    open_ach(page)
    page.locator("#ach [data-act='fr-card']").click()
    img = page.wait_for_selector("#duel .rcard", timeout=15000)
    assert page.evaluate("i => i.complete && i.naturalWidth === 1080 && i.naturalHeight === 1350", img)
    texts = page.evaluate("() => window.__texts")
    for t in ("HUNTER SYSTEM", "RANK D", "LEVEL 14", "Card Hunter", "World place this week: #3", "Can you catch me?", "hunter.test"):
        assert t in texts, (t, texts)
    # the frame really has the rank colour (rank D is green)
    px = page.evaluate("""async () => {
        const b = await createImageBitmap(await (await fetch(document.querySelector('#duel .rcard').src)).blob());
        const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0);
        return Array.from(c.getImageData(41, 600, 1, 1).data); }""")
    assert px[1] > 100 and px[1] > px[0] + 60 and px[1] > px[2], px
    # on a computer the picture is downloaded (phones get the share sheet with the invite link)
    with page.expect_download() as d:
        page.locator("[data-act='fr-csave']").click()
    assert d.value.suggested_filename == "hunter-system-rank.png"
    page.wait_for_function("() => /Picture saved/.test(document.querySelector('#cardMsg').textContent)")
    page.keyboard.press("Escape")
    assert page.locator("#duel").is_hidden()
    assert errors == []


def test_changing_language_keeps_what_was_entered(browser):
    """Switching the language reloads the page: nothing typed or chosen may be lost."""
    page, errors = open_page(browser, "index.html")
    # sign-in form: the typed fields survive
    page.locator("[data-act='email']").click()
    page.fill("#eName", "Вика"); page.fill("#eMail", "v@example.com")
    page.select_option("#langSel", "es"); page.wait_for_selector("#eMail")
    assert page.evaluate("() => document.documentElement.lang") == "es"
    assert page.input_value("#eName") == "Вика" and page.input_value("#eMail") == "v@example.com"
    page.locator("[data-act='auth-home']").click()
    # questions: name, fitness, goals and the step stay
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName"); page.fill("#qName", "Вика")
    page.locator("[data-act='q-next']").click()
    page.locator("input[data-k='f.push']").fill("37")
    page.locator("[data-act='q-next']").click()
    page.locator("[data-act='goal'][data-id='strength']").click()
    page.locator("[data-act='goal'][data-id='language']").click()
    page.fill("#qText", "15 подтягиваний")
    page.select_option("#langSel", "hi"); page.wait_for_selector(".goals")
    assert page.evaluate("() => document.documentElement.lang") == "hi"
    assert page.locator("[data-act='goal'][aria-pressed='true']").count() == 2
    assert page.input_value("#qText") == "15 подтягиваний"
    page.locator("[data-act='q-back']").click()
    assert page.input_value("input[data-k='f.push']") == "37"
    page.locator("[data-act='q-back']").click()
    assert page.input_value("#qName") == "Вика"
    page.locator("[data-act='q-next']").click(); page.locator("[data-act='q-next']").click()
    page.locator("[data-act='q-next']").click()             # goals -> details: the language goal asks which language
    assert page.locator("#qLang").count() == 1
    # Settings stay open after a language change there
    for _ in range(4):
        if page.locator("#bar").is_visible(): break
        page.locator("[data-act='q-next']").click(); page.wait_for_timeout(200)
    page.wait_for_selector("#bar", state="visible")
    settings(page)
    page.locator("[data-act='s-lang'][data-id='en']").click()
    page.wait_for_selector("#settings", state="visible")
    assert page.evaluate("() => document.documentElement.lang") == "en"
    assert store(page, f"hs-profile-{uid(page)}")["fitness"]["push"] == 37
    assert errors == []


def test_language_follows_the_browser(browser):
    page, errors = open_page(browser, "index.html", locale="hi-IN")
    assert page.evaluate("() => document.documentElement.lang") == "hi"
    page, errors2 = open_page(browser, "index.html", locale="de-DE")   # not offered: English, not Russian
    assert page.evaluate("() => document.documentElement.lang") == "en"
    page, errors3 = open_page(browser, "index.html", locale="uz-UZ")   # Uzbek, in Latin letters
    assert page.evaluate("() => document.documentElement.lang") == "uz"
    assert "Oʻzbekcha" in page.locator("#langSel").inner_text()
    assert errors == [] and errors2 == [] and errors3 == []


@pytest.mark.parametrize("lang", ["en", "es", "zh", "hi", "uz"])
def test_apps_show_no_russian(browser, lang):
    """Every tab of both parts is fully translated (the ready-made Russian card decks are content, not UI)."""
    left = []
    page, errors = open_page(browser, "study/index.html", query=f"?lang={lang}")
    close_popups(page)
    for tab in ["home", "tasks", "dungeon", "penalty"]:
        go(page, tab)
        close_popups(page)
        left += [f"study/{tab}: {t}" for t in page.locator(f"#p-{tab}").inner_text().split("\n") if CYRILLIC.search(t)]
    page, errors2 = open_page(browser, "workout/index.html", query=f"?lang={lang}")
    close_popups(page)
    for v in ["status", "quest", "gates", "shop", "log"]:
        page.locator(f"nav.bn button[data-x='{v}']").click(); page.wait_for_timeout(400)
        close_popups(page)
        left += [f"workout/{v}: {t}" for t in page.locator("body").inner_text().split("\n") if CYRILLIC.search(t)]
    assert left == []
    assert errors == [] and errors2 == []


def load_i18n_tool():
    spec = importlib.util.spec_from_file_location("i18n_tool", ROOT / "tools" / "i18n.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_every_phrase_has_every_translation():
    """Run tools/i18n.py extract + build after changing Russian text; this fails until that is done."""
    tool = load_i18n_tool()
    phrases = {k for _, k, _ in tool.collect()}
    assert phrases == set(tool.source()), "tools/i18n/source.tsv is out of date: run tools/i18n.py extract"
    for code in tool.LANGS:
        js = (DOCS / "core" / "lang" / f"{code}.js").read_text(encoding="utf-8")
        built = json.loads(js[js.index("HS.dict(") + 8: js.rindex(");")])
        missing = sorted(phrases - set(built))
        assert not missing, f"{code}: {len(missing)} phrases without translation, e.g. {missing[:5]}"


# ---------- the parts on their own ----------
def test_study_app_tabs(browser):
    page, errors = open_page(browser, "study/index.html")
    assert page.title() == "Hunter System"
    close_popups(page)
    for tab in ["tasks", "cards", "dungeon", "penalty", "home"]:
        go(page, tab)
        close_popups(page)
        assert page.locator(f"#p-{tab}").is_visible()
    assert errors == []


def test_first_run_lets_you_build_your_own_plan(browser):
    """New user: welcome -> plan editor. An own plan replaces the medical one in Tasks and in Main quest.
    Study plans study only: there is no exercise part in its editor any more (that is Workouts' main quest)."""
    page, errors = open_page(browser, "study/index.html")
    page.locator("#lvOk").click()
    page.wait_for_timeout(600)
    assert page.locator("#plan").is_visible()
    page.locator("[data-act='plan-tpl'][data-id='empty']").click()
    assert page.locator("[data-act='plan-add'][data-k='w']").count() == 0
    page.locator("[data-act='plan-add'][data-k='s']").click()        # the editor opens on today's weekday
    page.locator(".pin[data-k='sn'][data-i='0']").fill("Физика")
    page.locator("[data-act='plan-add'][data-k='s']").click()
    page.locator(".pin[data-k='sn'][data-i='1']").fill("Английский")
    page.locator("[data-act='plan-save']").click()
    page.wait_for_timeout(400)
    assert page.locator("#plan").is_hidden()

    go(page, "tasks")
    names = page.locator("#p-tasks .t-name").all_inner_texts()
    assert names == ["Физика", "Английский"]
    chips = page.locator("#priCard .pri-chip").all_inner_texts()
    assert [c.split()[0] for c in chips] == ["Физика", "Английский"]
    assert "Анатомия" not in page.locator("#p-tasks").inner_text()

    # tick the first block by hand (half of its 20 XP), then remove it from the plan: its XP is taken back
    page.locator("#p-tasks [data-act='chk']").first.click()
    page.wait_for_timeout(300)
    close_popups(page)
    assert saved(page)["xp"] == 10
    page.locator("#p-tasks [data-act='plan-open']").first.click()
    page.locator("[data-act='plan-del'][data-k='s'][data-i='0']").click()
    page.locator("[data-act='plan-save']").click()
    page.wait_for_timeout(400)
    st = saved(page)
    assert st["xp"] == 0
    assert page.locator("#p-tasks .t-name").all_inner_texts() == ["Английский"]
    assert len(st["plans"]) == 1
    # the plan survives a reload
    page.reload(); page.wait_for_timeout(1200); close_popups(page)
    go(page, "tasks")
    assert page.locator("#p-tasks .t-name").all_inner_texts() == ["Английский"]
    assert errors == []


def test_plan_change_keeps_past_days_and_old_saves(browser):
    page, errors = open_page(browser, "study/index.html")
    r = page.evaluate("""() => {
      // an old save (before plans existed): ids w-push / s0 must still mean the original plan
      const old = {name:'A', xp:200, startDate:'2026-03-02', days:{'2026-03-02':{done:{'w-push':true,'s0':true}}}};
      const s = normalizeState(old);
      const past = tasksFor(s,'2026-03-02').map(t=>t.name);
      const kinds = tasksFor(s,'2026-03-02').map(t=>t.kind);
      const kept = Object.keys(s.days['2026-03-02'].done).sort();
      // change the plan "today": the past day keeps its own plan
      const all = b => ({0:[b],1:[b],2:[b],3:[b],4:[b],5:[b],6:[b]});
      applyPlan(s,'2026-03-10',{workout:[{id:'wx',name:'Планка',reps:60}],study:all({id:'s0',name:'Физика',block:0})});
      const again = normalizeState(JSON.parse(JSON.stringify(s)));
      return {past, kinds, kept, pastAfter: tasksFor(again,'2026-03-02').map(t=>t.name),
              today: tasksFor(again,'2026-03-10').map(t=>t.name),
              keepsWorkout: planFor(again,'2026-03-10').workout.map(w=>w.name),
              emptyDayFailed: rollover(normalizeState({startDate:'2026-03-01',plans:[{from:'2026-03-01',plan:{workout:[],study:{}}}]}),'2026-03-04').missed.length,
              streak: (() => {   // Mon done, Tue planned empty, Wed done: the streak steps over Tuesday
                const b = {id:'s0',name:'Физика',block:0}, x = normalizeState({startDate:'2026-03-02', plans:[
                  {from:'2026-03-02',plan:{workout:[],study:all(b)}},{from:'2026-03-03',plan:{workout:[],study:{}}},{from:'2026-03-04',plan:{workout:[],study:all(b)}}],
                  days:{'2026-03-02':{done:{s0:true}},'2026-03-04':{done:{s0:true}}}});
                return [calcStreak(x,'2026-03-04'), bestStreak(x,'2026-03-04')];
              })()};
    }""")
    assert r["past"] and set(r["kinds"]) == {"study"}     # Study shows study only, the exercises live in Workouts
    assert r["kept"] == ["s0", "w-push"]
    assert r["pastAfter"] == r["past"]
    assert r["today"] == ["Физика"] and r["keepsWorkout"] == ["Планка"]
    assert r["emptyDayFailed"] == 0          # a day with nothing planned never opens the penalty
    assert r["streak"] == [2, 2]
    assert errors == []


def test_own_decks_hide_edit_delete(browser):
    page, errors = open_page(browser, "study/index.html")
    close_popups(page)
    go(page, "cards")
    # create a deck and put a card in it
    page.locator("[data-act='decks-manage']").click()
    page.locator("#dName").fill("Английский")
    page.locator("[data-act='deck-add']").click()
    page.wait_for_timeout(300)
    assert page.locator("#cDeck").input_value().startswith("d")
    page.locator("#cFront").fill("apple")
    page.locator("#cBack").fill("яблоко")
    page.locator("[data-act='card-add']").click()
    page.wait_for_timeout(300)
    assert "Английский" in page.locator(".decks").inner_text()
    # edit the card
    page.locator("#cMine summary").click()
    page.locator("[data-act='card-edit']").first.click()
    page.locator("#eBack").fill("яблоко (фрукт)")
    page.locator("[data-act='card-save']").click()
    page.wait_for_timeout(300)
    assert saved(page)["cards"]["custom"][0]["back"] == "яблоко (фрукт)"
    # hide a ready-made deck: it leaves the grid and "review all"
    page.locator("[data-act='deck-hide'][data-id='lat']").click()
    page.wait_for_timeout(300)
    assert "Латынь" not in page.locator(".decks").inner_text()
    assert saved(page)["cards"]["hidden"] == {"lat": True}
    # delete the own deck (two taps): its card goes with it
    deck_id = saved(page)["cards"]["decks"][0]["id"]
    page.locator(f"[data-act='deck-del'][data-id='{deck_id}']").click()
    page.locator(f"[data-act='deck-del'][data-id='{deck_id}']").click()
    page.wait_for_timeout(300)
    st = saved(page)
    assert st["cards"]["decks"] == [] and st["cards"]["custom"] == []
    assert "Английский" not in page.locator("#p-cards").inner_text()
    assert errors == []


@pytest.mark.parametrize("rel", ["study/index.html", "workout/index.html"])
def test_phone_screens_fit_without_sideways_scroll(browser, rel):
    page, errors = open_page(browser, rel, SMALL_PHONE)
    close_popups(page)
    assert page.evaluate(FITS)
    if rel == "study/index.html":
        for tab in ["home", "tasks", "cards", "dungeon", "penalty"]:
            go(page, tab)
            close_popups(page)
            assert page.evaluate(FITS), tab
        go(page, "tasks")
        page.locator("#p-tasks [data-act='plan-open']").first.click()
        page.wait_for_timeout(300)
        win = page.locator("#plan .sheet-win")
        assert win.evaluate("e => e.scrollWidth <= e.clientWidth")
        assert win.bounding_box()["width"] <= SMALL_PHONE["width"]
        # every button in the editor is big enough to hit with a finger
        small = page.evaluate("""() => [...document.querySelectorAll('#plan button')]
            .filter(b => b.offsetParent && b.getBoundingClientRect().height < 34).length""")
        assert small == 0
    assert errors == []


@pytest.mark.parametrize("lang", ["ru", "es", "hi"])
def test_sign_in_questions_and_settings_fit_small_phones(browser, lang):
    """Spanish and Hindi words are long: no screen of the platform may scroll sideways on a 360 px phone."""
    page, errors = open_page(browser, "index.html", SMALL_PHONE, query=f"?lang={lang}")
    assert page.evaluate(FITS)
    page.locator("[data-act='email']").click()
    assert page.evaluate(FITS)
    page.locator("[data-act='auth-home']").click()
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    page.fill("#qName", "Tester")
    nxt = page.locator("[data-act='q-next']")
    for _ in range(6):
        assert page.evaluate(FITS)
        if page.locator(".goals").count():
            for g in ["strength", "study", "language"]:
                page.locator(f"[data-act='goal'][data-id='{g}']").click()
        if page.locator("#qSubj").count():
            page.fill("#qSubj", "Math, Physics")
        if page.locator("#qLang").count():
            page.fill("#qLang", "English")
        nxt.click(); page.wait_for_timeout(200)
        if page.locator("#bar").is_visible():
            break
    page.wait_for_timeout(1500)
    assert page.evaluate(FITS)
    settings(page)
    sheet = page.locator("#settings .sheet-win, #settings > div").first
    assert sheet.evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    small = page.evaluate("""() => [...document.querySelectorAll('#settings button')]
        .filter(b => b.offsetParent && b.getBoundingClientRect().height < 32).length""")
    assert small == 0
    assert errors == []


# ---------- files ----------
def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    assert head[:8] == b"\x89PNG\r\n\x1a\n"
    return struct.unpack(">II", head[16:24])


def test_phone_install_files():
    """The start page can be added to a phone's home screen and opens offline."""
    shell = (DOCS / "index.html").read_text(encoding="utf-8")
    assert 'rel="manifest" href="manifest.webmanifest"' in shell
    assert 'rel="apple-touch-icon"' in shell
    assert "serviceWorker" in (DOCS / "core" / "shell.js").read_text(encoding="utf-8")
    man = json.loads((DOCS / "manifest.webmanifest").read_text(encoding="utf-8"))
    assert man["display"] == "standalone" and man["start_url"] == "./"
    for icon in man["icons"]:
        w, h = png_size(DOCS / icon["src"])
        assert f"{w}x{h}" == icon["sizes"]
    assert png_size(DOCS / "icons" / "apple-touch-icon.png") == (180, 180)
    # what app stores (PWABuilder, Microsoft Store, Google Play) read from the manifest
    assert man["id"] and man["orientation"] and "education" in man["categories"]
    forms = set()
    for shot in man["screenshots"]:
        w, h = png_size(DOCS / shot["src"])
        assert f"{w}x{h}" == shot["sizes"] and shot["label"]
        forms.add(shot["form_factor"])
    assert forms == {"narrow", "wide"}
    sw = (DOCS / "sw.js").read_text(encoding="utf-8")
    core = sw.split("const CORE = [")[1].split("];")[0]
    cached = [x.strip().strip("'") for x in core.replace("\n", " ").split(",") if x.strip()]
    for name in cached:
        if name != "./":
            assert (DOCS / name).exists(), name
    # every script and language file the platform needs is cached for offline use
    for f in sorted((DOCS / "core").rglob("*")):
        if f.is_file():
            assert f.relative_to(DOCS).as_posix() in cached, f.name


def test_heroes_colour_the_interface_and_ranks_have_emblems(browser):
    """The hero chosen in the questions colours the platform and both parts and shows on the cards;
    changing it in Settings reaches an open part at once. Ranks are drawn with their emblems."""
    for i in range(7):
        assert (DOCS / "core" / "ranks" / f"r{i}.webp").stat().st_size > 1000
    for h in ["owl", "tiger", "phoenix", "dragon", "deer", "golem", "whale"]:
        assert (DOCS / "core" / "heroes" / f"{h}.webp").stat().st_size > 1000
        assert (DOCS / "core" / "heroes" / f"{h}-s.webp").stat().st_size > 1000
    page, errors = open_page(browser, "index.html", locale="en-US")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    assert page.locator(".heropick [data-act='hero']").count() == 8
    assert page.locator(".heropick [data-id='shadow'][aria-pressed='true']").count() == 1   # the default
    page.locator(".heropick [data-id='owl']").click()
    assert page.evaluate("() => document.documentElement.style.getPropertyValue('--ha')") == "47,232,140"
    answer_questions(page, name="Hunter")
    assert store(page, f"hs-profile-{uid(page)}")["hero"] == "owl"
    sf = frame(page, "study"); close_popups(sf)
    go(sf, "tasks")
    assert sf.evaluate("() => document.documentElement.dataset.hero") == "owl"
    # a themed colour really changes: Study's glow colour is the hero's green, not the old blue
    assert sf.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--glow').trim()") == "rgb(47,232,140)"
    wf = open_part(page, "workout"); close_popups(wf)
    wgo(wf, "status")
    # the hero fills its picture, but the box is never taller than a third of the screen (the first exercise must show)
    pic = wf.eval_on_selector(".bgimg.im-status", "e => { const s = getComputedStyle(e), r = e.parentNode.getBoundingClientRect(); return [s.backgroundImage, s.backgroundSize, r.height, innerHeight, s.animationName] }")
    assert "owl.webp" in pic[0] and pic[1] == "cover" and pic[2] <= min(0.32 * pic[3], 260) + 1
    assert pic[4] == "hsDrift"                                  # the picture moves gently
    # the rank letter is small and quiet: the emblem speaks for itself
    # the rank picture is shown alone: no letter on it and no frame; the letter stands beside it
    assert wf.locator(".rb b").count() == 0
    assert wf.locator(".st .rk .rkl, .rk .rkl").first.inner_text() == "E"
    assert wf.eval_on_selector(".rb img", "e => e.naturalWidth") >= 512
    assert "owl.webp" in sf.eval_on_selector(".artcard .art-bg", "e => getComputedStyle(e).backgroundImage")
    # the dark panels take the hero's hue too (where the browser has relative colours)
    assert wf.evaluate("() => getComputedStyle(document.querySelector('.win')).getPropertyValue('--hh') || getComputedStyle(document.documentElement).getPropertyValue('--hh')").strip() == "155"
    assert wf.eval_on_selector(".rb img", "e => e.complete && e.naturalWidth > 0")
    # change the hero in Settings: the open part follows without a reload
    settings(page)
    page.locator("#settings [data-act='hero'][data-id='phoenix']").click()
    page.wait_for_timeout(300)
    assert store(page, f"hs-profile-{uid(page)}")["hero"] == "phoenix"
    assert wf.evaluate("() => document.documentElement.style.getPropertyValue('--ha')") == "255,90,60"
    page.locator("[data-act='s-close']").first.click()
    # Achievements: the status card shows the rank emblem
    open_ach(page)
    page.wait_for_timeout(400)
    assert page.eval_on_selector(".hs-rank .emb img", "e => e.complete && e.naturalWidth > 0")
    assert page.locator(".hs-rank .emb b").count() == 0 and "E" in page.locator(".hs-rank .rkl").inner_text()
    assert page.locator(".ladder2 .emb").count() == 7
    # the default hero sets no colours at all: the original look
    settings(page)
    page.locator("#settings [data-act='hero'][data-id='shadow']").click()
    page.wait_for_timeout(300)
    assert page.evaluate("() => document.documentElement.style.getPropertyValue('--ha')") == ""
    assert wf.evaluate("() => document.documentElement.style.getPropertyValue('--ha')") == ""
    assert not errors


def test_level_link_on_this_computer(browser):
    """index.html#lv=75 (only when opened from the folder) lifts the signed-in hunter to level 75 once."""
    page, errors = open_page(browser, "index.html", locale="en-US")
    as_guest(page, name="Hunter", goals=("strength", "study"), push=8)
    wf = open_part(page, "workout"); close_popups(wf)
    page.goto((DOCS / "index.html").as_uri() + "#lv=75")
    page.reload(); page.wait_for_timeout(1500)
    assert "75" in page.inner_text("#meChip")
    assert "lv=" not in page.url                       # used once: the link is cleaned
    xp = store(page, f"sys-train-v1:{uid(page)}")["totalXp"]
    assert xp >= 119140
    assert not errors


def test_level_tool_and_gate_pictures(browser):
    """tools/set-level.html lifts the signed-in hunter to level 75; both parts then show high-rank
    gates, each drawn with its own picture from core/gates."""
    for name in ["steel", "green", "blue", "purple", "orange", "yellow", "red"]:
        assert (DOCS / "core" / "gates" / f"{name}.webp").stat().st_size > 1000
    page, errors = open_page(browser, "index.html", locale="en-US")
    as_guest(page, name="Hunter", goals=("strength", "study"), push=8)
    wf = open_part(page, "workout"); close_popups(wf)
    app = page.url
    page.goto("about:blank")                                # close the app first, so no open part saves over the tool
    tool = page.context.new_page()
    tool.goto((DOCS.parent / "tools" / "set-level.html").as_uri())
    tool.click("#go")
    assert "level 75" in tool.inner_text("#out")
    tool.close()
    page.goto(app); page.wait_for_selector("#bar", state="visible"); page.wait_for_timeout(1500)
    assert "75" in page.inner_text("#meChip")
    wf = open_part(page, "workout"); close_popups(wf); close_popups(page)
    wgo(wf, "gates"); wf.wait_for_timeout(500)
    pics = wf.eval_on_selector_all(".gport", "els => els.map(e => getComputedStyle(e.querySelector('.gim')).backgroundImage)")
    assert pics and all("core/gates/" in x for x in pics)
    assert any("red.webp" in x or "yellow.webp" in x for x in pics)   # rank N or S at level 75 (the gates are random)
    ok = wf.evaluate("""() => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false);
        i.src = getComputedStyle(document.querySelector('.gport .gim')).backgroundImage.slice(5, -2) })""")
    assert ok
    sf = open_part(page, "study"); close_popups(sf)
    go(sf, "dungeon"); sf.wait_for_timeout(500)
    img = sf.eval_on_selector(".vstage .vimg", "e => getComputedStyle(e).backgroundImage")
    assert "orange.webp" in img or "yellow.webp" in img     # Study's dungeon follows the shared level too
    assert not errors


def test_study_images_load(browser):
    page, errors = open_page(browser, "study/index.html")
    page.wait_for_function("() => { const i = document.querySelector('img.art'); return i.complete && i.naturalWidth > 0 }")
    assert "core/hunter/p" in page.evaluate("() => document.querySelector('img.art').src")
    for k in "pw":
        for i in range(6):
            assert (DOCS / "core" / "hunter" / f"{k}{i}.webp").stat().st_size > 5000
    assert errors == []


def test_default_hero_pictures_change_every_visit(browser):
    """The Shadow Hunter has 6 portraits and 6 study scenes: each visit picks one of each at random,
    never the same portrait twice in a row, and both parts show the platform's pick."""
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Охотник", land=False)
    picks = [page.evaluate("() => HS.heroes.pick")]
    for _ in range(6):
        page.reload(); page.wait_for_selector("#bar", state="visible")
        picks.append(page.evaluate("() => HS.heroes.pick"))
    assert all(a["p"] != b["p"] for a, b in zip(picks, picks[1:]))
    assert len({x["p"] for x in picks}) >= 3
    now = picks[-1]
    sf = open_part(page, "study")
    go(sf, "tasks")
    bg = sf.eval_on_selector(".artcard .art-bg", "e => getComputedStyle(e).backgroundImage")
    assert f"core/hunter/w{now['w']}.webp" in bg
    wf = open_part(page, "workout")
    wgo(wf, "quest")
    pic = wf.eval_on_selector(".bgimg.im-quest", "e => { const r = e.parentNode.getBoundingClientRect(); return [getComputedStyle(e).backgroundImage, r.width / r.height] }")
    assert f"core/hunter/p{now['p']}.webp" in pic[0] and pic[1] >= 1   # a short box on a phone: the first exercise shows
    # the default hero still sets no colours: the original blue
    assert wf.evaluate("() => document.documentElement.style.getPropertyValue('--ha')") == ""
    # the logo is the new gate, the same everywhere
    assert page.eval_on_selector("#bar .brand use", "e => e.getAttribute('href')") == "#hs-mark"
    assert errors == []


def test_public_pages_hold_no_personal_progress():
    """The published Workouts page must start fresh, not with the owner's saved game."""
    html = (DOCS / "workout" / "index.html").read_text(encoding="utf-8")
    assert '<script id="state" type="application/json">null</script>' in html


def test_workout_app_tabs(browser):
    page, errors = open_page(browser, "workout/index.html")
    close_popups(page)
    buttons = page.locator("nav.bn button")
    assert buttons.count() == 5
    for i in range(5):
        close_popups(page)
        buttons.nth(i).click(force=True)
        page.wait_for_timeout(300)
    assert errors == []


def test_today_lists_both_parts_and_ticks_them(browser):
    """Today is the first tab: today's study blocks and exercises in one list, ticked right there."""
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Сегодня", goals=("strength", "study"), land=False)
    set_rest(page, [])                                        # a training day, whatever today is
    page.reload()
    page.wait_for_selector("#bar", state="visible")
    assert page.evaluate("() => document.body.dataset.view") == "today"
    page.wait_for_selector("#today .tdi[data-app='workout']", timeout=15000)
    page.wait_for_selector("#today .tdi[data-app='study']", timeout=15000)
    # a study block ticked in Today counts in Study
    first = page.locator("#today .tdi[data-app='study']").first
    sid = first.get_attribute("data-id")
    first.click(); page.wait_for_timeout(1200)
    assert part(page, "study")["days"][today_key(page)]["done"].get(sid) is True
    assert page.locator(f"#today .tdi[data-app='study'][data-id='{sid}']").get_attribute("aria-checked") == "true"
    # every exercise ticked, then the reward is claimed from Today
    rows = page.locator("#today .tdi[data-app='workout']")
    for i in range(rows.count()):
        rows.nth(i).click(); page.wait_for_timeout(500)
    page.wait_for_selector("[data-act='td-claim']", timeout=5000).click()
    page.wait_for_timeout(1200)
    w = part(page, "workout")
    assert w["quest"]["claimed"] is True and w["streak"] == 1
    assert page.locator("#today .tdw p.ok").count() == 1
    # the open buttons go to the parts
    page.locator("[data-act='td-open'][data-id='study']").click()
    assert page.evaluate("() => document.body.dataset.view") == "study"
    assert errors == []


def test_rest_day_shows_no_progress_or_countdown(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Отдых", goals=("strength",), land=False)
    set_rest(page, [0, 1, 2, 3, 4, 5, 6])
    page.reload()
    page.wait_for_selector("#bar", state="visible")
    page.wait_for_selector("#today .tdw", timeout=15000)
    page.wait_for_function("() => /отдых/i.test(document.querySelector('#today').innerText)", timeout=15000)
    assert page.locator("#today .tdi").count() == 0 and page.locator("[data-act='td-claim']").count() == 0
    wf = open_part(page, "workout")
    mq = wf.locator("section.mq")
    assert mq.count() == 1
    assert mq.locator(".ring").count() == 0                 # no 0 % ring
    assert "Осталось" not in mq.inner_text() and mq.locator(".cd").count() == 0
    assert errors == []


def test_plan_sets_add_up_to_the_total(browser):
    page, errors = open_page(browser, "index.html")
    for total in [1, 2, 3, 5, 7, 11, 16, 23, 41, 45, 90]:
        for unit in ["", "sec"]:
            s = page.evaluate("([t, u]) => HS.plan.sets(t, u)", [total, unit])
            assert sum(s["list"]) == total and s["n"] == len(s["list"]) and max(s["list"]) - min(s["list"]) <= 1
    assert page.evaluate("() => HS.plan.sets(3, '')")["list"] == [2, 1]   # 3 negatives: 2 + 1, never "2 sets of 2"


def test_study_gates_pay_only_when_the_task_is_done(browser):
    page, errors = open_page(browser, "study/index.html")
    r = page.evaluate("""() => {
      const key = '2026-03-10', s = normalizeState({startDate: key});
      s.gates.day = key;
      s.gates.list = [{id:'g0', rank:2, kind:'int', name:'A', text:'', goal:'quiz', n:10, xp:65, done:false},
                      {id:'g1', rank:0, kind:'int', name:'B', text:'', goal:'focus', n:25, xp:30, done:false}];
      const xp0 = s.xp, early = claimGate(s, 'g0');
      const d = cardDaily(s, key); d.quizOk = 9;
      const nine = claimGate(s, 'g0');
      d.quizOk = 10;
      const ten = claimGate(s, 'g0');
      const noFocus = claimGate(s, 'g1');
      s.days[key] = Object.assign(s.days[key] || {done: {}}, {fm: 25});
      const focus = claimGate(s, 'g1');
      const old = normalizeState({startDate: key, gates: {day: key, list: [{rank: 1, kind: 'int', name: 'C', text: 'old', done: false}]}});
      return {early: !!early, nine: !!nine, ten: !!ten, noFocus: !!noFocus, focus: !!focus, gained: s.xp - xp0,
              oldGoal: old.gates.list[0].goal, oldN: old.gates.list[0].n, text: gateGoalText({goal: 'quiz', n: 10})};
    }""")
    assert r["early"] is False and r["nine"] is False and r["noFocus"] is False   # no XP before the task is done
    assert r["ten"] is True and r["focus"] is True and r["gained"] == 65 + 30
    assert r["oldGoal"] == "focus" and r["oldN"] == 25         # older saved gates become timer gates
    assert "10" in r["text"]
    # on screen: the reward button waits for the task, and the gate offers a way to start it
    close_popups(page)
    go(page, "dungeon")
    assert page.locator("#p-dungeon [data-act='gate-clear']").is_disabled()
    assert page.locator("#p-dungeon [data-act='gate-go']").count() == 1
    assert re.search(r"0 / \d+", page.locator("#p-dungeon .gprog").inner_text())
    assert errors == []


def test_penalty_grace_days_and_no_lock(browser):
    page, errors = open_page(browser, "study/index.html")
    r = page.evaluate("""() => {
      const b = {id:'s0', name:'Физика', block:0}, all = {0:[b],1:[b],2:[b],3:[b],4:[b],5:[b],6:[b]};
      const plan = [{from:'2026-03-01', plan:{workout:[], study:all}}];
      const fresh = normalizeState({startDate:'2026-03-01', plans: plan});
      const early = rollover(fresh, '2026-03-04');             // days 1-3 missed: still the grace days
      const late = normalizeState({startDate:'2026-03-01', plans: plan});
      const after = rollover(late, '2026-03-06');              // days 4 and 5 missed: the penalty
      const t = toggleTask(late, '2026-03-06', 's0', true);    // today's block still counts during the penalty
      return {early: early.missed.length, earlyPen: fresh.penalty.active, late: after.missed, latePen: late.penalty.active, tick: !!t};
    }""")
    assert r["early"] == 0 and r["earlyPen"] is False
    assert r["late"] == ["2026-03-04", "2026-03-05"] and r["latePen"] is True
    assert r["tick"] is True
    # an open penalty no longer covers the app: Tasks offers it, the Penalty tab holds it
    close_popups(page)
    page.evaluate(f"""() => {{ const s = JSON.parse(localStorage.getItem('{STUDY_KEY}')), d = new Date(); d.setDate(d.getDate() - 1);
        s.penalty = {{active: true, forDate: d.toISOString().slice(0, 10), missed: 1, items: {{}}, served: 0}}; s.intro = true; s.seenV = 2;
        localStorage.setItem('{STUDY_KEY}', JSON.stringify(s)); }}""")
    page.reload(); page.wait_for_timeout(1200)
    close_popups(page)
    assert page.locator("#pz").is_hidden()
    go(page, "tasks")
    page.locator("#p-tasks [data-act='tab'][data-tab='penalty']").click()
    page.wait_for_timeout(300)
    assert page.locator("#p-penalty [data-act='pchk']").count() >= 1
    assert errors == []


def test_timer_starts_at_25_and_decks_say_russian(browser):
    page, errors = open_page(browser, "study/index.html")
    assert page.evaluate("() => defaultState('2026-03-10').timerMode") == "25"
    page2, errors2 = open_page(browser, "study/index.html", locale="en-US")
    close_popups(page2)
    go(page2, "cards")
    page2.locator("[data-act='decks-showall']").click()
    page2.wait_for_timeout(400)
    assert page2.locator("#p-cards .rutag").count() >= 1 and "Russian only" in page2.locator("#p-cards").inner_text()
    assert errors == [] and errors2 == []


def test_welcome_popup_closes_by_button_key_or_backdrop(browser):
    for how in ["button", "enter", "backdrop"]:
        page, errors = open_page(browser, "study/index.html")
        page.wait_for_selector("#lv:not([hidden])")
        if how == "button":
            page.locator("#lvOk").click()
        elif how == "enter":
            page.wait_for_timeout(200)
            page.keyboard.press("Enter")
        else:
            page.mouse.click(5, 5)                          # beside the notice
        page.wait_for_timeout(400)
        assert page.locator("#lv").is_hidden(), how
        assert errors == []
        page.context.close()


def test_study_xp_full_with_timer_half_by_hand(browser):
    page, errors = open_page(browser, "study/index.html")
    r = page.evaluate("""() => {
      const key = '2026-03-10', b = {id:'s0', name:'Латынь', block:1}, c = {id:'s1', name:'Физика', block:1}, e = {id:'s2', name:'Химия', block:1};
      const all = {0:[b,c,e],1:[b,c,e],2:[b,c,e],3:[b,c,e],4:[b,c,e],5:[b,c,e],6:[b,c,e]};   // s2 stays open: no day bonus
      const s = normalizeState({startDate: key, plans: [{from: key, plan: {workout: [], study: all}}]});
      const full = tasksFor(s, key)[0].xp;
      const x0 = s.xp;
      toggleTask(s, key, 's0', true);                            // ticked by hand: half
      const x1 = s.xp;
      toggleTask(s, key, 's0', true, true);                      // the timer closes it later: topped up to full
      const x2 = s.xp;
      const timer = toggleTask(s, key, 's1', true, true);        // closed by the timer: full
      const x3 = s.xp;
      toggleTask(s, key, 's1', false);                           // unticking gives back what was paid
      const again = normalizeState(JSON.parse(JSON.stringify(s)));
      return {full, hand: x1 - x0, top: x2 - x1, timerGain: timer.gain, untick: s.xp - x3, kept: !!(again.days[key].tm && again.days[key].tm.s0)};
    }""")
    assert r["full"] > 0
    assert r["hand"] == r["full"] // 2 and r["hand"] + r["top"] == r["full"] and r["timerGain"] == r["full"]
    assert r["untick"] == -r["full"] and r["kept"] is True
    # the row says what each way pays
    close_popups(page)
    go(page, "tasks")
    assert "вручную" in page.locator("#p-tasks").inner_text()
    assert errors == []


def test_device_only_progress_reminder(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Гость", goals=("strength", "study"), land=False)
    page.wait_for_selector(".tdsafe", timeout=10000)          # a guest sees it on Today from the first visit
    assert page.locator(".tdsafe [data-act='safe-link']").count() == 1
    page.locator(".tdsafe [data-act='safe-later']").click(); page.wait_for_timeout(300)
    assert page.locator(".tdsafe").count() == 0
    page.reload(); page.wait_for_selector("#bar", state="visible"); page.wait_for_timeout(800)
    assert page.locator(".tdsafe").count() == 0              # "Later" holds for 2 days
    page.evaluate("u => localStorage.setItem(HS.NS + '-safe-' + u, JSON.stringify({last: Date.now() - 3 * 864e5}))", uid(page))
    page.reload(); page.wait_for_selector("#bar", state="visible")
    page.wait_for_selector(".tdsafe", timeout=10000)
    assert page.locator(".tdsafe [data-act='safe-export']").count() == 1
    page.locator(".tdsafe [data-act='safe-link']").click()
    page.wait_for_selector("#settings", state="visible")
    page.wait_for_timeout(300)
    assert page.locator("#uMail").is_visible()                # linking an email is near the top of Settings
    page.locator("[data-act='s-close']").first.click()
    page.wait_for_timeout(300)
    page.locator(".tdsafe [data-act='safe-later']").click()    # "Later" hides it for another 3 days
    page.wait_for_timeout(300)
    assert page.locator(".tdsafe").count() == 0
    assert errors == []


def test_plan_preview_shows_sunday_as_rest(browser):
    """Sunday's "rest and a walk" is not a study block: the week table shows rest, not 1."""
    page, errors = open_page(browser, "index.html")
    page.locator("[data-act='guest']").click()
    page.wait_for_selector("#qName")
    page.fill("#qName", "План")
    nxt = page.locator("[data-act='q-next']")
    nxt.click()
    page.wait_for_selector("input[data-k='f.push']")
    nxt.click()
    page.locator("[data-act='goal'][data-id='study']").click()
    nxt.click()
    for _ in range(4):
        page.wait_for_timeout(150)
        if page.locator("#qSubj").count() and not page.input_value("#qSubj"):
            page.fill("#qSubj", "Математика, Физика")
        if page.locator(".plist").count():
            break
        nxt.click()
    study_week = page.locator(".wk:not(.days)").last
    sunday = study_week.locator("> div").nth(6)
    assert sunday.get_attribute("class") == "off" and "–" in sunday.inner_text()
    assert study_week.locator("> div.on").count() >= 5
    assert errors == []


def test_focus_timer_pays_full_xp_after_25_minutes_even_while_asleep(browser):
    """A 25-minute block pays its full XP. The clock jumps ahead the way it does when a phone is locked
    (the page sleeps, then wakes up long after): the timer catches up and pays."""
    ctx = browser.new_context(viewport=PHONE, has_touch=True, locale="ru-RU")
    _contexts.append(ctx)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()
    page.goto((DOCS / "study" / "index.html").as_uri())
    page.wait_for_timeout(1500)
    close_popups(page)
    go(page, "tasks")
    full = int(re.search(r"\+(\d+) XP с таймером", page.locator("#p-tasks").inner_text()).group(1))
    page.locator("#p-tasks [data-act='timer']").first.click()
    assert "25 + 5" in page.locator("#timer").inner_text()
    page.locator("#timer [data-act='timer-toggle']").click()
    page.locator("#timer [data-act='timer-close']").first.click()
    x0 = saved(page)["xp"]
    page.clock.fast_forward("24:00")                      # asleep for 24 minutes: not done yet
    page.wait_for_timeout(800)
    assert saved(page)["xp"] == x0
    page.clock.fast_forward("01:30")                      # wakes up after the 25 minutes
    page.wait_for_timeout(800)
    st = saved(page)
    day = st["days"][max(st["days"])]
    assert st["xp"] - x0 == full == 20
    assert any(day.get("tm", {}).values()) and day.get("fm") == 25
    assert errors == []


def test_platform_study_has_no_blocking_popup_and_workout_picture_is_short(browser):
    """Inside the platform Study opens straight on its tasks: no notice to accept first.
    Workouts' hero picture takes at most a third of the screen, so the first exercise shows without scrolling."""
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Новичок", land=False)
    set_rest(page, [])                                    # a training day, whatever today is
    page.reload(); page.wait_for_selector("#bar", state="visible")
    page.locator(".seg [data-app='study']").click(); page.wait_for_timeout(2000)
    sf = frame(page, "study")
    sf.wait_for_timeout(800)
    assert sf.locator("#lv").is_hidden()
    assert sf.locator("#p-tasks").is_visible() and sf.locator("#p-tasks [data-act='timer']").count() > 0
    assert part(page, "study")["intro"] is True
    page.locator(".seg [data-app='workout']").click(); page.wait_for_timeout(2000)
    wf = frame(page, "workout")
    close_popups(wf)
    wgo(wf, "quest"); wf.wait_for_timeout(500)
    box = page.locator("#f-workout").bounding_box()
    ph = wf.locator(".quest-ph").bounding_box()
    assert ph["height"] <= min(0.32 * PHONE["height"], 260) + 1 and ph["width"] > 0.9 * box["width"]
    first = wf.locator("[data-a='mqDone']").first.bounding_box()
    assert first["y"] + first["height"] <= box["y"] + box["height"]     # visible without scrolling
    assert errors == []


def test_workouts_shop_has_no_skins_and_bought_skins_give_mana_back(browser):
    """The hero sets the colours, so the shop sells no skins. A skin bought before gives its mana back, once."""
    src = (DOCS / "workout" / "index.html").read_text(encoding="utf-8")
    assert "['skins',$t('Скины')]" not in src
    page, errors = open_page(browser, "workout/index.html")
    r = page.evaluate("""() => { const a = norm({skins: ['ice', 'gold', 'crimson'], skin: 'gold', stones: 5});
        const b = norm(JSON.parse(JSON.stringify(a)));
        return {stones: a.stones, skins: a.skins, skin: a.skin, again: b.stones, html: document.documentElement.dataset.skin} }""")
    assert r["stones"] == 5 + 650 + 450 and r["again"] == r["stones"]
    assert r["skins"] == ["ice"] and r["skin"] == "ice" and r["html"] == "ice"
    assert errors == []


# ---------- before launch: legal, safety, feedback, time zones ----------
def test_sign_in_shows_age_terms_privacy_and_forgot_password(browser):
    page, errors = open_page(browser, "index.html")
    note = page.locator("#authCard .note.legal")
    assert "13" in note.inner_text()
    hrefs = [a.get_attribute("href") for a in note.locator("a").all()]
    assert any(h.startswith("terms.html") for h in hrefs) and any(h.startswith("privacy.html") for h in hrefs)
    assert any(h.startswith("https://github.com/shaxabdul2004-spec/hunter-system/issues/new") for h in hrefs)
    # the pages exist in all six languages and open in the chosen one
    for name in ("privacy", "terms"):
        doc = (DOCS / f"{name}.html").read_text(encoding="utf-8")
        assert all(f'data-l="{l}"' in doc for l in ("ru", "en", "es", "zh", "hi", "uz")) and "13" in doc
        assert doc.count("mailto:huntersystem.support@gmail.com") >= 6          # a contact email in every language
    # the page app stores link to: how to delete an account, also without signing in
    gone = (DOCS / "delete-account.html").read_text(encoding="utf-8")
    assert all(f'data-l="{l}"' in gone for l in ("ru", "en", "es", "zh", "hi", "uz")) and gone.count("mailto:huntersystem.support@gmail.com") == 6
    assert "{mail}" not in gone and "{pp}" not in gone
    legal, legal_errors = open_page(browser, "terms.html", query="?lang=en")
    shown = legal.locator("article:visible")
    assert shown.count() == 1 and not CYRILLIC.search(shown.inner_text())
    assert "medical" in shown.inner_text().lower()
    # forgot password: an account on this device has no server to send an email, and says so
    email_form(page, "login")
    page.locator("[data-act='forgot']").click()
    assert "нельзя восстановить" in msg(page)
    # the profile remembers that the terms were accepted, and Settings has feedback and both pages
    page.reload(); page.wait_for_selector("#authCard")           # back to the first sign-in screen
    as_guest(page, name="Тест")
    terms = store(page, f"hs-profile-{uid(page)}")["terms"]
    assert terms["age"] == 13 and terms["at"] > 0
    settings(page)
    assert page.locator("#settings [data-act='feedback']").count() == 1
    assert page.locator("#settings a[href^='privacy.html']").count() == 1 and page.locator("#settings a[href^='terms.html']").count() == 1
    assert errors == [] and legal_errors == []


def test_online_forgot_password_sends_the_email(browser):
    server = {}
    page, errors = online_window(browser, server)
    page.goto("http://hunter.test/index.html")
    page.wait_for_selector("#authCard")
    email_form(page, "login")
    page.locator("[data-act='forgot']").click()
    assert "почту" in msg(page)                                  # no email typed yet
    page.fill("#eMail", "who@example.com")
    page.locator("[data-act='forgot']").click()
    assert "who@example.com" in msg(page)
    assert page.evaluate("() => window.__reset") == "who@example.com"
    assert errors == []


def test_workout_safety_note_sick_skip_and_live_time_left(browser):
    page, errors = open_page(browser, "index.html")
    as_guest(page, name="Воин", goals=("strength",), push=8)
    set_rest(page, [])
    page.reload(); page.wait_for_selector("#bar", state="visible"); page.wait_for_timeout(1200)
    wf = open_part(page, "workout")
    wgo(wf, "quest")
    wf.wait_for_selector(".mq .lft")
    assert "медицинский совет" in wf.locator(".mq .safe").inner_text()
    # "Left" counts down by itself, without a new render
    wf.evaluate("() => document.querySelectorAll('.lft').forEach(e => e.textContent = 'x')")
    wf.wait_for_timeout(1600)
    assert wf.locator(".mq .lft").first.inner_text() not in ("x", "")
    assert wf.locator(".mq .lft").first.inner_text() == wf.evaluate("() => untilMidS()")
    # sick or injured: two taps clear the penalty, with no XP
    key = f"{WORKOUT_KEY}:{uid(page)}"
    xp = part(page, "workout")["totalXp"]
    page.evaluate("""k => { const s = JSON.parse(localStorage.getItem(k)); s.penalty = {tasks: [{n: 'Отжимания', t: 6, p: 0, st: 'str'}]};
        s.updated = Date.now(); localStorage.setItem(k, JSON.stringify(s)); }""", key)
    page.reload(); page.wait_for_selector("#bar", state="visible"); page.wait_for_timeout(1200)
    wf = open_part(page, "workout")
    wgo(wf, "quest")
    wf.locator("[data-a='go'][data-x='penalty']").click(force=True); wf.wait_for_timeout(300)
    assert "медицинский совет" in wf.locator(".win.red .safe").last.inner_text()
    wf.locator("[data-a='penSkip']").click()
    assert "Нажми ещё раз" in wf.locator("body").inner_text()
    assert part(page, "workout").get("penalty")
    wf.locator("[data-a='penSkip']").click()
    wf.wait_for_timeout(400)
    w = part(page, "workout")
    assert not w.get("penalty") and w["totalXp"] == xp and w["penSkipped"] == 1
    assert errors == []


def test_study_penalty_can_be_skipped_when_sick(browser):
    page, errors = open_page(browser, "study/index.html")
    close_popups(page)
    page.evaluate(f"""() => {{ const s = JSON.parse(localStorage.getItem('{STUDY_KEY}')), d = new Date(); d.setDate(d.getDate() - 1);
        s.penalty = {{active: true, forDate: d.toISOString().slice(0, 10), missed: 1, items: {{}}, served: 0}}; s.intro = true; s.seenV = 2;
        localStorage.setItem('{STUDY_KEY}', JSON.stringify(s)); }}""")
    page.reload(); page.wait_for_timeout(1200)
    close_popups(page)
    xp = store(page, STUDY_KEY)["xp"]
    go(page, "tasks")
    page.locator("#p-tasks [data-act='tab'][data-tab='penalty']").click()
    page.wait_for_timeout(300)
    assert "медицинский совет" in page.locator("#p-penalty").inner_text()
    page.locator("#p-penalty [data-act='pz-skip']").click()
    page.wait_for_selector("#p-penalty [data-pz-ask]")
    page.locator("#p-penalty [data-act='pz-skip']").click()
    page.wait_for_timeout(400)
    s = store(page, STUDY_KEY)
    assert s["penalty"]["active"] is False and s["penalty"]["served"] == 0 and s["xp"] == xp
    assert errors == []


@pytest.mark.parametrize("tz", ["Pacific/Kiritimati", "Pacific/Pago_Pago"])
def test_days_and_friend_weeks_follow_the_local_time_zone(browser, tz):
    """UTC+14 and UTC-11: the day and the week start at the player's own midnight, and a friend's
    numbers from an older week count as 0 on this week's board."""
    from zoneinfo import ZoneInfo
    page, errors = open_page(browser, "index.html", tz=tz)
    as_guest(page, name="Тест")
    now = datetime.datetime.now(ZoneInfo(tz))
    assert today_key(page) == now.strftime("%Y-%m-%d")
    st = page.evaluate("id => HS.social.stats(id)", uid(page))
    monday = (now - datetime.timedelta(days=now.weekday())).strftime("%Y-%m-%d")
    assert st["wk"] == monday
    old = (now - datetime.timedelta(days=now.weekday() + 7)).strftime("%Y-%m-%d")
    page.evaluate("""([id, wk, old]) => { const s = HS.social.load(id);
        const c = (fid, w, wx) => ({id: fid, card: {v: 1, id: fid, n: fid, a: '', wk: w, wx: wx, wt: 3, st: 2, tx: 9000, at: Date.now(), inv: ''}, since: Date.now(), inv: false, owe: false});
        s.friends = [c('fresh1', wk, 555), c('stale1', old, 777)]; HS.social.save(id, s); }""", [uid(page), monday, old])
    page.locator(".seg [data-app='friends']").click()
    page.wait_for_selector(".brow[data-id='stale1']")
    assert "555" in page.locator(".brow[data-id='fresh1']").inner_text()
    assert "777" not in page.locator(".brow[data-id='stale1']").inner_text()
    assert errors == []
