/**
 * Procedural Multi-Body Planetary Mesh Generator
 *
 * Generates distinct 3D planetary surfaces, cloud layers, and atmospheric limb glows
 * for all supported SpaceRocket launch & target bodies:
 * Earth, Moon, Mars, Venus, Titan, Mercury, Europa, Jupiter.
 */

import * as THREE from 'three';
import type { CelestialBody } from '../../types/celestial';

export interface BodyVisualTheme {
  baseColor: number;
  secondaryColor: number;
  accentColor: number;
  atmosphereColor: [number, number, number] | null;
  atmosphereOpacity: number;
  hasClouds: boolean;
  cloudColor: string;
  cloudOpacity: number;
  roughness: number;
  skyZenith: [number, number, number];
  skyHorizon: [number, number, number];
  skyBelow: [number, number, number];
  fogColor: number;
  fogDensity: number;
  terrainColor: number;
  shoreColor: number;
  hasOcean: boolean;
  oceanColor: number;
  hemiSky: number;
  hemiGround: number;
  karmanLine: number;
}

export const BODY_VISUAL_THEMES: Record<CelestialBody, BodyVisualTheme> = {
  earth: {
    baseColor: 0x0d3b66,
    secondaryColor: 0x2d5a27,
    accentColor: 0xc2a649,
    atmosphereColor: [0.22, 0.62, 1.0],
    atmosphereOpacity: 0.85,
    hasClouds: true,
    cloudColor: 'rgba(255, 255, 255, 0.38)',
    cloudOpacity: 0.65,
    roughness: 0.72,
    skyZenith: [0.09, 0.34, 0.74],
    skyHorizon: [0.62, 0.81, 0.95],
    skyBelow: [0.32, 0.50, 0.66],
    fogColor: 0x8bbde6,
    fogDensity: 0.00016,
    terrainColor: 0x3b4f34,
    shoreColor: 0xc2b280,
    hasOcean: true,
    oceanColor: 0x164a70,
    hemiSky: 0x9ad0ff,
    hemiGround: 0x3b4d36,
    karmanLine: 75_000
  },
  moon: {
    baseColor: 0x7c7e82,
    secondaryColor: 0x56585c,
    accentColor: 0xa2a4a8,
    atmosphereColor: null,
    atmosphereOpacity: 0,
    hasClouds: false,
    cloudColor: 'rgba(0,0,0,0)',
    cloudOpacity: 0,
    roughness: 0.95,
    skyZenith: [0.01, 0.012, 0.02],
    skyHorizon: [0.015, 0.018, 0.028],
    skyBelow: [0.18, 0.18, 0.20],
    fogColor: 0x101218,
    fogDensity: 0.0,
    terrainColor: 0x6e7075,
    shoreColor: 0x595b60,
    hasOcean: false,
    oceanColor: 0x45474b,
    hemiSky: 0x606570,
    hemiGround: 0x2a2b2e,
    karmanLine: 1
  },
  mars: {
    baseColor: 0xb6522e,
    secondaryColor: 0x7a3118,
    accentColor: 0xd88c5c,
    atmosphereColor: [0.86, 0.48, 0.28],
    atmosphereOpacity: 0.42,
    hasClouds: false,
    cloudColor: 'rgba(220, 160, 120, 0.15)',
    cloudOpacity: 0.2,
    roughness: 0.9,
    skyZenith: [0.22, 0.10, 0.08],
    skyHorizon: [0.76, 0.46, 0.30],
    skyBelow: [0.42, 0.22, 0.14],
    fogColor: 0xc0764e,
    fogDensity: 0.00012,
    terrainColor: 0x9c4d2e,
    shoreColor: 0x7e3b22,
    hasOcean: false,
    oceanColor: 0x68301c,
    hemiSky: 0xd98f66,
    hemiGround: 0x5a2a19,
    karmanLine: 60_000
  },
  venus: {
    baseColor: 0xc99c4e,
    secondaryColor: 0x8f6428,
    accentColor: 0xe8cc84,
    atmosphereColor: [0.95, 0.78, 0.42],
    atmosphereOpacity: 0.9,
    hasClouds: true,
    cloudColor: 'rgba(245, 215, 140, 0.45)',
    cloudOpacity: 0.85,
    roughness: 0.75,
    skyZenith: [0.58, 0.40, 0.14],
    skyHorizon: [0.90, 0.70, 0.34],
    skyBelow: [0.55, 0.38, 0.16],
    fogColor: 0xd8a856,
    fogDensity: 0.00032,
    terrainColor: 0x7c5526,
    shoreColor: 0x61411b,
    hasOcean: false,
    oceanColor: 0x4d3214,
    hemiSky: 0xf2c97a,
    hemiGround: 0x4a3114,
    karmanLine: 110_000
  },
  titan: {
    baseColor: 0xc9882f,
    secondaryColor: 0x7d4c17,
    accentColor: 0xe2b163,
    atmosphereColor: [0.92, 0.62, 0.24],
    atmosphereOpacity: 0.9,
    hasClouds: true,
    cloudColor: 'rgba(235, 165, 75, 0.42)',
    cloudOpacity: 0.8,
    roughness: 0.85,
    skyZenith: [0.46, 0.28, 0.08],
    skyHorizon: [0.82, 0.56, 0.22],
    skyBelow: [0.40, 0.26, 0.10],
    fogColor: 0xc98836,
    fogDensity: 0.00028,
    terrainColor: 0x694218,
    shoreColor: 0x4c2f10,
    hasOcean: true,
    oceanColor: 0x26201a,
    hemiSky: 0xe09f4c,
    hemiGround: 0x3b260f,
    karmanLine: 120_000
  },
  mercury: {
    baseColor: 0x6e6a66,
    secondaryColor: 0x4c4946,
    accentColor: 0x99938c,
    atmosphereColor: null,
    atmosphereOpacity: 0,
    hasClouds: false,
    cloudColor: 'rgba(0,0,0,0)',
    cloudOpacity: 0,
    roughness: 0.95,
    skyZenith: [0.01, 0.012, 0.02],
    skyHorizon: [0.02, 0.022, 0.03],
    skyBelow: [0.22, 0.21, 0.19],
    fogColor: 0x101014,
    fogDensity: 0.0,
    terrainColor: 0x66625e,
    shoreColor: 0x524f4b,
    hasOcean: false,
    oceanColor: 0x403e3b,
    hemiSky: 0x706c68,
    hemiGround: 0x2a2826,
    karmanLine: 1
  },
  europa: {
    baseColor: 0xd8dce0,
    secondaryColor: 0x9aaec2,
    accentColor: 0x9b6e52,
    atmosphereColor: [0.7, 0.85, 1.0],
    atmosphereOpacity: 0.22,
    hasClouds: false,
    cloudColor: 'rgba(0,0,0,0)',
    cloudOpacity: 0,
    roughness: 0.35,
    skyZenith: [0.01, 0.015, 0.03],
    skyHorizon: [0.03, 0.04, 0.07],
    skyBelow: [0.35, 0.42, 0.50],
    fogColor: 0x182030,
    fogDensity: 0.0,
    terrainColor: 0xc2cbd4,
    shoreColor: 0x9aa9b8,
    hasOcean: false,
    oceanColor: 0x7e94a8,
    hemiSky: 0x90a8c8,
    hemiGround: 0x5c6875,
    karmanLine: 1
  },
  jupiter: {
    baseColor: 0xc89b6e,
    secondaryColor: 0x9b6844,
    accentColor: 0xe6d4be,
    atmosphereColor: [0.85, 0.68, 0.5],
    atmosphereOpacity: 0.72,
    hasClouds: true,
    cloudColor: 'rgba(235, 200, 165, 0.35)',
    cloudOpacity: 0.7,
    roughness: 0.7,
    skyZenith: [0.28, 0.18, 0.12],
    skyHorizon: [0.72, 0.54, 0.36],
    skyBelow: [0.42, 0.30, 0.20],
    fogColor: 0xb88960,
    fogDensity: 0.0002,
    terrainColor: 0x9e714c,
    shoreColor: 0x805a3a,
    hasOcean: false,
    oceanColor: 0x6b4a30,
    hemiSky: 0xdcb48c,
    hemiGround: 0x523926,
    karmanLine: 150_000
  },
  ganymede: {
    baseColor: 0x7d766e,
    secondaryColor: 0x56514b,
    accentColor: 0xa49e96,
    atmosphereColor: null,
    atmosphereOpacity: 0,
    hasClouds: false,
    cloudColor: 'rgba(0,0,0,0)',
    cloudOpacity: 0,
    roughness: 0.9,
    skyZenith: [0.01, 0.012, 0.02],
    skyHorizon: [0.02, 0.022, 0.03],
    skyBelow: [0.2, 0.19, 0.18],
    fogColor: 0x101014,
    fogDensity: 0.0,
    terrainColor: 0x746d66,
    shoreColor: 0x5b554f,
    hasOcean: false,
    oceanColor: 0x47423d,
    hemiSky: 0x706c66,
    hemiGround: 0x2c2a27,
    karmanLine: 1
  },
  enceladus: {
    baseColor: 0xe6edf4,
    secondaryColor: 0xb8cadb,
    accentColor: 0x8eb3d4,
    atmosphereColor: [0.75, 0.88, 1.0],
    atmosphereOpacity: 0.2,
    hasClouds: false,
    cloudColor: 'rgba(0,0,0,0)',
    cloudOpacity: 0,
    roughness: 0.3,
    skyZenith: [0.01, 0.015, 0.03],
    skyHorizon: [0.025, 0.035, 0.06],
    skyBelow: [0.42, 0.48, 0.56],
    fogColor: 0x161f2c,
    fogDensity: 0.0,
    terrainColor: 0xd5dfe8,
    shoreColor: 0xb2c3d2,
    hasOcean: false,
    oceanColor: 0x91a9bf,
    hemiSky: 0xa0b8d4,
    hemiGround: 0x627180,
    karmanLine: 1
  }
};

