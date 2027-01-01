import * as T from "three";
import { luggage, objectModel, dispose } from "./models.js";
import { product } from "./packing.js";
import { raster } from "./software.js";
const tau = Math.PI * 2;
const clamp = (x, l, r) => Math.max(l, Math.min(r, x));
function studioLights(scene, shadow) {
    scene.add(new T.HemisphereLight(0xf9fbff, 0xb5bdda, 1.76));
    const key = new T.DirectionalLight(0xfffbf5, 2.03);
    key.position.set(-45, 85, 29);
    if (shadow) {
        key.castShadow = true;
        Object.assign(key.shadow.camera, {
            left: -47,
            right: 47,
            bottom: -47,
            top: 47,
            near: 1,
            far: 200,
        });
        key.shadow.camera.updateProjectionMatrix();
        key.shadow.mapSize.set(1536, 1536);
        key.shadow.radius = 5;
        key.shadow.bias = -0.00022;
        key.shadow.normalBias = 0.046;
        key.shadow.intensity = 0.72;
    }
    const edge = new T.DirectionalLight(0xe1ebff, 1.02);
    edge.position.set(16, 30, -44);
    scene.add(edge, key);
    return key;
}
function contact(w, d) {
    const c = document.createElement("canvas");
    c.width = c.height = 768;
    const g = c.getContext("2d");
    g.scale(768 / (w + 50), 768 / (d + 50));
    for (const [blur, x, y, alpha, offset] of [
        [53, 3, 1, 0.24, 2],
        [22, 1, 1, 0.22, 0.5],
        [9, 1, 0.65, 0.21, -0.45],
    ]) {
        g.save();
        g.filter = "blur(" + blur + "px)";
        g.fillStyle = "rgba(24,38,73," + alpha + ")";
        g.beginPath();
        g.roundRect(25 + x - offset, 25 + y - offset, w + offset * 2, d + offset * 2, 4);
        g.fill();
        g.restore();
    }
    const mat = new T.MeshBasicMaterial({
        map: new T.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
    });
    const o = new T.Mesh(new T.PlaneGeometry(w + 50, d + 50), mat);
    o.rotation.x = -Math.PI / 2;
    o.position.y = -2.65;
    o.renderOrder = -2;
    return o;
}
function postprocess() {
    // Pairs of opposite depth samples cancel the slope of a flat surface.
    return new T.ShaderMaterial({
        uniforms: {
            rgb: { value: null },
            zMap: { value: null },
            unit: { value: new T.Vector2() },
            range: { value: 1 },
        },
        vertexShader: `varying vec2 pos;void main(){pos=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `varying vec2 pos;
  uniform sampler2D rgb;uniform sampler2D zMap;uniform vec2 unit;uniform float range;
  float horizon(float h,float r){
    return h*inversesqrt(h*h+r*r)*(1.-smoothstep(2.8,13.,abs(h)));
  }
  void main(){
    vec4 raw=texture2D(rgb,pos);
    if(raw.a<.002){gl_FragColor=vec4(0.);return;}
    float z=texture2D(zMap,pos).r;
    float ao=0.;
    if(z<.99999){
      vec2 dir=vec2(.95,.313);
      for(int i=0;i<20;i++){
        float fac=(float(i)+.5)/20.;
        float r=.13+fac*fac*4.0;
        vec2 v=dir*unit*r;
        float a=(z-texture2DLodEXT(zMap,pos-v,0.).r)*range;
        float b=(z-texture2DLodEXT(zMap,pos+v,0.).r)*range;
        ao+=max(0.,horizon(a,r)+horizon(b,r)-.028)*(1.-fac*.42);
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
    }
    vec3 color=raw.rgb/max(.001,raw.a);
    color*=exp(-ao*vec3(.097,.094,.087));
    color=mix(color,color/(1.+max(color-.72,vec3(0.))*.86),.86);
    gl_FragColor=vec4(color,raw.a);
    #include <colorspace_fragment>
  }`,
    });
}
export function createStudio(el, onSelect, zoomChange, refresh) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Interactive luggage model");
    canvas.tabIndex = 0;
    el.prepend(canvas);
    let renderer = null;
    try {
        const options = {
            alpha: true,
            antialias: true,
            preserveDrawingBuffer: true,
            premultipliedAlpha: false,
            powerPreference: "high-performance",
        };
        const context = canvas.getContext("webgl2", options);
        if (context) renderer = new T.WebGLRenderer({ canvas, context, ...options });
    } catch {}
    if (renderer) {
        renderer.setClearColor(0, 0);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFShadowMap;
    } else if (!canvas.getContext("2d")) {
        canvas.remove();
        return null;
    }
    canvas.dataset.renderer = renderer ? "webgl" : "software";
    const scene = new T.Scene(),
        key = studioLights(scene, true);
    const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 450),
        ray = new T.Raycaster();
    const post = new T.Scene(),
        screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const fx = postprocess();
    post.add(new T.Mesh(new T.PlaneGeometry(2, 2), fx));
    const buffer = new T.WebGLRenderTarget(2, 2, {
        samples: 4,
        type: renderer?.extensions.has("EXT_color_buffer_float")
            ? T.HalfFloatType
            : T.UnsignedByteType,
    });
    buffer.depthTexture = new T.DepthTexture(2, 2, T.UnsignedIntType);
    fx.uniforms.rgb.value = buffer.texture;
    fx.uniforms.zMap.value = buffer.depthTexture;
    const root = new T.Group();
    scene.add(root);
    const gap = new T.Group();
    const glass = new T.BoxGeometry(1, 1, 1);
    gap.add(
        new T.Mesh(
            glass,
            new T.MeshBasicMaterial({
                color: 0x12efbc,
                transparent: true,
                opacity: 0.52,
                depthWrite: false,
                side: T.DoubleSide,
            }),
        ),
    );
    gap.add(
        new T.LineSegments(
            new T.EdgesGeometry(glass),
            new T.LineBasicMaterial({ color: 0x046756, transparent: true, opacity: 0.95 }),
        ),
    );
    gap.visible = false;
    root.add(gap);
    const models = new Map(),
        icons = new Map();
    const az = 0.52,
        elv = 0.885;
    let yaw = az,
        tilt = elv,
        zoom = 1,
        current,
        caseRoot,
        shadow,
        hash = "",
        mode = "packed",
        selected = "",
        lift = [],
        step = -1;
    let width = 0,
        height = 0,
        span = 50,
        scale = 1,
        level = 0,
        top = 0;
    let pending = false,
        flight = null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function render() {
        pending = false;
        if (!current || !width || !height) return;
        const { bag: b } = current;
        const main = Math.max(b.w, b.d, b.h);
        scale = 52 / main;
        root.scale.setScalar(scale);
        const targetHeight = top * scale;
        const centerY = targetHeight * 0.381;
        const szX = (b.w + 10 / Math.max(1, scale)) * scale,
            szZ = (b.d + 7 / Math.max(1, scale)) * scale;
        const hSpan = szX * Math.abs(Math.cos(yaw)) + szZ * Math.abs(Math.sin(yaw));
        const vSpan =
            (szZ * Math.abs(Math.cos(yaw)) + szX * Math.abs(Math.sin(yaw))) * Math.sin(tilt) +
            (targetHeight + 3) * Math.cos(tilt);
        const aspect = width / height;
        span = Math.max(vSpan * (mode === "top" ? 1.19 : 1.085), (hSpan * 1.126) / aspect) / zoom;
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
        fx.uniforms.unit.value.set(1 / (span * aspect), 1 / span);
        fx.uniforms.range.value = lens.far - lens.near;
        key.position.y = 85 + targetHeight * 0.48;
        key.shadow.camera.far = 200 + targetHeight;
        key.shadow.camera.updateProjectionMatrix();
        if (renderer) {
            renderer.setRenderTarget(buffer);
            renderer.render(scene, lens);
            renderer.setRenderTarget(null);
            renderer.render(post, screen);
        } else {
            const moving = !!(flight || fingers.size);
            const factor = Math.min(
                moving ? 0.8 : 1.68,
                Math.sqrt((moving ? 450000 : 1950000) / (width * height)),
            );
            canvas.width = Math.floor(width * factor);
            canvas.height = Math.floor(height * factor);
            raster(canvas, scene, lens, moving);
        }
        const tracked = entries.find((e) => e.p.key === selected);
        const center = gap.visible ? gap.position.clone() : tracked?.o.position.clone();
        if (!gap.visible && center) center.y += tracked.p.h * 0.97;
        if (center) center.multiplyScalar(scale).project(lens);
        refresh(center ? [((center.x + 1) * width) / 2, ((1 - center.y) * height) / 2] : null);
    }
    function schedule() {
        if (!pending) {
            pending = true;
            requestAnimationFrame(render);
        }
    }
    function resize() {
        width = el.clientWidth;
        height = el.clientHeight;
        const ratio = Math.min(
            window.devicePixelRatio || 1,
            2,
            Math.sqrt(2900000 / Math.max(1, width * height)),
        );
        if (renderer) {
            renderer.setPixelRatio(ratio);
            renderer.setSize(width, height, false);
            buffer.setSize(
                Math.max(1, Math.floor(width * ratio)),
                Math.max(1, Math.floor(height * ratio)),
            );
        }
        schedule();
    }
    const watch = new ResizeObserver(resize);
    watch.observe(el);
    resize();
    function source(kind, color) {
        const k = kind + color;
        if (!models.has(k)) {
            if (models.size > 95) {
                for (const [key, m] of models)
                    if (!current?.items.some((i) => i.kind + i.color === key) && !icons.has(key)) {
                        dispose(m);
                        models.delete(key);
                        if (models.size < 80) break;
                    }
            }
            models.set(k, objectModel(kind, color));
        }
        return models.get(k);
    }
    const thumb = new T.Scene();
    studioLights(thumb, false);
    const iconCam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200),
        target = new T.WebGLRenderTarget(144, 144, { samples: 4, colorSpace: T.SRGBColorSpace });
    function thumbnail(kind, color) {
        const id = kind + color;
        if (icons.has(id)) return icons.get(id);
        const model = source(kind, color).clone();
        const { w, d, h } = product(kind);
        const wrap = new T.Group();
        wrap.add(model);
        wrap.scale.set(w, h, d);
        wrap.position.y = -h / 2;
        thumb.add(wrap);
        const size = 1.09 * Math.max(w * 0.93 + d * 0.405, (d * 0.93 + w * 0.405) * 0.8 + h * 0.58);
        iconCam.position.set(22, kind === "pass" ? 114 : 65, 48);
        iconCam.lookAt(0, 0, 0);
        iconCam.left = iconCam.bottom = -size / 2;
        iconCam.top = iconCam.right = size / 2;
        iconCam.updateProjectionMatrix();
        const tmp = document.createElement("canvas");
        tmp.width = tmp.height = 144;
        if (renderer) {
            renderer.setRenderTarget(target);
            renderer.render(thumb, iconCam);
            const pixels = new Uint8Array(144 * 144 * 4);
            renderer.readRenderTargetPixels(target, 0, 0, 144, 144, pixels);
            renderer.setRenderTarget(null);
            const ctx = tmp.getContext("2d"),
                data = ctx.createImageData(144, 144);
            for (let j = 0; j < 144; j++)
                data.data.set(pixels.subarray((143 - j) * 576, (144 - j) * 576), j * 576);
            ctx.putImageData(data, 0, 0);
        } else raster(tmp, thumb, iconCam);
        thumb.remove(wrap);
        const url = tmp.toDataURL();
        icons.set(id, url);
        if (icons.size > 90) icons.delete(icons.keys().next().value);
        return url;
    }
    let entries = [];
    function load(plan, solution) {
        current = plan;
        const b = current.bag;
        if (hash !== JSON.stringify(b)) {
            if (caseRoot) {
                root.remove(caseRoot, shadow);
                dispose(caseRoot);
                dispose(shadow);
            }
            caseRoot = luggage(b);
            shadow = contact(b.w, b.d);
            root.add(caseRoot, shadow);
            hash = JSON.stringify(b);
        }
        const old = new Map(entries.map((e) => [e.p.key, e]));
        for (const e of entries) root.remove(e.o);
        entries = solution.placed.map((p, i) => {
            const o = new T.Group();
            const model = source(p.kind, p.color).clone();
            o.add(model);
            o.scale.set(p.turned ? p.d : p.w, p.h, p.turned ? p.w : p.d);
            if (p.turned) o.rotation.y = Math.PI / 2;
            o.userData.key = p.key;
            const x = p.x + p.w / 2 - b.w / 2,
                z = p.z + p.d / 2 - b.d / 2;
            root.add(o);
            o.position.set(x, p.y, z);
            let layer = 0;
            for (let j = 0; j < i; j++) {
                const q = solution.placed[j];
                if (q.y + q.h <= p.y + 0.0001) layer = Math.max(layer, q.layer + 1);
            }
            p.layer = layer;
            if (old.has(p.key)) o.position.copy(old.get(p.key).o.position);
            return { p, o, x, z, i };
        });
        if (!top) top = b.h;
        schedule();
    }
    function view(opts = {}, animate = true) {
        if (!current) return;
        const b = current.bag;
        const prev = mode;
        mode = opts.mode ?? mode;
        selected = opts.selected || "";
        lift = opts.lift || [];
        step = opts.step ?? -1;
        gap.visible = !!opts.gap;
        if (opts.gap) {
            const { x, z, y, w, h, d } = opts.gap;
            gap.position.set(x + w / 2 - b.w / 2, y + h / 2 + 0.055, z + d / 2 - b.d / 2);
            gap.scale.set(w, h, d);
        }
        const turn = opts.reset || prev !== mode;
        const endYaw = turn ? (mode === "top" ? 0 : az) : yaw,
            endTilt = turn
                ? mode === "top"
                    ? Math.PI / 2 - 0.0001
                    : mode === "apart"
                      ? 0.61
                      : elv
                : tilt;
        if (turn) zoom = 1;
        zoomChange(zoom);
        const maxDim = Math.max(b.w, b.d, b.h);
        let endTop = b.h;
        const targets = entries.map(({ p, o, x, z, i }) => {
            const chosen = p.key === selected;
            o.visible = (step < 0 || step >= i) && !lift.includes(p.key);
            const factor = mode === "apart" ? 1.182 : 1;
            let y = p.y;
            if (mode === "apart") y += (0.19 + p.layer * 0.219) * maxDim;
            if (chosen && mode !== "top") y += maxDim * 0.094;
            if (o.visible) endTop = Math.max(endTop, y + p.h);
            return { o, from: o.position.clone(), to: new T.Vector3(x * factor, y, z * factor) };
        });
        shadow.visible = mode !== "top";
        const t0 = performance.now(),
            startTop = top,
            startYaw = yaw,
            startTilt = tilt;
        const dyaw = Math.atan2(Math.sin(endYaw - startYaw), Math.cos(endYaw - startYaw));
        const f = (t) => {
            if (flight !== f) return;
            const u = animate && !reduce ? clamp((t - t0) / 460, 0, 1) : 1;
            const k = u * u * (3 - 2 * u);
            top = startTop + (endTop - startTop) * k;
            yaw = startYaw + dyaw * k;
            tilt = startTilt + (endTilt - startTilt) * k;
            for (const { o, from, to } of targets) o.position.lerpVectors(from, to, k);
            schedule();
            if (u < 1) requestAnimationFrame(f);
            else flight = null;
        };
        flight = f;
        f(t0);
    }
    function finish() {
        if (flight) flight(performance.now() + 1000);
    }
    function hit(x, y) {
        const rect = canvas.getBoundingClientRect();
        ray.setFromCamera(
            {
                x: ((x - rect.left) * 2) / rect.width - 1,
                y: 1 - ((y - rect.top) * 2) / rect.height,
            },
            lens,
        );
        const first = ray.intersectObjects(
            [...entries.filter((t) => t.o.visible).map((t) => t.o), caseRoot],
            true,
        )[0];
        let node = first?.object;
        while (node && !node.userData.key) node = node.parent;
        return node?.userData.key;
    }
    function changeZoom(m) {
        zoom = clamp(m, 0.58, 2.45);
        zoomChange(zoom);
        schedule();
    }
    const fingers = new Map();
    let start = [0, 0],
        moved = false,
        initDist = 0,
        initZoom = 1;
    const dist = () => {
        const [a, b] = [...fingers.values()];
        return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        finish();
        canvas.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size === 1) {
            start = [e.clientX, e.clientY];
            moved = false;
        }
        if (fingers.size === 2) {
            initDist = dist();
            initZoom = zoom;
            moved = true;
        }
        canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (e) => {
        const last = fingers.get(e.pointerId);
        if (!last) return;
        const dx = e.clientX - last.x,
            dy = e.clientY - last.y;
        last.x = e.clientX;
        last.y = e.clientY;
        if (fingers.size === 2) {
            changeZoom((initZoom * dist()) / Math.max(1, initDist));
            return;
        }
        if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) moved = true;
        if (moved) {
            yaw = (yaw - dx * 0.008) % tau;
            tilt = clamp(tilt + dy * 0.007, 0.14, 1.57069);
            schedule();
        }
    });
    function release(e) {
        if (!fingers.has(e.pointerId)) return;
        fingers.delete(e.pointerId);
        if (!renderer) schedule();
        canvas.style.cursor = "grab";
        if (!moved && e.type === "pointerup") onSelect(hit(e.clientX, e.clientY));
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener(
        "wheel",
        (e) => {
            e.preventDefault();
            changeZoom(zoom * Math.exp(-0.00135 * e.deltaY));
        },
        { passive: false },
    );
    canvas.addEventListener("keydown", (e) => {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            finish();
            yaw += 0.14 * ((e.key === "ArrowLeft") - (e.key === "ArrowRight"));
            tilt = clamp(
                tilt + 0.12 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")),
                0.14,
                1.57069,
            );
            schedule();
        }
    });
    return {
        load,
        view,
        thumbnail,
        zoom: (n) => changeZoom(n === 0 ? 1 : zoom + n),
        snapshot: () => {
            finish();
            render();
            return canvas.toDataURL();
        },
        render,
    };
}
