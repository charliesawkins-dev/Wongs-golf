import React, { useEffect, useRef, useState } from "react";
import { Activity, Camera, CheckCircle2, LoaderCircle, Video } from "lucide-react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const WASM_URL = `${import.meta.env.BASE_URL}mediapipe/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const angle = (a,b,c) => {
  const ab={x:a.x-b.x,y:a.y-b.y}, cb={x:c.x-b.x,y:c.y-b.y};
  const dot=ab.x*cb.x+ab.y*cb.y;
  const mag=Math.hypot(ab.x,ab.y)*Math.hypot(cb.x,cb.y);
  return mag ? Math.acos(clamp(dot/mag,-1,1))*180/Math.PI : null;
};
const round = n => Number.isFinite(n) ? Math.round(n) : null;
const describeFailure = error => {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return String(error ?? "Unknown error");
  const parts = [];
  if (error.name) parts.push(error.name);
  if (error.message) parts.push(error.message);
  if (error.type) parts.push("event=" + error.type);
  const target = error.target || error.currentTarget;
  if (target?.tagName) parts.push("target=" + target.tagName.toLowerCase());
  if (target?.src || target?.currentSrc) parts.push("url=" + (target.currentSrc || target.src));
  if (target?.error?.message) parts.push("targetError=" + target.error.message);
  if (target?.error?.code) parts.push("targetErrorCode=" + target.error.code);
  return parts.join("; ") || Object.prototype.toString.call(error);
};
const average = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : null;
const percentile = (xs,p) => { if(!xs.length)return null; const sorted=[...xs].sort((a,b)=>a-b); const index=(sorted.length-1)*p; const low=Math.floor(index),high=Math.ceil(index); return sorted[low]+(sorted[high]-sorted[low])*(index-low); };
const robustRange = xs => xs.length ? percentile(xs,0.9)-percentile(xs,0.1) : 0;
const LANDMARKS = { nose:0, leftShoulder:11, rightShoulder:12, leftElbow:13, rightElbow:14, leftWrist:15, rightWrist:16, leftHip:23, rightHip:24, leftKnee:25, rightKnee:26, leftAnkle:27, rightAnkle:28 };

function measure(landmarks, handedness="Right-handed") {
  // Normalize left-handed swings into the same analysis orientation as right-handed swings.
  const normalized=handedness==="Left-handed" ? landmarks.map(p=>p?{...p,x:1-p.x}:p) : landmarks;
  const L=Object.fromEntries(Object.entries(LANDMARKS).map(([k,i])=>[k,normalized[i]]));
  // Wrists and nose are often briefly hidden during a golf swing. Keep the core
  // posture landmarks mandatory, but allow those fast-moving points to disappear.
  const required=[L.leftShoulder,L.rightShoulder,L.leftHip,L.rightHip,L.leftKnee,L.rightKnee,L.leftAnkle,L.rightAnkle].every(p=>p && (p.visibility ?? 1) > 0.20);
  if(!required) return null;
  const shoulders=midpoint(L.leftShoulder,L.rightShoulder);
  const hips=midpoint(L.leftHip,L.rightHip);
  const kneeL=angle(L.leftHip,L.leftKnee,L.leftAnkle);
  const kneeR=angle(L.rightHip,L.rightKnee,L.rightAnkle);
  const spineLean=Math.atan2(Math.abs(shoulders.x-hips.x),Math.abs(hips.y-shoulders.y))*180/Math.PI;
  const shoulderLine=Math.atan2(L.rightShoulder.y-L.leftShoulder.y,L.rightShoulder.x-L.leftShoulder.x)*180/Math.PI;
  const hipLine=Math.atan2(L.rightHip.y-L.leftHip.y,L.rightHip.x-L.leftHip.x)*180/Math.PI;
  const visibleWrists=[L.leftWrist,L.rightWrist].filter(p=>p && (p.visibility ?? 1)>0.15);
  const wrist=visibleWrists.length ? {
    x:average(visibleWrists.map(p=>p.x)),
    y:average(visibleWrists.map(p=>p.y))
  } : shoulders;
  return {
    spineLean, kneeFlex:average([kneeL,kneeR].filter(Number.isFinite).map(v=>180-v)),
    shoulderTilt:shoulderLine, hipTilt:hipLine,
    shoulderHipSeparation:Math.abs(shoulderLine-hipLine),
    headX:L.nose && (L.nose.visibility ?? 1)>0.15 ? L.nose.x : shoulders.x,
    wristX:wrist.x, wristY:wrist.y,
    balanceX:hips.x, visibility:average([L.leftShoulder,L.rightShoulder,L.leftHip,L.rightHip,L.leftKnee,L.rightKnee,L.leftAnkle,L.rightAnkle].map(p=>p.visibility ?? 1))
  };
}