export interface CelestialBodyMeshOptions {
  body: CelestialBody;
  radius: number;
}

function hexToCss(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0');
}

export class CelestialBodyMesh {
  public body: CelestialBody;
  public group: THREE.Group;
  public surfaceMesh: THREE.Mesh;
  public cloudMesh: THREE.Mesh | null = null;
  public atmosphereMesh: THREE.Mesh | null = null;
  public radius: number;

  constructor(options: CelestialBodyMeshOptions) {
    this.body = options.body;
    this.radius = options.radius;
    this.group = new THREE.Group();

    const theme = BODY_VISUAL_THEMES[this.body] || BODY_VISUAL_THEMES.earth;

    const surfaceGeo = new THREE.SphereGeometry(this.radius, 64, 48);
    const surfaceMat = this.createSurfaceMaterial(theme);
    this.surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    this.surfaceMesh.receiveShadow = true;
    this.group.add(this.surfaceMesh);

    if (theme.hasClouds) {
      const cloudGeo = new THREE.SphereGeometry(this.radius * 1.003, 48, 36);
      const cloudMat = this.createCloudMaterial(theme);
      this.cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      this.group.add(this.cloudMesh);
    }

    if (theme.atmosphereColor && theme.atmosphereOpacity > 0) {
      const atmoGeo = new THREE.SphereGeometry(this.radius * 1.018, 48, 36);
      const atmoMat = this.createAtmosphereMaterial(theme.atmosphereColor, theme.atmosphereOpacity);
      this.atmosphereMesh = new THREE.Mesh(atmoGeo, atmoMat);
      this.group.add(this.atmosphereMesh);
    }
  }

