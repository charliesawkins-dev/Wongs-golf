import React, { useEffect, useRef, useState } from "react";
import { Camera, Sparkles, Video, AlertCircle, CheckCircle2 } from "lucide-react";

const FRAME_POINTS = [
  { at: 0.05, label: "Address" },
  { at: 0.25, label: "Takeaway" },
  { at: 0.50, label: "Top of backswing" },
  { at: 0.70, label: "Downswing" },
  { at: 0.95, label: "Finish" }
];

export default function SwingCoach({ aiUrl, playerName, goal, shots = [] }) {
  const videoRef = useRef(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoName, setVideoName] = useState("");
  const [notes, setNotes] = useState("");
  const [handedness, setHandedness] = useState("Right-handed");
  const [view, setView] = useState("Down-the-line");
  const [swingType, setSwingType] = useState("Driver");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  function choose(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("Please choose a video file.");
      return;
    }
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setResult("");
    setError("");
  }

  function seekTo(video, time) {
    return new Promise((resolve, reject) => {
      if (Math.abs(video.currentTime - time) < 0.02) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("The video took too long to seek. Try a shorter video."));
      }, 8000);
      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("error", onError);
      };
      const onSeeked = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("Could not read a frame from this video.")); };
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("error", onError);
      video.currentTime = time;
    });
  }

  async function getFrames() {
    const video = videoRef.current;
    if (!video?.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error("Wait until the video preview has loaded, then try again.");
    }
    const images = [];
    for (const point of FRAME_POINTS) {
      const time = Math.min(video.duration * point.at, Math.max(0, video.duration - 0.04));
      await seekTo(video, time);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1024 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare the video frames.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      images.push(canvas.toDataURL("image/jpeg", 0.76));
    }
    return images;
  }

  async function analyze() {
    setError("");
    setResult("");
    if (!aiUrl) {
      setError("The AI service is not connected yet. The website needs your Cloudflare Worker URL configured as the GitHub Actions variable VITE_AI_API_URL, then the site must be redeployed.");
      return;
    }
    setBusy(true);
    try {
      const swingImages = await getFrames();
      const prompt = [
        "You are Wong's Golf expert swing coach. Analyse the five attached still images in chronological order: address, takeaway, top of backswing, downswing, and finish.",
        "Player: " + (playerName || "Golfer") + ". Goal: " + (goal || "Improve consistency") + ".",
        "Swing: " + swingType + ". Camera view: " + view + ". Player handedness: " + handedness + ".",
        "Player notes: " + (notes.trim() || "No extra notes supplied") + ".",
        "Recent recorded shots (user-entered data, may be incomplete): " + JSON.stringify(shots.slice(-8)) + ".",
        "Give a useful coaching report with these headings: WHAT I CAN SEE; TOP 3 PRIORITIES (ranked, specific and actionable); ONE DRILL (include setup and reps); NEXT PRACTICE CHECKPOINT.",
        "Separate visible observations from guesses. State when an angle or missing frame prevents a reliable conclusion. Do not claim to measure club path, face angle, speed, impact, ball flight, forces, or exact timing from still images. Do not diagnose injury. Be encouraging, precise, and avoid generic tips."
      ].join("\n");
      const response = await fetch(aiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: prompt }], swingImages })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The AI swing analysis failed. Please try again.");
      setResult(data.reply || "Wong's AI did not return feedback. Please try again.");
    } catch (e) {
      setError(e.message || "Could not analyse this video. Try another clip.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="swing-coach">
    <h2>AI Swing Coach</h2>
    <p>Upload a swing and get a structured review from Wong's AI, tailored to your goal and shot history.</p>
    <div className="card">
      <h3><Video size={18}/> 1. Upload your swing</h3>
      <label className="field">Swing video<input type="file" accept="video/*" onChange={choose}/></label>
      {videoUrl && <>
        <video ref={videoRef} src={videoUrl} controls playsInline preload="metadata" style={{ width: "100%", maxHeight: 420, borderRadius: 12 }}/>
        <p className="muted">{videoName}</p>
        <div className="swing-frame-list">{FRAME_POINTS.map((p, i) => <span key={p.label}>{i + 1}. {p.label}</span>)}</div>
      </>}
      <p className="muted">Wong's AI checks five sampled positions. This is a still-image review, not full-motion or launch-monitor analysis.</p>
    </div>
    <div className="card">
      <h3>2. Set up your analysis</h3>
      <div className="two">
        <label className="field">Club<select value={swingType} onChange={e => setSwingType(e.target.value)}>{["Driver","Fairway wood","Hybrid","Iron","Wedge"].map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="field">Camera angle<select value={view} onChange={e => setView(e.target.value)}><option>Down-the-line</option><option>Face-on</option><option>Other / not sure</option></select></label>
      </div>
      <label className="field">Handedness<select value={handedness} onChange={e => setHandedness(e.target.value)}><option>Right-handed</option><option>Left-handed</option></select></label>
      <label className="field">What do you want to improve?<textarea rows="3" maxLength="600" value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. I slice my driver and struggle to make solid contact."/></label>
      <button className="btn" disabled={!videoUrl || busy} onClick={analyze}><Sparkles size={17}/>{busy ? "Wong is reviewing your swing…" : "Analyse my swing"}</button>
      {busy && <p className="muted">Preparing five frames and sending them securely for AI review. This can take a little while.</p>}
      {error && <p role="alert" className="muted"><AlertCircle size={16}/> {error}</p>}
      {!aiUrl && <p className="muted"><AlertCircle size={16}/> AI connection: not configured. Video upload works locally, but analysis cannot run until the secure service is connected.</p>}
    </div>
    {result && <div className="card" aria-live="polite"><h3><CheckCircle2 size={18}/> Wong's swing review</h3><div style={{ whiteSpace: "pre-wrap", lineHeight: 1.65 }}>{result}</div></div>}
    <div className="card">
      <h3><Camera size={18}/> Get a better review</h3>
      <p>Use a short clip in good light. Keep your whole body, hands, club and feet in frame. Film from directly face-on or down-the-line, keep the phone still, and avoid zooming.</p>
    </div>
  </section>;
}