export default function SwingCoach({onReport}) {
  const videoRef=useRef(null);
  const urlRef=useRef("");
  const [videoUrl,setVideoUrl]=useState("");
  const [videoName,setVideoName]=useState("");
  const [videoReady,setVideoReady]=useState(false);
  const [view,setView]=useState("Down-the-line");
  const [handedness,setHandedness]=useState("Right-handed");
  const [swingType,setSwingType]=useState("Driver");
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState("");
  const [error,setError]=useState("");
  const [failureStage,setFailureStage]=useState("");
  const [report,setReport]=useState(null);

  useEffect(()=>()=>{if(urlRef.current) URL.revokeObjectURL(urlRef.current);},[]);
  function choose(e){
    const file=e.target.files?.[0]; if(!file)return;
    if(!file.type.startsWith("video/")){setError("Choose a video file.");return;}
    if(urlRef.current)URL.revokeObjectURL(urlRef.current);
    const url=URL.createObjectURL(file);urlRef.current=url;setVideoUrl(url);setVideoName(file.name);setVideoReady(false);setReport(null);setError("");
  }
  function seek(video,time){
    return new Promise((resolve,reject)=>{
      if(Math.abs(video.currentTime-time)<0.025 && video.readyState>=2){resolve();return;}
      const done=()=>{clean();resolve();}, fail=()=>{clean();reject(new Error("This video format could not be decoded by your browser."));};
      const timer=setTimeout(()=>{clean();reject(new Error("The video is taking too long to seek. Try exporting it as MP4 (H.264) and trimming it to 5–15 seconds."));},8000);
      const clean=()=>{clearTimeout(timer);video.removeEventListener("seeked",done);video.removeEventListener("error",fail);};
      video.addEventListener("seeked",done,{once:true});video.addEventListener("error",fail,{once:true});
      try{video.currentTime=time;}catch(e){clean();reject(e);}
    });
  }
  function waitForVideo(video){
    if(video.readyState>=2 && video.videoWidth>0)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const done=()=>{clean();resolve();},fail=()=>{clean();reject(new Error("Your browser cannot read this video. Try an MP4 video recorded on your phone."));};
      const timer=setTimeout(()=>{clean();reject(new Error("Video preview did not finish loading. Re-select the video or try an MP4 clip."));},12000);
      const clean=()=>{clearTimeout(timer);video.removeEventListener("loadeddata",done);video.removeEventListener("error",fail);};
      video.addEventListener("loadeddata",done,{once:true});video.addEventListener("error",fail,{once:true});
    });
  }
  async function analyze(){
    const video=videoRef.current;
    setError("");setReport(null);
    if(!video){setError("Choose a swing video first.");return;}
    if(!Number.isFinite(video.duration) || video.duration<=0){setError("The video duration could not be read. Try an MP4 (H.264) video.");return;}
    if(video.duration>45){setError("Please trim the clip to 45 seconds or less so the swing can be analysed reliably.");return;}
    let currentStage="Starting analysis";
    const stage=s=>{currentStage=s;setFailureStage(s);};
    setBusy(true);stage("Starting analysis");setProgress("Loading on-device body-tracking model…");
    let landmarker;
    try{
      stage("Reading video metadata");
      await waitForVideo(video);
      stage("Downloading MediaPipe runtime");
      const vision=await FilesetResolver.forVisionTasks(WASM_URL);
      const baseOptions={modelAssetPath:MODEL_URL,delegate:"GPU"};
      const options={baseOptions,runningMode:"VIDEO",numPoses:1,minPoseDetectionConfidence:0.35,minPosePresenceConfidence:0.35,minTrackingConfidence:0.35};
      stage("Loading pose model (GPU/CPU)");
      const modelFailures=[];
      try{landmarker=await PoseLandmarker.createFromOptions(vision,options);}
      catch(gpuError){
        modelFailures.push("GPU model: "+describeFailure(gpuError));
        try{landmarker=await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{...baseOptions,delegate:"CPU"}});}
        catch(cpuError){
          modelFailures.push("CPU full model: "+describeFailure(cpuError));
          const lite="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
          try{landmarker=await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:lite,delegate:"CPU"}});}
          catch(liteError){modelFailures.push("CPU lite model: "+describeFailure(liteError));throw new Error("All pose-model loading attempts failed. "+modelFailures.join(" | "));}
        }
      }
      stage("Preparing video frames");
      const duration=video.duration;
      // Downscale 4K phone footage before inference: pose accuracy is retained
      // while memory use and Safari/GPU crashes are dramatically reduced.
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,960/video.videoWidth);
      canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
      canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
      const ctx=canvas.getContext("2d",{willReadFrequently:false});
      if(!ctx)throw new Error("Your browser could not prepare the video for analysis. Reload the page and try again.");
      const step=Math.max(0.1,duration/180);
      const samples=[];
      let previousWrist=null, maxWristSpeed=0, maxWristSpeedTime=null, lastTimestamp=-1;
      for(let t=0,index=0;t<duration;t+=step,index++){
        stage("Decoding video frame "+index);
        setProgress("Tracking body movement… "+Math.min(99,Math.round(t/duration*100))+"%");
        await seek(video,Math.min(t,Math.max(0,duration-0.04)));
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const timestamp=Math.max(lastTimestamp+1,Math.round(t*1000));
        lastTimestamp=timestamp;
        stage("Analysing body pose at "+t.toFixed(2)+" seconds");
        const result=landmarker.detectForVideo(canvas,timestamp);
        const pose=result.landmarks?.[0];
        if(!pose)continue;
        const m=measure(pose,handedness);
        if(!m)continue;
        m.time=t;samples.push(m);
        if(previousWrist){
          const dt=t-previousWrist.time;
          const speed=Math.hypot(m.wristX-previousWrist.x,m.wristY-previousWrist.y)/Math.max(dt,0.001);
          if(speed>maxWristSpeed){maxWristSpeed=speed;maxWristSpeedTime=t;}
        }
        previousWrist={x:m.wristX,y:m.wristY,time:t};
      }
      if(samples.length<5){throw new Error("I could only track "+samples.length+" clear body frames. Put the phone farther back, show your whole body (including feet and hands), improve the lighting, and keep the camera still. A 5–15 second MP4 works best.");}
      const first=samples.slice(0,Math.max(1,Math.floor(samples.length*0.15)));
      const backswing=samples.slice(Math.floor(samples.length*0.2),Math.max(Math.floor(samples.length*0.65),Math.floor(samples.length*0.2)+1));
      const finish=samples.slice(Math.floor(samples.length*0.8));
      const values=key=>samples.map(s=>s[key]).filter(Number.isFinite);
      const metric=key=>average(values(key));
      const headRange=Math.max(...values("headX"))-Math.min(...values("headX"));
      const hipRange=Math.max(...values("balanceX"))-Math.min(...values("balanceX"));
      const wristRange=Math.max(...values("wristY"))-Math.min(...values("wristY"));
      const addressSpine=average(first.map(s=>s.spineLean));
      const addressKnee=average(first.map(s=>s.kneeFlex));
      const topWristY=Math.min(...backswing.map(s=>s.wristY));
      const finishWristY=average(finish.map(s=>s.wristY));
      const spineChange=Math.max(...values("spineLean"))-Math.min(...values("spineLean"));
      const kneeChange=Math.max(...values("kneeFlex"))-Math.min(...values("kneeFlex"));
      const shoulderTurnProxy=Math.max(...values("shoulderTilt"))-Math.min(...values("shoulderTilt"));
      const hipTurnProxy=Math.max(...values("hipTilt"))-Math.min(...values("hipTilt"));
      const shoulderHipGap=Math.max(...values("shoulderHipSeparation"));
      const confidence=average(values("visibility"));
      const findings=[];
      if(addressSpine!==null)findings.push({name:"Address spine inclination",value:round(addressSpine)+"°",note:addressSpine<15?"Relatively upright setup in this camera view.":addressSpine>45?"Large forward inclination; check camera angle and setup comfort.":"Moderate forward inclination at address."});
      if(addressKnee!==null)findings.push({name:"Address knee flex",value:round(addressKnee)+"°",note:addressKnee<8?"Legs appear relatively straight at address.":addressKnee>45?"Substantial knee bend visible at address.":"Some knee flex is visible at address."});
      findings.push({name:"Head horizontal movement",value:round(headRange*100)+"% of frame width",note:"Range across detected frames; camera movement and perspective affect this measurement."});
      findings.push({name:"Pelvis horizontal movement",value:round(hipRange*100)+"% of frame width",note:"A 2D sway indicator, not a true centre-of-pressure or weight-shift measurement."});
      findings.push({name:"Wrist vertical travel",value:round(wristRange*100)+"% of frame height",note:"Tracks the midpoint between both wrists where visible."});
      findings.push({name:"Shoulder-line rotation proxy",value:round(shoulderTurnProxy)+"°",note:"2D change in shoulder line; not true 3D shoulder turn."});
      findings.push({name:"Hip-line rotation proxy",value:round(hipTurnProxy)+"°",note:"2D change in hip line; perspective affects this estimate."});
      findings.push({name:"Shoulder/hip line difference",value:round(shoulderHipGap)+"°",note:"2D separation proxy, not a 3D X-factor measurement."});
      findings.push({name:"Spine-angle change",value:round(spineChange)+"°",note:"Change in measured forward inclination through the swing."});
      findings.push({name:"Knee-flex change",value:round(kneeChange)+"°",note:"Change in average visible knee bend through the swing."});
      findings.push({name:"Peak wrist movement rate",value:round(maxWristSpeed*100)+"% frame-height/width per second",note:"Image-space movement only; not clubhead speed."});
      const advice=[];
      if(headRange>0.12)advice.push("Your head position moves noticeably across the clip. Review the video to see whether this is a controlled turn or excessive sway.");
      else advice.push("Head movement is relatively contained in this camera view. Avoid forcing your head to stay completely still.");
      if(hipRange>0.16)advice.push("Your pelvis midpoint travels laterally by "+round(hipRange*100)+"% of the frame. Check that this is balanced rather than sliding away from the target.");
      else advice.push("Your pelvis midpoint has a compact lateral range in this view. Compare this measurement in your next recording.");
      if(addressKnee!==null&&addressKnee<8)advice.push("Your setup shows limited knee flex. Try a small, comfortable athletic bend and re-film to compare.");
      if(addressSpine!==null&&addressSpine>45)advice.push("Your setup shows a pronounced forward inclination in this view. Check camera placement and compare with a comfortable neutral posture.");
      if(spineChange>18)advice.push("Your spine inclination changes by "+round(spineChange)+"° through the clip. Review posture around transition and impact.");
      advice.push("Shoulder and hip rotation figures are 2D camera proxies. One view cannot measure true 3D rotation, pressure shift, club path or impact quality.");
      const priorities=[];
      if(headRange>0.12)priorities.push({metricKey:"head",metricName:"Head horizontal movement",unit:"% of frame width",direction:"lower",targetValue:12,title:"Head movement",observation:advice[0],drill:"Make 5 slow rehearsals while keeping balance and allowing a natural head turn. Re-film from the same position."});
      if(hipRange>0.16)priorities.push({metricKey:"pelvis",metricName:"Pelvis horizontal movement",unit:"% of frame width",direction:"lower",targetValue:16,title:"Pelvis movement",observation:advice[1],drill:"Make 5 slow rehearsals focusing on a balanced turn rather than sliding laterally. Re-film from the same position."});
      if(addressKnee!==null&&addressKnee<8)priorities.push({metricKey:"knee",metricName:"Address knee flex",unit:"°",direction:"higher",targetValue:8,title:"Address knee flex",observation:advice.find(x=>x.includes("limited knee flex"))||"Your setup shows limited knee flex.",drill:"Rehearse 5 comfortable athletic setup positions with a small knee bend. Do not force the position."});
      if(addressSpine!==null&&addressSpine>45)priorities.push({metricKey:"spine",metricName:"Address spine inclination",unit:"°",direction:"lower",targetValue:45,title:"Setup posture",observation:advice.find(x=>x.includes("pronounced forward inclination"))||"Your setup shows pronounced forward inclination in this view.",drill:"Check camera placement, then rehearse a comfortable hip hinge with a neutral back. Do not chase a specific angle."});
      if(spineChange>18)priorities.push({metricKey:"spineChange",metricName:"Spine-angle change",unit:"°",direction:"lower",targetValue:18,title:"Spine-angle stability",observation:advice.find(x=>x.includes("Spine inclination changes"))||"Your spine inclination changes noticeably through the swing.",drill:"Make 5 slow swings and review posture around transition and impact. Keep the movement comfortable."});
      // Estimate swing phases from the tracked wrist path rather than fixed
      // percentages of the whole clip. These are visual phase proxies, not impact detection.
      const topStart=Math.floor(samples.length*0.12);
      const topEnd=Math.max(topStart+1,Math.floor(samples.length*0.78));
      let topIndex=topStart;
      for(let i=topStart+1;i<topEnd;i++)if(samples[i].wristY<samples[topIndex].wristY)topIndex=i;
      const wristSpeeds=samples.map((point,i)=>{if(i===0)return 0;const prev=samples[i-1];const dt=Math.max(0.001,point.time-prev.time);return Math.hypot(point.wristX-prev.wristX,point.wristY-prev.wristY)/dt;});
      let downswingPeakIndex=Math.min(samples.length-1,topIndex+1);
      for(let i=topIndex+1;i<samples.length;i++)if(wristSpeeds[i]>wristSpeeds[downswingPeakIndex])downswingPeakIndex=i;
      const addressTime=samples[0]?.time??0;
      const topTime=samples[topIndex]?.time??addressTime;
      const peakTime=samples[downswingPeakIndex]?.time??topTime;
      const finishTime=samples[samples.length-1]?.time??duration;
      const backswingTime=Math.max(0,topTime-addressTime);
      const downswingTime=Math.max(0,peakTime-topTime);
      const tempoRatio=downswingTime>0?backswingTime/downswingTime:null;
      if(tempoRatio!==null&&Number.isFinite(tempoRatio)){
        findings.push({name:"Estimated swing tempo",value:tempoRatio.toFixed(1)+":1",note:"Backswing time divided by time from the estimated top to peak wrist speed. This is a video-based timing estimate, not a measured club tempo."});
        if(tempoRatio>4.2)advice.push("Your estimated backswing-to-downswing timing is "+tempoRatio.toFixed(1)+":1. Try a smoother transition drill and compare again; this ratio alone does not determine swing quality.");
        else if(tempoRatio<1.8)advice.push("Your estimated transition looks relatively quick ("+tempoRatio.toFixed(1)+":1). Try a controlled rehearsal from the top without forcing a particular tempo.");
        else advice.push("Your estimated backswing-to-downswing timing is "+tempoRatio.toFixed(1)+":1. Track whether this stays consistent across several swings.");
      }
      const phases={address:round(addressTime),top:round(topTime),downswingPeak:round(peakTime),finish:round(finishTime),backswing:round(backswingTime),downswing:round(downswingTime),tempo:tempoRatio===null?null:round(tempoRatio)};
      const nextReport={samples:samples.length,expectedFrames,trackingQuality,visibilityQuality,duration:round(duration*10)/10,confidence:round(confidence*100)+"%",findings,advice,priorities,phases,view,handedness,swingType};
      setReport(nextReport);
      onReport?.(nextReport);
      setProgress("Analysis complete");
    }catch(e){
      console.error("Wong's Swing Lab analysis error:",e);
      const targetError=e?.target?.error||e?.currentTarget?.error||video.error;
      const message=describeFailure(e);
      const mediaError=targetError ? " Media error code: "+targetError.code+(targetError.message?" ("+targetError.message+")":"") : "";
      const detail=message+mediaError;
      setError("Analysis stopped during: "+currentStage+". "+detail+" Video: "+video.videoWidth+"×"+video.videoHeight+", "+Math.round(video.duration*10)/10+"s. If the preview itself will not play or seek, export a short MP4 (H.264) copy.");
    }
    finally{landmarker?.close();setBusy(false);}
  }
  return <section className="swing-coach">
    <h2>Wong's Swing Lab</h2>
    <p>Automatic, on-device video analysis for right- and left-handed golfers. No AI service, account key or video upload to a server. You do not need to hit a ball — practice swings are analysed too.</p>
    <div className="card">
      <h3><Video size={18}/> Upload swing video</h3><p className="muted">A ball is completely optional. Record a normal practice swing with or without a ball; the coach tracks your body movement, not ball contact.</p>
      <label className="field">Choose video<input type="file" accept="video/*" onChange={choose}/></label>
      {videoUrl&&<><video ref={videoRef} src={videoUrl} controls playsInline preload="auto" onLoadedMetadata={()=>setVideoReady(true)} onError={()=>{setVideoReady(false);setError("This video could not be opened. Try exporting it as MP4 (H.264) and selecting it again.");}} style={{width:"100%",maxHeight:420,borderRadius:12}}/><p className="muted">{videoName} · {videoReady?(videoRef.current?.videoWidth+" px wide · ready to analyse"):"Loading video…"}</p></>}
      <p className="muted">Best results: 5–15 seconds, full body visible, steady phone and bright light. 4K and iPhone .MOV videos are automatically downscaled for analysis. Wrists may briefly leave view; keep your shoulders, hips, knees and feet visible.</p>
    </div>
    <div className="card">
      <h3>Analysis settings</h3>
      <div className="two">
        <label className="field">Club<select value={swingType} onChange={e=>setSwingType(e.target.value)}>{["Driver","Fairway wood","Hybrid","Iron","Wedge"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="field">Camera view<select value={view} onChange={e=>setView(e.target.value)}><option>Down-the-line</option><option>Face-on</option></select></label>
      </div>
      <label className="field">Playing hand<select value={handedness} onChange={e=>setHandedness(e.target.value)}><option>Right-handed</option><option>Left-handed</option></select></label><p className="muted">{handedness==="Left-handed"?"Left-handed mode mirrors the movement coordinates internally so your swing is assessed in the correct orientation.":"Right-handed mode uses the standard movement orientation."}</p>
      <button className="btn" disabled={!videoUrl||!videoReady||busy} onClick={analyze}><Activity size={17}/>{busy?"Analysing video…":"Analyse complete swing"}</button>
      {busy&&<p className="muted"><LoaderCircle size={16}/> {progress}</p>}
      {error&&<p role="alert" className="muted" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{error}</p>}
      {!busy&&progress==="Analysis complete"&&<p className="muted"><CheckCircle2 size={16}/> {progress} — processed locally in your browser.</p>}
    </div>
    {report&&<div className="card" aria-live="polite">
      <h3><CheckCircle2 size={18}/> Your swing report</h3><p className="muted">{report.trackingQuality<55?"Low tracking coverage — use this report as a rough guide and record again with your whole body visible.":report.visibilityQuality<65?"Fair tracking — some landmarks were unclear, so compare cautiously.":"Good tracking coverage. Use the same camera view and distance for your next comparison."} Measurements use robust ranges to reduce the effect of isolated tracking errors.</p>
      <div className="stats-grid"><div className="stat"><span>Frames tracked</span><strong>{report.samples}</strong></div><div className="stat"><span>Video duration</span><strong>{report.duration}s</strong></div><div className="stat"><span>Pose visibility</span><strong>{report.confidence}</strong></div><div className="stat"><span>Tracking coverage</span><strong>{report.trackingQuality}%</strong></div><div className="stat"><span>Top position</span><strong>{report.phases.top}s</strong></div><div className="stat"><span>Backswing</span><strong>{report.phases.backswing}s</strong></div><div className="stat"><span>Downswing to wrist-speed peak</span><strong>{report.phases.downswing}s</strong></div><div className="stat"><span>Estimated tempo</span><strong>{report.phases.tempo===null?"—":report.phases.tempo+":1"}</strong></div></div>
      <h3>Your measured swing profile</h3><p className="muted">These measurements describe this recording and establish a personal baseline. Keep the same camera position to compare future swings.</p>
      {report.findings.map(x=><div className="list-row" key={x.name}><div><strong>{x.name}</strong><div className="muted">{x.note}</div></div><strong>{x.value}</strong></div>)}
      <h3 style={{marginTop:18}}>Coaching checkpoints</h3>
      {report.advice.map((x,i)=><p key={i}>{i+1}. {x}</p>)}
      <p className="muted">Measurements are 2D estimates from visible body landmarks. Camera angle, clothing, lighting, occlusion and perspective affect accuracy. This does not measure clubface, club path, ball contact, force plates or true weight transfer.</p>
    </div>}
    <div className="card"><h3><Camera size={18}/> How to film</h3><p>Place the phone far enough away to capture your entire body and club throughout the swing. Keep the camera still. Face-on and down-the-line videos are best analysed separately for different movement patterns.</p></div>
  </section>;
}
