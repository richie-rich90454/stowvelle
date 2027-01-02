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
    volumeLiters,
    EPSILON as epsilon,
} from "../src/packing.ts";
import type { Plan, Solution, PlacedPiece } from "../src/types.ts";

function assertSolutionInvariants(plan: Plan, result: Solution): void {
    const placed = result.placed;
    assert.equal(placed.length + result.left.length, result.all.length);
    assert.equal(
        new Set([...placed, ...result.left].map((piece) => piece.key)).size,
        result.all.length,
    );
    assert(result.used <= result.capacity + epsilon);
    assert(
        Math.abs(
            result.total - plan.bag.kg - result.all.reduce((sum, piece) => sum + piece.kg, 0),
        ) < epsilon,
    );
    for (const [index, piece] of placed.entries()) {
        assert(piece.x >= -epsilon && piece.z >= -epsilon && piece.y >= -epsilon);
        assert(
            piece.x + piece.w <= plan.bag.w + epsilon &&
                piece.z + piece.d <= plan.bag.d + epsilon &&
                piece.y + piece.h <= plan.bag.h + epsilon,
        );
        assert(!piece.turned || piece.turn);
        let support = 0;
        for (const lower of placed.slice(0, index)) {
            if (!overlap(piece, lower)) continue;
            assert(lower.y + lower.h <= piece.y + epsilon);
            if (Math.abs(piece.y - lower.y - lower.h) < epsilon) {
                support +=
                    (Math.min(piece.x + piece.w, lower.x + lower.w) - Math.max(piece.x, lower.x)) *
                    (Math.min(piece.z + piece.d, lower.z + lower.d) - Math.max(piece.z, lower.z));
            }
        }
        assert(piece.y < epsilon || support + epsilon >= piece.w * piece.d * 0.85);
        if (piece.first && !result.blocked) assert.equal(blocking(piece, placed).length, 0);
    }
}

test("sample and case comparisons", () => {
    const plan = newPlan();
    validate(plan);
    const result = solve(plan);
    assertSolutionInvariants(plan, result);
    assert.equal(result.placed.length, 12);
    assert.equal(result.blocked, 0);
    assert.equal(result.total, 6.6);
    assert.equal(result.capacity, 33.696);
    const jeans = result.placed.find((piece) => piece.kind === "jeans");
    assert(jeans);
    assert.deepEqual(
        blocking(jeans, result.placed).map((piece) => piece.kind),
        ["crew"],
    );
    const bottomShirt = result.placed.find((piece) => piece.kind === "tee" && piece.y === 0);
    assert(bottomShirt);
    assert.equal(blocking(bottomShirt, result.placed).length, 2);
    for (const bag of bags) {
        plan.bag = bag;
        assertSolutionInvariants(plan, solve(plan));
    }
});

test("pin a buried item, preserve the full load for an infeasible pin", () => {
    for (const kind of ["jeans", "towel", "tee", "pass"]) {
        const plan = newPlan();
        const pinned = plan.items.find((item) => item.kind === kind);
        assert(pinned);
        pinned.first = true;
        const result = solve(plan);
        assertSolutionInvariants(plan, result);
        assert.equal(result.left.length, 0);
        if (kind === "jeans") assert.equal(result.blocked, 0);
        if (kind === "towel") assert(result.blocked > 0);
    }
});

test("turning, weight, limits and partial fits", () => {
    const plan = newPlan("Test", 0, false);
    assert.equal(solve(plan).used, 0);
    plan.items = [{ ...product("custom"), w: 35, d: 52, h: 18, kg: 6.5, id: "a", qty: 2 }];
    const result = solve(plan);
    assert(result.over);
    assert.equal(result.left.length, 1);
    assert(result.placed[0].turned);
    assertSolutionInvariants(plan, result);
    plan.items[0].turn = false;
    assert.equal(solve(plan).placed.length, 0);
    plan.items[0].qty = 61;
    assert.throws(() => validate(plan));
    plan.items[0].qty = 2;
    plan.items[0].color = "red";
    assert.throws(() => validate(plan));
    plan.items[0].color = "#abcdef";
    plan.items[0].h = -0.1;
    assert.throws(() => validate(plan));
});

test("room finder respects pins and preserves existing positions through JSON", () => {
    const plan = newPlan();
    const result = solve(plan);
    const gaps = spaces(plan.bag, result.placed);
    assert.equal(volumeLiters(gaps[0]), 1.674);
    for (const gap of gaps) {
        for (const piece of result.placed.filter((candidate) => overlap(gap, candidate))) {
            assert(!piece.first && piece.y + piece.h <= gap.y + epsilon);
        }
    }
    for (const catalogItem of catalog) {
        const chosenGap = findSpace(gaps, catalogItem);
        if (!chosenGap) continue;
        const modified = structuredClone(plan);
        modified.items.push({ ...catalogItem, id: "new" });
        modified.slots = result.placed.map((piece) => ({
            key: piece.key,
            turned: piece.turned,
            x: piece.x,
            z: piece.z,
        }));
        modified.slots.push({
            x: chosenGap.x,
            z: chosenGap.z,
            turned: chosenGap.turned,
            key: "new-0",
        });
        const replayed = solve(validate(JSON.parse(JSON.stringify(modified))));
        assertSolutionInvariants(modified, replayed);
        assert.equal(replayed.left.length, 0);
        assert.deepEqual(
            replayed.placed.map((piece) => ({
                key: piece.key,
                x: piece.x,
                z: piece.z,
                turned: piece.turned,
            })),
            modified.slots,
        );
    }
});

test("all covered, empty container and separated clear areas", () => {
    const plan = newPlan("Box", 0, false);
    assert.equal(spaces(plan.bag, [])[0].w, plan.bag.w);
    const coveringPiece: PlacedPiece = {
        ...product("custom"),
        id: "cover",
        copy: 0,
        key: "cover-0",
        w: 52,
        d: 36,
        h: 12,
        x: 0,
        y: 0,
        z: 0,
        turned: false,
        drift: 0,
        first: true,
    };
    assert.equal(spaces(plan.bag, [coveringPiece]).length, 0);
    coveringPiece.x = 25;
    coveringPiece.w = 2;
    const gaps = spaces(plan.bag, [coveringPiece]);
    assert.equal(gaps.length, 2);
    const oversizedItem = { ...product("custom"), w: 27, d: 31, h: 1, turn: true };
    assert(!findSpace(gaps, oversizedItem));
});

test("100 deterministic heterogeneous load cases and gap checks", () => {
    let seed = 1737;
    function random(): number {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    }
    for (let index = 0; index < 100; index++) {
        const plan = newPlan("Test", index % 6, false);
        const itemCount = 2 + Math.floor(random() * 13);
        plan.items = [];
        for (let itemIndex = 0; itemIndex < itemCount; itemIndex++) {
            const template = catalog[Math.floor(random() * catalog.length)];
            plan.items.push({
                ...template,
                qty: 1 + (random() < 0.23 ? 1 : 0),
                first: random() < 0.12,
                turn: random() > 0.2,
                id: "item" + itemIndex,
            });
        }
        const result = solve(validate(plan));
        assertSolutionInvariants(plan, result);
        assert.deepEqual(result, solve(plan));
        const gaps = spaces(plan.bag, result.placed);
        for (const gap of gaps) {
            assert(gap.w >= 0.1 && gap.d >= 0.1 && gap.h >= 0.1);
            for (const piece of result.placed.filter((candidate) => overlap(candidate, gap))) {
                assert(piece.y + piece.h <= gap.y + epsilon);
            }
        }
    }
});
