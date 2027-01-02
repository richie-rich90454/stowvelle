import * as T from "three";
import {
    FULL_CIRCLE,
    addBox,
    addCylinder,
    addLabel,
    addPatch,
    addTorus,
    addTube,
    createGroup,
    createMaterial,
    createTextileMaterial,
    carbon,
    rubber,
    silver,
    steel,
    tintColor,
} from "./shared.ts";

export function addCamera(parent: T.Object3D, color: T.ColorRepresentation): void {
    const metal = createMaterial("#e1e3df", 0.3, 0.48);
    const black = createMaterial(0x1e2126, 0.36, 0.2);
    addBox(parent, black, 0, 2.85, 0, 15.65, 5.35, 9.56, 0.99, 4);
    addBox(
        parent,
        createTextileMaterial(tintColor(color, 0.52)),
        0,
        3.1,
        0.05,
        15.7,
        5.2,
        7.58,
        0.87,
        3,
    );
    addBox(parent, metal, 0, 2.91, -3.71, 15.63, 5.3, 1.92, 0.59, 4);
    addBox(parent, metal, 0, 2.91, 4.08, 15.48, 5.2, 1.26, 0.5, 4);
    addBox(parent, black, -6.34, 4.2, 0.07, 2.83, 5.75, 7.97, 1.17, 4);
    const controls: number[][] = [
        [-5.37, 1.21],
        [-2.5, 0.8],
        [5.78, 1.03],
    ];
    for (const control of controls) {
        addCylinder(parent, black, control[0], 3.56, -4.99, control[1], 0.65, "z");
        addCylinder(parent, silver, control[0], 3.56, -5.35, control[1] * 0.87, 0.12, "z");
        addCylinder(parent, carbon, control[0], 3.56, -5.47, control[1] * 0.52, 0.14, "z");
    }
    addBox(parent, black, 0.62, 3.24, -4.21, 4.96, 5.5, 2.26, 0.5);
    addBox(parent, metal, 0.62, 4.37, -4.27, 4.8, 3.93, 2.05, 0.44);
    addBox(parent, black, 0.62, 5.91, -4.21, 3.3, 1.36, 1.54, 0.25);
    addBox(parent, 0x2f343b, 5.34, 5.58, -3.4, 2.1, 0.18, 1.15, 0.088);
    addCylinder(parent, carbon, -4.75, 6.43, -3.08, 0.37, 0.18);
    const lensBarrel: [number, number, number, T.ColorRepresentation | T.Material][] = [
        [5.68, 4.56, 0.5, black],
        [6, 4.28, 0.43, silver],
        [6.52, 4.1, 0.71, black],
        [7.08, 3.89, 0.45, steel],
        [7.97, 3.94, 1.44, black],
        [8.85, 3.88, 0.31, steel],
        [9.34, 3.88, 0.81, black],
        [9.85, 3.86, 0.35, rubber],
        [10.13, 3.65, 0.26, black],
        [10.3, 2.91, 0.24, rubber],
        [10.41, 2.53, 0.18, steel],
        [10.54, 2.44, 0.21, black],
        [10.67, 2.09, 0.1, 0x081621],
    ];
    for (const ring of lensBarrel) {
        addCylinder(parent, ring[3], 0.7, ring[0], 0.12, ring[1], ring[2]);
    }
    for (let index = 0; index < 78; index++) {
        const angle = (FULL_CIRCLE * index) / 78;
        addCylinder(
            parent,
            carbon,
            0.7 + Math.cos(angle) * 3.942,
            7.96,
            0.12 + Math.sin(angle) * 3.942,
            0.051,
            1.22,
            "y",
            0.051,
            6,
        );
    }
    addTorus(parent, carbon, 0.7, 10.67, 0.12, 2.11, 0.075);
    addLabel(
        parent,
        (context, canvasWidth) => {
            context.translate(canvasWidth / 2, canvasWidth / 2);
            const radius = canvasWidth / 2;
            const glass = context.createRadialGradient(32, -38, 0, 0, 0, radius);
            const stops: [number, string][] = [
                [0, "#050911"],
                [0.47, "#141929"],
                [0.64, "#344067"],
                [0.71, "#203452"],
                [0.84, "#102639"],
                [0.92, "#182938"],
                [1, "#050513"],
            ];
            for (const stop of stops) {
                glass.addColorStop(stop[0], stop[1]);
            }
            context.beginPath();
            context.arc(0, 0, radius, 0, FULL_CIRCLE);
            context.fillStyle = glass;
            context.fill();
            const glints: [number, number, number, string][] = [
                [-108, -126, 54, "#b7dede8a"],
                [-53, -82, 17, "#ffffffbe"],
                [85, 134, 31, "#91b1ff6a"],
            ];
            for (const glint of glints) {
                context.beginPath();
                context.arc(glint[0], glint[1], glint[2], 0, FULL_CIRCLE);
                context.fillStyle = glint[3];
                context.fill();
            }
        },
        0.7,
        10.74,
        0.12,
        4.01,
        4.01,
    );
    addLabel(
        parent,
        (context, canvasWidth) => {
            context.translate(canvasWidth / 2, canvasWidth / 2);
            context.fillStyle = "#efefe9";
            context.font = "bold 20px Arial";
            context.textAlign = "center";
            for (const text of ["35 mm  1:1.8   •   ", "A S P H E R I C A L"]) {
                context.rotate(-0.64);
                for (const letter of text) {
                    context.fillText(letter, 0, -204);
                    context.rotate(0.074);
                }
                context.rotate(Math.PI + 0.64 - text.length * 0.074);
            }
        },
        0.7,
        10.276,
        0.12,
        7.05,
        7.05,
    );
    addCylinder(parent, 0xd34731, 5.81, 5.76, -1.6, 0.42, 0.15);
}

