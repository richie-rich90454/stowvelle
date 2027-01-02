import * as T from "three";
import type { Bag } from "../../types.ts";
import {
    addBox,
    addCylinder,
    addLabel,
    addShellRing,
    addTrim,
    addTube,
    addWheel,
    addZipper,
    carbon,
    createGroup,
    createMaterial,
    createTextileMaterial,
    rubber,
    steel,
} from "./shared.ts";

export function luggage(bag: Bag): T.Group {
    const width = bag.w;
    const depth = bag.d;
    const height = bag.h;
    const containerType = bag.type;
    const root = createGroup();
    const scaleFactor = Math.min(width / 38, depth / 27, height / 12, 1.1);
    const shellHeight = height * 0.55;
    const cornerRadius = Math.min(2.65 * scaleFactor, width / 6, depth / 6);
    const isBag = containerType === "bag";
    const isCase = containerType === "case";

    let shell: T.ColorRepresentation | T.Material;
    if (isCase) {
        shell = createMaterial("#2b57ec", 0.33, 0.14);
    } else if (isBag) {
        shell = createTextileMaterial("#315b79");
    } else if (containerType === "box") {
        shell = createMaterial("#a2b5ca", 0.55);
    } else {
        shell = createMaterial("#ccad8a", 0.55);
    }
    const rim = createMaterial(0x172037, 0.48, 0.09);
    const liningColor = isCase || isBag ? "#424e67" : "#bab4af";

    addBox(
        root,
        shell,
        0,
        -0.87 * scaleFactor,
        0,
        width + 2 * scaleFactor,
        1.85 * scaleFactor,
        depth + 2 * scaleFactor,
        0.91 * scaleFactor,
        4,
    );
    addBox(
        root,
        createTextileMaterial(liningColor),
        0,
        -0.3 * scaleFactor,
        0,
        width,
        0.66 * scaleFactor,
        depth,
        0.29 * scaleFactor,
    );
    addShellRing(
        root,
        shell,
        [
            [0.2 * scaleFactor, -1.65 * scaleFactor],
            [0.65 * scaleFactor, -1.55 * scaleFactor],
            [1.25 * scaleFactor, -1.13 * scaleFactor],
            [1.53 * scaleFactor, -0.36 * scaleFactor],
            [1.65 * scaleFactor, 0.53 * scaleFactor],
            [1.65 * scaleFactor, shellHeight - 0.96 * scaleFactor],
            [1.52 * scaleFactor, shellHeight - 0.25 * scaleFactor],
            [1.2 * scaleFactor, shellHeight],
            [0.35 * scaleFactor, shellHeight],
            [0.08 * scaleFactor, shellHeight - 0.36 * scaleFactor],
            [0.08 * scaleFactor, -0.55 * scaleFactor],
        ],
        cornerRadius,
        width,
        depth,
    );
    addShellRing(
        root,
        createTextileMaterial(isCase || isBag ? 0x28334b : 0xabafb6),
        [
            [0.24 * scaleFactor, shellHeight - 0.35 * scaleFactor],
            [0, shellHeight - 0.27 * scaleFactor],
            [-0.13 * scaleFactor, shellHeight - 0.5 * scaleFactor],
            [-0.13 * scaleFactor, 0],
        ],
        cornerRadius,
        width,
        depth,
    );

    if (isCase || isBag) {
        // Six concentric shell trims outline the seam and rim profile.
        const trims = [
            [0.82, shellHeight - 0.48 * scaleFactor, 0.68, rim],
            [0.78, shellHeight + 0.02 * scaleFactor, 0.32, carbon],
            [0.28, shellHeight - 0.04 * scaleFactor, 0.17, 0x465162],
            [1.38, shellHeight - 0.55 * scaleFactor, 0.18, 0x1d2e54],
            [1.45, shellHeight - 1 * scaleFactor, 0.13, 0x1f397e],
            [0.88, shellHeight + 0.31 * scaleFactor, 0.079, 0x72778a],
        ] as const;
        for (const trim of trims) {
            addTrim(
                root,
                trim[3],
                width + 2 * scaleFactor * trim[0],
                depth + 2 * scaleFactor * trim[0],
                cornerRadius + trim[0] * scaleFactor,
                trim[1],
                trim[2] * scaleFactor,
            );
        }

        for (const side of [-1, 1]) {
            if (isCase) {
                const ribsAlongWidth = Math.floor(width / (3.7 * scaleFactor));
                for (let index = 0; index < ribsAlongWidth; index++) {
                    const position =
                        (width - 2.1 * cornerRadius) * (index / (ribsAlongWidth - 1) - 0.5);
                    addBox(
                        root,
                        shell,
                        position,
                        shellHeight * 0.42,
                        side * (depth / 2 + 1.54 * scaleFactor),
                        1.53 * scaleFactor,
                        shellHeight * 0.81,
                        0.62 * scaleFactor,
                        0.31 * scaleFactor,
                        3,
                    );
                }
                const ribsAlongDepth = Math.floor(depth / (3.45 * scaleFactor));
                for (let index = 0; index < ribsAlongDepth; index++) {
                    const position =
                        (depth - 2.1 * cornerRadius) * (index / (ribsAlongDepth - 1) - 0.5);
                    addBox(
                        root,
                        shell,
                        side * (width / 2 + 1.54 * scaleFactor),
                        shellHeight * 0.42,
                        position,
                        0.63 * scaleFactor,
                        shellHeight * 0.81,
                        1.55 * scaleFactor,
                        0.31 * scaleFactor,
                        3,
                    );
                }
            }
            const latch = createGroup(
                root,
                side * 6.8 * scaleFactor,
                shellHeight * 0.56,
                depth / 2 + 1.93 * scaleFactor,
            );
            latch.scale.setScalar(scaleFactor);
            addBox(latch, carbon, 0, 0, 0, 3.1, 2.9, 0.85, 0.39);
            addBox(latch, rubber, 0, 0, 0.37, 2.65, 2.24, 0.56, 0.27);
            addCylinder(latch, steel, side * 0.67, 0, 0.68, 0.19, 0.08, "z");
            if (isCase) {
                const spinner = createGroup(
                    root,
                    -width / 2 - 2 * scaleFactor,
                    shellHeight * 0.37,
                    side * 6 * scaleFactor,
                );
                spinner.scale.setScalar(scaleFactor);
                addBox(spinner, carbon, 0, 0, 0, 1.2, 2.45, 2.6, 0.51);
                addBox(spinner, steel, -0.52, 0, 0, 1.5, 1.28, 1.62, 0.33);
                addWheel(
                    root,
                    width / 2 + 2.1 * scaleFactor,
                    1.4 * scaleFactor,
                    side * (depth / 2 - 2.35 * scaleFactor),
                    scaleFactor,
                );
                addBox(
                    root,
                    carbon,
                    side * (width / 2 - 5 * scaleFactor),
                    -1.88 * scaleFactor,
                    depth / 2 - 3 * scaleFactor,
                    4 * scaleFactor,
                    1.18 * scaleFactor,
                    1.9 * scaleFactor,
                    0.45 * scaleFactor,
                );
            }
        }

        if (isCase) {
            addBox(
                root,
                carbon,
                -width / 2 - 3.15 * scaleFactor,
                shellHeight * 0.37,
                0,
                1.84 * scaleFactor,
                1.92 * scaleFactor,
                14.2 * scaleFactor,
                0.7 * scaleFactor,
                4,
            );
            addBox(
                root,
                steel,
                -width / 2 - 3.13 * scaleFactor,
                shellHeight * 0.37 + 0.93 * scaleFactor,
                0,
                1.16 * scaleFactor,
                0.18 * scaleFactor,
                4 * scaleFactor,
                0.09 * scaleFactor,
            );
        }

        const handle = createGroup(root, 0, shellHeight * 0.56, depth / 2 + 2.38 * scaleFactor);
        handle.scale.setScalar(scaleFactor);
        addTube(
            handle,
            carbon,
            [
                [-6.5, 0, 0],
                [-5.9, 0, 0.75],
                [-5, 0, 1.21],
                [0, 0, 1.39],
                [5, 0, 1.21],
                [5.9, 0, 0.75],
                [6.5, 0, 0],
            ],
            0.67,
        );
        addBox(handle, rubber, 0, 0, 1.32, 10.5, 1.78, 1.02, 0.48, 4);
        // A loop and an unbranded paper destination tag.
        const tag = createGroup(handle, -4.9, 0.06, 1.5);
        tag.rotation.z = -0.36;
        tag.rotation.y = -0.13;
        addTube(
            tag,
            0xd08026,
            [
                [-0.37, 0.2, -0.6],
                [-0.3, 1.02, -0.3],
                [-0.03, 0.91, 0.92],
                [0, -1.35, 0.92],
                [0.1, -1.8, 0.52],
                [0.18, -1.35, -0.52],
                [0.22, 0.3, -0.61],
            ],
            0.13,
        );
        addBox(tag, 0xffaf20, 0, -3.59, 0.71, 2.96, 5.08, 0.39, 0.18);
        addCylinder(tag, carbon, 0, -1.63, 0.92, 0.23, 0.03, "z");
        const tagPrint = addLabel(
            tag,
            (context, canvasWidth, canvasHeight) => {
                context.fillStyle = "#fff6db";
                context.fillRect(0, 0, canvasWidth, canvasHeight);
                context.fillStyle = "#191917";
                context.textAlign = "center";
                context.font = "bold 165px Arial";
                context.fillText("SV", canvasWidth / 2, 185);
                for (let x = 40; x < canvasWidth - 40; x += 16) {
                    context.fillRect(x, 235, (x % 7) + 5, canvasHeight - 295);
                }
            },
            0,
            -3.95,
            0.92,
            2.21,
            2.94,
            0,
            true,
        );
        tagPrint.receiveShadow = false;
        addZipper(
            root,
            -width * 0.33,
            shellHeight + 0.39 * scaleFactor,
            depth / 2 + 0.82 * scaleFactor,
            Math.PI / 2,
            0.85 * scaleFactor,
        );
        addZipper(
            root,
            -width * 0.33 - 1 * scaleFactor,
            shellHeight + 0.39 * scaleFactor,
            depth / 2 + 0.82 * scaleFactor,
            -Math.PI / 2,
            0.85 * scaleFactor,
        );
    }

    if (containerType === "drawer") {
        addBox(
            root,
            carbon,
            0,
            shellHeight / 2,
            depth / 2 + 2 * scaleFactor,
            12 * scaleFactor,
            1.45 * scaleFactor,
            1.65 * scaleFactor,
            0.6 * scaleFactor,
        );
    }
    return root;
}
