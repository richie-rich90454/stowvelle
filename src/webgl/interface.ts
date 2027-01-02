import type * as T from "three";

export interface StudioRenderer {
    readonly backendName: "webgl" | "software";
    resize(width: number, height: number, ratio: number): void;
    renderScene(
        scene: T.Scene,
        camera: T.OrthographicCamera,
        moving: boolean,
        unitX: number,
        unitY: number,
        range: number,
    ): void;
    renderThumbnail(
        scene: T.Scene,
        camera: T.OrthographicCamera,
        targetCanvas: HTMLCanvasElement,
    ): void;
}
