import { bags, blocking, count, createId, MAX, product, solve, validate } from "../packing.ts";
import { renderIcon } from "../icons.ts";
import { createStudio } from "../studio.ts";
import { formatDimensions, hydrateIcons, queryElement } from "./dom.ts";
import {
    addDialog,
    accessDialog,
    bagDialog,
    closeDialog,
    compareDialog,
    confirmDeleteDialog,
    editDialog,
    exportsDialog,
    helpDialog,
    issuesDialog,
    namePlanDialog,
    plansDialog,
    setCatalogCategory,
} from "./dialogs.ts";
import { exportChecklist, exportImage, exportJson, printPlan } from "./exports.ts";
import { exitGuide, renderList, showStep, jumpToStep, updateView } from "./render.ts";
import {
    cycleGap,
    measureCustomItem,
    placeExtraItem,
    startRoomFinder,
    tryCatalogItem,
} from "./room.ts";
import {
    context,
    currentItem,
    currentPlan,
    restore,
    restoreInitialPlans,
    save,
    snapshot,
    toast,
} from "./state.ts";
import type { ChangeOptions, PaintOptions } from "./state.ts";
import type { Plan } from "../types.ts";

export function paint(options: PaintOptions = {}): void {
    const plan = currentPlan();
    context.result = solve(plan);
    if (!Number.isInteger(plan.done) || plan.done < 0 || plan.done > context.result.placed.length) {
        plan.done = 0;
    }
    queryElement("#planName").textContent = plan.name;
    queryElement("#caseName").textContent = plan.bag.name;
    queryElement("#caseSize").textContent = formatDimensions(plan.bag);
    if (context.studio) context.studio.load(plan, context.result);
    renderList(!options.reset);
    updateView(!!options.reset, !options.initial);
}

export function change(mutator: () => void, options: ChangeOptions = {}): void {
    const previous = snapshot();
    try {
        mutator();
        validate(currentPlan());
    } catch (error) {
        restore(previous);
        toast((error as Error).message);
        return;
    }
    if (previous === snapshot()) return;
    context.undoStack.push(previous);
    if (context.undoStack.length > 50) context.undoStack.shift();
    context.redoStack = [];
    if (!options.keepLayout) delete currentPlan().slots;
    context.focusKey = "";
    context.guideActive = false;
    context.roomActive = false;
    if (!options.keepProgress) currentPlan().done = 0;
    save();
    paint(options);
}

export function applyHistory(from: string[], to: string[]): void {
    if (!from.length) return;
    to.push(snapshot());
    restore(from.pop() as string);
    context.focusKey = "";
    context.guideActive = false;
    context.roomActive = false;
    save();
    paint();
}

export function jumpToSaved(done: number): void {
    const valid = Number.isInteger(done) && done >= 0 && done <= context.result.placed.length;
    currentPlan().done = valid ? done : 0;
    save();
    renderList();
}

function adjustQuantity(id: string, delta: number): void {
    const item = currentItem(id);
    if (!item) return;
    if (delta > 0 && count(currentPlan().items) >= MAX) {
        toast("The limit is " + MAX + " items per plan");
        return;
    }
    if (item.qty + delta === 0) {
        removeItem(id);
        return;
    }
    change(() => {
        item.qty += delta;
    });
}

function removeItem(id: string): void {
    const item = currentItem(id);
    context.callbacks.closeDialog();
    change(() => {
        currentPlan().items = currentPlan().items.filter((candidate) => candidate.id !== id);
    });
    toast(item.name + " removed · Undo to restore");
}

function selectItem(id: string): void {
    if (context.guideActive || context.roomActive) return;
    const candidates = context.result.placed
        .filter((piece) => piece.id === id)
        .sort((first, second) => second.y - first.y);
    if (!candidates.length) {
        editDialog(currentItem(id));
        return;
    }
    const previousIndex = candidates.findIndex((piece) => piece.key === context.focusKey);
    context.focusKey =
        previousIndex + 1 >= candidates.length ? "" : candidates[previousIndex + 1].key;
    updateView();
}

