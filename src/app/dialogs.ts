import { blocking, bags, catalog, count, createId, MAX, newPlan, solve } from "../packing.ts";
import { renderIcon } from "../icons.ts";
import {
    RULE,
    SPACER,
    createButton,
    createChoice,
    createGlyph,
    createDimensionFields,
    createField,
    createIconButton,
    createSubmitButton,
    escapeHtml,
    formatDimensions,
    formatNumber,
    formatWeight,
    pluralize,
    queryElement,
    queryElements,
    readFormFields,
} from "./dom.ts";
import { describeIssues, locationDescription, thumbnailHtml } from "./render.ts";
import { context, currentItem, currentPlan } from "./state.ts";
import type { Bag, PackItem, PlacedPiece, Plan } from "../types.ts";

const dialogElement = queryElement<HTMLDialogElement>("#dialog");

export function closeDialog(): void {
    dialogElement.close();
    dialogElement.innerHTML = "";
    dialogElement.oninput = null;
    dialogElement.onsubmit = null;
}

export function openModal(
    title: string,
    body: string,
    footer = "",
    submit?: (form: HTMLFormElement) => void,
): void {
    dialogElement.innerHTML = `<form><div class="dhead"><h2 id="dtitle">${escapeHtml(title)}</h2>${createIconButton("close", "x", "Close")}</div><div class="dbody">${body}</div>${footer ? `<div class="dfoot">${footer}</div>` : ""}</form>`;
    dialogElement.setAttribute("aria-labelledby", "dtitle");
    dialogElement.oninput = null;
    dialogElement.onsubmit = (event) => {
        event.preventDefault();
        const form = event.target;
        if (form && submit) submit(form as HTMLFormElement);
    };
    if (!dialogElement.open) dialogElement.showModal();
    dialogElement.scrollTop = 0;
    const autofocus = dialogElement.querySelector("[autofocus]");
    if (autofocus) (autofocus as HTMLElement).focus();
}

function fitSummary(plan: Plan): string {
    const bag = plan.bag;
    const result = solve(plan);
    const error = describeIssues(result, bag);
    const iconName = error ? "warn" : "checked";
    const message =
        error ||
        "Everything fits" +
            " · " +
            formatNumber(result.capacity - result.used) +
            " L free · " +
            formatNumber(result.total, 2) +
            " kg total";
    return `<div class="fit ${error ? "bad" : ""}">${renderIcon(iconName, 17)}<span>${message}</span></div>`;
}

function liveFit(getPlan: (form: HTMLFormElement) => Plan): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    dialogElement.oninput = () => {
        clearTimeout(timer);
        const fitTarget = queryElement("#fit");
        const form = dialogElement.querySelector("form");
        if (!form || !form.checkValidity()) {
            fitTarget.innerHTML = "";
            return;
        }
        timer = setTimeout(() => {
            if (fitTarget.isConnected) fitTarget.innerHTML = fitSummary(getPlan(form));
        }, 110);
    };
    dialogElement.oninput(new InputEvent("input"));
}

function browseCatalog(): void {
    const searchText = queryElement<HTMLInputElement>("#query").value.trim().toLowerCase();
    let html = "";
    for (const item of catalog) {
        if (item.kind === "custom") continue;
        if (context.catalogCategory !== "All" && context.catalogCategory !== item.category)
            continue;
        if (!item.name.toLowerCase().includes(searchText)) continue;
        html += createButton(
            "pick",
            thumbnailHtml(item) +
                `<span class="desc"><strong>${item.name}</strong><small>${formatWeight(item.kg)}</small></span>`,
            "choice",
            item.kind,
        );
    }
    queryElement("#catalog").innerHTML = html || "<p>No matches. Add a custom item below.</p>";
    for (const button of queryElements<HTMLButtonElement>(".cat button")) {
        button.classList.toggle("active", button.dataset.id === context.catalogCategory);
    }
}

