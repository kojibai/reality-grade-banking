/** One opt-in measurement interval. Durations are local observations only.
 * No content, identifiers, timer, microphone, reporting transport or Kai issuance. */
export function createReceizLocalDiagnostics() {
  const start = performance.now();
  const seen = new WeakSet<Blob>();
  let opens = 0, repeatedInputs = 0, openMs = 0;
  let lastAudioEnd: number | null = null, longestGapMs: number | null = null;
  let reloads = 0, voiceChanges = 0;
  const durations = { projection: 0, blockedOnExternal: 0, mainThread: 0, frame: 0, input: 0 };
  const samples = { projection: 0, blockedOnExternal: 0, mainThread: 0, frame: 0, input: 0 };
  const marks: Record<"microphoneEnd" | "recognitionFinal" | "firstText" | "firstSound" | "firstAnswer" | "end", number | null> =
    { microphoneEnd:null, recognitionFinal:null, firstText:null, firstSound:null, firstAnswer:null, end:null };
  return Object.freeze({
    /** Call on actual playback, not on receipt of a chunk. */
    mark(event: keyof typeof marks | "audioEnd" | "audioStart" | "reload" | "voiceChange") {
      const elapsed = performance.now() - start;
      if (event === "reload") reloads++;
      else if (event === "voiceChange") voiceChanges++;
      else if (event === "audioEnd") lastAudioEnd = elapsed;
      else if (event === "audioStart") {
        marks.firstSound ??= elapsed;
        if (lastAudioEnd !== null) longestGapMs = Math.max(longestGapMs ?? 0, elapsed - lastAudioEnd);
        lastAudioEnd = null;
      } else if (Object.hasOwn(marks, event)) marks[event] ??= elapsed;
    },
    duration(event: keyof typeof durations, ms: number) {
      if (!Object.hasOwn(durations, event) || !Number.isFinite(ms) || ms < 0) return;
      samples[event]++;
      durations[event] = Math.max(durations[event], ms);
    },
    beginOpen(file: Blob) {
      const now = performance.now();
      opens++;
      if (seen.has(file)) repeatedInputs++;
      seen.add(file);
      return () => { openMs += performance.now() - now; };
    },
    report() {
      return { opens, repeatedInputs, openMs, marksMs:{...marks}, longestGapMs, reloads, voiceChanges,
        samples:{...samples}, maxMs:{...durations} };
    },
  });
}
