# Voice devices

A voice device is a client without a browser, such as a smart speaker, that
lets one user talk to JustAI. JustAI provides pairing, a device token and a
realtime voice connection. It contains nothing specific to a product; firmware
lives elsewhere.

The feature follows the platform features `ai` and `voice`.

## Pairing

The device shows a code, the signed-in user enters it under
**Profile → Voice devices**.

1. `POST /api/v1/devices/pairing` with `{"model": "...", "softwareVersion": "..."}`
   answers `{"deviceCode", "userCode", "expiresIn", "interval"}`. Show
   `userCode` (`ABCD-EFGH`), keep `deviceCode` on the device.
2. Poll `POST /api/v1/devices/pairing/token` with `{"deviceCode": "..."}` every
   `interval` seconds:
   - `202`: not entered yet.
   - `200`: `{"status", "token", "name"}`. The token (`jdv_...`) is handed out once.
   - `410`: expired or already collected. Start again.

A device without a screen can use a token created in the same place instead.

The token is valid only for the connection below, for one user in one
organization, and is stored hashed. Removing the device, or signing the user out
everywhere, revokes it.

## Realtime connection

`GET /api/v1/devices/realtime` with `Authorization: Bearer jdv_...` upgrades to a
WebSocket. Requests with an `Origin` header are refused, since browsers have no
use for it. A reverse proxy has to pass the `Upgrade` and `Connection` headers.

The events are those of OpenAI's Realtime API, so existing clients work. Behind
them is a normal JustAI chat turn: transcription, chat endpoint with the
workspace's tools and knowledge, and speech output sentence by sentence.

The device decides when somebody has finished speaking:

| Device sends | Meaning |
| --- | --- |
| `session.update` | Instructions, the device's own tools, input sample rate (`audio.input.format.rate`, 24000 by default) |
| `input_audio_buffer.append` | Base64 PCM, 16 bit, little endian, mono |
| `input_audio_buffer.commit`, `response.create` | End of speech, ask for the answer |
| `conversation.item.create` | Result of a device tool (`function_call_output`) or a note for the model (`message`) |
| `response.cancel` | Stop the answer |

| JustAI sends | Meaning |
| --- | --- |
| `conversation.item.input_audio_transcription.completed` | What was understood |
| `response.output_audio.delta` | Base64 PCM, 24 kHz, 16 bit, mono |
| `response.output_audio_transcript.delta`, `.done` | The words of the answer |
| `response.output_item.done` with a `function_call` | Run a device tool. The turn continues after its result and `response.create` |
| `response.done` | Answer finished |
| `error` | `input_audio_buffer_commit_empty` means nothing was said |

Turns continue the device's last chat if it was used within five minutes. Tools
that need approval are never run from a device; the model tells the user to use
the app.

### JustAI extensions

All of them are optional.

- `session.created` carries `session.justai` with the owner's settings: `name`,
  `language`, `verifyWakeWord` and `followUp` (keep listening after an answer).
- `session.update` may carry `session.justai` with `model`, `softwareVersion` and
  `wake`: `{"phrase": "Okay Nabu", "audioMs": 2000}`. The first `audioMs`
  milliseconds of audio then hold the wake word. They are cut off the request
  and, if `verifyWakeWord` is on, transcribed and compared with the phrase.
- `justai.wake_rejected` says the wake word was not in that audio. Nothing is
  answered or stored in a chat, and the device should go back to waiting
  silently. If the check itself fails or takes longer than four seconds, the wake
  counts as real.
