import type { Bag, ClearGap, CatalogItem, PlacedPiece } from "../types.ts";
import { EPSILON, volumeLiters } from "./data.ts";

function axisCoordinates(
    bag: Bag,
    placed: PlacedPiece[],
    coordinate: "x" | "z",
    length: "w" | "d",
): number[] {
    const unique = new Set<number>();
    unique.add(Number((0).toFixed(5)));
    unique.add(Number(bag[length].toFixed(5)));
    for (const piece of placed) {
        unique.add(Number(piece[coordinate].toFixed(5)));
        unique.add(Number((piece[coordinate] + piece[length]).toFixed(5)));
    }
    const sorted = Array.from(unique);
    sorted.sort((first, second) => first - second);
    return sorted;
}

function everyCellMatches(
    row: number[],
    startIndex: number,
    endIndex: number,
    height: number,
): boolean {
    for (let index = startIndex; index < endIndex; index++) {
        if (row[index] !== height) return false;
    }
    return true;
}

// Sweep the exact object edges. Each cell stores the height of its uppermost
// surface. Equal-height runs form clear, fully supported rectangles.
export function spaces(bag: Bag, placed: PlacedPiece[]): ClearGap[] {
    const xEdges = axisCoordinates(bag, placed, "x", "w");
    const zEdges = axisCoordinates(bag, placed, "z", "d");
    const rows: number[][] = [];

    for (let rowIndex = 0; rowIndex < zEdges.length - 1; rowIndex++) {
        const z = zEdges[rowIndex];
        const row: number[] = [];
        for (let columnIndex = 0; columnIndex < xEdges.length - 1; columnIndex++) {
            const x = xEdges[columnIndex];
            const cell = {
                x,
                z,
                w: xEdges[columnIndex + 1] - x,
                d: zEdges[rowIndex + 1] - z,
            };
            let top = 0;
            let blocked = false;
            for (const piece of placed) {
                const overlapsX =
                    Math.min(cell.x + cell.w, piece.x + piece.w) - Math.max(cell.x, piece.x) >
                    EPSILON;
                const overlapsZ =
                    Math.min(cell.z + cell.d, piece.z + piece.d) - Math.max(cell.z, piece.z) >
                    EPSILON;
                if (overlapsX && overlapsZ && piece.y + piece.h > top) {
                    top = piece.y + piece.h;
                    blocked = piece.first;
                }
            }
            row.push(blocked ? -1 : Number(top.toFixed(5)));
        }
        rows.push(row);
    }

    const matches: ClearGap[] = [];
    for (let startRow = 0; startRow < rows.length; startRow++) {
        const levels = rows[startRow].slice();
        for (let endRow = startRow; endRow < rows.length; endRow++) {
            let viable = false;
            for (let column = 0; column < levels.length; column++) {
                if (levels[column] !== rows[endRow][column]) levels[column] = -1;
            }
            for (let column = 0; column < levels.length;) {
                const startColumn = column;
                const height = levels[column];
                column++;
                if (height < 0 || height > bag.h - 0.09999) continue;
                viable = true;
                while (column < levels.length && levels[column] === height) column++;
                // Only maximal rectangles are reported: neighbouring cells at
                // the same height mean this run could be extended further.
                if (
                    (startRow > 0 &&
                        everyCellMatches(rows[startRow - 1], startColumn, column, height)) ||
                    (endRow < rows.length - 1 &&
                        everyCellMatches(rows[endRow + 1], startColumn, column, height))
                ) {
                    continue;
                }
                const width = Number((xEdges[column] - xEdges[startColumn]).toFixed(5));
                const depth = Number((zEdges[endRow + 1] - zEdges[startRow]).toFixed(5));
                const clearHeight = Number((bag.h - height).toFixed(5));
                if (width >= 0.1 && depth >= 0.1) {
                    matches.push({
                        x: xEdges[startColumn],
                        z: zEdges[startRow],
                        y: height,
                        w: width,
                        d: depth,
                        h: clearHeight,
                    });
                }
            }
            if (!viable) break;
        }
    }
    matches.sort((first, second) => volumeLiters(second) - volumeLiters(first));
    return matches;
}

export function findSpace(gaps: ClearGap[], item: CatalogItem): ClearGap | undefined {
    for (const gap of gaps) {
        if (item.h > gap.h + EPSILON) continue;
        const turnCount = item.turn ? 2 : 1;
        for (let turnIndex = 0; turnIndex < turnCount; turnIndex++) {
            const turned = turnIndex === 1;
            const width = turned ? item.d : item.w;
            const depth = turned ? item.w : item.d;
            if (width <= gap.w + EPSILON && depth <= gap.d + EPSILON) {
                return { ...gap, w: width, d: depth, h: item.h, turned };
            }
        }
    }
    return undefined;
}