export function addHeadphones(parent: T.Object3D, color: T.ColorRepresentation): void {
    const body = createMaterial(color, 0.33, 0.12);
    const soft = createTextileMaterial(tintColor(color, 0.84));
    const metal = createMaterial(0xddd9d0, 0.35, 0.41);
    const band = createGroup(parent, 0, 4.54, 0);
    function bandArc(
        height: number,
        radius: number,
        thickness: number,
        angle: number,
        material: T.ColorRepresentation | T.Material,
    ): void {
        const path: number[][] = [];
        for (let index = 0; index <= 44; index++) {
            const turn = -angle + (2 * index * angle) / 44;
            path.push([Math.sin(turn) * radius, height, 0.1 - Math.cos(turn) * radius]);
        }
        addTube(band, material, path, thickness, false, 58);
    }
    bandArc(0, 7.82, 0.39, 1.87, metal);
    for (let index = -3; index <= 3; index++) bandArc(index * 0.37, 7.89, 0.59, 1.16, body);
    for (let index = -2; index <= 2; index++) bandArc(index * 0.43, 7.4, 0.64, 1.03, soft);
    for (const side of [-1, 1]) {
        const yoke = createGroup(band, side * 7.57, 0, -0.05);
        yoke.rotation.y = side * 0.04;
        addBox(yoke, body, 0, 0, -0.54, 1.3, 2.48, 2.7, 0.56, 4);
        const cup = createGroup(parent, side * 5.6, 4.49, 4.1);
        cup.rotation.z = side * 0.44;
        cup.rotation.y = -side * 0.23;
        cup.scale.z = 1.12;
        // Over-ear cup, metal shell, padded gasket, and a recessed mesh.
        const layers: [number, number, number, T.ColorRepresentation | T.Material][] = [
            [0.37, 3.66, 1.52, body],
            [1.47, 3.49, 1.16, body],
            [2.01, 3.25, 0.43, metal],
            [2.28, 2.99, 0.3, body],
            [-0.49, 3.35, 0.55, metal],
            [-1.1, 3.24, 1.08, soft],
            [-1.69, 2.57, 0.15, createTextileMaterial(tintColor(color, 0.36))],
        ];
        for (const layer of layers) {
            addCylinder(cup, layer[3], side * layer[0], 0, 0, layer[1], layer[2], "x");
        }
        addTorus(cup, body, side * 1.59, 0, 0, 3.06, 0.55, "x");
        addTorus(cup, soft, side * -1.79, 0, 0, 2.61, 1.12, "x");
        addTorus(cup, soft, side * -0.86, 0, 0, 2.98, 0.63, "x");
        addTorus(cup, metal, side * 2.44, 0, 0, 2.73, 0.058, "x");
        addCylinder(cup, tintColor(color, 0.85), side * 2.46, 0, 0, 1.86, 0.14, "x");
        addBox(cup, steel, side * 2.31, 2.5, -1.51, 0.54, 0.87, 1.06, 0.22);
    }
}

