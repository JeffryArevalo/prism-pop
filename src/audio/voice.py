"""The announcer. Speaks the cheer words with the open Kokoro voice model (Apache 2.0 licence, so the clips may be published),
   gives them depth and a hall, and writes them as small mp3 files into ../js/voice.js.
   Usage: python voice.py <folder with model.onnx, voices.bin, config.json> [try]
   "try" only makes the raw words with several voices, to compare them."""
import base64, json, os, subprocess, sys, site
sys.path.append(site.getusersitepackages())
import numpy as np, onnxruntime as ort
HERE = os.path.dirname(os.path.abspath(__file__)); K = sys.argv[1]; OUT = os.environ.get('OUT') or os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True); SR = 24000
WORDS = {                               # name: (sounds in the phonetic alphabet, speed)
    'shiny': ('ʃˈIni!', .88), 'bright': ('bɹˈIt!', .80), 'brilliant': ('bɹˈɪljənt!', .86), 'dazzling': ('dˈæzəlɪŋ!', .86),
    'radiant': ('ɹˈAdiənt!', .84), 'spectacular': ('spɛktˈækjələɹ!', .84), 'prismpop': ('pɹˈɪzəm pˈɑp!', .80),
}
vocab = json.load(open(os.path.join(K, 'config.json'), encoding='utf-8'))['vocab']
voices = np.load(os.path.join(K, 'voices.bin'), allow_pickle=False)
model = ort.InferenceSession(os.path.join(K, 'model.onnx'), providers=['CPUExecutionProvider'])
def speak(text, voice, speed):
    ids = [vocab[ch] for ch in text]; mix = sum(voices[n] * w for n, w in voice)
    a = model.run(None, {'tokens': np.array([[0, *ids, 0]], np.int64), 'style': mix[len(ids)].astype(np.float32), 'speed': np.array([speed], np.float32)})[0].reshape(-1)
    loud = np.where(np.abs(a) > .012)[0]; a = a[max(0, loud[0] - 240):loud[-1] + 1200]; return a / np.abs(a).max() * .9
def save(name, a):
    p = os.path.join(OUT, name + '.wav'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', p], input=a.astype(np.float32).tobytes(), check=True); return p
def pitch(a):
    f = []
    for s in range(0, len(a) - 1200, 480):
        w = a[s:s + 1200]
        if np.sqrt((w * w).mean()) < .06: continue
        r = np.correlate(w, w, 'full')[1199:]; lo, hi = SR // 320, SR // 60; k = lo + int(np.argmax(r[lo:hi]))
        if r[k] > .45 * r[0]: f.append(SR / k)
    return round(float(np.median(f))) if f else 0
if 'try' in sys.argv:
    for v in ('am_onyx', 'am_fenrir', 'am_adam', 'am_michael', 'bm_george', 'bm_lewis', 'am_eric'):
        made = {w: speak(t, [(v, 1)], s) for w, (t, s) in WORDS.items()}
        for w, a in made.items(): save(f'try_{v}_{w}', a)
        print(v, 'pitch Hz', [pitch(a) for a in made.values()], 'seconds', [round(len(a) / SR, 2) for a in made.values()])
    sys.exit()

def ff(a, chain):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', chain, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()
rng = np.random.default_rng(7)
def hall(sec=1.1):                      # a hall: a burst of noise that dies away, starting a moment after the word so it stays clear
    n = int(SR * sec); t = np.arange(n) / SR; x = rng.standard_normal(n) * np.exp(-t * 5.4); k = np.exp(-np.arange(24) / 5.0); x = np.convolve(x, k / k.sum(), 'same'); x[:int(.045 * SR)] = 0
    return x / np.sqrt((x * x).sum())
PITCH, LOW, TWIN, HALL = [float(v) for v in os.environ.get('FINISH', '.97 .13 .09 .09').split()]      # chosen by ear of a speech recogniser: rich, but every word still understood
def finish(a):
    a = np.concatenate([a, np.zeros(int(SR * 1.1))]); pad = lambda b: np.pad(b, (0, max(0, len(a) - len(b))))[:len(a)]
    main = pad(ff(a, f'rubberband=pitch={PITCH}:formant=shifted')); low = pad(ff(a, 'rubberband=pitch=0.5:formant=shifted,lowpass=f=900')); twin = np.roll(pad(ff(a, f'rubberband=pitch={PITCH + .012}:formant=shifted')), int(.014 * SR))
    dry = main + LOW * low + TWIN * twin; n = len(dry); ir = hall(); F = 2 ** int(np.ceil(np.log2(n + len(ir))))
    wet = np.fft.irfft(np.fft.rfft(dry, F) * np.fft.rfft(ir, F), F)[:n]; x = dry + HALL * wet
    x = ff(x, 'highpass=f=55,bass=g=3:f=130,equalizer=f=3000:t=q:w=1.1:g=4,treble=g=2.5:f=7000,acompressor=threshold=0.14:ratio=3.5:attack=4:release=90:makeup=2.6,alimiter=limit=0.89:level=false')
    fade = int(.45 * SR); x[-fade:] *= np.linspace(1, 0, fade) ** 1.5; quiet = np.where(np.abs(x) > .006)[0][-1]; return x[:quiet]
clips = {}
for w, (t, s) in WORDS.items():
    p = save(w, finish(speak(t, [('am_onyx', 1)], s))); mp3 = p[:-3] + 'mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', p, '-c:a', 'libmp3lame', '-b:a', '56k', '-ac', '1', '-ar', '24000', '-write_xing', '0', '-id3v2_version', '0', mp3], check=True)
    clips[w] = 'data:audio/mpeg;base64,' + base64.b64encode(open(mp3, 'rb').read()).decode()
if 'FINISH' not in os.environ: open(os.path.join(HERE, '..', 'js', 'voice.js'), 'w', encoding='utf-8').write('/* Made by audio/voice.py: the announcer. */\nconst VOICE = ' + json.dumps(clips, separators=(',', ':')) + ';\n')
print('KB', {w: round(len(c) * .75 / 1024, 1) for w, c in clips.items()})
