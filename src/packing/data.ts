import type { Bag, CatalogItem, PackItem, Plan, PlacedPiece } from "../types.ts";

// All distances are internal centimetres. The opening faces up along +y.
export const bags: Bag[] = [
    { name: "Carry-on", w: 52, d: 36, h: 18, kg: 2.1, limit: 8, type: "case" },
    { name: "Underseat bag", w: 40, d: 29, h: 16, kg: 0.8, limit: 5, type: "bag" },
    { name: "Medium suitcase", w: 62, d: 42, h: 24, kg: 3.2, limit: 20, type: "case" },
    { name: "Large suitcase", w: 72, d: 48, h: 28, kg: 4, limit: 23, type: "case" },
    { name: "Storage box", w: 56, d: 38, h: 30, kg: 1.1, limit: 15, type: "box" },
    { name: "Desk drawer", w: 45, d: 38, h: 9, kg: 0, limit: 5, type: "drawer" },
];

type CatalogRow = [string, string, string, number, number, number, number, string];

const catalogRows: CatalogRow[] = [
    ["crew", "Crewneck sweater", "Clothing", 21, 19, 10, 0.56, "#ff6739"],
    ["tee", "T-shirt", "Clothing", 21, 17, 5, 0.18, "#60b6a2"],
    ["jeans", "Jeans", "Clothing", 21, 19, 6.5, 0.64, "#5976a5"],
    ["cans", "Headphones", "Tech", 18, 18, 9, 0.25, "#f2eadc"],
    ["camera", "Camera", "Tech", 16, 11, 11, 0.68, "#434851"],
    ["wash", "Toiletry bag", "Travel", 13, 20, 15, 0.72, "#ffbd2e"],
    ["flask", "Water bottle", "Travel", 18, 7, 7, 0.26, "#b6a1f5"],
    ["pass", "Passport", "Travel", 12.5, 9, 1, 0.05, "#253b6c"],
    ["shorts", "Shorts", "Clothing", 13, 16, 12, 0.35, "#aa9ad9"],
    ["towel", "Travel towel", "Travel", 18, 36, 6, 0.45, "#6688a0"],
    ["pouch", "Tech pouch", "Tech", 17, 11, 6, 0.36, "#465368"],
    ["laptop", "Laptop", "Tech", 32, 23, 2, 1.35, "#9ba3b1"],
    ["book", "Notebook", "Travel", 15, 21, 2, 0.34, "#eb8f4b"],
    ["socks", "Socks", "Clothing", 12, 8, 6, 0.07, "#f7efe1"],
    ["charger", "Charger", "Tech", 7, 7, 3, 0.14, "#f6f4ef"],
    ["tablet", "Tablet", "Tech", 25, 18, 1, 0.47, "#998fe1"],
    ["soap", "Shampoo", "Travel", 16, 6, 4, 0.24, "#88d6c2"],
    ["cube", "Packing cube", "Travel", 26, 18, 10, 0.6, "#7297ed"],
    ["hoodie", "Hoodie", "Clothing", 26, 22, 10, 0.64, "#97a7e8"],
    ["novel", "Paperback", "Travel", 13, 20, 3, 0.29, "#2b8275"],
    ["power", "Power bank", "Tech", 14, 7, 2, 0.3, "#383e4d"],
    ["scarf", "Scarf", "Clothing", 17, 14, 4, 0.14, "#e3a4b5"],
    ["med", "First aid kit", "Travel", 14, 10, 6, 0.26, "#ea5652"],
    ["wallet", "Wallet", "Travel", 11, 9, 2, 0.12, "#965230"],
    ["custom", "Custom item", "Other", 12, 10, 6, 0.2, "#487be8"],
];

export const catalog: CatalogItem[] = catalogRows.map((row) => ({
    kind: row[0],
    name: row[1],
    category: row[2],
    w: row[3],
    d: row[4],
    h: row[5],
    kg: row[6],
    color: row[7],
    qty: 1,
    first: false,
    turn: true,
}));

export function product(kind: string): CatalogItem {
    const found = catalog.find((entry) => entry.kind === kind);
    return Object.assign({}, found) as CatalogItem;
}

export function createId(): string {
    return Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
}

export function isCleanName(value: unknown): boolean {
    return typeof value === "string" && value.trim().length > 0 && value.length <= 48;
}

type StarterRow = [string, number, number, number, number];

