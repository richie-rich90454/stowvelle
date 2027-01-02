import type {
    Bag,
    ExpandedItem,
    PackItem,
    PlacedPiece,
    PlacedSlot,
    Plan,
    PlacementResult,
    Solution,
} from "../types.ts";
import { EPSILON, overlap, volumeLiters } from "./data.ts";

function expandItems(items: PackItem[]): ExpandedItem[] {
    const expanded: ExpandedItem[] = [];
    for (const item of items) {
        for (let copy = 0; copy < item.qty; copy++) {
            expanded.push({ ...item, copy, key: item.id + "-" + copy });
        }
    }
    return expanded;
}

function footprint(box: { w: number; d: number }): number {
    return box.w * box.d;
}

function itemWeight(item: { kg: number; qty: number }): number {
    return item.kg * item.qty;
}

// Extreme points of the placed cuboids define the candidate corners.
function candidateCoordinates(
    points: Set<number>,
    size: number,
    limit: number,
    anchorCoordinate?: number,
): Set<number> {
    const coordinates = new Set<number>();
    function addCandidate(value: number): void {
        if (value >= -EPSILON && value + size <= limit + EPSILON) {
            coordinates.add(Math.round(Math.max(0, value) * 1e5) / 1e5);
        }
    }
    if (anchorCoordinate !== undefined) addCandidate(anchorCoordinate);
    for (const point of points) {
        addCandidate(point);
        addCandidate(point - size);
    }
    return coordinates;
}

function placementScoreCost(
    method: number,
    prefer: number,
    x: number,
    z: number,
    width: number,
): number {
    // Method 0 follows anchors, 2 fills from the back, 3 fills from the right,
    // and the default biases low placements near the back-left corner.
    let methodCost = prefer * 3 + x * 0.12 + z * 0.27;
    if (method === 2) methodCost = z * 1.4 + x * 0.38 + prefer * 0.32;
    else if (method === 3) methodCost = (x + width) * 1.7 + prefer * 0.8 + z * 0.18;
    return methodCost;
}

