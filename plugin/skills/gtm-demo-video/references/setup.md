# Voice and tools

Install: `pip install playwright soundfile scipy numpy`. ffmpeg and Chrome or Chromium must be present.

| Language | Engine | Set in the brief |
| --- | --- | --- |
| English, Spanish, French, Italian, Portuguese, Hindi, Japanese, Chinese | `pip install kokoro-onnx` | `"voice_engine": "kokoro"`, `"voice": "af_heart"`, `"lang": "en-us"` |
| German and many others | `pip install piper-tts` | `"voice_engine": "piper"`, `"voice": "folder/de_DE-thorsten-high.onnx"` |
| The user's own voice | none | `"voice_engine": "recorded"`, `"recording": ["1.wav", "2.wav"]`, one file per scene |

Model files go in the folder passed as `--models`:

- Kokoro: `kokoro-v1.0.onnx` and `voices-v1.0.bin` from https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
- Piper: archives named `vits-piper-<language>-<voice>.tar.bz2` from https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models. Keep the `.onnx.json` file beside the model. Check each voice's MODEL_CARD for its licence. Thorsten (German) is CC0.

Never clone or imitate a real person's voice without their clear permission.

**Pronunciation:** if a name is read wrongly, put a sound-alike spelling in the scene's `say_as`. The captions still use `say`.

**Timing:** `at` values run from 0 to 1 within a scene's spoken line. Leave out `captions` to split them automatically.

**Font:** set `brand.font_file` to a licensed `.woff2` file.

**Music:** the script makes its own quiet chords, so there is nothing to license.
