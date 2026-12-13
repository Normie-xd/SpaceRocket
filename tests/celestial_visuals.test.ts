import { describe, it, expect } from 'vitest';
import { CelestialBodyMesh, BODY_VISUAL_THEMES } from '../src/scene/bodies/CelestialBodyMesh';
import { DynamicSky } from '../src/scene/environment/DynamicSky';
import { createLaunchPad } from '../src/scene/environment/LaunchPad';
import type { CelestialBody } from '../src/types/celestial';

describe('Multi-body 3D visuals', () => {
  const bodies: CelestialBody[] = ['earth', 'moon', 'mars', 'venus', 'titan', 'mercury', 'europa', 'jupiter'];

  it('defines visual themes for all selectable celestial bodies', () => {
    for (const body of bodies) {
      const theme = BODY_VISUAL_THEMES[body];
      expect(theme).toBeDefined();
      expect(theme.skyZenith).toHaveLength(3);
      expect(theme.skyHorizon).toHaveLength(3);
      expect(theme.karmanLine).toBeGreaterThan(0);
    }
  });

  it('builds CelestialBodyMesh without DOM errors for Earth, Moon, Mars, and Jupiter', () => {
    const earth = new CelestialBodyMesh({ body: 'earth', radius: 1000 });
    expect(earth.surfaceMesh).toBeDefined();
    expect(earth.atmosphereMesh).not.toBeNull();
    expect(earth.cloudMesh).not.toBeNull();

    const moon = new CelestialBodyMesh({ body: 'moon', radius: 500 });
    expect(moon.surfaceMesh).toBeDefined();
    expect(moon.atmosphereMesh).toBeNull();
    expect(moon.cloudMesh).toBeNull();

    const mars = new CelestialBodyMesh({ body: 'mars', radius: 700 });
    expect(mars.atmosphereMesh).not.toBeNull();

    const jupiter = new CelestialBodyMesh({ body: 'jupiter', radius: 2000 });
    expect(jupiter.cloudMesh).not.toBeNull();
  });

  it('updates DynamicSky theme and LaunchPad across bodies', () => {
    const sky = new DynamicSky(100_000, 'mars');
    expect(sky.mesh).toBeDefined();
    sky.setBodyTheme('moon');
    sky.update(5000);

    const marsPad = createLaunchPad('mars');
    expect(marsPad.children.length).toBeGreaterThan(5);
  });
});
