import React, { useMemo, useState } from "react";

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function simulate({ speedKmh, launchDeg, spinRpm, directionDeg, temperature, altitude, windKmh }) {
  const g = 9.80665, mass = 0.04593, radius = 0.021335, area = Math.PI * radius * radius;
  const tempK = Number(temperature) + 273.15;
  const pressure = 101325 * Math.exp(-Math.max(-500, Number(altitude)) / 8434.5);
  const rho = pressure / (287.05 * tempK);
  const speed = Number(speedKmh) / 3.6;
  const angle = Number(launchDeg) * Math.PI / 180;
  const side = Number(directionDeg) * Math.PI / 180;
  let vx = speed * Math.cos(angle) * Math.cos(side);
  let vy = speed * Math.sin(angle);
  let vz = speed * Math.cos(angle) * Math.sin(side);
  const wind = Number(windKmh) / 3.6;
  const spin = Number(spinRpm) * 2 * Math.PI / 60;
  let x = 0, y = 0, z = 0, peak = 0, t = 0;
  const dt = 0.002;
  while (y >= 0 && t < 15) {
    const wx = vx - wind, wz = vz;
    const v = Math.sqrt(wx * wx + vy * vy + wz * wz);
    if (v < 0.1) break;
    const drag = 0.5 * rho * 0.25 * area * v * v / mass;
    const spinFactor = radius * spin / Math.max(v, 1);
    const cl = clamp(0.22 * spinFactor, -0.12, 0.32);
    const lift = 0.5 * rho * area * v * v * cl / mass;
    const ax = -drag * wx / v + lift * (-vy / v);
    const ay = -g - drag * vy / v + lift * (wx / v);
    const az = -drag * wz / v;
    const oldY = y;
    vx += ax * dt; vy += ay * dt; vz += az * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (y > peak) peak = y;
    t += dt;
    if (oldY > 0 && y < 0) {
      const fraction = oldY / (oldY - y);
      x -= vx * dt * (1 - fraction);
      z -= vz * dt * (1 - fraction);
      break;
    }
  }
  const carry = Math.max(0, Math.hypot(x, z));
  const rolloutFactor = clamp(0.13 - Number(spinRpm) / 50000, 0.025, 0.12);
  const total = carry * (1 + rolloutFactor);
  const curve = Math.atan2(z, x) * 180 / Math.PI;
  return { carry, total, peak, time: t, curve, rho };
}

