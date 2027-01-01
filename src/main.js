import {
    solve,
    uid,
    count,
    validate,
    blocking,
    product,
    newPlan,
    bags,
    catalog,
    MAX,
    spaces,
    findSpace,
    liters,
} from "./packing.js";
import { createStudio } from "./studio.js";
import { icon } from "./icons.js";
const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
const dialog = $("#dialog"),
    panel = $("#panel"),
    storeKey = "stowvelle-plans-v1";
const esc = (s) =>
    String(s).replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
const fmt = (n, k = 1) => Number(n.toFixed(k)).toString(),
    size = (i) => [i.w, i.d, i.h].map((v) => fmt(v, 2)).join(" × ") + " cm";
const weight = (kg) => (kg < 1 ? fmt(kg * 1000) + " g" : fmt(kg, 2) + " kg");
const many = (n, s = "item") => n + " " + s + (n === 1 ? "" : "s");
const btn = (act, contents, cls = "", id = "", label = "", disabled = false) =>
    `<button type="button" data-action="${act}" data-id="${esc(id)}" class="${cls}" ${label ? `title="${esc(label)}" aria-label="${esc(label)}"` : ""} ${disabled ? "disabled" : ""}>${contents}</button>`;
const ib = (act, ic, title, id = "", cls = "icon") => btn(act, icon(ic, 18), cls, id, title);
const glyph = (ic, cls = "") => `<span class="glyph ${cls}">${icon(ic)}</span>`;
const choice = (act, ic, title, sub, id = "", cls = "") =>
    btn(
        act,
        (ic ? glyph(ic) : "") +
            `<span class="desc"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>`,
        "choice " + cls,
        id,
    );
for (const i of $$("[data-i]")) i.outerHTML = icon(i.dataset.i);
let plans,
    active,
    r,
    view = "packed",
    focus = "",
    guide = false,
    undo = [],
    redo = [],
    saved = true,
    zoom = 1;
let room = false,
    gaps = [],
    ghost = null,
    extra = null;
const plan = () => plans.find((p) => p.id === active),
    item = (id) => plan().items.find((i) => i.id === id);
