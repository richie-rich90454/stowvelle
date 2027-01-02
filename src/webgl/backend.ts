import * as T from "three";
import type { StudioRenderer } from "./interface.ts";
import { createPostProcess } from "./postprocess.ts";

const THUMBNAIL_SIZE = 144;

export function createWebGLBackend(canvas: HTMLCanvasElement): StudioRenderer | null {
    const contextAttributes: WebGLContextAttributes = {
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        premultipliedAlpha: false,
        powerPreference: "high-performance",
    };
    let renderer: T.WebGLRenderer | null = null;
    try {
        const context = canvas.getContext("webgl2", contextAttributes);
        if (context) renderer = new T.WebGLRenderer({ canvas, context, ...contextAttributes });
    } catch {
        return null;
    }
    if (!renderer) return null;
    const activeRenderer = renderer;
    activeRenderer.setClearColor(0, 0);
    activeRenderer.shadowMap.enabled = true;
    activeRenderer.shadowMap.type = T.PCFShadowMap;

    const post = createPostProcess();
    const renderBuffer = new T.WebGLRenderTarget(2, 2, {
        samples: 4,
        type: activeRenderer.extensions.has("EXT_color_buffer_float")
            ? T.HalfFloatType
            : T.UnsignedByteType,
    });
    renderBuffer.depthTexture = new T.DepthTexture(2, 2, T.UnsignedIntType);
    post.material.uniforms.rgb.value = renderBuffer.texture;
    post.material.uniforms.zMap.value = renderBuffer.depthTexture;
    const thumbnailTarget = new T.WebGLRenderTarget(THUMBNAIL_SIZE, THUMBNAIL_SIZE, {
        samples: 4,
        colorSpace: T.SRGBColorSpace,
    });

    return {
        backendName: "webgl",
        resize(width, height, ratio) {
            activeRenderer.setPixelRatio(ratio);
            activeRenderer.setSize(width, height, false);
            renderBuffer.setSize(
                Math.max(1, Math.floor(width * ratio)),
                Math.max(1, Math.floor(height * ratio)),
            );
        },
        renderScene(scene, camera, _moving, unitX, unitY, range) {
            post.material.uniforms.unit.value.set(unitX, unitY);
            post.material.uniforms.range.value = range;
            activeRenderer.setRenderTarget(renderBuffer);
            activeRenderer.render(scene, camera);
            activeRenderer.setRenderTarget(null);
            activeRenderer.render(post.scene, post.camera);
        },
        renderThumbnail(scene, camera, targetCanvas) {
            activeRenderer.setRenderTarget(thumbnailTarget);
            activeRenderer.render(scene, camera);
            const pixels = new Uint8Array(THUMBNAIL_SIZE * THUMBNAIL_SIZE * 4);
            activeRenderer.readRenderTargetPixels(
                thumbnailTarget,
                0,
                0,
                THUMBNAIL_SIZE,
                THUMBNAIL_SIZE,
                pixels,
            );
            activeRenderer.setRenderTarget(null);
            const context2d = targetCanvas.getContext("2d");
            if (!context2d) return;
            const image = context2d.createImageData(THUMBNAIL_SIZE, THUMBNAIL_SIZE);
            // WebGL reads bottom-up; flip the rows for the 2D icon canvas.
            for (let row = 0; row < THUMBNAIL_SIZE; row++) {
                const sourceStart = (THUMBNAIL_SIZE - 1 - row) * THUMBNAIL_SIZE * 4;
                image.data.set(
                    pixels.subarray(sourceStart, sourceStart + THUMBNAIL_SIZE * 4),
                    row * THUMBNAIL_SIZE * 4,
                );
            }
            context2d.putImageData(image, 0, 0);
        },
    };
}
