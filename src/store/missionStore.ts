import { create } from 'zustand'
import type { CelestialBody, LaunchSite, MissionParameters } from '../types/celestial'
import type { FlightProgram } from '../types/simulation'

export const DEFAULT_FLIGHT_PROGRAMS: FlightProgram[] = [
  {
    name: 'LEO Gravity Turn (Standard)',
    mode: 'auto_gravity_turn',
    pitchProgram: [
      { id: 'wp-1', triggerType: 'altitude', triggerValue: 0, targetPitchDeg: 0 },
      { id: 'wp-2', triggerType: 'altitude', triggerValue: 1000, targetPitchDeg: 2 },
      { id: 'wp-3', triggerType: 'altitude', triggerValue: 12000, targetPitchDeg: 35 },
      { id: 'wp-4', triggerType: 'altitude', triggerValue: 35000, targetPitchDeg: 65 },
      { id: 'wp-5', triggerType: 'altitude', triggerValue: 70000, targetPitchDeg: 85 }
    ],
    burnSequence: [
      { id: 'bs-1', name: 'Liftoff Full Thrust', triggerType: 'time', triggerValue: 0, action: 'throttle', throttle: 1.0 }
    ]
  },
  {
    name: 'Max-Q Throttle Bucket + Orbital',
    mode: 'custom_program',
    pitchProgram: [
      { id: 'wp-1', triggerType: 'time', triggerValue: 0, targetPitchDeg: 0 },
      { id: 'wp-2', triggerType: 'time', triggerValue: 12, targetPitchDeg: 5 },
      { id: 'wp-3', triggerType: 'time', triggerValue: 45, targetPitchDeg: 32 },
      { id: 'wp-4', triggerType: 'time', triggerValue: 95, targetPitchDeg: 62 },
      { id: 'wp-5', triggerType: 'time', triggerValue: 150, targetPitchDeg: 84 }
    ],
    burnSequence: [
      { id: 'bs-1', name: 'Liftoff 100%', triggerType: 'time', triggerValue: 0, action: 'throttle', throttle: 1.0 },
      { id: 'bs-2', name: 'Max-Q Throttle Down', triggerType: 'altitude', triggerValue: 9000, action: 'throttle', throttle: 0.7 },
      { id: 'bs-3', name: 'Post Max-Q Throttle Up', triggerType: 'altitude', triggerValue: 18000, action: 'throttle', throttle: 1.0 }
    ]
  },
  {
    name: 'Direct Escape / Lunar Ascent',
    mode: 'custom_program',
    pitchProgram: [
      { id: 'wp-1', triggerType: 'altitude', triggerValue: 0, targetPitchDeg: 0 },
      { id: 'wp-2', triggerType: 'altitude', triggerValue: 2000, targetPitchDeg: 8 },
      { id: 'wp-3', triggerType: 'altitude', triggerValue: 25000, targetPitchDeg: 45 },
      { id: 'wp-4', triggerType: 'altitude', triggerValue: 65000, targetPitchDeg: 78 },
      { id: 'wp-5', triggerType: 'altitude', triggerValue: 110000, targetPitchDeg: 88 }
    ],
    burnSequence: [
      { id: 'bs-1', name: 'Full Burn Ascent', triggerType: 'time', triggerValue: 0, action: 'throttle', throttle: 1.0 }
    ]
  }
]

interface MissionStore {
  missionParameters: MissionParameters | null
  activeCelestialBody: CelestialBody
  selectedLaunchSiteId: string
  launchSites: LaunchSite[]
  flightProgram: FlightProgram

  setMissionParameters: (params: MissionParameters) => void
  setActiveCelestialBody: (body: CelestialBody) => void
  setSelectedLaunchSiteId: (id: string) => void
  setFlightProgram: (program: FlightProgram) => void
  addLaunchSite: (site: LaunchSite) => void
  removeLaunchSite: (id: string) => void
  updateLaunchSite: (id: string, updates: Partial<LaunchSite>) => void
}

const DEFAULT_LAUNCH_SITES: LaunchSite[] = [
  {
    id: 'ksc',
    name: 'Kennedy Space Center LC-39A',
    latitude: 28.6080,
    longitude: -80.6042,
    altitude: 0,
    celestialBody: 'earth'
  },
  {
    id: 'baikonur',
    name: 'Baikonur Cosmodrome Site 1',
    latitude: 45.9200,
    longitude: 63.3420,
    altitude: 90,
    celestialBody: 'earth'
  },
  {
    id: 'guiana',
    name: 'Guiana Space Centre ELA-3',
    latitude: 5.2367,
    longitude: -52.7694,
    altitude: 15,
    celestialBody: 'earth'
  },
  {
    id: 'vandenberg',
    name: 'Vandenberg SLC-4E',
    latitude: 34.6321,
    longitude: -120.6107,
    altitude: 60,
    celestialBody: 'earth'
  }
]

export const useMissionStore = create<MissionStore>((set) => ({
  missionParameters: null,
  activeCelestialBody: 'earth',
  selectedLaunchSiteId: 'ksc',
  launchSites: DEFAULT_LAUNCH_SITES,
  flightProgram: DEFAULT_FLIGHT_PROGRAMS[0],

  setMissionParameters: (missionParameters) => set({ missionParameters }),
  setActiveCelestialBody: (activeCelestialBody) => set({ activeCelestialBody }),
  setSelectedLaunchSiteId: (selectedLaunchSiteId) => set({ selectedLaunchSiteId }),
  setFlightProgram: (flightProgram) => set({ flightProgram }),

  addLaunchSite: (site) =>
    set((s) => ({ launchSites: [...s.launchSites, site] })),

  removeLaunchSite: (id) =>
    set((s) => ({ launchSites: s.launchSites.filter((ls) => ls.id !== id) })),

  updateLaunchSite: (id, updates) =>
    set((s) => ({
      launchSites: s.launchSites.map((ls) => (ls.id === id ? { ...ls, ...updates } : ls))
    }))
}))