const snapshot = () => JSON.stringify({ active, plans });
let toastTimer;
function toast(msg) {
    $("#toast").textContent = msg;
    $("#toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("#toast").hidden = true), 3100);
}
function restore(state) {
    const v = JSON.parse(state);
    if (
        !Array.isArray(v.plans) ||
        !v.plans.length ||
        !v.plans.every((p) => /^[a-z0-9]+$/.test(p.id) && validate(p)) ||
        !v.plans.some((p) => p.id === v.active)
    )
        throw Error("Invalid save");
    active = v.active;
    plans = v.plans;
}
try {
    restore(localStorage.getItem(storeKey));
} catch {
    plans = [newPlan()];
    active = plans[0].id;
}
function save() {
    try {
        localStorage.setItem(storeKey, snapshot());
    } catch {
        if (saved) toast("Browser storage unavailable. Export a plan file to keep it.");
        saved = false;
        $("#save").innerHTML = icon("warn", 17) + "Session only";
    }
    $(".undo").disabled = !undo.length;
    $(".redo").disabled = !redo.length;
}
function change(fn, opts = {}) {
    const previous = snapshot();
    try {
        fn();
        validate(plan());
    } catch (err) {
        restore(previous);
        toast(err.message);
        return;
    }
    if (previous === snapshot()) return;
    undo.push(previous);
    if (undo.length > 50) undo.shift();
    redo = [];
    if (!opts.keepLayout) delete plan().slots;
    focus = "";
    guide = false;
    room = false;
    if (!opts.keepProgress) plan().done = 0;
    save();
    paint(opts);
}
function history(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    restore(from.pop());
    focus = "";
    guide = false;
    room = false;
    save();
    paint();
}
let studio;
try {
    studio = createStudio(
        $("#viewport"),
        (key) => {
            if (guide || room) return;
            focus = focus === key ? "" : key || "";
            updateView();
            const row = $(".chosen");
            if (row) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
        },
        (value) => {
            zoom = value;
            $("#percent").textContent = Math.round(zoom * 100) + "%";
        },
        (point) => {
            const el = $("#beacon");
            el.hidden = !point;
            if (point) {
                el.style.left = point[0] + "px";
                el.style.top = point[1] + "px";
                el.textContent = guide ? plan().done + 1 : "";
                el.className = guide ? "numbered" : room ? "measured" : "";
            }
        },
    );
} catch (err) {
    console.error(err);
}
if (!studio) {
    document.body.classList.add("no-gl");
    $("#viewport").innerHTML = '<div class="grid-view"></div>';
}
const thumbs = new Map();
function thumb(i) {
    const key = i.kind + i.color;
    if (!thumbs.has(key) && studio) {
        const src = studio.thumbnail(i.kind, i.color);
        thumbs.set(key, src);
        if (thumbs.size > 85) thumbs.delete(thumbs.keys().next().value);
    }
    return `<span class="preview">${thumbs.has(key) ? `<img alt="" draggable="false" src="${thumbs.get(key)}">` : `<span style="color:${i.color}">${icon("box", 28)}</span>`}</span>`;
}
function topFallback(opts) {
    const b = plan().bag,
        scale = Math.min(
            5,
            ($("#viewport").clientWidth * 0.74) / b.w,
            ($("#viewport").clientHeight * 0.65) / b.d,
        );
    const pieces = r.placed.filter(
        (p, j) => !opts.lift.includes(p.key) && (opts.step === -1 || j <= opts.step),
    );
    if (opts.gap) pieces.push({ ...opts.gap, id: "room", color: "#30cdae", name: "Free space" });
    const ys = [...new Set(pieces.map((p) => p.y))];
    if (!ys.length) ys.push(0);
    $(".grid-view").innerHTML = ys
        .map(
            (y) =>
                `<section><div class="small">${fmt(y)} cm from base</div><div class="grid-layer" style="width:${b.w * scale + 10}px;height:${b.d * scale + 10}px">${pieces
                    .filter((p) => p.y === y)
                    .map(
                        (p) =>
                            `<button title="${esc(p.name)}" class="${p.key === opts.selected ? "found" : ""}" data-id="${p.id}" data-action="select" style="--t:${p.color};top:${p.z * scale}px;left:${p.x * scale}px;width:${p.w * scale}px;height:${p.d * scale}px"><span>${esc(p.name)}</span></button>`,
                    )
                    .join("")}</div></section>`,
        )
        .join("");
}
function updateView(reset = false, animate = true) {
    $(".find").hidden = guide || room;
    const p = plan(),
        card = $("#focusCard"),
        note = $("#viewerNote"),
        sel = r.placed.find((q) => q.key === focus);
    const lift = sel ? blocking(sel, r.placed) : [];
    for (const button of $$(".modes button"))
        button.setAttribute("aria-pressed", button.dataset.id === view);
    card.hidden = true;
    note.hidden = true;
    if (!studio) {
        note.textContent = "WebGL is unavailable. Showing the layout by height.";
        note.hidden = false;
    } else if (view === "apart") {
        note.textContent = "Layers spread apart for inspection";
        note.hidden = false;
    }
    if (!guide && !room) {
        for (const row of $$(".row")) row.classList.toggle("chosen", row.dataset.row === sel?.id);
        if (sel) {
            card.hidden = false;
            const msg = lift.length
                ? `Lift ${lift.length === 1 ? esc(lift[0].name) : many(lift.length)} to reach this`
                : "Reachable from the top";
            card.innerHTML =
                thumb(sel) +
                `<div class="desc"><strong><span>${esc(sel.name)}${sel.qty > 1 ? " · " + (sel.copy + 1) : ""}</span></strong>${lift.length ? btn("access", msg, "access", sel.key) : `<small>${msg}</small>`}</div>` +
                btn(
                    "pin",
                    icon("pin", 16) + "First reach",
                    "secondary",
                    sel.id,
                    "Keep this within reach from the top",
                ) +
                ib("edit", "pen", "Edit item", sel.id) +
                ib("deselect", "x", "Clear selection");
            card.querySelector('[data-action="pin"]').setAttribute("aria-pressed", sel.first);
        }
    }
    const opts = {
        mode: view,
        reset,
        gap: room ? ghost : null,
        selected: guide ? r.placed[p.done]?.key : focus,
        lift: lift.map((x) => x.key),
        step: guide ? p.done : -1,
    };
    if (studio) studio.view(opts, animate);
    else topFallback(opts);
}
function metric(label, ic, num, den, unit, cls = "") {
    return `<div class="metric ${cls}"><div class="metric-title">${icon(ic, 16)}${label}</div><div class="amount"><b>${fmt(num, unit === "kg" ? 2 : 1)}</b><span>/ ${fmt(den, 2)} ${unit}</span></div><div class="track"><div style="width:${Math.min(100, (num / den) * 100)}%"></div></div></div>`;
}
function row(i) {
    const n = r.left.filter((j) => j.id === i.id).length;
    return `<div class="row" data-row="${i.id}">
    ${btn("select", thumb(i) + `<span class="desc"><strong><span>${esc(i.name)}</span>${i.first ? icon("pin", 15) : ""}</strong><small class="${n ? "bad" : ""}">${n ? n + " outside · " + size(i) : size(i) + " · " + weight(i.kg)}</small></span>`, "row-main", i.id, `Locate ${i.name}${i.qty > 1 ? " (click again to cycle)" : ""}`)}
    <div class="qty">${btn("dec", icon("minus", 15), "", i.id, "Decrease " + i.name)}<span>${i.qty}</span>${btn("inc", icon("plus", 15), "", i.id, "Increase " + i.name, count(plan().items) >= MAX)}</div>
    ${ib("edit", "more", "Edit " + i.name, i.id, "row-more")}
  </div>`;
}
function issue(result, b) {
    const problems = [];
    if (result.left.length) problems.push(many(result.left.length) + " outside");
    if (result.over) problems.push(fmt(result.total - b.limit, 3) + " kg over limit");
    if (result.blocked) problems.push(result.blocked + " pinned but covered");
    return problems.join(" · ");
}
function renderList(noScroll) {
    const p = plan(),
        n = count(p.items),
        error = issue(r, p.bag),
        offset = noScroll ? $(".rows")?.scrollTop : 0;
    panel.innerHTML = `<div class="panel-head"><h2>Packing list <span class="counter">${n}</span></h2>${btn("add", icon("plus", 17) + "Add item", "primary add", "", "", n >= MAX)}</div>
  <div class="metrics">${metric("Volume", "box", r.used, r.capacity, "L")}${metric("Weight", "weight", r.total, p.bag.limit, "kg", "mass" + (r.over ? " warn" : ""))}</div>
  ${error ? btn("issues", icon("warn", 17) + error, "issue") : ""}
  ${n ? `<div class="rows">${p.items.map(row).join("")}</div>` : `<div class="empty">${icon("bag", 44)}<h3>Your bag is empty</h3><p>Add a piece from the catalog or enter the dimensions of your own item.</p></div>`}
  <div class="panel-foot">${btn(error ? "issues" : !n ? "add" : "guide", error ? icon("warn", 19) + "Review fit" : !n ? icon("plus", 19) + "Add your first item" : icon("play", 19) + (p.done >= r.placed.length ? "Review packing" : p.done ? "Resume packing" : "Start packing"), "primary")}</div>`;
    if (offset && $(".rows")) $(".rows").scrollTop = offset;
}
function paint(opts = {}) {
    const p = plan();
    r = solve(p);
    if (!Number.isInteger(p.done) || p.done < 0 || p.done > r.placed.length) p.done = 0;
    $("#planName").textContent = p.name;
    $("#caseName").textContent = p.bag.name;
    $("#caseSize").textContent = size(p.bag);
    studio?.load(p, r);
    renderList(!opts.reset);
    updateView(!!opts.reset, !opts.initial);
}
const loc = (q, b) =>
    [
        q.z + q.d * 0.5 < b.d * 0.35 ? "back" : q.z + q.d * 0.5 > b.d * 0.65 ? "front" : "middle",
        q.x + q.w * 0.5 < b.w * 0.35 ? "left" : q.x + q.w * 0.5 > b.w * 0.65 ? "right" : "center",
    ].join(" ");
function showStep() {
    $("#toast").hidden = true;
    focus = "";
    guide = true;
    const p = plan(),
        total = r.placed.length,
        k = p.done,
        now = r.placed[k];
    const under = now
        ? r.placed.filter(
              (q) =>
                  Math.abs(q.y + q.h - now.y) < 0.0001 &&
                  q.x < now.x + now.w &&
                  q.x + q.w > now.x &&
                  q.z < now.z + now.d &&
                  q.z + q.d > now.z,
          )
        : [];
    const where = now
        ? `Place it in the ${loc(now, p.bag)}, ${under.length ? "on " + [...new Set(under.map((q) => esc(q.name)))].join(" and ") : "on the base"}. ${now.turned ? "Turn it 90° in the bag. " : ""}${now.first ? "Keep the space above it clear." : ""}`
        : "";
    panel.innerHTML = `<div class="panel-head"><h2>${now ? "Packing guide" : "All packed"}</h2>${ib("exit", "x", "Close guide")}</div>
  <div class="step"><div class="step-index">${now ? `Step ${k + 1} of ${total}` : icon("checked", 18) + " " + total + " of " + total + " packed"}</div><div class="track"><div style="width:${(k / total) * 100}%"></div></div>
  <h3>${now ? esc(now.name) : esc(p.name)}</h3><p>${now ? where : `${fmt(r.total, 2)} kg including your bag. You have ${fmt(Math.max(0, p.bag.limit - r.total), 2)} kg left under your limit.`}</p></div>
  <div class="rows checklist">${r.placed.map((q, j) => `<div class="row ${j === k ? "chosen" : j < k ? "done" : ""}">${btn("jump", `<span class="number">${j < k ? icon("check", 16) : j + 1}</span>` + thumb(q) + `<span class="desc"><strong><span>${esc(q.name)}${q.qty > 1 ? " · " + (q.copy + 1) : ""}</span></strong><small>${loc(q, p.bag)} · ${size(q)}</small></span>`, "row-main", String(j), "Go to step " + (j + 1))}</div>`).join("")}</div>
  <div class="panel-foot">${btn(k ? "back" : "exit", k ? "Back" : "Exit", "secondary")}${btn(now ? "next" : "restart", now ? icon("check", 19) + "Mark packed" : "Pack again", "primary")}</div>`;
    updateView();
    $(".checklist .chosen")?.scrollIntoView({ block: "nearest" });
}
function jump(to) {
    plan().done = Math.min(r.placed.length, Math.max(0, to));
    save();
    showStep();
}
function exit() {
    guide = false;
    room = false;
    renderList(true);
    updateView();
}
function close() {
    dialog.close();
    dialog.innerHTML = "";
    dialog.oninput = dialog.onsubmit = null;
}
function modal(title, body, foot = "", submit = null) {
    dialog.innerHTML = `<form><div class="dhead"><h2 id="dtitle">${esc(title)}</h2>${ib("close", "x", "Close")}</div><div class="dbody">${body}</div>${foot ? `<div class="dfoot">${foot}</div>` : ""}</form>`;
    dialog.setAttribute("aria-labelledby", "dtitle");
    dialog.oninput = null;
    dialog.onsubmit = (e) => {
        e.preventDefault();
        submit?.(e.target);
    };
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector("[autofocus]")?.focus();
}
const submit = (text) => `<button class="primary" type="submit">${text}</button>`;
const spacer = '<span class="spacer"></span>',
    rule = '<div class="rule"></div>';
function field(key, label, value, lo, hi, step = 0.1) {
    return `<label class="field">${label}<input name="${key}" ${lo === undefined ? 'type="text" required maxlength="48" pattern=".*\\S.*"' : `type="number" inputmode="decimal" required min="${lo}" max="${hi}" step="${step}"`} value="${esc(value)}"></label>`;
}
function dimensions(o, isBag = false) {
    return `<div class="fields">${["w", "d", "h"].map((k, i) => field(k, ["Length", "Width", "Height"][i] + " (cm)", o[k], isBag ? 3 : 0.1, 200, 0.01)).join("")}</div>`;
}
function readFields(f, o) {
    const d = new FormData(f);
    for (const key of ["w", "d", "h", "kg", "limit", "qty"])
        if (d.has(key)) o[key] = Number(d.get(key));
    if (d.has("name")) o.name = d.get("name").trim();
    if (d.has("color")) {
        o.color = d.get("color");
        o.first = d.has("first");
        o.turn = d.has("turn");
    }
    if (d.has("type")) o.type = d.get("type");
    return o;
}
function summary(test) {
    const b = test.bag,
        q = solve(test),
        error = issue(q, b);
    return `<div class="fit ${error ? "bad" : ""}">${icon(error ? "warn" : "checked", 17)}<span>${error || "Everything fits"} · ${fmt(q.capacity - q.used)} L free · ${fmt(q.total, 2)} kg total</span></div>`;
}
function live(fn) {
    let t;
    dialog.oninput = () => {
        clearTimeout(t);
        const target = $("#fit"),
            form = dialog.querySelector("form");
        if (!form.checkValidity()) {
            target.innerHTML = "";
            return;
        }
        t = setTimeout(() => {
            if (target.isConnected) target.innerHTML = summary(fn(form));
        }, 110);
    };
    dialog.oninput();
}
let category = "All";
function browse() {
    const q = $("#query").value.trim().toLowerCase();
    $("#catalog").innerHTML =
        catalog
            .filter(
                (i) =>
                    i.kind !== "custom" &&
                    (category === "All" || category === i.category) &&
                    i.name.toLowerCase().includes(q),
            )
            .map((i) =>
                btn(
                    "pick",
                    thumb(i) +
                        `<span class="desc"><strong>${i.name}</strong><small>${weight(i.kg)}</small></span>`,
                    "choice",
                    i.kind,
                ),
            )
            .join("") || "<p>No matches. Add a custom item below.</p>";
    for (const c of $$(".cat button")) c.classList.toggle("active", c.dataset.id === category);
}
function add() {
    category = "All";
    modal(
        "Add item",
        `<label class="search">${icon("search", 18)}<input id="query" type="search" placeholder="Search items" aria-label="Search items"></label>
  <div class="cat">${["All", "Clothing", "Tech", "Travel"].map((s) => btn("category", s, "", s)).join("")}</div><div class="catalog" id="catalog"></div>`,
        btn("pick", icon("plus", 18) + "Custom item", "primary", "custom"),
    );
    browse();
    $("#query").oninput = browse;
}
function edit(i, fresh = false) {
    $("#toast").hidden = true;
    const max = MAX - count(plan().items) + (fresh ? 0 : i.qty);
    const get = (f) => {
        const result = readFields(f, { ...i });
        const p = structuredClone(plan());
        if (fresh) p.items.push(result);
        else p.items[p.items.findIndex((o) => o.id === i.id)] = result;
        return p;
    };
    modal(
        fresh ? "New item" : "Edit item",
        `<div class="fields">${field("name", "Item name", i.name)}<label class="field swatch">Color<input name="color" type="color" value="${i.color}"></label></div>
    ${dimensions(i)}
    <div class="fields">${field("kg", "Weight each (kg)", i.kg, 0, 150, 0.001)}${field("qty", "Quantity", i.qty, 1, max, 1)}</div>
    <label class="check"><input name="first" type="checkbox" ${i.first ? "checked" : ""}>First reach · keep on top ${icon("pin", 16)}</label>
    <label class="check"><input name="turn" type="checkbox" ${i.turn ? "checked" : ""}>Allow a 90° turn on the base</label>
    <div id="fit"></div>`,
        (fresh
            ? btn("add", "Catalog", "soft")
            : btn("remove", icon("trash", 17) + "Remove", "text-danger", i.id)) +
            spacer +
            submit(fresh ? "Add to list" : "Save changes"),
        (f) => {
            const p = get(f);
            close();
            change(() => (plan().items = p.items));
            if (fresh) {
                $(".rows").scrollTop = $(".rows").scrollHeight;
                if (!r.left.length) toast("Added to your packing list");
            }
        },
    );
    live(get);
}
function bagDialog(bag = plan().bag) {
    const get = (f) => ({ ...plan(), bag: readFields(f, { ...bag }) });
    modal(
        "Bag settings",
        field("name", "Bag name", bag.name) +
            `<label class="field">Container<select name="type">${[
                ["case", "Suitcase"],
                ["bag", "Soft bag"],
                ["box", "Box"],
                ["drawer", "Drawer"],
            ]
                .map(
                    ([id, n]) =>
                        `<option value="${id}" ${id === bag.type ? "selected" : ""}>${n}</option>`,
                )
                .join("")}</select></label>
    <p style="margin:0 0 12px">Measure the usable space inside, with the lid closed.</p>
    ${dimensions(bag, true)}
    <div class="fields">${field("kg", "Empty weight (kg)", bag.kg, 0, 150, 0.001)}${field("limit", "Weight limit (kg)", bag.limit, 0.1, 300, 0.01)}</div><div id="fit"></div>`,
        btn("compare", icon("layers", 17) + "Compare sizes", "secondary") +
            spacer +
            submit("Apply"),
        (f) => {
            const b = get(f).bag;
            close();
            change(() => (plan().bag = b), { reset: true });
        },
    );
    live(get);
}
function compare() {
    const options = bags
        .map((bag, j) => {
            const q = solve({ ...plan(), bag }),
                reason = issue(q, bag);
            return { j, bag, q, reason };
        })
        .sort((a, b) => a.q.capacity - b.q.capacity);
    modal(
        "Compare sizes",
        `<p>Test the same list in six containers. Choose a starting size to adjust the measurements.</p>${rule}` +
            options
                .map(({ j, bag, q, reason }) =>
                    btn(
                        "preset",
                        glyph(reason ? "warn" : "checked", reason ? "warn" : "") +
                            `<div class="desc"><strong>${bag.name} · ${fmt(q.capacity)} L</strong><small>${size(bag)} · ${bag.limit} kg limit</small><small>${reason || "Fits with " + fmt(q.capacity - q.used) + " L free"}</small></div>`,
                        "choice",
                        j,
                    ),
                )
                .join(""),
        btn("bag", "Back", "secondary"),
    );
}

function access(key) {
    const q = r.placed.find((i) => i.key === key);
    if (!q) return;
    const order = blocking(q, r.placed);
    const show = (i, n) =>
        '<div class="choice">' +
        thumb(i) +
        '<span class="desc"><strong>' +
        n +
        ". " +
        esc(i.name) +
        (i.qty > 1 ? " (" + (i.copy + 1) + ")" : "") +
        "</strong><small>" +
        loc(i, plan().bag) +
        " · " +
        fmt(i.y, 2) +
        " cm above the base</small></span></div>";
    modal(
        "Reach " + q.name,
        "<p>Lift these pieces in order. Put them back in reverse order.</p>" +
            order.map((i, n) => show(i, n + 1)).join("") +
            rule +
            show(q, order.length + 1),
        btn("close", "Close", "secondary") +
            btn("pin", icon("pin", 17) + (q.first ? "Remove pin" : "Keep on top"), "primary", q.id),
    );
}
function issues() {
    const p = plan(),
        b = p.bag;
    let parts = "";
    if (r.left.length) {
        parts +=
            "<h3>Outside the bag</h3><p>The planner could not place every piece with enough support. Try a different size, allow a quarter turn, or remove an item.</p>";
        for (const i of p.items) {
            const q = r.left.filter((j) => j.id === i.id).length;
            if (q) parts += choice("edit", "pen", i.name + " × " + q, size(i), i.id);
        }
    }
    if (r.over)
        parts += `<h3>Above the weight limit</h3><p>All listed items plus the empty container weigh ${fmt(r.total, 3)} kg. Remove at least ${fmt(r.total - b.limit, 3)} kg to meet the ${b.limit} kg limit.</p>`;
    if (r.blocked) {
        parts +=
            "<h3>First reach conflicts</h3><p>These items are covered. Choose which pins to keep or try a bigger container.</p>";
        const ids = new Set(
            r.placed.filter((i) => i.first && blocking(i, r.placed).length).map((i) => i.id),
        );
        for (const id of ids)
            parts += choice("pin", "pin", "Unpin " + item(id).name, "Allow other items on top", id);
    }
    modal(
        "Review fit",
        parts,
        btn("bag", "Bag settings", "secondary") + btn("compare", "Compare sizes", "primary"),
    );
}
function listPlans() {
    modal(
        "Your plans",
        plans
            .map((p) =>
                choice(
                    "switch",
                    p.id === active ? "checked" : "folder",
                    p.name,
                    p.bag.name +
                        " · " +
                        many(count(p.items)) +
                        (p.done ? " · " + p.done + " packed" : ""),
                    p.id,
                    p.id === active ? "active" : "",
                ),
            )
            .join("") +
            rule +
            choice("rename", "pen", "Rename plan", plan().name) +
            choice(
                "duplicate",
                "copy",
                "Duplicate plan",
                "Keep the original and try a new layout",
            ) +
            (plans.length > 1 ? choice("delete", "trash", "Delete this plan", plan().name) : "") +
            choice("import", "download", "Import plan", "Open a Stowvelle JSON file") +
            choice("help", "help", "Help and shortcuts", "How First reach and fit estimates work") +
            (redo.length ? choice("redo", "redo", "Redo", "Restore your last undone change") : "") +
            (undo.length ? choice("undo", "undo", "Undo", "Revert the last change") : ""),
        btn("create", icon("plus", 18) + "New plan", "primary"),
    );
}
function namePlan(mode) {
    const p = plan(),
        isNew = mode === "create";
    const label = mode === "rename" ? "Rename plan" : isNew ? "New plan" : "Duplicate plan";
    modal(
        label,
        field(
            "name",
            "Plan name",
            mode === "rename" ? p.name : isNew ? "" : p.name.slice(0, 41) + " copy",
        ) +
            (isNew
                ? `<label class="field">Start with<select name="preset">${bags.map((b, i) => `<option value="${i}">Empty ${b.name.toLowerCase()} · ${size(b)}</option>`).join("")}<option value="demo">Kyoto weekend example</option></select></label>`
                : ""),
        btn("plans", "Back", "secondary") + submit(isNew ? "Create plan" : "Save"),
        (form) => {
            const data = new FormData(form),
                name = data.get("name").trim(),
                preset = data.get("preset");
            if (!name) return;
            close();
            if (mode === "rename") {
                change(() => (p.name = name), { keepProgress: true, keepLayout: true });
                return;
            }
            const copy = isNew
                ? newPlan(name, preset === "demo" ? 0 : Number(preset), preset === "demo")
                : { ...structuredClone(p), name, id: uid() };
            change(
                () => {
                    plans.unshift(copy);
                    active = copy.id;
                },
                { reset: true, keepLayout: true },
            );
        },
    );
    dialog.querySelector("input").focus();
}
function selectPlan(id) {
    active = id;
    focus = "";
    guide = false;
    room = false;
    view = "packed";
    close();
    save();
    paint({ reset: true });
}
function help() {
    modal(
        "Using Stowvelle",
        `<h3>Start with your own measurements</h3>
    <p>Open the plan menu in the header to start fresh. Use the pencil beside the bag name to set its internal dimensions, empty weight and total weight limit. The examples are estimates.</p>
    <h3>Find an item</h3><p>Tap a model or a row to lift it into view. Items above it temporarily disappear. Tap the same row again to cycle through copies. The three dots open measurements, color and quantity.</p>
    <h3>First reach</h3><p>Pin what you need first. The planner tries to leave a clear path straight up. A warning means it could not satisfy every pin, fit or weight limit.</p>
    <h3>Find room</h3><p>See the largest flat, clear gap above your items. Cycle through other gaps or preview an extra item. First reach pins stay clear. Adding here preserves the layout until you edit the bag or list.</p>
    <h3>Read the layout</h3><p>Length runs left to right in Top view, width runs back to front, and height runs up. The front is the handle side. The open case shows the lower half of the shell, with the lid removed. Exploded view separates layers for inspection.</p>
    <h3>What the numbers mean</h3><p>Volume counts the rectangular space occupied by placed items. Total weight includes the container and everything on the list. Free space can be split into unusable gaps.</p>
    <p>Up to ${MAX} pieces per plan. The planner tests several orders and flat rotations, allowing at most 15% overhang. It cannot guarantee a perfect fit or model compression, tapered corners or fragile items. Check actual fit before travel.</p>
    <h3>Save and share</h3><p>Plans stay in this browser on this device. Export a plan file for a backup or a transfer. Changing the list or bag resets packing progress.</p>
    <h3>Controls</h3><p>Drag to orbit. Pinch or scroll to zoom. Use 1, 2 and 3 for views, R to reset, F to expand, and Esc to close. Ctrl or ⌘ Z undoes edits.</p>`,
        btn("close", "Got it", "primary"),
    );
}
function exportsDialog() {
    modal(
        "Export plan",
        choice("png", "image", "Save image", "PNG of the current view") +
            choice(
                "print",
                "print",
                "Print or save PDF",
                "Illustrated packing order with dimensions and weights",
            ) +
            choice("txt", "list", "Save checklist", "Plain text for a notes app") +
            choice(
                "json",
                "file",
                "Save plan file",
                "Editable JSON for another device or a backup",
            ) +
            rule +
            choice("import", "download", "Import a plan", "Add a saved file to this browser"),
    );
}
const cleanFile = () =>
    plan()
        .name.replace(/[\\/:*?"<>|]/g, "-")
        .slice(0, 48) + " - Stowvelle";
function download(blob, ext) {
    const a = document.createElement("a"),
        url = URL.createObjectURL(blob);
    a.href = url;
    a.download = cleanFile() + "." + ext;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    close();
}
function drawPlan() {
    if (studio) return studio.snapshot();
    const c = document.createElement("canvas"),
        g = c.getContext("2d"),
        b = plan().bag;
    c.width = 1152;
    c.height = 866;
    const s = Math.min(1120 / b.w, 840 / b.d);
    g.translate((1152 - b.w * s) / 2, (866 - b.d * s) / 2);
    g.fillStyle = "#d5deeb";
    g.fillRect(0, 0, s * b.w, s * b.d);
    for (const p of r.placed) {
        g.fillStyle = p.color;
        g.fillRect(p.x * s, p.z * s, p.w * s, p.d * s);
        g.font = "bold 21px Arial";
        g.fillStyle = "#111";
        g.fillText(p.name, p.x * s + 6, p.z * s + 28, Math.max(1, p.w * s - 12));
    }
    return c.toDataURL();
}
function summaryLines() {
    const b = plan().bag;
    return [
        plan().name + " · Stowvelle",
        b.name +
            " · " +
            size(b) +
            " · " +
            fmt(r.used) +
            " / " +
            fmt(r.capacity) +
            " L placed · " +
            fmt(r.total, 2) +
            " / " +
            b.limit +
            " kg listed",
        issue(r, b) || "All listed items placed",
        "Packing order (front is the handle side)",
    ];
}
async function exportImage() {
    const img = new Image();
    img.src = drawPlan();
    await img.decode();
    const c = document.createElement("canvas"),
        ctx = c.getContext("2d"),
        width = (c.width = Math.max(1280, img.width));
    c.height = (width * img.height) / img.width + 170;
    ctx.fillStyle = "#f4f6fa";
    ctx.fillRect(0, 0, width, c.height);
    ctx.drawImage(img, 0, 92, width, c.height - 170);
    ctx.fillStyle = "#1c2438";
    ctx.font = "bold 40px Stow, Arial";
    ctx.fillText(summaryLines()[0], 48, 68, width - 96);
    ctx.font = "24px Stow, Arial";
    ctx.fillText(summaryLines()[1], 48, c.height - 40, width - 96);
    c.toBlob((blob) => {
        if (blob) download(blob, "png");
        else toast("Unable to render image");
    });
}
function checklist() {
    const p = plan(),
        text = summaryLines().concat(
            r.placed.map(
                (i, j) =>
                    `[${j < p.done ? "x" : " "}] ${j + 1}. ${i.name} · ${size(i)} · ${weight(i.kg)} · ${loc(i, p.bag)} · ${fmt(i.y, 2)} cm above base${i.first ? " · First reach" : ""}`,
            ),
            r.left.map((i) => "Outside: " + i.name),
        );
    download(new Blob([text.join("\r\n")], { type: "text/plain;charset=utf-8" }), "txt");
}
async function printPlan() {
    close();
    const p = plan(),
        lines = summaryLines();
    $("#printing").innerHTML =
        `<h2>${esc(lines[0])}</h2><p>${esc(lines[1])} · ${esc(lines[2])}</p><img alt="Current view" src="${drawPlan()}"><p>${lines[3]}</p>
    <table><thead><tr><th>Step</th><th>Item</th><th>L × W × H</th><th>Weight</th><th>Position</th><th>Above base</th></tr></thead><tbody>${[
        ...r.placed,
        ...r.left,
    ]
        .map((i, j) => {
            const placed = j < r.placed.length;
            return `<tr><td>${placed ? (j < p.done ? "✓ " : "□ ") + (j + 1) : "—"}</td><td>${esc(i.name)}${i.first ? " *" : ""}</td><td>${size(i)}</td><td>${weight(i.kg)}</td><td>${placed ? loc(i, p.bag) : "Outside"}</td><td>${placed ? fmt(i.y, 2) + " cm" : "—"}</td></tr>`;
        })
        .join(
            "",
        )}</tbody></table><p>* First reach. Estimates use rectangular envelopes and include ${weight(p.bag.kg)} of empty container weight.</p>`;
    await $("#printing img").decode();
    window.print();
}
function exportJson() {
    download(
        new Blob([JSON.stringify({ stowvelle: 1, plan: plan() }, null, 2)], {
            type: "application/json",
        }),
        "json",
    );
}
$("#import").onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = "";
    try {
        if (f.size > 150000) throw Error();
        const data = JSON.parse(await f.text());
        if (data.stowvelle !== 1) throw Error();
        const p = validate(data.plan);
        p.id = uid();
        p.items = p.items.map((i) => ({ ...product(i.kind), ...i }));
        if (plans.some((q) => q.name === p.name)) p.name = p.name.slice(0, 37) + " (imported)";
        const done = p.done;
        change(
            () => {
                plans.unshift(p);
                active = p.id;
            },
            { reset: true, keepLayout: true },
        );
        jumpToSaved(done);
        toast("Imported " + p.name);
    } catch {
        toast("Could not open that file. Choose a Stowvelle plan JSON.");
    }
};
function jumpToSaved(done) {
    plan().done = Number.isInteger(done) && done >= 0 && done <= r.placed.length ? done : 0;
    save();
    renderList();
}
function qty(id, delta) {
    const i = item(id);
    if (!i) return;
    if (delta > 0 && count(plan().items) >= MAX) {
        toast("The limit is " + MAX + " items per plan");
        return;
    }
    if (i.qty + delta === 0) {
        remove(id);
        return;
    }
    change(() => (i.qty += delta));
}
function remove(id) {
    const i = item(id);
    close();
    change(() => (plan().items = plan().items.filter((q) => q.id !== id)));
    toast(i.name + " removed · Undo to restore");
}
function select(id) {
    if (guide || room) return;
    const candidates = r.placed.filter((q) => q.id === id).sort((a, b) => b.y - a.y);
    if (!candidates.length) {
        edit(item(id));
        return;
    }
    const prev = candidates.findIndex((q) => q.key === focus);
    focus = prev + 1 >= candidates.length ? "" : candidates[prev + 1].key;
    updateView();
}
function pin(id) {
    close();
    const i = item(id);
    change(() => (i.first = !i.first));
    const q = r.placed.find((q) => q.id === id);
    if (q) {
        focus = q.key;
        updateView();
    }
    toast(
        !i.first
            ? "First reach off"
            : !q
              ? "Pinned item is outside the bag"
              : blocking(q, r.placed).length
                ? "Pinned, but still covered. Review fit."
                : "Pinned within reach",
    );
}
function mode(id) {
    view = id;
    updateView(true);
}
function expand() {
    const full = document.body.classList.toggle("full");
    $(".expand").innerHTML = icon(full ? "shrink" : "expand");
    $(".expand").setAttribute("aria-label", full ? "Show packing list" : "Expand workspace");
    $(".expand").title = full ? "Show packing list (F)" : "Expand workspace (F)";
    if (!studio) updateView();
}
const actions = {
    mode,
    select,
    pin,
    access,
    expand,
    add,
    remove,
    compare,
    issues,
    help,
    close,
    room: findRoom,
    try: tryItem,
    measure: measure,
    place: place,
    bag: () => bagDialog(),
    preset: (id) => bagDialog({ ...bags[id] }),
    edit: (id) => edit(item(id)),
    category: (id) => {
        category = id;
        browse();
    },
    pick: (id) => edit({ ...product(id), id: uid() }, true),
    inc: (id) => qty(id, 1),
    dec: (id) => qty(id, -1),
    deselect: () => {
        focus = "";
        updateView();
    },
    out: () => studio?.zoom(-0.15),
    in: () => studio?.zoom(0.15),
    normal: () => studio?.zoom(0),
    reset: () => {
        focus = "";
        updateView(true);
    },
    undo: () => {
        close();
        history(undo, redo);
    },
    redo: () => {
        close();
        history(redo, undo);
    },
    plans: listPlans,
    switch: selectPlan,
    create: () => namePlan("create"),
    rename: () => namePlan("rename"),
    duplicate: () => namePlan("duplicate"),
    delete: () =>
        modal(
            "Delete plan?",
            `<p>Remove “${esc(plan().name)}” from this browser?</p>`,
            btn("close", "Cancel", "soft") + btn("confirm", "Delete plan", "danger"),
        ),
    confirm: () => {
        close();
        const id = active;
        change(
            () => {
                plans = plans.filter((p) => p.id !== id);
                active = plans[0].id;
            },
            { reset: true, keepProgress: true, keepLayout: true },
        );
    },
    export: exportsDialog,
    import: () => {
        close();
        $("#import").click();
    },
    json: exportJson,
    txt: checklist,
    png: exportImage,
    print: printPlan,
    guide: () => {
        if (document.body.classList.contains("full")) expand();
        view = "packed";
        showStep();
        updateView(true);
    },
    next: () => jump(plan().done + 1),
    back: () => jump(plan().done - 1),
    restart: () => jump(0),
    jump: (id) => jump(Number(id)),
    exit,
};
document.addEventListener("click", (e) => {
    const target = e.target.closest("button[data-action]");
    if (target && !target.disabled) actions[target.dataset.action]?.(target.dataset.id);
    if (e.target === dialog) {
        const b = dialog.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
            close();
    }
});
document.addEventListener("keydown", (e) => {
    if (dialog.open || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
        if (k === "z" || k === "y") {
            e.preventDefault();
            actions[e.shiftKey || k === "y" ? "redo" : "undo"]();
        }
        return;
    }
    if (k === "escape") {
        if (document.body.classList.contains("full")) expand();
        else if (focus) actions.deselect();
        else if (guide || room) exit();
    }
    if (k === "f") expand();
    if (k === "r") actions.reset();
    if (k === "?") help();
    if (["1", "2", "3"].includes(k)) mode(["packed", "top", "apart"][Number(k) - 1]);
    if (k === "+" || k === "=") actions.in();
    if (k === "-") actions.out();
});

function findRoom() {
    if (document.body.classList.contains("full")) expand();
    if (r.left.length || r.blocked || r.over) {
        issues();
        return;
    }
    if (count(plan().items) >= MAX) {
        toast("This plan has reached the " + MAX + " item limit.");
        return;
    }
    focus = "";
    guide = false;
    room = true;
    view = "packed";
    extra = null;
    gaps = spaces(plan().bag, r.placed);
    ghost = gaps[0] || null;
    renderRoom();
    updateView(true);
}
function renderRoom() {
    const b = plan().bag,
        kg = b.limit - r.total;
    const options = catalog
        .filter((i) => i.kind !== "custom" && i.kg <= kg + 0.000001 && findSpace(gaps, i))
        .sort((a, b) => liters(b) - liters(a));
    const index = extra ? 0 : gaps.indexOf(ghost),
        offset = $(".room-list")?.scrollTop || 0;
    panel.innerHTML = `<div class="panel-head"><h2>Find room</h2>${ib("exit", "x", "Close room finder")}</div>
  <div class="step room-info"><div class="step-index">${extra ? "Preview · " + esc(extra.name) : index === 0 ? "Largest clear space" : ghost ? "Clear space " + (index + 1) : "No clear space"}</div>
  <h3>${ghost ? size(ghost) : "Every surface is covered"}</h3>
  <p>${ghost ? `${fmt(liters(ghost), 2)} L · ${loc(ghost, b)} · ${fmt(kg - (extra?.kg || 0), 3)} kg left${extra && ghost.turned ? " · Turn 90°" : ""}` : "Try a bigger bag or remove a pin."}</p>
  ${!extra && gaps.length > 1 ? btn("gap", "Next space (" + (index + 1) + "/" + gaps.length + ")", "next-gap") : ""}</div>
  <div class="room-title">Fits without moving anything</div>
  <div class="rows room-list">${options.map((i) => `<div class="row ${extra?.kind === i.kind ? "chosen" : ""}">${btn("try", thumb(i) + `<span class="desc"><strong>${i.name}</strong><small>${size(i)} · ${weight(i.kg)}</small></span>` + (extra?.kind === i.kind ? icon("checked", 19) : icon("room", 17)), "row-main", i.kind)}</div>`).join("") || '<div class="empty">No catalog items fit the available gaps and weight limit.</div>'}</div>
  <div class="panel-foot">${extra ? btn("room", "Cancel", "secondary") + btn("place", icon("plus", 18) + "Add here", "primary") : ghost ? btn("measure", icon("room", 19) + "Test a custom item", "primary") : btn("exit", "Back to list", "primary")}</div>`;
    $(".room-list").scrollTop = offset;
}
actions.gap = () => {
    ghost = gaps[(gaps.indexOf(ghost) + 1) % gaps.length];
    renderRoom();
    updateView();
};
function tryItem(kind) {
    extra = product(kind);
    ghost = findSpace(gaps, extra);
    renderRoom();
    updateView();
}
function measure() {
    const i = {
        ...product("custom"),
        name: "Souvenir",
        w: Math.min(12, ghost.w),
        d: Math.min(8, ghost.d),
        h: Math.min(4, ghost.h),
        kg: Math.max(0, Math.min(0.1, +(plan().bag.limit - r.total).toFixed(3))),
    };
    modal(
        "Test a custom item",
        field("name", "Item name", i.name) +
            dimensions(i) +
            field("kg", "Weight (kg)", i.kg, 0, 150, 0.001) +
            '<label class="check"><input type="checkbox" name="turn" checked>Allow a 90° turn on the base</label><div id="fit"></div>',
        btn("close", "Cancel", "soft") + submit("Preview fit"),
        (form) => {
            const q = readFields(form, { ...i });
            q.turn = form.elements.turn.checked;
            const spot = findSpace(gaps, q);
            if (!spot || q.kg + r.total > plan().bag.limit + 0.000001) return;
            extra = q;
            ghost = spot;
            close();
            renderRoom();
            updateView();
        },
    );
    dialog.oninput = () => {
        const f = dialog.querySelector("form"),
            q = readFields(f, { ...i });
        q.turn = f.elements.turn.checked;
        const s = findSpace(gaps, q),
            bad = !f.checkValidity()
                ? "Check the name and measurements."
                : q.kg + r.total > plan().bag.limit + 0.000001
                  ? "Above your weight limit"
                  : !s
                    ? "No clear gap fits those dimensions."
                    : "";
        $("#fit").innerHTML =
            `<div class="fit ${bad ? "bad" : ""}">${icon(bad ? "warn" : "checked", 17)}${bad || "Fits without moving anything"}</div>`;
        dialog.querySelector("[type=submit]").disabled = !!bad;
    };
    dialog.oninput();
}
function place() {
    if (!extra || !ghost) return;
    const i = { ...extra, id: uid() };
    const slots = r.placed.map(({ x, z, key, turned }) => ({ x, z, key, turned }));
    slots.push({ x: ghost.x, z: ghost.z, key: i.id + "-0", turned: ghost.turned });
    const p = plan();
    change(
        () => {
            p.items.push(i);
            p.slots = slots;
        },
        { keepLayout: true },
    );
    focus = i.id + "-0";
    updateView();
    $(".rows").scrollTop = $(".rows").scrollHeight;
    toast("Added without moving the other items");
}

paint({ initial: true, reset: true });
save();
