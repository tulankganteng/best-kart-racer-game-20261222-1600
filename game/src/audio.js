'use strict';
window.GerobakAudio = (() => {
  let ctx=null, master=null, engine=null, engineGain=null, muted=false;
  function ensure(){
    if(ctx) { if(ctx.state==='suspended') ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    ctx=new AC(); master=ctx.createGain(); master.gain.value=muted?0:0.5; master.connect(ctx.destination);
    engine=ctx.createOscillator(); engine.type='sawtooth'; engine.frequency.value=55;
    const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=420;
    engineGain=ctx.createGain(); engineGain.gain.value=0;
    engine.connect(f).connect(engineGain).connect(master); engine.start();
  }
  function tone(freq,dur,type='sine',vol=0.18,slide=0,delay=0){
    if(!ctx||muted) return; const t=ctx.currentTime+delay;
    const o=ctx.createOscillator(),g=ctx.createGain(); o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+dur);
    g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g).connect(master); o.start(t); o.stop(t+dur+0.02);
  }
  function noise(dur,vol=0.12,freq=1200){
    if(!ctx||muted) return; const n=Math.floor(ctx.sampleRate*dur),buf=ctx.createBuffer(1,n,ctx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
    const s=ctx.createBufferSource(); s.buffer=buf; const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=freq;
    const g=ctx.createGain(); g.gain.value=vol; s.connect(f).connect(g).connect(master); s.start();
  }
  return {
    ensure,
    setEngine(speedRatio,racing){ if(engine){engine.frequency.value=52+speedRatio*165; engineGain.gain.value=racing&&!muted?0.035+speedRatio*0.05:0;} },
    beep(final){ tone(final?880:440,final?0.45:0.18,'square',0.16); },
    pickup(){ tone(660,0.12,'triangle',0.2); tone(990,0.18,'triangle',0.2,0,0.09); },
    boost(){ noise(0.45,0.16,700); tone(220,0.45,'sawtooth',0.08,520); },
    splash(){ noise(0.28,0.2,900); },
    crash(){ noise(0.22,0.25,260); tone(90,0.25,'square',0.16,-40); },
    drift(){ noise(0.16,0.07,2100); },
    telolet(){ [392,494,587,784].forEach((f,i)=>tone(f,0.22,'square',0.14,0,i*0.13)); },
    fanfare(){ [523,659,784,1047].forEach((f,i)=>tone(f,0.32,'triangle',0.2,0,i*0.16)); },
    toggleMute(){ muted=!muted; if(master) master.gain.value=muted?0:0.5; return muted; },
    get muted(){return muted;}
  };
})();
