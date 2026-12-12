"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Eye, EyeOff, Pause, Play, RotateCcw } from "lucide-react";
import { useTheme } from "next-themes";
import type { ExposureHorizon, OrganId, OrganImpact } from "@/lib/healthImpact";
import type { ActivityType, MaskType } from "@/lib/schemas";

interface InteractiveBody3DProps {
  pm25UgM3: number;
  effectivePm25: number;
  horizon: ExposureHorizon;
  onHorizonChange: (horizon: ExposureHorizon) => void;
  activity: ActivityType;
  maskType: MaskType;
  organs: OrganImpact[];
  selectedOrgan: OrganId;
  onSelectOrgan: (id: OrganId) => void;
}

type CameraPreset = "front" | "side" | "lungs" | "reset";

const ORGAN_CAMERA_TARGETS: Record<OrganId, { pos: [number, number, number]; target: [number, number, number] }> = {
  brain_focus: { pos: [0.45, 1.35, 1.85], target: [0, 1.05, 0] },
  eyes_sinuses: { pos: [0.25, 1.08, 1.75], target: [0, 0.92, 0.14] },
  upper_airways: { pos: [0.4, 0.75, 1.9], target: [0, 0.56, 0.05] },
  deep_lungs: { pos: [0.35, 0.3, 2.05], target: [0, 0.18, 0.02] },
  heart_bloodstream: { pos: [-0.25, 0.28, 1.85], target: [0.1, 0.16, 0.12] },
};

const PRESET_VIEWS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 0.45, 3.25], target: [0, 0.35, 0] },
  side: { pos: [3.15, 0.48, 0.45], target: [0, 0.35, 0] },
  lungs: { pos: [0.3, 0.28, 1.78], target: [0, 0.18, 0.04] },
  reset: { pos: [0.55, 0.52, 3.2], target: [0, 0.35, 0] },
};

const HORIZON_STEPS: ExposureHorizon[] = ["2h", "24h", "1m", "1y", "5y"];

function horizonToProgress(h: ExposureHorizon): number {
  const idx = HORIZON_STEPS.indexOf(h);
  return idx >= 0 ? idx / (HORIZON_STEPS.length - 1) : 0.75;
}

function progressToHorizon(p: number): ExposureHorizon {
  const idx = Math.min(
    HORIZON_STEPS.length - 1,
    Math.max(0, Math.round(p * (HORIZON_STEPS.length - 1)))
  );
  return HORIZON_STEPS[idx];
}

function formatSimulatedAge(progress: number): string {
  if (progress <= 0.12) return "2 Hours";
  if (progress <= 0.35) return "24 Hours";
  if (progress <= 0.6) return "1 Month";
  if (progress <= 0.85) return "1 Year";
  return "5 Years";
}

