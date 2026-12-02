import React from 'react';
import { useMissionStore, DEFAULT_FLIGHT_PROGRAMS } from '../../store/missionStore';
import { CELESTIAL_BODIES, type CelestialBody } from '../../types/celestial';
import type { BurnActionType, GuidanceTriggerType } from '../../types/simulation';

interface FlightProgramViewProps {
  onBack: () => void;
  onLaunch: () => void;
}

const SELECTABLE_BODIES: CelestialBody[] = [
  'earth',
  'moon',
  'mars',
  'venus',
  'titan',
  'mercury',
  'europa',
  'jupiter'
];

export const FlightProgramView: React.FC<FlightProgramViewProps> = ({ onBack, onLaunch }) => {
  const {
    activeCelestialBody,
    setActiveCelestialBody,
    launchSites,
    selectedLaunchSiteId,
    setSelectedLaunchSiteId,
    flightProgram,
    setFlightProgram
  } = useMissionStore();

  const bodyData = CELESTIAL_BODIES[activeCelestialBody];
  const isCustom = flightProgram.mode === 'custom_program';

  const setMode = (mode: 'auto_gravity_turn' | 'custom_program') => {
    setFlightProgram({ ...flightProgram, mode });
  };

  const handleLoadPreset = (name: string) => {
    const found = DEFAULT_FLIGHT_PROGRAMS.find((p) => p.name === name);
    if (found) {
      setFlightProgram(JSON.parse(JSON.stringify(found)));
    }
  };

  const addWaypoint = () => {
    const last = flightProgram.pitchProgram[flightProgram.pitchProgram.length - 1];
    const nextVal = last ? last.triggerValue + (last.triggerType === 'time' ? 30 : 15000) : 0;
    const nextPitch = last ? Math.min(90, last.targetPitchDeg + 15) : 0;
    setFlightProgram({
      ...flightProgram,
      mode: 'custom_program',
      pitchProgram: [
        ...flightProgram.pitchProgram,
        {
          id: `wp-${Date.now()}`,
          triggerType: last?.triggerType || 'altitude',
          triggerValue: nextVal,
          targetPitchDeg: nextPitch
        }
      ]
    });
  };

  const updateWaypoint = (
    id: string,
    field: 'triggerType' | 'triggerValue' | 'targetPitchDeg',
    val: string | number
  ) => {
    setFlightProgram({
      ...flightProgram,
      mode: 'custom_program',
      pitchProgram: flightProgram.pitchProgram.map((wp) =>
        wp.id === id ? { ...wp, [field]: val } : wp
      )
    });
  };

  const removeWaypoint = (id: string) => {
    setFlightProgram({
      ...flightProgram,
      pitchProgram: flightProgram.pitchProgram.filter((wp) => wp.id !== id)
    });
  };

  const addBurnEvent = () => {
    setFlightProgram({
      ...flightProgram,
      mode: 'custom_program',
      burnSequence: [
        ...flightProgram.burnSequence,
        {
          id: `bs-${Date.now()}`,
          name: 'Throttle Event',
          triggerType: 'time',
          triggerValue: 60,
          action: 'throttle',
          throttle: 0.75
        }
      ]
    });
  };

  const updateBurnEvent = (
    id: string,
    updates: Partial<{
      name: string;
      triggerType: GuidanceTriggerType;
      triggerValue: number;
      action: BurnActionType;
      throttle: number;
    }>
  ) => {
    setFlightProgram({
      ...flightProgram,
      mode: 'custom_program',
      burnSequence: flightProgram.burnSequence.map((ev) =>
        ev.id === id ? { ...ev, ...updates } : ev
      )
    });
  };

  const removeBurnEvent = (id: string) => {
    setFlightProgram({
      ...flightProgram,
      burnSequence: flightProgram.burnSequence.filter((ev) => ev.id !== id)
    });
  };

  // Build SVG preview polyline for pitch curve
  const sortedWps = [...flightProgram.pitchProgram].sort((a, b) => a.triggerValue - b.triggerValue);
  const maxX = Math.max(1, sortedWps[sortedWps.length - 1]?.triggerValue || 100);
  const svgW = 460;
  const svgH = 150;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const pointsStr = sortedWps
    .map((wp) => {
      const x = padL + (wp.triggerValue / maxX) * plotW;
      const y = padT + (1 - Math.max(0, Math.min(90, wp.targetPitchDeg)) / 90) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div style={styles.root}>
      {/* Top Header */}
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-ghost" onClick={onBack} style={{ fontSize: 12 }}>
            ← Back
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, letterSpacing: '0.04em' }}>
              🧠 FLIGHT COMPUTER & MISSION PLANNER
            </h2>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Programmable pitch guidance, throttle/burn sequencer & multi-body launch environments
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            value={flightProgram.name}
            onChange={(e) => handleLoadPreset(e.target.value)}
            style={styles.select}
          >
            {DEFAULT_FLIGHT_PROGRAMS.map((p) => (
              <option key={p.name} value={p.name}>
                Preset: {p.name}
              </option>
            ))}
          </select>
          <button className="btn-primary" onClick={onLaunch} style={{ padding: '8px 18px', fontWeight: 600 }}>
            🚀 Launch Mission
          </button>
        </div>
      </div>

      {/* Main 3-Column Body */}
      <div style={styles.grid}>
        {/* Left: Celestial Body & Guidance Mode */}
        <div style={styles.panel}>
          <div style={styles.sectionTitle}>1. CELESTIAL BODY & SITE</div>
          <div style={styles.bodyGrid}>
            {SELECTABLE_BODIES.map((id) => {
              const b = CELESTIAL_BODIES[id];
              const active = id === activeCelestialBody;
              return (
                <button
                  key={id}
                  onClick={() => setActiveCelestialBody(id)}
                  style={{
                    ...styles.bodyCard,
                    borderColor: active ? 'var(--accent-cyan)' : 'var(--border)',
                    background: active ? 'rgba(0, 212, 255, 0.10)' : 'rgba(255,255,255,0.02)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: b.color,
                        display: 'inline-block'
                      }}
                    />
                    <strong style={{ fontSize: 12, color: 'var(--text-primary)' }}>{b.name}</strong>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
                    g = {b.surfaceGravity.toFixed(2)} m/s² · {b.hasAtmosphere ? 'Atmo' : 'Vacuum'}
                  </div>
                </button>
              );
            })}
          </div>

          <div style={styles.infoBox}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: 4 }}>
              {bodyData.name} Environment
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', lineHeight: 1.6 }}>
              Radius: {(bodyData.radius / 1000).toFixed(0)} km<br />
              Gravity: {bodyData.surfaceGravity.toFixed(2)} m/s²<br />
              Atmosphere: {bodyData.hasAtmosphere ? `${(bodyData.atmosphere!.surfacePressure / 1000).toFixed(2)} kPa` : 'None (Vacuum)'}
            </div>
          </div>

          {activeCelestialBody === 'earth' && (
            <div style={{ marginTop: 12 }}>
              <div style={styles.label}>Launch Site</div>
              <select
                value={selectedLaunchSiteId}
                onChange={(e) => setSelectedLaunchSiteId(e.target.value)}
                style={{ ...styles.select, width: '100%' }}
              >
                {launchSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.latitude.toFixed(1)}°)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <div style={styles.sectionTitle}>2. GUIDANCE MODE</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={!isCustom ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setMode('auto_gravity_turn')}
                style={{ flex: 1, fontSize: 11, padding: '8px 6px' }}
              >
                Auto Gravity Turn
              </button>
              <button
                className={isCustom ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setMode('custom_program')}
                style={{ flex: 1, fontSize: 11, padding: '8px 6px' }}
              >
                Custom Program
              </button>
            </div>
          </div>
        </div>

        {/* Center: Pitch Program Curve Editor */}
        <div style={styles.panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={styles.sectionTitle}>3. PITCH GUIDANCE PROGRAM</div>
            <button className="btn-ghost" onClick={addWaypoint} style={{ fontSize: 11, padding: '4px 10px' }}>
              + Add Waypoint
            </button>
          </div>

          {/* Live Curve Preview */}
          <div style={styles.chartBox}>
            <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block' }}>
              <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#334155" strokeWidth="1" />
              <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="#334155" strokeWidth="1" />
              {[0, 45, 90].map((deg) => {
                const y = padT + (1 - deg / 90) * plotH;
                return (
                  <g key={deg}>
                    <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="#1e293b" strokeDasharray="3,3" />
                    <text x={padL - 6} y={y + 3} fill="#94a3b8" fontSize="9" textAnchor="end">
                      {deg}°
                    </text>
                  </g>
                );
              })}
              {sortedWps.length > 1 && (
                <polyline
                  fill="none"
                  stroke={isCustom ? '#00d4ff' : '#64748b'}
                  strokeWidth="2.5"
                  points={pointsStr}
                />
              )}
              {sortedWps.map((wp) => {
                const x = padL + (wp.triggerValue / maxX) * plotW;
                const y = padT + (1 - Math.max(0, Math.min(90, wp.targetPitchDeg)) / 90) * plotH;
                return (
                  <circle
                    key={wp.id}
                    cx={x}
                    cy={y}
                    r="4"
                    fill={isCustom ? '#ff6b35' : '#94a3b8'}
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                );
              })}
              <text x={padL + plotW / 2} y={svgH - 4} fill="#94a3b8" fontSize="9" textAnchor="middle">
                {sortedWps[0]?.triggerType === 'time' ? 'Mission Elapsed Time (s)' : 'Altitude (m)'}
              </text>
            </svg>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, overflowY: 'auto' }}>
            {flightProgram.pitchProgram.map((wp, idx) => (
              <div key={wp.id} style={styles.rowCard}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 22 }}>#{idx + 1}</span>
                <select
                  value={wp.triggerType}
                  onChange={(e) => updateWaypoint(wp.id, 'triggerType', e.target.value as GuidanceTriggerType)}
                  style={styles.smallInput}
                >
                  <option value="altitude">Alt (m)</option>
                  <option value="time">Time (s)</option>
                </select>
                <input
                  type="number"
                  value={wp.triggerValue}
                  onChange={(e) => updateWaypoint(wp.id, 'triggerValue', Number(e.target.value))}
                  style={{ ...styles.smallInput, width: 86 }}
                  title="Trigger value"
                />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>→ Pitch</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={wp.targetPitchDeg}
                  onChange={(e) => updateWaypoint(wp.id, 'targetPitchDeg', Number(e.target.value))}
                  style={{ ...styles.smallInput, width: 58 }}
                />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>°</span>
                <button
                  className="btn-ghost"
                  onClick={() => removeWaypoint(wp.id)}
                  style={{ marginLeft: 'auto', fontSize: 11, padding: '2px 8px', color: '#ef4444' }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Burn & Staging Sequencer */}
        <div style={styles.panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={styles.sectionTitle}>4. BURN & STAGING SEQUENCER</div>
            <button className="btn-ghost" onClick={addBurnEvent} style={{ fontSize: 11, padding: '4px 10px' }}>
              + Add Event
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
            {flightProgram.burnSequence.map((ev) => (
              <div key={ev.id} style={styles.eventCard}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="text"
                    value={ev.name}
                    onChange={(e) => updateBurnEvent(ev.id, { name: e.target.value })}
                    style={{ ...styles.smallInput, flex: 1, fontWeight: 600 }}
                  />
                  <button
                    className="btn-ghost"
                    onClick={() => removeBurnEvent(ev.id)}
                    style={{ fontSize: 11, padding: '2px 8px', color: '#ef4444' }}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                  <select
                    value={ev.triggerType}
                    onChange={(e) => updateBurnEvent(ev.id, { triggerType: e.target.value as GuidanceTriggerType })}
                    style={styles.smallInput}
                  >
                    <option value="time">At Time (s)</option>
                    <option value="altitude">At Alt (m)</option>
                  </select>
                  <input
                    type="number"
                    value={ev.triggerValue}
                    onChange={(e) => updateBurnEvent(ev.id, { triggerValue: Number(e.target.value) })}
                    style={{ ...styles.smallInput, width: 78 }}
                  />
                  <select
                    value={ev.action}
                    onChange={(e) => updateBurnEvent(ev.id, { action: e.target.value as BurnActionType })}
                    style={styles.smallInput}
                  >
                    <option value="throttle">Set Throttle</option>
                    <option value="cutoff">Engine Cutoff</option>
                    <option value="ignite">Engine Ignite</option>
                    <option value="stage">Stage Separate</option>
                  </select>
                  {(ev.action === 'throttle' || ev.action === 'ignite') && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={Math.round(ev.throttle * 100)}
                        onChange={(e) =>
                          updateBurnEvent(ev.id, {
                            throttle: Math.max(0, Math.min(1, Number(e.target.value) / 100))
                          })
                        }
                        style={{ ...styles.smallInput, width: 54 }}
                      />
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>%</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  root: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--bg-primary)'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 20px',
    borderBottom: '1px solid var(--border)',
    background: 'var(--bg-panel)'
  },
  grid: {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: '320px 1fr 360px',
    gap: 14,
    padding: 14,
    overflow: 'hidden'
  },
  panel: {
    background: 'var(--bg-panel)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    padding: 14,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.08em',
    color: 'var(--text-muted)',
    marginBottom: 8
  },
  bodyGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 6
  },
  bodyCard: {
    textAlign: 'left',
    padding: '8px 10px',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--border)',
    cursor: 'pointer'
  },
  infoBox: {
    marginTop: 12,
    padding: 10,
    background: 'rgba(0,0,0,0.25)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--border)'
  },
  label: {
    fontSize: 11,
    color: 'var(--text-muted)',
    marginBottom: 4
  },
  select: {
    background: 'var(--bg-card)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)',
    padding: '6px 10px',
    fontSize: 12
  },
  chartBox: {
    background: 'rgba(0,0,0,0.3)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)',
    padding: 8
  },
  rowCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 8px',
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)'
  },
  eventCard: {
    padding: '8px 10px',
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)'
  },
  smallInput: {
    background: 'var(--bg-card)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
    borderRadius: 4,
    padding: '4px 6px',
    fontSize: 11,
    fontFamily: 'var(--font-mono)'
  }
};
