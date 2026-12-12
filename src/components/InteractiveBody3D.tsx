"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Eye, EyeOff, Pause, Play, RotateCcw } from "lucide-react";
import { useTheme } from "next-themes";
import { formatElapsedDaysLabel, type OrganId, type OrganImpact } from "@/lib/healthImpact";
import type { ActivityType, MaskType } from "@/lib/schemas";

interface InteractiveBody3DProps {
  pm25UgM3: number;
  effectivePm25: number;
  elapsedDays: number;
  onElapsedDaysChange: (days: number) => void;
  activity: ActivityType;
  maskType: MaskType;
  organs: OrganImpact[];
  lungHealthPct: number;
  selectedOrgan: OrganId;
  onSelectOrgan: (id: OrganId) => void;
}

type CameraPreset = "front" | "side" | "lungs" | "heart" | "reset";

const ORGAN_CAMERA_TARGETS: Record<
  OrganId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  brain_focus: { pos: [0.3, 1.12, 1.55], target: [0, 0.96, 0.02] },
  eyes_sinuses: { pos: [0.2, 0.96, 1.45], target: [0, 0.86, 0.12] },
  upper_airways: { pos: [0.28, 0.62, 1.55], target: [0, 0.52, 0.03] },
  deep_lungs: { pos: [0.24, 0.28, 1.68], target: [0, 0.24, 0.02] },
  heart_bloodstream: { pos: [-0.22, 0.24, 1.48], target: [0.06, 0.18, 0.08] },
};

const PRESET_VIEWS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { pos: [0, 0.34, 1.98], target: [0, 0.28, 0] },
  side: { pos: [1.95, 0.34, 0.28], target: [0, 0.28, 0] },
  lungs: { pos: [0.2, 0.26, 1.48], target: [0, 0.24, 0.02] },
  heart: { pos: [-0.2, 0.22, 1.38], target: [0.06, 0.18, 0.08] },
  reset: { pos: [0.28, 0.34, 1.95], target: [0, 0.28, 0] },
};

function daysToScrub(days: number): number {
  const clamped = Math.min(1825, Math.max(1, days));
  return Math.log(clamped) / Math.log(1825);
}

function scrubToDays(scrub: number): number {
  const s = Math.min(1, Math.max(0, scrub));
  return Math.round(Math.pow(1825, s));
}

function createLungRotMaterial(uniforms: { uRot: { value: number }; uTime: { value: number } }) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xd97c80),
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.48,
    clearcoatRoughness: 0.28,
    emissive: new THREE.Color(0x220406),
    emissiveIntensity: 0.12,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRot = uniforms.uRot;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vLocalPos;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uRot;
        uniform float uTime;
        varying vec3 vLocalPos;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
                mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
                mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z
          );
        }

        float fbm3(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise3(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float n = fbm3(vLocalPos * 5.2);
        float veins = smoothstep(0.42, 0.72, fbm3(vLocalPos * 12.0));
        float centerDist = length(vLocalPos.xy) * 0.65;
        float spread = clamp(uRot * 1.35 - centerDist * 0.4 + (n - 0.45) * 0.65, 0.0, 1.0);

        vec3 healthyCoral = vec3(0.85, 0.49, 0.51);
        vec3 inflamedCrimson = vec3(0.58, 0.14, 0.14);
        vec3 bruisedMaroon = vec3(0.28, 0.10, 0.12);
        vec3 carbonAnthracosis = vec3(0.06, 0.06, 0.075);

        vec3 baseCol = mix(healthyCoral, inflamedCrimson, smoothstep(0.08, 0.45, spread));
        baseCol = mix(baseCol, bruisedMaroon, smoothstep(0.38, 0.68, spread));
        baseCol = mix(baseCol, carbonAnthracosis, smoothstep(0.55, 0.88, spread));

        float veinPulse = 0.5 + 0.5 * sin(uTime * 2.5);
        baseCol = mix(baseCol, vec3(0.75, 0.22, 0.12), veins * smoothstep(0.15, 0.65, uRot) * (1.0 - smoothstep(0.65, 0.95, uRot)) * (0.45 + 0.25 * veinPulse));

        diffuseColor.rgb = baseCol;`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float nR = fbm3(vLocalPos * 5.2);
        float rotMask = smoothstep(0.25, 0.85, uRot * 1.2 + (nR - 0.5) * 0.5);
        roughnessFactor = mix(0.35, 0.94, rotMask);`
      );
  };

  return mat;
}