function togglePin(id: string): void {
    context.callbacks.closeDialog();
    const item = currentItem(id);
    change(() => {
        item.first = !item.first;
    });
    const piece = context.result.placed.find((candidate) => candidate.id === id);
    if (piece) {
        context.focusKey = piece.key;
        updateView();
    }
    let message = "First reach off";
    if (item.first) {
        if (!piece) message = "Pinned item is outside the bag";
        else if (blocking(piece, context.result.placed).length) {
            message = "Pinned, but still covered. Review fit.";
        } else message = "Pinned within reach";
    }
    toast(message);
}

function setViewMode(id: "packed" | "top" | "apart"): void {
    context.viewMode = id;
    updateView(true);
}

export function expandWorkspace(): void {
    const expanded = document.body.classList.toggle("full");
    const button = queryElement<HTMLButtonElement>(".expand");
    button.innerHTML = renderIcon(expanded ? "shrink" : "expand");
    button.setAttribute("aria-label", expanded ? "Show packing list" : "Expand workspace");
    button.title = expanded ? "Show packing list (F)" : "Expand workspace (F)";
    if (!context.studio) updateView();
}

function startGuide(): void {
    if (document.body.classList.contains("full")) expandWorkspace();
    context.viewMode = "packed";
    showStep();
    updateView(true);
}

function selectPlan(id: string): void {
    context.activeId = id;
    context.focusKey = "";
    context.guideActive = false;
    context.roomActive = false;
    context.viewMode = "packed";
    context.callbacks.closeDialog();
    save();
    paint({ reset: true });
}

async function handleImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) return;
    input.value = "";
    try {
        if (file.size > 150000) throw new Error("File too large.");
        const data = JSON.parse(await file.text());
        if (data.stowvelle !== 1) throw new Error("Unknown format.");
        const imported = validate(data.plan) as Plan;
        imported.id = createId();
        imported.items = imported.items.map((item) => ({ ...product(item.kind), ...item }));
        if (context.plans.some((plan) => plan.name === imported.name)) {
            imported.name = imported.name.slice(0, 37) + " (imported)";
        }
        const savedProgress = imported.done;
        change(
            () => {
                context.plans.unshift(imported);
                context.activeId = imported.id;
            },
            { reset: true, keepLayout: true },
        );
        jumpToSaved(savedProgress);
        toast("Imported " + imported.name);
    } catch {
        toast("Could not open that file. Choose a Stowvelle plan JSON.");
    }
}

const actions: Record<string, (id: string) => void> = {
    mode: (id) => setViewMode(id as "packed" | "top" | "apart"),
    select: selectItem,
    pin: togglePin,
    access: (id) => accessDialog(id as string),
    expand: expandWorkspace,
    add: addDialog,
    remove: removeItem,
    compare: compareDialog,
    issues: issuesDialog,
    help: helpDialog,
    close: () => context.callbacks.closeDialog(),
    room: startRoomFinder,
    try: tryCatalogItem,
    measure: measureCustomItem,
    place: placeExtraItem,
    bag: () => bagDialog(),
    preset: (id) => bagDialog({ ...bags[Number(id)] }),
    edit: (id) => editDialog(currentItem(id as string)),
    category: (id) => setCatalogCategory(id as string),
    pick: (id) => editDialog({ ...product(id as string), id: createId() }, true),
    inc: (id) => adjustQuantity(id as string, 1),
    dec: (id) => adjustQuantity(id as string, -1),
    deselect: () => {
        context.focusKey = "";
        updateView();
    },
    out: () => context.studio?.zoom(-0.15),
    in: () => context.studio?.zoom(0.15),
    normal: () => context.studio?.zoom(0),
    reset: () => {
        context.focusKey = "";
        updateView(true);
    },
    undo: () => {
        context.callbacks.closeDialog();
        applyHistory(context.undoStack, context.redoStack);
    },
    redo: () => {
        context.callbacks.closeDialog();
        applyHistory(context.redoStack, context.undoStack);
    },
    plans: plansDialog,
    switch: selectPlan,
    create: () => namePlanDialog("create"),
    rename: () => namePlanDialog("rename"),
    duplicate: () => namePlanDialog("duplicate"),
    delete: () => confirmDeleteDialog(),
    confirm: () => {
        context.callbacks.closeDialog();
        const removedId = context.activeId;
        change(
            () => {
                context.plans = context.plans.filter((plan) => plan.id !== removedId);
                context.activeId = context.plans[0].id;
            },
            { reset: true, keepProgress: true, keepLayout: true },
        );
    },
    export: exportsDialog,
    import: () => {
        context.callbacks.closeDialog();
        queryElement<HTMLInputElement>("#import").click();
    },
    json: exportJson,
    txt: exportChecklist,
    png: () => {
        void exportImage();
    },
    print: () => {
        void printPlan();
    },
    guide: startGuide,
    next: () => jumpToStep(currentPlan().done + 1),
    back: () => jumpToStep(currentPlan().done - 1),
    restart: () => jumpToStep(0),
    jump: (id) => jumpToStep(Number(id)),
    exit: exitGuide,
};
actions.gap = cycleGap;