export function newPlan(name = "Kyoto weekend", preset = 0, sample = true): Plan {
    // Normalized anchors keep the starter arrangement stable while it is edited.
    const starterRows: StarterRow[] = [
        ["crew", 0, 0, 1, 6],
        ["tee", 0, 19, 3, 3],
        ["jeans", 0, 0, 1, 0],
        ["cans", 21, 0, 1, 5],
        ["camera", 22, 18, 1, 6],
        ["wash", 39, 0, 1, 1],
        ["flask", 21, 29, 1, 5],
        ["pass", 39.25, 23, 1, 9],
        ["shorts", 39, 20, 1, 0],
        ["towel", 21, 0, 1, 1],
    ];
    const items: PackItem[] = [];
    if (sample) {
        for (const row of starterRows) {
            const item = product(row[0]);
            items.push({
                ...item,
                id: createId(),
                qty: row[3],
                anchor: [row[1], row[2], row[4]],
                first: row[0] === "pass",
            });
        }
    }
    return {
        id: createId(),
        name,
        bag: { ...bags[preset] },
        items,
        done: 0,
    };
}

export function count(items: PackItem[]): number {
    let total = 0;
    for (const item of items) total += item.qty;
    return total;
}

export const MAX = 60;

export const EPSILON = 0.00001;

export function volumeLiters(box: { w: number; d: number; h: number }): number {
    return (box.w * box.d * box.h) / 1000;
}

function isFiniteInRange(value: unknown, minimum: number, maximum: number): boolean {
    return Number.isFinite(value) && (value as number) >= minimum && (value as number) <= maximum;
}

export function validate<TPlan>(planValue: TPlan): TPlan {
    const candidate = planValue as Plan | null | undefined;
    function fail(): never {
        throw new Error("Check the plan format, names, quantities and measurements.");
    }
    if (!candidate || !candidate.bag) fail();
    const bag = candidate.bag;
    if (
        !isCleanName(candidate.name) ||
        !isCleanName(bag.name) ||
        !bags.some((entry) => entry.type === bag.type) ||
        !isFiniteInRange(bag.w, 3, 200) ||
        !isFiniteInRange(bag.d, 3, 200) ||
        !isFiniteInRange(bag.h, 3, 200) ||
        !isFiniteInRange(bag.kg, 0, 150) ||
        !isFiniteInRange(bag.limit, 0.1, 300)
    ) {
        fail();
    }
    if (!Array.isArray(candidate.items) || candidate.items.length > MAX) fail();
    const seenIds = new Set<string>();
    for (const item of candidate.items) {
        if (
            !item ||
            !isCleanName(item.name) ||
            !catalog.some((entry) => entry.kind === item.kind) ||
            typeof item.color !== "string" ||
            typeof item.id !== "string" ||
            !/^[a-z0-9]{1,32}$/.test(item.id) ||
            seenIds.has(item.id) ||
            !isFiniteInRange(item.w, 0.1, 200) ||
            !isFiniteInRange(item.d, 0.1, 200) ||
            !isFiniteInRange(item.h, 0.1, 200) ||
            !isFiniteInRange(item.kg, 0, 150) ||
            !Number.isInteger(item.qty) ||
            item.qty < 1 ||
            item.qty > MAX ||
            !/^#[a-f0-9]{6}$/i.test(item.color) ||
            typeof item.first !== "boolean" ||
            typeof item.turn !== "boolean"
        ) {
            fail();
        }
        seenIds.add(item.id);
        if (item.anchor) {
            if (
                !Array.isArray(item.anchor) ||
                item.anchor.length !== 3 ||
                !item.anchor.every((value) => isFiniteInRange(value, 0, 200))
            ) {
                fail();
            }
        }
    }
    if (count(candidate.items) > MAX) fail();
    if (candidate.slots) {
        if (!Array.isArray(candidate.slots) || candidate.slots.length > MAX) fail();
        for (const slot of candidate.slots) {
            if (
                !slot ||
                typeof slot.key !== "string" ||
                !isFiniteInRange(slot.x, 0, bag.w) ||
                !isFiniteInRange(slot.z, 0, bag.d) ||
                typeof slot.turned !== "boolean"
            ) {
                fail();
            }
        }
    }
    return planValue;
}

export function overlap(
    first: { x: number; z: number; w: number; d: number },
    second: { x: number; z: number; w: number; d: number },
): boolean {
    const widthOverlap =
        Math.min(first.x + first.w, second.x + second.w) - Math.max(first.x, second.x);
    const depthOverlap =
        Math.min(first.z + first.d, second.z + second.d) - Math.max(first.z, second.z);
    return widthOverlap > EPSILON && depthOverlap > EPSILON;
}

export function blocking(piece: PlacedPiece, placed: PlacedPiece[]): PlacedPiece[] {
    const above = new Set<PlacedPiece>();
    function visit(current: PlacedPiece): void {
        for (const other of placed) {
            if (above.has(other)) continue;
            if (other.y >= current.y + current.h - EPSILON && overlap(current, other)) {
                above.add(other);
                visit(other);
            }
        }
    }
    visit(piece);
    const ordered = Array.from(above);
    ordered.sort((first, second) => second.y - first.y);
    return ordered;
}
