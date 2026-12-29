#!/usr/bin/env python3
"""Build a short product demo video from one brief file.
  make_spot.py brief.json OUT --check          voice + still pictures, no video (do this first)
  make_spot.py brief.json OUT --shape both     full render: vertical, wide or both
Needs ffmpeg, Chrome or Chromium, and: pip install playwright soundfile scipy numpy
Voice: English etc. pip install kokoro-onnx | German and others: pip install piper-tts
Model files are looked for in --models (default ./models). See references/setup.md
"""
import argparse, glob, json, os, re, shutil, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt
SR = 48000; HERE = os.path.dirname(os.path.abspath(__file__))

def die(m): sys.exit("make_spot: " + m)

def speak(cfg, out, models):
    engine = cfg.get("voice_engine", "kokoro"); clips = []
    say = [s.get("say_as") or s.get("say") for s in cfg["scenes"]]
    if not all(say): die("every scene needs 'say'")
    rec = cfg.get("recording")
    if engine == "recorded":
        if not rec or len(rec) != len(say): die("'recording' must list one sound file per scene")
        for f in rec:
            a, r = sf.read(f); clips.append((a if a.ndim == 1 else a.mean(1), r))
    elif engine == "kokoro":
        from kokoro_onnx import Kokoro
        k = Kokoro(f"{models}/kokoro-v1.0.onnx", f"{models}/voices-v1.0.bin")
        clips = [k.create(t, voice=cfg.get("voice", "af_heart"), speed=cfg.get("speed", 1.12), lang=cfg.get("lang", "en-us")) for t in say]
    elif engine == "piper":
        try: from piper_tts import PiperVoice, SynthesisConfig
        except ImportError: from piper import PiperVoice, SynthesisConfig
        m = cfg.get("voice") or die("piper needs 'voice': the .onnx file name")
        v = PiperVoice.load(f"{models}/{m}"); c = SynthesisConfig(length_scale=1 / cfg.get("speed", 1.06))
        clips = [(np.concatenate([x.audio_float_array for x in v.synthesize(t, syn_config=c)]), v.config.sample_rate) for t in say]
    else: die(f"unknown voice_engine {engine}")
    t, lines, parts = .15, [], []
    for a, r in clips:
        g = np.gcd(SR, int(r)); a = resample_poly(np.asarray(a, float), SR // g, int(r) // g)
        n = np.where(np.abs(a) > .01)[0]
        if not len(n): die("a voice clip is silent")
        a = a[max(0, n[0] - 600):n[-1] + 2400]
        lines.append(dict(start=round(t, 3), end=round(t + len(a) / SR, 3))); parts.append((t, a)); t += len(a) / SR + .13
    dur = round(t + 1.1, 2); v = np.zeros(int(dur * SR) + SR)
    for s, a in parts: v[int(s * SR):int(s * SR) + len(a)] += a
    v = sosfiltfilt(butter(2, 80, "high", fs=SR, output="sos"), v[:int(dur * SR)]); v /= np.abs(v).max()
    return dict(lines=lines, dur=dur), v

def music(n):
    """Original soft chord bed, so there is nothing to license."""
    out, t = np.zeros(n), np.arange(n) / SR; b = 60 / 104
    chords = [(57, 60, 64, 67), (53, 57, 60, 64), (48, 55, 60, 64), (55, 59, 62, 67)]
    for i in range(int(n / SR / b / 2) + 1):
        s = int(i * 2 * b * SR); L = min(int(2.4 * SR), n - s)
        if L <= 0: break
        u = t[:L]; env = np.minimum(1, u * 60) * np.exp(-u * 1.5)
        for k in chords[(i // 2) % 4]:
            f = 440 * 2 ** ((k - 69) / 12); out[s:s + L] += env * (np.sin(2 * np.pi * f * u) + .25 * np.sin(4 * np.pi * f * u) * np.exp(-u * 4))
        f = 440 * 2 ** ((chords[(i // 2) % 4][0] - 81) / 12); out[s:s + L] += 1.2 * env * np.sin(2 * np.pi * f * u)
    out /= np.abs(out).max(); T = n / SR
    return out * np.interp(t, [0, .4, T - 1.4, T], [.3, 1, 1, 0])

def chrome():
    for c in ("google-chrome", "chromium", "chromium-browser"):
        if shutil.which(c): return shutil.which(c)

def page(p, cfg, time, shape):
    W, H = (1080, 1920) if shape == "vertical" else (1920, 1080)
    b = p.chromium.launch(**({"executable_path": chrome()} if chrome() else {})); q = b.new_page(viewport=dict(width=W, height=H))
    q.goto("file://" + os.path.join(HERE, "template.html"))
    if cfg["brand"].get("font_file"):
        import base64
        d = base64.b64encode(open(cfg["brand"]["font_file"], "rb").read()).decode()
        q.add_style_tag(content=f"@font-face{{font-family:Brand;src:url(data:font/woff2;base64,{d});font-weight:100 1000}}")
    q.evaluate("([c,t])=>init(c,t)", [cfg, time]); q.evaluate("document.fonts.load('700 40px Brand').catch(()=>0).then(()=>1)"); q.wait_for_timeout(250)
    return b, q

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("brief"); ap.add_argument("out"); ap.add_argument("--shape", default="both", choices=["both", "vertical", "wide"])
    ap.add_argument("--check", action="store_true"); ap.add_argument("--models", default="models"); a = ap.parse_args()
    cfg = json.load(open(a.brief)); os.makedirs(a.out, exist_ok=True)
    for k in ("name", "accent", "background"):
        if not cfg.get("brand", {}).get(k): die(f"brand.{k} is missing")
    for k in ("accent", "background"):
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", cfg["brand"][k]): die(f"brand.{k} must look like #1440dc")
    ok = {"messages", "number", "app", "form", "cta"}
    for i, s in enumerate(cfg["scenes"]):
        if s.get("type") not in ok: die(f"scene {i + 1}: type must be one of {sorted(ok)}")
    time, v = speak(cfg, a.out, a.models); print(f"length {time['dur']} s, {sum(len(s['say'].split()) for s in cfg['scenes'])} words")
    if time["dur"] > 35: print("WARNING: over 35 seconds. Cut words.")
    bed = music(len(v)); bed *= np.sqrt((v[np.abs(v) > .02] ** 2).mean()) * 10 ** (-20 / 20) / np.sqrt((bed ** 2).mean())
    m = v + bed; wav = f"{a.out}/sound.wav"; sf.write(wav, m / np.abs(m).max() * .9, SR)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        for shape in (["vertical", "wide"] if a.shape == "both" else [a.shape]):
            b, q = page(p, cfg, time, shape)
            for w in q.evaluate("overflow()"): print(f"WARNING ({shape}): {w}. Shorten the text.")
            if a.check:
                for i, l in enumerate(time["lines"]):
                    q.evaluate(f"seek({l['end'] - .05})"); q.screenshot(path=f"{a.out}/{shape}_{i + 1}.jpg", type="jpeg", quality=88)
                b.close(); continue
            tmp, fin = f"{a.out}/_{shape}.mp4", f"{a.out}/{re.sub('[^a-z0-9]+', '_', cfg['brand']['name'].lower())}_{shape}.mp4"
            f = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "30", "-i", "-", "-i", wav, "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
                "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5:LRA=9", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", tmp], stdin=subprocess.PIPE)
            for i in range(round(time["dur"] * 30)): q.evaluate(f"seek({i / 30})"); f.stdin.write(q.screenshot(type="jpeg", quality=92))
            f.stdin.close()
            if f.wait(): die("ffmpeg failed")
            os.replace(tmp, fin); b.close(); print("made", fin)

if __name__ == "__main__": main()
