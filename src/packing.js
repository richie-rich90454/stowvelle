// All distances are internal centimetres. The opening faces up along +y.
export const bags = [
    { name: "Carry-on", w: 52, d: 36, h: 18, kg: 2.1, limit: 8, type: "case" },
    { name: "Underseat bag", w: 40, d: 29, h: 16, kg: 0.8, limit: 5, type: "bag" },
    { name: "Medium suitcase", w: 62, d: 42, h: 24, kg: 3.2, limit: 20, type: "case" },
    { name: "Large suitcase", w: 72, d: 48, h: 28, kg: 4, limit: 23, type: "case" },
    { name: "Storage box", w: 56, d: 38, h: 30, kg: 1.1, limit: 15, type: "box" },
    { name: "Desk drawer", w: 45, d: 38, h: 9, kg: 0, limit: 5, type: "drawer" },
];
export const catalog = [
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
].map(([kind, name, category, w, d, h, kg, color]) => ({
    kind,
    name,
    category,
    w,
    d,
    h,
    kg,
    color,
    qty: 1,
    first: false,
    turn: true,
}));
export const product = (kind) => ({ ...catalog.find((c) => c.kind === kind) });
export const uid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export const cleanName = (s) => typeof s === "string" && s.trim().length > 0 && s.length <= 48;
export function newPlan(name = "Kyoto weekend", preset = 0, sample = true) {
    // Normalized anchors keep the starter arrangement stable while it is edited.
    const rows = [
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
    return {
        id: uid(),
        name,
        bag: { ...bags[preset] },
        items: sample
            ? rows.map(([kind, x, z, qty, rank]) => ({
                  ...product(kind),
                  id: uid(),
                  qty,
                  anchor: [x, z, rank],
                  first: kind === "pass",
              }))
            : [],
        done: 0,
    };
}
export const count = (items) => items.reduce((n, i) => n + i.qty, 0);
export const MAX = 60;
const finite = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
export function validate(p) {
    const b = p?.bag;
    const fail = () => {
        throw new Error("Check the plan format, names, quantities and measurements.");
    };
    if (
        !b ||
        !cleanName(p.name) ||
        !cleanName(b.name) ||
        !bags.some((v) => v.type === b.type) ||
        ![b.w, b.d, b.h].every((n) => finite(n, 3, 200)) ||
        !finite(b.kg, 0, 150) ||
        !finite(b.limit, 0.1, 300)
    )
        fail();
    if (!Array.isArray(p.items) || p.items.length > MAX) fail();
    const keys = new Set();
    for (const i of p.items) {
        if (
            !i ||
            !cleanName(i.name) ||
            !catalog.some((t) => t.kind === i.kind) ||
            typeof i.color !== "string" ||
            typeof i.id !== "string" ||
            !/^[a-z0-9]{1,32}$/.test(i.id) ||
            keys.has(i.id) ||
            ![i.w, i.d, i.h].every((n) => finite(n, 0.1, 200)) ||
            !finite(i.kg, 0, 150) ||
            !Number.isInteger(i.qty) ||
            i.qty < 1 ||
            i.qty > MAX ||
            !/^#[a-f0-9]{6}$/i.test(i.color) ||
            typeof i.first !== "boolean" ||
            typeof i.turn !== "boolean"
        )
            fail();
        keys.add(i.id);
        if (
            i.anchor &&
            (!Array.isArray(i.anchor) ||
                i.anchor.length !== 3 ||
                !i.anchor.every((n) => finite(n, 0, 200)))
        )
            fail();
    }
    if (count(p.items) > MAX) fail();
    if (
        p.slots &&
        (!Array.isArray(p.slots) ||
            p.slots.length > MAX ||
            p.slots.some(
                (s) =>
                    !s ||
                    typeof s.key !== "string" ||
                    !finite(s.x, 0, b.w) ||
                    !finite(s.z, 0, b.d) ||
                    typeof s.turned !== "boolean",
            ))
    )
        fail();
    return p;
}
const eps = 0.00001;
export function overlap(a, b) {
    return (
        Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > eps &&
        Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z) > eps
    );
}
export function blocking(piece, placed) {
    const above = new Set();
    const visit = (p) => {
        for (const other of placed)
            if (!above.has(other) && other.y >= p.y + p.h - eps && overlap(p, other)) {
                above.add(other);
                visit(other);
            }
    };
    visit(piece);
    return [...above].sort((a, b) => b.y - a.y);
}
export const liters = (p) => (p.w * p.d * p.h) / 1000;
const weight = (p) => p.kg * p.qty;
function parts(items) {
    return items.flatMap((i) =>
        Array.from({ length: i.qty }, (_, copy) => ({ ...i, copy, key: i.id + "-" + copy })),
    );
}
function footprint(p) {
    return p.w * p.d;
}
function placements(queue, b, method, ignorePins = false) {
    const placed = [],
        left = [];
    let blocked = 0,
        extent = 0,
        drift = 0;
    // Extreme points of the current cuboids define candidate corners.
    const X = new Set([0, b.w]),
        Z = new Set([0, b.d]);
    for (const item of queue) {
        const { w: W, d: D, h, anchor } = item;
        let score = Infinity,
            best = null;
        if (h <= b.h + eps)
            for (const turned of item.turn && W !== D ? [false, true] : [false]) {
                const w = turned ? D : W,
                    d = turned ? W : D;
                if (w > b.w + eps || d > b.d + eps) continue;
                const dims = (points, size, limit, a) => {
                    const s = new Set();
                    function add(v) {
                        if (v >= -eps && v + size <= limit + eps)
                            s.add(Math.round(Math.max(0, v) * 1e5) / 1e5);
                    }
                    if (a !== undefined) add(a);
                    for (const v of points) {
                        add(v);
                        add(v - size);
                    }
                    return s;
                };
                const xx = dims(X, w, b.w, anchor?.[0]),
                    zz = dims(Z, d, b.d, anchor?.[1]);
                for (const z of zz) {
                    const span = placed.filter((q) => q.z + eps < z + d && q.z + q.d > z + eps);
                    for (const x of xx) {
                        let y = 0,
                            priority = false,
                            invalid = false;
                        for (const q of span)
                            if (q.x + eps < x + w && q.x + q.w > x + eps) {
                                y = Math.max(y, q.y + q.h);
                                if (y + h > b.h + eps) {
                                    invalid = true;
                                    break;
                                }
                                if (q.first && !ignorePins) priority = true;
                            }
                        if (invalid) continue;
                        let support = 0;
                        if (y > eps) {
                            for (const q of span)
                                if (
                                    Math.abs(q.y + q.h - y) < eps &&
                                    q.x + eps < x + w &&
                                    q.x + q.w > x + eps
                                ) {
                                    support +=
                                        (Math.min(q.x + q.w, x + w) - Math.max(x, q.x)) *
                                        (Math.min(q.z + q.d, z + d) - Math.max(z, q.z));
                                }
                            if (support + eps < w * d * 0.85) continue;
                        }
                        const wall =
                            (x < eps || x + w > b.w - eps ? 1 : 0) +
                            (z < eps || z + d > b.d - eps ? 1 : 0);
                        const hint = anchor
                            ? Math.abs(x - anchor[0]) + Math.abs(z - anchor[1]) + (turned ? 10 : 0)
                            : 0;
                        const prefer = (item.first && !ignorePins ? -0.14 : 1) * y;
                        const cost =
                            priority * 1e6 +
                            (method === 0 && anchor ? hint * 300 : 0) +
                            (method === 2
                                ? z * 1.4 + x * 0.38 + prefer * 0.32
                                : method === 3
                                  ? (x + w) * 1.7 + prefer * 0.8 + z * 0.18
                                  : prefer * 3 + x * 0.12 + z * 0.27) -
                            wall * 1.55 +
                            (turned ? 0.24 : 0) +
                            (y > eps ? (1 - support / (w * d)) * 10 : 0);
                        if (cost < score) {
                            score = cost;
                            best = { ...item, x, z, w, d, y, turned, drift: hint };
                        }
                    }
                }
            }
        if (best) {
            placed.push(best);
            X.add(best.x);
            X.add(best.x + best.w);
            Z.add(best.z);
            Z.add(best.z + best.d);
            extent = Math.max(extent, best.y + h);
            drift += best.drift;
        } else left.push(item);
    }
    placed.sort((a, b) => a.y - b.y || b.kg - a.kg);
    for (const p of placed)
        if (p.first && placed.some((q) => q.y >= p.y + p.h - eps && overlap(p, q))) blocked++;
    return { placed, left, blocked, extent, drift };
}
export function solve(plan) {
    const b = plan.bag,
        all = parts(plan.items);
    const methods = [
        (a, b) => (a.anchor?.[2] ?? 12) - (b.anchor?.[2] ?? 12) || footprint(b) - footprint(a),
        (a, b) => footprint(b) - footprint(a),
        (a, b) => liters(b) - liters(a),
        (a, b) => Math.max(b.w, b.d) - Math.max(a.w, a.d) || footprint(b) - footprint(a),
        (a, b) => b.h - a.h || footprint(b) - footprint(a),
        (a, b) => b.kg - a.kg,
    ];
    let best,
        cost = Infinity;
    if (plan.slots) best = replay(plan.slots, all, b);
    const trials = methods.length * (all.some((i) => i.first) ? 2 : 1);
    for (let trial = 0; trial < trials; trial++) {
        if (best && !best.left.length && !best.blocked) break;
        const m = trial % methods.length,
            ignorePins = trial >= methods.length;
        const order = [...all].sort(
            (a, b) => (ignorePins ? 0 : Number(a.first) - Number(b.first)) || methods[m](a, b),
        );
        const r = placements(order, b, m, ignorePins);
        const score =
            r.left.length * 1e7 +
            r.blocked * 1e5 +
            r.left.filter((p) => p.first).length * 2e5 +
            r.left.reduce((s, p) => s + liters(p), 0) * 10 +
            r.drift * 0.05 +
            r.extent * 0.01;
        if (score < cost) {
            best = r;
            cost = score;
        }
        if (!r.left.length && !r.blocked) break;
    }
    const capacity = liters(b),
        used = best.placed.reduce((s, p) => s + liters(p), 0);
    const total = b.kg + plan.items.reduce((s, i) => s + weight(i), 0);
    return { ...best, capacity, used, total, over: total > b.limit + eps, all };
}