export function addDialog(): void {
    context.catalogCategory = "All";
    let categories = "";
    for (const name of ["All", "Clothing", "Tech", "Travel"]) {
        categories += createButton("category", name, "", name);
    }
    openModal(
        "Add item",
        `<label class="search">${renderIcon("search", 18)}<input id="query" type="search" placeholder="Search items" aria-label="Search items"></label>
  <div class="cat">${categories}</div><div class="catalog" id="catalog"></div>`,
        createButton("pick", renderIcon("plus", 18) + "Custom item", "primary", "custom"),
    );
    browseCatalog();
    queryElement<HTMLInputElement>("#query").oninput = browseCatalog;
}

export function setCatalogCategory(name: string): void {
    context.catalogCategory = name;
    browseCatalog();
}

export function editDialog(item: PackItem, fresh = false): void {
    queryElement("#toast").hidden = true;
    const maxQuantity = MAX - count(currentPlan().items) + (fresh ? 0 : item.qty);
    function getPlan(form: HTMLFormElement): Plan {
        const edited = readFormFields(form, { ...item });
        const plan = structuredClone(currentPlan());
        if (fresh) plan.items.push(edited as PackItem);
        else
            plan.items[plan.items.findIndex((candidate) => candidate.id === item.id)] =
                edited as PackItem;
        return plan;
    }
    const footer =
        (fresh
            ? createButton("add", "Catalog", "soft")
            : createIconButton("remove", "trash", "Remove", item.id, "text-danger")) +
        SPACER +
        createSubmitButton(fresh ? "Add to list" : "Save changes");
    openModal(
        fresh ? "New item" : "Edit item",
        `<div class="fields">${createField("name", "Item name", item.name)}<label class="field swatch">Color<input name="color" type="color" value="${item.color}"></label></div>
    ${createDimensionFields(item)}
    <div class="fields">${createField("kg", "Weight each (kg)", item.kg, 0, 150, 0.001)}${createField("qty", "Quantity", item.qty, 1, maxQuantity, 1)}</div>
    <label class="check"><input name="first" type="checkbox" ${item.first ? "checked" : ""}>First reach · keep on top ${renderIcon("pin", 16)}</label>
    <label class="check"><input name="turn" type="checkbox" ${item.turn ? "checked" : ""}>Allow a 90° turn on the base</label>
    <div id="fit"></div>`,
        footer,
        (form) => {
            const updated = getPlan(form);
            closeDialog();
            context.callbacks.change(() => {
                currentPlan().items = updated.items;
            });
            if (fresh) {
                const rows = queryElement(".rows");
                rows.scrollTop = rows.scrollHeight;
                if (!context.result.left.length)
                    context.callbacks.toast("Added to your packing list");
            }
        },
    );
    liveFit(getPlan);
}

export function bagDialog(bag: Bag = currentPlan().bag): void {
    function getPlan(form: HTMLFormElement): Plan {
        return { ...currentPlan(), bag: readFormFields(form, { ...bag }) as Bag };
    }
    const containerOptions = [
        ["case", "Suitcase"],
        ["bag", "Soft bag"],
        ["box", "Box"],
        ["drawer", "Drawer"],
    ];
    let optionHtml = "";
    for (const [id, label] of containerOptions) {
        optionHtml += `<option value="${id}" ${id === bag.type ? "selected" : ""}>${label}</option>`;
    }
    openModal(
        "Bag settings",
        createField("name", "Bag name", bag.name) +
            `<label class="field">Container<select name="type">${optionHtml}</select></label>
    <p style="margin:0 0 12px">Measure the usable space inside, with the lid closed.</p>
    ${createDimensionFields(bag, true)}
    <div class="fields">${createField("kg", "Empty weight (kg)", bag.kg, 0, 150, 0.001)}${createField("limit", "Weight limit (kg)", bag.limit, 0.1, 300, 0.01)}</div><div id="fit"></div>`,
        createButton("compare", renderIcon("layers", 17) + "Compare sizes", "secondary") +
            SPACER +
            createSubmitButton("Apply"),
        (form) => {
            const updatedBag = getPlan(form).bag;
            closeDialog();
            context.callbacks.change(
                () => {
                    currentPlan().bag = updatedBag;
                },
                { reset: true },
            );
        },
    );
    liveFit(getPlan);
}

