import * as T from "three";
import { luggage, objectModel, disposeObject } from "./webgl/models/index.ts";
import { product } from "./packing.ts";
import { createSoftwareBackend } from "./software.ts";
import { createWebGLBackend } from "./webgl/backend.ts";
import { addStudioLights, createContactShadow, createRoomGhost } from "./webgl/scene-helpers.ts";
import type { StudioRenderer } from "./webgl/interface.ts";
import type { ClearGap, Plan, Solution, StudioViewOptions } from "./types.ts";

const FULL_TURN = Math.PI * 2;
const DEFAULT_AZIMUTH = 0.52;
const DEFAULT_ELEVATION = 0.885;

interface SceneEntry {
    piece: Solution["placed"][number];
    object: T.Group;
    x: number;
    z: number;
    index: number;
}

export interface StudioHandle {
    load(plan: Plan, solution: Solution): void;
    view(options?: StudioViewOptions, animate?: boolean): void;
    thumbnail(kind: string, color: string): string;
    zoom(step: number): void;
    snapshot(): string;
    render(): void;
}

function clamp(value: number, minimum: number, maximum: number): number {
    return Math.max(minimum, Math.min(maximum, value));
}

export function createStudio(
    container: HTMLElement,
    onSelect: (key?: string) => void,
    zoomChange: (value: number) => void,
    refresh: (point: [number, number] | null) => void,
): StudioHandle | null {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Interactive luggage model");
    canvas.tabIndex = 0;
    container.prepend(canvas);

    let backend: StudioRenderer | null = null;
    try {
        backend = createWebGLBackend(canvas);
    } catch {
        backend = null;
    }
    if (!backend) {
        if (!canvas.getContext("2d")) {
            canvas.remove();
            return null;
        }
        backend = createSoftwareBackend(canvas);
    }
    const activeBackend = backend;
    canvas.dataset.renderer = activeBackend.backendName;

    const scene = new T.Scene();
    const key = addStudioLights(scene, true);
    const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 450);
    const raycaster = new T.Raycaster();
    const pointer = new T.Vector2();
    const root = new T.Group();
    scene.add(root);
    const gap = createRoomGhost();
    root.add(gap);
    const modelCache = new Map<string, T.Group>();
    const iconCache = new Map<string, string>();

    let yaw = DEFAULT_AZIMUTH;
    let tilt = DEFAULT_ELEVATION;
    let zoom = 1;
    let current: Plan | undefined;
    let caseRoot: T.Group | undefined;
    let contactShadow: T.Mesh | undefined;
    let bagHash = "";
    let mode: "packed" | "top" | "apart" = "packed";
    let selected = "";
    let liftKeys: string[] = [];
    let step = -1;
    let width = 0;
    let height = 0;
    let span = 50;
    let scale = 1;
    let top = 0;
    let pending = false;
    let flight: ((time: number) => void) | null = null;
    let entries: SceneEntry[] = [];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function render(): void {
        pending = false;
        if (!current || !width || !height) return;
        const bag = current.bag;
        const longestSide = Math.max(bag.w, bag.d, bag.h);
        scale = 52 / longestSide;
        root.scale.setScalar(scale);
        const targetHeight = top * scale;
        const centerY = targetHeight * 0.381;
        const sizeX = (bag.w + 10 / Math.max(1, scale)) * scale;
        const sizeZ = (bag.d + 7 / Math.max(1, scale)) * scale;
        const horizontalSpan = sizeX * Math.abs(Math.cos(yaw)) + sizeZ * Math.abs(Math.sin(yaw));
        const verticalSpan =
            (sizeZ * Math.abs(Math.cos(yaw)) + sizeX * Math.abs(Math.sin(yaw))) * Math.sin(tilt) +
            (targetHeight + 3) * Math.cos(tilt);
        const aspect = width / height;
        span =
            Math.max(
                verticalSpan * (mode === "top" ? 1.19 : 1.085),
                (horizontalSpan * 1.126) / aspect,
            ) / zoom;
        lens.position.set(
            165 * Math.cos(tilt) * Math.sin(yaw),
            165 * Math.sin(tilt) + centerY,
            165 * Math.cos(tilt) * Math.cos(yaw),
        );
        lens.lookAt(0, centerY, 0);
        lens.top = span / 2;
        lens.bottom = -span / 2;
        lens.left = (-span * aspect) / 2;
        lens.right = (span * aspect) / 2;
        lens.updateProjectionMatrix();
        key.position.y = 85 + targetHeight * 0.48;
        key.shadow.camera.far = 200 + targetHeight;
        key.shadow.camera.updateProjectionMatrix();

        activeBackend.renderScene(
            scene,
            lens,
            !!(flight || fingers.size),
            1 / (span * aspect),
            1 / span,
            lens.far - lens.near,
        );

        const tracked = entries.find((entry) => entry.piece.key === selected);
        let center: T.Vector3 | null = null;
        if (gap.visible) {
            center = gap.position.clone();
        } else if (tracked) {
            center = tracked.object.position.clone();
            center.y += tracked.piece.h * 0.97;
        }
        if (center) {
            center.multiplyScalar(scale).project(lens);
            refresh([((center.x + 1) * width) / 2, ((1 - center.y) * height) / 2]);
        } else {
            refresh(null);
        }
    }

    function schedule(): void {
        if (!pending) {
            pending = true;
            requestAnimationFrame(render);
        }
    }

    function resize(): void {
        width = container.clientWidth;
        height = container.clientHeight;
        const ratio = Math.min(
            window.devicePixelRatio || 1,
            2,
            Math.sqrt(2900000 / Math.max(1, width * height)),
        );
        activeBackend.resize(width, height, ratio);
        schedule();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    function source(kind: string, color: string): T.Group {
        const key = kind + color;
        if (!modelCache.has(key)) {
            if (modelCache.size > 95) {
                for (const [cachedKey, model] of modelCache) {
                    const inUse =
                        (current
                            ? current.items.some((item) => item.kind + item.color === cachedKey)
                            : false) || iconCache.has(cachedKey);
                    if (!inUse) {
                        disposeObject(model);
                        modelCache.delete(cachedKey);
                        if (modelCache.size < 80) break;
                    }
                }
            }
            modelCache.set(key, objectModel(kind, color));
        }
        return modelCache.get(key) as T.Group;
    }

    const thumbnailScene = new T.Scene();
    addStudioLights(thumbnailScene, false);
    const thumbnailCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);

    function thumbnail(kind: string, color: string): string {
        const cacheKey = kind + color;
        const cached = iconCache.get(cacheKey);
        if (cached !== undefined) return cached;
        const model = source(kind, color).clone();
        const dimensions = product(kind);
        const wrap = new T.Group();
        wrap.add(model);
        wrap.scale.set(dimensions.w, dimensions.h, dimensions.d);
        wrap.position.y = -dimensions.h / 2;
        thumbnailScene.add(wrap);
        const framing =
            1.09 *
            Math.max(
                dimensions.w * 0.93 + dimensions.d * 0.405,
                (dimensions.d * 0.93 + dimensions.w * 0.405) * 0.8 + dimensions.h * 0.58,
            );
        thumbnailCamera.position.set(22, kind === "pass" ? 114 : 65, 48);
        thumbnailCamera.lookAt(0, 0, 0);
        thumbnailCamera.left = -framing / 2;
        thumbnailCamera.bottom = -framing / 2;
        thumbnailCamera.top = framing / 2;
        thumbnailCamera.right = framing / 2;
        thumbnailCamera.updateProjectionMatrix();
        const surface = document.createElement("canvas");
        surface.width = 144;
        surface.height = 144;
        activeBackend.renderThumbnail(thumbnailScene, thumbnailCamera, surface);
        thumbnailScene.remove(wrap);
        const url = surface.toDataURL();
        iconCache.set(cacheKey, url);
        if (iconCache.size > 90) {
            iconCache.delete(iconCache.keys().next().value as string);
        }
        return url;
    }

    function load(plan: Plan, solution: Solution): void {
        current = plan;
        const bag = plan.bag;
        const serializedBag = JSON.stringify(bag);
        if (bagHash !== serializedBag) {
            if (caseRoot && contactShadow) {
                root.remove(caseRoot, contactShadow);
                disposeObject(caseRoot);
                disposeObject(contactShadow);
            }
            caseRoot = luggage(bag);
            contactShadow = createContactShadow(bag.w, bag.d);
            root.add(caseRoot, contactShadow);
            bagHash = serializedBag;
        }
        const previous = new Map(entries.map((entry) => [entry.piece.key, entry]));
        for (const entry of entries) root.remove(entry.object);
        entries = solution.placed.map((piece, index) => {
            const object = new T.Group();
            const model = source(piece.kind, piece.color).clone();
            object.add(model);
            object.scale.set(
                piece.turned ? piece.d : piece.w,
                piece.h,
                piece.turned ? piece.w : piece.d,
            );
            if (piece.turned) object.rotation.y = Math.PI / 2;
            object.userData.key = piece.key;
            const x = piece.x + piece.w / 2 - bag.w / 2;
            const z = piece.z + piece.d / 2 - bag.d / 2;
            root.add(object);
            object.position.set(x, piece.y, z);
            let layer = 0;
            for (let earlier = 0; earlier < index; earlier++) {
                const lower = solution.placed[earlier];
                if (lower.y + lower.h <= piece.y + 0.0001) {
                    layer = Math.max(layer, (lower.layer || 0) + 1);
                }
            }
            piece.layer = layer;
            const oldEntry = previous.get(piece.key);
            if (oldEntry) object.position.copy(oldEntry.object.position);
            return { piece, object, x, z, index };
        });
        if (!top) top = bag.h;
        schedule();
    }

    function view(options: StudioViewOptions = {}, animate = true): void {
        if (!current) return;
        const bag = current.bag;
        const previousMode = mode;
        if (options.mode) mode = options.mode;
        selected = options.selected || "";
        liftKeys = options.lift || [];
        step = options.step ?? -1;
        gap.visible = !!options.gap;
        const gapBox = options.gap as ClearGap | null | undefined;
        if (gapBox) {
            gap.position.set(
                gapBox.x + gapBox.w / 2 - bag.w / 2,
                gapBox.y + gapBox.h / 2 + 0.055,
                gapBox.z + gapBox.d / 2 - bag.d / 2,
            );
            gap.scale.set(gapBox.w, gapBox.h, gapBox.d);
        }
        const turnCamera = options.reset || previousMode !== mode;
        const endYaw = turnCamera ? (mode === "top" ? 0 : DEFAULT_AZIMUTH) : yaw;
        let endTilt = tilt;
        if (turnCamera) {
            if (mode === "top") endTilt = Math.PI / 2 - 0.0001;
            else if (mode === "apart") endTilt = 0.61;
            else endTilt = DEFAULT_ELEVATION;
        }
        if (turnCamera) zoom = 1;
        zoomChange(zoom);
        const longestSide = Math.max(bag.w, bag.d, bag.h);
        let endTop = bag.h;
        const targets = entries.map((entry) => {
            const chosen = entry.piece.key === selected;
            entry.object.visible =
                (step < 0 || step >= entry.index) && !liftKeys.includes(entry.piece.key);
            const spread = mode === "apart" ? 1.182 : 1;
            let targetY = entry.piece.y;
            if (mode === "apart")
                targetY += (0.19 + (entry.piece.layer || 0) * 0.219) * longestSide;
            if (chosen && mode !== "top") targetY += longestSide * 0.094;
            if (entry.object.visible) endTop = Math.max(endTop, targetY + entry.piece.h);
            return {
                object: entry.object,
                from: entry.object.position.clone(),
                to: new T.Vector3(entry.x * spread, targetY, entry.z * spread),
            };
        });
        if (contactShadow) contactShadow.visible = mode !== "top";
        const startTime = performance.now();
        const startTop = top;
        const startYaw = yaw;
        const startTilt = tilt;
        const deltaYaw = Math.atan2(Math.sin(endYaw - startYaw), Math.cos(endYaw - startYaw));

        const animateFrame = (time: number): void => {
            if (flight !== animateFrame) return;
            const progress = animate && !reducedMotion ? clamp((time - startTime) / 460, 0, 1) : 1;
            const eased = progress * progress * (3 - 2 * progress);
            top = startTop + (endTop - startTop) * eased;
            yaw = startYaw + deltaYaw * eased;
            tilt = startTilt + (endTilt - startTilt) * eased;
            for (const target of targets)
                target.object.position.lerpVectors(target.from, target.to, eased);
            schedule();
            if (progress < 1) requestAnimationFrame(animateFrame);
            else flight = null;
        };
        flight = animateFrame;
        animateFrame(startTime);
    }

    function finish(): void {
        if (flight) flight(performance.now() + 1000);
    }

    function hit(clientX: number, clientY: number): string | undefined {
        const rect = canvas.getBoundingClientRect();
        pointer.set(
            ((clientX - rect.left) * 2) / rect.width - 1,
            1 - ((clientY - rect.top) * 2) / rect.height,
        );
        raycaster.setFromCamera(pointer, lens);
        const targets: T.Object3D[] = [];
        for (const entry of entries) {
            if (entry.object.visible) targets.push(entry.object);
        }
        if (caseRoot) targets.push(caseRoot);
        const intersection = raycaster.intersectObjects(targets, true)[0];
        let node: T.Object3D | undefined = intersection
            ? intersection.object || undefined
            : undefined;
        while (node && !node.userData.key) node = node.parent || undefined;
        return node ? (node.userData.key as string) : undefined;
    }

    function changeZoom(amount: number): void {
        zoom = clamp(amount, 0.58, 2.45);
        zoomChange(zoom);
        schedule();
    }

    const fingers = new Map<number, { x: number; y: number }>();
    let dragStart = [0, 0];
    let moved = false;
    let initialDistance = 0;
    let initialZoom = 1;
    function pinchDistance(): number {
        const points = Array.from(fingers.values());
        return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    }
    canvas.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        finish();
        canvas.setPointerCapture(event.pointerId);
        fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (fingers.size === 1) {
            dragStart = [event.clientX, event.clientY];
            moved = false;
        }
        if (fingers.size === 2) {
            initialDistance = pinchDistance();
            initialZoom = zoom;
            moved = true;
        }
        canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (event) => {
        const previous = fingers.get(event.pointerId);
        if (!previous) return;
        const deltaX = event.clientX - previous.x;
        const deltaY = event.clientY - previous.y;
        previous.x = event.clientX;
        previous.y = event.clientY;
        if (fingers.size === 2) {
            changeZoom((initialZoom * pinchDistance()) / Math.max(1, initialDistance));
            return;
        }
        if (Math.hypot(event.clientX - dragStart[0], event.clientY - dragStart[1]) > 4)
            moved = true;
        if (moved) {
            yaw = (yaw - deltaX * 0.008) % FULL_TURN;
            tilt = clamp(tilt + deltaY * 0.007, 0.14, 1.57069);
            schedule();
        }
    });
    function release(event: PointerEvent): void {
        if (!fingers.has(event.pointerId)) return;
        fingers.delete(event.pointerId);
        if (activeBackend.backendName === "software") schedule();
        canvas.style.cursor = "grab";
        if (!moved && event.type === "pointerup") onSelect(hit(event.clientX, event.clientY));
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            changeZoom(zoom * Math.exp(-0.00135 * event.deltaY));
        },
        { passive: false },
    );
    canvas.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        finish();
        yaw += 0.14 * ((event.key === "ArrowLeft" ? 1 : 0) - (event.key === "ArrowRight" ? 1 : 0));
        tilt = clamp(
            tilt + 0.12 * ((event.key === "ArrowDown" ? 1 : 0) - (event.key === "ArrowUp" ? 1 : 0)),
            0.14,
            1.57069,
        );
        schedule();
    });

    return {
        load,
        view,
        thumbnail,
        zoom: (amount) => changeZoom(amount === 0 ? 1 : zoom + amount),
        snapshot() {
            finish();
            render();
            return canvas.toDataURL();
        },
        render,
    };
}
