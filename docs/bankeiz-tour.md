# A day with Bankeiz

The additional film on [Learn](https://bankeiz.com/learn/#tour) follows everyday questions across personal finances, creative work, client relationships, commerce and group decisions. A viewer searches chapters, chooses a question, opens the corresponding guide, copies a chapter link or downloads the film. The separate [Creator Circle guide](creator-circle.md) covers free invitations and commission reporting.

## What the viewer sees

The walkthrough combines existing Bankeiz films, an original 32-second vertical introduction and 63 narrated lessons. Public product examples illustrate the controls. The short film and new lessons use a local synthetic voice. The player reads a small chapter index. Playback starts on request. Tab storage holds only a viewing position. Download the MP4 for offline viewing. The web player also provides [English captions](../public/bankeiz-tour/day.en.vtt).

Each answer pairs an action with a way to check the result. Recovery depends on the private copies a person keeps. A signature identifies an exact version. A receipt answers a payment question. These distinctions matter when somebody loses a phone, faces an urgent request or disputes a delivery.

## Rebuild the films

Use a separate empty workspace for temporary files. Install ffmpeg with ffprobe, Python with Pillow, NumPy, soundfile and kokoro-onnx, the repository dependencies and Chrome. Place the [Kokoro v1.0 ONNX model and voice bank](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) in that workspace as `model.onnx` and `voices.bin`. The narration uses the quantized model, af_heart voice and US English. The site ships the rendered media only. The graphics reuse Bankeiz artwork, public product previews and the Inter fonts in scripts/social/fonts.

```sh
export CREATOR_AUDIO=/path/to/film-workspace
python3 scripts/render-bankeiz-tour.py intro
node scripts/render-creator-circle.mjs
node scripts/prepare-tour-screens.mjs
python3 scripts/render-bankeiz-tour.py voice
python3 scripts/render-bankeiz-tour.py clips
python3 scripts/render-bankeiz-tour.py slides
python3 scripts/render-bankeiz-tour.py join
```

The short film uses `scripts/creator-narration.txt` for both speech and captions. The script in `scripts/bankeiz-tour.txt` defines groups, film inserts and lesson text. The join step produces a fast-start MP4, chapter markers, caption track and matching JSON index. The screen preparer checks every current operating manual topic. The join step checks existing film coverage. Change chapter links in the renderer and regenerate the index with the film.

## Checks

Run the tour, Creator Circle and upgrade tests. After building, run `node scripts/check-creator-circle-browser.mjs` with BANK_BROWSER_EXECUTABLE set to Chrome. Set TEST_WEBKIT=1 to exercise WebKit too. Decode the entire MP4 with ffmpeg and compare embedded chapter times against the JSON index. In a fresh browser, open Learn with a chapter link, confirm the film stays unloaded, search for a lost phone, play that chapter and seek across a boundary. Check the title and destination together. Open a question, play its answer, then verify the attached guide. Check a narrow screen, both themes and a clean reload. Use synthetic test identities for referral testing and keep settlement out of the demonstration.
