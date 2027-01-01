import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { product } from "./packing.js";
const PI = Math.PI,
    TAU = 2 * PI;
const v = (x, y, z) => new T.Vector3(x, y, z);
const tint = (c, b) => new T.Color(c).multiplyScalar(b);
function group(p, x = 0, y = 0, z = 0) {
    const o = new T.Group();
    p?.add(o);
    o.position.set(x, y, z);
    return o;
}
const materials = new Map();
export function paint(c, rough = 0.6, metal = 0) {
    if (c?.isMaterial) return c;
    const key = new T.Color(c).getHexString() + "/" + rough + "/" + metal;
    if (!materials.has(key))
        materials.set(
            key,
            new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }),
        );
    return materials.get(key);
}
function canvas(draw, w = 512, h = w) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
const weave = canvas((g, w, h) => {
    let n = 1;
    for (let x = 0; x < w; x++)
        for (let y = 0; y < h; y++) {
            n = (n * 16807) % 2147483647;
            const i = Math.round(
                240 +
                    13 * (n / 2147483647 - 0.5) +
                    6 * Math.cos(((y * 2 + x) * PI) / 2) +
                    5 * Math.cos(((x - y) * PI) / 2),
            );
            g.fillStyle = "rgb(" + i + "," + i + "," + i + ")";
            g.fillRect(x, y, 1, 1);
        }
}, 128);
weave.wrapS = weave.wrapT = T.RepeatWrapping;
weave.repeat.set(5, 5);
function textile(c) {
    const id = "t" + new T.Color(c).getHexString();
    if (!materials.has(id))
        materials.set(
            id,
            new T.MeshStandardMaterial({
                color: tint(c, 1.1),
                map: weave,
                roughness: 0.92,
                bumpMap: weave,
                bumpScale: 0.035,
            }),
        );
    return materials.get(id);
}
const carbon = paint(0x222733, 0.48, 0.12),
    rubber = paint(0x11141a, 0.77),
    silver = paint(0xc6ccd4, 0.31, 0.49),
    steel = paint(0x777f8b, 0.32, 0.56);
