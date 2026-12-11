import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ChevronDown, ChevronUp, Eye, Grid, Layers, RotateCcw } from 'lucide-react';
import {
  InspectionZoneDeviation,
  InspectionZoneId,
  Language,
} from '../../types/platform';

interface ThreeDCarInspectionViewerProps {
  language: Language;
  zones: InspectionZoneDeviation[];
  toleranceMm: number;
  externalGlbUrl?: string;
  selectedZoneId: InspectionZoneId | null;
  onSelectZone: (zoneId: InspectionZoneId | null) => void;
}

type CameraPreset = 'orbit360' | 'front' | 'left' | 'right' | 'top' | 'chassis';
type SurfaceMode = 'heatmap' | 'bare_metal';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  orbit360: { pos: [4.6, 2.35, 4.9], target: [0, 0.72, 0] },
  front: { pos: [0, 1.55, 5.2], target: [0, 0.68, 0.4] },
  left: { pos: [-5.1, 1.5, 0.3], target: [0, 0.72, 0] },
  right: { pos: [5.1, 1.5, 0.3], target: [0, 0.72, 0] },
  top: { pos: [0.01, 6.2, 0.2], target: [0, 0.6, 0] },
  chassis: { pos: [3.2, 0.52, 3.8], target: [0, 0.35, 0] },
};

function severityToHex(severity?: 'green' | 'yellow' | 'red'): number {
  if (severity === 'red') return 0xe62222;
  if (severity === 'yellow') return 0xf5b800;
  return 0x0fd94c;
}

