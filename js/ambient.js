// Original ambient score generated in the browser with the Web Audio API.
// No audio file is needed and nothing is copied from a third party.
// Starts only when the visitor presses the sound toggle (browsers block autoplay anyway).
(() => {
  'use strict';

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    window.MemoriaAmbient = { toggle: () => false };
    return;
  }

  const BELL_NOTES = [293.66, 369.99, 440.0, 554.37, 659.25, 739.99]; // D major, mostly pentatonic
  const PAD = [73.42, 110.0, 164.81, 220.0];                          // D2 A2 E3 A3
  const VOLUME = 0.42;

  let ctx = null;
  let master = null;
  let bellTimer = null;
  let playing = false;
  let stopTimer = null;

  function build() {
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // Warm, slowly breathing pad
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;
    filter.connect(master);

    const breath = ctx.createOscillator();
    breath.frequency.value = 0.04;
    const breathDepth = ctx.createGain();
    breathDepth.gain.value = 420;
    breath.connect(breathDepth);
    breathDepth.connect(filter.frequency);
    breath.start();

    PAD.forEach((freq, i) => {
      [-7, 0, 7].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = 0.06 / (i + 1);
        osc.connect(g);
        g.connect(filter);
        osc.start();
      });
    });
  }

  // Sparse, soft bell notes drifting over the pad
  function playBell() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const freq = BELL_NOTES[Math.floor(Math.random() * BELL_NOTES.length)];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.09, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 3.3);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  function start() {
    if (!ctx) build();
    clearTimeout(stopTimer);
    ctx.resume();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(VOLUME, now, 1.6);
    if (!bellTimer) {
      const scheduleNext = () => {
        playBell();
        bellTimer = setTimeout(scheduleNext, 2200 + Math.random() * 2300);
      };
      bellTimer = setTimeout(scheduleNext, 1200);
    }
  }

  function stop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(0, now, 0.5);
    clearTimeout(bellTimer);
    bellTimer = null;
    stopTimer = setTimeout(() => ctx && ctx.suspend(), 1800);
  }

  window.MemoriaAmbient = {
    toggle() {
      playing = !playing;
      if (playing) start();
      else stop();
      return playing;
    }
  };
})();