function mesh(p, geo, c, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(geo, paint(c));
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    p.add(o);
    return o;
}
function box(p, c, x, y, z, w, h, d, r = 0.16, s = 2) {
    return mesh(
        p,
        r ? new RoundedBoxGeometry(w, h, d, s, r) : new T.BoxGeometry(w, h, d),
        c,
        x,
        y,
        z,
    );
}
function cyl(p, c, x, y, z, r, h, axis = "y", r2 = r, n = 48) {
    const o = mesh(p, new T.CylinderGeometry(r, r2, h, n), c, x, y, z);
    if (axis === "z") o.rotation.x = Math.PI / 2;
    if (axis === "x") o.rotation.z = -Math.PI / 2;
    return o;
}
function tor(p, c, x, y, z, r, t, axis = "y", arc = TAU) {
    const o = mesh(p, new T.TorusGeometry(r, t, 10, 64, arc), c, x, y, z);
    if (axis === "y") o.rotation.x = -PI / 2;
    if (axis === "x") o.rotation.y = PI / 2;
    return o;
}
function line(p, c, points, r, closed = false, steps = 0) {
    const curve = new T.CatmullRomCurve3(
        points.map((a) => v(...a)),
        closed,
    );
    return mesh(
        p,
        new T.TubeGeometry(curve, steps || Math.max(16, points.length * 3), r, 7, closed),
        c,
    );
}
function rounded(w, d, r, y = 0, n = 6) {
    const path = [];
    for (let i = 0; i < 4; i++)
        for (let j = 0; j <= n; j++) {
            const a = ((i + j / n) * PI) / 2;
            path.push([
                (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r) + Math.cos(a) * r,
                y,
                (i < 2 ? 1 : -1) * (d / 2 - r) + Math.sin(a) * r,
            ]);
        }
    return path;
}
function trim(p, c, w, d, r, y, t) {
    return line(p, c, rounded(w, d, r, y), t, true, 88);
}
function label(p, draw, x, y, z, w, d, angle = 0, vertical = false) {
    const tex = canvas(draw, 512, Math.max(40, Math.round((512 * d) / w)));
    const m = new T.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -1,
    });
    const o = mesh(p, new T.PlaneGeometry(w, d), m, x, y, z);
    o.castShadow = false;
    if (!vertical) o.rotation.x = -PI / 2;
    o.rotation.z = angle;
    return o;
}
function patch(p, x, y, z, w, d, fg = "#fff", bg = "#1e222c") {
    label(
        p,
        (g, a, b) => {
            g.fillStyle = bg;
            g.fillRect(0, 0, a, b);
            g.fillStyle = fg;
            g.font = "bold 77px Arial";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText("Stowvelle", a / 2, b / 2 + 3);
        },
        x,
        y,
        z,
        w,
        d,
    );
}
function zip(p, x, y, z, angle = 0, s = 1) {
    const part = group(p, x, y, z);
    part.rotation.y = angle;
    part.scale.setScalar(s);
    box(part, steel, 0, 0, 0, 1.05, 0.52, 1.55, 0.22);
    line(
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
    const tab = group(part, 0, 0.25, 1.86);
    tab.rotation.x = 0.11;
    trim(tab, silver, 0.63, 2.45, 0.29, 0, 0.135);
    box(tab, silver, 0, 0, 0.6, 0.7, 0.23, 1.3, 0.1);
}
function ring(p, c, profile, rad, w, d) {
    const pos = [],
        indices = [];
    for (const [offset, y] of profile) {
        const a = rounded(w + 2 * offset, d + 2 * offset, rad + offset, y, 10);
        for (const b of a) pos.push(...b);
    }
    const n = 44;
    for (let j = 1; j < profile.length; j++)
        for (let i = 0; i < n; i++) {
            const a = (j - 1) * n + i,
                b = (j - 1) * n + ((i + 1) % n);
            indices.push(a, a + n, b, b, a + n, b + n);
        }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const m = paint(c).clone();
    m.side = T.DoubleSide;
    return mesh(p, geo, m);
}
function wheel(p, x, y, z, s) {
    const o = group(p, x, y, z);
    o.scale.setScalar(s);
    box(o, carbon, -1.5, 0.58, 0, 3.1, 2.5, 4.5, 1.1, 4);
    cyl(o, steel, -0.28, 0.36, 0, 0.96, 2, "x");
    box(o, carbon, 1, 0, 0, 3.8, 2.2, 1.2, 0.54);
    for (const j of [-1, 1]) {
        cyl(o, rubber, 1.75, -0.48, j * 1.12, 2.04, 1.06, "z");
        tor(o, rubber, 1.75, -0.48, j * 1.51, 1.81, 0.25, "z");
        cyl(o, carbon, 1.75, -0.48, j * 1.61, 1.54, 0.18, "z");
        tor(o, steel, 1.75, -0.48, j * 1.71, 1.17, 0.064, "z");
        cyl(o, rubber, 1.75, -0.48, j * 1.75, 0.7, 0.12, "z");
        cyl(o, steel, 1.75, -0.48, j * 1.84, 0.39, 0.06, "z");
    }
}
export function luggage(b) {
    const { w, d, h, type } = b,
        g = group(),
        s = Math.min(w / 38, d / 27, h / 12, 1.1),
        H = h * 0.55;
    const R = Math.min(2.65 * s, w / 6, d / 6),
        isBag = type === "bag",
        isCase = type === "case";
    const shell = isCase
        ? paint("#2b57ec", 0.33, 0.14)
        : isBag
          ? textile("#315b79")
          : paint(type === "box" ? "#a2b5ca" : "#ccad8a", 0.55);
    const rim = paint(0x172037, 0.48, 0.09);
    box(g, shell, 0, -0.87 * s, 0, w + 2 * s, 1.85 * s, d + 2 * s, 0.91 * s, 4);
    box(
        g,
        textile(isCase || isBag ? "#424e67" : "#bab4af"),
        0,
        -0.3 * s,
        0,
        w,
        0.66 * s,
        d,
        0.29 * s,
    );
    ring(
        g,
        shell,
        [
            [0.2 * s, -1.65 * s],
            [0.65 * s, -1.55 * s],
            [1.25 * s, -1.13 * s],
            [1.53 * s, -0.36 * s],
            [1.65 * s, 0.53 * s],
            [1.65 * s, H - 0.96 * s],
            [1.52 * s, H - 0.25 * s],
            [1.2 * s, H],
            [0.35 * s, H],
            [0.08 * s, H - 0.36 * s],
            [0.08 * s, -0.55 * s],
        ],
        R,
        w,
        d,
    );
    ring(
        g,
        textile(isCase || isBag ? 0x28334b : 0xabafb6),
        [
            [0.24 * s, H - 0.35 * s],
            [0, H - 0.27 * s],
            [-0.13 * s, H - 0.5 * s],
            [-0.13 * s, 0],
        ],
        R,
        w,
        d,
    );
    if (isCase || isBag) {
        for (const [off, y, rad, col] of [
            [0.82, H - 0.48 * s, 0.68, rim],
            [0.78, H + 0.02 * s, 0.32, carbon],
            [0.28, H - 0.04 * s, 0.17, 0x465162],
            [1.38, H - 0.55 * s, 0.18, 0x1d2e54],
            [1.45, H - 1 * s, 0.13, 0x1f397e],
            [0.88, H + 0.31 * s, 0.079, 0x72778a],
        ]) {
            trim(g, col, w + 2 * s * off, d + 2 * s * off, R + off * s, y, rad * s);
        }
        for (const side of [-1, 1]) {
            if (isCase) {
                for (let j = 0; j < Math.floor(w / (3.7 * s)); j++) {
                    const n = Math.floor(w / (3.7 * s)),
                        xx = (w - 2.1 * R) * (j / (n - 1) - 0.5);
                    box(
                        g,
                        shell,
                        xx,
                        H * 0.42,
                        side * (d / 2 + 1.54 * s),
                        1.53 * s,
                        H * 0.81,
                        0.62 * s,
                        0.31 * s,
                        3,
                    );
                }
                for (let j = 0; j < Math.floor(d / (3.45 * s)); j++) {
                    const n = Math.floor(d / (3.45 * s)),
                        zz = (d - 2.1 * R) * (j / (n - 1) - 0.5);
                    box(
                        g,
                        shell,
                        side * (w / 2 + 1.54 * s),
                        H * 0.42,
                        zz,
                        0.63 * s,
                        H * 0.81,
                        1.55 * s,
                        0.31 * s,
                        3,
                    );
                }
            }
            const a = group(g, side * 6.8 * s, H * 0.56, d / 2 + 1.93 * s);
            a.scale.setScalar(s);
            box(a, carbon, 0, 0, 0, 3.1, 2.9, 0.85, 0.39);
            box(a, rubber, 0, 0, 0.37, 2.65, 2.24, 0.56, 0.27);
            cyl(a, steel, side * 0.67, 0, 0.68, 0.19, 0.08, "z");
            if (isCase) {
                const t = group(g, -w / 2 - 2 * s, H * 0.37, side * 6 * s);
                t.scale.setScalar(s);
                box(t, carbon, 0, 0, 0, 1.2, 2.45, 2.6, 0.51);
                box(t, steel, -0.52, 0, 0, 1.5, 1.28, 1.62, 0.33);
                wheel(g, w / 2 + 2.1 * s, 1.4 * s, side * (d / 2 - 2.35 * s), s);
                box(
                    g,
                    carbon,
                    side * (w / 2 - 5 * s),
                    -1.88 * s,
                    d / 2 - 3 * s,
                    4 * s,
                    1.18 * s,
                    1.9 * s,
                    0.45 * s,
                );
            }
        }
        if (isCase) {
            box(
                g,
                carbon,
                -w / 2 - 3.15 * s,
                H * 0.37,
                0,
                1.84 * s,
                1.92 * s,
                14.2 * s,
                0.7 * s,
                4,
            );
            box(
                g,
                steel,
                -w / 2 - 3.13 * s,
                H * 0.37 + 0.93 * s,
                0,
                1.16 * s,
                0.18 * s,
                4 * s,
                0.09 * s,
            );
        }
        const handle = group(g, 0, H * 0.56, d / 2 + 2.38 * s);
        handle.scale.setScalar(s);
        line(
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
        box(handle, rubber, 0, 0, 1.32, 10.5, 1.78, 1.02, 0.48, 4);
        // A loop and an unbranded paper destination tag.
        const tag = group(handle, -4.9, 0.06, 1.5);
        tag.rotation.z = -0.36;
        tag.rotation.y = -0.13;
        line(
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
        box(tag, 0xffaf20, 0, -3.59, 0.71, 2.96, 5.08, 0.39, 0.18);
        cyl(tag, carbon, 0, -1.63, 0.92, 0.23, 0.03, "z");
        const print = label(
            tag,
            (g, w, h) => {
                g.fillStyle = "#fff6db";
                g.fillRect(0, 0, w, h);
                g.fillStyle = "#191917";
                g.textAlign = "center";
                g.font = "bold 165px Arial";
                g.fillText("SV", w / 2, 185);
                for (let x = 40; x < w - 40; x += 16) g.fillRect(x, 235, (x % 7) + 5, h - 295);
            },
            0,
            -3.95,
            0.92,
            2.21,
            2.94,
            0,
            true,
        );
        print.receiveShadow = false;
        zip(g, -w * 0.33, H + 0.39 * s, d / 2 + 0.82 * s, PI / 2, 0.85 * s);
        zip(g, -w * 0.33 - 1 * s, H + 0.39 * s, d / 2 + 0.82 * s, -PI / 2, 0.85 * s);
    }
    if (type === "drawer")
        box(g, carbon, 0, H / 2, d / 2 + 2 * s, 12 * s, 1.45 * s, 1.65 * s, 0.6 * s);
    return g;
}
// Soft folds use a deformed rounded surface with a shallow crown.
function cloth(p, c, x, y, z, w, h, d, j = 0) {
    const geo = new RoundedBoxGeometry(w, h, d, 7, Math.min(w / 5, h * 0.46, d / 5));
    const a = geo.attributes.position;
    for (let k = 0; k < a.count; k++) {
        const X = a.getX(k),
            Y = a.getY(k),
            Z = a.getZ(k);
        const u = (X / w) * 2,
            f = (Y / h) * 2,
            t = (Z / d) * 2;
        const crease =
            0.11 * Math.sin(8 * u + 3 * t + j) +
            0.078 * Math.cos(11 * t - 4 * u - j * 3) +
            0.07 * Math.cos(16 * u + 6 * t);
        a.setXYZ(
            k,
            X + (0.12 * Math.sin(6 * t + f + j) + 0.07 * Math.sin(11 * t + u)) * u,
            Y + Math.min(1, h / 2) * f * (0.21 * (1 - u * u) * (1 - t * t) + crease),
            Z + 0.12 * Math.cos(7 * u + f + j) * t,
        );
    }
    geo.computeVertexNormals();
    return mesh(p, geo, textile(c), x, y, z);
}
function garment(p, kind, c, w, h, d) {
    const isShirt = ["crew", "tee", "hoodie"].includes(kind),
        denim = kind === "jeans" || kind === "shorts";
    const bottom = h * (isShirt ? 0.42 : 0.47);
    cloth(p, tint(c, 0.84), 0, bottom / 2, 0, w - 0.8, bottom, d - 0.8, 2);
    cloth(p, c, 0, bottom + (h - bottom) * 0.46, -0.12, w - 0.62, (h - bottom) * 0.95, d - 0.64);
    if (isShirt) {
        const r = w * 0.204,
            back = -d * 0.292;
        const neck = group(p, 0, h + 0.01, back);
        neck.scale.z = 0.67;
        cyl(neck, textile(tint(c, 0.7)), 0, 0.01, 0, r - 0.15, 0.16);
        cyl(neck, textile(tint(c, 0.45)), 0, 0.106, 0, r - 0.36, 0.09);
        tor(neck, textile(tint(c, 0.8)), 0, 0.08, 0, r + 0.36, 0.152);
        tor(neck, textile(tint(c, 1.03)), 0, 0.17, 0, r, kind === "tee" ? 0.38 : 0.57);
        tor(neck, textile(tint(c, 0.89)), 0, 0.17, 0, r - 0.42, 0.12);
        for (const side of [-1, 1]) {
            line(
                p,
                textile(tint(c, 0.84)),
                [
                    [side * r * 0.9, h + 0.05, back - 0.94],
                    [side * w * 0.31, h - 0.05, back - 1.4],
                    [side * w * 0.41, h - 0.15, back - 1.65],
                    [side * w * 0.46, h - 0.68, back - 1.56],
                ],
                0.062,
            );
        }
        patch(p, 0, h + 0.29, back - r * 0.35, 2.36, 0.96, "#293143", "#f1ede6");
        if (kind !== "tee") {
            for (let i = 0; i < 2; i++) {
                const yo = bottom + (h - bottom) * 0.55;
                line(
                    p,
                    textile(tint(c, i ? 0.9 : 1.04)),
                    [
                        [-w * 0.42, yo, d / 2 - 0.52],
                        [-w * 0.3, yo + 0.13, d / 2 - 0.29],
                        [0, yo + 0.02, d / 2 - 0.26],
                        [w * 0.31, yo + 0.08, d / 2 - 0.29],
                        [w * 0.42, yo, d / 2 - 0.52],
                    ].map(([x, y, z]) => [x, y + i * 0.16, z]),
                    0.071,
                );
            }
        }
    } else if (denim) {
        const thread = kind === "jeans" ? 0xdbc291 : tint(c, 0.78);
        for (const zz of [-d * 0.27, -d * 0.25])
            line(
                p,
                thread,
                [
                    [-w * 0.43, h - 0.25, zz],
                    [0, h + 0.04, zz],
                    [w * 0.43, h - 0.3, zz],
                ],
                0.052,
            );
        box(p, textile(tint(c, 1.02)), 0, h + 0.04, 0.3, w * 0.51, 0.21, d * 0.46, 0.1);
        line(
            p,
            thread,
            [
                [-w * 0.23, h + 0.19, -2],
                [-w * 0.22, h + 0.2, d * 0.19],
                [0, h + 0.2, d * 0.25],
                [w * 0.22, h + 0.2, d * 0.19],
                [w * 0.23, h + 0.19, -2],
            ],
            0.061,
        );
        box(p, textile(0xba7847), w * 0.23, h + 0.04, -d * 0.335, w * 0.24, 0.18, d * 0.13, 0.09);
    }
}
function pouch(p, kind, c, w, h, d) {
    const edge = tint(c, 0.67),
        coat = textile(c);
    const part = group(p, 0, 0, 0);
    const H = h - 0.58;
    box(part, coat, 0, H / 2, 0, w - 0.43, H, d - 0.43, Math.min(w, d, H) * 0.22, 6);
    const r = Math.min(w, d) * 0.215;
    trim(part, textile(edge), w - 0.3, d - 0.3, r, H * 0.7, 0.125);
    trim(part, textile(tint(c, 1.1)), w - 0.34, d - 0.34, r, H * 0.7 - 0.27, 0.12);
    if (kind === "wash") {
        box(part, textile(tint(c, 0.84)), 0, H - 0.18, 0, 1.03, 0.44, d - 3, 0.2);
        box(part, 0x302c2a, 0, H + 0.01, 0, 0.3, 0.13, d - 4, 0.065);
        zip(part, 0, H + 0.11, -d / 2 + 4.2, -0.39, 0.87);
        for (const side of [-1, 1]) {
            line(
                part,
                textile(tint(c, 0.79)),
                [
                    [side * (w / 2 - 1.38), H - 1.14, -d * 0.4],
                    [side * (w / 2 - 1.02), H - 0.78, -d * 0.28],
                    [side * (w / 2 - 1.02), H - 0.78, d * 0.26],
                    [side * (w / 2 - 1.45), H - 1.22, d * 0.4],
                ],
                0.092,
            );
        }
        const q = group(part, 2.44, H + 0.027, 2.2);
        q.rotation.y = PI * 0.5;
        patch(q, 0, 0, 0, 4, 1.55);
        line(
            part,
            textile(edge),
            [
                [-1.85, H * 0.5, d * 0.48],
                [-1.66, H * 0.48, d * 0.52],
                [1.66, H * 0.48, d * 0.52],
                [1.85, H * 0.5, d * 0.48],
            ],
            0.34,
        );
    } else if (kind === "med") {
        box(part, 0xfffbf3, 0, H, 0, 5, 0.14, 1.54, 0.07);
        box(part, 0xfffbf3, 0, H, 0, 1.54, 0.14, 5, 0.07);
    } else {
        zip(part, w * 0.25, H * 0.69, d / 2 - 0.16, PI / 2, 0.69);
        box(part, textile(tint(c, 1.16)), 0, H - 0.36, 0, w * 0.77, 0.8, d * 0.56, 0.39);
        patch(part, 0, H + 0.06, 0, 4, 1.48);
    }
}
function cameraModel(p, c) {
    const body = paint(c, 0.74, 0.15),
        metal = paint("#e1e3df", 0.3, 0.48),
        black = paint(0x1e2126, 0.36, 0.2);
    box(p, black, 0, 2.85, 0, 15.65, 5.35, 9.56, 0.99, 4);
    box(p, textile(tint(c, 0.52)), 0, 3.1, 0.05, 15.7, 5.2, 7.58, 0.87, 3);
    box(p, metal, 0, 2.91, -3.71, 15.63, 5.3, 1.92, 0.59, 4);
    box(p, metal, 0, 2.91, 4.08, 15.48, 5.2, 1.26, 0.5, 4);
    box(p, black, -6.34, 4.2, 0.07, 2.83, 5.75, 7.97, 1.17, 4);
    for (const [x, r] of [
        [-5.37, 1.21],
        [-2.5, 0.8],
        [5.78, 1.03],
    ]) {
        cyl(p, black, x, 3.56, -4.99, r, 0.65, "z");
        cyl(p, silver, x, 3.56, -5.35, r * 0.87, 0.12, "z");
        cyl(p, carbon, x, 3.56, -5.47, r * 0.52, 0.14, "z");
    }
    box(p, black, 0.62, 3.24, -4.21, 4.96, 5.5, 2.26, 0.5);
    box(p, metal, 0.62, 4.37, -4.27, 4.8, 3.93, 2.05, 0.44);
    box(p, black, 0.62, 5.91, -4.21, 3.3, 1.36, 1.54, 0.25);
    box(p, 0x2f343b, 5.34, 5.58, -3.4, 2.1, 0.18, 1.15, 0.088);
    cyl(p, carbon, -4.75, 6.43, -3.08, 0.37, 0.18);
    for (const [y, r, h, col] of [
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
    ]) {
        cyl(p, col, 0.7, y, 0.12, r, h);
    }
    for (let i = 0; i < 78; i++) {
        const a = (TAU * i) / 78;
        cyl(
            p,
            carbon,
            0.7 + Math.cos(a) * 3.942,
            7.96,
            0.12 + Math.sin(a) * 3.942,
            0.051,
            1.22,
            "y",
            0.051,
            6,
        );
    }
    tor(p, carbon, 0.7, 10.67, 0.12, 2.11, 0.075);
    label(
        p,
        (g, w, h) => {
            g.translate(w / 2, h / 2);
            const r = w / 2;
            const glass = g.createRadialGradient(32, -38, 0, 0, 0, r);
            for (const [k, c] of [
                [0, "#050911"],
                [0.47, "#141929"],
                [0.64, "#344067"],
                [0.71, "#203452"],
                [0.84, "#102639"],
                [0.92, "#182938"],
                [1, "#050513"],
            ])
                glass.addColorStop(k, c);
            g.beginPath();
            g.arc(0, 0, r, 0, TAU);
            g.fillStyle = glass;
            g.fill();
            for (const [x, y, R, col] of [
                [-108, -126, 54, "#b7dede8a"],
                [-53, -82, 17, "#ffffffbe"],
                [85, 134, 31, "#91b1ff6a"],
            ]) {
                g.beginPath();
                g.arc(x, y, R, 0, TAU);
                g.fillStyle = col;
                g.fill();
            }
        },
        0.7,
        10.74,
        0.12,
        4.01,
        4.01,
    );
    label(
        p,
        (g, w, h) => {
            g.translate(w / 2, h / 2);
            g.fillStyle = "#efefe9";
            g.font = "bold 20px Arial";
            g.textAlign = "center";
            for (const text of ["35 mm  1:1.8   •   ", "A S P H E R I C A L"]) {
                g.rotate(-0.64);
                for (const ch of text) {
                    g.fillText(ch, 0, -204);
                    g.rotate(0.074);
                }
                g.rotate(PI + 0.64 - text.length * 0.074);
            }
        },
        0.7,
        10.276,
        0.12,
        7.05,
        7.05,
    );
    cyl(p, 0xd34731, 5.81, 5.76, -1.6, 0.42, 0.15);
}

function cans(p, c) {
    const body = paint(c, 0.33, 0.12),
        soft = textile(tint(c, 0.84)),
        metal = paint(0xddd9d0, 0.35, 0.41);
    const band = group(p, 0, 4.54, 0);
    const shape = (height, r, thick, a, col) => {
        const path = [];
        for (let i = 0; i <= 44; i++) {
            const t = -a + (2 * i * a) / 44;
            path.push([Math.sin(t) * r, height, 0.1 - Math.cos(t) * r]);
        }
        line(band, col, path, thick, false, 58);
    };
    shape(0, 7.82, 0.39, 1.87, metal);
    for (let j = -3; j <= 3; j++) shape(j * 0.37, 7.89, 0.59, 1.16, body);
    for (let j = -2; j <= 2; j++) shape(j * 0.43, 7.4, 0.64, 1.03, soft);
    for (const side of [-1, 1]) {
        const yoke = group(band, side * 7.57, 0, -0.05);
        yoke.rotation.y = side * 0.04;
        box(yoke, body, 0, 0, -0.54, 1.3, 2.48, 2.7, 0.56, 4);
        const q = group(p, side * 5.6, 4.49, 4.1);
        q.rotation.z = side * 0.44;
        q.rotation.y = -side * 0.23;
        q.scale.z = 1.12;
        // Over-ear cup, metal shell, padded gasket, and a recessed mesh.
        for (const [x, r, t, col] of [
            [0.37, 3.66, 1.52, body],
            [1.47, 3.49, 1.16, body],
            [2.01, 3.25, 0.43, metal],
            [2.28, 2.99, 0.3, body],
            [-0.49, 3.35, 0.55, metal],
            [-1.1, 3.24, 1.08, soft],
            [-1.69, 2.57, 0.15, textile(tint(c, 0.36))],
        ]) {
            cyl(q, col, side * x, 0, 0, r, t, "x");
        }
        tor(q, body, side * 1.59, 0, 0, 3.06, 0.55, "x");
        tor(q, soft, side * -1.79, 0, 0, 2.61, 1.12, "x");
        tor(q, soft, side * -0.86, 0, 0, 2.98, 0.63, "x");
        tor(q, metal, side * 2.44, 0, 0, 2.73, 0.058, "x");
        cyl(q, tint(c, 0.85), side * 2.46, 0, 0, 1.86, 0.14, "x");
        box(q, steel, side * 2.31, 2.5, -1.51, 0.54, 0.87, 1.06, 0.22);
    }
}
function flask(p, c, kind, w, h, d) {
    const base = group(p, 0, h / 2, 0);
    base.scale.set(w / 18, h / 7, d / 7);
    const enamel = paint(c, 0.36, 0.13),
        cap = kind === "soap" ? paint("#ecece9") : paint(tint(c, 0.52), 0.42, 0.14);
    cyl(base, enamel, -0.99, 0, 0, 3.32, 13.75, "x");
    tor(base, enamel, -7.74, 0, 0, 2.61, 0.71, "x");
    cyl(base, enamel, -8.12, 0, 0, 2.75, 0.58, "x");
    tor(base, enamel, 5.8, 0, 0, 2.51, 0.81, "x");
    cyl(base, enamel, 6.05, 0, 0, 2.39, 0.95, "x");
    cyl(base, silver, 6.6, 0, 0, 2.63, 0.6, "x");
    cyl(base, cap, 7.67, 0, 0, 2.79, 1.92, "x");
    tor(base, cap, 8.58, 0, 0, 2.55, 0.22, "x");
    cyl(base, cap, 8.72, 0, 0, 2.46, 0.15, "x");
    tor(base, cap, 7.14, 0, 0, 2.76, 0.085, "x");
    for (let i = 0; i < 30; i++)
        cyl(
            base,
            cap,
            7.94,
            Math.cos((i * PI) / 15) * 2.769,
            Math.sin((i * PI) / 15) * 2.769,
            0.067,
            1.15,
            "x",
            0.067,
            6,
        );
    label(
        base,
        (g, a, b) => {
            g.fillStyle = "white";
            g.font = "bold 78px Arial";
            g.textAlign = "center";
            g.fillText("S T O W", a / 2, b * 0.72);
        },
        -4.3,
        3.336,
        0,
        3.28,
        0.93,
    );
}
function book(p, c, kind, w, h, d) {
    const pass = kind === "pass";
    const bg = group(p, 0, 0, 0);
    if (pass) {
        bg.rotation.y = PI / 2;
        [w, d] = [d, w];
    }
    box(bg, c, 0, h * 0.1, 0, w - 0.18, h * 0.18, d - 0.18, 0.085);
    box(bg, 0xf3ecd8, 0, h * 0.5, 0, w - 0.39, h * 0.73, d - 0.43, 0.085);
    box(bg, c, 0, h * 0.89, 0, w - 0.18, h * 0.21, d - 0.18, 0.093);
    box(bg, c, -w / 2 + 0.22, h * 0.5, 0, 0.41, h * 0.99, d - 0.2, 0.19);
    if (pass) {
        label(
            bg,
            (g, w, h) => {
                g.textAlign = "center";
                g.fillStyle = g.strokeStyle = "#ffe196";
                g.font = "bold 58px Georgia";
                g.fillText("PASSPORT", w / 2, h * 0.19);
                g.lineWidth = 9;
                for (const r of [104, 53]) {
                    g.beginPath();
                    g.ellipse(w / 2, h / 2, r, 104, 0, 0, TAU);
                    g.stroke();
                }
                for (const j of [-1, 0, 1]) {
                    g.beginPath();
                    g.moveTo(w / 2 - 89, h / 2 + j * 52);
                    g.lineTo(w / 2 + 89, h / 2 + j * 52);
                    g.stroke();
                }
                g.fillRect(w / 2 - 37, h * 0.81, 74, 43);
                g.fillStyle = "#394468";
                g.beginPath();
                g.arc(w / 2, h * 0.81 + 21, 13, 0, TAU);
                g.fill();
            },
            0,
            h + 0.022,
            0,
            w - 0.52,
            d - 0.52,
        );
    } else {
        box(bg, tint(c, 0.46), w * 0.33, h + 0.01, 0, 0.64, 0.05, d - 0.24, 0.02);
        patch(bg, 0, h + 0.01, -d * 0.19, w * 0.44, w * 0.15, "#413e36", "#fff5de");
    }
}
function electronic(p, c, kind, w, h, d) {
    const m = paint(c, 0.35, 0.39);
    if (kind === "laptop" || kind === "tablet") {
        box(p, m, 0, h * 0.31, 0, w - 0.1, h * 0.61, d - 0.1, h * 0.28, 4);
        box(p, carbon, 0, h * 0.6, 0, w - 0.16, 0.13, d - 0.18, 0.054);
        box(p, m, 0, h * 0.81, 0, w - 0.1, h * 0.37, d - 0.1, h * 0.18, 4);
        if (kind === "tablet") {
            cyl(p, carbon, -w * 0.43, h, -d * 0.4, 1, 0.23);
            cyl(p, 0x1e3048, -w * 0.43, h + 0.14, -d * 0.4, 0.61, 0.08);
        } else box(p, steel, 0, h, 0, 3.4, 0.09, 1.11, 0.038);
    } else {
        box(p, m, 0, h / 2, 0, w - 0.1, h - 0.07, d - 0.1, h * 0.35, 4);
        for (let i = -1; i <= 1; i++)
            box(p, carbon, w / 2 - 0.21, h / 2, i * d * 0.22, 0.42, 0.45, 1.01, 0.21);
        if (kind === "power")
            for (let i = 0; i < 4; i++) cyl(p, 0xf9f7ef, -5 + i * 0.43, h, 0, 0.11, 0.04);
    }
}
export function objectModel(kind, color) {
    const { w, h, d } = product(kind);
    const p = group();
    switch (kind) {
        case "crew":
        case "tee":
        case "jeans":
        case "shorts":
        case "hoodie":
        case "towel":
        case "scarf":
        case "socks":
            garment(p, kind, color, w, h, d);
            break;
        case "camera":
            cameraModel(p, color);
            break;
        case "cans":
            cans(p, color);
            break;
        case "flask":
        case "soap":
            flask(p, color, kind, w, h, d);
            break;
        case "laptop":
        case "tablet":
        case "power":
        case "charger":
            electronic(p, color, kind, w, h, d);
            break;
        case "wash":
        case "med":
        case "cube":
        case "pouch":
            pouch(p, kind, color, w, h, d);
            break;
        case "pass":
        case "novel":
        case "book":
            book(p, color, kind, w, h, d);
            break;
        case "wallet":
            box(p, textile(color), 0, h / 2, 0, w - 0.1, h - 0.1, d - 0.1, 0.64);
            trim(p, tint(color, 0.5), w - 0.15, d - 0.15, 1.11, h * 0.6, 0.08);
            break;
        default:
            box(p, color, 0, h / 2, 0, w - 0.1, h - 0.1, d - 0.1, 0.78, 4);
            box(p, tint(color, 1.55), 0, h, 0, w * 0.19, 0.04, d - 0.27, 0.019);
    }
    const bounds = new T.Box3().setFromObject(p, true),
        size = bounds.getSize(v()),
        center = bounds.getCenter(v());
    p.scale.set((w * 0.98) / size.x, (h * 0.992) / size.y, (d * 0.98) / size.z);
    p.position.set(-center.x * p.scale.x, -bounds.min.y * p.scale.y, -center.z * p.scale.z);
    const root = group();
    root.add(p);
    // Normalized model fits its stated rectangular envelope.
    root.scale.set(1 / w, 1 / h, 1 / d);
    return root;
}
export function dispose(root) {
    root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && ![...materials.values()].includes(o.material)) {
            if (o.material.map && o.material.map !== weave) o.material.map.dispose();
            o.material.dispose();
        }
    });
}
