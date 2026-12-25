"""Optional Chromium UI smoke test. Run while port 3040 is free."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:3040"
source = Path(__file__).resolve().parent


def start_server(workdir):
    process = subprocess.Popen(["node", "server.js"], cwd=workdir,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                               text=True)
    # Do not attach to another running server or stop unrelated processes.
    line = process.stdout.readline().strip()
    if line != URL:
        process.terminate()
        process.wait(timeout=5)
        raise RuntimeError("Unable to start own server: " + line)
    return process


def stop_server(process):
    if process.poll() is None:
        process.terminate()
        process.wait(timeout=5)


def main():
    with tempfile.TemporaryDirectory(prefix="baylog-browser-") as directory:
        for name in ("server.js", "store.js", "schema.sql", "index.html"):
            shutil.copy2(source / name, directory)
        process = start_server(directory)
        try:
            with sync_playwright() as play:
                executable = os.environ.get("CHROMIUM_PATH")
                options = {"headless": True}
                if executable:
                    options["executable_path"] = executable
                browser = play.chromium.launch(**options)
                page = browser.new_page(viewport={"width": 1100, "height": 900})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(URL)
                expect(page.locator("main")).to_contain_text("No matching orders")
                page.get_by_role("textbox", name="Vehicle tag").fill("DEMO @")
                page.get_by_role("textbox", name="Concern").fill("Oil service")
                page.get_by_role("button", name="Check in vehicle").click()
                expect(page.get_by_role("alert")).to_contain_text("Use letters")
                expect(page.locator("article")).to_have_count(0)
                page.get_by_role("textbox", name="Vehicle tag").fill("demo-17")
                page.get_by_role("button", name="Check in vehicle").click()
                expect(page.locator("article h2")).to_have_text("DEMO-17 / AED 0.00")
                expect(page.locator("#summary")).to_have_text("1 active")
                page.get_by_role("textbox", name="Vehicle tag").fill("DEMO-17")
                page.get_by_role("textbox", name="Concern").fill("Repeat service")
                page.get_by_role("button", name="Check in vehicle").click()
                expect(page.get_by_role("alert")).to_contain_text("Vehicle already checked in")
                page.get_by_role("button", name="Move to In service").click()
                expect(page.get_by_role("alert")).to_contain_text("Add parts")
                page.get_by_role("textbox", name="Item").fill("Filter")
                page.get_by_role("spinbutton", name="Quantity").fill("101")
                page.get_by_role("spinbutton", name="Unit price").fill("25.50")
                assert not page.get_by_role("spinbutton", name="Quantity").evaluate("element => element.validity.valid")
                page.get_by_role("button", name="Add line").click()
                expect(page.locator("article h2")).to_have_text("DEMO-17 / AED 0.00")
                page.get_by_role("spinbutton", name="Quantity").fill("2")
                page.get_by_role("spinbutton", name="Unit price").fill("1000000")
                assert not page.get_by_role("spinbutton", name="Unit price").evaluate("element => element.validity.valid")
                page.get_by_role("spinbutton", name="Unit price").fill("25.50")
                page.get_by_role("button", name="Add line").click()
                expect(page.locator("article h2")).to_have_text("DEMO-17 / AED 51.00")
                expect(page.locator("article li")).to_contain_text("Filter × 2")
                page.get_by_role("button", name="Move to In service").click()
                expect(page.locator("article small")).to_contain_text("In service")
                page.get_by_role("button", name="Move to Ready").click()
                expect(page.locator("article small")).to_contain_text("Ready")
                expect(page.get_by_role("button", name="Add line")).to_have_count(0)
                page.get_by_role("combobox", name="Stage").select_option("Checked in")
                expect(page.locator("main")).to_contain_text("No matching orders")
                page.get_by_role("combobox", name="Stage").select_option("Ready")
                expect(page.locator("article h2")).to_have_text("DEMO-17 / AED 51.00")
                page.get_by_role("searchbox", name="Search vehicles").fill("BAD")
                expect(page.locator("main")).to_contain_text("No matching orders")
                page.get_by_role("searchbox", name="Search vehicles").fill("demo")
                expect(page.locator("article")).to_have_count(1)
                page.get_by_role("button", name="Move to Collected").click()
                expect(page.locator("#summary")).to_have_text("0 active")
                page.get_by_role("combobox", name="Stage").select_option("")
                expect(page.locator("article small")).to_contain_text("Collected")
                expect(page.locator("article button")).to_have_count(0)
                stop_server(process)
                process = start_server(directory)
                page.reload()
                expect(page.locator("article h2")).to_have_text("DEMO-17 / AED 51.00")
                expect(page.locator("article small")).to_contain_text("Collected")
                page.get_by_role("textbox", name="Vehicle tag").fill("DEMO-17")
                page.get_by_role("textbox", name="Concern").fill("Follow-up")
                page.get_by_role("button", name="Check in vehicle").click()
                expect(page.locator("article")).to_have_count(2)
                expect(page.locator("#summary")).to_have_text("1 active")
                page.get_by_role("searchbox", name="Search vehicles").fill("DEMO")
                expect(page.locator("article")).to_have_count(2)
                assert errors == [], errors
                print("PASS: Chromium form, validation, workflow, filters, restart persistence and repeat visits; no uncaught page errors.")
                screenshot = os.environ.get("BAYLOG_SCREENSHOT")
                if screenshot:
                    page.screenshot(path=screenshot, full_page=True)
                browser.close()
        finally:
            stop_server(process)


if __name__ == "__main__":
    main()