export function addBottle(
    parent: T.Object3D,
    color: T.ColorRepresentation,
    kind: string,
    width: number,
    height: number,
    depth: number,
): void {
    const base = createGroup(parent, 0, height / 2, 0);
    base.scale.set(width / 18, height / 7, depth / 7);
    const enamel = createMaterial(color, 0.36, 0.13);
    const cap =
        kind === "soap"
            ? createMaterial("#ecece9")
            : createMaterial(tintColor(color, 0.52), 0.42, 0.14);
    addCylinder(base, enamel, -0.99, 0, 0, 3.32, 13.75, "x");
    addTorus(base, enamel, -7.74, 0, 0, 2.61, 0.71, "x");
    addCylinder(base, enamel, -8.12, 0, 0, 2.75, 0.58, "x");
    addTorus(base, enamel, 5.8, 0, 0, 2.51, 0.81, "x");
    addCylinder(base, enamel, 6.05, 0, 0, 2.39, 0.95, "x");
    addCylinder(base, silver, 6.6, 0, 0, 2.63, 0.6, "x");
    addCylinder(base, cap, 7.67, 0, 0, 2.79, 1.92, "x");
    addTorus(base, cap, 8.58, 0, 0, 2.55, 0.22, "x");
    addCylinder(base, cap, 8.72, 0, 0, 2.46, 0.15, "x");
    addTorus(base, cap, 7.14, 0, 0, 2.76, 0.085, "x");
    for (let index = 0; index < 30; index++) {
        addCylinder(
            base,
            cap,
            7.94,
            Math.cos((index * Math.PI) / 15) * 2.769,
            Math.sin((index * Math.PI) / 15) * 2.769,
            0.067,
            1.15,
            "x",
            0.067,
            6,
        );
    }
    addLabel(
        base,
        (context, canvasWidth, canvasHeight) => {
            context.fillStyle = "white";
            context.font = "bold 78px Arial";
            context.textAlign = "center";
            context.fillText("S T O W", canvasWidth / 2, canvasHeight * 0.72);
        },
        -4.3,
        3.336,
        0,
        3.28,
        0.93,
    );
}

