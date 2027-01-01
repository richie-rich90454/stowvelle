import test from "node:test";
import assert from "node:assert/strict";
import {
    newPlan,
    solve,
    bags,
    catalog,
    product,
    validate,
    blocking,
    overlap,
    spaces,
    findSpace,
    liters,
} from "../src/packing.js";

const eps = 1e-5;
function invariant(p, r) {
    const placed = r.placed;
    assert.equal(placed.length + r.left.length, r.all.length);
    assert.equal(new Set([...placed, ...r.left].map((j) => j.key)).size, r.all.length);
    assert(r.used <= r.capacity + eps);
    assert(Math.abs(r.total - p.bag.kg - r.all.reduce((sum, j) => sum + j.kg, 0)) < eps);
    for (const [j, a] of placed.entries()) {
        assert(a.x >= -eps && a.z >= -eps && a.y >= -eps);
        assert(
            a.x + a.w <= p.bag.w + eps && a.z + a.d <= p.bag.d + eps && a.y + a.h <= p.bag.h + eps,
        );
        assert(!a.turned || a.turn);
        let support = 0;
        for (const b of placed.slice(0, j)) {
            if (!overlap(a, b)) continue;
            assert(b.y + b.h <= a.y + eps);
            if (Math.abs(a.y - b.y - b.h) < eps)
                support +=
                    (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
                    (Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z));
        }
        assert(a.y < eps || support + eps >= a.w * a.d * 0.85);
        if (a.first && !r.blocked) assert.equal(blocking(a, placed).length, 0);
    }
}
test("sample and case comparisons", () => {
    const p = newPlan();
    validate(p);
    const r = solve(p);
    invariant(p, r);
    assert.equal(r.placed.length, 12);
    assert.equal(r.blocked, 0);
    assert.equal(r.total, 6.6);
    assert.equal(r.capacity, 33.696);
    assert.deepEqual(
        blocking(
            r.placed.find((i) => i.kind === "jeans"),
            r.placed,
        ).map((i) => i.kind),
        ["crew"],
    );
    assert.equal(
        blocking(
            r.placed.find((i) => i.kind === "tee" && i.y === 0),
            r.placed,
        ).length,
        2,
    );
    for (const b of bags) {
        p.bag = b;
        invariant(p, solve(p));
    }
});
test("pin a buried item, preserve the full load for an infeasible pin", () => {
    for (const kind of ["jeans", "towel", "tee", "pass"]) {
        const p = newPlan();
        p.items.find((i) => i.kind === kind).first = true;
        const r = solve(p);
        invariant(p, r);
        assert.equal(r.left.length, 0);
        if (kind === "jeans") assert.equal(r.blocked, 0);
        if (kind === "towel") assert(r.blocked > 0);
    }
});
test("turning, weight, limits and partial fits", () => {
    const p = newPlan("Test", 0, false);
    assert.equal(solve(p).used, 0);
    p.items = [{ ...product("custom"), w: 35, d: 52, h: 18, kg: 6.5, id: "a", qty: 2 }];
    const r = solve(p);
    assert(r.over);
    assert.equal(r.left.length, 1);
    assert(r.placed[0].turned);
    invariant(p, r);
    p.items[0].turn = false;
    assert.equal(solve(p).placed.length, 0);
    p.items[0].qty = 61;
    assert.throws(() => validate(p));
    p.items[0].qty = 2;
    p.items[0].color = "red";
    assert.throws(() => validate(p));
    p.items[0].color = "#abcdef";
    p.items[0].h = -0.1;
    assert.throws(() => validate(p));
});
test("room finder respects pins and preserves existing positions through JSON", () => {
    const p = newPlan(),
        r = solve(p),
        gaps = spaces(p.bag, r.placed);
    assert.equal(liters(gaps[0]), 1.674);
    for (const gap of gaps) {
        for (const q of r.placed.filter((q) => overlap(gap, q)))
            assert(!q.first && q.y + q.h <= gap.y + eps);
    }
    for (const i of catalog) {
        const g = findSpace(gaps, i);
        if (!g) continue;
        const test = structuredClone(p);
        test.items.push({ ...i, id: "new" });
        test.slots = r.placed.map(({ key, turned, x, z }) => ({ key, turned, x, z }));
        test.slots.push({ x: g.x, z: g.z, turned: g.turned, key: "new-0" });
        const q = solve(validate(JSON.parse(JSON.stringify(test))));
        invariant(test, q);
        assert.equal(q.left.length, 0);
        assert.deepEqual(
            q.placed.map(({ key, x, z, turned }) => ({ key, x, z, turned })),
            test.slots,
        );
    }
});
test("all covered, empty container and separated clear areas", () => {
    const p = newPlan("Box", 0, false);
    assert.equal(spaces(p.bag, [])[0].w, p.bag.w);
    const q = { w: 52, d: 36, h: 12, x: 0, y: 0, z: 0, first: true };
    assert.equal(spaces(p.bag, [q]).length, 0);
    q.x = 25;
    q.w = 2;
    const gaps = spaces(p.bag, [q]);
    assert.equal(gaps.length, 2);
    assert(!findSpace(gaps, { w: 27, d: 31, h: 1, turn: true }));
});
test("100 deterministic heterogeneous load cases and gap checks", () => {
    let n = 1737;
    const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < 100; j++) {
        const p = newPlan("Test", j % 6, false);
        p.items = Array.from({ length: 2 + Math.floor(rand() * 13) }, (_, k) => ({
            ...catalog[Math.floor(rand() * catalog.length)],
            qty: 1 + (rand() < 0.23 ? 1 : 0),
            first: rand() < 0.12,
            turn: rand() > 0.2,
            id: "item" + k,
        }));
        const q = solve(validate(p));
        invariant(p, q);
        assert.deepEqual(q, solve(p));
        const gaps = spaces(p.bag, q.placed);
        for (const g of gaps) {
            assert(g.w >= 0.1 && g.d >= 0.1 && g.h >= 0.1);
            for (const b of q.placed.filter((i) => overlap(i, g))) assert(b.y + b.h <= g.y + eps);
        }
    }
});
