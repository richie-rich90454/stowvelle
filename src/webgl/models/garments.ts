import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
    addBox,
    addCylinder,
    addMesh,
    addPatch,
    addTrim,
    addTube,
    addTorus,
    addZipper,
    createGroup,
    createTextileMaterial,
    tintColor,
} from "./shared.ts";

// Soft folds use a deformed rounded surface with a shallow crown.
function addCloth(
    parent: T.Object3D,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    phase = 0,
): T.Mesh {
    const geometry = new RoundedBoxGeometry(
        width,
        height,
        depth,
        7,
        Math.min(width / 5, height * 0.46, depth / 5),
    );
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
        const vertexX = positions.getX(index);
        const vertexY = positions.getY(index);
        const vertexZ = positions.getZ(index);
        const normalizedX = (vertexX / width) * 2;
        const normalizedY = (vertexY / height) * 2;
        const normalizedZ = (vertexZ / depth) * 2;
        const crease =
            0.11 * Math.sin(8 * normalizedX + 3 * normalizedZ + phase) +
            0.078 * Math.cos(11 * normalizedZ - 4 * normalizedX - phase * 3) +
            0.07 * Math.cos(16 * normalizedX + 6 * normalizedZ);
        positions.setXYZ(
            index,
            vertexX +
                (0.12 * Math.sin(6 * normalizedZ + normalizedY + phase) +
                    0.07 * Math.sin(11 * normalizedZ + normalizedX)) *
                    normalizedX,
            vertexY +
                Math.min(1, height / 2) *
                    normalizedY *
                    (0.21 * (1 - normalizedX * normalizedX) * (1 - normalizedZ * normalizedZ) +
                        crease),
            vertexZ + 0.12 * Math.cos(7 * normalizedX + normalizedY + phase) * normalizedZ,
        );
    }
    geometry.computeVertexNormals();
    return addMesh(parent, geometry, createTextileMaterial(color), x, y, z);
}

export function addGarment(
    parent: T.Object3D,
    kind: string,
    color: T.ColorRepresentation,
    width: number,
    height: number,
    depth: number,
): void {
    const isShirt = ["crew", "tee", "hoodie"].includes(kind);
    const isDenim = kind === "jeans" || kind === "shorts";
    const bottomHeight = height * (isShirt ? 0.42 : 0.47);
    addCloth(
        parent,
        tintColor(color, 0.84),
        0,
        bottomHeight / 2,
        0,
        width - 0.8,
        bottomHeight,
        depth - 0.8,
        2,
    );
    addCloth(
        parent,
        color,
        0,
        bottomHeight + (height - bottomHeight) * 0.46,
        -0.12,
        width - 0.62,
        (height - bottomHeight) * 0.95,
        depth - 0.64,
    );
    if (isShirt) {
        const neckRadius = width * 0.204;
        const neckBack = -depth * 0.292;
        const neck = createGroup(parent, 0, height + 0.01, neckBack);
        neck.scale.z = 0.67;
        addCylinder(
            neck,
            createTextileMaterial(tintColor(color, 0.7)),
            0,
            0.01,
            0,
            neckRadius - 0.15,
            0.16,
        );
        addCylinder(
            neck,
            createTextileMaterial(tintColor(color, 0.45)),
            0,
            0.106,
            0,
            neckRadius - 0.36,
            0.09,
        );
        addTorus(
            neck,
            createTextileMaterial(tintColor(color, 0.8)),
            0,
            0.08,
            0,
            neckRadius + 0.36,
            0.152,
        );
        addTorus(
            neck,
            createTextileMaterial(tintColor(color, 1.03)),
            0,
            0.17,
            0,
            neckRadius,
            kind === "tee" ? 0.38 : 0.57,
        );
        addTorus(
            neck,
            createTextileMaterial(tintColor(color, 0.89)),
            0,
            0.17,
            0,
            neckRadius - 0.42,
            0.12,
        );
        for (const side of [-1, 1]) {
            addTube(
                parent,
                createTextileMaterial(tintColor(color, 0.84)),
                [
                    [side * neckRadius * 0.9, height + 0.05, neckBack - 0.94],
                    [side * width * 0.31, height - 0.05, neckBack - 1.4],
                    [side * width * 0.41, height - 0.15, neckBack - 1.65],
                    [side * width * 0.46, height - 0.68, neckBack - 1.56],
                ],
                0.062,
            );
        }
        addPatch(
            parent,
            0,
            height + 0.29,
            neckBack - neckRadius * 0.35,
            2.36,
            0.96,
            "#293143",
            "#f1ede6",
        );
        if (kind !== "tee") {
            const pocketY = bottomHeight + (height - bottomHeight) * 0.55;
            for (let layer = 0; layer < 2; layer++) {
                const lift = layer * 0.16;
                addTube(
                    parent,
                    createTextileMaterial(tintColor(color, layer ? 0.9 : 1.04)),
                    [
                        [-width * 0.42, pocketY + lift, depth / 2 - 0.52],
                        [-width * 0.3, pocketY + 0.13 + lift, depth / 2 - 0.29],
                        [0, pocketY + 0.02 + lift, depth / 2 - 0.26],
                        [width * 0.31, pocketY + 0.08 + lift, depth / 2 - 0.29],
                        [width * 0.42, pocketY + lift, depth / 2 - 0.52],
                    ],
                    0.071,
                );
            }
        }
    } else if (isDenim) {
        const thread = kind === "jeans" ? 0xdbc291 : tintColor(color, 0.78);
        for (const stitchZ of [-depth * 0.27, -depth * 0.25]) {
            addTube(
                parent,
                thread,
                [
                    [-width * 0.43, height - 0.25, stitchZ],
                    [0, height + 0.04, stitchZ],
                    [width * 0.43, height - 0.3, stitchZ],
                ],
                0.052,
            );
        }
        addBox(
            parent,
            createTextileMaterial(tintColor(color, 1.02)),
            0,
            height + 0.04,
            0.3,
            width * 0.51,
            0.21,
            depth * 0.46,
            0.1,
        );
        addTube(
            parent,
            thread,
            [
                [-width * 0.23, height + 0.19, -2],
                [-width * 0.22, height + 0.2, depth * 0.19],
                [0, height + 0.2, depth * 0.25],
                [width * 0.22, height + 0.2, depth * 0.19],
                [width * 0.23, height + 0.19, -2],
            ],
            0.061,
        );
        addBox(
            parent,
            createTextileMaterial(0xba7847),
            width * 0.23,
            height + 0.04,
            -depth * 0.335,
            width * 0.24,
            0.18,
            depth * 0.13,
            0.09,
        );
    }
}