// Replay the measured x,z positions from "Find room". Reconstruct every height
// and check support against earlier pieces, including for imported plan files.
function replay(slots, all, b) {
    if (slots.length !== all.length) return;
    const remain = new Map(all.map((i) => [i.key, i])),
        placed = [];
    for (const { key, x, z, turned } of slots) {
        const i = remain.get(key);
        if (!i || (turned && !i.turn)) return;
        remain.delete(key);
        const p = { ...i, x, z, turned, w: turned ? i.d : i.w, d: turned ? i.w : i.d, y: 0 };
        if (x < 0 || z < 0 || x + p.w > b.w + eps || z + p.d > b.d + eps) return;
        const below = placed.filter((q) => overlap(q, p));
        if (below.some((q) => q.first)) return;
        for (const q of below) p.y = Math.max(p.y, q.y + q.h);
        if (p.y + p.h > b.h + eps) return;
        const area = below
            .filter((q) => Math.abs(q.y + q.h - p.y) < eps)
            .reduce(
                (a, q) =>
                    a +
                    (Math.min(q.x + q.w, x + p.w) - Math.max(q.x, x)) *
                        (Math.min(q.z + q.d, z + p.d) - Math.max(q.z, z)),
                0,
            );
        if (p.y > eps && area + eps < 0.85 * p.w * p.d) return;
        placed.push(p);
    }
    return { placed, left: [], blocked: 0 };
}

