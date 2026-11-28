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

  let frame = 0;
  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener("change", render);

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
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(vertices.flat(), 3));
      geometry.setIndex(triangles.flat());
      geometry.computeVertexNormals();
      tile.geometry.dispose();
      tile.geometry = geometry;
      render();
    },
    turn(radians: number) {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new Vector3(0, 1, 0), radians);
      camera.position.copy(controls.target).add(offset);
      controls.update();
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
