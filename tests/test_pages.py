"""Smoke tests: every page opens in a real browser and every tab works without errors."""
import json
import pathlib
import struct

import pytest
from playwright.sync_api import sync_playwright

DOCS = pathlib.Path(__file__).resolve().parent.parent / "docs"
PHONE = {"width": 412, "height": 860}
SMALL_PHONE = {"width": 360, "height": 740}
STUDY_KEY = "hunter-system-v1"


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_page(browser, rel, viewport=PHONE):
    page = browser.new_context(viewport=viewport, has_touch=True).new_page()  # fresh storage for every test
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((DOCS / rel).as_uri())
    page.wait_for_timeout(1500)
    return page, errors


def close_popups(page):
    """Dismiss welcome / level-up windows and the first-run plan editor so tabs can be clicked."""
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
    page.locator(f".bnav .tab[data-tab='{tab}']").click()
    page.wait_for_timeout(300)


def test_one_app_switches_between_study_and_workouts(browser):
    page, errors = open_page(browser, "index.html")
    study, workout = page.locator("#f-study"), page.locator("#f-workout")
    # Study opens first; Workouts is not even loaded yet
    assert study.is_visible() and not workout.is_visible()
    assert workout.get_attribute("src") is None
    page.get_by_role("tab", name="Тренировки").click()
    page.wait_for_timeout(1500)
    assert workout.is_visible() and not study.is_visible()
    assert page.frame_locator("#f-workout").locator("nav.bn button").count() == 5
    # Switching back keeps the Study app loaded (timers keep running)
    page.get_by_role("tab", name="Учёба").click()
    assert study.is_visible()
    assert page.frame_locator("#f-study").locator(".bnav .tab").count() == 5
    # The last choice is remembered on the next visit
    page.get_by_role("tab", name="Тренировки").click()
    page.reload(); page.wait_for_timeout(800)
    assert workout.is_visible()
    assert errors == []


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
    """New user: welcome -> plan editor. An own plan replaces the medical one in Tasks and in Main quest."""
    page, errors = open_page(browser, "study/index.html")
    page.locator("#lvOk").click()
    page.wait_for_timeout(600)
    assert page.locator("#plan").is_visible()
    page.locator("[data-act='plan-tpl'][data-id='empty']").click()
    page.locator("[data-act='plan-add'][data-k='w']").click()
    page.locator(".pin[data-k='wn'][data-i='0']").fill("Бёрпи")
    page.locator(".pin[data-k='wr'][data-i='0']").fill("30")
    page.locator("[data-act='plan-add'][data-k='s']").click()        # the editor opens on today's weekday
    page.locator(".pin[data-k='sn'][data-i='0']").fill("Английский")
    page.locator("[data-act='plan-save']").click()
    page.wait_for_timeout(400)
    assert page.locator("#plan").is_hidden()

    go(page, "tasks")
    names = page.locator("#p-tasks .t-name").all_inner_texts()
    assert names == ["Бёрпи", "Английский"]
    chips = page.locator("#priCard .pri-chip").all_inner_texts()
    assert [c.split()[0] for c in chips] == ["Бёрпи", "Английский"]
    assert "Анатомия" not in page.locator("#p-tasks").inner_text()

    # tick the exercise, then remove it from the plan: its XP is taken back
    page.locator("#p-tasks [data-act='chk']").first.click()
    page.wait_for_timeout(300)
    close_popups(page)
    assert saved(page)["xp"] == 30
    page.locator("#p-tasks [data-act='plan-open']").first.click()
    page.locator("[data-act='plan-del'][data-k='w'][data-i='0']").click()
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
      const kept = Object.keys(s.days['2026-03-02'].done).sort();
      // change the plan "today": the past day keeps its own plan
      applyPlan(s,'2026-03-10',{workout:[{id:'wx',name:'Планка',reps:60}],study:{}});
      const again = normalizeState(JSON.parse(JSON.stringify(s)));
      return {past, kept, pastAfter: tasksFor(again,'2026-03-02').map(t=>t.name),
              today: tasksFor(again,'2026-03-10').map(t=>t.name),
              emptyDayFailed: rollover(normalizeState({startDate:'2026-03-01',plans:[{from:'2026-03-01',plan:{workout:[],study:{}}}]}),'2026-03-04').missed.length,
              streak: (() => {   // Mon done, Tue planned empty, Wed done: the streak steps over Tuesday
                const w = {id:'wx',name:'Планка',reps:60}, x = normalizeState({startDate:'2026-03-02', plans:[
                  {from:'2026-03-02',plan:{workout:[w],study:{}}},{from:'2026-03-03',plan:{workout:[],study:{}}},{from:'2026-03-04',plan:{workout:[w],study:{}}}],
                  days:{'2026-03-02':{done:{wx:true}},'2026-03-04':{done:{wx:true}}}});
                return [calcStreak(x,'2026-03-04'), bestStreak(x,'2026-03-04')];
              })()};
    }""")
    assert r["past"][:4] == ["Отжимания", "Приседания", "Скручивания", "Подтягивания"]
    assert r["kept"] == ["s0", "w-push"]
    assert r["pastAfter"] == r["past"]
    assert r["today"] == ["Планка"]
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


@pytest.mark.parametrize("rel", ["index.html", "study/index.html", "workout/index.html"])
def test_phone_screens_fit_without_sideways_scroll(browser, rel):
    page, errors = open_page(browser, rel, SMALL_PHONE)
    close_popups(page)
    fits = "() => document.documentElement.scrollWidth <= window.innerWidth"
    assert page.evaluate(fits)
    if rel == "study/index.html":
        for tab in ["home", "tasks", "cards", "dungeon", "penalty"]:
            go(page, tab)
            close_popups(page)
            assert page.evaluate(fits), tab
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


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    assert head[:8] == b"\x89PNG\r\n\x1a\n"
    return struct.unpack(">II", head[16:24])


def test_phone_install_files():
    """The start page can be added to a phone's home screen and opens offline."""
    shell = (DOCS / "index.html").read_text(encoding="utf-8")
    assert 'rel="manifest" href="manifest.webmanifest"' in shell
    assert 'rel="apple-touch-icon"' in shell and "serviceWorker" in shell
    man = json.loads((DOCS / "manifest.webmanifest").read_text(encoding="utf-8"))
    assert man["display"] == "standalone" and man["start_url"] == "./"
    for icon in man["icons"]:
        w, h = png_size(DOCS / icon["src"])
        assert f"{w}x{h}" == icon["sizes"]
    assert png_size(DOCS / "icons" / "apple-touch-icon.png") == (180, 180)
    sw = (DOCS / "sw.js").read_text(encoding="utf-8")
    core = sw.split("const CORE = [")[1].split("];")[0]
    for name in [x.strip().strip("'") for x in core.replace("\n", " ").split(",") if x.strip()]:
        if name != "./":
            assert (DOCS / name).exists(), name


def test_study_images_load(browser):
    page, _ = open_page(browser, "study/index.html")
    ok = page.evaluate("() => { const i = document.querySelector('img.art'); return i.complete && i.naturalWidth > 0 }")
    assert ok
    for name in ["art-portal.webp", "art-tasks.webp", "knight.webp"]:
        assert (DOCS / "study" / "assets" / name).stat().st_size > 1000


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
