/**
 * Dynamic Atmospheric Sky Dome
 *
 * Smoothly transitions the sky from each celestial body's surface atmosphere
 * (Earth blue, Mars butterscotch dust, Venus/Titan amber haze, Moon vacuum black)
 * to deep space above the body's Karman line, with sun disc and corona.
 */

import * as THREE from 'three';
import type { CelestialBody } from '../../types/celestial';
import { BODY_VISUAL_THEMES } from '../bodies/CelestialBodyMesh';

export class DynamicSky {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private altitudeUniform = { value: 0 };
  private karmanUniform = { value: 75_000 };
  private zenithUniform = { value: new THREE.Vector3(0.09, 0.34, 0.74) };
  private horizonUniform = { value: new THREE.Vector3(0.62, 0.81, 0.95) };
  private belowUniform = { value: new THREE.Vector3(0.32, 0.50, 0.66) };
  private sunDirUniform = { value: new THREE.Vector3(0.45, 0.72, 0.45).normalize() };

  constructor(radius: number = 300_000, body: CelestialBody = 'earth') {
    const geo = new THREE.SphereGeometry(radius, 40, 28);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uAltitude: this.altitudeUniform,
        uKarmanLine: this.karmanUniform,
        uZenith: this.zenithUniform,
        uHorizon: this.horizonUniform,
        uBelow: this.belowUniform,
        uSunDir: this.sunDirUniform
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAltitude;
        uniform float uKarmanLine;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uBelow;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

        void main() {
          float y = vWorldDir.y;
          float horizonFactor = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);

          vec3 daySky = mix(uZenith, uHorizon, horizonFactor);

          float spaceBlend = uKarmanLine <= 10.0 ? 1.0 : clamp(uAltitude / uKarmanLine, 0.0, 1.0);
          vec3 spaceSky = vec3(0.01, 0.015, 0.03);
          vec3 finalColor = mix(daySky, spaceSky, pow(spaceBlend, 0.65));

          // Sun disc & atmospheric corona
          float sunDot = max(0.0, dot(normalize(vWorldDir), normalize(uSunDir)));
          finalColor += vec3(1.0, 0.96, 0.86) * pow(sunDot, 280.0) * 1.4;
          finalColor += vec3(1.0, 0.88, 0.68) * pow(sunDot, 18.0) * 0.22 * (1.0 - spaceBlend * 0.7);

          // Below horizon blends seamlessly into distant ground/ocean haze
          if (y < 0.0) {
            vec3 belowColor = mix(uBelow, spaceSky, pow(spaceBlend, 0.65));
            finalColor = mix(finalColor, belowColor, clamp(-y * 10.0, 0.0, 1.0));
          }

          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.setBodyTheme(body);
  }

  public setBodyTheme(body: CelestialBody): void {
    const theme = BODY_VISUAL_THEMES[body] || BODY_VISUAL_THEMES.earth;
    this.karmanUniform.value = theme.karmanLine;
    this.zenithUniform.value.set(theme.skyZenith[0], theme.skyZenith[1], theme.skyZenith[2]);
    this.horizonUniform.value.set(theme.skyHorizon[0], theme.skyHorizon[1], theme.skyHorizon[2]);
    this.belowUniform.value.set(theme.skyBelow[0], theme.skyBelow[1], theme.skyBelow[2]);
  }

  public update(altitudeMeters: number, rocketPosition?: THREE.Vector3): void {
    this.altitudeUniform.value = Math.max(0, altitudeMeters);
    if (rocketPosition) {
      this.mesh.position.copy(rocketPosition);
    }
  }
}
