import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const FULL_CIRCLE = Math.PI * 2;

export const materialCache = new Map<string, T.Material>();

export function tintColor(color: T.ColorRepresentation, brightness: number): T.Color {
    return new T.Color(color).multiplyScalar(brightness);
}

export function createVector(x: number, y: number, z: number): T.Vector3 {
    return new T.Vector3(x, y, z);
}

export function createGroup(parent?: T.Object3D, x = 0, y = 0, z = 0): T.Group {
    const groupObject = new T.Group();
    if (parent) parent.add(groupObject);
    groupObject.position.set(x, y, z);
    return groupObject;
}

function isMaterial(value: unknown): value is T.Material {
    return !!value && typeof value === "object" && "isMaterial" in value;
}

export function createMaterial(
    color: T.ColorRepresentation | T.Material,
    roughness = 0.6,
    metalness = 0,
): T.Material {
    if (isMaterial(color)) return color;
    const key = new T.Color(color).getHexString() + "/" + roughness + "/" + metalness;
    if (!materialCache.has(key)) {
        materialCache.set(
            key,
            new T.MeshStandardMaterial({
                color,
                roughness,
                metalness,
            }),
        );
    }
    return materialCache.get(key) as T.Material;
}

export type CanvasPainter = (
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
) => void;

export function createCanvasTexture(
    painter: CanvasPainter,
    width = 512,
    height = width,
): T.CanvasTexture {
    const surface = document.createElement("canvas");
    surface.width = width;
    surface.height = height;
    const context = surface.getContext("2d");
    if (context) painter(context, width, height);
    const texture = new T.CanvasTexture(surface);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// A small deterministic weave tile reused by every fabric material.
export const weaveTexture = createCanvasTexture((context, width, height) => {
    let seed = 1;
    for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
            seed = (seed * 16807) % 2147483647;
            const level = Math.round(
                240 +
                    13 * (seed / 2147483647 - 0.5) +
                    6 * Math.cos(((y * 2 + x) * Math.PI) / 2) +
                    5 * Math.cos(((x - y) * Math.PI) / 2),
            );
            context.fillStyle = "rgb(" + level + "," + level + "," + level + ")";
            context.fillRect(x, y, 1, 1);
        }
    }
}, 128);
weaveTexture.wrapS = weaveTexture.wrapT = T.RepeatWrapping;
weaveTexture.repeat.set(5, 5);

export function createTextileMaterial(color: T.ColorRepresentation): T.Material {
    const key = "t" + new T.Color(color).getHexString();
    if (!materialCache.has(key)) {
        materialCache.set(
            key,
            new T.MeshStandardMaterial({
                color: tintColor(color, 1.1),
                map: weaveTexture,
                roughness: 0.92,
                bumpMap: weaveTexture,
                bumpScale: 0.035,
            }),
        );
    }
    return materialCache.get(key) as T.Material;
}

export const carbon = createMaterial(0x222733, 0.48, 0.12);
export const rubber = createMaterial(0x11141a, 0.77);
export const silver = createMaterial(0xc6ccd4, 0.31, 0.49);
export const steel = createMaterial(0x777f8b, 0.32, 0.56);

export function addMesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    color: T.ColorRepresentation | T.Material,
    x = 0,
    y = 0,
    z = 0,
): T.Mesh {
    const object = new T.Mesh(geometry, createMaterial(color));
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
}

export function addBox(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    radius = 0.16,
    segments = 2,
): T.Mesh {
    const geometry = radius
        ? new RoundedBoxGeometry(width, height, depth, segments, radius)
        : new T.BoxGeometry(width, height, depth);
    return addMesh(parent, geometry, color, x, y, z);
}

export function addCylinder(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    axis = "y",
    topRadius = radius,
    segments = 48,
): T.Mesh {
    const object = addMesh(
        parent,
        new T.CylinderGeometry(radius, topRadius, height, segments),
        color,
        x,
        y,
        z,
    );
    if (axis === "z") object.rotation.x = Math.PI / 2;
    if (axis === "x") object.rotation.z = -Math.PI / 2;
    return object;
}

export function addTorus(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    x: number,
    y: number,
    z: number,
    radius: number,
    tube: number,
    axis = "y",
    arc = FULL_CIRCLE,
): T.Mesh {
    const object = addMesh(parent, new T.TorusGeometry(radius, tube, 10, 64, arc), color, x, y, z);
    if (axis === "y") object.rotation.x = -Math.PI / 2;
    if (axis === "x") object.rotation.y = Math.PI / 2;
    return object;
}

export function addTube(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    points: number[][],
    tubeRadius: number,
    closed = false,
    steps = 0,
): T.Mesh {
    const curvePoints = points.map((point) => createVector(point[0], point[1], point[2]));
    const curve = new T.CatmullRomCurve3(curvePoints, closed);
    const segments = steps || Math.max(16, points.length * 3);
    return addMesh(parent, new T.TubeGeometry(curve, segments, tubeRadius, 7, closed), color);
}