export function addBook(
    parent: T.Object3D,
    color: T.ColorRepresentation,
    kind: string,
    width: number,
    height: number,
    depth: number,
): void {
    const isPassport = kind === "pass";
    const book = createGroup(parent);
    let bookWidth = width;
    let bookDepth = depth;
    if (isPassport) {
        book.rotation.y = Math.PI / 2;
        bookWidth = depth;
        bookDepth = width;
    }
    addBox(
        book,
        color,
        0,
        height * 0.1,
        0,
        bookWidth - 0.18,
        height * 0.18,
        bookDepth - 0.18,
        0.085,
    );
    addBox(
        book,
        0xf3ecd8,
        0,
        height * 0.5,
        0,
        bookWidth - 0.39,
        height * 0.73,
        bookDepth - 0.43,
        0.085,
    );
    addBox(
        book,
        color,
        0,
        height * 0.89,
        0,
        bookWidth - 0.18,
        height * 0.21,
        bookDepth - 0.18,
        0.093,
    );
    addBox(
        book,
        color,
        -bookWidth / 2 + 0.22,
        height * 0.5,
        0,
        0.41,
        height * 0.99,
        bookDepth - 0.2,
        0.19,
    );
    if (isPassport) {
        addLabel(
            book,
            (context, canvasWidth, canvasHeight) => {
                context.textAlign = "center";
                context.fillStyle = "#ffe196";
                context.strokeStyle = "#ffe196";
                context.font = "bold 58px Georgia";
                context.fillText("PASSPORT", canvasWidth / 2, canvasHeight * 0.19);
                context.lineWidth = 9;
                for (const radius of [104, 53]) {
                    context.beginPath();
                    context.ellipse(
                        canvasWidth / 2,
                        canvasHeight / 2,
                        radius,
                        104,
                        0,
                        0,
                        FULL_CIRCLE,
                    );
                    context.stroke();
                }
                for (const lineIndex of [-1, 0, 1]) {
                    context.beginPath();
                    context.moveTo(canvasWidth / 2 - 89, canvasHeight / 2 + lineIndex * 52);
                    context.lineTo(canvasWidth / 2 + 89, canvasHeight / 2 + lineIndex * 52);
                    context.stroke();
                }
                context.fillRect(canvasWidth / 2 - 37, canvasHeight * 0.81, 74, 43);
                context.fillStyle = "#394468";
                context.beginPath();
                context.arc(canvasWidth / 2, canvasHeight * 0.81 + 21, 13, 0, FULL_CIRCLE);
                context.fill();
            },
            0,
            height + 0.022,
            0,
            bookWidth - 0.52,
            bookDepth - 0.52,
        );
    } else {
        addBox(
            book,
            tintColor(color, 0.46),
            bookWidth * 0.33,
            height + 0.01,
            0,
            0.64,
            0.05,
            bookDepth - 0.24,
            0.02,
        );
        addPatch(
            book,
            0,
            height + 0.01,
            -bookDepth * 0.19,
            bookWidth * 0.44,
            bookWidth * 0.15,
            "#413e36",
            "#fff5de",
        );
    }
}

export function addElectronic(
    parent: T.Object3D,
    color: T.ColorRepresentation,
    kind: string,
    width: number,
    height: number,
    depth: number,
): void {
    const body = createMaterial(color, 0.35, 0.39);
    if (kind === "laptop" || kind === "tablet") {
        addBox(
            parent,
            body,
            0,
            height * 0.31,
            0,
            width - 0.1,
            height * 0.61,
            depth - 0.1,
            height * 0.28,
            4,
        );
        addBox(parent, carbon, 0, height * 0.6, 0, width - 0.16, 0.13, depth - 0.18, 0.054);
        addBox(
            parent,
            body,
            0,
            height * 0.81,
            0,
            width - 0.1,
            height * 0.37,
            depth - 0.1,
            height * 0.18,
            4,
        );
        if (kind === "tablet") {
            addCylinder(parent, carbon, -width * 0.43, height, -depth * 0.4, 1, 0.23);
            addCylinder(parent, 0x1e3048, -width * 0.43, height + 0.14, -depth * 0.4, 0.61, 0.08);
        } else {
            addBox(parent, steel, 0, height, 0, 3.4, 0.09, 1.11, 0.038);
        }
    } else {
        addBox(
            parent,
            body,
            0,
            height / 2,
            0,
            width - 0.1,
            height - 0.07,
            depth - 0.1,
            height * 0.35,
            4,
        );
        for (let index = -1; index <= 1; index++) {
            addBox(
                parent,
                carbon,
                width / 2 - 0.21,
                height / 2,
                index * depth * 0.22,
                0.42,
                0.45,
                1.01,
                0.21,
            );
        }
        if (kind === "power") {
            for (let index = 0; index < 4; index++) {
                addCylinder(parent, 0xf9f7ef, -5 + index * 0.43, height, 0, 0.11, 0.04);
            }
        }
    }
}