function createLungTextures(damage01: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (ctx && bCtx) {
    // Interpolate base tissue: Healthy pink -> Inflamed crimson -> Dark anthracosis
    const d = Math.min(1, Math.max(0, damage01));
    const r = Math.round(d < 0.5 ? 242 - d * 40 : 222 - (d - 0.5) * 260);
    const g = Math.round(d < 0.5 ? 148 - d * 130 : 83 - (d - 0.5) * 110);
    const b = Math.round(d < 0.5 ? 168 - d * 145 : 95 - (d - 0.5) * 120);

    ctx.fillStyle = `rgb(${Math.max(32, r)}, ${Math.max(26, g)}, ${Math.max(30, b)})`;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "rgb(128,128,128)";
    bCtx.fillRect(0, 0, size, size);

    // Delicate vascular / lobular webbing
    ctx.strokeStyle =
      d < 0.4
        ? "rgba(255, 210, 220, 0.35)"
        : "rgba(180, 60, 50, 0.45)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const y = ((i * 37) % size);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + ((i % 3) - 1) * 22, size * 0.7, y - ((i % 2) * 18), size, y + 8);
      ctx.stroke();
    }

    // Anthracosis carbon soot mottling (scales strongly above 0.25)
    const patchCount = Math.round(d * 180);
    for (let i = 0; i < patchCount; i++) {
      // Deterministic pseudo-random pattern so textures stay stable without flicker
      const px = ((i * 73 + 19) % size);
      const py = ((i * 137 + 43) % size);
      const rad = 2 + (i % 7) * (0.6 + d * 1.4);
      const alpha = Math.min(0.82, 0.22 + d * 0.62);
      ctx.fillStyle = `rgba(22, 22, 26, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = `rgba(230, 230, 230, ${0.25 + d * 0.55})`;
      bCtx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.needsUpdate = true;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;
  return { map, bumpMap };
}

function createBrainTexture(damage01: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const d = Math.min(1, Math.max(0, damage01));
    const r = Math.round(234 - d * 20);
    const g = Math.round(182 - d * 75);
    const b = Math.round(176 - d * 80);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = d > 0.5 ? "rgba(120, 35, 35, 0.5)" : "rgba(165, 110, 110, 0.45)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 28; i++) {
      const x = (i * 41) % size;
      const y = (i * 67) % size;
      ctx.beginPath();
      ctx.arc(x, y, 12 + (i % 8), 0, Math.PI * 1.4);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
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
  horizon,
  onHorizonChange,
  activity,
  maskType,
  organs,
  selectedOrgan,
  onSelectOrgan,
}: InteractiveBody3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme !== "light";
  const [webglSupported] = useState<boolean>(() => checkWebGLAvailable());
  const [showGlassBody, setShowGlassBody] = useState<boolean>(true);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [animProgress, setAnimProgress] = useState<number>(() => horizonToProgress(horizon));
  const scrubProgress = isPlaying ? animProgress : horizonToProgress(horizon);

  // Keep latest callbacks/props in refs for the animation loop & raycaster
  const onSelectOrganRef = useRef(onSelectOrgan);
  const onHorizonChangeRef = useRef(onHorizonChange);
  useEffect(() => {
    onSelectOrganRef.current = onSelectOrgan;
    onHorizonChangeRef.current = onHorizonChange;
  }, [onSelectOrgan, onHorizonChange]);

  // Timelapse animation timer
  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setAnimProgress((prev) => {
        const next = prev + dt * 0.095; // ~10.5s full 2h -> 5y sweep
        if (next >= 1) {
          setIsPlaying(false);
          onHorizonChangeRef.current("5y");
          return 1;
        }
        const targetH = progressToHorizon(next);
        onHorizonChangeRef.current(targetH);
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const organScoreMap = useMemo(() => {
    const m = new Map<OrganId, number>();
    for (const o of organs) m.set(o.id, o.score / 100);
    return m;
  }, [organs]);

  const lungDamage01 = organScoreMap.get("deep_lungs") ?? 0.25;
  const lungHealthPct = Math.max(8, Math.round(100 - lungDamage01 * 88));
  const baseBpm =
    activity === "running_cycling" ? 132 : activity === "kids_play" ? 98 : activity === "walking" ? 82 : 68;
  const respirationBpm =
    (activity === "running_cycling" ? 28 : activity === "walking" ? 18 : 14) +
    Math.round(lungDamage01 * 8);
  const heartBpm = baseBpm + Math.round((organScoreMap.get("heart_bloodstream") ?? 0.2) * 18);

  // Refs to imperative Three.js scene objects for live updates
  const sceneHandlesRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    glassGroup: THREE.Group;
    shieldMesh: THREE.Mesh;
    organMaterials: Map<OrganId, THREE.MeshPhysicalMaterial[]>;
    lungMat: THREE.MeshPhysicalMaterial;
    brainMat: THREE.MeshPhysicalMaterial;
    particleGeo: THREE.BufferGeometry;
    particleMat: THREE.PointsMaterial;
    desiredCamPos: THREE.Vector3 | null;
    desiredTarget: THREE.Vector3 | null;
    liveState: {
      lungDamage01: number;
      heartDamage01: number;
      brainDamage01: number;
      airwayDamage01: number;
      sinusDamage01: number;
      selectedOrgan: OrganId;
      isFiltered: boolean;
      pm25UgM3: number;
      heartBpm: number;
      respirationBpm: number;
    };
  } | null>(null);

  // Sync live state into scene handles
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;

    h.liveState = {
      lungDamage01: organScoreMap.get("deep_lungs") ?? 0.2,
      heartDamage01: organScoreMap.get("heart_bloodstream") ?? 0.2,
      brainDamage01: organScoreMap.get("brain_focus") ?? 0.2,
      airwayDamage01: organScoreMap.get("upper_airways") ?? 0.2,
      sinusDamage01: organScoreMap.get("eyes_sinuses") ?? 0.2,
      selectedOrgan,
      isFiltered: maskType === "n95_kn95" || maskType === "indoor_hepa",
      pm25UgM3,
      heartBpm,
      respirationBpm,
    };

    h.glassGroup.visible = showGlassBody;
    h.shieldMesh.visible = h.liveState.isFiltered;

    // Regenerate procedural lung & brain textures on damage change
    const oldLungMap = h.lungMat.map;
    const oldLungBump = h.lungMat.bumpMap;
    const { map: nextLungMap, bumpMap: nextLungBump } = createLungTextures(h.liveState.lungDamage01);
    h.lungMat.map = nextLungMap;
    h.lungMat.bumpMap = nextLungBump;
    h.lungMat.bumpScale = 0.012 + h.liveState.lungDamage01 * 0.035;
    h.lungMat.roughness = 0.38 + h.liveState.lungDamage01 * 0.48;
    h.lungMat.needsUpdate = true;
    oldLungMap?.dispose();
    oldLungBump?.dispose();

    const oldBrainMap = h.brainMat.map;
    const nextBrainMap = createBrainTexture(h.liveState.brainDamage01);
    h.brainMat.map = nextBrainMap;
    h.brainMat.emissive.setHex(h.liveState.brainDamage01 > 0.55 ? 0x991b1b : 0x220808);
    h.brainMat.emissiveIntensity = 0.12 + h.liveState.brainDamage01 * 0.32;
    h.brainMat.needsUpdate = true;
    oldBrainMap?.dispose();
  }, [organScoreMap, selectedOrgan, showGlassBody, maskType, pm25UgM3, heartBpm, respirationBpm]);

  // Smoothly focus camera when selectedOrgan changes from card click
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const preset = ORGAN_CAMERA_TARGETS[selectedOrgan];
    h.desiredTarget = new THREE.Vector3(...preset.target);
    // Keep user's approximate orbit distance, only shift target gently
    if (h.camera.position.distanceTo(h.controls.target) > 4.2) {
      h.desiredCamPos = new THREE.Vector3(...preset.pos);
    }
  }, [selectedOrgan]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const cfg = PRESET_VIEWS[preset];
    h.desiredCamPos = new THREE.Vector3(...cfg.pos);
    h.desiredTarget = new THREE.Vector3(...cfg.target);
  };

  // Initialize Three.js WebGL Scene
  useEffect(() => {
    if (!webglSupported) return;
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e1116);
    scene.fog = new THREE.FogExp2(0x0e1116, 0.065);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 30);
    camera.position.set(0.55, 0.52, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.35, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.35;
    controls.maxDistance = 5.4;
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

    // Studio Medical Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1f2, 2.1);
    keyLight.position.set(2.8, 3.6, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-3.0, 1.5, -2.5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xfda4af, 0.75, 8);
    fillLight.position.set(0, -0.5, 2.2);
    scene.add(fillLight);

    // Subtle studio floor ring
    const ringGeo = new THREE.RingGeometry(0.68, 0.71, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.62;
    scene.add(floorRing);

    // 1. Translucent Glass Body Shell
    const glassGroup = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.15,
      roughness: 0.15,
      metalness: 0.05,
      transmission: 0.4,
      clearcoat: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Sculpted Lathe Torso profile
    const torsoPoints = [
      new THREE.Vector2(0.01, -0.55),
      new THREE.Vector2(0.34, -0.52),
      new THREE.Vector2(0.32, -0.15),
      new THREE.Vector2(0.41, 0.25),
      new THREE.Vector2(0.49, 0.52),
      new THREE.Vector2(0.18, 0.62),
      new THREE.Vector2(0.13, 0.78),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, 40);
    const torsoMesh = new THREE.Mesh(torsoGeo, glassMat);
    torsoMesh.scale.set(1.0, 1.0, 0.66);
    glassGroup.add(torsoMesh);

    // Sculpted Head & Cranium
    const headGeo = new THREE.SphereGeometry(0.24, 32, 32);
    const headMesh = new THREE.Mesh(headGeo, glassMat);
    headMesh.position.set(0, 1.02, 0.02);
    headMesh.scale.set(0.86, 1.08, 0.94);
    glassGroup.add(headMesh);

    // Subtle translucent ribcage arcs
    const ribMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.14,
    });
    for (let r = 0; r < 5; r++) {
      const y = 0.44 - r * 0.1;
      const rad = 0.34 - Math.abs(r - 2) * 0.025;
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-rad * 0.75, y, -0.08),
        new THREE.Vector3(-rad, y - 0.02, 0.06),
        new THREE.Vector3(0, y - 0.04, 0.22),
        new THREE.Vector3(rad, y - 0.02, 0.06),
        new THREE.Vector3(rad * 0.75, y, -0.08),
      ]);
      const ribGeo = new THREE.TubeGeometry(ribCurve, 24, 0.011, 8, false);
      glassGroup.add(new THREE.Mesh(ribGeo, ribMat));
    }
    scene.add(glassGroup);

    const organMaterials = new Map<OrganId, THREE.MeshPhysicalMaterial[]>();
    const registerOrganMat = (id: OrganId, mat: THREE.MeshPhysicalMaterial) => {
      const list = organMaterials.get(id) ?? [];
      list.push(mat);
      organMaterials.set(id, list);
    };
    const tagOrgan = (obj: THREE.Object3D, id: OrganId) => {
      obj.traverse((child) => {
        child.userData.organId = id;
      });
    };

    // 2. Brain & Sinuses
    const brainTex = createBrainTexture(lungDamage01);
    const brainMat = new THREE.MeshPhysicalMaterial({
      map: brainTex,
      roughness: 0.45,
      clearcoat: 0.4,
      emissive: new THREE.Color(0x220808),
      emissiveIntensity: 0.15,
    });
    registerOrganMat("brain_focus", brainMat);

    const brainGroup = new THREE.Group();
    const hemiGeo = new THREE.SphereGeometry(0.115, 28, 24);
    const leftBrain = new THREE.Mesh(hemiGeo, brainMat);
    leftBrain.position.set(-0.075, 1.07, 0.01);
    leftBrain.scale.set(0.82, 0.95, 1.25);
    const rightBrain = new THREE.Mesh(hemiGeo, brainMat);
    rightBrain.position.set(0.075, 1.07, 0.01);
    rightBrain.scale.set(0.82, 0.95, 1.25);
    brainGroup.add(leftBrain, rightBrain);
    tagOrgan(brainGroup, "brain_focus");
    scene.add(brainGroup);

    // Eyes & Sinuses
    const sinusMat = new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      roughness: 0.3,
      emissive: new THREE.Color(0x4c0519),
      emissiveIntensity: 0.2,
    });
    registerOrganMat("eyes_sinuses", sinusMat);
    const sinusGroup = new THREE.Group();
    const eyeGeo = new THREE.SphereGeometry(0.036, 16, 16);
    const leftEye = new THREE.Mesh(eyeGeo, sinusMat);
    leftEye.position.set(-0.072, 0.96, 0.16);
    const rightEye = new THREE.Mesh(eyeGeo, sinusMat);
    rightEye.position.set(0.072, 0.96, 0.16);
    const nasalGeo = new THREE.CapsuleGeometry(0.025, 0.07, 8, 12);
    const nasalBridge = new THREE.Mesh(nasalGeo, sinusMat);
    nasalBridge.position.set(0, 0.9, 0.15);
    sinusGroup.add(leftEye, rightEye, nasalBridge);
    tagOrgan(sinusGroup, "eyes_sinuses");
    scene.add(sinusGroup);

    // 3. Upper Airways (Trachea + Cartilage Rings + Main Bronchi)
    const airwayMat = new THREE.MeshPhysicalMaterial({
      color: 0xfda4af,
      roughness: 0.35,
      emissive: new THREE.Color(0x3f0e16),
      emissiveIntensity: 0.15,
    });
    registerOrganMat("upper_airways", airwayMat);
    const airwayGroup = new THREE.Group();

    const tracheaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.87, 0.12),
      new THREE.Vector3(0, 0.72, 0.04),
      new THREE.Vector3(0, 0.45, 0.02),
    ]);
    const tracheaMesh = new THREE.Mesh(new THREE.TubeGeometry(tracheaCurve, 20, 0.032, 14, false), airwayMat);
    airwayGroup.add(tracheaMesh);

    const ringTorusGeo = new THREE.TorusGeometry(0.036, 0.006, 8, 18);
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(ringTorusGeo, airwayMat);
      ring.position.set(0, 0.47 + i * 0.036, 0.025);
      ring.rotation.x = Math.PI / 2;
      airwayGroup.add(ring);
    }

    const leftBronchusCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, 0.02),
      new THREE.Vector3(-0.11, 0.37, 0.02),
      new THREE.Vector3(-0.19, 0.28, 0.01),
    ]);
    const rightBronchusCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, 0.02),
      new THREE.Vector3(0.11, 0.37, 0.02),
      new THREE.Vector3(0.19, 0.28, 0.01),
    ]);
    airwayGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(leftBronchusCurve, 14, 0.021, 10, false), airwayMat),
      new THREE.Mesh(new THREE.TubeGeometry(rightBronchusCurve, 14, 0.021, 10, false), airwayMat)
    );
    tagOrgan(airwayGroup, "upper_airways");
    scene.add(airwayGroup);

    // 4. Deep Lungs (Anatomically Asymmetric Sculpted Lobes + Procedural Texture)
    const { map: initialLungMap, bumpMap: initialLungBump } = createLungTextures(lungDamage01);
    const lungMat = new THREE.MeshPhysicalMaterial({
      map: initialLungMap,
      bumpMap: initialLungBump,
      bumpScale: 0.018,
      roughness: 0.45,
      clearcoat: 0.35,
      emissive: new THREE.Color(0x28060a),
      emissiveIntensity: 0.14,
    });
    registerOrganMat("deep_lungs", lungMat);

    const lungsGroup = new THREE.Group();
    const createSculptedLung = (isLeft: boolean): THREE.Mesh => {
      const geo = new THREE.SphereGeometry(0.19, 36, 32);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);

        // Taper top apex, widen base, flatten medial side
        const yNorm = (y + 0.19) / 0.38; // 0 bottom -> 1 top
        const taper = 1.25 - yNorm * 0.55;
        x *= taper * (isLeft ? 0.88 : 0.96);
        y *= 1.48;
        z *= 0.82 * (1.15 - yNorm * 0.3);

        // Carve cardiac notch on the medial lower-left lung (viewer's right side +x)
        if (isLeft && x < -0.01 && y < 0.04) {
          x += 0.045 * Math.max(0, 1 - Math.abs(y + 0.06) * 5);
        }
        // Subtle oblique fissure indentation
        const fissure = Math.exp(-Math.pow((y - x * 0.45) * 14, 2)) * 0.014;
        z -= fissure;

        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, lungMat);
      mesh.position.set(isLeft ? 0.18 : -0.18, 0.21, 0.01);
      return mesh;
    };

    const rightLungMesh = createSculptedLung(false); // Anatomical right (viewer left -x)
    const leftLungMesh = createSculptedLung(true); // Anatomical left (viewer right +x, cardiac notch)
    lungsGroup.add(rightLungMesh, leftLungMesh);
    tagOrgan(lungsGroup, "deep_lungs");
    scene.add(lungsGroup);

    // 5. Heart & Aortic Arch (nestled in left cardiac notch)
    const heartMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.28,
      clearcoat: 0.65,
      emissive: new THREE.Color(0x7f1d1d),
      emissiveIntensity: 0.25,
    });
    registerOrganMat("heart_bloodstream", heartMat);
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0.08, 0.16, 0.1);
    heartGroup.rotation.z = -0.32;

    const heartGeo = new THREE.SphereGeometry(0.095, 24, 24);
    const hPos = heartGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const x = hPos.getX(i);
      const y = hPos.getY(i);
      const z = hPos.getZ(i);
      const apexScale = y < 0 ? 1 + y * 2.8 : 1;
      hPos.setXYZ(i, x * 0.92 * apexScale, y * 1.22, z * 0.88 * apexScale);
    }
    heartGeo.computeVertexNormals();
    const heartMesh = new THREE.Mesh(heartGeo, heartMat);
    heartGroup.add(heartMesh);

    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0.02, 0.18, -0.01),
      new THREE.Vector3(-0.04, 0.21, -0.04),
      new THREE.Vector3(-0.05, 0.02, -0.06),
    ]);
    const aortaMesh = new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 18, 0.02, 10, false), heartMat);
    heartGroup.add(aortaMesh);
    tagOrgan(heartGroup, "heart_bloodstream");
    scene.add(heartGroup);

    // 6. N95 / HEPA Filtration Shield at Airway Entrance
    const shieldGeo = new THREE.SphereGeometry(0.15, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.36,
      roughness: 0.1,
      emissive: new THREE.Color(0x0f766e),
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.set(0, 0.87, 0.16);
    shieldMesh.rotation.x = Math.PI * 0.42;
    shieldMesh.visible = maskType === "n95_kn95" || maskType === "indoor_hepa";
    scene.add(shieldMesh);

    // 7. Live Inhaled PM2.5 Particle Stream (THREE.Points)
    const particleCount = 120;
    const positions = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      phases[i] = i / particleCount;
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0.9;
      positions[i * 3 + 2] = 0.3;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xf59e0b,
      size: 0.026,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    sceneHandlesRef.current = {
      camera,
      controls,
      glassGroup,
      shieldMesh,
      organMaterials,
      lungMat,
      brainMat,
      particleGeo,
      particleMat,
      desiredCamPos: null,
      desiredTarget: null,
      liveState: {
        lungDamage01: organScoreMap.get("deep_lungs") ?? 0.2,
        heartDamage01: organScoreMap.get("heart_bloodstream") ?? 0.2,
        brainDamage01: organScoreMap.get("brain_focus") ?? 0.2,
        airwayDamage01: organScoreMap.get("upper_airways") ?? 0.2,
        sinusDamage01: organScoreMap.get("eyes_sinuses") ?? 0.2,
        selectedOrgan,
        isFiltered: maskType === "n95_kn95" || maskType === "indoor_hepa",
        pm25UgM3,
        heartBpm,
        respirationBpm,
      },
    };

    // Raycasting for direct 3D organ selection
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
      const hits = raycaster.intersectObjects(
        [brainGroup, sinusGroup, airwayGroup, lungsGroup, heartGroup],
        true
      );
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

    // ResizeObserver for crisp 375px - 1440px responsiveness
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

    // Render Loop
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const handle = sceneHandlesRef.current;
      if (!handle) return;
      const st = handle.liveState;

      // Smooth camera transition if preset or organ target is active
      if (handle.desiredTarget) {
        controls.target.lerp(handle.desiredTarget, 0.08);
        if (controls.target.distanceTo(handle.desiredTarget) < 0.01) {
          handle.desiredTarget = null;
        }
      }
      if (handle.desiredCamPos) {
        camera.position.lerp(handle.desiredCamPos, 0.08);
        if (camera.position.distanceTo(handle.desiredCamPos) < 0.02) {
          handle.desiredCamPos = null;
        }
      }

      // Breathing expansion (amplitude reduced & rate faster as lung damage rises)
      const breathFreq = (st.respirationBpm / 60) * Math.PI * 2;
      const breathAmp = 0.045 - st.lungDamage01 * 0.022;
      const breathScale = 1 + Math.sin(elapsed * breathFreq) * breathAmp;
      lungsGroup.scale.set(breathScale, 1 + (breathScale - 1) * 0.65, breathScale);

      // Heartbeat pulse
      const beatPhase = (elapsed * (st.heartBpm / 60)) % 1;
      const beatPulse =
        beatPhase < 0.18
          ? Math.sin((beatPhase / 0.18) * Math.PI) * 0.09
          : beatPhase < 0.34
            ? Math.sin(((beatPhase - 0.18) / 0.16) * Math.PI) * 0.045
            : 0;
      heartGroup.scale.setScalar(1 + beatPulse);
      heartMat.emissiveIntensity = 0.22 + beatPulse * 3.2 + st.heartDamage01 * 0.35;

      // Highlight selected organ with crisp rim glow
      organMaterials.forEach((mats, id) => {
        const isSel = id === st.selectedOrgan;
        for (const m of mats) {
          if (id !== "heart_bloodstream" && id !== "brain_focus") {
            m.emissiveIntensity = isSel ? 0.45 : 0.14;
          }
        }
      });

      // Animate inhaled PM2.5 particles (nose -> trachea -> lungs; 90% blocked if N95/HEPA)
      const posAttr = particleGeo.getAttribute("position") as THREE.BufferAttribute;
      const activeRatio = Math.min(1, Math.max(0.12, st.pm25UgM3 / 120));
      const allowedFraction = st.isFiltered ? activeRatio * 0.12 : activeRatio;

      for (let i = 0; i < particleCount; i++) {
        const normIdx = i / particleCount;
        if (normIdx > allowedFraction) {
          posAttr.setXYZ(i, 0, -10, 0);
          continue;
        }
        const t = (phases[i] + elapsed * 0.28) % 1;
        let x = 0;
        let y = 0;
        let z = 0;
        if (t < 0.3) {
          // Entering nose/mouth
          const k = t / 0.3;
          x = Math.sin(i * 1.7 + elapsed) * 0.04 * (1 - k);
          y = 0.94 - k * 0.08;
          z = 0.42 - k * 0.3;
        } else if (t < 0.65) {
          // Spiraling down trachea
          const k = (t - 0.3) / 0.35;
          x = Math.sin(k * 9 + i) * 0.015;
          y = 0.86 - k * 0.42;
          z = 0.12 - k * 0.1;
        } else {
          // Branching into left/right lungs
          const k = (t - 0.65) / 0.35;
          const side = i % 2 === 0 ? 1 : -1;
          x = side * (0.04 + k * 0.18 + Math.sin(i) * 0.05);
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
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat) {
              if ("map" in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
              if ("bumpMap" in mat && mat.bumpMap instanceof THREE.Texture) mat.bumpMap.dispose();
              mat.dispose();
            }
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
      <div className="flex h-[420px] w-full flex-col items-center justify-center rounded-2xl border border-[#E4E4E0] bg-[#0E1116] p-6 text-center text-slate-200">
        <p className="text-sm font-bold">3D Anatomical Telemetry (WebGL Unavailable)</p>
        <p className="mt-2 max-w-sm text-xs text-slate-400">
          Your browser context does not expose WebGL. Lung Health Index: {lungHealthPct}% ·
          Effective PM2.5: {effectivePm25} µg/m³.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-[460px] w-full flex-col overflow-hidden rounded-2xl border bg-[#0E1116] text-slate-100 sm:h-[500px] ${
        isDarkTheme ? "border-[#212936]" : "border-[#E4E4E0] shadow-sm"
      }`}
    >
      {/* WebGL Canvas Container */}
      <div ref={mountRef} className="relative min-h-0 flex-1 w-full cursor-grab active:cursor-grabbing">
        {/* Top-Left Telemetry HUD */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-white/10 bg-[#0E1116]/85 px-3 py-2 backdrop-blur-xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Simulated Exposure
          </p>
          <p className="font-mono-tabular text-xs font-bold text-white">
            {formatSimulatedAge(scrubProgress)} &middot; {effectivePm25} µg/m³ eff.
          </p>
        </div>

        {/* Top-Right View Controls & Orbit Hint */}
        <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap justify-end gap-1">
            {(
              [
                { id: "front", label: "Front" },
                { id: "side", label: "Side" },
                { id: "lungs", label: "Lungs" },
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

        {/* Bottom-Left Live Vitals HUD */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex gap-3 rounded-lg border border-white/10 bg-[#0E1116]/85 px-3 py-2 backdrop-blur-xs">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Lung Health</p>
            <p className="font-mono-tabular text-xs font-bold text-emerald-400">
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

        {/* Bottom-Right Tissue Legend */}
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden items-center gap-2 rounded-lg border border-white/10 bg-[#0E1116]/85 px-2.5 py-1.5 text-[10px] text-slate-300 sm:flex">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#f497a9]" /> Healthy Pink
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#dc2626]" /> Inflamed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#27272a] ring-1 ring-white/30" /> Anthracosis
          </span>
        </div>
      </div>

      {/* Bottom Time-Lapse Player Bar */}
      <div className="flex items-center gap-3 border-t border-white/10 bg-[#131720] px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            if (!isPlaying && scrubProgress >= 0.99) {
              setAnimProgress(0);
              onHorizonChange("2h");
            } else if (!isPlaying) {
              setAnimProgress(scrubProgress);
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
            value={scrubProgress}
            aria-label="Scrub exposure progression from Day 1 to 5 Years"
            onChange={(e) => {
              setIsPlaying(false);
              const val = Number(e.target.value);
              setAnimProgress(val);
              onHorizonChange(progressToHorizon(val));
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