function registerListeners(): void {
    queryElement<HTMLInputElement>("#import").onchange = handleImport;
    document.addEventListener("click", (event) => {
        const element = event.target as HTMLElement;
        const button = element.closest("button[data-action]") as HTMLButtonElement | null;
        if (button && !button.disabled) {
            const handler = actions[button.dataset.action as string];
            if (handler) handler(button.dataset.id || "");
        }
        if (element === queryElement("#dialog")) {
            const bounds = queryElement<HTMLDialogElement>("#dialog").getBoundingClientRect();
            if (
                event.clientX < bounds.left ||
                event.clientX > bounds.right ||
                event.clientY < bounds.top ||
                event.clientY > bounds.bottom
            ) {
                context.callbacks.closeDialog();
            }
        }
    });
    document.addEventListener("keydown", (event) => {
        const dialog = queryElement<HTMLDialogElement>("#dialog");
        if (dialog.open || event.altKey) return;
        const key = event.key.toLowerCase();
        if (event.ctrlKey || event.metaKey) {
            if (key === "z" || key === "y") {
                event.preventDefault();
                if (event.shiftKey || key === "y") actions.redo("");
                else actions.undo("");
            }
            return;
        }
        if (key === "escape") {
            if (document.body.classList.contains("full")) expandWorkspace();
            else if (context.focusKey) actions.deselect("");
            else if (context.guideActive || context.roomActive) exitGuide();
        }
        if (key === "f") expandWorkspace();
        if (key === "r") actions.reset("");
        if (key === "?") helpDialog();
        if (key === "1") setViewMode("packed");
        if (key === "2") setViewMode("top");
        if (key === "3") setViewMode("apart");
        if (key === "+" || key === "=") actions.in("");
        if (key === "-") actions.out("");
    });
}

export function initialize(): void {
    hydrateIcons();
    restoreInitialPlans();
    context.callbacks = {
        paint,
        updateView,
        renderList,
        showStep,
        exit: exitGuide,
        change,
        applyHistory,
        toast,
        closeDialog,
        expandWorkspace,
        jumpToSaved,
    };
    try {
        context.studio = createStudio(
            queryElement("#viewport"),
            (key) => {
                if (context.guideActive || context.roomActive) return;
                context.focusKey = context.focusKey === key ? "" : key || "";
                updateView();
                const chosenRow = queryElement(".chosen");
                if (chosenRow) chosenRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
            },
            (value) => {
                context.zoom = value;
                queryElement("#percent").textContent = Math.round(value * 100) + "%";
            },
            (point) => {
                const beacon = queryElement("#beacon");
                beacon.hidden = !point;
                if (point) {
                    beacon.style.left = point[0] + "px";
                    beacon.style.top = point[1] + "px";
                    beacon.textContent = context.guideActive ? String(currentPlan().done + 1) : "";
                    beacon.className = context.guideActive
                        ? "numbered"
                        : context.roomActive
                          ? "measured"
                          : "";
                }
            },
        );
    } catch (error) {
        console.error(error);
    }
    if (!context.studio) {
        document.body.classList.add("no-gl");
        queryElement("#viewport").innerHTML = '<div class="grid-view"></div>';
    }
    registerListeners();
    paint({ initial: true, reset: true });
    save();
}