function placeQueue(
    queue: ExpandedItem[],
    bag: Bag,
    method: number,
    ignorePins = false,
): PlacementResult {
    const placed: PlacedPiece[] = [];
    const left: ExpandedItem[] = [];
    let blocked = 0;
    let extent = 0;
    let totalDrift = 0;
    const edgesX = new Set<number>([0, bag.w]);
    const edgesZ = new Set<number>([0, bag.d]);

    for (const item of queue) {
        const originalWidth = item.w;
        const originalDepth = item.d;
        const height = item.h;
        const anchor = item.anchor;
        let bestScore = Infinity;
        let best: PlacedPiece | null = null;

        if (height <= bag.h + EPSILON) {
            const turnCount = item.turn && originalWidth !== originalDepth ? 2 : 1;
            for (let turnIndex = 0; turnIndex < turnCount; turnIndex++) {
                const turned = turnIndex === 1;
                const width = turned ? originalDepth : originalWidth;
                const depth = turned ? originalWidth : originalDepth;
                if (width > bag.w + EPSILON || depth > bag.d + EPSILON) continue;

                const anchorX = anchor ? anchor[0] : undefined;
                const anchorZ = anchor ? anchor[1] : undefined;
                const candidateXs = candidateCoordinates(edgesX, width, bag.w, anchorX);
                const candidateZs = candidateCoordinates(edgesZ, depth, bag.d, anchorZ);

                for (const z of candidateZs) {
                    const overlappingZ: PlacedPiece[] = [];
                    for (const other of placed) {
                        if (other.z + EPSILON < z + depth && other.z + other.d > z + EPSILON) {
                            overlappingZ.push(other);
                        }
                    }
                    for (const x of candidateXs) {
                        let y = 0;
                        let priority = false;
                        let invalid = false;
                        for (const other of overlappingZ) {
                            if (other.x + EPSILON < x + width && other.x + other.w > x + EPSILON) {
                                y = Math.max(y, other.y + other.h);
                                if (y + height > bag.h + EPSILON) {
                                    invalid = true;
                                    break;
                                }
                                if (other.first && !ignorePins) priority = true;
                            }
                        }
                        if (invalid) continue;

                        let support = 0;
                        if (y > EPSILON) {
                            for (const other of overlappingZ) {
                                if (
                                    Math.abs(other.y + other.h - y) < EPSILON &&
                                    other.x + EPSILON < x + width &&
                                    other.x + other.w > x + EPSILON
                                ) {
                                    support +=
                                        (Math.min(other.x + other.w, x + width) -
                                            Math.max(x, other.x)) *
                                        (Math.min(other.z + other.d, z + depth) -
                                            Math.max(z, other.z));
                                }
                            }
                            // At least 85% of the footprint must rest on lower pieces.
                            if (support + EPSILON < width * depth * 0.85) continue;
                        }

                        const walls =
                            (x < EPSILON || x + width > bag.w - EPSILON ? 1 : 0) +
                            (z < EPSILON || z + depth > bag.d - EPSILON ? 1 : 0);
                        const hint = anchor
                            ? Math.abs(x - anchor[0]) + Math.abs(z - anchor[1]) + (turned ? 10 : 0)
                            : 0;
                        const prefer = (item.first && !ignorePins ? -0.14 : 1) * y;
                        const methodCost = placementScoreCost(method, prefer, x, z, width);
                        const cost =
                            Number(priority) * 1e6 +
                            (method === 0 && anchor ? hint * 300 : 0) +
                            methodCost -
                            walls * 1.55 +
                            (turned ? 0.24 : 0) +
                            (y > EPSILON ? (1 - support / (width * depth)) * 10 : 0);
                        if (cost < bestScore) {
                            bestScore = cost;
                            best = {
                                ...item,
                                x,
                                z,
                                w: width,
                                d: depth,
                                y,
                                turned,
                                drift: hint,
                            };
                        }
                    }
                }
            }
        }

        if (best) {
            placed.push(best);
            edgesX.add(best.x);
            edgesX.add(best.x + best.w);
            edgesZ.add(best.z);
            edgesZ.add(best.z + best.d);
            extent = Math.max(extent, best.y + height);
            totalDrift += best.drift || 0;
        } else {
            left.push(item);
        }
    }

    placed.sort((first, second) => first.y - second.y || second.kg - first.kg);
    for (const piece of placed) {
        if (!piece.first) continue;
        for (const other of placed) {
            if (other.y >= piece.y + piece.h - EPSILON && overlap(piece, other)) {
                blocked++;
                break;
            }
        }
    }
    return { placed, left, blocked, extent, drift: totalDrift };
}

function byAnchorRank(first: ExpandedItem, second: ExpandedItem): number {
    const firstRank = first.anchor ? first.anchor[2] : 12;
    const secondRank = second.anchor ? second.anchor[2] : 12;
    return firstRank - secondRank || footprint(second) - footprint(first);
}

function byFootprint(first: ExpandedItem, second: ExpandedItem): number {
    return footprint(second) - footprint(first);
}

function byVolume(first: ExpandedItem, second: ExpandedItem): number {
    return volumeLiters(second) - volumeLiters(first);
}

function byLongestSide(first: ExpandedItem, second: ExpandedItem): number {
    return (
        Math.max(second.w, second.d) - Math.max(first.w, first.d) ||
        footprint(second) - footprint(first)
    );
}

function byHeight(first: ExpandedItem, second: ExpandedItem): number {
    return second.h - first.h || footprint(second) - footprint(first);
}

function byWeight(first: ExpandedItem, second: ExpandedItem): number {
    return second.kg - first.kg;
}

