import { newPlan, validate } from "../packing.ts";
import { renderIcon } from "../icons.ts";
import { queryElement } from "./dom.ts";
import type { ClearGap, CatalogItem, PackItem, Plan, Solution } from "../types.ts";
import type { StudioHandle } from "../studio.ts";

const STORAGE_KEY = "stowvelle-plans-v1";

export interface ChangeOptions {
    keepLayout?: boolean;
    keepProgress?: boolean;
    reset?: boolean;
}

export interface PaintOptions {
    reset?: boolean;
    initial?: boolean;
}

export interface AppCallbacks {
    paint(options?: PaintOptions): void;
    updateView(reset?: boolean, animate?: boolean): void;
    renderList(noScroll?: boolean): void;
    showStep(): void;
    exit(): void;
    change(mutator: () => void, options?: ChangeOptions): void;
    applyHistory(from: string[], to: string[]): void;
    toast(message: string): void;
    closeDialog(): void;
    expandWorkspace(): void;
    jumpToSaved(done: number): void;
}

export interface AppContext {
    plans: Plan[];
    activeId: string;
    result: Solution;
    viewMode: "packed" | "top" | "apart";
    focusKey: string;
    guideActive: boolean;
    undoStack: string[];
    redoStack: string[];
    storageAvailable: boolean;
    zoom: number;
    roomActive: boolean;
    gaps: ClearGap[];
    ghost: ClearGap | null;
    extra: CatalogItem | null;
    studio: StudioHandle | null;
    thumbs: Map<string, string>;
    toastTimer: ReturnType<typeof setTimeout> | undefined;
    catalogCategory: string;
    callbacks: AppCallbacks;
}

export const context: AppContext = {
    plans: [],
    activeId: "",
    result: {
        placed: [],
        left: [],
        blocked: 0,
        capacity: 0,
        used: 0,
        total: 0,
        over: false,
        all: [],
    },
    viewMode: "packed",
    focusKey: "",
    guideActive: false,
    undoStack: [],
    redoStack: [],
    storageAvailable: true,
    zoom: 1,
    roomActive: false,
    gaps: [],
    ghost: null,
    extra: null,
    studio: null,
    thumbs: new Map(),
    toastTimer: undefined,
    catalogCategory: "All",
    callbacks: undefined as unknown as AppCallbacks,
};

export function currentPlan(): Plan {
    const found = context.plans.find((plan) => plan.id === context.activeId);
    if (!found) throw new Error("Active plan is missing.");
    return found;
}

export function currentItem(id: string): PackItem {
    const found = currentPlan().items.find((item) => item.id === id);
    if (!found) throw new Error("Item is missing.");
    return found;
}

export function snapshot(): string {
    return JSON.stringify({ active: context.activeId, plans: context.plans });
}

export function restore(savedState: string): void {
    const parsed = JSON.parse(savedState);
    if (
        !Array.isArray(parsed.plans) ||
        !parsed.plans.length ||
        !parsed.plans.every((plan: Plan) => /^[a-z0-9]+$/.test(plan.id) && validate(plan)) ||
        !parsed.plans.some((plan: Plan) => plan.id === parsed.active)
    ) {
        throw new Error("Invalid save");
    }
    context.activeId = parsed.active;
    context.plans = parsed.plans;
}

export function restoreInitialPlans(): void {
    try {
        restore(localStorage.getItem(STORAGE_KEY) as string);
    } catch {
        const starter = newPlan();
        context.plans = [starter];
        context.activeId = starter.id;
    }
}

export function toast(message: string): void {
    const element = queryElement("#toast");
    element.textContent = message;
    element.hidden = false;
    clearTimeout(context.toastTimer);
    context.toastTimer = setTimeout(() => {
        element.hidden = true;
    }, 3100);
}

export function save(): void {
    try {
        localStorage.setItem(STORAGE_KEY, snapshot());
    } catch {
        if (context.storageAvailable)
            toast("Browser storage unavailable. Export a plan file to keep it.");
        context.storageAvailable = false;
        queryElement("#save").innerHTML = renderIcon("warn", 17) + "Session only";
    }
    const undoButton = queryElement<HTMLButtonElement>(".undo");
    const redoButton = queryElement<HTMLButtonElement>(".redo");
    undoButton.disabled = !context.undoStack.length;
    redoButton.disabled = !context.redoStack.length;
}