export function addPouch(
    parent: T.Object3D,
    kind: string,
    color: T.ColorRepresentation,
    width: number,
    height: number,
    depth: number,
): void {
    const edge = tintColor(color, 0.67);
    const coating = createTextileMaterial(color);
    const part = createGroup(parent);
    const bodyHeight = height - 0.58;
    addBox(
        part,
        coating,
        0,
        bodyHeight / 2,
        0,
        width - 0.43,
        bodyHeight,
        depth - 0.43,
        Math.min(width, depth, bodyHeight) * 0.22,
        6,
    );
    const radius = Math.min(width, depth) * 0.215;
    addTrim(
        part,
        createTextileMaterial(edge),
        width - 0.3,
        depth - 0.3,
        radius,
        bodyHeight * 0.7,
        0.125,
    );
    addTrim(
        part,
        createTextileMaterial(tintColor(color, 1.1)),
        width - 0.34,
        depth - 0.34,
        radius,
        bodyHeight * 0.7 - 0.27,
        0.12,
    );
    if (kind === "wash") {
        addBox(
            part,
            createTextileMaterial(tintColor(color, 0.84)),
            0,
            bodyHeight - 0.18,
            0,
            1.03,
            0.44,
            depth - 3,
            0.2,
        );
        addBox(part, 0x302c2a, 0, bodyHeight + 0.01, 0, 0.3, 0.13, depth - 4, 0.065);
        // (x, y, z, angle, scale) for the side zipper.
        addZipper(part, 0, bodyHeight + 0.11, -depth / 2 + 4.2, -0.39, 0.87);
        for (const side of [-1, 1]) {
            addTube(
                part,
                createTextileMaterial(tintColor(color, 0.79)),
                [
                    [side * (width / 2 - 1.38), bodyHeight - 1.14, -depth * 0.4],
                    [side * (width / 2 - 1.02), bodyHeight - 0.78, -depth * 0.28],
                    [side * (width / 2 - 1.02), bodyHeight - 0.78, depth * 0.26],
                    [side * (width / 2 - 1.45), bodyHeight - 1.22, depth * 0.4],
                ],
                0.092,
            );
        }
        const badge = createGroup(part, 2.44, bodyHeight + 0.027, 2.2);
        badge.rotation.y = Math.PI / 2;
        addPatch(badge, 0, 0, 0, 4, 1.55);
        addTube(
            part,
            createTextileMaterial(edge),
            [
                [-1.85, bodyHeight * 0.5, depth * 0.48],
                [-1.66, bodyHeight * 0.48, depth * 0.52],
                [1.66, bodyHeight * 0.48, depth * 0.52],
                [1.85, bodyHeight * 0.5, depth * 0.48],
            ],
            0.34,
        );
    } else if (kind === "med") {
        addBox(part, 0xfffbf3, 0, bodyHeight, 0, 5, 0.14, 1.54, 0.07);
        addBox(part, 0xfffbf3, 0, bodyHeight, 0, 1.54, 0.14, 5, 0.07);
    } else {
        addZipper(part, width * 0.25, bodyHeight * 0.69, depth / 2 - 0.16, Math.PI / 2, 0.69);
        addBox(
            part,
            createTextileMaterial(tintColor(color, 1.16)),
            0,
            bodyHeight - 0.36,
            0,
            width * 0.77,
            0.8,
            depth * 0.56,
            0.39,
        );
        addPatch(part, 0, bodyHeight + 0.06, 0, 4, 1.48);
    }
}
