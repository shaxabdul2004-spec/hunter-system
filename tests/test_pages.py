"""Smoke tests: every page opens in a real browser and every tab works without errors."""
import pathlib

import pytest
from playwright.sync_api import sync_playwright

DOCS = pathlib.Path(__file__).resolve().parent.parent / "docs"
PHONE = {"width": 412, "height": 860}


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_page(browser, rel):
    page = browser.new_context(viewport=PHONE).new_page()  # fresh storage for every test
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((DOCS / rel).as_uri())
    page.wait_for_timeout(1500)
    return page, errors


def close_popups(page):
    """Dismiss welcome / level-up windows so tabs can be clicked."""
    for _ in range(5):
        btn = page.locator("#lvOk:visible, #ov .mbtn .btn:visible").first
        if btn.count() == 0:
            return
        btn.click()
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
        page.locator(f".bnav .tab[data-tab='{tab}']").click()
        page.wait_for_timeout(300)
        close_popups(page)
        assert page.locator(f"#p-{tab}").is_visible()
    assert errors == []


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
