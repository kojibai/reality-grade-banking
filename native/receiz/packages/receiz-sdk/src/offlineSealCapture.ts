// The package passes its own capture to the canonical document and signature
// implementations. A missing capture must never fall through to another owner.
export function nextSealKaiUpulse(): never {
  throw new TypeError("offline_seal_capture_required");
}
export { nextSealKaiUpulse as readSealKai };
