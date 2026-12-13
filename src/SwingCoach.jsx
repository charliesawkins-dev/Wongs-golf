import React, { useEffect, useRef, useState } from "react";
import { Activity, Camera, CheckCircle2, LoaderCircle, Video } from "lucide-react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm";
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
const average = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : null;
const LANDMARKS = { nose:0, leftShoulder:11, rightShoulder:12, leftElbow:13, rightElbow:14, leftWrist:15, rightWrist:16, leftHip:23, rightHip:24, leftKnee:25, rightKnee:26, leftAnkle:27, rightAnkle:28 };

function measure(landmarks) {
  const L=Object.fromEntries(Object.entries(LANDMARKS).map(([k,i])=>[k,landmarks[i]]));
  const required=Object.values(L).every(p=>p && (p.visibility ?? 1) > 0.35);
  if(!required) return null;
  const shoulders=midpoint(L.leftShoulder,L.rightShoulder);
  const hips=midpoint(L.leftHip,L.rightHip);
  const kneeL=angle(L.leftHip,L.leftKnee,L.leftAnkle);
  const kneeR=angle(L.rightHip,L.rightKnee,L.rightAnkle);
  const spineLean=Math.atan2(Math.abs(shoulders.x-hips.x),Math.abs(hips.y-shoulders.y))*180/Math.PI;
  const shoulderLine=Math.atan2(L.rightShoulder.y-L.leftShoulder.y,L.rightShoulder.x-L.leftShoulder.x)*180/Math.PI;
  const hipLine=Math.atan2(L.rightHip.y-L.leftHip.y,L.rightHip.x-L.leftHip.x)*180/Math.PI;
  const wrist=midpoint(L.leftWrist,L.rightWrist);
  return {
    spineLean, kneeFlex:average([kneeL,kneeR].filter(Number.isFinite).map(v=>180-v)),
    shoulderTilt:shoulderLine, hipTilt:hipLine,
    shoulderHipSeparation:Math.abs(shoulderLine-hipLine),
    headX:L.nose.x, wristX:wrist.x, wristY:wrist.y,
    balanceX:hips.x, visibility:average(Object.values(L).map(p=>p.visibility ?? 1))
  };
}