// Replay the measured x,z positions from "Find room". Reconstruct every height
// and check support against earlier pieces, including for imported plan files.
function replay(slots: PlacedSlot[], all: ExpandedItem[], bag: Bag): PlacementResult | undefined {
    if (slots.length !== all.length) return undefined;
    const remaining = new Map<string, ExpandedItem>();
    for (const item of all) remaining.set(item.key, item);
    const placed: PlacedPiece[] = [];

    for (const slot of slots) {
        const item = remaining.get(slot.key);
        if (!item || (slot.turned && !item.turn)) return undefined;
        remaining.delete(slot.key);
        const piece: PlacedPiece = {
            ...item,
            x: slot.x,
            z: slot.z,
            turned: slot.turned,
            w: slot.turned ? item.d : item.w,
            d: slot.turned ? item.w : item.d,
            y: 0,
        };
        if (
            slot.x < 0 ||
            slot.z < 0 ||
            slot.x + piece.w > bag.w + EPSILON ||
            slot.z + piece.d > bag.d + EPSILON
        ) {
            return undefined;
        }
        let supportArea = 0;
        for (const lower of placed) {
            if (!overlap(lower, piece)) continue;
            if (lower.first) return undefined;
            piece.y = Math.max(piece.y, lower.y + lower.h);
        }
        if (piece.y + piece.h > bag.h + EPSILON) return undefined;
        for (const lower of placed) {
            if (!overlap(lower, piece)) continue;
            if (Math.abs(lower.y + lower.h - piece.y) < EPSILON) {
                supportArea +=
                    (Math.min(lower.x + lower.w, slot.x + piece.w) - Math.max(lower.x, slot.x)) *
                    (Math.min(lower.z + lower.d, slot.z + piece.d) - Math.max(lower.z, slot.z));
            }
        }
        if (piece.y > EPSILON && supportArea + EPSILON < 0.85 * piece.w * piece.d) return undefined;
        placed.push(piece);
    }
    return { placed, left: [], blocked: 0 };
}

export function solve(plan: Plan): Solution {
    const bag = plan.bag;
    const all = expandItems(plan.items);
    const orderingMethods = [
        byAnchorRank,
        byFootprint,
        byVolume,
        byLongestSide,
        byHeight,
        byWeight,
    ];
    let best: PlacementResult | undefined;
    let bestScore = Infinity;
    if (plan.slots) best = replay(plan.slots, all, bag);

    const hasPinnedItems = all.some((item) => item.first);
    const trialCount = orderingMethods.length * (hasPinnedItems ? 2 : 1);
    for (let trial = 0; trial < trialCount; trial++) {
        if (best && !best.left.length && !best.blocked) break;
        const method = trial % orderingMethods.length;
        const ignorePins = trial >= orderingMethods.length;
        const order = all.slice();
        order.sort((first, second) => {
            const pinOrder = ignorePins ? 0 : Number(first.first) - Number(second.first);
            return pinOrder || orderingMethods[method](first, second);
        });
        const result = placeQueue(order, bag, method, ignorePins);
        let firstPinnedOutside = 0;
        let outsideVolume = 0;
        for (const item of result.left) {
            if (item.first) firstPinnedOutside++;
            outsideVolume += volumeLiters(item);
        }
        const score =
            result.left.length * 1e7 +
            result.blocked * 1e5 +
            firstPinnedOutside * 2e5 +
            outsideVolume * 10 +
            (result.drift || 0) * 0.05 +
            (result.extent || 0) * 0.01;
        if (score < bestScore) {
            best = result;
            bestScore = score;
        }
        if (!result.left.length && !result.blocked) break;
    }

    const chosen = best || { placed: [], left: [], blocked: 0 };
    let used = 0;
    for (const piece of chosen.placed) used += volumeLiters(piece);
    let itemsWeight = 0;
    for (const item of plan.items) itemsWeight += itemWeight(item);
    const total = bag.kg + itemsWeight;
    const capacity = volumeLiters(bag);
    return {
        ...chosen,
        capacity,
        used,
        total,
        over: total > bag.limit + EPSILON,
        all,
    };
}