  private createSurfaceMaterial(theme: BodyVisualTheme): THREE.Material {
    if (typeof document === 'undefined') {
      return new THREE.MeshStandardMaterial({
        color: theme.baseColor,
        roughness: theme.roughness,
        metalness: 0.08
      });
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = hexToCss(theme.baseColor);
    ctx.fillRect(0, 0, 1024, 512);

    if (this.body === 'earth') {
      ctx.fillStyle = hexToCss(theme.secondaryColor);
      ctx.beginPath(); ctx.ellipse(250, 160, 125, 82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(320, 340, 72, 112, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(600, 180, 165, 92, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hexToCss(theme.accentColor);
      ctx.beginPath(); ctx.ellipse(550, 260, 92, 80, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hexToCss(theme.secondaryColor);
      ctx.beginPath(); ctx.ellipse(580, 360, 52, 82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8f4f8';
      ctx.fillRect(0, 0, 1024, 28);
      ctx.fillRect(0, 484, 1024, 28);
    } else if (this.body === 'jupiter') {
      const bands = ['#c89b6e', '#e6d4be', '#9b6844', '#d4b08a', '#8c5432', '#e0cbb2'];
      for (let y = 0; y < 512; y += 22) {
        ctx.fillStyle = bands[(y / 22) % bands.length | 0];
        ctx.fillRect(0, y, 1024, 24);
      }
      ctx.fillStyle = '#b44f32';
      ctx.beginPath(); ctx.ellipse(640, 310, 62, 34, 0, 0, Math.PI * 2); ctx.fill();
    } else if (this.body === 'europa' || this.body === 'enceladus') {
      ctx.strokeStyle = hexToCss(theme.accentColor);
      ctx.lineWidth = 2;
      for (let i = 0; i < 45; i++) {
        ctx.beginPath();
        ctx.moveTo(Math.random() * 1024, Math.random() * 512);
        ctx.lineTo(Math.random() * 1024, Math.random() * 512);
        ctx.stroke();
      }
    } else {
      // Craters & surface albedo variation for Moon, Mars, Mercury, Titan, Venus
      for (let i = 0; i < 120; i++) {
        const cx = Math.random() * 1024;
        const cy = Math.random() * 512;
        const rx = 8 + Math.random() * 48;
        const ry = rx * (0.65 + Math.random() * 0.35);
        ctx.fillStyle = i % 2 === 0 ? hexToCss(theme.secondaryColor) : hexToCss(theme.accentColor);
        ctx.globalAlpha = 0.28 + Math.random() * 0.25;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;
      if (this.body === 'mars') {
        ctx.fillStyle = '#f2ede9';
        ctx.fillRect(0, 0, 1024, 18);
        ctx.fillRect(0, 494, 1024, 18);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    return new THREE.MeshStandardMaterial({
      map: texture,
      roughness: theme.roughness,
      metalness: 0.06
    });
  }

  private createCloudMaterial(theme: BodyVisualTheme): THREE.Material {
    if (typeof document === 'undefined') {
      return new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: theme.cloudOpacity
      });
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = theme.cloudColor;

    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * 512,
        24 + Math.random() * 208,
        28 + Math.random() * 68,
        8 + Math.random() * 24,
        Math.random() * 0.4,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      opacity: theme.cloudOpacity,
      depthWrite: false
    });
  }

  private createAtmosphereMaterial(rgb: [number, number, number], maxOpacity: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Vector3(rgb[0], rgb[1], rgb[2]) },
        uMaxOpacity: { value: maxOpacity }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uMaxOpacity;
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vec3 viewDir = normalize(-vPosition);
          float rim = 1.0 - max(0.0, dot(vNormal, viewDir));
          float intensity = pow(rim, 3.2);
          gl_FragColor = vec4(uColor, intensity * uMaxOpacity);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    });
  }

  public update(delta: number): void {
    if (this.cloudMesh) {
      this.cloudMesh.rotation.y += delta * 0.0012;
    }
  }
}