export default function SwingCoach() {
  const videoRef=useRef(null);
  const urlRef=useRef("");
  const [videoUrl,setVideoUrl]=useState("");
  const [videoName,setVideoName]=useState("");
  const [view,setView]=useState("Down-the-line");
  const [handedness,setHandedness]=useState("Right-handed");
  const [swingType,setSwingType]=useState("Driver");
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState("");
  const [error,setError]=useState("");
  const [report,setReport]=useState(null);

  useEffect(()=>()=>{if(urlRef.current) URL.revokeObjectURL(urlRef.current);},[]);
  function choose(e){
    const file=e.target.files?.[0]; if(!file)return;
    if(!file.type.startsWith("video/")){setError("Choose a video file.");return;}
    if(urlRef.current)URL.revokeObjectURL(urlRef.current);
    const url=URL.createObjectURL(file);urlRef.current=url;setVideoUrl(url);setVideoName(file.name);setReport(null);setError("");
  }
  function seek(video,time){
    if(Math.abs(video.currentTime-time)<0.015)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const done=()=>{clean();resolve();}, fail=()=>{clean();reject(new Error("The video could not be decoded."));};
      const timer=setTimeout(()=>{clean();reject(new Error("Video decoding timed out. Try a shorter MP4 clip."));},5000);
      const clean=()=>{clearTimeout(timer);video.removeEventListener("seeked",done);video.removeEventListener("error",fail);};
      video.addEventListener("seeked",done,{once:true});video.addEventListener("error",fail,{once:true});video.currentTime=time;
    });
  }
  async function analyze(){
    const video=videoRef.current;
    setError("");setReport(null);
    if(!video || !video.videoWidth || !Number.isFinite(video.duration)){setError("Wait for the video preview to finish loading.");return;}
    if(video.duration>30){setError("For reliable processing, please trim the clip to 30 seconds or less.");return;}
    setBusy(true);setProgress("Loading on-device body-tracking model…");
    let landmarker;
    try{
      const vision=await FilesetResolver.forVisionTasks(WASM_URL);
      const options={
        baseOptions:{modelAssetPath:MODEL_URL,delegate:"GPU"},
        runningMode:"VIDEO",numPoses:1,
        minPoseDetectionConfidence:0.45,minPosePresenceConfidence:0.45,minTrackingConfidence:0.45
      };
      try{landmarker=await PoseLandmarker.createFromOptions(vision,options);}
      catch{options.baseOptions.delegate="CPU";landmarker=await PoseLandmarker.createFromOptions(vision,options);}
      const duration=video.duration;
      const step=1/12;
      const samples=[];
      let previousWrist=null, maxWristSpeed=0, maxWristSpeedTime=null;
      for(let t=0,index=0;t<duration;t+=step,index++){
        setProgress("Tracking body movement… "+Math.min(99,Math.round(t/duration*100))+"%");
        await seek(video,Math.min(t,Math.max(0,duration-0.03)));
        const result=landmarker.detectForVideo(video,Math.round(t*1000));
        const pose=result.landmarks?.[0];
        if(!pose)continue;
        const m=measure(pose);
        if(!m)continue;
        m.time=t;samples.push(m);
        if(previousWrist){
          const dt=t-previousWrist.time;
          const speed=Math.hypot(m.wristX-previousWrist.x,m.wristY-previousWrist.y)/Math.max(dt,0.001);
          if(speed>maxWristSpeed){maxWristSpeed=speed;maxWristSpeedTime=t;}
        }
        previousWrist={x:m.wristX,y:m.wristY,time:t};
      }
      if(samples.length<Math.max(5,duration*2)){throw new Error("The body tracker could not see you clearly enough. Film your full body in good light, with your feet and hands visible.");}
      const first=samples.slice(0,Math.max(2,Math.floor(samples.length*0.12)));
      const backswing=samples.slice(Math.floor(samples.length*0.25),Math.floor(samples.length*0.65));
      const finish=samples.slice(Math.floor(samples.length*0.82));
      const values=key=>samples.map(s=>s[key]).filter(Number.isFinite);
      const metric=key=>average(values(key));
      const headRange=Math.max(...values("headX"))-Math.min(...values("headX"));
      const hipRange=Math.max(...values("balanceX"))-Math.min(...values("balanceX"));
      const wristRange=Math.max(...values("wristY"))-Math.min(...values("wristY"));
      const addressSpine=average(first.map(s=>s.spineLean));
      const addressKnee=average(first.map(s=>s.kneeFlex));
      const topWristY=Math.min(...backswing.map(s=>s.wristY));
      const finishWristY=average(finish.map(s=>s.wristY));
      const confidence=average(values("visibility"));
      const findings=[];
      if(addressSpine!==null)findings.push({name:"Address spine inclination",value:round(addressSpine)+"°",note:addressSpine<15?"Relatively upright setup in this camera view.":addressSpine>45?"Large forward inclination; check camera angle and setup comfort.":"Moderate forward inclination at address."});
      if(addressKnee!==null)findings.push({name:"Address knee flex",value:round(addressKnee)+"°",note:addressKnee<8?"Legs appear relatively straight at address.":addressKnee>45?"Substantial knee bend visible at address.":"Some knee flex is visible at address."});
      findings.push({name:"Head horizontal movement",value:round(headRange*100)+"% of frame width",note:"Range across detected frames; camera movement and perspective affect this measurement."});
      findings.push({name:"Pelvis horizontal movement",value:round(hipRange*100)+"% of frame width",note:"A 2D sway indicator, not a true centre-of-pressure or weight-shift measurement."});
      findings.push({name:"Wrist vertical travel",value:round(wristRange*100)+"% of frame height",note:"Tracks the midpoint between both wrists where visible."});
      findings.push({name:"Peak wrist movement rate",value:round(maxWristSpeed*100)+"% frame-height/width per second",note:"Image-space movement only; not clubhead speed."});
      const advice=[];
      if(headRange>0.12)advice.push("Your head position moves noticeably across the clip. Review the video to see whether this is a controlled turn or excessive sway.");
      else advice.push("Head movement is relatively contained in this camera view. Avoid forcing your head to stay completely still.");
      if(hipRange>0.16)advice.push("Your pelvis shifts laterally during the swing. Check that the shift is balanced and not a loss of posture.");
      if(addressKnee!==null&&addressKnee<8)advice.push("Your setup shows limited knee flex. Try a small, comfortable athletic bend and re-film to compare.");
      if(addressSpine!==null&&addressSpine>45)advice.push("Your setup shows a pronounced forward inclination in this view. Check camera placement and compare with a comfortable neutral posture.");
      advice.push("Compare the wrist-height trace with the video: it helps locate the broad backswing and downswing sequence, but cannot establish club delivery or impact mechanics.");
      const phases={address:round(first[0]?.time??0),top:round(backswing.reduce((best,s)=>s.wristY<best.wristY?s:best,backswing[0]).time),finish:round(finish[0]?.time??duration)};
      setReport({samples:samples.length,duration:round(duration*10)/10,confidence:round(confidence*100)+"%",findings,advice,phases,view,handedness,swingType});
      setProgress("Analysis complete");
    }catch(e){setError(e.message||"Swing analysis failed. Please try again.");}
    finally{landmarker?.close();setBusy(false);}
  }
  return <section className="swing-coach">
    <h2>Wong's Swing Lab</h2>
    <p>Automatic, on-device video analysis. No AI service, account key or video upload to a server.</p>
    <div className="card">
      <h3><Video size={18}/> Upload swing video</h3>
      <label className="field">Choose video<input type="file" accept="video/*" onChange={choose}/></label>
      {videoUrl&&<><video ref={videoRef} src={videoUrl} controls playsInline preload="metadata" style={{width:"100%",maxHeight:420,borderRadius:12}}/><p className="muted">{videoName} · {videoRef.current?.videoWidth||"Loading"} px wide</p></>}
      <p className="muted">Best results: 5–15 seconds, full body visible, steady phone, bright light, camera directly face-on or down-the-line.</p>
    </div>
    <div className="card">
      <h3>Analysis settings</h3>
      <div className="two">
        <label className="field">Club<select value={swingType} onChange={e=>setSwingType(e.target.value)}>{["Driver","Fairway wood","Hybrid","Iron","Wedge"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="field">Camera view<select value={view} onChange={e=>setView(e.target.value)}><option>Down-the-line</option><option>Face-on</option></select></label>
      </div>
      <label className="field">Handedness<select value={handedness} onChange={e=>setHandedness(e.target.value)}><option>Right-handed</option><option>Left-handed</option></select></label>
      <button className="btn" disabled={!videoUrl||busy} onClick={analyze}><Activity size={17}/>{busy?"Analysing video…":"Analyse complete swing"}</button>
      {busy&&<p className="muted"><LoaderCircle size={16}/> {progress}</p>}
      {error&&<p role="alert" className="muted">{error}</p>}
      {!busy&&progress==="Analysis complete"&&<p className="muted"><CheckCircle2 size={16}/> {progress} — processed locally in your browser.</p>}
    </div>
    {report&&<div className="card" aria-live="polite">
      <h3><CheckCircle2 size={18}/> Your swing report</h3>
      <div className="stats-grid"><div className="stat"><span>Frames tracked</span><strong>{report.samples}</strong></div><div className="stat"><span>Video duration</span><strong>{report.duration}s</strong></div><div className="stat"><span>Pose visibility</span><strong>{report.confidence}</strong></div><div className="stat"><span>Top position</span><strong>{report.phases.top}s</strong></div></div>
      <h3>Measured movement</h3>
      {report.findings.map(x=><div className="list-row" key={x.name}><div><strong>{x.name}</strong><div className="muted">{x.note}</div></div><strong>{x.value}</strong></div>)}
      <h3 style={{marginTop:18}}>Coaching checkpoints</h3>
      {report.advice.map((x,i)=><p key={i}>{i+1}. {x}</p>)}
      <p className="muted">Measurements are 2D estimates from visible body landmarks. Camera angle, clothing, lighting, occlusion and perspective affect accuracy. This does not measure clubface, club path, ball contact, force plates or true weight transfer.</p>
    </div>}
    <div className="card"><h3><Camera size={18}/> How to film</h3><p>Place the phone far enough away to capture your entire body and club throughout the swing. Keep the camera still. Face-on and down-the-line videos are best analysed separately for different movement patterns.</p></div>
  </section>;
}
