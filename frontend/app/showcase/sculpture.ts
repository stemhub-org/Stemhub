import * as T from "three";
export type MotionState = { playing: boolean; version: number; mode: number; beat?: () => number };
export type SceneName = "ocean" | "loop" | "tracks" | "outro";

// A surface of filaments in perspective. The same coordinates drive the
// continuous strands and the loose grains floating above the folds.
const vertex = `
uniform float time, energy, resolution, aspect, chapter, version, mode, drift;
uniform vec2 pointer;
varying vec3 rgb;
const float TAU=6.2831853;
void main(){
 float u=position.x,v=position.y,seed=position.z;
 float t=time*.34;
 float a=TAU*u;
 float w=v-.5;
 float random=fract(seed*173.13);
 float spark=pow(random,11.);
 float scatter=0.;
 #ifdef GRAINS
 scatter=(seed-.5)*(.014+.19*pow(fract(seed*112.3),6.));
 #endif
 vec3 p;
 float power=1.;
 float gold=0.;
 float glint=0.;
 if(chapter<.5||chapter>2.5){
    float x=(u-.5)*2.85;
    float edges=smoothstep(.16,1.1,abs(x));
    float z=w*.77+.125*sin(x*5.+v*4.+t)+.065*cos(6.*x-2.*v+t);
    float crest=sin(5.1*x-3.8*v+t+.85*sin(3.2*x+v*2.8-t*.63));
    float ribbon=.3*sin(3.*x+v*3.8-t*.55)+.17*sin(6.*x-2.3*v+t);
    float y=-.61+edges*.83 + .125*x +.09*sin(x*6.-t) + w*(.48+.18*sin(4.*x+t))
        + (.13+.23*edges)*crest + ribbon*(.48+edges*.62);
    y+=energy*(.056+.073*edges)*sin(9.*x-t+v*5.);
    y+=pointer.y*(.09+.3*z)+drift*.24;
    x+=pointer.x*z*.26;
    if(chapter>2.5)y=-.63+.42*sin(3.*x+v*3.+t)+.23*crest+w*.45;
    p=vec3(x,y+scatter,z);
    float focus=1.-smoothstep(.0,.6,abs(z-.08));
    float thread=.35+.65*pow(abs(cos(v*12.+x*3.+t*.7)),4.);
    float center=mix(.26,1.,smoothstep(.26,.69,abs(x)));
    power=(.12+focus*.68)*thread*center*(.25+.75*sin(3.14159*v));
    power*=.28+.72*smoothstep(.03,.36,abs(x)+abs(y)*.55);
    gold=.8*pow(max(0.,cos(v*9.+x*2.+t*.4)),34.);
    glint=pow(max(0.,cos(8.*x+v*5.-t*2.)),9.);
 }else if(chapter<1.5){
    // Three intertwined loops. The arrangement opens up with each mix.
    float k=floor(v*3.);
    float b=fract(v*3.)-.5;
    float theta=a+t*.53;
    float phi=3.*a+t*.85+k*2.094;
    float r=.59+.19*cos(phi)+b*.21+.04*energy;
    p=vec3(r*cos(theta),r*sin(theta),.37*sin(phi)+b*.34);
    float f=.42+.4*sin(t*.6)+pointer.y*.7;
    p.yz=mat2(cos(f),sin(f),-sin(f),cos(f))*p.yz;
    f=.4*sin(t)+pointer.x*.72;
    p.xz=mat2(cos(f),sin(f),-sin(f),cos(f))*p.xz;
    p.xy+=scatter*.25;
    float selected=exp(-7.*(k-version)*(k-version));
    power=.14+(.32+selected*.48)*(.7+.3*sin(phi+2.*b));
    gold=selected*.8;
    glint=.5+.5*cos(theta*3.+t*2.);
 }else{
    float k=floor(v*3.)-1.;
    float b=fract(v*3.)-.5;
    float x=(u-.5)*2.24;
    float z=.37*cos(a*1.5+t+k*1.7)+b*.34;
    float spread=sin(u*3.14159);
    float y1=k*.51*spread+.19*sin(a+t)+.2*x;
    float y2=k*.36+.18*sin(4.*a+t+k*2.)*spread;
    float y3=.56*sin(a+t+k*2.094)*spread+.24*x;
    float y=mix(mix(y1,y2,min(1.,mode)),y3,max(mode-1.,0.));
    p=vec3(x,y+b*(.11+.2*sin(2.*a+t))+scatter*.46,z);
    p.xy+=pointer*z*.18;
    power=(.32+.48*abs(cos(b*3.14)))*pow(spread,.42);
    gold=.79*exp(-6.*(k+1.-mode)*(k+1.-mode));
    glint=pow(max(0.,cos(a-t*2.)),9.);
 }
 float depth=1./(1.-p.z*.36);
 if(chapter>.5&&chapter<2.5)p.x/=aspect;
 gl_Position=vec4(p.xy*depth,0.,1.);
 vec3 silver=mix(vec3(.52,.57,.63),vec3(1.,.995,.965),.52+.48*sin(v*17.+u*4.+t));
 vec3 tone=mix(silver,vec3(.88,1.,.43),gold);
 #ifdef GRAINS
 gl_PointSize=resolution*depth*(1.+spark*1.65+.5*energy);
 rgb=tone*power*(.29+spark*(2.4+glint*2.6));
 #else
 rgb=tone*power*(.15+.17*glint+.16*seed);
 #endif
}`;
const fragment = `
varying vec3 rgb;
void main(){
 float opacity=1.;
 #ifdef GRAINS
 float d=length(gl_PointCoord-.5);
 opacity=1.-smoothstep(.08,.49,d);
 #endif
 gl_FragColor=vec4(rgb*opacity,1.);
}`;

