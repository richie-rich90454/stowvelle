import { Matrix4, Matrix3, Vector3, DoubleSide } from "three";

// Orthographic, software Z buffer for browsers that disable WebGL.
// Uses the real meshes, camera and label textures, so picking stays accurate.
const images = new WeakMap();
function textureData(material) {
    const image = material.map?.image;
    if (!image?.getContext || material.map.repeat.x > 1) return null;
    if (!images.has(image))
        images.set(image, image.getContext("2d").getImageData(0, 0, image.width, image.height));
    return images.get(image);
}
let coords = new Float32Array(0);
export function raster(canvas, scene, camera, quick = false) {
    const ctx = canvas.getContext("2d");
    const W = canvas.width,
        H = canvas.height;
    if (!W || !H) return;
    const frame = ctx.createImageData(W, H),
        rgba = frame.data;
    const depth = new Float32Array(W * H);
    depth.fill(-1e6);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    const scale = H / (camera.top - camera.bottom);
    const view = new Matrix4(),
        normal = new Matrix3();
    const l = new Vector3(-0.44, 0.85, 0.29).normalize(),
        eye = new Vector3(0, 0, 1).transformDirection(camera.matrixWorld);
    const half = l.clone().add(eye).normalize();
    const draw = (mesh) => {
        const { geometry: g, material: mat } = mesh;
        const pos = g.attributes.position,
            indices = g.index?.array,
            no = g.attributes.normal.array;
        const src = pos.array,
            uv = g.attributes.uv?.array;
        if (coords.length < pos.count * 4) coords = new Float32Array(pos.count * 4);
        const c = coords;
        const m = view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).elements;
        const n = normal.getNormalMatrix(mesh.matrixWorld).elements;
        const base = mat.color.clone().convertLinearToSRGB();
        const r = base.r * 255,
            gc = base.g * 255,
            b = base.b * 255;
        const map = textureData(mat),
            pixels = map?.data;
        const shine = mat.isMeshBasicMaterial ? 0 : Math.max(0, 0.83 - mat.roughness) * 0.52;
        const back = mat.side === DoubleSide && mat.opacity === 1;
        const opacity = mat.opacity;
        for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
            const x = src[i],
                y = src[i + 1],
                z = src[i + 2];
            c[j] = W * 0.5 + (x * m[0] + y * m[4] + z * m[8] + m[12]) * scale;
            c[j + 1] = H * 0.5 - (x * m[1] + y * m[5] + z * m[9] + m[13]) * scale;
            c[j + 2] = x * m[2] + y * m[6] + z * m[10] + m[14];
            if (mat.isMeshBasicMaterial) {
                c[j + 3] = 1;
                continue;
            }
            const nx = no[i] * n[0] + no[i + 1] * n[3] + no[i + 2] * n[6],
                ny = no[i] * n[1] + no[i + 1] * n[4] + no[i + 2] * n[7],
                nz = no[i] * n[2] + no[i + 1] * n[5] + no[i + 2] * n[8];
            const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
            const key = (nx * l.x + ny * l.y + nz * l.z) * inv;
            const rim = (0.26 * nx + 0.52 * ny - 0.77 * nz) * inv;
            let spec = Math.max(0, (nx * half.x + ny * half.y + nz * half.z) * inv);
            spec *= spec;
            spec *= spec;
            spec *= spec;
            spec *= spec;
            c[j + 3] =
                0.665 +
                0.086 * ny * inv +
                0.285 * Math.max(0, key) +
                0.162 * Math.max(0, rim) +
                shine * spec;
        }
        const len = indices?.length ?? pos.count;
        for (let f = 0; f < len; f += 3) {
            const j = indices ? indices[f] : f,
                k = indices ? indices[f + 1] : f + 1,
                t = indices ? indices[f + 2] : f + 2;
            const a = j * 4,
                bb = k * 4,
                cc = t * 4;
            const x0 = c[a],
                y0 = c[a + 1],
                x1 = c[bb],
                y1 = c[bb + 1],
                x2 = c[cc],
                y2 = c[cc + 1];
            const ax = x1 - x0,
                ay = y1 - y0,
                bx = x2 - x0,
                by = y2 - y0;
            const area = ax * by - bx * ay;
            if (Math.abs(area) < 0.001 || (!back && area > 0)) continue;
            const xMin = Math.max(0, Math.ceil(Math.min(x0, x1, x2))),
                xMax = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2)));
            const yMin = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
                yMax = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2)));
            if (xMin > xMax || yMin > yMax) continue;
            const inv = 1 / area,
                du = by * inv,
                dv = -ay * inv;
            for (let y = yMin; y <= yMax; y++) {
                let u = ((xMin - x0) * by - (y - y0) * bx) * inv,
                    v = (ax * (y - y0) - ay * (xMin - x0)) * inv;
                for (let x = xMin, ii = y * W + xMin; x <= xMax; x++, ii++, u += du, v += dv) {
                    if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
                    const w = 1 - u - v,
                        z = c[a + 2] * w + c[bb + 2] * u + c[cc + 2] * v;
                    if (z < depth[ii] - 0.00005) continue;
                    const gain = c[a + 3] * w + c[bb + 3] * u + c[cc + 3] * v;
                    const m = ii * 4;
                    let red = r,
                        green = gc,
                        blue = b,
                        alpha = opacity;
                    if (map) {
                        const fx = Math.max(
                            0,
                            Math.min(
                                map.width - 1,
                                Math.floor(
                                    (uv[j * 2] * w + uv[k * 2] * u + uv[t * 2] * v) * map.width,
                                ),
                            ),
                        );
                        const fy = Math.max(
                            0,
                            Math.min(
                                map.height - 1,
                                Math.floor(
                                    (1 -
                                        uv[j * 2 + 1] * w -
                                        uv[k * 2 + 1] * u -
                                        uv[t * 2 + 1] * v) *
                                        map.height,
                                ),
                            ),
                        );
                        const at = 4 * (fx + fy * map.width);
                        alpha *= pixels[at + 3] / 255;
                        if (alpha < 0.003) continue;
                        red = pixels[at];
                        green = pixels[at + 1];
                        blue = pixels[at + 2];
                    }
                    if (!mat.isMeshBasicMaterial || opacity < 1) depth[ii] = z;
                    const oldAlpha = (rgba[m + 3] / 255) * (1 - alpha),
                        out = oldAlpha + alpha;
                    rgba[m] = (red * gain * alpha + rgba[m] * oldAlpha) / out;
                    rgba[m + 1] = (green * gain * alpha + rgba[m + 1] * oldAlpha) / out;
                    rgba[m + 2] = (blue * gain * alpha + rgba[m + 2] * oldAlpha) / out;
                    rgba[m + 3] = 255 * out;
                }
            }
        }
    };
    const meshes = [];
    scene.traverseVisible((o) => {
        if (o.isMesh) meshes.push(o);
    });
    meshes.sort((a, b) => a.renderOrder - b.renderOrder || b.material.opacity - a.material.opacity);
    for (const m of meshes) draw(m);
    // Local ambient occlusion from opposite pairs of screen-space rays.
    if (!quick) {
        const taps = [];
        for (let j = 0; j < 11; j++) {
            const d = Math.max(1, scale * (0.13 + Math.pow((j + 0.5) / 11, 2) * 3.5)),
                ang = j * 2.4;
            const dx = Math.round(Math.cos(ang) * d),
                dy = Math.round(Math.sin(ang) * d);
            taps.push(dx + W * dy, d / scale);
        }
        for (let i = 0; i < depth.length; i++) {
            const z = depth[i];
            if (z < -1e5) continue;
            let ao = 0;
            for (let j = 0; j < taps.length; j += 2) {
                const d = taps[j],
                    r = taps[j + 1];
                const a = depth[i - d] - z,
                    b = depth[i + d] - z;
                const h1 = Math.abs(a) < 12 ? a / (Math.abs(a) + r) : 0;
                const h2 = Math.abs(b) < 12 ? b / (Math.abs(b) + r) : 0;
                ao += Math.max(0, h1 + h2 - 0.035);
            }
            const f = 1 / (1 + ao * 0.103);
            rgba[i * 4] *= f;
            rgba[i * 4 + 1] *= f;
            rgba[i * 4 + 2] *= f;
        }
    }
    ctx.putImageData(frame, 0, 0);
}
