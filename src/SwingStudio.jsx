import React from "react";
import { Activity, Trophy } from "lucide-react";
import SwingCoach from "./SwingCoach.jsx";
import SwingCompare from "./SwingCompare.jsx";

export default function SwingStudio({aiUrl,playerName,goal,shots}) {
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
   <SwingCoach aiUrl={aiUrl} playerName={playerName} goal={goal} shots={shots}/>
  </section>
  <section className="card">
   <h3><Trophy size={18}/> 2. Pro Comparison — find what to work on</h3>
   <p className="muted">Then compare a similar-angle Rory clip with your swing. The report highlights the biggest measurable differences and suggests practice drills.</p>
   <SwingCompare/>
  </section>
 </section>;
}