function createArucoTexture(seedId: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(14, 14, 100, 100);

  // Deterministic 6x6 ArUco DICT_6X6_250 bit pattern
  const cell = 12.5;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const bit = ((seedId * 37 + r * 13 + c * 7) % 5) < 2;
      ctx.fillStyle = bit ? '#FFFFFF' : '#0A0A0A';
      ctx.fillRect(26.5 + c * cell, 26.5 + r * cell, cell + 0.4, cell + 0.4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

export function ThreeDCarInspectionViewer({
  language,
  zones,
  toleranceMm,
  externalGlbUrl,
  selectedZoneId,
  onSelectZone,
}: ThreeDCarInspectionViewerProps) {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  const [surfaceMode, setSurfaceMode] = useState<SurfaceMode>('heatmap');
  const [showFloorGrid, setShowFloorGrid] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('orbit360');
  const [hoveredZoneLabel, setHoveredZoneLabel] = useState<string>('');

  const zoneMaterialsRef = useRef<Map<InspectionZoneId, THREE.MeshPhysicalMaterial>>(new Map());
  const arucoGroupRef = useRef<THREE.Group | null>(null);
  const proceduralCarGroupRef = useRef<THREE.Group | null>(null);
  const externalModelGroupRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const camTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.orbit360.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.orbit360.target),
  });

  // Initialize Three.js WebGL scene once on mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 720, mount.clientHeight || 460);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e14);
    scene.fog = new THREE.FogExp2(0x0b0e14, 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      (mount.clientWidth || 720) / (mount.clientHeight || 460),
      0.1,
      80
    );
    camera.position.set(...CAMERA_PRESETS.orbit360.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.orbit360.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 2.4;
    controls.maxDistance = 11.5;

    // 3-Point Warm/Cool Inspection Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xcbe0ff, 0x1a1c22, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dd, 2.2);
    keyLight.position.set(5.5, 8.2, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6da8ff, 1.0);
    rimLight.position.set(-5.0, 4.0, -5.5);
    scene.add(rimLight);

    // Metrology Workshop Floor + Grid + Contact Shadow
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x10141c,
      roughness: 0.78,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(14, 48), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = new THREE.GridHelper(12, 24, 0x3b4252, 0x1d2330);
    gridHelper.position.y = 0.015;
    scene.add(gridHelper);

    const contactTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.0),
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.022;
    scene.add(contactPlane);

    // ArUco DICT_6X6_250 Calibration Mat Markers (8 markers around car perimeter)
    const arucoGroup = new THREE.Group();
    const markerPositions: Array<[number, number]> = [
      [-2.5, -1.35],
      [0, -1.45],
      [2.5, -1.35],
      [-2.5, 1.35],
      [0, 1.45],
      [2.5, 1.35],
      [-2.85, 0],
      [2.85, 0],
    ];
    const arucoGeos: THREE.PlaneGeometry[] = [];
    const arucoMats: THREE.MeshStandardMaterial[] = [];
    const arucoTextures: THREE.CanvasTexture[] = [];

    markerPositions.forEach(([mx, mz], idx) => {
      const tex = createArucoTexture(idx + 11);
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      arucoTextures.push(tex);
      const geo = new THREE.PlaneGeometry(0.42, 0.42);
      arucoGeos.push(geo);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.88,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      arucoMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(mx, 0.028, mz);
      arucoGroup.add(mesh);
    });
    scene.add(arucoGroup);
    arucoGroupRef.current = arucoGroup;

    // Composite Multi-Part Car Shell (10 inspectable structural zones + glass + lamps)
    const carGroup = new THREE.Group();
    const zoneMats = new Map<InspectionZoneId, THREE.MeshPhysicalMaterial>();
    const hitMeshes: THREE.Mesh[] = [];

    const makeZoneMat = (zoneId: InspectionZoneId, roughness = 0.34, metalness = 0.48) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0x0fd94c,
        roughness,
        metalness,
        clearcoat: 0.45,
        clearcoatRoughness: 0.28,
      });
      zoneMats.set(zoneId, mat);
      return mat;
    };

    const registerZoneMesh = (mesh: THREE.Mesh, zoneId: InspectionZoneId) => {
      mesh.userData.zoneId = zoneId;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.layers.enable(1);
      hitMeshes.push(mesh);
      carGroup.add(mesh);
    };

    // 1. Chassis Rails & Underbody Frame (bottom-center grounded)
    const chassisGeo = new THREE.BoxGeometry(1.76, 0.16, 4.1);
    const chassisMesh = new THREE.Mesh(chassisGeo, makeZoneMat('chassis_rails', 0.65, 0.65));
    chassisMesh.position.set(0, 0.32, 0);
    registerZoneMesh(chassisMesh, 'chassis_rails');

    // 2. Front Bumper & Grille Fascia (extruded/beveled look via layered shape)
    const frontShape = new THREE.Shape();
    frontShape.moveTo(-0.88, 0);
    frontShape.lineTo(0.88, 0);
    frontShape.lineTo(0.84, 0.32);
    frontShape.lineTo(-0.84, 0.32);
    frontShape.closePath();
    const frontGeo = new THREE.ExtrudeGeometry(frontShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    frontGeo.center();
    const frontMesh = new THREE.Mesh(frontGeo, makeZoneMat('front_bumper', 0.42, 0.35));
    frontMesh.position.set(0, 0.46, 2.02);
    registerZoneMesh(frontMesh, 'front_bumper');

    // 3. Hood Panel
    const hoodGeo = new THREE.BoxGeometry(1.54, 0.12, 1.24);
    const hoodMesh = new THREE.Mesh(hoodGeo, makeZoneMat('hood', 0.25, 0.62));
    hoodMesh.position.set(0, 0.79, 1.32);
    hoodMesh.rotation.x = 0.07;
    registerZoneMesh(hoodMesh, 'hood');

    // 4. Roof & Cabin Crown
    const roofGeo = new THREE.BoxGeometry(1.42, 0.12, 1.56);
    const roofMesh = new THREE.Mesh(roofGeo, makeZoneMat('roof', 0.24, 0.62));
    roofMesh.position.set(0, 1.32, -0.15);
    registerZoneMesh(roofMesh, 'roof');

    // Cabin Greenhouse Glass (Dark Reflective)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x111827,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });
    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.44, 1.82), glassMat);
    cabinGlass.position.set(0, 1.08, -0.14);
    carGroup.add(cabinGlass);

    // 5. Rear Trunk & Tailgate
    const trunkGeo = new THREE.BoxGeometry(1.58, 0.36, 0.84);
    const trunkMesh = new THREE.Mesh(trunkGeo, makeZoneMat('trunk', 0.28, 0.58));
    trunkMesh.position.set(0, 0.68, -1.58);
    registerZoneMesh(trunkMesh, 'trunk');

    // 6. Left Fenders (Front & Rear combined lateral panel)
    const fenderGeo = new THREE.BoxGeometry(0.14, 0.42, 1.28);
    const leftFrontFender = new THREE.Mesh(fenderGeo, makeZoneMat('left_fender', 0.3, 0.55));
    leftFrontFender.position.set(-0.84, 0.62, 1.34);
    registerZoneMesh(leftFrontFender, 'left_fender');

    const leftRearFender = new THREE.Mesh(fenderGeo, leftFrontFender.material);
    leftRearFender.position.set(-0.84, 0.62, -1.34);
    registerZoneMesh(leftRearFender, 'left_fender');

    // 7. Left Doors & Rocker Sill
    const doorGeo = new THREE.BoxGeometry(0.13, 0.46, 1.48);
    const leftDoors = new THREE.Mesh(doorGeo, makeZoneMat('left_doors', 0.28, 0.56));
    leftDoors.position.set(-0.85, 0.62, -0.02);
    registerZoneMesh(leftDoors, 'left_doors');

    // 8. Right Fenders (Front & Rear)
    const rightFrontFender = new THREE.Mesh(fenderGeo, makeZoneMat('right_fender', 0.3, 0.55));
    rightFrontFender.position.set(0.84, 0.62, 1.34);
    registerZoneMesh(rightFrontFender, 'right_fender');

    const rightRearFender = new THREE.Mesh(fenderGeo, rightFrontFender.material);
    rightRearFender.position.set(0.84, 0.62, -1.34);
    registerZoneMesh(rightRearFender, 'right_fender');

    // 9. Right Doors & Rocker Sill
    const rightDoors = new THREE.Mesh(doorGeo, makeZoneMat('right_doors', 0.28, 0.56));
    rightDoors.position.set(0.85, 0.62, -0.02);
    registerZoneMesh(rightDoors, 'right_doors');

    // 10. Wheels, Arches & Alloy Rims (4 bottom-grounded tire/rim assemblies)
    const wheelZoneMat = makeZoneMat('wheels_arches', 0.45, 0.72);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.88, metalness: 0.08 });
    const wheelCoords: Array<[number, number]> = [
      [-0.86, 1.32],
      [0.86, 1.32],
      [-0.86, -1.32],
      [0.86, -1.32],
    ];
    const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 28);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.23, 18);
    rimGeo.rotateZ(Math.PI / 2);

    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(wx, 0.34, wz);
      tire.castShadow = !isSoftwareGl;
      carGroup.add(tire);

      const rim = new THREE.Mesh(rimGeo, wheelZoneMat);
      rim.position.set(wx, 0.34, wz);
      registerZoneMesh(rim, 'wheels_arches');
    }

    // Accent Headlights & Taillights
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffe4a0,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xcc1818,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    for (const lx of [-0.6, 0.6]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.06), headLightMat);
      hl.position.set(lx, 0.58, 2.15);
      carGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), tailLightMat);
      tl.position.set(lx, 0.64, -2.01);
      carGroup.add(tl);
    }

    scene.add(carGroup);
    proceduralCarGroupRef.current = carGroup;
    zoneMaterialsRef.current = zoneMats;

    const extGroup = new THREE.Group();
    scene.add(extGroup);
    externalModelGroupRef.current = extGroup;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced On-Demand Rendering Loop + Software WebGL Fence
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastClock = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min(0.05, (now - lastClock) / 1000);
        lastClock = now;

        // Smooth camera preset damping
        const tr = camTransitionRef.current;
        if (tr.active) {
          if (isSoftwareGl) {
            camera.position.copy(tr.pos);
            controls.target.copy(tr.target);
            tr.active = false;
          } else {
            const alpha = 1 - Math.exp(-8 * delta);
            camera.position.lerp(tr.pos, alpha);
            controls.target.lerp(tr.target, alpha);
            if (camera.position.distanceTo(tr.pos) < 0.025) {
              camera.position.copy(tr.pos);
              controls.target.copy(tr.target);
              tr.active = false;
            } else {
              renderDirty = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    requestRender();

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting on layer 1 for zone inspection
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownXY = [0, 0];

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = [ev.clientX, ev.clientY];
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownXY[0], ev.clientY - pointerDownXY[1]);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const zId = hits[0].object.userData.zoneId as InspectionZoneId | undefined;
        if (zId) onSelectZoneRef.current(zId);
      } else {
        onSelectZoneRef.current(null);
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 90) return;
      lastHoverCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const zId = hits[0].object.userData.zoneId as InspectionZoneId | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredZoneLabel(zId || '');
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredZoneLabel('');
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const resizeObserver = new ResizeObserver(() => {
      if (!mount) return;
      const w = mount.clientWidth || 720;
      const h = mount.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(mount);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);

      arucoGeos.forEach((g) => g.dispose());
      arucoMats.forEach((m) => m.dispose());
      arucoTextures.forEach((t) => t.dispose());
      contactTex.dispose();
      floorGeoDispose(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Load External Blender-Exported .GLB if uploaded
  useEffect(() => {
    const extGroup = externalModelGroupRef.current;
    const procGroup = proceduralCarGroupRef.current;
    if (!extGroup || !procGroup) return;

    extGroup.clear();
    if (!externalGlbUrl) {
      procGroup.visible = true;
      requestRenderRef.current?.();
      return;
    }

    const loader = new GLTFLoader();
    loader.load(
      externalGlbUrl,
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 4.1 / maxDim;
        root.scale.setScalar(scale);
        const center = new THREE.Vector3();
        box.getCenter(center);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        extGroup.add(root);
        procGroup.visible = false;
        requestRenderRef.current?.();
      },
      undefined,
      () => {
        procGroup.visible = true;
        requestRenderRef.current?.();
      }
    );
  }, [externalGlbUrl]);

  // Synchronize zone DeviationMap colors & bare-metal surface toggle
  useEffect(() => {
    const zoneMap = new Map(zones.map((z) => [z.zoneId, z]));
    zoneMaterialsRef.current.forEach((mat, zId) => {
      const data = zoneMap.get(zId);
      const isSelected = selectedZoneId === zId;
      if (surfaceMode === 'bare_metal') {
        mat.color.setHex(0xcbd5e1);
        mat.metalness = 0.88;
        mat.roughness = 0.24;
        mat.emissive.setHex(isSelected ? 0xf5b800 : 0x000000);
        mat.emissiveIntensity = isSelected ? 0.28 : 0;
      } else {
        const hex = severityToHex(data?.severity);
        mat.color.setHex(hex);
        mat.metalness = 0.45;
        mat.roughness = 0.34;
        mat.emissive.setHex(isSelected ? 0xffffff : 0x000000);
        mat.emissiveIntensity = isSelected ? 0.22 : 0;
      }
    });
    requestRenderRef.current?.();
  }, [zones, surfaceMode, selectedZoneId, toleranceMm]);

  useEffect(() => {
    if (arucoGroupRef.current) {
      arucoGroupRef.current.visible = showFloorGrid;
      requestRenderRef.current?.();
    }
  }, [showFloorGrid]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    const cfg = CAMERA_PRESETS[preset];
    _targetPos.set(...cfg.pos);
    _targetLook.set(...cfg.target);
    camTransitionRef.current = {
      active: true,
      pos: _targetPos.clone(),
      target: _targetLook.clone(),
    };
    requestRenderRef.current?.();
  };

  const selectedZone = zones.find((z) => z.zoneId === selectedZoneId);
  const hoveredZone = zones.find((z) => z.zoneId === hoveredZoneLabel);
  const activeInspectZone = selectedZone || hoveredZone;

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] rounded-xl overflow-hidden border border-white/15 bg-[#0B0E14]">
      {/* Dedicated Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Minimal Top-Left / Top-Center Readout Badge (no backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-2 rounded-lg bg-[#0E1014]/92 border border-white/15 text-xs pointer-events-auto">
          <div className="font-bold text-[#F5B800]">
            {activeInspectZone
              ? `${language === 'en' ? activeInspectZone.labelEn : activeInspectZone.labelAr} (${activeInspectZone.deviationMm.toFixed(1)} mm)`
              : language === 'en'
              ? '3D Metrology Deviation Viewer (Click any panel)'
              : 'عارض الفحص الهندسي 3D (اضغط على أي جزء من الهيكل)'}
          </div>
          {activeInspectZone && (
            <div className="text-[11px] text-neutral-300 mt-0.5">
              {language === 'en' ? activeInspectZone.diagnosisEn : activeInspectZone.diagnosisAr}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => applyCameraPreset('orbit360')}
          className="px-2.5 py-1.5 rounded-lg bg-[#0E1014]/92 border border-white/15 text-[11px] font-semibold text-neutral-200 hover:border-[#F5B800] inline-flex items-center gap-1.5 pointer-events-auto cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#F5B800]" />
          <span>{language === 'en' ? 'Reset View' : 'إعادة التمركز'}</span>
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center transition-transform duration-200"
        style={{
          bottom: '14px',
          maxWidth: 'min(940px, 95%)',
          width: 'max-content',
          transform: `translate(-50%, ${dockCollapsed ? 'calc(100% - 34px)' : '0'})`,
        }}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="px-3.5 py-1 rounded-t-lg bg-[#14171D] border border-b-0 border-white/15 text-[11px] font-semibold text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5 text-[#F5B800]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#F5B800]" />}
          <span>
            {dockCollapsed
              ? language === 'en'
                ? 'Show Controls'
                : 'إظهار أدوات العرض'
              : language === 'en'
              ? 'Hide Controls'
              : 'إخفاء الأدوات'}
          </span>
        </button>

        <div className="p-2 rounded-xl bg-[#14171D] border border-white/15 flex flex-wrap items-center justify-center gap-2">
          {/* Camera Angles */}
          <div className="flex flex-wrap items-center gap-1 bg-[#0E1014] p-1 rounded-lg border border-white/10">
            {(
              [
                { id: 'orbit360', ar: '360°', en: '360°' },
                { id: 'front', ar: 'أمام', en: 'Front' },
                { id: 'left', ar: 'يسار', en: 'Left' },
                { id: 'right', ar: 'يمين', en: 'Right' },
                { id: 'top', ar: 'السقف', en: 'Top' },
                { id: 'chassis', ar: 'الشاسيه', en: 'Chassis' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => applyCameraPreset(cam.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  activePreset === cam.id
                    ? 'bg-[#F5B800] text-[#0E1014]'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                {language === 'en' ? cam.en : cam.ar}
              </button>
            ))}
          </div>

          {/* Heatmap vs Bare Steel Toggle */}
          <button
            type="button"
            onClick={() => setSurfaceMode((m) => (m === 'heatmap' ? 'bare_metal' : 'heatmap'))}
            className="px-3 py-1.5 rounded-lg bg-[#0E1014] border border-white/15 text-[11px] font-semibold text-white hover:border-[#F5B800] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {surfaceMode === 'heatmap' ? (
              <Layers className="w-3.5 h-3.5 text-[#F5B800]" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#F5B800]" />
            )}
            <span>
              {surfaceMode === 'heatmap'
                ? language === 'en'
                  ? 'Mode: Heatmap'
                  : 'الخريطة الحرارية'
                : language === 'en'
                ? 'Mode: Bare 85µm Steel'
                : 'وضع الصاج الأصلي'}
            </span>
          </button>

          {/* ArUco Floor Mat Toggle */}
          <button
            type="button"
            onClick={() => setShowFloorGrid((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              showFloorGrid
                ? 'bg-[#F5B800]/15 border-[#F5B800] text-[#F5B800]'
                : 'bg-[#0E1014] border-white/15 text-neutral-300'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>ArUco (200mm)</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function floorGeoDispose(scene: THREE.Scene) {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}
