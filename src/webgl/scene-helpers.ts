import * as T from "three";

export function addStudioLights(scene: T.Scene, enableShadows: boolean): T.DirectionalLight {
    scene.add(new T.HemisphereLight(0xf9fbff, 0xb5bdda, 1.76));
    const key = new T.DirectionalLight(0xfffbf5, 2.03);
    key.position.set(-45, 85, 29);
    if (enableShadows) {
        key.castShadow = true;
        const shadowCamera = key.shadow.camera;
        shadowCamera.left = -47;
        shadowCamera.right = 47;
        shadowCamera.bottom = -47;
        shadowCamera.top = 47;
        shadowCamera.near = 1;
        shadowCamera.far = 200;
        shadowCamera.updateProjectionMatrix();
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

export function createContactShadow(width: number, depth: number): T.Mesh {
    const surface = document.createElement("canvas");
    surface.width = 768;
    surface.height = 768;
    const context = surface.getContext("2d");
    if (context) {
        context.scale(768 / (width + 50), 768 / (depth + 50));
        // Three blurred rectangles build a soft grounding shadow.
        const passes = [
            [53, 3, 1, 0.24, 2],
            [22, 1, 1, 0.22, 0.5],
            [9, 1, 0.65, 0.21, -0.45],
        ];
        for (const pass of passes) {
            context.save();
            context.filter = "blur(" + pass[0] + "px)";
            context.fillStyle = "rgba(24,38,73," + pass[3] + ")";
            context.beginPath();
            context.roundRect(
                25 + pass[1] - pass[4],
                25 + pass[2] - pass[4],
                width + pass[4] * 2,
                depth + pass[4] * 2,
                4,
            );
            context.fill();
            context.restore();
        }
    }
    const material = new T.MeshBasicMaterial({
        map: new T.CanvasTexture(surface),
        transparent: true,
        depthWrite: false,
    });
    const object = new T.Mesh(new T.PlaneGeometry(width + 50, depth + 50), material);
    object.rotation.x = -Math.PI / 2;
    object.position.y = -2.65;
    object.renderOrder = -2;
    return object;
}

export function createRoomGhost(): T.Group {
    const ghost = new T.Group();
    const glass = new T.BoxGeometry(1, 1, 1);
    ghost.add(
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
    ghost.add(
        new T.LineSegments(
            new T.EdgesGeometry(glass),
            new T.LineBasicMaterial({ color: 0x046756, transparent: true, opacity: 0.95 }),
        ),
    );
    ghost.visible = false;
    return ghost;
}