// Sweep the exact object edges. Each cell stores the height of its uppermost
// surface. Equal-height runs form clear, fully supported rectangles.
export function spaces(b, placed) {
    const axis = (coord, length) =>
        [
            ...new Set(
                [0, b[length], ...placed.flatMap((p) => [p[coord], p[coord] + p[length]])].map(
                    (x) => +x.toFixed(5),
                ),
            ),
        ].sort((a, b) => a - b);
    const xs = axis("x", "w"),
        zs = axis("z", "d");
    const rows = zs.slice(0, -1).map((z, j) =>
        xs.slice(0, -1).map((x, i) => {
            const cell = { x, z, w: xs[i + 1] - x, d: zs[j + 1] - z };
            let top = 0,
                blocked = false;
            for (const p of placed)
                if (overlap(cell, p) && p.y + p.h > top) {
                    top = p.y + p.h;
                    blocked = p.first;
                }
            return blocked ? -1 : +top.toFixed(5);
        }),
    );
    const matches = [];
    for (let j = 0; j < rows.length; j++) {
        const levels = rows[j].slice();
        for (let k = j; k < rows.length; k++) {
            let viable = false;
            for (let i = 0; i < levels.length; i++) if (levels[i] !== rows[k][i]) levels[i] = -1;
            for (let i = 0; i < levels.length;) {
                const start = i,
                    y = levels[i++];
                if (y < 0 || y > b.h - 0.09999) continue;
                viable = true;
                while (i < levels.length && levels[i] === y) i++;
                if (
                    (j > 0 && rows[j - 1].slice(start, i).every((h) => h === y)) ||
                    (k < rows.length - 1 && rows[k + 1].slice(start, i).every((h) => h === y))
                )
                    continue;
                const w = +(xs[i] - xs[start]).toFixed(5),
                    d = +(zs[k + 1] - zs[j]).toFixed(5),
                    h = +(b.h - y).toFixed(5);
                if (w >= 0.1 && d >= 0.1) matches.push({ x: xs[start], z: zs[j], y, w, d, h });
            }
            if (!viable) break;
        }
    }
    return matches.sort((a, b) => liters(b) - liters(a));
}
export function findSpace(gaps, i) {
    for (const g of gaps) {
        if (i.h > g.h + eps) continue;
        for (const turned of i.turn ? [false, true] : [false]) {
            const w = turned ? i.d : i.w,
                d = turned ? i.w : i.d;
            if (w <= g.w + eps && d <= g.d + eps) return { ...g, w, d, h: i.h, turned };
        }
    }
}
