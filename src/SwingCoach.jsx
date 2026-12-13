import React, { useRef, useState } from "react";
import { Camera, Sparkles, Video } from "lucide-react";

export default function SwingCoach({ aiUrl, playerName, goal, shots = [] }) {
  const videoRef = useRef(null);
  const [url,setUrl] = useState("");
  const [notes,setNotes] = useState("");
  const [result,setResult] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  function choose(event) {
    const file=event.target.files && event.target.files[0];
    if (!file) return;
    if (url) URL.revokeObjectURL(url);
    setUrl(URL.createObjectURL(file));
    setResult(""); setError("");
  }

  async function getFrames() {
    const video=videoRef.current;
    if (!video || !video.videoWidth || !Number.isFinite(video.duration)) throw new Error("Wait for the video preview to load.");
    const images=[];
    for (const fraction of [0.2,0.5,0.8]) {
      video.currentTime=Math.min(video.duration*fraction,Math.max(0,video.duration-0.05));
      await new Promise((resolve,reject)=>{
        const ok=()=>{video.removeEventListener("error",bad);resolve();};
        const bad=()=>{video.removeEventListener("seeked",ok);reject(new Error("Could not read a video frame."));};
        video.addEventListener("seeked",ok,{once:true});
        video.addEventListener("error",bad,{once:true});
      });
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,960/video.videoWidth);
      canvas.width=Math.round(video.videoWidth*scale);
      canvas.height=Math.round(video.videoHeight*scale);
      canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
      images.push(canvas.toDataURL("image/jpeg",0.78));
    }
    return images;
  }

  async function analyze() {
    setError(""); setResult("");
    if (!aiUrl) { setError("AI service is not connected. Set VITE_AI_API_URL to your deployed Cloudflare Worker URL in GitHub repository variables."); return; }
    setBusy(true);
    try {
      const swingImages=await getFrames();
      const response=await fetch(aiUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        messages:[{role:"user",content:"You are Wong's Golf AI Swing Coach. Assess only visible setup, posture, alignment, body positions and balance in these three still frames. Do not claim to assess ball flight, impact forces, club path or timing from stills. Separate observations from uncertainty. Give three prioritized improvements and one drill. Player: "+playerName+". Goal: "+goal+". Notes: "+(notes||"None")+". Recent shots: "+JSON.stringify(shots.slice(-8))}],
        swingImages
      })});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error||"AI swing analysis failed.");
      setResult(data.reply||"No feedback was returned.");
    } catch(e) { setError(e.message||"Could not analyze the video."); }
    finally { setBusy(false); }
  }

  return <section>
    <h2>AI Swing Coach</h2>
    <p>Upload a swing video for personalized feedback from Wong's AI.</p>
    <div className="card">
      <h3><Video size={18}/> Upload your swing</h3>
      <label className="field">Video file<input type="file" accept="video/*" onChange={choose}/></label>
      {url && <video ref={videoRef} src={url} controls playsInline />}
      <p className="muted">The AI analyzes three still frames from your video, not the complete movement.</p>
      <label className="field">What do you want to improve?<textarea rows="3" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="For example: I keep slicing my driver."/></label>
      <button className="btn" disabled={!url||busy} onClick={analyze}><Sparkles size={17}/>{busy?"Analyzing…":"Analyze my swing"}</button>
      {error && <p role="alert" className="muted">{error}</p>}
    </div>
    {result && <div className="card"><h3><Sparkles size={18}/> Wong's AI feedback</h3><p style={{whiteSpace:"pre-wrap"}}>{result}</p></div>}
    <div className="card"><h3><Camera size={18}/> Recording tips</h3><p>Film face-on or down-the-line, keep your full body and club visible, use good lighting and keep the camera steady. Feedback is limited to visible details and is not a launch-monitor measurement or a substitute for in-person coaching.</p></div>
  </section>;
}