export function mount(canvas: HTMLCanvasElement, sceneName: SceneName, get: () => MotionState) {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    const scene = new T.Scene(),
        camera = new T.Camera();
    const uniforms = {
        time: { value: 0 },
        pointer: { value: new T.Vector2() },
        energy: { value: 0 },
        resolution: { value: 1 },
        chapter: { value: ["ocean", "loop", "tracks", "outro"].indexOf(sceneName) },
        version: { value: 2 },
        mode: { value: 0 },
        drift: { value: 0 },
        aspect: { value: 1 },
    };
    const small = matchMedia("(max-width: 800px)");
    let seed = 74;
    const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    function field(rows: number, steps: number, points: boolean) {
        const xyz = new Float32Array(rows * steps * 3),
            indices = [];
        for (let i = 0; i < rows; i++) {
            const variation = random();
            for (let j = 0; j < steps; j++) {
                const index = i * steps + j;
                xyz[3 * index] = points ? random() : j / (steps - 1);
                xyz[3 * index + 1] = points ? random() : (i + 0.5) / rows;
                xyz[3 * index + 2] = points ? random() : variation;
                if (!points && j) indices.push(index - 1, index);
            }
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute("position", new T.BufferAttribute(xyz, 3));
        if (!points) geometry.setIndex(indices);
        const material = new T.ShaderMaterial({
            vertexShader: vertex,
            fragmentShader: fragment,
            uniforms,
            depthWrite: false,
            depthTest: false,
            transparent: true,
            blending: T.AdditiveBlending,
            defines: points ? { GRAINS: 1 } : {},
        });
        const mesh = points ? new T.Points(geometry, material) : new T.LineSegments(geometry, material);
        mesh.frustumCulled = false;
        scene.add(mesh);
        return () => {
            geometry.dispose();
            material.dispose();
        };
    }
    const wide = sceneName === "ocean" || sceneName === "outro";
    const lines = field(wide ? 120 : 144, 240, false);
    const grains = field(small.matches ? 64 : 128, wide ? 780 : 460, true);
    let frame = 0,
        last = 0,
        active = false,
        dirty = true,
        previous = -1;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const target = new T.Vector2();
    function resize() {
        const w = canvas.clientWidth,
            h = canvas.clientHeight;
        if (!w || !h) return;
        const ratio = Math.min(1.65, devicePixelRatio, 1920 / w);
        renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
        uniforms.aspect.value = w / h;
        uniforms.resolution.value = ratio * Math.min(1.35, Math.max(0.75, Math.sqrt((w * h) / 900000)));
        dirty = true;
    }
    function move(e: PointerEvent) {
        if (active && e.pointerType === "mouse") target.set(e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight);
    }
    function draw(now: number) {
        if (!active) return;
        frame = requestAnimationFrame(draw);
        const state = get(),
            still = reduced.matches,
            key = state.version * 10 + state.mode + (still ? 100 : 0);
        if (!dirty && (still ? previous === key : now - last < 15)) return;
        const dt = Math.min(0.05, (now - last) * 0.001),
            ease = still ? 1 : 1 - Math.exp(-dt * 5);
        last = now;
        previous = key;
        dirty = false;
        if (!still) uniforms.time.value += dt;
        if (still) uniforms.pointer.value.set(0, 0);
        else uniforms.pointer.value.lerp(target, ease);
        uniforms.energy.value = state.playing && !still ? (state.beat?.() ?? 0) : 0;
        uniforms.version.value += (state.version - uniforms.version.value) * ease;
        uniforms.mode.value += (state.mode - uniforms.mode.value) * ease;
        if (sceneName === "ocean" && !still)
            uniforms.drift.value = Math.max(0, Math.min(1, -canvas.getBoundingClientRect().top / innerHeight));
        renderer.render(scene, camera);
        if (!canvas.dataset.ready) canvas.dataset.ready = "true";
    }
    const observer = new IntersectionObserver(
        (entries) => {
            active = entries[entries.length - 1].isIntersecting;
            cancelAnimationFrame(frame);
            if (active) {
                dirty = true;
                last = performance.now();
                frame = requestAnimationFrame(draw);
            }
        },
        { rootMargin: "40px" },
    );
    observer.observe(canvas);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
        active = false;
        cancelAnimationFrame(frame);
        observer.disconnect();
        ro.disconnect();
        window.removeEventListener("pointermove", move);
        lines();
        grains();
        renderer.dispose();
        delete canvas.dataset.ready;
    };
}