// Four quarter-circle corner arcs form a rounded rectangular outline.
export function roundedRectanglePath(
    width: number,
    depth: number,
    radius: number,
    y = 0,
    stepsPerCorner = 6,
): number[][] {
    const path: number[][] = [];
    for (let corner = 0; corner < 4; corner++) {
        for (let step = 0; step <= stepsPerCorner; step++) {
            const angle = ((corner + step / stepsPerCorner) * Math.PI) / 2;
            const xSign = corner === 0 || corner === 3 ? 1 : -1;
            const zSign = corner < 2 ? 1 : -1;
            path.push([
                xSign * (width / 2 - radius) + Math.cos(angle) * radius,
                y,
                zSign * (depth / 2 - radius) + Math.sin(angle) * radius,
            ]);
        }
    }
    return path;
}

export function addTrim(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    width: number,
    depth: number,
    radius: number,
    y: number,
    thickness: number,
): T.Mesh {
    return addTube(
        parent,
        color,
        roundedRectanglePath(width, depth, radius, y),
        thickness,
        true,
        88,
    );
}

export function addLabel(
    parent: T.Object3D,
    painter: CanvasPainter,
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    angle = 0,
    vertical = false,
): T.Mesh {
    const texture = createCanvasTexture(
        painter,
        512,
        Math.max(40, Math.round((512 * depth) / width)),
    );
    const material = new T.MeshStandardMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -1,
    });
    const object = addMesh(parent, new T.PlaneGeometry(width, depth), material, x, y, z);
    object.castShadow = false;
    if (!vertical) object.rotation.x = -Math.PI / 2;
    object.rotation.z = angle;
    return object;
}

export function addPatch(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    foreground = "#fff",
    background = "#1e222c",
): T.Mesh {
    return addLabel(
        parent,
        (context, canvasWidth, canvasHeight) => {
            context.fillStyle = background;
            context.fillRect(0, 0, canvasWidth, canvasHeight);
            context.fillStyle = foreground;
            context.font = "bold 77px Arial";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText("Stowvelle", canvasWidth / 2, canvasHeight / 2 + 3);
        },
        x,
        y,
        z,
        width,
        depth,
    );
}

export function addZipper(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    angle = 0,
    scale = 1,
): void {
    const part = createGroup(parent, x, y, z);
    part.rotation.y = angle;
    part.scale.setScalar(scale);
    addBox(part, steel, 0, 0, 0, 1.05, 0.52, 1.55, 0.22);
    addTube(
        part,
        silver,
        [
            [-0.23, 0.13, -0.4],
            [-0.23, 0.51, -0.22],
            [0, 0.55, 0.56],
            [0.23, 0.36, 0.69],
            [0.23, 0.15, 0.78],
        ],
        0.1,
    );
    const tab = createGroup(part, 0, 0.25, 1.86);
    tab.rotation.x = 0.11;
    addTrim(tab, silver, 0.63, 2.45, 0.29, 0, 0.135);
    addBox(tab, silver, 0, 0, 0.6, 0.7, 0.23, 1.3, 0.1);
}

export function addShellRing(
    parent: T.Object3D,
    color: T.ColorRepresentation | T.Material,
    profile: number[][],
    radius: number,
    width: number,
    depth: number,
): T.Mesh {
    const positions: number[] = [];
    const indices: number[] = [];
    for (const ringStep of profile) {
        const path = roundedRectanglePath(
            width + 2 * ringStep[0],
            depth + 2 * ringStep[0],
            radius + ringStep[0],
            ringStep[1],
            10,
        );
        for (const point of path) {
            positions.push(point[0], point[1], point[2]);
        }
    }
    const pointsPerRing = 44;
    for (let ringIndex = 1; ringIndex < profile.length; ringIndex++) {
        for (let pointIndex = 0; pointIndex < pointsPerRing; pointIndex++) {
            const first = (ringIndex - 1) * pointsPerRing + pointIndex;
            const second = (ringIndex - 1) * pointsPerRing + ((pointIndex + 1) % pointsPerRing);
            indices.push(
                first,
                first + pointsPerRing,
                second,
                second,
                first + pointsPerRing,
                second + pointsPerRing,
            );
        }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = createMaterial(color).clone();
    material.side = T.DoubleSide;
    return addMesh(parent, geometry, material);
}

export function addWheel(parent: T.Object3D, x: number, y: number, z: number, scale: number): void {
    const wheel = createGroup(parent, x, y, z);
    wheel.scale.setScalar(scale);
    addBox(wheel, carbon, -1.5, 0.58, 0, 3.1, 2.5, 4.5, 1.1, 4);
    addCylinder(wheel, steel, -0.28, 0.36, 0, 0.96, 2, "x");
    addBox(wheel, carbon, 1, 0, 0, 3.8, 2.2, 1.2, 0.54);
    for (const side of [-1, 1]) {
        addCylinder(wheel, rubber, 1.75, -0.48, side * 1.12, 2.04, 1.06, "z");
        addTorus(wheel, rubber, 1.75, -0.48, side * 1.51, 1.81, 0.25, "z");
        addCylinder(wheel, carbon, 1.75, -0.48, side * 1.61, 1.54, 0.18, "z");
        addTorus(wheel, steel, 1.75, -0.48, side * 1.71, 1.17, 0.064, "z");
        addCylinder(wheel, rubber, 1.75, -0.48, side * 1.75, 0.7, 0.12, "z");
        addCylinder(wheel, steel, 1.75, -0.48, side * 1.84, 0.39, 0.06, "z");
    }
}
