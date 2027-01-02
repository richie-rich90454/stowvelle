import * as T from "three";

// Pairs of opposite depth samples cancel the slope of a flat surface, leaving
// only nearby creases and contact shadows in the ambient-occlusion term.
const vertexShader = `varying vec2 pos;void main(){pos=uv;gl_Position=vec4(position.xy,0.,1.);}`;

const fragmentShader = `varying vec2 pos;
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
  }`;

export function createPostProcess(): {
    scene: T.Scene;
    camera: T.OrthographicCamera;
    material: T.ShaderMaterial;
} {
    const material = new T.ShaderMaterial({
        uniforms: {
            rgb: { value: null },
            zMap: { value: null },
            unit: { value: new T.Vector2() },
            range: { value: 1 },
        },
        vertexShader,
        fragmentShader,
    });
    const scene = new T.Scene();
    scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    return { scene, camera, material };
}