export function compareDialog(): void {
    const options: { index: number; bag: Bag; reason: string; capacity: number; used: number }[] =
        [];
    for (const [index, bag] of bags.entries()) {
        const result = solve({ ...currentPlan(), bag });
        options.push({
            index,
            bag,
            reason: describeIssues(result, bag),
            capacity: result.capacity,
            used: result.used,
        });
    }
    options.sort((first, second) => first.capacity - second.capacity);
    let choicesHtml = "";
    for (const option of options) {
        const iconName = option.reason ? "warn" : "checked";
        const sub =
            option.reason || "Fits with " + formatNumber(option.capacity - option.used) + " L free";
        choicesHtml += createButton(
            "preset",
            createGlyph(iconName, option.reason ? "warn" : "") +
                `<div class="desc"><strong>${option.bag.name} · ${formatNumber(option.capacity)} L</strong><small>${formatDimensions(option.bag)} · ${option.bag.limit} kg limit</small><small>${sub}</small></div>`,
            "choice",
            String(option.index),
        );
    }
    openModal(
        "Compare sizes",
        `<p>Test the same list in six containers. Choose a starting size to adjust the measurements.</p>${RULE}${choicesHtml}`,
        createButton("bag", "Back", "secondary"),
    );
}

export function accessDialog(key: string): void {
    const piece = context.result.placed.find((candidate) => candidate.key === key);
    if (!piece) return;
    const blockers = blocking(piece, context.result.placed);
    function describeRemoval(item: PlacedPiece, number: number): string {
        const copyText = item.qty > 1 ? " (" + (item.copy + 1) + ")" : "";
        return (
            '<div class="choice">' +
            thumbnailHtml(item) +
            '<span class="desc"><strong>' +
            number +
            ". " +
            escapeHtml(item.name) +
            copyText +
            "</strong><small>" +
            locationDescription(item, currentPlan().bag) +
            " · " +
            formatNumber(item.y, 2) +
            " cm above the base</small></span></div>"
        );
    }
    let removalOrder = "";
    for (const [index, item] of blockers.entries())
        removalOrder += describeRemoval(item, index + 1);
    openModal(
        "Reach " + piece.name,
        "<p>Lift these pieces in order. Put them back in reverse order.</p>" +
            removalOrder +
            RULE +
            describeRemoval(piece, blockers.length + 1),
        createButton("close", "Close", "secondary") +
            createButton(
                "pin",
                renderIcon("pin", 17) + (piece.first ? "Remove pin" : "Keep on top"),
                "primary",
                piece.id,
            ),
    );
}

export function issuesDialog(): void {
    const plan = currentPlan();
    const bag = plan.bag;
    let parts = "";
    if (context.result.left.length) {
        parts +=
            "<h3>Outside the bag</h3><p>The planner could not place every piece with enough support. Try a different size, allow a quarter turn, or remove an item.</p>";
        for (const item of plan.items) {
            const outside = context.result.left.filter((piece) => piece.id === item.id).length;
            if (outside) {
                parts += createChoice(
                    "edit",
                    "pen",
                    item.name + " × " + outside,
                    formatDimensions(item),
                    item.id,
                );
            }
        }
    }
    if (context.result.over) {
        parts += `<h3>Above the weight limit</h3><p>All listed items plus the empty container weigh ${formatNumber(context.result.total, 3)} kg. Remove at least ${formatNumber(context.result.total - bag.limit, 3)} kg to meet the ${bag.limit} kg limit.</p>`;
    }
    if (context.result.blocked) {
        parts +=
            "<h3>First reach conflicts</h3><p>These items are covered. Choose which pins to keep or try a bigger container.</p>";
        const conflictedIds = new Set<string>();
        for (const piece of context.result.placed) {
            if (piece.first && blocking(piece, context.result.placed).length) {
                conflictedIds.add(piece.id);
            }
        }
        for (const id of conflictedIds) {
            parts += createChoice(
                "pin",
                "pin",
                "Unpin " + currentItem(id).name,
                "Allow other items on top",
                id,
            );
        }
    }
    openModal(
        "Review fit",
        parts,
        createButton("bag", "Bag settings", "secondary") +
            createButton("compare", "Compare sizes", "primary"),
    );
}

