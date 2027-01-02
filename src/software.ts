import { DoubleSide, Matrix3, Matrix4, Vector3 } from "three";
import type * as T from "three";
import type { StudioRenderer } from "./webgl/interface.ts";

// Orthographic, software Z buffer for browsers that disable WebGL.
// Uses the real meshes, camera and label textures, so picking stays accurate.
const imageCache = new WeakMap<HTMLCanvasElement, ImageData>();

function texturePixels(material: T.MeshStandardMaterial): ImageData | null {
    const texture = material.map;
    if (!texture) return null;
    const image = texture.image as HTMLCanvasElement | undefined;
    if (!image || !image.getContext || texture.repeat.x > 1) return null;
    if (!imageCache.has(image)) {
        const context = image.getContext("2d");
        if (!context) return null;
        imageCache.set(image, context.getImageData(0, 0, image.width, image.height));
    }
    return imageCache.get(image) as ImageData;
}

let sharedCoordinates = new Float32Array(0);

export function rasterizeScene(
    canvas: HTMLCanvasElement,
    scene: T.Scene,
    camera: T.OrthographicCamera,
    quick = false,
): void {
    const context = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    if (!context || !width || !height) return;
    const frame = context.createImageData(width, height);
    const rgba = frame.data;
    const depth = new Float32Array(width * height);
    depth.fill(-1e6);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    const scale = height / (camera.top - camera.bottom);
    const viewMatrix = new Matrix4();
    const normalMatrix = new Matrix3();
    const lightDirection = new Vector3(-0.44, 0.85, 0.29).normalize();
    const eyeDirection = new Vector3(0, 0, 1).transformDirection(camera.matrixWorld);
    const halfVector = lightDirection.clone().add(eyeDirection).normalize();

    function drawMesh(mesh: T.Mesh): void {
        const geometry = mesh.geometry;
        const material = mesh.material as T.MeshStandardMaterial;
        const position = geometry.attributes.position;
        const indices = geometry.index ? geometry.index.array : null;
        const normals = geometry.attributes.normal.array as Float32Array;
        const positions = position.array as Float32Array;
        const uvs = geometry.attributes.uv ? (geometry.attributes.uv.array as Float32Array) : null;
        if (sharedCoordinates.length < position.count * 4) {
            sharedCoordinates = new Float32Array(position.count * 4);
        }
        const coordinates = sharedCoordinates;
        const modelView = viewMatrix.multiplyMatrices(
            camera.matrixWorldInverse,
            mesh.matrixWorld,
        ).elements;
        const normalValues = normalMatrix.getNormalMatrix(mesh.matrixWorld).elements;
        const baseColor = material.color.clone().convertLinearToSRGB();
        const redBase = baseColor.r * 255;
        const greenBase = baseColor.g * 255;
        const blueBase = baseColor.b * 255;
        const texture = texturePixels(material);
        const pixels = texture ? texture.data : null;
        const isBasic = "isMeshBasicMaterial" in material && material.isMeshBasicMaterial === true;
        const shine = isBasic ? 0 : Math.max(0, 0.83 - material.roughness) * 0.52;
        const drawBackFaces = material.side === DoubleSide && material.opacity === 1;
        const opacity = material.opacity;

        // Transform vertices into screen space and precompute their shading gain.
        for (
            let vertexIndex = 0, offset = 0;
            vertexIndex < positions.length;
            vertexIndex += 3, offset += 4
        ) {
            const x = positions[vertexIndex];
            const y = positions[vertexIndex + 1];
            const z = positions[vertexIndex + 2];
            coordinates[offset] =
                width * 0.5 +
                (x * modelView[0] + y * modelView[4] + z * modelView[8] + modelView[12]) * scale;
            coordinates[offset + 1] =
                height * 0.5 -
                (x * modelView[1] + y * modelView[5] + z * modelView[9] + modelView[13]) * scale;
            coordinates[offset + 2] =
                x * modelView[2] + y * modelView[6] + z * modelView[10] + modelView[14];
            if (isBasic) {
                coordinates[offset + 3] = 1;
                continue;
            }
            const normalX =
                normals[vertexIndex] * normalValues[0] +
                normals[vertexIndex + 1] * normalValues[3] +
                normals[vertexIndex + 2] * normalValues[6];
            const normalY =
                normals[vertexIndex] * normalValues[1] +
                normals[vertexIndex + 1] * normalValues[4] +
                normals[vertexIndex + 2] * normalValues[7];
            const normalZ =
                normals[vertexIndex] * normalValues[2] +
                normals[vertexIndex + 1] * normalValues[5] +
                normals[vertexIndex + 2] * normalValues[8];
            const inverseLength =
                1 / (Math.sqrt(normalX * normalX + normalY * normalY + normalZ * normalZ) || 1);
            const keyLight =
                (normalX * lightDirection.x +
                    normalY * lightDirection.y +
                    normalZ * lightDirection.z) *
                inverseLength;
            const rimLight = (0.26 * normalX + 0.52 * normalY - 0.77 * normalZ) * inverseLength;
            let specular = Math.max(
                0,
                (normalX * halfVector.x + normalY * halfVector.y + normalZ * halfVector.z) *
                    inverseLength,
            );
            specular *= specular;
            specular *= specular;
            specular *= specular;
            specular *= specular;
            coordinates[offset + 3] =
                0.665 +
                0.086 * normalY * inverseLength +
                0.285 * Math.max(0, keyLight) +
                0.162 * Math.max(0, rimLight) +
                shine * specular;
        }

        const indexCount = indices ? indices.length : position.count;
        for (let face = 0; face < indexCount; face += 3) {
            const firstIndex = indices ? indices[face] : face;
            const secondIndex = indices ? indices[face + 1] : face + 1;
            const thirdIndex = indices ? indices[face + 2] : face + 2;
            const firstOffset = firstIndex * 4;
            const secondOffset = secondIndex * 4;
            const thirdOffset = thirdIndex * 4;
            const firstScreenX = coordinates[firstOffset];
            const firstScreenY = coordinates[firstOffset + 1];
            const secondScreenX = coordinates[secondOffset];
            const secondScreenY = coordinates[secondOffset + 1];
            const thirdScreenX = coordinates[thirdOffset];
            const thirdScreenY = coordinates[thirdOffset + 1];
            const edgeAX = secondScreenX - firstScreenX;
            const edgeAY = secondScreenY - firstScreenY;
            const edgeBX = thirdScreenX - firstScreenX;
            const edgeBY = thirdScreenY - firstScreenY;
            const area = edgeAX * edgeBY - edgeBX * edgeAY;
            if (Math.abs(area) < 0.001 || (!drawBackFaces && area > 0)) continue;
            const xMin = Math.max(
                0,
                Math.ceil(Math.min(firstScreenX, secondScreenX, thirdScreenX)),
            );
            const xMax = Math.min(
                width - 1,
                Math.floor(Math.max(firstScreenX, secondScreenX, thirdScreenX)),
            );
            const yMin = Math.max(
                0,
                Math.ceil(Math.min(firstScreenY, secondScreenY, thirdScreenY)),
            );
            const yMax = Math.min(
                height - 1,
                Math.floor(Math.max(firstScreenY, secondScreenY, thirdScreenY)),
            );
            if (xMin > xMax || yMin > yMax) continue;
            const inverseArea = 1 / area;
            const stepWeightSecond = edgeBY * inverseArea;
            const stepWeightThird = -edgeAY * inverseArea;
            for (let screenY = yMin; screenY <= yMax; screenY++) {
                let weightSecond =
                    ((xMin - firstScreenX) * edgeBY - (screenY - firstScreenY) * edgeBX) *
                    inverseArea;
                let weightThird =
                    (edgeAX * (screenY - firstScreenY) - edgeAY * (xMin - firstScreenX)) *
                    inverseArea;
                for (
                    let screenX = xMin, pixel = screenY * width + xMin;
                    screenX <= xMax;
                    screenX++,
                        pixel++,
                        weightSecond += stepWeightSecond,
                        weightThird += stepWeightThird
                ) {
                    if (
                        weightSecond < -0.00001 ||
                        weightThird < -0.00001 ||
                        weightSecond + weightThird > 1.00001
                    ) {
                        continue;
                    }
                    const weightFirst = 1 - weightSecond - weightThird;
                    const depthValue =
                        coordinates[firstOffset + 2] * weightFirst +
                        coordinates[secondOffset + 2] * weightSecond +
                        coordinates[thirdOffset + 2] * weightThird;
                    if (depthValue < depth[pixel] - 0.00005) continue;
                    const gain =
                        coordinates[firstOffset + 3] * weightFirst +
                        coordinates[secondOffset + 3] * weightSecond +
                        coordinates[thirdOffset + 3] * weightThird;
                    const offset = pixel * 4;
                    let red = redBase;
                    let green = greenBase;
                    let blue = blueBase;
                    let alpha = opacity;
                    if (texture && pixels && uvs) {
                        const textureX = Math.max(
                            0,
                            Math.min(
                                texture.width - 1,
                                Math.floor(
                                    (uvs[firstIndex * 2] * weightFirst +
                                        uvs[secondIndex * 2] * weightSecond +
                                        uvs[thirdIndex * 2] * weightThird) *
                                        texture.width,
                                ),
                            ),
                        );
                        const textureY = Math.max(
                            0,
                            Math.min(
                                texture.height - 1,
                                Math.floor(
                                    (1 -
                                        uvs[firstIndex * 2 + 1] * weightFirst -
                                        uvs[secondIndex * 2 + 1] * weightSecond -
                                        uvs[thirdIndex * 2 + 1] * weightThird) *
                                        texture.height,
                                ),
                            ),
                        );
                        const sampled = 4 * (textureX + textureY * texture.width);
                        alpha *= pixels[sampled + 3] / 255;
                        if (alpha < 0.003) continue;
                        red = pixels[sampled];
                        green = pixels[sampled + 1];
                        blue = pixels[sampled + 2];
                    }
                    if (!isBasic || opacity < 1) depth[pixel] = depthValue;
                    const oldAlpha = (rgba[offset + 3] / 255) * (1 - alpha);
                    const outAlpha = oldAlpha + alpha;
                    rgba[offset] = (red * gain * alpha + rgba[offset] * oldAlpha) / outAlpha;
                    rgba[offset + 1] =
                        (green * gain * alpha + rgba[offset + 1] * oldAlpha) / outAlpha;
                    rgba[offset + 2] =
                        (blue * gain * alpha + rgba[offset + 2] * oldAlpha) / outAlpha;
                    rgba[offset + 3] = 255 * outAlpha;
                }
            }
        }
    }

    const meshes: T.Mesh[] = [];
    scene.traverseVisible((object) => {
        if ((object as T.Mesh).isMesh) meshes.push(object as T.Mesh);
    });
    meshes.sort((first, second) => {
        const order = first.renderOrder - second.renderOrder;
        return (
            order ||
            (second.material as T.Material).opacity - (first.material as T.Material).opacity
        );
    });
    for (const mesh of meshes) drawMesh(mesh);

    // Local ambient occlusion from opposite pairs of screen-space rays.
    if (!quick) {
        const taps: number[] = [];
        for (let index = 0; index < 11; index++) {
            const distance = Math.max(1, scale * (0.13 + Math.pow((index + 0.5) / 11, 2) * 3.5));
            const angle = index * 2.4;
            const offsetX = Math.round(Math.cos(angle) * distance);
            const offsetY = Math.round(Math.sin(angle) * distance);
            taps.push(offsetX + width * offsetY, distance / scale);
        }
        for (let pixel = 0; pixel < depth.length; pixel++) {
            const centerDepth = depth[pixel];
            if (centerDepth < -1e5) continue;
            let occlusion = 0;
            for (let tap = 0; tap < taps.length; tap += 2) {
                const offset = taps[tap];
                const radius = taps[tap + 1];
                const forward = depth[pixel - offset] - centerDepth;
                const backward = depth[pixel + offset] - centerDepth;
                const horizonA =
                    Math.abs(forward) < 12 ? forward / (Math.abs(forward) + radius) : 0;
                const horizonB =
                    Math.abs(backward) < 12 ? backward / (Math.abs(backward) + radius) : 0;
                occlusion += Math.max(0, horizonA + horizonB - 0.035);
            }
            const shade = 1 / (1 + occlusion * 0.103);
            rgba[pixel * 4] *= shade;
            rgba[pixel * 4 + 1] *= shade;
            rgba[pixel * 4 + 2] *= shade;
        }
    }
    context.putImageData(frame, 0, 0);
}

export function createSoftwareBackend(canvas: HTMLCanvasElement): StudioRenderer {
    let viewportWidth = 0;
    let viewportHeight = 0;
    return {
        backendName: "software",
        resize(width, height) {
            viewportWidth = width;
            viewportHeight = height;
        },
        renderScene(scene, camera, moving) {
            const factor = Math.min(
                moving ? 0.8 : 1.68,
                Math.sqrt((moving ? 450000 : 1950000) / (viewportWidth * viewportHeight)),
            );
            canvas.width = Math.floor(viewportWidth * factor);
            canvas.height = Math.floor(viewportHeight * factor);
            rasterizeScene(canvas, scene, camera, moving);
        },
        renderThumbnail(scene, camera, targetCanvas) {
            rasterizeScene(targetCanvas, scene, camera);
        },
    };
}
