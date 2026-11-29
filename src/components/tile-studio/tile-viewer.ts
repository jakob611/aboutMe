import {
  ACESFilmicToneMapping, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute,
  HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PCFShadowMap, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TILE_BASE, type TileMesh } from "@/lib/tile-mesh";

export function createTileViewer(container: HTMLElement) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.append(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color("#251d18");
  const camera = new PerspectiveCamera(33, 1, 1, 500);
  camera.position.set(62, 56, 76);

  const material = new MeshStandardMaterial({ color: "#ac543a", roughness: 0.72 });
  material.onBeforeCompile = shader => {
    // Show layer lines at fixed heights on the actual relief geometry.
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vTileHeight;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTileHeight = position.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTileHeight;")
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float contour = (vTileHeight - " + TILE_BASE.toFixed(2) + ") / 0.82;",
        "float edge = abs(fract(contour + 0.5) - 0.5);",
        "float width = max(0.07, fwidth(contour));",
        "float seam = (1.0 - smoothstep(0.045, width + 0.045, edge)) * (1.0 - smoothstep(0.21, 0.64, width));",
        "diffuseColor.rgb *= 1.0 - 0.25 * seam;",
      ].join("\n"));
  };
  const tile = new Mesh(new BufferGeometry(), material);
  tile.castShadow = true;
  tile.receiveShadow = true;
  scene.add(tile, new HemisphereLight("#fff1db", "#9d6b64", 1.38));

  const key = new DirectionalLight("#ffddae", 3.35);
  key.position.set(-48, 44, 28);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -46, right: 46, top: 48, bottom: -48, near: 5, far: 150 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.25;
  scene.add(key);

  const fill = new DirectionalLight("#e4edff", 0.85);
  fill.position.set(29, 36, 63);
  scene.add(fill);

  const floor = new Mesh(new PlaneGeometry(250, 250), new ShadowMaterial({ opacity: 0.28 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.04;
  floor.receiveShadow = true;
  scene.add(floor);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.target.set(0, 3, 0);
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI / 2 - 0.12;
  controls.update();
  controls.saveState();

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const turnAxis = new Vector3(0, 1, 0);
  let remainingTurn = 0;
  let morph: { from: Float32Array; to: Float32Array; start: number } | undefined;
  let frame = 0;
  let previousFrame = 0;

  function applyTurn(radians: number) {
    camera.position.sub(controls.target).applyAxisAngle(turnAxis, radians).add(controls.target);
    controls.update();
  }

  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(now => {
      if (morph) {
        const t = reduceMotion.matches ? 1 : Math.min(1, Math.max(0, (now - morph.start) / 340));
        const eased = 1 - (1 - t) ** 3;
        const position = tile.geometry.getAttribute("position");
        for (let i = 0; i < morph.to.length; i++) {
          position.array[i] = morph.from[i] + (morph.to[i] - morph.from[i]) * eased;
        }
        position.needsUpdate = true;
        tile.geometry.computeVertexNormals();
        if (t === 1) {
          tile.geometry.computeBoundingSphere();
          morph = undefined;
        }
      }
      if (remainingTurn) {
        const elapsed = previousFrame ? Math.max(0, Math.min(34, now - previousFrame)) : 16;
        const step = reduceMotion.matches || Math.abs(remainingTurn) < .002
          ? remainingTurn : remainingTurn * (1 - Math.exp(-elapsed / 68));
        remainingTurn -= step;
        applyTurn(step);
      }
      renderer.render(scene, camera);
      frame = 0;
      previousFrame = now;
      if (morph || remainingTurn) render();
      else previousFrame = 0;
    });
  };
  controls.addEventListener("change", render);
  controls.addEventListener("start", () => { remainingTurn = 0; });

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.zoom = Math.min(1, camera.aspect / 0.96);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    setMesh({ vertices, triangles }: TileMesh) {
      const next = Float32Array.from(vertices.flat());
      const current = tile.geometry.getAttribute("position");
      if (current && current.array.length === next.length && !reduceMotion.matches) {
        morph = { from: Float32Array.from(current.array), to: next, start: performance.now() };
        render();
        return;
      }
      morph = undefined;
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(next, 3));
      geometry.setIndex(triangles.flat());
      geometry.computeVertexNormals();
      tile.geometry.dispose();
      tile.geometry = geometry;
      render();
    },
    turn(radians: number) {
      if (reduceMotion.matches) applyTurn(radians);
      else remainingTurn += radians;
      render();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      tile.geometry.dispose();
      material.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
