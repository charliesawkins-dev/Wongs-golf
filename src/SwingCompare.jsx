import React, { useEffect, useRef, useState } from "react";
import { Activity, CheckCircle2, LoaderCircle, Trophy, Upload, Video } from "lucide-react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const WASM_URL = `${import.meta.env.BASE_URL}mediapipe/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const angle=(a,b,c)=>{const x={x:a.x-b.x,y:a.y-b.y},y={x:c.x-b.x,y:c.y-b.y};const d=Math.hypot(x.x,x.y)*Math.hypot(y.x,y.y);return d?Math.acos(clamp((x.x*y.x+x.y*y.y)/d,-1,1))*180/Math.PI:null;};
function poseMetrics(points, mirror=false){
 const p=mirror?points.map(x=>x?{...x,x:1-x.x}:x):points;
 const l=[p[11],p[12],p[23],p[24],p[25],p[26],p[27],p[28]];
 if(!l.every(x=>x&&(x.visibility??1)>.2))return null;
 const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const sh=mid(p[11],p[12]), hip=mid(p[23],p[24]);
 const shoulder=Math.atan2(p[12].y-p[11].y,p[12].x-p[11].x)*180/Math.PI;
 const hips=Math.atan2(p[24].y-p[23].y,p[24].x-p[23].x)*180/Math.PI;
 const wrists=[p[15],p[16]].filter(x=>x&&(x.visibility??1)>.15);
 return {spine:Math.atan2(Math.abs(sh.x-hip.x),Math.abs(hip.y-sh.y))*180/Math.PI,
 knee:avg([angle(p[23],p[25],p[27]),angle(p[24],p[26],p[28])].filter(Number.isFinite).map(x=>180-x)),
 shoulder,hip:hips,separation:Math.abs(shoulder-hips),
 head:p[0]&&(p[0].visibility??1)>.15?p[0].x:sh.x,
 pelvis:hip.x,wristY:wrists.length?avg(wrists.map(x=>x.y)):sh.y,
 visibility:avg(l.map(x=>x.visibility??1))};
}
function seek(video,t){return new Promise((resolve,reject)=>{if(Math.abs(video.currentTime-t)<.02&&video.readyState>=2)return resolve();const timer=setTimeout(()=>{clean();reject(Error("Video seek timed out. Try an MP4 (H.264) copy."));},7000);const done=()=>{clean();resolve();},fail=()=>{clean();reject(Error("The browser could not decode this video."));};const clean=()=>{clearTimeout(timer);video.removeEventListener("seeked",done);video.removeEventListener("error",fail);};video.addEventListener("seeked",done,{once:true});video.addEventListener("error",fail,{once:true});video.currentTime=t;});}
function ready(v){if(v.readyState>=2&&v.videoWidth)return Promise.resolve();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{clean();reject(Error("Video preview did not load. Try MP4 (H.264)."));},12000);const done=()=>{clean();resolve();},fail=()=>{clean();reject(Error("This video format is not supported by your browser."));},clean=()=>{clearTimeout(timer);v.removeEventListener("loadeddata",done);v.removeEventListener("error",fail);};v.addEventListener("loadeddata",done,{once:true});v.addEventListener("error",fail,{once:true});});}
async function scan(video,model,mirror,onProgress){
 await ready(video);
 if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>45)throw Error("Use a reference clip between 1 and 45 seconds.");
 const canvas=document.createElement("canvas"),scale=Math.min(1,960/video.videoWidth);
 canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Could not prepare video frames.");
 const step=Math.max(.12,video.duration/100),samples=[];
 for(let t=0,i=0;t<video.duration;t+=step,i++){
  onProgress(Math.round(t/video.duration*100));
  await seek(video,Math.min(t,video.duration-.04));ctx.drawImage(video,0,0,canvas.width,canvas.height);
  // Treat each decoded sample as a still image; no VIDEO graph timestamps are used.
  const points=model.detect(canvas).landmarks?.[0];if(!points)continue;
  const m=poseMetrics(points,mirror);if(m)samples.push(m);
 }
 if(samples.length<5)throw Error("Too few clear body frames. Use a clip with the golfer's full body visible, a steady camera and good lighting.");
 const keys=["spine","knee","separation","head","pelvis","wristY"];
 const result={samples:samples.length,confidence:avg(samples.map(x=>x.visibility)),metrics:{}};
 for(const key of keys){
  const vals=samples.map(x=>x[key]).filter(Number.isFinite);
  result.metrics[key]=key==="head"||key==="pelvis"||key==="wristY"?(Math.max(...vals)-Math.min(...vals))*100:avg(vals);
 }
 result.rotation={shoulder:Math.max(...samples.map(x=>x.shoulder))-Math.min(...samples.map(x=>x.shoulder)),hip:Math.max(...samples.map(x=>x.hip))-Math.min(...samples.map(x=>x.hip))};
 return result;
}
function coachingPlan(report){
 const a=report.pro.metrics,b=report.you.metrics,plans=[];
 const add=(title,observation,drill)=>plans.push({title,observation,drill});
 if(Math.abs(b.head-a.head)>8)add('Head movement','Your head movement range differs from Rory by '+Math.abs(b.head-a.head).toFixed(1)+'% of frame width. This alone is not a fault; check whether movement is a controlled turn or loss of posture.','Film 3 slow practice swings and pause at address, top and finish. Keep your head moving naturally while maintaining balance.');
 if(Math.abs(b.pelvis-a.pelvis)>8)add('Pelvis movement','Your pelvis movement range differs by '+Math.abs(b.pelvis-a.pelvis).toFixed(1)+'% of frame width. The 2D view cannot tell useful rotation from excessive sway.','Try 5 slow rehearsals beside a chair just outside your trail hip. Turn into the backswing without bumping it, then rehearse moving into the lead side.');
 if(Math.abs(b.separation-a.separation)>10)add('Torso and hip relationship','Your shoulder/hip line-separation proxy differs by '+Math.abs(b.separation-a.separation).toFixed(1)+'°. This is a camera-plane estimate, not a true 3D X-factor.','Make waist-high half swings. Let hips and chest turn naturally in sequence; do not force extra separation or twist into discomfort.');
 if(Math.abs(b.knee-a.knee)>12)add('Lower-body movement','Your average knee-flex estimate differs by '+Math.abs(b.knee-a.knee).toFixed(1)+'°. The clips may capture different phases, so compare matching address and impact frames before changing setup.','Rehearse 5 balanced setup positions, then make slow half swings while keeping pressure comfortable through both feet.');
 if(Math.abs(b.spine-a.spine)>10)add('Posture','Your spine-inclination estimate differs by '+Math.abs(b.spine-a.spine).toFixed(1)+'°. Camera angle and body orientation can strongly affect this number.','Record a face-on and down-the-line setup separately. Practise hinging from the hips with a comfortable neutral back rather than copying a number.');
 if(Math.abs(b.wristY-a.wristY)>12)add('Arm and hand travel','Your wrist vertical travel differs by '+Math.abs(b.wristY-a.wristY).toFixed(1)+'% of frame height. This does not directly measure wrist hinge or club position.','Rehearse slow three-quarter swings and pause halfway back and halfway through. Check that your arms stay connected to your turn without forcing the wrists.');
 if(!plans.length)add('Build a repeatable baseline','Your measured movement ranges are broadly similar in this recording. Similar numbers do not guarantee similar technique or ball striking.','Make 3 swings from the same camera position and compare setup, balance and finish consistency.');
 return plans.slice(0,4);
}
const rows=[
 ["Spine inclination","spine","°","Average forward inclination estimate"],
 ["Knee flex","knee","°","Average visible knee-flex estimate"],
 ["Shoulder/hip separation","separation","°","2D line-separation proxy"],
 ["Head movement","head","% frame","Horizontal movement range"],
 ["Pelvis movement","pelvis","% frame","Horizontal movement range"],
 ["Wrist travel","wristY","% frame","Vertical movement range"]
];
export default function SwingCompare({onReport}){
 const ref=useRef(null),mine=useRef(null),urls=useRef([]);
 const [refFile,setRefFile]=useState(null),[myFile,setMyFile]=useState(null);
 const [hand,setHand]=useState("Right-handed"),[view,setView]=useState("Down-the-line");
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState(""),[report,setReport]=useState(null);
 useEffect(()=>()=>urls.current.forEach(URL.revokeObjectURL),[]);
 function pick(e,setter){const f=e.target.files?.[0];if(!f)return;if(!f.type.startsWith("video/")){setError("Choose a video file.");return;}const url=URL.createObjectURL(f);urls.current.push(url);setter({file:f,url});setError("");setReport(null);}
 async function compare(){
  setError("");setReport(null);if(!refFile||!myFile){setError("Add both the Rory reference clip and your own swing video.");return;}
  setBusy(true);let model=null;
  try{
   setProgress("Loading local pose model…");
   const vision=await FilesetResolver.forVisionTasks(WASM_URL);
   const options={runningMode:"IMAGE",numPoses:1,minPoseDetectionConfidence:.35,minPosePresenceConfidence:.35,minTrackingConfidence:.35};
   const makeModel=async()=>{
    try{return await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:MODEL_URL,delegate:"GPU"}});}
    catch{return await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:MODEL_URL,delegate:"CPU"}});}
   };
   const rv=document.createElement("video"),mv=document.createElement("video");
   rv.src=refFile.url;mv.src=myFile.url;rv.muted=mv.muted=true;rv.playsInline=mv.playsInline=true;
   setProgress("Loading one pose tracker for both clips…");
   model=await makeModel();
   setProgress("Analysing Rory reference clip…");
   const pro=await scan(rv,model,false,p=>setProgress("Analysing Rory reference… "+p+"%"));
   setProgress("Analysing your swing with the same tracker…");
   // Reuse one IMAGE-mode graph for both clips to avoid resetting MediaPipe's
   // internal graph timestamp between separate landmarker instances.
   const you=await scan(mv,model,hand==="Left-handed",p=>setProgress("Analysing your swing… "+p+"%"));
   const nextReport={pro,you};\n    setReport(nextReport);\n    onReport?.({ ...nextReport, practicePlan:coachingPlan(nextReport) });
  }catch(e){setError(e?.message||"Comparison failed. Please try another video.");}
  finally{model?.close();setBusy(false);setProgress("");}
 }
 return <section className="swing-coach">
  <h2>Rory McIlroy Swing Comparison</h2>
  <p>Compare your movement with the Rory McIlroy reference footage you select. Both videos are analysed with the same on-device pose tracker; clips stay in your browser.</p>
  <div className="card">
   <h3><Trophy size={18}/> Rory McIlroy reference video</h3>
   <label className="field">Upload the Rory clip<input type="file" accept="video/*" onChange={e=>pick(e,setRefFile)}/></label>
   {refFile&&<><video ref={ref} src={refFile.url} controls playsInline preload="metadata" style={{width:"100%",maxHeight:300,borderRadius:10}}/><p className="muted">{refFile.file.name}</p></>}
   <p className="muted">Choose the Rory McIlroy clip you supplied. For the most accurate comparison, use one continuous swing from a single camera angle, with his full body visible. If the supplied recording contains YouTube controls, captions, cuts or several camera angles, trim it to one clear swing first.</p>
  </div>
  <div className="card">
   <h3><Video size={18}/> Your swing video</h3>
   <label className="field">Upload your swing<input type="file" accept="video/*" onChange={e=>pick(e,setMyFile)}/></label>
   {myFile&&<><video ref={mine} src={myFile.url} controls playsInline preload="metadata" style={{width:"100%",maxHeight:300,borderRadius:10}}/><p className="muted">{myFile.file.name}</p></>}
   <div className="two">
    <label className="field">Your playing hand<select value={hand} onChange={e=>setHand(e.target.value)}><option>Right-handed</option><option>Left-handed</option></select></label>
    <label className="field">Camera angle<select value={view} onChange={e=>setView(e.target.value)}><option>Down-the-line</option><option>Face-on</option></select></label>
   </div>
   <p className="muted">{hand==="Left-handed"?"Left-handed mode mirrors only your swing into a right-handed reference orientation. Rory's reference is kept in its original right-handed orientation.":"Both videos are compared in right-handed orientation."}</p>
   <button className="btn" disabled={!refFile||!myFile||busy} onClick={compare}><Activity size={17}/>{busy?"Comparing swings…":"Compare my swing with Rory"}</button>
   {busy&&<p className="muted"><LoaderCircle size={16}/> {progress}</p>}
   {error&&<p role="alert" className="muted" style={{whiteSpace:"pre-wrap"}}>{error}</p>}
  </div>
  {report&&<div className="card" aria-live="polite">
   <h3><CheckCircle2 size={18}/> Comparison results</h3>
   <p className="muted">Tracked frames — Rory: {report.pro.samples}; You: {report.you.samples}. Pose visibility — Rory: {Math.round(report.pro.confidence*100)}%; You: {Math.round(report.you.confidence*100)}%.</p>
   <div className="table-wrap"><table><thead><tr><th>Movement measure</th><th>Rory</th><th>You</th><th>Difference</th></tr></thead><tbody>
    {rows.map(([label,key,unit,note])=><tr key={key}><td><strong>{label}</strong><div className="muted">{note}</div></td><td>{report.pro.metrics[key]?.toFixed(1)}{unit}</td><td>{report.you.metrics[key]?.toFixed(1)}{unit}</td><td>{Math.abs(report.you.metrics[key]-report.pro.metrics[key]).toFixed(1)}{unit}</td></tr>)}
    <tr><td><strong>Shoulder-line rotation proxy</strong><div className="muted">2D change through the clip</div></td><td>{report.pro.rotation.shoulder.toFixed(1)}°</td><td>{report.you.rotation.shoulder.toFixed(1)}°</td><td>{Math.abs(report.you.rotation.shoulder-report.pro.rotation.shoulder).toFixed(1)}°</td></tr>
    <tr><td><strong>Hip-line rotation proxy</strong><div className="muted">2D change through the clip</div></td><td>{report.pro.rotation.hip.toFixed(1)}°</td><td>{report.you.rotation.hip.toFixed(1)}°</td><td>{Math.abs(report.you.rotation.hip-report.pro.rotation.hip).toFixed(1)}°</td></tr>
   </tbody></table></div>
   <h3 style={{marginTop:20}}>What to improve next</h3>
   <p className="muted">Practice priorities are based on the largest differences in these clips—not a claim that Rory’s numbers are automatically better. Match camera angle, distance and swing phase before acting on a measurement.</p>
   {coachingPlan(report).map((item,i)=><div className="list-row" key={item.title} style={{display:"block"}}>
    <strong>{i+1}. {item.title}</strong><p>{item.observation}</p><p><strong>Try this:</strong> {item.drill}</p>
   </div>)}
   <p className="muted">Important: these are approximate 2D pose measurements, not a professional-grade 3D biomechanical assessment. The comparison is meaningful only when both clips use a similar camera angle, distance, framing and swing type. Different camera angles, edits and screen overlays can distort results. This does not measure club path, clubface, ball strike, force or true weight transfer.</p>
  </div>}
 </section>;
}
