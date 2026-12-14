// Synthesised WebAudio sound effects (no samples). iOS needs unlock() inside a user gesture.
export class Sfx {
  constructor() {
    this.ctx = null;
    try { this.muted = localStorage.getItem('bh_muted') === '1'; } catch (_) { this.muted = false; }
    this.engines = {};
    try { this.musicMuted = localStorage.getItem('bh_music_off') === '1'; } catch (_) { this.musicMuted = false; }
    this.scoreMode = ''; this.scoreStep = 0; this.scoreNext = 0;
  }
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
      this.master.connect(comp); comp.connect(c.destination);
      const len = c.sampleRate * 2;
      this.white = c.createBuffer(1, len, c.sampleRate);
      this.brown = c.createBuffer(1, len, c.sampleRate);
      const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const r = Math.random() * 2 - 1; w[i] = r; last = (last + 0.02 * r) / 1.02; b[i] = last * 3.5; }
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
    const buf = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
    s.buffer = buf; s.connect(this.ctx.destination); s.start(0);
  }
  get ok() { return !!this.ctx && this.ctx.state === 'running'; }
  setMuted(m) {
    this.muted = m; try { localStorage.setItem('bh_muted', m ? '1' : '0'); } catch (_) {}
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }
  setMusicMuted(off) {
    this.musicMuted = off;
    try { localStorage.setItem('bh_music_off', off ? '1' : '0'); } catch (_) {}
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(off || this.scoreMode==='silent' ? 0 : .38, this.ctx.currentTime,.08);
  }
  scoreVoice(midi, time, duration, level, kind='strings') {
    const c=this.ctx, gain=c.createGain(), filter=c.createBiquadFilter(), f=440*2**((midi-69)/12);
    filter.type='lowpass'; filter.frequency.value=kind==='brass'?1050:kind==='pulse'?500:1800; filter.Q.value=.5;
    const a=c.createOscillator(), b=c.createOscillator();
    a.type=kind==='pulse'?'sine':'triangle'; b.type=kind==='brass'?'sawtooth':'triangle';
    a.frequency.value=f; b.frequency.value=f; b.detune.value=kind==='pulse'?0:7;
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.linearRampToValueAtTime(level,time+Math.min(.20,duration*.3));
    gain.gain.setValueAtTime(level*.68,time+duration*.75);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration+.17);
    a.connect(filter); b.connect(filter); filter.connect(gain); gain.connect(this.musicBus);
    a.start(time); b.start(time); a.stop(time+duration+.20); b.stop(time+duration+.20);
    a.onended=()=>{a.disconnect();b.disconnect();filter.disconnect();gain.disconnect();};
  }
  scoreDrum(time, accent) {
    const c=this.ctx, osc=c.createOscillator(), g=c.createGain();
    osc.frequency.setValueAtTime(accent?112:74,time);osc.frequency.exponentialRampToValueAtTime(38,time+.22);
    g.gain.setValueAtTime(accent?.23:.12,time);g.gain.exponentialRampToValueAtTime(.0001,time+.32);
    osc.connect(g);g.connect(this.musicBus);osc.start(time);osc.stop(time+.35);osc.onended=()=>{osc.disconnect();g.disconnect();};
  }
  // Original adaptive minor-key orchestral-style score, generated in WebAudio.
  updateScore(mode,stage) {
    if(!this.ok)return;
    const c=this.ctx;
    if(!this.musicBus){this.musicBus=c.createGain();this.musicBus.gain.value=0;this.musicBus.connect(this.master);}
    const active=mode==='play'||mode==='title'||mode==='card';
    const key=active?mode+':'+stage:'silent';
    if(key!==this.scoreMode){this.scoreMode=key;this.scoreStep=0;this.scoreNext=c.currentTime+.06;this.musicBus.gain.setTargetAtTime(active&&!this.musicMuted?.38:0,c.currentTime,.09);}
    if(!active||this.musicMuted){this.scoreNext=c.currentTime+.08;return;}
    if(this.scoreNext<c.currentTime)this.scoreNext=c.currentTime+.04;
    const beat=60/(mode==='play'?[96,124,108,116][stage]:76), step=beat/2;
    const progression=[[38,50,53,57],[34,46,50,53],[41,53,57,60],[36,48,52,55]];
    const motif=[62,65,69,67,65,62,60,57,58,62,65,69,67,65,64,60];
    while(this.scoreNext<c.currentTime+.16){
      const i=this.scoreStep++, s=i%8, chord=progression[Math.floor(i/8)%4], t=this.scoreNext;
      if(s===0){this.scoreVoice(chord[0],t,beat*3.8,.12,'pulse');for(let j=1;j<4;j++)this.scoreVoice(chord[j],t,beat*3.6,.035,'strings');}
      if(mode==='play'){this.scoreVoice(chord[1+(s%3)],t,step*.82,.046,'strings');if(s===0||s===3||s===4||s===6)this.scoreDrum(t,s===0||s===4);}
      if(s%2===0)this.scoreVoice(motif[(Math.floor(i/2))%motif.length],t,beat*.82,.053,mode==='play'?'brass':'strings');
      this.scoreNext+=step;
    }
  }
  _out(node, pan) {
    const c = this.ctx;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(this.master); }
    else node.connect(this.master);
  }
  _noise(o) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0), dur = o.dur;
    const src = c.createBufferSource(); src.buffer = o.buf === 'brown' ? this.brown : this.white; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.f0, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); this._out(g, o.pan);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  _tone(o) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0), dur = o.dur;
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t); if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack || 0.005));
    if (o.hold) g.gain.setValueAtTime(o.gain, t + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); this._out(g, o.pan); osc.start(t); osc.stop(t + dur + 0.05);
  }
  gun(pan = 0) {
    if (!this.ok) return;
    this._noise({ dur: 0.16, gain: 0.45, f0: 3200, f1: 300, pan });
    this._tone({ f0: 150, f1: 42, dur: 0.18, gain: 0.55, pan });
    this._noise({ buf: 'brown', dur: 0.6, gain: 0.35, f0: 500, f1: 90, delay: 0.015, pan });
  }
  bigGun() {
    if (!this.ok) return;
    this._noise({ dur: 0.14, gain: 0.6, f0: 4000, f1: 500 });
    this._tone({ f0: 80, f1: 26, dur: 0.7, gain: 0.9 });
    this._noise({ buf: 'brown', dur: 1.8, gain: 0.9, f0: 900, f1: 50, attack: 0.01 });
  }
  explosion(vol = 1, pan = 0) {
    if (!this.ok || vol < 0.02) return;
    this._noise({ buf: 'brown', dur: 2.2, gain: 0.9 * vol, f0: 800, f1: 45, attack: 0.01, pan });
    this._noise({ dur: 0.6, gain: 0.35 * vol, f0: 3000, f1: 300, pan });
    this._tone({ f0: 60, f1: 22, dur: 0.9, gain: 0.7 * vol, pan });
  }
  flak(vol = 0.6, pan = 0) {
    if (!this.ok || vol < 0.02) return;
    this._noise({ dur: 0.35, gain: 0.5 * vol, f0: 1400, f1: 400, filter: 'bandpass', q: 0.8, pan });
    this._noise({ buf: 'brown', dur: 0.9, gain: 0.5 * vol, f0: 400, f1: 80, pan });
  }
  splash(vol = 0.6, pan = 0) {
    if (!this.ok || vol < 0.02) return;
    this._noise({ dur: 1.4, gain: 0.3 * vol, f0: 2600, f1: 700, filter: 'bandpass', q: 0.5, attack: 0.04, pan });
    this._noise({ buf: 'brown', dur: 1.0, gain: 0.4 * vol, f0: 500, f1: 120, pan });
  }
  whistle(dur = 1.2, vol = 0.18) {
    if (!this.ok) return;
    this._tone({ f0: 2100, f1: 520, dur, gain: vol, attack: 0.3 });
  }
  clang() {
    if (!this.ok) return;
    this._tone({ type: 'square', f0: 380, f1: 160, dur: 0.18, gain: 0.25 });
    this._noise({ dur: 0.25, gain: 0.4, f0: 5000, f1: 1500, filter: 'bandpass', q: 2 });
  }
  alarm() {
    if (!this.ok) return;
    for (let i = 0; i < 3; i++) {
      this._tone({ type: 'square', f0: 880, dur: 0.16, hold: 0.12, gain: 0.08, delay: i * 0.36 });
      this._tone({ type: 'square', f0: 660, dur: 0.16, hold: 0.12, gain: 0.08, delay: i * 0.36 + 0.18 });
    }
  }
  blip(f = 880) { if (this.ok) this._tone({ type: 'triangle', f0: f, dur: 0.09, gain: 0.15 }); }
  fanfare() {
    if (!this.ok) return;
    const n = [392, 523, 659, 784, 659, 784, 1046];
    const d = [0.18, 0.18, 0.18, 0.42, 0.16, 0.16, 0.9];
    let t = 0;
    n.forEach((f, i) => {
      this._tone({ type: 'sawtooth', f0: f, dur: d[i] + 0.05, hold: d[i] * 0.7, gain: 0.07, delay: t });
      this._tone({ type: 'triangle', f0: f / 2, dur: d[i] + 0.05, hold: d[i] * 0.7, gain: 0.12, delay: t });
      t += d[i];
    });
  }
  // continuous engine drone (planes / ship / tank)
  engine(name, base = 62, type = 'sawtooth', cutoff = 420) {
    if (!this.ok || this.engines[name]) return;
    const c = this.ctx, g = c.createGain(); g.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = o2.type = type; o1.frequency.value = base; o2.frequency.value = base * 1.04;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7; lg.gain.value = base * 0.05;
    lfo.connect(lg); lg.connect(o1.frequency);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(); o2.start(); lfo.start();
    this.engines[name] = { g, o1, o2, lfo, base };
  }
  engineSet(name, level, pitch = 1) {
    const e = this.engines[name]; if (!e) return;
    const t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(Math.max(0, level) * 0.2, t, 0.08);
    e.o1.frequency.setTargetAtTime(e.base * pitch, t, 0.15);
    e.o2.frequency.setTargetAtTime(e.base * 1.04 * pitch, t, 0.15);
  }
  engineStop(name) {
    const e = this.engines[name]; if (!e) return;
    const t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(0, t, 0.1);
    [e.o1, e.o2, e.lfo].forEach((o) => o.stop(t + 0.6));
    delete this.engines[name];
  }
  stopAllEngines() { Object.keys(this.engines).forEach((k) => this.engineStop(k)); }
}
