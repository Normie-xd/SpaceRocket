/**
 * Dynamic Atmospheric Sky Dome
 *
 * Smoothly transitions the sky from bright daytime blue + warm horizon haze at sea level
 * to deep indigo in the stratosphere and pitch-black space above the Karman line,
 * with a realistic sun disc, solar corona, and seamless horizon-to-ocean blend.
 */

import * as THREE from 'three';

export class DynamicSky {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private altitudeUniform = { value: 0 };
  private sunDirUniform = { value: new THREE.Vector3(0.45, 0.72, 0.45).normalize() };

  constructor(radius: number = 300_000) {
    const geo = new THREE.SphereGeometry(radius, 40, 28);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uAltitude: this.altitudeUniform,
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
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

        void main() {
          float y = vWorldDir.y;
          float horizonFactor = pow(1.0 - clamp(y, 0.0, 1.0), 3.2);

          // Sea-level daytime sky colors (Rayleigh blue zenith -> bright coastal horizon)
          vec3 dayZenith = vec3(0.09, 0.34, 0.74);
          vec3 dayHorizon = vec3(0.62, 0.81, 0.95);
          vec3 daySky = mix(dayZenith, dayHorizon, horizonFactor);

          // Stratosphere / Karman line transition (0 km -> 75 km)
          float spaceBlend = clamp(uAltitude / 75000.0, 0.0, 1.0);
          vec3 spaceSky = vec3(0.01, 0.015, 0.03);
          vec3 finalColor = mix(daySky, spaceSky, pow(spaceBlend, 0.65));

          // Sun disc & atmospheric corona
          float sunDot = max(0.0, dot(normalize(vWorldDir), normalize(uSunDir)));
          finalColor += vec3(1.0, 0.96, 0.86) * pow(sunDot, 280.0) * 1.4;
          finalColor += vec3(1.0, 0.88, 0.68) * pow(sunDot, 18.0) * 0.22 * (1.0 - spaceBlend * 0.7);

          // Below horizon blends seamlessly into distant coastal ocean/atmosphere haze
          if (y < 0.0) {
            vec3 dayBelow = vec3(0.32, 0.50, 0.66);
            vec3 belowColor = mix(dayBelow, spaceSky, pow(spaceBlend, 0.65));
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
  }

  public update(altitudeMeters: number, rocketPosition?: THREE.Vector3): void {
    this.altitudeUniform.value = Math.max(0, altitudeMeters);
    if (rocketPosition) {
      this.mesh.position.copy(rocketPosition);
    }
  }
}
