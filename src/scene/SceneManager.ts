/**
 * Three.js Scene Manager
 *
 * Manages the WebGL rendering pipeline, PBR lighting, atmospheric fog,
 * and smooth multi-mode camera system:
 * - 'follow': Delta-locked chase cam with interactive orbit & zoom (never loses fast rockets)
 * - 'orbit': Interactive 360° spherical inspect around rocket
 * - 'launchpad': Ground tracking camera looking up from the pad perimeter
 * - 'free': External camera control
 */

import * as THREE from 'three';
import type { CelestialBody } from '../types/celestial';
import { BODY_VISUAL_THEMES } from './bodies/CelestialBodyMesh';

export type CameraMode = 'follow' | 'orbit' | 'launchpad' | 'free';

export interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export class SceneManager {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public cameraMode: CameraMode = 'follow';

  // Camera targets & spherical orbit parameters (shared by orbit & follow modes)
  public targetPosition: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private prevTargetPosition: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  public followOffset: THREE.Vector3 = new THREE.Vector3(35, 18, 55);
  public orbitRadius: number = 65;
  public targetOrbitRadius: number = 65;
  public orbitTheta: number = 0.65;
  public orbitPhi: number = 1.25;

  // Lighting & Fog
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public ambientLight: THREE.AmbientLight;
  public fog: THREE.FogExp2;
  private baseFogDensity: number = 0.00016;
  private bodyKarmanLine: number = 75_000;
  private baseHemiIntensity: number = 0.9;

  private isDragging: boolean = false;
  private previousMousePosition: { x: number; y: number } = { x: 0, y: 0 };
  private animationFrameId: number | null = null;
  private onRenderCallbacks: Array<(delta: number) => void> = [];

  constructor(options: SceneManagerOptions) {
    const { canvas, width, height } = options;

    // 1. Scene setup with sea-level coastal atmospheric haze
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6ea8d9);
    this.fog = new THREE.FogExp2(0x8bbde6, 0.00018);
    this.scene.fog = this.fog;

    // 2. Camera setup (near: 0.2m, far: 50,000,000m for orbital scale)
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 50_000_000);
    this.camera.position.set(35, 22, 60);

    // 3. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: true
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 4. Sunlight, Sky/Ground Hemisphere & Ambient Fill
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 3.2);
    this.sunLight.position.set(180, 260, 180);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 900;
    this.sunLight.shadow.camera.left = -140;
    this.sunLight.shadow.camera.right = 140;
    this.sunLight.shadow.camera.top = 140;
    this.sunLight.shadow.camera.bottom = -140;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9ad0ff, 0x3b4d36, 0.9);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0x2d354d, 0.35);
    this.scene.add(this.ambientLight);

    this.setupInputHandlers(canvas);
  }

  private setupInputHandlers(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.previousMousePosition = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;

      const deltaX = e.clientX - this.previousMousePosition.x;
      const deltaY = e.clientY - this.previousMousePosition.y;

      this.orbitTheta -= deltaX * 0.007;
      this.orbitPhi = Math.max(0.08, Math.min(Math.PI - 0.08, this.orbitPhi + deltaY * 0.007));

      this.previousMousePosition = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = 1.0 + e.deltaY * 0.0012;
        this.targetOrbitRadius = Math.max(8, Math.min(1200, this.targetOrbitRadius * factor));
      },
      { passive: false }
    );
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setTargetPosition(pos: THREE.Vector3): void {
    this.targetPosition.copy(pos);
  }

  /**
   * Configure fog, hemisphere lighting, and atmosphere scale for the active celestial body.
   */
  public setBodyAtmosphere(body: CelestialBody): void {
    const theme = BODY_VISUAL_THEMES[body] || BODY_VISUAL_THEMES.earth;
    this.fog.color.setHex(theme.fogColor);
    this.baseFogDensity = theme.fogDensity;
    this.fog.density = theme.fogDensity;
    this.bodyKarmanLine = theme.karmanLine;
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.baseHemiIntensity = theme.fogDensity > 0 ? 0.9 : 0.45;
    this.hemiLight.intensity = this.baseHemiIntensity;
    this.scene.background = new THREE.Color(theme.fogColor);
  }

  /**
   * Update atmospheric fog and lighting intensity based on altitude (meters)
   */
  public updateAtmosphere(altitudeMeters: number): void {
    const altRatio = this.bodyKarmanLine <= 10 ? 1 : Math.max(0, Math.min(1, altitudeMeters / (this.bodyKarmanLine * 0.55)));
    this.fog.density = this.baseFogDensity * Math.pow(1 - altRatio, 2.5);
    this.hemiLight.intensity = this.baseHemiIntensity * (1 - altRatio * 0.85);
    this.sunLight.castShadow = altitudeMeters < 1200;
  }

  public updateCamera(delta: number): void {
    // Smooth zoom interpolation
    const zoomLerp = 1 - Math.exp(-10 * Math.min(delta, 0.1));
    this.orbitRadius += (this.targetOrbitRadius - this.orbitRadius) * zoomLerp;

    // Delta-translate camera with target so high-speed rockets never outrun the camera
    const targetDelta = this.targetPosition.clone().sub(this.prevTargetPosition);
    this.prevTargetPosition.copy(this.targetPosition);

    const sinPhi = Math.sin(this.orbitPhi);
    const cosPhi = Math.cos(this.orbitPhi);
    const sinTheta = Math.sin(this.orbitTheta);
    const cosTheta = Math.cos(this.orbitTheta);

    const sphericalOffset = new THREE.Vector3(
      this.orbitRadius * sinPhi * sinTheta,
      this.orbitRadius * cosPhi,
      this.orbitRadius * sinPhi * cosTheta
    );

    switch (this.cameraMode) {
      case 'follow': {
        // Move camera immediately with rocket translation, then smoothly damp relative offset
        this.camera.position.add(targetDelta);
        const desiredPos = this.targetPosition.clone().add(sphericalOffset);
        const damp = 1 - Math.exp(-12 * Math.min(delta, 0.1));
        this.camera.position.lerp(desiredPos, damp);
        this.camera.lookAt(this.targetPosition);
        break;
      }

      case 'orbit': {
        const desiredPos = this.targetPosition.clone().add(sphericalOffset);
        this.camera.position.copy(desiredPos);
        this.camera.lookAt(this.targetPosition);
        break;
      }

      case 'launchpad': {
        // Fixed pad perimeter tracking camera with dynamic zoom as rocket climbs
        const padCamPos = new THREE.Vector3(55, 6, 85);
        this.camera.position.lerp(padCamPos, 0.15);
        this.camera.lookAt(this.targetPosition);
        break;
      }

      case 'free':
        break;
    }
  }

  public onRender(callback: (delta: number) => void): void {
    this.onRenderCallbacks.push(callback);
  }

  public startRenderLoop(): void {
    let lastTime = performance.now();

    const loop = (currentTime: number) => {
      const delta = Math.min(0.1, (currentTime - lastTime) / 1000.0);
      lastTime = currentTime;

      this.updateCamera(delta);

      for (const cb of this.onRenderCallbacks) {
        cb(delta);
      }

      this.renderer.render(this.scene, this.camera);
      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  }

  public stopRenderLoop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    this.stopRenderLoop();
    this.renderer.dispose();
  }
}
