from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

from milestones import read_plan, render

ROOT = Path(__file__).parent


def test_board_matches_plan():
    text = (ROOT / "MILESTONES.md").read_text(encoding="utf8")
    assert render(text) == (ROOT / "Milestones.html").read_text(encoding="utf8")


def test_progress_requires_evidence(tmp_path):
    rows = [
        f"| [ ] | {i:02} | Drill {i} | Build | Check | — |"
        for i in range(1, 31)
    ]
    plan = "## Drills\n" + "\n".join(rows)
    marked = plan.replace("[ ]", "[x]", 1)
    with pytest.raises(ValueError, match="Markdown link"):
        read_plan(marked)
    with pytest.raises(ValueError, match="missing result"):
        read_plan(marked.replace("—", "[Trace](missing-trace.csv)", 1))
    linked = marked.replace("—", "[Trace](README.md)", 1)
    path = tmp_path / "board.html"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(offline=True)
        for count, source in enumerate((plan, linked)):
            path.write_text(render(source), encoding="utf8")
            page.goto(path.as_uri())
            assert page.inner_text("#count") == f"{count} / 30 complete"
            assert page.inner_text("#name") == f"Drill {count + 1}"
            assert f"milestone 0{count + 1}" in page.input_value("textarea")
        page.click('[data-id="01"]')
        assert page.is_visible("#result")
        assert page.is_hidden("#copy")
        browser.close()
