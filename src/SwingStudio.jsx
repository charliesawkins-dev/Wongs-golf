import React from "react";
import { Activity, Trophy } from "lucide-react";
import SwingCoach from "./SwingCoach.jsx";
import SwingCompare from "./SwingCompare.jsx";

export default function SwingStudio({aiUrl,playerName,goal,shots,onPracticeUpdate}) {
 return <section className="swing-studio">
  <header className="card">
   <span className="eyebrow">WONG'S GOLF PERFORMANCE LAB</span>
   <h2>Wong's Swing Studio</h2>
   <p>One place to analyse your swing, compare it with Rory McIlroy, understand your biggest opportunities and get practical drills to work on.</p>
   <div className="quick-grid">
    <div className="quick"><Activity size={22}/><span>Analyse your own movement</span></div>
    <div className="quick"><Trophy size={22}/><span>Compare against Rory</span></div>
   </div>
  </header>
  <section className="card">
   <h3><Activity size={18}/> 1. Swing Coach — understand your own swing</h3>
   <p className="muted">Start here to establish your movement baseline and receive coaching checkpoints from your video.</p>
   <SwingCoach aiUrl={aiUrl} playerName={playerName} goal={goal} shots={shots} onReport={report=>onPracticeUpdate?.({source:'Swing Lab',updatedAt:new Date().toISOString(),club:report.swingType,view:report.view,handedness:report.handedness,drills:report.advice.slice(0,4).map((text,i)=>({title:'Priority '+(i+1),observation:text,drill:i===0?'Make 5 slow, controlled rehearsals. Film another swing from the same camera position and check whether this movement changes.':'Practise 5 deliberate swings focusing on this checkpoint, then re-record and compare.'})),findings:report.findings})}/>
  </section>
  <section className="card">
   <h3><Trophy size={18}/> 2. Pro Comparison — find what to work on</h3>
   <p className="muted">Then compare a similar-angle Rory clip with your swing. The report highlights the biggest measurable differences and suggests practice drills.</p>
   <SwingCompare onReport={report=>onPracticeUpdate?.({source:'Rory comparison',updatedAt:new Date().toISOString(),view:'Comparison',drills:report.practicePlan,findings:[{name:"Spine inclination",value:report.you.metrics.spine.toFixed(1)+"°",note:"Rory reference: "+report.pro.metrics.spine.toFixed(1)+"°"},{name:"Knee flex",value:report.you.metrics.knee.toFixed(1)+"°",note:"Rory reference: "+report.pro.metrics.knee.toFixed(1)+"°"},{name:"Shoulder/hip separation",value:report.you.metrics.separation.toFixed(1)+"°",note:"Rory reference: "+report.pro.metrics.separation.toFixed(1)+"°"},{name:"Head movement",value:report.you.metrics.head.toFixed(1)+"% frame",note:"Rory reference: "+report.pro.metrics.head.toFixed(1)+"% frame"},{name:"Pelvis movement",value:report.you.metrics.pelvis.toFixed(1)+"% frame",note:"Rory reference: "+report.pro.metrics.pelvis.toFixed(1)+"% frame"},{name:"Wrist travel",value:report.you.metrics.wristY.toFixed(1)+"% frame",note:"Rory reference: "+report.pro.metrics.wristY.toFixed(1)+"% frame"}]})}/>
  </section>
 </section>;
}
