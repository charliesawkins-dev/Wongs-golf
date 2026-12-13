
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
 const [aiMessages,setAiMessages] = useState([{role:"assistant",content:"Hi! I’m Wong’s AI Caddie. Ask me about your swing, clubs, putting, golf rules or course strategy."}]);
 const [aiInput,setAiInput] = useState("");
 const [aiLoading,setAiLoading] = useState(false);
 const AI_API_URL = import.meta.env.VITE_AI_API_URL;

 useEffect(()=>{localStorage.setItem("wongs-golf-data",JSON.stringify(data));},[data]);
 useEffect(()=>{if("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("./sw.js").catch(()=>{});},[]);

 const update = changes => setData(old=>({...old,...changes}));
 const notify = text => {setMessage(text);setTimeout(()=>setMessage(""),3000);};
 const avg = (arr,key)=>arr.length?Math.round(arr.reduce((n,x)=>n+Number(x[key]||0),0)/arr.length):0;
 const longest = data.shots.length?Math.max(...data.shots.map(s=>Number(s.distance))):0;

 function askAboutPage(topic){setAiInput(topic);setTab("AI Caddie");}

 async function askCaddie(e){
  e.preventDefault();
  const question=aiInput.trim();
  if(!question||aiLoading)return;
  const next=[...aiMessages,{role:"user",content:question+"\n\nGolfer context: "+JSON.stringify({name:data.name,goal:data.goal,shots:data.shots.slice(-30),rounds:data.rounds.slice(-10),putts:data.putts.slice(-30)})}];
  setAiMessages(next);setAiInput("");setAiLoading(true);
  if(!AI_API_URL){setAiMessages([...next,{role:"assistant",content:"I’m ready to help! The AI connection still needs to be switched on. The website code is in place, but the secure AI service must be deployed and its URL added as VITE_AI_API_URL. Your API key should only be stored as a server secret, never in this website."}]);setAiLoading(false);return;}
  try{
   const response=await fetch(AI_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:next.slice(-12),context:{name:data.name,goal:data.goal,shots:data.shots.slice(-20),rounds:data.rounds.slice(-8),putts:data.putts.slice(-20)}})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"The AI service could not respond.");
   setAiMessages([...next,{role:"assistant",content:result.reply||"Sorry, I couldn’t form a reply. Try asking another way."}]);
  }catch(error){setAiMessages([...next,{role:"assistant",content:`I couldn’t reach the AI service: ${error.message}`}]);}
  finally{setAiLoading(false);}
 }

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

 const nav=[["Dashboard",Home],["AI Caddie",MessageCircle],["Simulator",Gamepad2],["Swing Studio",Activity],["Net Launch Monitor",Gauge],["Shot Tracker",Target],["Club Distances",Gauge],["Golf GPS",MapPin],["Putting",CircleDot],["Scorecards",Flag],["Statistics",ChartNoAxesCombined],["Practice",Activity],["Profile",Settings]];
 const Card=({title,children})=><section className="card"><h3>{title}</h3>{children}</section>;
 const Field=({label,children})=><label className="field">{label}{children}</label>;
 const Button=({children,...props})=><button className="btn" {...props}>{children}</button>;

 let page;

 if(tab==="Simulator") page=<><GolfSimulator shots={data.shots} aiUrl={AI_API_URL}/></>;

 else if(tab==="Net Launch Monitor") page=<LaunchMonitor onSaveShot={shot=>{update({shots:[...data.shots,{id:Date.now(),...shot}]});notify("Launch monitor shot saved!");}}/>;

 else if(tab==="AI Caddie") page=<>
  <h2>Wong’s AI Caddie</h2><p>Your golf companion for practice, strategy and improvement.</p>
  <Card title="Ask your golf question">
   <div className="ai-chat" aria-live="polite">{aiMessages.map((m,i)=><div key={i} className={`ai-message ${m.role==="user"?"ai-user":"ai-assistant"}`}><span>{m.role==="user"?"YOU":"WONG’S AI CADDIE"}</span><p>{m.content}</p></div>)}{aiLoading&&<div className="ai-message ai-assistant"><span>WONG’S AI CADDIE</span><p>Thinking…</p></div>}</div>
   <form className="ai-form" onSubmit={askCaddie}><textarea value={aiInput} onChange={e=>setAiInput(e.target.value)} placeholder="e.g. How can I stop slicing my driver?" rows="3" maxLength="2000"/><Button type="submit" disabled={aiLoading||!aiInput.trim()}><MessageCircle size={17}/> {aiLoading?"Thinking…":"Ask Wong’s AI"}</Button></form>
   {!AI_API_URL&&<p className="muted">AI setup required: deploy the secure service and configure VITE_AI_API_URL. Never paste an API key into this page.</p>}
  </Card>
  <Card title="What can I help with?"><div className="quick-grid">{["Fix my slice","Improve my putting","Choose the right club","Explain golf rules"].map(q=><button className="quick" key={q} onClick={()=>setAiInput(q)}><MessageCircle size={20}/><span>{q}</span></button>)}</div></Card>
 </>;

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

 else if(tab==="Swing Studio") page=<SwingStudio aiUrl={AI_API_URL} playerName={data.name} goal={data.goal} shots={data.shots} onPracticeUpdate={plan=>{setData(old=>{const previous=old.swingPractice?.drills||[];const history=old.swingPractice?.history||[];const timestamp=plan.updatedAt||new Date().toISOString();const findings=plan.findings||[];const metricDefs=[{key:"head",name:"Head horizontal movement",unit:"% of frame width",direction:"lower",target:12,match:/head/i},{key:"pelvis",name:"Pelvis horizontal movement",unit:"% of frame width",direction:"lower",target:16,match:/pelvis|hip midpoint|lateral.*frame/i},{key:"knee",name:"Address knee flex",unit:"°",direction:"higher",target:8,match:/knee flex/i},{key:"spine",name:"Address spine inclination",unit:"°",direction:"lower",target:45,match:/spine|forward inclination/i},{key:"spineChange",name:"Spine-angle change",unit:"°",direction:"lower",target:18,match:/spine.*change|inclination changes/i}];const numberFor=name=>{const found=findings.find(f=>f.name===name);const match=String(found?.value||"").match(/[-+]?\\d*\\.?\\d+/);return match?Number(match[0]):null;};const updated=previous.map(drill=>{let def=metricDefs.find(x=>x.key===drill.metricKey);if(!def)def=metricDefs.find(x=>x.match.test((drill.title||"")+" "+(drill.observation||"")));if(!def)return drill;const current=numberFor(def.name);if(current===null)return drill;const baseline=Number.isFinite(Number(drill.baselineValue))&&drill.baselineValue!==null?Number(drill.baselineValue):current;const target=Number.isFinite(Number(drill.targetValue))?Number(drill.targetValue):def.target;const raw=def.direction==="higher"?(current-baseline)/(target-baseline||1)*100:(baseline-current)/(baseline-target||1)*100;const change=baseline===0?0:(def.direction==="higher"?(current-baseline)/Math.abs(baseline)*100:(baseline-current)/Math.abs(baseline)*100);return {...drill,metricKey:def.key,metricName:def.name,unit:def.unit,direction:def.direction,targetValue:target,baselineValue:baseline,latestValue:current,progress:Math.max(0,Math.min(100,Math.round(raw))),improvementPercent:Math.round(change*10)/10,measuredAt:timestamp,baselineFindings:drill.baselineFindings||findings};});const additions=(plan.drills||[]).filter(drill=>!updated.some(oldDrill=>oldDrill.metricKey&&oldDrill.metricKey===drill.metricKey)).map((drill,i)=>{const def=metricDefs.find(x=>x.key===drill.metricKey)||drill;const baseline=numberFor(def.metricName);return {...drill,id:`swing-${Date.now()}-${i}`,progress:0,improvementPercent:0,baselineValue:baseline,latestValue:baseline,baselineFindings:findings,source:plan.source,createdAt:timestamp};});const active=[...updated,...additions].filter(drill=>Number(drill.progress||0)<100);const result={source:plan.source||"Swing Studio",updatedAt:timestamp,findings,drillCount:(plan.drills||[]).length,improvements:updated.filter(d=>d.metricName).map(d=>({title:d.title,progress:d.progress,improvementPercent:d.improvementPercent,latestValue:d.latestValue}))};return {...old,swingPractice:{...plan,history:[...history,result],drills:active}};});notify("Swing analysed. Your measured improvement has been updated from this video.");}}/>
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
   <main className="content">{tab!=="AI Caddie"&&tab!=="Simulator"&&tab!=="Swing Studio"&&<div className="card ai-global"><div><h3><Sparkles size={17}/> Wong’s AI coach</h3><p>Get advice based on your saved golf data and the section you are viewing.</p></div><button className="btn" onClick={()=>askAboutPage("I am on the "+tab+" section. Help me use this feature to improve my golf. My profile and saved performance data: "+JSON.stringify({goal:data.goal,shots:data.shots.slice(-30),rounds:data.rounds.slice(-10),putts:data.putts.slice(-30),gps,weather}))}>Ask AI about this</button></div>}{page}</main>
  </div>
  {message&&<div className="toast">{message}</div>}
  <nav className="mobile-nav">{nav.filter(([name])=>["Dashboard","AI Caddie","Simulator","Swing Coach","Shot Tracker","Golf GPS"].includes(name)).map(([name,Icon])=><button key={name} className={tab===name?"mobile-selected":""} onClick={()=>setTab(name)}><Icon size={19}/><span>{name==="Dashboard"?"Home":name==="AI Caddie"?"AI":name==="Simulator"?"Sim":name==="Swing Studio"?"Swing":name==="Shot Tracker"?"Shots":"GPS"}</span></button>)}</nav>
 </div>;
}

createRoot(document.getElementById("root")).render(<App/>);
