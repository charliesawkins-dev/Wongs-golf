import React, { useState } from "react";
import { Gamepad2, Sparkles } from "lucide-react";

const CLUBS = ["Driver","3 Wood","5 Wood","Hybrid","4 Iron","5 Iron","6 Iron","7 Iron","8 Iron","9 Iron","Pitching Wedge","Gap Wedge","Sand Wedge","Lob Wedge"];

const DEFAULTS = {"Driver":220,"3 Wood":200,"5 Wood":185,"Hybrid":175,"4 Iron":170,"5 Iron":160,"6 Iron":150,"7 Iron":140,"8 Iron":130,"9 Iron":120,"Pitching Wedge":105,"Gap Wedge":90,"Sand Wedge":75,"Lob Wedge":55};

export default function GolfSimulator({ shots = [], aiUrl }) {
  const [distance,setDistance] = useState(150);
  const [club,setClub] = useState("7 Iron");
  const [wind,setWind] = useState(0);
  const [windDir,setWindDir] = useState("Calm");
  const [lie,setLie] = useState("Fairway");
  const [elevation,setElevation] = useState(0);
  const [result,setResult] = useState(null);
  const [loading,setLoading] = useState(false);

  const average = list => list.length ? Math.round(list.reduce((n,x)=>n+Number(x.carry||0),0)/list.length) : 0;

  async function simulate(e) {
    e.preventDefault();
    setLoading(true);
    const clubShots = shots.filter(x=>x.club===club);
    const base = clubShots.length ? average(clubShots) : DEFAULTS[club];
    const windEffect = windDir==="Headwind" ? -0.012 : windDir==="Tailwind" ? 0.008 : 0;
    const lieEffect = lie==="Rough" ? 0.92 : lie==="Fairway bunker" ? 0.82 : lie==="Recovery" ? 0.68 : 1;
    const estimated = Math.max(0,Math.round(base*(1+Number(wind)*windEffect)*lieEffect*(1+Number(elevation)*0.001)));
    const clubs = CLUBS.map(name=>{
      const own=shots.filter(x=>x.club===name);
      return {club:name,carry:own.length?average(own):DEFAULTS[name]};
    }).sort((a,b)=>Math.abs(a.carry-Number(distance))-Math.abs(b.carry-Number(distance))).slice(0,3);
    const scenario={target:Number(distance),club,normalCarry:base,estimatedCarry:estimated,remaining:Math.max(0,Number(distance)-estimated),windSpeed:Number(wind),windDirection:windDir,lie,elevation:Number(elevation),closestClubs:clubs};
    setResult({...scenario,advice:""});
    try {
      if(!aiUrl) throw new Error("AI service is not connected. Configure VITE_AI_API_URL in GitHub repository variables.");
      const response=await fetch(aiUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:"You are Wong's AI golf simulator caddie. Review this illustrative shot simulation. Recommend a club and strategy, explain the likely result and give one useful tip. Be clear this is an estimate, not launch-monitor or course measurement. Golfer's recent measured shots: "+JSON.stringify(shots.slice(-40))+". Scenario: "+JSON.stringify(scenario)}]})});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||"AI could not respond.");
      setResult(old=>({...old,advice:data.reply||"Try another scenario."}));
    } catch(error) {
      setResult(old=>({...old,advice:error.message}));
    } finally { setLoading(false); }
  }

  return <section>
    <h2>Golf Simulator</h2>
    <p>Build a shot scenario and get a strategy from Wong's AI Caddie.</p>
    <div className="card">
      <h3>Set up your shot</h3>
      <form onSubmit={simulate}>
        <label className="field">Distance to target (metres)<input type="number" min="1" max="600" value={distance} onChange={e=>setDistance(e.target.value)} /></label>
        <label className="field">Club<select value={club} onChange={e=>setClub(e.target.value)}>{CLUBS.map(x=><option key={x}>{x}</option>)}</select></label>
        <div className="two">
          <label className="field">Wind speed (km/h)<input type="number" min="0" max="100" value={wind} onChange={e=>setWind(e.target.value)} /></label>
          <label className="field">Wind direction<select value={windDir} onChange={e=>setWindDir(e.target.value)}>{["Calm","Headwind","Tailwind"].map(x=><option key={x}>{x}</option>)}</select></label>
        </div>
        <div className="two">
          <label className="field">Lie<select value={lie} onChange={e=>setLie(e.target.value)}>{["Fairway","Rough","Fairway bunker","Recovery"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field">Elevation change (metres; uphill positive)<input type="number" value={elevation} onChange={e=>setElevation(e.target.value)} /></label>
        </div>
        <button className="btn" type="submit" disabled={loading}><Gamepad2 size={17}/>{loading?"Simulating…":"Simulate shot with AI"}</button>
      </form>
    </div>
    {result&&<div className="card">
      <h3>Simulation result</h3>
      <div className="stats-grid">
        <div className="stat"><span>Estimated carry</span><strong>{result.estimatedCarry}m</strong></div>
        <div className="stat"><span>Target</span><strong>{result.target}m</strong></div>
        <div className="stat"><span>Remaining</span><strong>{result.remaining}m</strong></div>
        <div className="stat"><span>Club</span><strong>{result.club}</strong></div>
      </div>
      <p className="muted">Estimates are illustrative, not measured ball-flight data. Personal carry averages are used when available.</p>
      <h3>Closest club distances</h3>
      {result.closestClubs.map(x=><div className="list-row" key={x.club}><span>{x.club}</span><strong>{x.carry}m</strong></div>)}
      <h3><Sparkles size={17}/> Wong's AI strategy</h3>
      <p>{result.advice||"AI is thinking…"}</p>
    </div>}
    <div className="card"><h3>How it works</h3><p>The simulator combines your recorded club carry distances with simplified wind, lie and elevation adjustments. It is a practice tool, not a replacement for a launch monitor, measured course data or professional instruction.</p></div>
  </section>;
}
