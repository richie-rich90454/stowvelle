const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const dir = resolve(".temp", process.env.CPU ? "cpu" : "gpu");
fs.mkdirSync(dir, { recursive: true });
const file = pathToFileURL(resolve(process.env.APP_HTML || "dist/index.html")).href;
(async () => {
    const browser = await chromium.launch({
        channel: process.env.CHANNEL || "chrome",
        headless: true,
        args: process.env.CPU ? ["--disable-webgl"] : ["--enable-unsafe-swiftshader"],
    });
    const errors = [];
    const p = await browser.newPage({
        viewport: { width: 1280, height: 760 },
        acceptDownloads: true,
    });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => {
        errors.push(e.message);
        console.error(e);
    });
    p.on("console", (m) => {
        if (m.type() === "error") {
            errors.push(m.text());
            console.log("JS error", m.text().slice(0, 500));
        }
    });
    const loc = (s) => p.locator(s);
    const action = (id, key) =>
        loc('[data-action="' + id + '"]' + (key !== undefined ? '[data-id="' + key + '"]' : ""));
    const click = (id, key) => action(id, key).first().click();
    const txt = (s) => loc(s).first().innerText();
    const check = async (s, re) => assert.match(await txt(s), re);
    const shot = async (id) => {
        await p.waitForTimeout(640);
        await p.screenshot({ path: resolve(dir, id + ".png") });
    };
    const field = async (name, v) => loc('dialog [name="' + name + '"]').fill(v);
    const submit = () => loc("dialog [type=submit]").click();
    try {
        const external = [];
        p.on("request", (req) => {
            if (/^https?:/.test(req.url())) external.push(req.url());
        });
        await p.goto(file);
        await p.waitForSelector(".row");
        await shot("laptop");
        assert.equal(await loc("#viewport canvas").count(), 1);
        assert.equal(
            await loc("#viewport canvas").getAttribute("data-renderer"),
            process.env.CPU ? "software" : "webgl",
        );
        if (process.env.CPU) await shot("software");
        await check(".counter", /^12$/);
        await click("room");
        await check(".room-info", /31 × 18 × 3 cm/);
        await shot("finder");
        await click("gap");
        await click("measure");
        await field("w", "65");
        await check("#fit", /No clear/);
        await field("w", "8");
        await submit();
        await click("place");
        await check(".counter", /13/);
        await click("undo");
        await click("room");
        await click("try", "tablet");
        await click("place");
        await check(".counter", /13/);
        await click("undo");
        console.log("PASS room finder, custom test, one-click add and undo");
        await click("mode", "apart");
        await shot("apart");
        await click("mode", "top");
        await shot("top");
        const bounds = await loc("#viewport canvas").boundingBox();
        await p.mouse.click(bounds.x + bounds.width * 0.29, bounds.y + bounds.height * 0.31);
        await check("#focusCard", /Crewneck sweater/);
        await click("deselect");
        await click("mode", "packed");
        await p.waitForTimeout(550);
        const box = await loc("#viewport canvas").boundingBox();
        await p.mouse.move(box.x + 0.56 * box.width, box.y + box.height * 0.55);
        await p.mouse.down();
        await p.mouse.move(box.x + 0.75 * box.width, box.y + 0.61 * box.height, { steps: 5 });
        await p.mouse.up();
        await click("reset");
        await click("in");
        await check("#percent", /115/);
        await click("normal");
        await click("expand");
        assert.equal(await loc("aside").isVisible(), false);
        await p.keyboard.press("Escape");
        await p.getByRole("button", { name: "Locate Jeans" }).click();
        await check("#focusCard", /Lift Crewneck sweater/);
        await shot("reach");
        await click("access");
        await check(".dbody", /Crewneck sweater/);
        await click("close");
        await click("pin");
        await check("#focusCard", /Reachable/);
        await click("deselect");
        await click("undo");
        await click("redo");
        await click("undo");
        await click("guide");
        await shot("step");
        await click("next");
        await check(".step-index", /Step 2/);
        await p.reload();
        await check(".panel-foot", /Resume/);
        await click("guide");
        for (let i = 1; i < 12; i++) await click("next");
        await check(".panel-head", /All packed/);
        await click("restart");
        await click("exit");
        console.log("PASS 3D views, interaction, retrieval and full guided packing");
        await click("add");
        await shot("catalog");
        await loc("#query").fill("laptop");
        await click("pick", "laptop");
        await field("kg", "2.3");
        await p.waitForTimeout(170);
        await check("#fit", /over limit/);
        await submit();
        await check(".issue", /over limit/);
        await click("issues");
        await click("compare");
        await shot("compare");
        await click("preset", "3");
        await submit();
        await check("#caseName", /Large/);
        await p.getByRole("button", { name: "Edit Laptop" }).click();
        await click("remove");
        await check(".counter", /^12$/);
        await click("plans");
        await click("create");
        await field("name", "Gear & <notes>");
        await submit();
        await check(".empty", /empty/);
        await click("add");
        await click("pick", "custom");
        await field("name", "Lens");
        await field("w", "11");
        await field("qty", "2");
        await submit();
        await click("inc");
        await check(".counter", /3/);
        await click("dec");
        await check(".counter", /2/);
        await click("plans");
        await click("rename");
        await field("name", "Photo trip");
        await submit();
        await check("#planName", /Photo trip/);
        await click("plans");
        await click("duplicate");
        await submit();
        await click("plans");
        await click("delete");
        await click("confirm");
        await check("#planName", /^Photo trip$/);
        console.log("PASS live fit, item and bag editing, multiple plans");
        for (const ext of ["txt", "png", "json"]) {
            await click("export");
            const wait = p.waitForEvent("download");
            await click(ext);
            const file = await wait;
            const copy = resolve(dir, "export." + ext);
            await file.saveAs(copy);
            assert(fs.statSync(copy).size > 100);
        }
        await loc("#import").setInputFiles(resolve(dir, "export.json"));
        await p.waitForTimeout(300);
        await check("#planName", /imported/);
        await p.evaluate(
            () =>
                (window.print = () => {
                    window.printed = true;
                }),
        );
        await click("export");
        await click("print");
        await p.waitForFunction(() => window.printed);
        await check("#printing", /Lens/);
        console.log("PASS PNG, list, plan, import and print content");
        await p.evaluate(() => localStorage.clear());
        await p.setViewportSize({ width: 390, height: 844 });
        await p.reload();
        await p.waitForSelector(".row");
        await click("select");
        await shot("phone-selected");
        await click("deselect");
        await click("add");
        await click("pick", "power");
        await shot("phone-edit");
        await submit();
        await click("undo");
        await click("guide");
        await click("next");
        await shot("phone-step");
        await click("exit");
        for (const [width, height] of [
            [320, 660],
            [744, 1100],
            [960, 680],
            [1366, 768],
            [1920, 1080],
        ]) {
            await p.setViewportSize({ width, height });
            await p.waitForTimeout(200);
            const over = await p.evaluate(() => [
                document.documentElement.scrollWidth - innerWidth,
                document.documentElement.scrollHeight - innerHeight,
                document.querySelector(".rows").scrollWidth -
                    document.querySelector(".rows").clientWidth,
            ]);
            assert(
                over.every((x) => x <= 1),
                [width, height, over].join(" "),
            );
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(external, []);
        console.log("PASS mobile controls, viewport sweep and JS errors");
    } catch (e) {
        await shot("error");
        console.error(e.stack);
        process.exitCode = 1;
    } finally {
        await browser.close();
    }
})();
