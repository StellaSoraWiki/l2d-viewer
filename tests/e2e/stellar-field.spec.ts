import { expect, test } from "@playwright/test";

test.describe("stellar-field", () => {
  test.beforeEach(async ({ page }) => {
    const fixture = "/l2d-viewer/field-test";
    await page.route(`**${fixture}`, route => route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">',
    }));
    await page.goto(fixture);
    await page.addScriptTag({ type: "module", url: "/l2d-viewer/src/components/field/field.ts" });
  });

  test("renders a labelled text input with start and end slots", async ({ page }) => {
    await page.setContent(`
      <stellar-field label="Name">
        <span slot="start">$</span>
        <button slot="end" type="button">Clear</button>
      </stellar-field>
    `);

    const field = page.locator("stellar-field");
    await expect(field.locator("input")).toHaveAccessibleName("Name");
    await expect(field.locator('[slot="start"]')).toBeVisible();
    await expect(field.locator('[slot="end"]')).toBeVisible();
  });

  test("delegates focus and exposes native input and change events", async ({ page }) => {
    await page.setContent(`
      <stellar-field aria-label="Amount" type="number" min="1" max="10" step="1"></stellar-field>
      <output></output>
    `);

    const field = page.locator("stellar-field");
    await field.evaluate((element) => {
      const output = document.querySelector("output")!;
      element.addEventListener("input", () => { output.textContent += "input "; });
      element.addEventListener("change", () => { output.textContent += "change"; });
      (element as HTMLElement).focus();
    });

    await expect(field.locator("input")).toBeFocused();
    await page.keyboard.press("5");
    await field.locator("input").blur();
    await expect(page.locator("output")).toHaveText("input change");
  });

  test("passes state and constraints to the native input", async ({ page }) => {
    await page.setContent(`
      <stellar-field
        type="number"
        value="2"
        disabled
        readonly
        required
        min="1"
        max="10"
        step="1"
      ></stellar-field>
    `);

    const input = page.locator("stellar-field input");
    await expect(input).toHaveValue("2");
    await expect(input).toBeDisabled();
    await expect(input).toHaveAttribute("readonly", "");
    await expect(input).toHaveAttribute("required", "");
    await expect(input).toHaveAttribute("min", "1");
    await expect(input).toHaveAttribute("max", "10");
    await expect(input).toHaveAttribute("step", "1");
  });

  test("scrubs in steps and keeps the icon active while editing", async ({ page, hasTouch }) => {
    // Keep the navigated document so the browser can grant pointer capture.
    await page.evaluate(markup => { document.body.innerHTML = markup; }, `
      <stellar-field aria-label="Amount" type="number" min="0" max="10" step="0.5" value="2">
        <span slot="start">#</span><span slot="end">%</span>
      </stellar-field>
    `);
    const field = page.locator("stellar-field");
    const input = field.getByRole("spinbutton", { name: "Amount" });
    const frame = field.locator('[part="field"]');
    await frame.evaluate(element => {
      Object.defineProperty(element, "requestPointerLock", { value: undefined });
      element.addEventListener("gotpointercapture", event => {
        if (event.target === element) element.setAttribute("data-captured-pointer", String(event.pointerId));
      });
      element.addEventListener("lostpointercapture", event => {
        if (event.target === element) element.removeAttribute("data-captured-pointer");
      });
      (element.getRootNode() as ShadowRoot).host.addEventListener("change", () => element.toggleAttribute("data-changed", true));
    });
    const box = (await input.boundingBox())!;
    const frameBox = (await frame.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;

    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await input.blur();

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 14, y);
    await expect(frame).toHaveAttribute("data-captured-pointer", /\d+/);
    await expect(input).toHaveValue("3.5");
    await page.mouse.move(frameBox.x + frameBox.width + 40, y);
    await expect(input).toHaveValue("10");
    await page.mouse.up();
    await expect(frame).not.toHaveAttribute("data-captured-pointer");
    await expect(frame).toHaveAttribute("data-changed");
    await expect(input).not.toBeFocused();

    await field.locator('[slot="end"]').click();
    await expect(input).toBeFocused();
    await input.press("ArrowDown");
    await expect(input).toHaveValue("9.5");

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y);
    await page.mouse.up();
    await expect(input).toHaveValue("9.5");

    const icon = (await field.locator('[slot="start"]').boundingBox())!;
    await page.mouse.move(icon.x + icon.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(icon.x + icon.width / 2 - 10, y);
    await expect(input).toHaveValue("8.5");
    await frame.evaluate(element => {
      element.removeAttribute("data-changed");
      element.releasePointerCapture(Number(element.getAttribute("data-captured-pointer")));
    });
    await page.mouse.move(x, y);
    await expect(frame).not.toHaveAttribute("data-captured-pointer");
    await expect(frame).toHaveAttribute("data-changed");
    await expect(input).toHaveValue("8.5");
    await page.mouse.up();
    await expect(input).toBeFocused();
    await input.blur();
    await input.click();
    await expect(input).toBeFocused();
    if (hasTouch) {
      await input.blur();
      await input.tap();
      await expect(input).toBeFocused();
    }
  });

  test("scrubs with relative movement under pointer lock and releases it", async ({ page, browserName, hasTouch }) => {
    test.skip(browserName !== "chromium" || hasTouch, "Exercises native desktop Chromium pointer lock");
    await page.evaluate(() => {
      document.body.innerHTML = '<stellar-field type="number" value="20" aria-label="Amount"></stellar-field>';
    });
    const field = page.locator("stellar-field");
    const input = field.getByRole("spinbutton");
    const frame = field.locator('[part="field"]');
    const box = (await input.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const isLocked = () => frame.evaluate(element => (element.getRootNode() as ShadowRoot).pointerLockElement === element);

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 12, y);
    await expect.poll(isLocked).toBe(true);
    await expect(input).toHaveValue("23");

    // CDP positions its mouse in viewport coordinates. Supply a relative delta.
    await frame.evaluate(element => {
      const movement = new MouseEvent("mousemove", { buttons: 1 });
      Object.defineProperty(movement, "movementX", { value: 40 });
      element.dispatchEvent(movement);
    });
    await expect(input).toHaveValue("33");
    await page.mouse.up();
    await expect.poll(isLocked).toBe(false);
    await expect(input).not.toBeFocused();

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 12, y);
    await expect.poll(isLocked).toBe(true);
    await page.evaluate(() => document.exitPointerLock());
    await expect.poll(isLocked).toBe(false);
    await page.mouse.move(x + 40, y);
    await page.mouse.up();
    await expect(input).toHaveValue("36");
  });

  test("scrubs compact opacity fields and leaves vertical touch scrolling native", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Uses Chromium touch input");
    await page.addScriptTag({ type: "module", url: "/l2d-viewer/src/components/layers-panel/layers-panel.ts" });
    await page.evaluate(markup => { document.body.innerHTML = markup; }, `
      <div style="width: 280px; height: 180px; overflow: auto">
        <stellar-layers-panel></stellar-layers-panel>
        <div style="height: 500px"></div>
      </div>
      <output></output>
    `);
    const panel = page.locator("stellar-layers-panel");
    await panel.evaluate(async (element) => {
      await customElements.whenDefined("stellar-layers-panel");
      Object.assign(element, { layers: [{ id: "layer", name: "Layer", opacity: 0.5, visible: true }] });
      element.addEventListener("layer-change", (event) => {
        document.querySelector("output")!.value = String((event as CustomEvent).detail.opacity);
      });
    });
    const input = panel.getByRole("spinbutton", { name: "Opacity percent for Layer" });
    const frame = panel.locator('[part="field"]');
    await frame.evaluate(element => {
      element.addEventListener("pointercancel", event => {
        if (event.target === element) element.toggleAttribute("data-pointer-canceled", true);
      });
      element.addEventListener("lostpointercapture", event => {
        if (event.target === element) element.toggleAttribute("data-capture-lost", true);
      });
    });
    await expect(input).toHaveValue("50");
    const icon = (await panel.locator(".opacity-icon").boundingBox())!;
    const x = Math.round(icon.x + icon.width / 2);
    const y = Math.round(icon.y + icon.height / 2);
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", dx = 0, dy = 0) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y: y + dy }] });

    await touch("touchStart");
    await touch("touchMove", -40);
    await expect(input).toHaveValue("40");
    await expect(page.locator("output")).toHaveText("0.4");
    await touch("touchEnd");
    await expect(frame).toHaveAttribute("data-capture-lost");
    await expect(input).not.toBeFocused();

    await touch("touchStart");
    await touch("touchEnd");
    await expect(input).toBeFocused();
    await input.blur();

    await frame.evaluate(element => element.removeAttribute("data-capture-lost"));
    await touch("touchStart");
    await touch("touchMove", 4, -20);
    await touch("touchMove", 4, -45);
    await touch("touchEnd");
    await expect(frame).toHaveAttribute("data-pointer-canceled");
    await expect(frame).toHaveAttribute("data-capture-lost");
    await expect.poll(() => panel.evaluate(element => element.parentElement!.scrollTop)).toBeGreaterThan(0);
    await expect(input).toHaveValue("40");
  });

  test("touch scrubbing reaches both bounds on a narrow viewport", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Uses Chromium touch input");
    await page.setViewportSize({ width: 320, height: 500 });
    await page.evaluate(() => {
      document.body.innerHTML = '<stellar-field style="display:block; margin-left: 180px; width: 120px" type="number" min="0" max="100" step="1" value="100" aria-label="Opacity"></stellar-field>';
    });
    const input = page.getByRole("spinbutton", { name: "Opacity" });
    const frame = page.locator('stellar-field [part="field"]');
    const box = (await frame.boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", position = x) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: position, y }] });

    await touch("touchStart");
    await touch("touchMove", 1);
    await expect(input).toHaveValue("0");
    await touch("touchEnd");
    await touch("touchStart");
    await touch("touchMove", 319);
    await expect(input).toHaveValue("100");
    await touch("touchEnd");
  });

  test("submits its value and participates in native validity", async ({ page }) => {
    await page.setContent(`
      <form id="form">
        <stellar-field name="amount" type="number" required min="1" max="10" value="2"></stellar-field>
      </form>
    `);

    const form = page.locator("form");
    const field = page.locator("stellar-field");
    await expect.poll(() => field.evaluate((element) => (element as HTMLElement).matches(":defined"))).toBe(true);
    await expect.poll(() => form.evaluate((element) => (element as HTMLFormElement).checkValidity())).toBe(true);

    const submitted = await form.evaluate((element) => {
      const data = new FormData(element as HTMLFormElement);
      return Array.from(data.entries());
    });
    expect(submitted).toEqual([["amount", "2"]]);

    await field.locator("input").fill("11");
    await expect.poll(() => form.evaluate((element) => !(element as HTMLFormElement).checkValidity())).toBe(true);
    await expect.poll(() => field.locator("input").evaluate((element) => !(element as HTMLInputElement).checkValidity())).toBe(true);
  });

  test("restores its initial value when its form is reset", async ({ page }) => {
    await page.setContent(`
      <form>
        <stellar-field name="name" value="Initial"></stellar-field>
        <button type="reset">Reset</button>
      </form>
    `);

    const input = page.locator("stellar-field input");
    await input.fill("Changed");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(input).toHaveValue("Initial");
  });

  test("follows a disabled fieldset without submitting a value", async ({ page }) => {
    await page.setContent(`
      <form>
        <fieldset disabled>
          <stellar-field name="amount" value="2"></stellar-field>
        </fieldset>
      </form>
    `);

    const field = page.locator("stellar-field");
    await expect(field.locator("input")).toBeDisabled();
    await expect(field).toHaveAttribute("data-fieldset-disabled", "");
    await expect.poll(async () => await field.evaluate((element) => new FormData(element.closest("form") as HTMLFormElement).has("amount"))).toBe(false);

    await page.locator("fieldset").evaluate((element) => { (element as HTMLFieldSetElement).disabled = false; });
    await expect(field.locator("input")).toBeEnabled();
    await expect(field).not.toHaveAttribute("data-fieldset-disabled", "");
  });

});