export default function LaunchMonitor({ onSaveShot }) {
  const [club, setClub] = useState("Driver");
  const [speed, setSpeed] = useState("240");
  const [launch, setLaunch] = useState("13");
  const [spin, setSpin] = useState("2600");
  const [direction, setDirection] = useState("0");
  const [temperature, setTemperature] = useState("20");
  const [altitude, setAltitude] = useState("50");
  const [wind, setWind] = useState("0");
  const [unit, setUnit] = useState("kmh");
  const [saved, setSaved] = useState(false);
  const [flightReplay, setFlightReplay] = useState(0);
  const speedKmh = unit === "mph" ? Number(speed) * 1.60934 : Number(speed);
  const result = useMemo(() => simulate({ speedKmh, launchDeg: launch, spinRpm: spin, directionDeg: direction, temperature, altitude, windKmh: wind }), [speedKmh, launch, spin, direction, temperature, altitude, wind]);
  const valid = speedKmh > 20 && speedKmh < 400 && Number(launch) >= 0 && Number(launch) <= 60 && Number(spin) >= 0 && Number(spin) <= 12000;
  const fmt = n => Math.round(n * 10) / 10;
  const set = (setter) => e => { setter(e.target.value); setSaved(false); };
  const Field = ({ label, value, onChange, suffix, min, max, step = "1" }) => <label className="field">{label}<div style={{display:"flex",alignItems:"center",gap:8}}><input style={{flex:1,minWidth:0}} type="number" value={value} onChange={onChange} min={min} max={max} step={step}/><span className="muted">{suffix}</span></div></label>;
  return <div>
    <div className="welcome"><div><span className="eyebrow">WONG’S GOLF PERFORMANCE LAB</span><h2>Net Launch Monitor</h2><p>Turn your measured launch numbers into a virtual ball flight.</p></div><div className="golf-ball">◉</div></div>
    <section className="card">
      <h3>Shot measurements</h3>
      <p className="muted">Enter ball speed, launch angle and spin from a launch monitor or slow-motion measurement. These are the inputs that determine the flight estimate.</p>
      <label className="field">Club<select value={club} onChange={e=>setClub(e.target.value)}>{["Driver","3 Wood","5 Wood","Hybrid","4 Iron","5 Iron","6 Iron","7 Iron","8 Iron","9 Iron","Pitching Wedge","Gap Wedge","Sand Wedge","Lob Wedge"].map(c=><option key={c}>{c}</option>)}</select></label>
      <div className="two">
        <Field label="Ball speed" value={speed} onChange={set(setSpeed)} suffix={unit==="mph"?"mph":"km/h"} min="20" max="250"/>
        <label className="field">Speed unit<select value={unit} onChange={e=>{setUnit(e.target.value);setSaved(false);}}><option value="kmh">km/h</option><option value="mph">mph</option></select></label>
      </div>
      <div className="two">
        <Field label="Launch angle" value={launch} onChange={set(setLaunch)} suffix="°" min="0" max="60" step="0.1"/>
        <Field label="Backspin" value={spin} onChange={set(setSpin)} suffix="rpm" min="0" max="12000" step="50"/>
      </div>
      <Field label="Start direction (right is +)" value={direction} onChange={set(setDirection)} suffix="°" min="-30" max="30" step="0.1"/>
    </section>
    <section className="card">
      <h3>Conditions</h3>
      <div className="two">
        <Field label="Temperature" value={temperature} onChange={set(setTemperature)} suffix="°C" min="-10" max="50"/>
        <Field label="Altitude" value={altitude} onChange={set(setAltitude)} suffix="metres" min="-100" max="5000"/>
      </div>
      <Field label="Headwind (negative for tailwind)" value={wind} onChange={set(setWind)} suffix="km/h" min="-80" max="80"/>
    </section>
    {valid ? <section className="card">
      <h3>Estimated ball flight</h3>
      <div className="stats-grid">
        <div className="stat"><span>Carry distance</span><strong>{fmt(result.carry)}m</strong></div>
        <div className="stat"><span>Total distance</span><strong>{fmt(result.total)}m</strong></div>
        <div className="stat"><span>Peak height</span><strong>{fmt(result.peak)}m</strong></div>
        <div className="stat"><span>Flight time</span><strong>{fmt(result.time)}s</strong></div>
      </div>
      <div style={{marginTop:18,padding:16,borderRadius:12,background:"var(--panel, #f3f5f2)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><strong>Flight shape</strong><span className="muted">{result.curve>0.5?"Right":result.curve< -0.5?"Left":"Straight"} · {fmt(Math.abs(result.curve))}°</span></div>
        <svg viewBox="0 0 600 210" role="img" aria-label="Animated estimated golf ball flight from the hitting net to the landing point" style={{width:"100%",height:"auto",marginTop:8,overflow:"visible"}}>
          <defs><linearGradient id="flightTrail" x1="0" x2="1"><stop offset="0%" stopColor="#70c994"/><stop offset="100%" stopColor="#16834a"/></linearGradient><filter id="ballGlow"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
          <path d="M20 166 H580" stroke="currentColor" opacity=".28" strokeWidth="2" fill="none"/>
          <path d="M20 166 Q300 12 570 166" stroke="url(#flightTrail)" opacity=".25" strokeWidth="2" strokeDasharray="5 7" fill="none"/>
          <path d={`M20 166 Q${Math.max(100, 300 + result.peak*2)} ${Math.max(8, 160-result.peak*3.1)} 570 166`} stroke="url(#flightTrail)" strokeWidth="4" strokeLinecap="round" fill="none"/>
          <circle cx="20" cy="166" r="7" fill="#16834a"/><circle cx="570" cy="166" r="8" fill="#16834a" opacity=".22"/><circle cx="570" cy="166" r="4" fill="#16834a"/>
          <circle key={flightReplay} r="8" fill="#fff" stroke="#16834a" strokeWidth="3" filter="url(#ballGlow)"><animateMotion key={flightReplay} path={`M20 166 Q${Math.max(100, 300 + result.peak*2)} ${Math.max(8, 160-result.peak*3.1)} 570 166`} dur="4s" begin="0s" fill="freeze" keyTimes="0;1" calcMode="paced"/></circle>
          <text x="20" y="190" fontSize="11" fill="currentColor">NET / HIT</text><text x="570" y="190" textAnchor="end" fontSize="11" fill="currentColor">EST. LANDING</text>
        </svg>
        <button className="btn" type="button" style={{marginTop:8}} onClick={()=>setFlightReplay(n=>n+1)}>▶ Replay ball flight</button>
      </div>
      <p className="muted">Physics-based estimate, not a measured flight. The model approximates drag, lift, air density and rollout. Real ball, club, turf and weather behaviour can differ.</p>
      <button className="btn" onClick={()=>{onSaveShot?.({club,carry:Math.round(result.carry),distance:Math.round(result.total),shape:result.curve>1?"Fade":result.curve< -1?"Draw":"Straight",speed:Math.round(speedKmh),spin:Number(spin),date:new Date().toISOString()});setSaved(true);}}>{saved?"Shot saved ✓":"Save this shot to Shot Tracker"}</button>
    </section> : <section className="card"><p>Check the values. Ball speed should be between 20 and 400 km/h, launch between 0° and 60°, and spin between 0 and 12,000 rpm.</p></section>}
    <section className="card">
      <h3>How to use it with a hitting net</h3>
      <ol className="muted" style={{paddingLeft:20,lineHeight:1.7}}>
        <li>Record the ball at 120 or 240 fps from side-on, with bright lighting and the ball visible just after impact.</li>
        <li>Use a launch monitor or a calibrated high-speed camera setup to obtain ball speed and launch angle.</li>
        <li>Enter measured backspin here. A marked ball and high-frame-rate close-up are needed to estimate spin reliably.</li>
        <li>Keep the same camera position and setup between sessions to compare shots consistently.</li>
      </ol>
      <p className="muted">A phone recording of the ball hitting a net cannot reveal the full flight, exact carry, or spin on its own. This page does not claim to measure those values automatically yet.</p>
    </section>
  </div>;
}
