import * as T from "three";
import { product } from "../../packing.ts";
import { luggage } from "./case.ts";
import { addBook, addBottle, addCamera, addElectronic, addHeadphones } from "./gadgets.ts";
import { addGarment, addPouch } from "./garments.ts";
import {
    addBox,
    addTrim,
    createGroup,
    createVector,
    materialCache,
    tintColor,
    weaveTexture,
} from "./shared.ts";

export { createMaterial } from "./shared.ts";
export { luggage };

export function objectModel(kind: string, color: string): T.Group {
    const item = product(kind);
    const width = item.w;
    const height = item.h;
    const depth = item.d;
    const model = createGroup();
    switch (kind) {
        case "crew":
        case "tee":
        case "jeans":
        case "shorts":
        case "hoodie":
        case "towel":
        case "scarf":
        case "socks":
            addGarment(model, kind, color, width, height, depth);
            break;
        case "camera":
            addCamera(model, color);
            break;
        case "cans":
            addHeadphones(model, color);
            break;
        case "flask":
        case "soap":
            addBottle(model, color, kind, width, height, depth);
            break;
        case "laptop":
        case "tablet":
        case "power":
        case "charger":
            addElectronic(model, color, kind, width, height, depth);
            break;
        case "wash":
        case "med":
        case "cube":
        case "pouch":
            addPouch(model, kind, color, width, height, depth);
            break;
        case "pass":
        case "novel":
        case "book":
            addBook(model, color, kind, width, height, depth);
            break;
        case "wallet":
            addBox(model, color, 0, height / 2, 0, width - 0.1, height - 0.1, depth - 0.1, 0.64);
            addTrim(
                model,
                tintColor(color, 0.5),
                width - 0.15,
                depth - 0.15,
                1.11,
                height * 0.6,
                0.08,
            );
            break;
        default:
            addBox(model, color, 0, height / 2, 0, width - 0.1, height - 0.1, depth - 0.1, 0.78, 4);
            addBox(
                model,
                tintColor(color, 1.55),
                0,
                height,
                0,
                width * 0.19,
                0.04,
                depth - 0.27,
                0.019,
            );
    }
    const bounds = new T.Box3().setFromObject(model, true);
    const size = bounds.getSize(createVector(0, 0, 0));
    const center = bounds.getCenter(createVector(0, 0, 0));
    model.scale.set((width * 0.98) / size.x, (height * 0.992) / size.y, (depth * 0.98) / size.z);
    model.position.set(
        -center.x * model.scale.x,
        -bounds.min.y * model.scale.y,
        -center.z * model.scale.z,
    );
    const root = createGroup();
    root.add(model);
    // Normalized model fits its stated rectangular envelope.
    root.scale.set(1 / width, 1 / height, 1 / depth);
    return root;
}

function isCachedMaterial(material: T.Material): boolean {
    for (const cached of materialCache.values()) {
        if (cached === material) return true;
    }
    return false;
}

export function disposeObject(root: T.Object3D): void {
    root.traverse((node) => {
        const renderable = node as T.Mesh;
        if (renderable.geometry) renderable.geometry.dispose();
        const material = renderable.material as T.Material | undefined;
        if (!material || isCachedMaterial(material)) return;
        const textureMap = (material as T.MeshStandardMaterial).map;
        if (textureMap && textureMap !== weaveTexture) textureMap.dispose();
        material.dispose();
    });
}
