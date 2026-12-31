"""Browser regression tests against a real local Socket.IO backend.

Run after building the server and building the client with
VITE_BACKEND_URL=http://127.0.0.1:3000. Start both before running this script.
"""
import os
import uuid

from playwright.sync_api import expect, sync_playwright

APP = os.environ.get("DEVJAM_TEST_URL", "http://127.0.0.1:5173")
room = "smoke-" + uuid.uuid4().hex
other_room = "other-" + uuid.uuid4().hex

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH") or None,
        headless=True,
        args=["--no-sandbox"],
    )
    errors = []

    def new_page():
        page = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        # The whiteboard must work even when its external CDN is unavailable.
        page.route("https://cdn.tldraw.com/**", lambda route: route.abort())
        # No calls to third-party code execution or AI services are required.
        page.route("**/api/v2/piston/runtimes", lambda route: route.fulfill(
            json=[{"language": "javascript", "version": "18.15.0", "aliases": ["js"]}]
        ))
        page.route("**/api/v2/piston/execute", lambda route: route.abort())
        page.goto(APP, wait_until="domcontentloaded")
        return page

    def join(page, name, room_id):
        page.get_by_placeholder("Room ID").fill(room_id)
        page.get_by_placeholder("Username").fill(name)
        page.get_by_role("button", name="Join", exact=True).click()
        expect(page).to_have_url(APP + "/editor/" + room_id, timeout=20000)
        expect(page.locator(".cm-content")).to_be_visible(timeout=20000)

    alice = new_page()
    join(alice, "Alice", room)
    alice.locator(".cm-content").fill("console.log('regression test')")

    bob = new_page()
    bob.goto(APP + "/editor/" + room, wait_until="domcontentloaded")
    expect(bob.get_by_placeholder("Room ID")).to_have_value(room, timeout=10000)
    join(bob, "Bob", room)
    expect(bob.locator(".cm-content")).to_contain_text("regression test", timeout=15000)
    # The initial peer snapshot must include Alice's locally edited file, not the starter content.
    alice.once("dialog", lambda dialog: dialog.accept("regression.js"))
    alice.get_by_title("Create File", exact=True).click()
    expect(bob.get_by_text("regression.js", exact=True).first).to_be_visible(timeout=15000)
    alice.locator(".cm-content").fill("const shared = 42")
    expect(bob.locator(".cm-content")).to_contain_text("const shared = 42", timeout=15000)

    alice.get_by_role("button", name="CHATS", exact=True).click()
    bob.get_by_role("button", name="CHATS", exact=True).click()
    alice.get_by_placeholder("Enter a message...").fill("room isolation regression")
    alice.get_by_placeholder("Enter a message...").press("Enter")
    expect(bob.get_by_text("room isolation regression", exact=True)).to_be_visible(timeout=10000)

    # A network error must restore the run button and surface an actionable message.
    alice.get_by_role("button", name="RUN", exact=True).click()
    alice.get_by_role("button", name="Run", exact=True).click()
    expect(alice.get_by_text("Code execution is unavailable.", exact=False)).to_be_visible(timeout=15000)
    expect(alice.get_by_role("button", name="Run", exact=True)).to_be_enabled()

    # The public execution service currently requires authorization.
    alice.route("**/api/v2/piston/execute", lambda route: route.fulfill(
        status=401, json={"message": "Whitelist only"}
    ))
    alice.get_by_role("button", name="Run", exact=True).click()
    expect(alice.get_by_text("The execution service requires authorization.", exact=False)).to_be_visible(timeout=10000)
    expect(alice.get_by_role("button", name="Run", exact=True)).to_be_enabled()

    # Verify the Copilot sends a currently supported model and can render a text response.
    def copilot_response(route):
        assert route.request.post_data_json["model"] == "openai-fast"
        route.fulfill(status=200, content_type="text/plain", body="console.log('copilot-smoke')")

    alice.route("https://text.pollinations.ai/**", copilot_response)
    alice.get_by_role("button", name="COPILOT", exact=True).click()
    alice.get_by_placeholder("What code do you want to generate?").fill("Show a simple log")
    alice.get_by_role("button", name="Generate Code", exact=True).click()
    expect(alice.get_by_text("console.log('copilot-smoke')", exact=True)).to_be_visible(timeout=15000)

    # The canvas must load with the patched tldraw transitive ID generator.
    alice.get_by_role("button", name="Switch to Drawing Mode").click()
    expect(alice.locator(".tl-container")).to_be_visible(timeout=15000)
    alice.get_by_role("button", name="Switch to Coding Mode").click()

    alice.get_by_role("button", name="CLIENTS", exact=True).click()
    alice.get_by_title("Leave Room", exact=True).click()
    expect(alice).to_have_url(APP + "/")
    join(alice, "Alice", other_room)
    expect(alice.locator(".cm-content")).to_contain_text("Hello world")
    expect(alice.get_by_text("regression.js", exact=True)).to_have_count(0)
    alice.get_by_role("button", name="CHATS", exact=True).click()
    expect(alice.get_by_text("room isolation regression", exact=True)).to_have_count(0)
    assert not errors, errors
    browser.close()
    print("PASS: room join, file snapshot and edits, chat, failed and unauthorized code execution, Copilot response, drawing mount, room-switch isolation")
