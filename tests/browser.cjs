const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const captureDirectory = resolve(".temp", process.env.CPU ? "cpu" : "gpu");
fs.mkdirSync(captureDirectory, { recursive: true });
const appHtml = pathToFileURL(resolve(process.env.APP_HTML || "dist/index.html")).href;
(async () => {
    const browser = await chromium.launch({
        channel: process.env.CHANNEL || "chrome",
        headless: true,
        args: process.env.CPU ? ["--disable-webgl"] : ["--enable-unsafe-swiftshader"],
    });
    const pageErrors = [];
    const page = await browser.newPage({
        viewport: { width: 1280, height: 760 },
        acceptDownloads: true,
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (error) => {
        pageErrors.push(error.message);
        console.error(error);
    });
    page.on("console", (message) => {
        if (message.type() === "error") {
            pageErrors.push(message.text());
            console.log("JS error", message.text().slice(0, 500));
        }
    });
    const locator = (selector) => page.locator(selector);
    const actionLocator = (actionName, dataId) =>
        locator(
            '[data-action="' +
                actionName +
                '"]' +
                (dataId !== undefined ? '[data-id="' + dataId + '"]' : ""),
        );
    const clickAction = (actionName, dataId) => actionLocator(actionName, dataId).first().click();
    const readText = (selector) => locator(selector).first().innerText();
    const checkText = async (selector, pattern) => assert.match(await readText(selector), pattern);
    const capture = async (name) => {
        await page.waitForTimeout(640);
        await page.screenshot({ path: resolve(captureDirectory, name + ".png") });
    };
    const fillField = async (fieldName, value) =>
        locator('dialog [name="' + fieldName + '"]').fill(value);
    const submitForm = () => locator("dialog [type=submit]").click();
    try {
        const externalRequests = [];
        page.on("request", (request) => {
            if (/^https?:/.test(request.url())) externalRequests.push(request.url());
        });
        await page.goto(appHtml);
        await page.waitForSelector(".row");
        await capture("laptop");
        assert.equal(await locator("#viewport canvas").count(), 1);
        assert.equal(
            await locator("#viewport canvas").getAttribute("data-renderer"),
            process.env.CPU ? "software" : "webgl",
        );
        if (process.env.CPU) await capture("software");
        await checkText(".counter", /^12$/);
        await clickAction("room");
        await checkText(".room-info", /31 × 18 × 3 cm/);
        await capture("finder");
        await clickAction("gap");
        await clickAction("measure");
        await fillField("w", "65");
        await checkText("#fit", /No clear/);
        await fillField("w", "8");
        await submitForm();
        await clickAction("place");
        await checkText(".counter", /13/);
        await clickAction("undo");
        await clickAction("room");
        await clickAction("try", "tablet");
        await clickAction("place");
        await checkText(".counter", /13/);
        await clickAction("undo");
        console.log("PASS room finder, custom test, one-click add and undo");
        await clickAction("mode", "apart");
        await capture("apart");
        await clickAction("mode", "top");
        await capture("top");
        const canvasBounds = await locator("#viewport canvas").boundingBox();
        await page.mouse.click(
            canvasBounds.x + canvasBounds.width * 0.29,
            canvasBounds.y + canvasBounds.height * 0.31,
        );
        await checkText("#focusCard", /Crewneck sweater/);
        await clickAction("deselect");
        await clickAction("mode", "packed");
        await page.waitForTimeout(550);
        const dragBounds = await locator("#viewport canvas").boundingBox();
        await page.mouse.move(
            dragBounds.x + 0.56 * dragBounds.width,
            dragBounds.y + dragBounds.height * 0.55,
        );
        await page.mouse.down();
        await page.mouse.move(
            dragBounds.x + 0.75 * dragBounds.width,
            dragBounds.y + 0.61 * dragBounds.height,
            {
                steps: 5,
            },
        );
        await page.mouse.up();
        await clickAction("reset");
        await clickAction("in");
        await checkText("#percent", /115/);
        await clickAction("normal");
        await clickAction("expand");
        assert.equal(await locator("aside").isVisible(), false);
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Locate Jeans" }).click();
        await checkText("#focusCard", /Lift Crewneck sweater/);
        await capture("reach");
        await clickAction("access");
        await checkText(".dbody", /Crewneck sweater/);
        await clickAction("close");
        await clickAction("pin");
        await checkText("#focusCard", /Reachable/);
        await clickAction("deselect");
        await clickAction("undo");
        await clickAction("redo");
        await clickAction("undo");
        await clickAction("guide");
        await capture("step");
        await clickAction("next");
        await checkText(".step-index", /Step 2/);
        await page.reload();
        await checkText(".panel-foot", /Resume/);
        await clickAction("guide");
        for (let stepIndex = 1; stepIndex < 12; stepIndex++) await clickAction("next");
        await checkText(".panel-head", /All packed/);
        await clickAction("restart");
        await clickAction("exit");
        console.log("PASS 3D views, interaction, retrieval and full guided packing");
        await clickAction("add");
        await capture("catalog");
        await locator("#query").fill("laptop");
        await clickAction("pick", "laptop");
        await fillField("kg", "2.3");
        await page.waitForTimeout(170);
        await checkText("#fit", /over limit/);
        await submitForm();
        await checkText(".issue", /over limit/);
        await clickAction("issues");
        await clickAction("compare");
        await capture("compare");
        await clickAction("preset", "3");
        await submitForm();
        await checkText("#caseName", /Large/);
        await page.getByRole("button", { name: "Edit Laptop" }).click();
        await clickAction("remove");
        await checkText(".counter", /^12$/);
        await clickAction("plans");
        await clickAction("create");
        await fillField("name", "Gear & <notes>");
        await submitForm();
        await checkText(".empty", /empty/);
        await clickAction("add");
        await clickAction("pick", "custom");
        await fillField("name", "Lens");
        await fillField("w", "11");
        await fillField("qty", "2");
        await submitForm();
        await clickAction("inc");
        await checkText(".counter", /3/);
        await clickAction("dec");
        await checkText(".counter", /2/);
        await clickAction("plans");
        await clickAction("rename");
        await fillField("name", "Photo trip");
        await submitForm();
        await checkText("#planName", /Photo trip/);
        await clickAction("plans");
        await clickAction("duplicate");
        await submitForm();
        await clickAction("plans");
        await clickAction("delete");
        await clickAction("confirm");
        await checkText("#planName", /^Photo trip$/);
        console.log("PASS live fit, item and bag editing, multiple plans");
        for (const extension of ["txt", "png", "json"]) {
            await clickAction("export");
            const downloadWait = page.waitForEvent("download");
            await clickAction(extension);
            const download = await downloadWait;
            const savedCopy = resolve(captureDirectory, "export." + extension);
            await download.saveAs(savedCopy);
            assert(fs.statSync(savedCopy).size > 100);
        }
        await locator("#import").setInputFiles(resolve(captureDirectory, "export.json"));
        await page.waitForTimeout(300);
        await checkText("#planName", /imported/);
        await page.evaluate(
            () =>
                (window.print = () => {
                    window.printed = true;
                }),
        );
        await clickAction("export");
        await clickAction("print");
        await page.waitForFunction(() => window.printed);
        await checkText("#printing", /Lens/);
        console.log("PASS PNG, list, plan, import and print content");
        await page.evaluate(() => localStorage.clear());
        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await page.waitForSelector(".row");
        await clickAction("select");
        await capture("phone-selected");
        await clickAction("deselect");
        await clickAction("add");
        await clickAction("pick", "power");
        await capture("phone-edit");
        await submitForm();
        await clickAction("undo");
        await clickAction("guide");
        await clickAction("next");
        await capture("phone-step");
        await clickAction("exit");
        for (const [width, height] of [
            [320, 660],
            [744, 1100],
            [960, 680],
            [1366, 768],
            [1920, 1080],
        ]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(200);
            const overflow = await page.evaluate(() => [
                document.documentElement.scrollWidth - innerWidth,
                document.documentElement.scrollHeight - innerHeight,
                document.querySelector(".rows").scrollWidth -
                    document.querySelector(".rows").clientWidth,
            ]);
            assert(
                overflow.every((amount) => amount <= 1),
                [width, height, overflow].join(" "),
            );
        }
        assert.deepEqual(pageErrors, []);
        assert.deepEqual(externalRequests, []);
        console.log("PASS mobile controls, viewport sweep and JS errors");
    } catch (error) {
        await capture("error");
        console.error(error.stack);
        process.exitCode = 1;
    } finally {
        await browser.close();
    }
})();
