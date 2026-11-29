import {
  ACESFilmicToneMapping, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight,
  Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Shape, ExtrudeGeometry,
  SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeTileMesh, rippleTile } from "@/lib/tile-mesh";
import { benchDepth, benchWidth, pushPart, stepWorkbench, type PartBody } from "@/lib/workbench-physics";

type BenchPart = PartBody & { object: Group };

export function createWorkbenchMotion(host: HTMLElement) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color("#191923");
  const camera = new PerspectiveCamera(32, 1, .1, 80);
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, .12);
  scene.environment = environment.texture;
  scene.environmentIntensity = .66;
  pmrem.dispose();
  room.dispose();

  const surface = (color: string, metalness: number, roughness: number) =>
    new MeshStandardMaterial({ color, metalness, roughness });
  const trayMaterial = surface("#262933", .42, .56);
  const trim = surface("#473732", .68, .36);
  const clay = surface("#af4d36", .06, .55);
  const porcelain = surface("#dec5ab", .06, .35);
  const cobalt = surface("#2e5d83", .52, .25);
  const brass = surface("#be905a", .85, .26);
  const gunmetal = surface("#3b4351", .77, .33);
  const floor = surface("#1c1b23", .12, .82);

  const make = (geo: BufferGeometry, material: MeshStandardMaterial, parent = scene as Group | Scene) => {
    const mesh = new Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const background = make(new PlaneGeometry(180, 180), floor);
  background.rotation.x = -Math.PI / 2;
  background.position.y = -.7;
  background.castShadow = false;
  make(new RoundedBoxGeometry(benchWidth + .14, .15, benchDepth + .14, 4, .065), trim).position.y = -.43;
  make(new RoundedBoxGeometry(benchWidth, .54, benchDepth, 4, .17), trayMaterial).position.y = -.273;

  const key = new DirectionalLight("#ffd3a2", 3.25);
  key.position.set(-6, 9, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: .5, far: 30 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .024;
  scene.add(key);
  const rim = new DirectionalLight("#a8c8ff", 1.9);
  rim.position.set(4, 4, -6);
  scene.add(rim, new HemisphereLight("#eeece7", "#4b3040", 1.13));

  for (const x of [-5.85, 5.85]) for (const z of [-3.32, 3.32]) {
    const screw = make(new CylinderGeometry(.095, .095, .04, 18), brass);
    screw.position.set(x, .024, z);
    make(new BoxGeometry(.105, .012, .018), trayMaterial).position.set(x, .046, z);
  }

  const parts: BenchPart[] = [];
  function body(x: number, z: number, radius: number, yaw: number) {
    const object = new Group();
    scene.add(object);
    const lift = .4 + (parts.length % 5) * .2;
    parts.push({ x, z, radius, yaw, object, vx: 0, vz: 0, vy: 0, lift, spin: 0 });
    return object;
  }
  const tile = body(-.35, -.28, 1.47, -.24);
  const tileData = makeTileMesh(rippleTile);
  const relief = new BufferGeometry();
  relief.setAttribute("position",new Float32BufferAttribute(tileData.vertices.flatMap(point => point.map(value => value * .044)), 3));
  relief.setIndex(tileData.triangles.flat());
  relief.computeVertexNormals();
  clay.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>","#include <common>\nvarying float vWorkbenchHeight;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvWorkbenchHeight = position.y;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>","#include <common>\nvarying float vWorkbenchHeight;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat band = vWorkbenchHeight / .041; float seam = 1.0 - smoothstep(.035,max(.07,fwidth(band)+.025),abs(fract(band+.5)-.5)); diffuseColor.rgb *= 1.0 - .17*seam;");
  };
  make(relief, clay, tile);

  function brick(x: number, z: number, yaw: number, material: MeshStandardMaterial, count: number) {
    const width = count * .3 + .24;
    const object = body(x, z, Math.hypot(width, .69) / 2, yaw);
    make(new RoundedBoxGeometry(width, .28, .69, 3, .055), material, object).position.y = .15;
    for (const side of [-.18, .18]) for (let i = 0; i < count; i++) {
      make(new CylinderGeometry(.097, .105, .09, 18), material, object).position.set((i - (count - 1) / 2) * .3, .33, side);
    }
  }
  brick(-3.3,-1.35,.51,porcelain,4);
  brick(3.45,1.38,-.44,cobalt,4);
  brick(-3.1,1.83,-.35,cobalt,3);
  brick(1.53,-2.35,.63,brass,2);

  function collar(x: number, z: number, size: number, yaw: number, material: MeshStandardMaterial) {
    const object = body(x,z,size,yaw);
    const shape = new Shape();
    shape.absarc(0,0,size * .91,0,Math.PI*2,false);
    const hole = new Shape();
    hole.absarc(0,0,size * .48,0,Math.PI*2,true);
    shape.holes.push(hole);
    const geometry = new ExtrudeGeometry(shape,{ depth: .15, bevelEnabled: true, bevelSize: .045, bevelThickness: .035, bevelSegments: 3, curveSegments: 24 });
    const ring = make(geometry, material, object);
    ring.rotation.x = -Math.PI/2;
    ring.position.y = .043;
    make(new TorusGeometry(size * .70,.010,8,42),trim,object).rotation.x = Math.PI / 2;
    object.children.at(-1)!.position.y = .225;
  }
  collar(3.97,-1.3,.72,.4,brass);
  collar(.2,2.08,.65,-.35,porcelain);
  collar(-4.62,.40,.58,.4,brass);
  collar(1.96,.77,.56,.1,gunmetal);

  for (const [x,z,yaw,mat] of [[-1.75,-2.05,.3,gunmetal],[4.79,.25,-.7,porcelain],[-1.52,2.43,.44,brass]] as const) {
    const object = body(x,z,.33,yaw);
    make(new CylinderGeometry(.275,.31,.13,6),mat,object).position.y = .076;
    make(new SphereGeometry(.12,14,10),trim,object).position.y = .135;
  }
  const tool = body(2.68,-.45,.75,.44);
  make(new RoundedBoxGeometry(1.25,.17,.47,4,.075), gunmetal, tool).position.y = .096;
  make(new RoundedBoxGeometry(.51,.09,.33,4,.045), porcelain, tool).position.set(.205,.215,0);
  make(new BoxGeometry(.8,.035,.06),brass,tool).position.set(-.12,.194,-.10);

  const inputRay = new Raycaster();
  const point = new Vector3();
  const ground = new Plane(new Vector3(0,1,0),0);
  let touch: { x: number; z: number } | undefined;
  let frame = 0;
  let lastTime = 0;
  let visible = true;
  let intro = 1;
  let scroll = 0;
  let scrollGoal = 0;
  let aspect = 1;
  function sync() {
    for (const part of parts) {
      part.object.position.set(part.x,part.lift,part.z);
      part.object.rotation.set(part.vz * .041,part.yaw,-part.vx * .041);
    }
    const distance = .91 * Math.max(1,1.62/aspect) * (aspect < 1.35 ? 1.1 : 1);
    camera.position.set((5.25-intro*.72+scroll*.86)*distance,(11.5+intro*2.7-scroll*1.12)*distance,(13.9+intro*2.9+scroll*.38)*distance);
    camera.lookAt(0,0,.8+scroll*.65);
    renderer.render(scene,camera);
  }
  function draw(now: number) {
    frame = 0;
    const dt = lastTime ? Math.max(0,Math.min(.032,(now-lastTime)/1000)) : 1/60;
    lastTime = now;
    intro *= Math.exp(-4*dt);
    scroll += (scrollGoal-scroll)*(1-Math.exp(-9*dt));
    const moving = stepWorkbench(parts,dt);
    sync();
    if (moving || intro>.004 || Math.abs(scrollGoal-scroll)>.004) request();
    else lastTime = 0;
  }
  function request() { if (visible && !frame) frame=requestAnimationFrame(draw); }
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    aspect = w/h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    request();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  function scatter() {
    for (const [i,part] of parts.entries()) {
      const theta = i * 2.4 + part.yaw;
      pushPart(part,Math.cos(theta),Math.sin(theta),4.4+Math.abs(Math.sin(theta))*2);
    }
    request();
  }
  request();
  return {
    move(clientX: number, clientY: number, tap: boolean) {
      const rect = host.getBoundingClientRect();
      inputRay.setFromCamera(new Vector2((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2),camera);
      if (!inputRay.ray.intersectPlane(ground,point)) return;
      const dx = touch ? point.x-touch.x : 0;
      const dz = touch ? point.z-touch.z : 0;
      touch = { x: point.x, z: point.z };
      const speed = Math.min(1.8,Math.hypot(dx,dz));
      if (speed < .015 && !tap) return;
      let hit = false;
      for (const part of parts) {
        const x=part.x-point.x, z=part.z-point.z;
        const distance=Math.hypot(x,z);
        const radius = tap ? 3.3 : 1.55;
        if (distance >= radius) continue;
        hit = true;
        pushPart(part,tap ? x + .16 : dx+x*.37,tap ? z+.08 : dz+z*.37,(tap ? 6.4 : 2.3*speed)*(1-distance/radius)+.16);
      }
      if (hit) request();
      else if (tap) scatter();
    },
    leave() { touch=undefined; },
    scatter,
    scroll(progress: number) { scrollGoal=progress; request(); },
    setVisible(next: boolean) {
      visible=next;
      if (visible) request();
      else {
        cancelAnimationFrame(frame);
        frame=lastTime=0;
      }
    },
    dispose() {
      resizeObserver.disconnect();
      cancelAnimationFrame(frame);
      scene.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
      for (const material of [trayMaterial, trim, clay, porcelain, cobalt, brass, gunmetal, floor]) material.dispose();
      key.shadow.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
