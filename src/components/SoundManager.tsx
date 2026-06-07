let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioContext) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      sharedAudioContext = new AudioContextClass();
    }
  }
  if (sharedAudioContext && sharedAudioContext.state === "suspended") {
    // Resume context on user action
    sharedAudioContext.resume().catch((err) => console.log("AudioContext resume failed:", err));
  }
  return sharedAudioContext;
}

export function playPegTick(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.type = "sine";
  // Add minor variance around peg collision tick (~440Hz)
  osc.frequency.setValueAtTime(420 + Math.random() * 40, ctx.currentTime);

  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);

  osc.start();
  osc.stop(ctx.currentTime + 0.15);
}

export function playLandingArpeggio(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Ascending C4-E4-G4 arpeggio
  const notes = [261.63, 329.63, 392.00];
  const delay = 0.12;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = "triangle"; // warmer timbre for regular landing
    osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * delay);

    gain.gain.setValueAtTime(0, ctx.currentTime + idx * delay);
    gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + idx * delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * delay + 0.35);

    osc.start(ctx.currentTime + idx * delay);
    osc.stop(ctx.currentTime + idx * delay + 0.4);
  });
}

export function playEdgeWinFanfare(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Higher pitch fanfare for bins 0 or 12: C4-E4-G4-C5 arpeggiator
  const notes = [261.63, 329.63, 392.00, 523.25];
  const delay = 0.08;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = "sawtooth"; // brighter, celebratory fanfare
    osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * delay);

    gain.gain.setValueAtTime(0, ctx.currentTime + idx * delay);
    gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + idx * delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * delay + 0.4);

    osc.start(ctx.currentTime + idx * delay);
    osc.stop(ctx.currentTime + idx * delay + 0.45);
  });
}