function checkWebGLAvailable(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function InteractiveBody3D({
  pm25UgM3,
  effectivePm25,
  elapsedDays,
  onElapsedDaysChange,
  activity,
  maskType,
  organs,
  lungHealthPct,
  selectedOrgan,
  onSelectOrgan,
}: InteractiveBody3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme !== "light";
  const [webglSupported] = useState<boolean>(() => checkWebGLAvailable());
  const [modelsLoaded, setModelsLoaded] = useState<{ lung: boolean; heart: boolean }>({
    lung: false,
    heart: false,
  });
  const [showGlassBody, setShowGlassBody] = useState<boolean>(true);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const onSelectOrganRef = useRef(onSelectOrgan);
  const onElapsedDaysRef = useRef(onElapsedDaysChange);
  useEffect(() => {
    onSelectOrganRef.current = onSelectOrgan;
    onElapsedDaysRef.current = onElapsedDaysChange;
  }, [onSelectOrgan, onElapsedDaysChange]);

  const scrubValue = daysToScrub(elapsedDays);

  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;
    let currentScrub = daysToScrub(elapsedDays);

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      currentScrub += dt * 0.1;
      if (currentScrub >= 1) {
        onElapsedDaysRef.current(1825);
        setIsPlaying(false);
        return;
      }
      onElapsedDaysRef.current(scrubToDays(currentScrub));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  const deepLungs = organs.find((o) => o.id === "deep_lungs");
  const heartOrgan = organs.find((o) => o.id === "heart_bloodstream");
  const brainOrgan = organs.find((o) => o.id === "brain_focus");
  const airwayOrgan = organs.find((o) => o.id === "upper_airways");
  const sinusOrgan = organs.find((o) => o.id === "eyes_sinuses");

  const lungRot = deepLungs?.rotLevel ?? 0.2;
  const heartRot = heartOrgan?.rotLevel ?? 0.2;
  const brainRot = brainOrgan?.rotLevel ?? 0.15;
  const airwayRot = airwayOrgan?.rotLevel ?? 0.2;
  const sinusRot = sinusOrgan?.rotLevel ?? 0.15;

  const baseBpm =
    activity === "running_cycling" ? 132 : activity === "kids_play" ? 98 : activity === "walking" ? 82 : 68;
  const respirationBpm =
    (activity === "running_cycling" ? 28 : activity === "walking" ? 18 : 14) +
    Math.round(lungRot * 10);
  const heartBpm = baseBpm + Math.round(heartRot * 24);

  const sceneHandlesRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    glassGroup: THREE.Group;
    shieldMesh: THREE.Mesh;
    rotUniforms: { uRot: { value: number }; uTime: { value: number } };
    lungMat: THREE.MeshPhysicalMaterial;
    heartMat: THREE.MeshPhysicalMaterial;
    airwayMat: THREE.MeshPhysicalMaterial;
    anchorGroups: Map<OrganId, { group: THREE.Group; mat: THREE.MeshBasicMaterial }>;
    desiredCamPos: THREE.Vector3 | null;
    desiredTarget: THREE.Vector3 | null;
    liveState: {
      lungRot: number;
      heartRot: number;
      brainRot: number;
      airwayRot: number;
      sinusRot: number;
      selectedOrgan: OrganId;
      isFiltered: boolean;
      pm25UgM3: number;
      heartBpm: number;
      respirationBpm: number;
    };
  } | null>(null);

  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;

    h.liveState = {
      lungRot,
      heartRot,
      brainRot,
      airwayRot,
      sinusRot,
      selectedOrgan,
      isFiltered: maskType === "n95_kn95" || maskType === "indoor_hepa",
      pm25UgM3,
      heartBpm,
      respirationBpm,
    };

    h.glassGroup.visible = showGlassBody;
    h.shieldMesh.visible = h.liveState.isFiltered;
    h.lungMat.clearcoat = Math.max(0.05, 0.48 - lungRot * 0.42);
    h.airwayMat.color.lerpColors(new THREE.Color(0xfda4af), new THREE.Color(0x991b1b), airwayRot);
    h.airwayMat.emissiveIntensity = (selectedOrgan === "upper_airways" ? 0.45 : 0.14) + airwayRot * 0.25;

    const rotByOrgan: Record<OrganId, number> = {
      deep_lungs: lungRot,
      heart_bloodstream: heartRot,
      upper_airways: airwayRot,
      eyes_sinuses: sinusRot,
      brain_focus: brainRot,
    };

    h.anchorGroups.forEach(({ group, mat }, id) => {
      const isSel = id === selectedOrgan;
      const r = rotByOrgan[id];
      const col = new THREE.Color().lerpColors(
        new THREE.Color(0x38bdf8),
        new THREE.Color(r > 0.65 ? 0xef4444 : 0xf59e0b),
        Math.min(1, r * 1.25)
      );
      mat.color.copy(col);
      mat.opacity = isSel ? 0.98 : 0.68;
      group.scale.setScalar(isSel ? 1.32 : 1.0);
    });
  }, [
    lungRot,
    heartRot,
    brainRot,
    airwayRot,
    sinusRot,
    selectedOrgan,
    showGlassBody,
    maskType,
    pm25UgM3,
    heartBpm,
    respirationBpm,
  ]);

  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const preset = ORGAN_CAMERA_TARGETS[selectedOrgan];
    h.desiredTarget = new THREE.Vector3(...preset.target);
    h.desiredCamPos = new THREE.Vector3(...preset.pos);
  }, [selectedOrgan]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const cfg = PRESET_VIEWS[preset];
    h.desiredCamPos = new THREE.Vector3(...cfg.pos);
    h.desiredTarget = new THREE.Vector3(...cfg.target);
  };

  useEffect(() => {
    if (!webglSupported) return;
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e1116);
    scene.fog = new THREE.FogExp2(0x0e1116, 0.055);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    camera.position.set(0.28, 0.34, 1.95);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.28, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 0.95;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.85;

    const onControlStart = () => {
      setHasInteracted(true);
      if (sceneHandlesRef.current) {
        sceneHandlesRef.current.desiredCamPos = null;
        sceneHandlesRef.current.desiredTarget = null;
      }
    };
    controls.addEventListener("start", onControlStart);

    // 3-Point Medical Studio Lighting
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.25));

    const keyLight = new THREE.DirectionalLight(0xfff1f2, 2.45);
    keyLight.position.set(2.5, 3.2, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.55);
    rimLight.position.set(-2.8, 1.6, -2.4);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xfda4af, 0.9, 8);
    fillLight.position.set(0, -0.35, 2.2);
    scene.add(fillLight);

    // Studio floor ring
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.65, 64),
      new THREE.MeshBasicMaterial({
        color: 0x334155,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.52;
    scene.add(floorRing);

    // 1. Sleek Translucent Thoracic & Cranial Scan Contour (No Cartoon Spheres)
    const glassGroup = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.09,
      roughness: 0.18,
      metalness: 0.05,
      transmission: 0.35,
      clearcoat: 0.7,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const torsoPoints = [
      new THREE.Vector2(0.01, -0.45),
      new THREE.Vector2(0.34, -0.42),
      new THREE.Vector2(0.33, -0.1),
      new THREE.Vector2(0.43, 0.24),
      new THREE.Vector2(0.5, 0.52),
      new THREE.Vector2(0.16, 0.64),
      new THREE.Vector2(0.11, 0.76),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPoints, 40), glassMat);
    torsoMesh.scale.set(1.0, 1.0, 0.66);
    glassGroup.add(torsoMesh);

    // Wireframe ribcage arcs & cranial scan contour rings
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
    });
    for (let r = 0; r < 6; r++) {
      const y = 0.46 - r * 0.09;
      const rad = 0.36 - Math.abs(r - 2.5) * 0.024;
      const ribPts = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-rad * 0.78, y, -0.1),
        new THREE.Vector3(-rad, y - 0.02, 0.05),
        new THREE.Vector3(0, y - 0.035, 0.22),
        new THREE.Vector3(rad, y - 0.02, 0.05),
        new THREE.Vector3(rad * 0.78, y, -0.1),
      ]).getPoints(32);
      glassGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ribPts), wireMat));
    }

    // Subtle contoured cranial wireframe rings (sagittal & axial scan lines)
    for (const tilt of [0, Math.PI / 2]) {
      const headPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const x = Math.cos(a) * 0.17;
        const y = 0.96 + Math.sin(a) * 0.21;
        headPts.push(new THREE.Vector3(x * Math.cos(tilt), y, x * Math.sin(tilt) + 0.02));
      }
      glassGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(headPts), wireMat));
    }
    scene.add(glassGroup);

    // 2. Minimal 3D HUD Anchor Rings for Cranial, Sinus & Upper Airway Zones
    const anchorGroups = new Map<OrganId, { group: THREE.Group; mat: THREE.MeshBasicMaterial }>();
    const createAnchorRing = (id: OrganId, pos: [number, number, number]) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const group = new THREE.Group();
      group.position.set(...pos);
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.004, 10, 32), mat);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), mat);
      group.add(outer, inner);
      group.traverse((c) => {
        c.userData.organId = id;
      });
      scene.add(group);
      anchorGroups.set(id, { group, mat });
    };

    createAnchorRing("brain_focus", [0, 0.98, 0.02]);
    createAnchorRing("eyes_sinuses", [0, 0.87, 0.16]);
    createAnchorRing("upper_airways", [0, 0.56, 0.08]);

    // 3. Real NIH HuBMAP Lung (+Trachea/Bronchi) & Heart Meshes + Rot Shader
    const rotUniforms = {
      uRot: { value: lungRot },
      uTime: { value: 0 },
    };
    const lungMat = createLungRotMaterial(rotUniforms);
    const airwayMat = new THREE.MeshPhysicalMaterial({
      color: 0xfda4af,
      roughness: 0.35,
      emissive: new THREE.Color(0x3f0e16),
      emissiveIntensity: 0.14,
    });
    const heartMat = new THREE.MeshPhysicalMaterial({
      color: 0xc81e2b,
      roughness: 0.28,
      clearcoat: 0.65,
      emissive: new THREE.Color(0x7f1d1d),
      emissiveIntensity: 0.25,
    });

    const lungsGroup = new THREE.Group();
    const heartGroup = new THREE.Group();
    scene.add(lungsGroup);
    scene.add(heartGroup);

    const loader = new GLTFLoader();
    let disposed = false;

    loader.load(
      "/models/VH_M_Lung.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 1.02 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale + 0.25, -center.z * scale);

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const lowerName = (child.name || "").toLowerCase();
            if (lowerName.includes("trachea") || lowerName.includes("bronch") || lowerName.includes("larynx")) {
              child.material = airwayMat;
              child.userData.organId = "upper_airways";
            } else {
              child.material = lungMat;
              child.userData.organId = "deep_lungs";
            }
          }
        });

        lungsGroup.add(model);
        setModelsLoaded((prev) => ({ ...prev, lung: true }));
      },
      undefined,
      () => {
        if (disposed) return;
        const lobeGeo = new THREE.SphereGeometry(0.18, 28, 24);
        const l = new THREE.Mesh(lobeGeo, lungMat);
        l.position.set(0.17, 0.24, 0);
        l.scale.set(0.85, 1.4, 0.75);
        const r = new THREE.Mesh(lobeGeo, lungMat);
        r.position.set(-0.17, 0.24, 0);
        r.scale.set(0.92, 1.45, 0.75);
        l.userData.organId = "deep_lungs";
        r.userData.organId = "deep_lungs";
        lungsGroup.add(l, r);
      }
    );

    loader.load(
      "/models/VH_M_Heart.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 0.36 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale + 0.06, -center.y * scale + 0.18, -center.z * scale + 0.08);

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.material = heartMat;
            child.userData.organId = "heart_bloodstream";
          }
        });

        heartGroup.add(model);
        setModelsLoaded((prev) => ({ ...prev, heart: true }));
      },
      undefined,
      () => {
        if (disposed) return;
        const fallbackHeart = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 24), heartMat);
        fallbackHeart.position.set(0.06, 0.18, 0.08);
        fallbackHeart.userData.organId = "heart_bloodstream";
        heartGroup.add(fallbackHeart);
      }
    );

    // 4. N95 / HEPA Filtration Shield at Airway Intake
    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      emissive: new THREE.Color(0x0f766e),
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      shieldMat
    );
    shieldMesh.position.set(0, 0.85, 0.15);
    shieldMesh.rotation.x = Math.PI * 0.42;
    shieldMesh.visible = maskType === "n95_kn95" || maskType === "indoor_hepa";
    scene.add(shieldMesh);

    // 5. Dense Swirling PM2.5 Particle Stream
    const particleCount = 160;
    const positions = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      phases[i] = i / particleCount;
      positions[i * 3 + 1] = -10;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xf59e0b,
      size: 0.025,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    scene.add(new THREE.Points(particleGeo, particleMat));

    sceneHandlesRef.current = {
      camera,
      controls,
      glassGroup,
      shieldMesh,
      rotUniforms,
      lungMat,
      heartMat,
      airwayMat,
      anchorGroups,
      desiredCamPos: null,
      desiredTarget: null,
      liveState: {
        lungRot,
        heartRot,
        brainRot,
        airwayRot,
        sinusRot,
        selectedOrgan,
        isFiltered: maskType === "n95_kn95" || maskType === "indoor_hepa",
        pm25UgM3,
        heartBpm,
        respirationBpm,
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const anchorObjs = Array.from(anchorGroups.values()).map((a) => a.group);
      const hits = raycaster.intersectObjects([lungsGroup, heartGroup, ...anchorObjs], true);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.organId as OrganId | undefined;
        if (hitId) {
          setHasInteracted(true);
          onSelectOrganRef.current(hitId);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(260, entry.contentRect.width);
        const h = Math.max(300, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const handle = sceneHandlesRef.current;
      if (!handle) return;
      const st = handle.liveState;

      handle.rotUniforms.uRot.value += (st.lungRot - handle.rotUniforms.uRot.value) * 0.14;
      handle.rotUniforms.uTime.value = elapsed;

      if (handle.desiredTarget) {
        controls.target.lerp(handle.desiredTarget, 0.08);
        if (controls.target.distanceTo(handle.desiredTarget) < 0.01) handle.desiredTarget = null;
      }
      if (handle.desiredCamPos) {
        camera.position.lerp(handle.desiredCamPos, 0.08);
        if (camera.position.distanceTo(handle.desiredCamPos) < 0.02) handle.desiredCamPos = null;
      }

      // Billboard HUD anchor rings gently toward camera
      anchorGroups.forEach(({ group }) => {
        group.quaternion.copy(camera.quaternion);
      });

      const breathFreq = (st.respirationBpm / 60) * Math.PI * 2;
      const breathAmp = 0.042 - st.lungRot * 0.024;
      const breathScale = 1 + Math.sin(elapsed * breathFreq) * breathAmp;
      lungsGroup.scale.set(breathScale, 1 + (breathScale - 1) * 0.65, breathScale);

      const beatPhase = (elapsed * (st.heartBpm / 60)) % 1;
      const beatPulse =
        beatPhase < 0.18
          ? Math.sin((beatPhase / 0.18) * Math.PI) * 0.085
          : beatPhase < 0.34
            ? Math.sin(((beatPhase - 0.18) / 0.16) * Math.PI) * 0.04
            : 0;
      heartGroup.scale.setScalar(1 + beatPulse);
      heartMat.emissiveIntensity =
        (st.selectedOrgan === "heart_bloodstream" ? 0.55 : 0.22) +
        beatPulse * 3.5 +
        st.heartRot * 0.45;

      const posAttr = particleGeo.getAttribute("position") as THREE.BufferAttribute;
      const activeRatio = Math.min(1, Math.max(0.14, st.pm25UgM3 / 110));
      const allowedFraction = st.isFiltered ? activeRatio * 0.1 : activeRatio;

      for (let i = 0; i < particleCount; i++) {
        if (i / particleCount > allowedFraction) {
          posAttr.setXYZ(i, 0, -10, 0);
          continue;
        }
        const t = (phases[i] + elapsed * 0.32) % 1;
        let x = 0;
        let y = 0;
        let z = 0;
        if (t < 0.28) {
          const k = t / 0.28;
          x = Math.sin(i * 1.9 + elapsed * 2) * 0.04 * (1 - k);
          y = 0.9 - k * 0.08;
          z = 0.4 - k * 0.28;
        } else if (t < 0.62) {
          const k = (t - 0.28) / 0.34;
          x = Math.sin(k * 10 + i) * 0.015;
          y = 0.82 - k * 0.38;
          z = 0.12 - k * 0.1;
        } else {
          const k = (t - 0.62) / 0.38;
          const side = i % 2 === 0 ? 1 : -1;
          x = side * (0.04 + k * 0.2 + Math.sin(i) * 0.05);
          y = 0.44 - k * 0.28 + Math.cos(i) * 0.04;
          z = 0.02 + Math.sin(i * 2.1) * 0.06;
        }
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
      particleMat.color.setHex(st.isFiltered ? 0x2dd4bf : st.pm25UgM3 > 55 ? 0xf59e0b : 0x94a3b8);

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat) mat.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandlesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglSupported]);

  if (!webglSupported) {
    return (
      <div className="flex h-[420px] w-full flex-col items-center justify-center rounded-2xl border border-[#E4E4E0] bg-[#0E1116] p-6 text-center text-slate-200 dark:border-[#212936]">
        <p className="text-sm font-bold">3D Anatomical Telemetry (WebGL Unavailable)</p>
        <p className="mt-2 max-w-sm text-xs text-slate-400">
          Lung Health Index: {lungHealthPct}% · Effective PM2.5: {effectivePm25} µg/m³.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-[470px] w-full flex-col overflow-hidden rounded-2xl border bg-[#0E1116] text-slate-100 sm:h-[520px] ${
        isDarkTheme ? "border-[#212936]" : "border-[#E4E4E0] shadow-sm"
      }`}
    >
      <div ref={mountRef} className="relative min-h-0 flex-1 w-full cursor-grab active:cursor-grabbing">
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-white/10 bg-[#0E1116]/85 px-3 py-2 backdrop-blur-xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Simulated Exposure
          </p>
          <p className="font-mono-tabular text-xs font-bold text-white">
            {formatElapsedDaysLabel(elapsedDays)} &middot; {effectivePm25} µg/m³ eff.
          </p>
        </div>

        <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap justify-end gap-1">
            {(
              [
                { id: "front", label: "Front" },
                { id: "side", label: "Side" },
                { id: "lungs", label: "Lungs" },
                { id: "heart", label: "Heart" },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => applyCameraPreset(v.id)}
                className="rounded-md border border-white/15 bg-[#161B24]/90 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                {v.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => applyCameraPreset("reset")}
              aria-label="Reset 3D camera view"
              className="rounded-md border border-white/15 bg-[#161B24]/90 p-1 text-slate-200 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-sky-400"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setShowGlassBody((prev) => !prev)}
              aria-pressed={showGlassBody}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#161B24]/90 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-sky-400"
            >
              {showGlassBody ? (
                <Eye className="h-3 w-3" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{showGlassBody ? "Glass Body" : "Organs Only"}</span>
            </button>
          </div>

          {!hasInteracted && (
            <span className="pointer-events-none rounded-full border border-white/10 bg-[#161B24]/85 px-2.5 py-0.5 text-[10px] text-slate-300">
              Drag to Orbit &middot; Scroll to Zoom
            </span>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex gap-3 rounded-lg border border-white/10 bg-[#0E1116]/85 px-3 py-2 backdrop-blur-xs">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Lung Health</p>
            <p
              className={`font-mono-tabular text-xs font-bold ${
                lungHealthPct >= 75
                  ? "text-emerald-400"
                  : lungHealthPct >= 45
                    ? "text-amber-400"
                    : "text-rose-400"
              }`}
            >
              {lungHealthPct}%
            </p>
          </div>
          <div className="border-l border-white/10 pl-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Resp / HR</p>
            <p className="font-mono-tabular text-xs font-bold text-rose-300">
              {respirationBpm} / {heartBpm} BPM
            </p>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex flex-col items-end gap-1">
          <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-[#0E1116]/85 px-2.5 py-1 text-[10px] text-slate-300 sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#d97c80]" /> Healthy
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#991b1b]" /> Inflamed
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#141416] ring-1 ring-white/30" /> Anthracosis
            </span>
          </div>
          <span className="rounded bg-[#0E1116]/80 px-2 py-0.5 text-[9px] text-slate-400">
            3D Anatomy: NIH HuBMAP HRA (CC BY 4.0)
            {modelsLoaded.lung && modelsLoaded.heart ? "" : " · Loading..."}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 bg-[#131720] px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            if (!isPlaying && elapsedDays >= 1800) {
              onElapsedDaysChange(1);
            }
            setIsPlaying((prev) => !prev);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Watch Progression</span>
            </>
          )}
        </button>

        <div className="flex flex-1 items-center gap-2">
          <span className="font-mono-tabular hidden text-[10px] text-slate-400 sm:inline">
            Day 1
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={scrubValue}
            aria-label="Scrub exposure progression from Day 1 to 5 Years"
            onChange={(e) => {
              setIsPlaying(false);
              onElapsedDaysChange(scrubToDays(Number(e.target.value)));
            }}
            className="w-full accent-sky-400"
          />
          <span className="font-mono-tabular hidden text-[10px] text-slate-400 sm:inline">
            5 Yrs
          </span>
        </div>
      </div>
    </div>
  );
}