export function plansDialog(): void {
    let plansHtml = "";
    for (const plan of context.plans) {
        plansHtml += createChoice(
            "switch",
            plan.id === context.activeId ? "checked" : "folder",
            plan.name,
            plan.bag.name +
                " · " +
                pluralize(count(plan.items)) +
                (plan.done ? " · " + plan.done + " packed" : ""),
            plan.id,
            plan.id === context.activeId ? "active" : "",
        );
    }
    const extras =
        RULE +
        createChoice("rename", "pen", "Rename plan", currentPlan().name) +
        createChoice(
            "duplicate",
            "copy",
            "Duplicate plan",
            "Keep the original and try a new layout",
        ) +
        (context.plans.length > 1
            ? createChoice("delete", "trash", "Delete this plan", currentPlan().name)
            : "") +
        createChoice("import", "download", "Import plan", "Open a Stowvelle JSON file") +
        createChoice(
            "help",
            "help",
            "Help and shortcuts",
            "How First reach and fit estimates work",
        ) +
        (context.redoStack.length
            ? createChoice("redo", "redo", "Redo", "Restore your last undone change")
            : "") +
        (context.undoStack.length
            ? createChoice("undo", "undo", "Undo", "Revert the last change")
            : "");
    openModal(
        "Your plans",
        plansHtml + extras,
        createButton("create", renderIcon("plus", 18) + "New plan", "primary"),
    );
}

export function namePlanDialog(mode: "create" | "rename" | "duplicate"): void {
    const plan = currentPlan();
    const isNew = mode === "create";
    const title = mode === "rename" ? "Rename plan" : isNew ? "New plan" : "Duplicate plan";
    const initialName =
        mode === "rename" ? plan.name : isNew ? "" : plan.name.slice(0, 41) + " copy";
    let presetHtml = "";
    if (isNew) {
        presetHtml = '<label class="field">Start with<select name="preset">';
        for (const [index, bag] of bags.entries()) {
            presetHtml += `<option value="${index}">Empty ${bag.name.toLowerCase()} · ${formatDimensions(bag)}</option>`;
        }
        presetHtml += '<option value="demo">Kyoto weekend example</option></select></label>';
    }
    openModal(
        title,
        createField("name", "Plan name", initialName) + presetHtml,
        createButton("plans", "Back", "secondary") +
            createSubmitButton(isNew ? "Create plan" : "Save"),
        (form) => {
            const data = new FormData(form);
            const name = String(data.get("name")).trim();
            const preset = data.get("preset");
            if (!name) return;
            closeDialog();
            if (mode === "rename") {
                context.callbacks.change(
                    () => {
                        plan.name = name;
                    },
                    { keepProgress: true, keepLayout: true },
                );
                return;
            }
            const copy = isNew
                ? newPlan(name, preset === "demo" ? 0 : Number(preset), preset === "demo")
                : { ...structuredClone(plan), name, id: createId() };
            context.callbacks.change(
                () => {
                    context.plans.unshift(copy);
                    context.activeId = copy.id;
                },
                { reset: true, keepLayout: true },
            );
        },
    );
    const input = dialogElement.querySelector("input");
    if (input) input.focus();
}

export function helpDialog(): void {
    openModal(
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
        createButton("close", "Got it", "primary"),
    );
}

export function exportsDialog(): void {
    openModal(
        "Export plan",
        createChoice("png", "image", "Save image", "PNG of the current view") +
            createChoice(
                "print",
                "print",
                "Print or save PDF",
                "Illustrated packing order with dimensions and weights",
            ) +
            createChoice("txt", "list", "Save checklist", "Plain text for a notes app") +
            createChoice(
                "json",
                "file",
                "Save plan file",
                "Editable JSON for another device or a backup",
            ) +
            RULE +
            createChoice("import", "download", "Import a plan", "Add a saved file to this browser"),
    );
}

export function confirmDeleteDialog(): void {
    openModal(
        "Delete plan?",
        `<p>Remove “${escapeHtml(currentPlan().name)}” from this browser?</p>`,
        createButton("close", "Cancel", "soft") + createButton("confirm", "Delete plan", "danger"),
    );
}
