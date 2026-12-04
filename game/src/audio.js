// Synthesised sound effects on WebAudio: no audio files, nothing fetched. The
// context is created lazily on the first user gesture, so a silent page load stays
// silent and headless runs never touch audio.
export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.5, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  function scanPing() {
    tone(880, 0.5, 'sine', 0.5, 1760);
    setTimeout(() => tone(1320, 0.4, 'sine', 0.35, 2640), 120);
  }

  function discovery() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.5), i * 110));
  }

  function hit() {
    tone(140, 0.25, 'sawtooth', 0.6, 60);
  }

  function coin() {
    tone(1200, 0.12, 'square', 0.25, 1800);
  }

  function win() {
    [392, 523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'triangle', 0.45), i * 140));
  }

  function setThrust(on) {
    if (!ensure()) return;
    try {
      if (on && !thrustNodes) {
        if (ctx.state === 'suspended') void ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.value = 55;
        filter.type = 'lowpass';
        filter.frequency.value = 220;
        gain.gain.value = 0.05;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start();
        thrustNodes = { osc, gain };
      } else if (!on && thrustNodes) {
        thrustNodes.osc.stop();
        thrustNodes.osc.disconnect();
        thrustNodes.gain.disconnect();
        thrustNodes = null;
      }
    } catch {
      thrustNodes = null;
    }
  }

  return { scanPing, discovery, hit, coin, win, setThrust };
}
