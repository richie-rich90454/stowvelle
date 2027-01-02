import { createId, findSpace, MAX, product, count, spaces } from "../packing.ts";
import { renderIcon } from "../icons.ts";
import {
    createButton,
    createDimensionFields,
    createField,
    createSubmitButton,
    queryElement,
    readFormFields,
} from "./dom.ts";
import { closeDialog, issuesDialog, openModal } from "./dialogs.ts";
import { renderRoom, updateView } from "./render.ts";
import { context, currentPlan } from "./state.ts";
import type { CatalogItem, ClearGap, PackItem } from "../types.ts";

export function startRoomFinder(): void {
    if (document.body.classList.contains("full")) context.callbacks.expandWorkspace();
    if (context.result.left.length || context.result.blocked || context.result.over) {
        issuesDialog();
        return;
    }
    if (count(currentPlan().items) >= MAX) {
        context.callbacks.toast("This plan has reached the " + MAX + " item limit.");
        return;
    }
    context.focusKey = "";
    context.guideActive = false;
    context.roomActive = true;
    context.viewMode = "packed";
    context.extra = null;
    context.gaps = findRoomSpaces();
    context.ghost = context.gaps[0] || null;
    renderRoom();
    updateView(true);
}

function findRoomSpaces(): ClearGap[] {
    return spaces(currentPlan().bag, context.result.placed);
}

export function cycleGap(): void {
    const index = context.gaps.indexOf(context.ghost as ClearGap);
    context.ghost = context.gaps[(index + 1) % context.gaps.length];
    renderRoom();
    updateView();
}

export function tryCatalogItem(kind: string): void {
    context.extra = product(kind);
    context.ghost = findSpace(context.gaps, context.extra) || null;
    renderRoom();
    updateView();
}

export function measureCustomItem(): void {
    const ghost = context.ghost;
    if (!ghost) return;
    const sample: CatalogItem = {
        ...product("custom"),
        name: "Souvenir",
        w: Math.min(12, ghost.w),
        d: Math.min(8, ghost.d),
        h: Math.min(4, ghost.h),
        kg: Math.max(
            0,
            Math.min(0.1, Number((currentPlan().bag.limit - context.result.total).toFixed(3))),
        ),
    };
    const dialog = queryElement<HTMLDialogElement>("#dialog");
    openModal(
        "Test a custom item",
        createField("name", "Item name", sample.name) +
            createDimensionFields(sample) +
            createField("kg", "Weight (kg)", sample.kg, 0, 150, 0.001) +
            '<label class="check"><input type="checkbox" name="turn" checked>Allow a 90° turn on the base</label><div id="fit"></div>',
        createButton("close", "Cancel", "soft") + createSubmitButton("Preview fit"),
        (form) => {
            const candidate = readFormFields(form, { ...sample }) as CatalogItem;
            candidate.turn = (form.elements.namedItem("turn") as HTMLInputElement).checked;
            const spot = findSpace(context.gaps, candidate);
            if (!spot || candidate.kg + context.result.total > currentPlan().bag.limit + 0.000001)
                return;
            context.extra = candidate;
            context.ghost = spot;
            closeDialog();
            renderRoom();
            updateView();
        },
    );
    const fitTarget = queryElement("#fit");
    const form = queryElement<HTMLFormElement>("dialog form");
    dialog.oninput = () => {
        const candidate = readFormFields(form, { ...sample }) as CatalogItem;
        candidate.turn = (form.elements.namedItem("turn") as HTMLInputElement).checked;
        const spot = findSpace(context.gaps, candidate);
        let problem = "";
        if (!form.checkValidity()) problem = "Check the name and measurements.";
        else if (candidate.kg + context.result.total > currentPlan().bag.limit + 0.000001) {
            problem = "Above your weight limit";
        } else if (!spot) problem = "No clear gap fits those dimensions.";
        const iconName = problem ? "warn" : "checked";
        fitTarget.innerHTML = `<div class="fit ${problem ? "bad" : ""}">${renderIcon(iconName, 17)}${problem || "Fits without moving anything"}</div>`;
        (form.querySelector("[type=submit]") as HTMLButtonElement).disabled = !!problem;
    };
    dialog.oninput(new InputEvent("input"));
}

export function placeExtraItem(): void {
    if (!context.extra || !context.ghost) return;
    const newItem: PackItem = { ...context.extra, id: createId() };
    const slots = context.result.placed.map((piece) => ({
        x: piece.x,
        z: piece.z,
        key: piece.key,
        turned: piece.turned,
    }));
    slots.push({
        x: context.ghost.x,
        z: context.ghost.z,
        key: newItem.id + "-0",
        turned: context.ghost.turned,
    });
    const plan = currentPlan();
    context.callbacks.change(
        () => {
            plan.items.push(newItem);
            plan.slots = slots;
        },
        { keepLayout: true },
    );
    context.focusKey = newItem.id + "-0";
    updateView();
    const rows = queryElement(".rows");
    rows.scrollTop = rows.scrollHeight;
    context.callbacks.toast("Added without moving the other items");
}
