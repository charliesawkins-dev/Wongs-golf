
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, ChartNoAxesCombined, CloudSun, Download, Flag, Gauge, Home, MapPin, Settings, Target, Trophy, Video, CircleDot, MessageCircle, Gamepad2, Sparkles } from "lucide-react";
import "./style.css";
import GolfSimulator from "./GolfSimulator.jsx";
import SwingCoach from "./SwingCoach.jsx";
import LaunchMonitor from "./LaunchMonitor.jsx";
import SwingStudio from "./SwingStudio.jsx";

const CLUBS = ["Driver","3 Wood","5 Wood","Hybrid","4 Iron","5 Iron","6 Iron","7 Iron","8 Iron","9 Iron","Pitching Wedge","Gap Wedge","Sand Wedge","Lob Wedge","Putter"];

const initial = {name:"Golfer",goal:"Improve consistency",shots:[],rounds:[],putts:[],reviews:[]};

function App() {
 const [data,setData] = useState(()=> {
  try {return {...initial,...JSON.parse(localStorage.getItem("wongs-golf-data")||"{}")};}
  catch{return initial;}
 });
 const [tab,setTab] = useState("Dashboard");
 const [expandedPractice,setExpandedPractice] = useState(null);
 const [gps,setGps] = useState(null);
 const [weather,setWeather] = useState(null);
 const [video,setVideo] = useState("");
 const [message,setMessage] = useState("");
 const AI_API_URL = import.meta.env.VITE_AI_API_URL;

 useEffect(()=>{localStorage.setItem("wongs-golf-data",JSON.stringify(data));},[data]);
 useEffect(()=>{if("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("./sw.js").catch(()=>{});},[]);

 const update = changes => setData(old=>({...old,...changes}));
 const notify = text => {setMessage(text);setTimeout(()=>setMessage(""),3000);};
 const avg = (arr,key)=>arr.length?Math.round(arr.reduce((n,x)=>n+Number(x[key]||0),0)/arr.length):0;
 const longest = data.shots.length?Math.max(...data.shots.map(s=>Number(s.distance))):0;

  function addShot(e){
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  const carry=Number(f.get("carry")),distance=Number(f.get("distance"));
  if(carry<=0||distance<carry)return notify("Check your distances.");
  update({shots:[...data.shots,{id:Date.now(),club:f.get("club"),carry,distance,shape:f.get("shape"),speed:Number(f.get("speed"))||0,spin:Number(f.get("spin"))||0,date:new Date().toISOString()}]});
  e.currentTarget.reset();notify("Shot saved!");
 }

 function addRound(e){
  e.preventDefault();const f=new FormData(e.currentTarget);
  update({rounds:[...data.rounds,{id:Date.now(),course:f.get("course"),score:Number(f.get("score")),par:Number(f.get("par")),putts:Number(f.get("putts"))||0,date:new Date().toISOString()}]});
  e.currentTarget.reset();notify("Round saved!");
 }

 function locate(){
  if(!navigator.geolocation)return notify("GPS unavailable.");
  setGps({loading:true});
  navigator.geolocation.getCurrentPosition(p=>setGps({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:Math.round(p.coords.accuracy)}),()=>{setGps(null);notify("Location unavailable.");});
 }

 async function getWeather(){
  if(!gps||gps.loading)return notify("Find your location first.");
  try{
   const url=`https://api.open-meteo.com/v1/forecast?latitude=${gps.lat}&longitude=${gps.lon}&current=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation`;
   const r=await fetch(url);if(!r.ok)throw Error();
   setWeather((await r.json()).current);
  }catch{notify("Weather unavailable.");}
 }

 function backup(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="wongs-golf-backup.json";a.click();URL.revokeObjectURL(url);
 }

 const nav=[["Dashboard",Home],["Simulator",Gamepad2],["Swing Studio",Activity],["Net Launch Monitor",Gauge],["Shot Tracker",Target],["Club Distances",Gauge],["Golf GPS",MapPin],["Putting",CircleDot],["Scorecards",Flag],["Statistics",ChartNoAxesCombined],["Improvement",Target],["Practice",Activity],["Profile",Settings]];
 const Card=({title,children})=><section className="card"><h3>{title}</h3>{children}</section>;
 const Field=({label,children})=><label className="field">{label}{children}</label>;
 const Button=({children,...props})=><button className="btn" {...props}>{children}</button>;

 let page;

 if(tab==="Simulator") page=<><GolfSimulator shots={data.shots} aiUrl={AI_API_URL}/></>;

 else if(tab==="Net Launch Monitor") page=<LaunchMonitor onSaveShot={shot=>{update({shots:[...data.shots,{id:Date.now(),...shot}]});notify("Launch monitor shot saved!");}}/>;

 else if(tab==="Dashboard") page=<>
  <div className="welcome"><div><span className="eyebrow">YOUR PERFORMANCE CENTRE</span><h2>Welcome back, {data.name}</h2><p>Small improvements. Better golf.</p></div><div className="golf-ball">⛳</div></div>
  <div className="stats-grid">
   <div className="stat"><span>Shots recorded</span><strong>{data.shots.length}</strong></div>
   <div className="stat"><span>Average distance</span><strong>{avg(data.shots,"distance")}m</strong></div>
   <div className="stat"><span>Longest shot</span><strong>{longest}m</strong></div>
   <div className="stat"><span>Rounds played</span><strong>{data.rounds.length}</strong></div>
  </div>
  <Card title="Your current goal"><p>{data.goal}</p><Button onClick={()=>setTab("Profile")}>Edit goal</Button></Card>
  <Card title="Quick access"><div className="quick-grid">{nav.slice(1,9).map(([name,Icon])=><button className="quick" key={name} onClick={()=>setTab(name)}><Icon size={21}/><span>{name}</span></button>)}</div></Card>
  <Card title="Recent shots">{data.shots.slice(-5).reverse().map(s=><div className="list-row" key={s.id}><span>{s.club}</span><strong>{s.distance}m</strong></div>)}{!data.shots.length&&<p>No shots recorded yet.</p>}</Card>
 </>;

 else if(tab==="Swing Studio") page=<SwingStudio aiUrl={AI_API_URL} playerName={data.name} goal={data.goal} shots={data.shots} onPracticeUpdate={plan=>{setData(old=>{const previous=old.swingPractice?.drills||[];const history=old.swingPractice?.history||[];const timestamp=plan.updatedAt||new Date().toISOString();const findings=plan.findings||[];const metricDefs=[{key:"head",name:"Head horizontal movement",unit:"% of frame width",direction:"lower",target:12,match:/head/i},{key:"pelvis",name:"Pelvis horizontal movement",unit:"% of frame width",direction:"lower",target:16,match:/pelvis|hip midpoint|lateral.*frame/i},{key:"knee",name:"Address knee flex",unit:"°",direction:"higher",target:8,match:/knee flex/i},{key:"spine",name:"Address spine inclination",unit:"°",direction:"lower",target:45,match:/spine|forward inclination/i},{key:"spineChange",name:"Spine-angle change",unit:"°",direction:"lower",target:18,match:/spine.*change|inclination changes/i}];const numberFor=name=>{const found=findings.find(f=>f.name===name);const match=String(found?.value||"").match(/[-+]?\d*\.?\d+/);return match?Number(match[0]):null;};const updated=previous.map(drill=>{let def=metricDefs.find(x=>x.key===drill.metricKey);if(!def)def=metricDefs.find(x=>x.match.test((drill.title||"")+" "+(drill.observation||"")));if(!def)return drill;const current=numberFor(def.name);if(current===null)return drill;const baseline=Number.isFinite(Number(drill.baselineValue))&&drill.baselineValue!==null?Number(drill.baselineValue):current;const target=Number.isFinite(Number(drill.targetValue))?Number(drill.targetValue):def.target;const raw=def.direction==="higher"?(current-baseline)/(target-baseline||1)*100:(baseline-current)/(baseline-target||1)*100;const change=baseline===0?0:(def.direction==="higher"?(current-baseline)/Math.abs(baseline)*100:(baseline-current)/Math.abs(baseline)*100);return {...drill,metricKey:def.key,metricName:def.name,unit:def.unit,direction:def.direction,targetValue:target,baselineValue:baseline,latestValue:current,progress:Math.max(0,Math.min(100,Math.round(raw))),improvementPercent:Math.round(change*10)/10,measuredAt:timestamp,baselineFindings:drill.baselineFindings||findings};});const additions=(plan.drills||[]).filter(drill=>!updated.some(oldDrill=>oldDrill.metricKey&&oldDrill.metricKey===drill.metricKey)).map((drill,i)=>{const def=metricDefs.find(x=>x.key===drill.metricKey)||drill;const baseline=numberFor(def.metricName);return {...drill,id:`swing-${Date.now()}-${i}`,progress:0,improvementPercent:0,baselineValue:baseline,latestValue:baseline,baselineFindings:findings,source:plan.source,createdAt:timestamp};});const active=[...updated,...additions].filter(drill=>Number(drill.progress||0)<100);const result={source:plan.source||"Swing Studio",updatedAt:timestamp,findings,drillCount:(plan.drills||[]).length,improvements:updated.filter(d=>d.metricName).map(d=>({title:d.title,progress:d.progress,improvementPercent:d.improvementPercent,latestValue:d.latestValue}))};return {...old,swingPractice:{...plan,history:[...history,result],drills:active}};});notify("Swing analysed. Your measured improvement has been updated from this video.");}}/>
 else if(tab==="Shot Tracker") page=<>
  <h2>Shot Tracker</h2>
  <Card title="Record a shot"><form onSubmit={addShot}>
   <Field label="Club"><select name="club">{CLUBS.map(c=><option key={c}>{c}</option>)}</select></Field>
   <div className="two"><Field label="Carry (metres)"><input name="carry" type="number" min="1" required/></Field><Field label="Total (metres)"><input name="distance" type="number" min="1" required/></Field></div>
   <Field label="Shot shape"><select name="shape">{["Straight","Draw","Fade","Slice","Hook","Push","Pull"].map(x=><option key={x}>{x}</option>)}</select></Field>
   <div className="two"><Field label="Ball speed (km/h)"><input name="speed" type="number"/></Field><Field label="Spin (RPM)"><input name="spin" type="number"/></Field></div>
   <Button type="submit">Save shot</Button>
  </form><p className="muted">Ball speed and spin are manually entered measurements, not phone-camera measurements.</p></Card>
  <Card title="Shot history">{data.shots.slice().reverse().map(s=><div className="list-row" key={s.id}><span>{s.club} · {s.shape}</span><strong>{s.distance}m</strong></div>)}</Card>
 </>;

 else if(tab==="Club Distances") page=<>
  <h2>Club Distances</h2><Card title="Personal yardage chart"><div className="table-wrap"><table><thead><tr><th>Club</th><th>Carry</th><th>Total</th></tr></thead><tbody>{CLUBS.map(c=>{const shots=data.shots.filter(s=>s.club===c);return <tr key={c}><td>{c}</td><td>{shots.length?avg(shots,"carry")+"m":"—"}</td><td>{shots.length?avg(shots,"distance")+"m":"—"}</td></tr>;})}</tbody></table></div></Card>
 </>;

 else if(tab==="Golf GPS") page=<>
  <h2>Golf GPS</h2>
  <Card title="Your location"><Button onClick={locate}>Find my location</Button>{gps?.loading&&<p>Finding GPS...</p>}{gps&&!gps.loading&&<><p>{gps.lat.toFixed(5)}, {gps.lon.toFixed(5)}</p><p>Accuracy: {gps.accuracy}m</p><a href={`https://maps.google.com/?q=${gps.lat},${gps.lon}`} target="_blank" rel="noreferrer">Open map</a></>}</Card>
  <Card title="Weather and wind"><Button onClick={getWeather}>Get local weather</Button>{weather&&<><p>Temperature: {weather.temperature_2m}°C</p><p>Wind: {weather.wind_speed_10m} km/h</p><p>Wind direction: {weather.wind_direction_10m}°</p></>}</Card>
 </>;

 else if(tab==="Putting") page=<>
  <h2>Putting Lab</h2><Card title="Putting practice"><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);update({putts:[...data.putts,{id:Date.now(),distance:Number(f.get("distance")),result:f.get("result")}]});e.currentTarget.reset();notify("Putt saved.");}}>
   <Field label="Distance (metres)"><input name="distance" type="number" required/></Field>
   <Field label="Result"><select name="result"><option>Made</option><option>Missed</option></select></Field>
   <Button type="submit">Save putt</Button>
  </form><p>Records: {data.putts.length}</p><p>Made: {data.putts.filter(p=>p.result==="Made").length}</p></Card>
  <Card title="Putting drills"><p>Gate drill: practise your start line.</p><p>Distance ladder: practise pace control.</p><p>Around the clock: improve short putts.</p></Card>
 </>;

 else if(tab==="Scorecards") page=<>
  <h2>Scorecards</h2><Card title="Save a round"><form onSubmit={addRound}>
   <Field label="Course"><input name="course" placeholder="Course name"/></Field>
   <div className="two"><Field label="Score"><input name="score" type="number" required/></Field><Field label="Par"><input name="par" type="number" defaultValue="72" required/></Field></div>
   <Field label="Total putts"><input name="putts" type="number"/></Field><Button type="submit">Save round</Button>
  </form></Card>
  <Card title="Round history">{data.rounds.map(r=><div className="list-row" key={r.id}><span>{r.course}</span><strong>{r.score} ({r.score-r.par>0?"+":""}{r.score-r.par})</strong></div>)}</Card>
 </>;

 else if(tab==="Statistics") page=<>
  <h2>Performance Analytics</h2>
  <div className="stats-grid"><div className="stat"><span>Average distance</span><strong>{avg(data.shots,"distance")}m</strong></div><div className="stat"><span>Longest shot</span><strong>{longest}m</strong></div><div className="stat"><span>Average score</span><strong>{avg(data.rounds,"score")}</strong></div><div className="stat"><span>Rounds played</span><strong>{data.rounds.length}</strong></div></div>
  <Card title="Club performance">{CLUBS.map(c=>{const shots=data.shots.filter(s=>s.club===c);return shots.length?<p key={c}>{c}: {avg(shots,"carry")}m average carry</p>:null;})}</Card>
  <Card title="Export data"><Button onClick={backup}><Download size={17}/> Download backup</Button></Card>
 </>;

 else if(tab==="Improvement") page=<>
  <h2>Progress &amp; Insights</h2>
  <p className="muted">Track your trends, find the clubs that need attention and get practical ways to improve.</p>
  {(()=>{
   const rounds=[...data.rounds].sort((a,b)=>new Date(a.date||0)-new Date(b.date||0));
   const shots=data.shots||[],putts=data.putts||[];
   const swingHistory=[...(data.swingPractice?.history||[])].sort((a,b)=>new Date(a.updatedAt||0)-new Date(b.updatedAt||0));
   const made=putts.filter(p=>p.result==="Made").length;
   const straight=shots.filter(s=>s.shape==="Straight").length;
   const parse=v=>{const m=String(v??"").match(/[-+]?\d*\.?\d+/);return m?Number(m[0]):null;};
   const metrics=[{name:"Head horizontal movement",label:"Head movement",unit:"% frame",direction:"lower"},{name:"Pelvis horizontal movement",label:"Pelvis movement",unit:"% frame",direction:"lower"},{name:"Address knee flex",label:"Address knee flex",unit:"°",direction:"higher"},{name:"Address spine inclination",label:"Spine inclination",unit:"°",direction:"lower"},{name:"Spine-angle change",label:"Spine stability",unit:"°",direction:"lower"}];
   const swingTrends=metrics.map(metric=>({...metric,values:swingHistory.map(h=>({date:h.updatedAt,value:parse(h.findings?.find(x=>x.name===metric.name)?.value)})).filter(x=>x.value!==null)}));
   const trackedSwing=swingTrends.find(x=>x.values.length>=2);
   const scorePoints=rounds.map(r=>({label:r.course||"Round",value:Number(r.score)-Number(r.par||72)})).filter(x=>Number.isFinite(x.value));
   const chart=scorePoints.length>=2?scorePoints:trackedSwing?.values||[];
   const chartTitle=scorePoints.length>=2?"Score trend · shots vs par":trackedSwing?"Swing Coach · "+trackedSwing.label:"Your improvement trend";
   const values=chart.map(x=>x.value),low=values.length?Math.min(...values):0,high=values.length?Math.max(...values):1,range=Math.max(1,high-low);
   const pts=chart.map((x,i)=>({x:36+i/Math.max(1,chart.length-1)*608,y:20+(high-x)/range*132}));
   const poly=pts.map(p=>p.x+","+p.y).join(" ");
   const clubStats=CLUBS.map(club=>{const group=shots.filter(s=>s.club===club);const shaped=group.filter(s=>s.shape);const misses=shaped.filter(s=>s.shape!=="Straight").length;const distances=group.map(s=>Number(s.carry??s.distance)).filter(n=>Number.isFinite(n)&&n>0);const spread=distances.length>=2?Math.max(...distances)-Math.min(...distances):0;return {club,count:group.length,missRate:shaped.length?misses/shaped.length:null,spread,average:distances.length?Math.round(distances.reduce((a,b)=>a+b,0)/distances.length):0,shapedCount:shaped.length};}).filter(x=>x.count>=2);
   const clubToImprove=[...clubStats].filter(x=>x.missRate!==null).sort((a,b)=>b.missRate-a.missRate)[0]||[...clubStats].sort((a,b)=>b.spread-a.spread)[0];
   const swingImproving=swingTrends.filter(x=>x.values.length>=2).map(x=>{const a=x.values[0].value,b=x.values[x.values.length-1].value;return {...x,delta:Number((b-a).toFixed(1)),improved:x.direction==="lower"?b<a:b>a};});
   const latestSwing=swingHistory[swingHistory.length-1];
   const latestFindings=latestSwing?.findings||[];
   const swingBenchmarks=[
    {name:"Head horizontal movement",label:"Head control",target:12,good:"lower",tip:"Practise slow swings while keeping balance. Allow a natural head turn rather than locking your head still."},
    {name:"Pelvis horizontal movement",label:"Pelvis balance",target:16,good:"lower",tip:"Rehearse a centred turn and avoid sliding laterally. Film from the same camera position."},
    {name:"Address knee flex",label:"Setup posture",target:25,good:"range",min:8,max:45,tip:"Set up in a comfortable athletic posture with a soft knee bend. Avoid forcing a particular angle."},
    {name:"Address spine inclination",label:"Spine setup",target:35,good:"range",min:15,max:45,tip:"Practise a comfortable hip hinge and check that the camera is level and side-on."},
    {name:"Spine-angle change",label:"Posture stability",target:18,good:"lower",tip:"Make five slow rehearsals and review whether your posture changes abruptly through transition and impact."}
   ];
   const swingScores=swingBenchmarks.map(m=>{const f=latestFindings.find(x=>x.name===m.name);const v=parse(f?.value);if(v===null)return {...m,value:null,score:null};let score;if(m.good==="range"){const centre=(m.min+m.max)/2;const halfRange=(m.max-m.min)/2;const distance=v>=m.min&&v<=m.max?Math.abs(v-centre)/halfRange:1+Math.min(Math.abs(v-m.min),Math.abs(v-m.max))/halfRange;score=distance<=0.025?100:distance<=0.05?98:distance<=0.1?95:distance<=0.25?90:distance<=0.45?82:distance<=0.7?74:distance<=1?65:Math.max(0,65-(distance-1)*45);}else{const ratio=v/m.target;score=ratio<=0.05?100:ratio<=0.1?98:ratio<=0.15?95:ratio<=0.35?90:ratio<=0.55?82:ratio<=0.75?74:ratio<=1?65:Math.max(0,65-(ratio-1)*50);}return {...m,value:v,score:Math.round(score)};}).filter(m=>m.score!==null);
   const swingLevelScore=swingScores.length?Math.round(Math.pow(swingScores.reduce((n,m)=>n*Math.max(1,m.score),1),1/swingScores.length)):null;
   const allSwingSkillsMeasured=swingScores.length===swingBenchmarks.length;
   const allSwingSkillsPro=allSwingSkillsMeasured&&swingScores.every(m=>m.score>=98);
   const swingLevels=[{name:"Rookie",min:0,max:39},{name:"Beginner",min:40,max:59},{name:"Intermediate",min:60,max:79},{name:"Advanced",min:80,max:94},{name:"Pro",min:98,max:100}];
   const swingLevel=swingLevelScore===null?null:swingLevels.slice().reverse().find(l=>swingLevelScore>=l.min&&(l.name!=="Pro"||allSwingSkillsPro))||swingLevels[0];
   const nextSwingLevel=swingLevel?swingLevels[swingLevels.indexOf(swingLevel)+1]:null;
   const levelProgress=swingLevelScore===null?0:nextSwingLevel?Math.round((swingLevelScore-swingLevel.min)/(nextSwingLevel.min-swingLevel.min)*100):100;
   const swingFocus=[...swingScores].sort((a,b)=>a.score-b.score).slice(0,3);

   const insightCards=[
    {title:"Driving",value:shots.some(s=>s.club==="Driver")?Math.round(shots.filter(s=>s.club==="Driver").reduce((n,s)=>n+Number(s.carry??s.distance??0),0)/shots.filter(s=>s.club==="Driver").length)+"m":"Not recorded",detail:shots.some(s=>s.club==="Driver")?"Average recorded driver carry/distance":"Record a few driver shots to unlock this insight.",tip:"Use a consistent pre-shot routine. Practise 5 balanced swings at 70–80% effort, focusing on a predictable start direction before chasing extra distance."},
    {title:"Putting",value:putts.length?Math.round(made/putts.length*100)+"% made":"Not recorded",detail:putts.length?made+" made from "+putts.length+" logged putts":"Log made and missed putts in Putting Lab.",tip:"Do a short-putt gate drill for start line, then a distance ladder from 5, 8 and 10 metres for pace control."},
    {title:"Accuracy",value:shots.length?Math.round(straight/shots.length*100)+"% straight":"Not recorded",detail:shots.length?straight+" straight shots from "+shots.length+" tracked":"Record shot shape in Shot Tracker.",tip:"Align the clubface to an intermediate target first, then set your feet. Track start direction and curve separately; this percentage is only a simple recorded-shot indicator."},
    {title:"Swing Coach",value:swingImproving.length?swingImproving.filter(x=>x.improved).length+" improving":"Need another video",detail:swingImproving.length?swingImproving.map(x=>x.label+": "+(x.improved?"better":x.delta===0?"steady":"changed")).join(" · "):"Submit two comparable Swing Studio videos to see movement trends.",tip:"Film from the same camera angle and distance. Pick one coaching checkpoint, rehearse it slowly, then submit another video to compare the measurement."}
   ];
   return <>
    <div className="stats-grid">
     <div className="stat"><span>Rounds</span><strong>{rounds.length}</strong></div>
     <div className="stat"><span>Shots</span><strong>{shots.length}</strong></div>
     <div className="stat"><span>Putts</span><strong>{putts.length}</strong></div>
     <div className="stat"><span>Swing videos</span><strong>{swingHistory.length}</strong></div>
    </div>
    <Card title={chartTitle}>
     <p className="muted">{scorePoints.length>=2?"Each point is a saved round. A lower score relative to par is better.":trackedSwing?"The line tracks the same Swing Coach measurement across your saved videos. Keep camera position consistent.":"Record at least two rounds or submit two comparable swing videos to create your progress line."}</p>
     {chart.length>=2?<div style={{width:"100%",overflowX:"auto"}}><svg viewBox="0 0 680 190" role="img" aria-label={chartTitle+" line graph"} style={{width:"100%",minWidth:300,height:"auto",display:"block"}}><line x1="36" y1="152" x2="644" y2="152" stroke="var(--border)"/><line x1="36" y1="20" x2="36" y2="152" stroke="var(--border)"/><polyline points={poly} fill="none" stroke="var(--green)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{pts.map((p,i)=><g key={i}><circle cx={p.x} cy={p.y} r="5" fill="var(--green)"/><text x={p.x} y={p.y-10} fill="#f1f5f0" fontSize="11" textAnchor="middle">{chart[i].value}</text><text x={p.x} y="173" fill="var(--muted)" fontSize="10" textAnchor="middle">{i+1}</text></g>)}<text x="36" y="187" fill="var(--muted)" fontSize="10">Earlier</text><text x="644" y="187" fill="var(--muted)" fontSize="10" textAnchor="end">Latest</text></svg></div>:<p className="muted">Your graph will appear here after more results have been recorded.</p>}
    </Card>
    <div className="stats-grid">
     {insightCards.map(card=><div className="stat" key={card.title}><span>{card.title}</span><strong style={{fontSize:22}}>{card.value}</strong><p className="muted">{card.detail}</p><p style={{fontSize:12,lineHeight:1.55}}><strong>How to improve:</strong> {card.tip}</p></div>)}
    </div>
    <Card title="Which club should you improve?">
     {clubToImprove?<><div className="list-row"><strong style={{fontSize:19}}>{clubToImprove.club}</strong><strong>{clubToImprove.missRate!==null?Math.round(clubToImprove.missRate*100)+"% not straight":clubToImprove.spread+"m distance spread"}</strong></div><p className="muted">Based on {clubToImprove.count} recorded shots{clubToImprove.shapedCount?" with "+clubToImprove.shapedCount+" shot-shape entries":""}. This is a practice flag, not proof that the club is faulty.</p><p><strong>Practice idea:</strong> Hit 10 balls with {clubToImprove.club} to one wide target. Record the shape of every shot and note whether the miss starts left, right, short or long. Focus on a repeatable start line before changing your swing.</p><p className="muted">The app prioritises the highest non-straight-shot rate when shot shapes are recorded; otherwise it uses the widest recorded distance spread. More shots make this recommendation more reliable.</p></>:<p>Record at least two shots with the same club in Shot Tracker. Add the shot shape as well to let Wong’s Golf identify which club has the most off-line shots.</p>}
     <div className="table-wrap"><table><thead><tr><th>Club</th><th>Shots</th><th>Avg carry</th><th>Off-line</th></tr></thead><tbody>{CLUBS.map(club=>{const group=shots.filter(s=>s.club===club);const shaped=group.filter(s=>s.shape);const off=shaped.filter(s=>s.shape!=="Straight").length;const distances=group.map(s=>Number(s.carry??s.distance)).filter(n=>n>0);return <tr key={club}><td>{club}</td><td>{group.length}</td><td>{distances.length?Math.round(distances.reduce((a,b)=>a+b,0)/distances.length)+"m":"—"}</td><td>{shaped.length?Math.round(off/shaped.length*100)+"%":"—"}</td></tr>;})}</tbody></table></div>
    </Card>
    <Card title="Swing Coach skill seeds">
     <p className="muted">Each measured swing skill gets its own level and progress to the next level. These ratings update from your latest Swing Coach video.</p>
     {!swingScores.length?<p>Submit a Swing Coach video with your full body visible to generate your skill seeds.</p>:<>
      <div className="list-row" style={{display:"block",padding:"14px 0",marginBottom:8}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}><strong>Overall swing category</strong><strong>{swingLevel?.name||"Rookie"} · {swingLevelScore}%</strong></div><div style={{height:10,background:"var(--line,#e5e7eb)",borderRadius:99,overflow:"hidden",margin:"9px 0"}}><div style={{height:"100%",width:swingLevelScore+"%",background:"var(--accent,#b7d96b)",borderRadius:99}}/></div><p className="muted">{nextSwingLevel?levelProgress+"% of the way to "+nextSwingLevel.name: "Highest category reached"} · Strict combined score across {swingScores.length} of {swingBenchmarks.length} measured swing skills. Overall score uses a geometric mean, so weaker skills pull it down; Pro requires all five skills measured and every skill at 98% or higher.</p></div>
      {swingScores.map(m=>{const level=swingLevels.slice().reverse().find(l=>m.score>=l.min)||swingLevels[0];const next=swingLevels[swingLevels.indexOf(level)+1];const progress=next?Math.round((m.score-level.min)/(next.min-level.min)*100):100;return <div className="list-row" key={m.name} style={{display:"block",padding:"14px 0"}}>
       <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}><strong>{m.label}</strong><strong>{level.name} · {m.score}%</strong></div>
       <div style={{height:8,background:"var(--line,#e5e7eb)",borderRadius:99,overflow:"hidden",margin:"9px 0"}}><div style={{height:"100%",width:m.score+"%",background:"var(--accent,#b7d96b)",borderRadius:99}}/></div>
       <p className="muted">{next?progress+"% of the way from "+level.name+" to "+next.name:"Top level reached"} · Latest measurement: {m.value}{m.name.includes("inclination")||m.name.includes("flex")||m.name.includes("change")?"°":"%"}.</p>
       <p className="muted"><strong>How to improve:</strong> {m.tip}</p>
      </div>;})}
      <p className="muted">Harder level standards: Rookie 0–39 · Beginner 40–59 · Intermediate 60–79 · Advanced 80–97 · Pro 98–100. Pro requires near-perfect measurements across the measured skills. These are coaching estimates from simplified 2D pose measurements, not official golf rankings. Putting and ball-flight performance need their own recorded results and cannot be judged from a full-swing video.</p>
     </>}
    </Card>
    <Card title="Swing Coach movement trends">
     {swingImproving.length?swingImproving.map(x=><div className="list-row" key={x.name}><span><strong>{x.label}</strong><small className="muted" style={{display:"block"}}>{x.values.length} comparable videos · {x.direction==="lower"?"lower is the target direction":"higher is the target direction"}</small></span><strong>{x.improved?"Improving":x.delta===0?"Unchanged":"Needs review"} · {x.delta>0?"+":""}{x.delta}{x.unit}</strong></div>):<p className="muted">Submit another Swing Studio video using the same camera view to compare head movement, pelvis movement, setup knee flex and spine stability over time.</p>}
     <p className="muted">These are 2D pose estimates, not a full biomechanical assessment. Camera angle, distance and visibility affect the measurements.</p>
    </Card>
    <Card title="Ways to improve your game">
     <div className="list-row"><span><strong>Driving</strong><p className="muted">Practise start line and balanced tempo before adding speed.</p></span><strong>10 balls</strong></div>
     <div className="list-row"><span><strong>Approach accuracy</strong><p className="muted">Pick a safe target zone and track left/right and short/long misses by iron.</p></span><strong>10 balls</strong></div>
     <div className="list-row"><span><strong>Putting</strong><p className="muted">Combine short-putt gate work with a distance-control ladder.</p></span><strong>15 min</strong></div>
     <div className="list-row"><span><strong>Scoring</strong><p className="muted">After each round, record total putts and score to par to reveal where shots are being lost.</p></span><strong>Every round</strong></div>
     <Button onClick={()=>setTab("Practice")}>Open personalised practice plan</Button>
    </Card>
    <Card title="Export your progress"><Button onClick={backup}><Download size={17}/> Download backup</Button></Card>
   </>;
  })()}
 </>;

 else if(tab==="Practice") page=<>
  <h2>Practice Centre</h2>
  <p className="muted">Choose a priority to open its coaching guide. Track your practice completion and compare your measured swing results over time.</p>
  {data.swingPractice&&<Card title="Swing Studio results history"><p className="muted">Every submitted analysis is saved here. Matching measurements show how your numbers have changed between recordings.</p>{(data.swingPractice.history||[{source:data.swingPractice.source,updatedAt:data.swingPractice.updatedAt,findings:data.swingPractice.findings||[],drillCount:(data.swingPractice.drills||[]).length}]).slice().reverse().map((result,i)=>{const prior=(data.swingPractice.history||[]).filter(x=>new Date(x.updatedAt||0)<new Date(result.updatedAt||0)).slice(-1)[0];return <div className="list-row" key={result.updatedAt||i} style={{display:"block"}}><strong>{result.source||"Swing Studio"}</strong><p className="muted">{result.updatedAt?new Date(result.updatedAt).toLocaleString():""}</p>{result.findings?.length?result.findings.map((finding,j)=>{const before=prior?.findings?.find(x=>x.name===finding.name);const a=before?parseFloat(String(before.value||"").replace(/[^0-9.+-]/g,"")):NaN;const b=parseFloat(String(finding.value||"").replace(/[^0-9.+-]/g,""));const delta=Number.isFinite(a)&&Number.isFinite(b)?b-a:null;return <p key={finding.name||j}><strong>{finding.name||"Swing finding"}:</strong> {finding.value||"—"}{finding.note?" · "+finding.note:""}{delta!==null?<span className="muted"> · Change since previous: {delta>0?"+":""}{delta.toFixed(1)}</span>:null}</p>; }):<p className="muted">Practice priorities generated from this comparison.</p>}<p className="muted">{result.drillCount||0} practice priorities added. Changes are measurements, not automatically improvements; use the same camera angle and setup for fair comparisons.</p></div>})}</Card>}
  {data.swingPractice?.drills?.length?<><Card title="Your active improvement plan"><div className="list-row"><strong>Active priorities</strong><strong>{data.swingPractice.drills.length}</strong></div>{data.swingPractice.drills.map((drill,i)=>{const progress=Math.min(100,Math.max(0,Number(drill.progress)||0));const isOpen=expandedPractice===drill.id;const latest=(data.swingPractice.history||[]).slice().reverse().find(r=>r.updatedAt!==drill.createdAt&&r.findings?.length);return <div className="list-row" key={drill.id||i} style={{display:"block",padding:"14px 0"}}><button type="button" className="quick" aria-expanded={isOpen} onClick={()=>setExpandedPractice(isOpen?null:drill.id)} style={{width:"100%",display:"flex",justifyContent:"space-between",alignItems:"center",textAlign:"left",gap:12}}><span><strong>{i+1}. {drill.title||"Practice priority"}</strong><small style={{display:"block",marginTop:5}}>{drill.observation||"Work on this swing checkpoint."}</small></span><span>{isOpen?"−":"＋"} <small>{isOpen?"Close":"How to improve"}</small></span></button><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,marginTop:12}}><strong>Improvement since baseline</strong><strong>{Number(drill.improvementPercent||0)>0?"+":""}{Number(drill.improvementPercent||0)}%</strong></div><p className="muted">{drill.metricName?("Baseline: "+(drill.baselineValue??"—")+ " "+(drill.unit||"")+" · Latest: "+(drill.latestValue??drill.baselineValue??"—")+" "+(drill.unit||"")):"This older priority has no saved measurement baseline yet. A new Swing Lab analysis will establish one."}</p>{drill.metricName&&Number(drill.improvementPercent)<0?<p className="muted">The measurement moved {Math.abs(Number(drill.improvementPercent))}% away from the target. Try the drill and record another swing.</p>:<p className="muted">Percentage change from your first measured swing for this priority. The bar shows progress toward the target measurement.</p>}<div style={{height:7,background:"var(--line,#e5e7eb)",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:progress+"%",background:"var(--accent,#b7d96b)",borderRadius:99}}/></div>{isOpen&&<div style={{marginTop:14,padding:14,borderRadius:12,background:"var(--surface,rgba(127,127,127,.08))"}}><h3>How to get better at {drill.title||"this priority"}</h3><p><strong>What the analysis noticed:</strong> {drill.observation||"This is an area to monitor in your swing."}</p><p><strong>Your practice drill:</strong> {drill.drill||"Make five slow, controlled rehearsals, then film another swing from the same camera position."}</p><p><strong>How to practise it:</strong></p><ol><li>Start with 5 slow rehearsals, focusing only on this movement. Do not force an uncomfortable position.</li><li>Make 5 swings at half speed, keeping the same camera angle and distance.</li><li>Record another 5–15 second clip and submit it in Swing Studio.</li><li>Compare the new measurement with your saved baseline and repeat the drill if the movement is still inconsistent.</li></ol><p><strong>How to measure improvement:</strong> After each new Swing Lab video, the app recalculates this percentage from the matching body measurement. Record from the same camera position and view. This is an estimate toward the selected movement target, not a full biomechanical assessment.</p>{drill.baselineFindings?.length?<><strong>Measurements when this drill was added</strong>{drill.baselineFindings.map((f,j)=><p key={f.name||j}>{f.name}: {f.value||"—"}</p>)}</>:<p className="muted">No numerical baseline was supplied for this priority. Submit another analysis from the same view to start a measurement comparison.</p>}{latest?.findings?.length?<><strong>Most recent measured results</strong>{latest.findings.map((f,j)=><p key={f.name||j}>{f.name}: {f.value||"—"}</p>)}</>:null}<p className="muted">Added {drill.createdAt?new Date(drill.createdAt).toLocaleDateString():"recently"} · {drill.source||"Swing Studio"}</p></div>}</div>})}<p className="muted">A priority stays active until its completion reaches 100%. New Swing Studio submissions add priorities without resetting unfinished progress.</p></Card></>:<Card title="Your personalised practice plan"><p>All current drills are complete, or you have not submitted a swing yet. Submit another swing in Swing Studio to add fresh priorities.</p><Button onClick={()=>setTab("Swing Studio")}>Open Swing Studio</Button></Card>}
  <Card title="Your goal"><p>{data.goal}</p><Button onClick={()=>setTab("Profile")}>Change goal</Button></Card>
 </>;

 else if(tab==="Profile") page=<>
  <h2>Player Profile</h2><Card title="Your details"><Field label="Player name"><input value={data.name} onChange={e=>update({name:e.target.value})}/></Field><Field label="Golf goal"><select value={data.goal} onChange={e=>update({goal:e.target.value})}>{["Improve consistency","Hit longer drives","Stop slicing","Improve putting","Lower my handicap","Improve iron accuracy"].map(g=><option key={g}>{g}</option>)}</select></Field></Card><Card title="Data management"><Button onClick={backup}>Download backup</Button><Button onClick={()=>{if(confirm("Delete all records?")){setData(initial);localStorage.removeItem("wongs-golf-data");}}}>Reset data</Button></Card>
 </>;

 return <div className="app-shell">
  <header className="topbar"><div className="logo-mark">WG</div><div className="brand"><strong>WONGS <span>GOLF</span></strong><small>PERSONAL PERFORMANCE CLUB</small></div></header>
  <div className="layout">
   <aside className="sidebar"><span className="side-label">YOUR GOLF CENTRE</span>{nav.map(([name,Icon])=><button key={name} className={tab===name?"nav-item selected":"nav-item"} onClick={()=>setTab(name)}><Icon size={18}/>{name}</button>)}</aside>
   <main className="content">{page}</main>
  </div>
  {message&&<div className="toast">{message}</div>}
  <nav className="mobile-nav">{nav.filter(([name])=>["Dashboard","Simulator","Swing Studio","Shot Tracker","Golf GPS"].includes(name)).map(([name,Icon])=><button key={name} className={tab===name?"mobile-selected":""} onClick={()=>setTab(name)}><Icon size={19}/><span>{name==="Dashboard"?"Home":name==="Simulator"?"Sim":name==="Swing Studio"?"Swing":name==="Shot Tracker"?"Shots":"GPS"}</span></button>)}</nav>
 </div>;
}

createRoot(document.getElementById("root")).render(<App/>);
