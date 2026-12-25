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

The token is valid only for the endpoints below, for one user in one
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
- `session.update` may carry `session.justai` with `model`, `softwareVersion`,
  `language` and `wake`. `language` is a two-letter code such as `de`, the language
  the device is set to. It counts while the owner's is `auto`; send it, because a
  wake word alone is too short to tell a language by. `wake` looks like this:
  `{"phrase": "Okay Nabu", "audioMs": 2000}`. The first `audioMs` milliseconds of
  audio then hold the wake word. They are cut off the request and, if `verifyWakeWord` is on, transcribed and compared with the phrase.
- `justai.ask` with `{"text": "..."}`, followed by `response.create`, asks in
  writing instead of `input_audio_buffer.commit`. Use it for something the device
  wants by itself, such as a morning briefing. The text appears in the chat as a
  message of the user, so write it like one.
- `justai.speaker` with `name` says whose voice the request sounded like. It is
  sent only when a learnt voice was recognised with some confidence.
- `justai.wake_rejected` says the wake word was not in that audio. Nothing is
  answered or stored in a chat, and the device should go back to waiting
  silently. If the check itself fails or takes longer than four seconds, the wake
  counts as real.

### Tools JustAI adds

A device's turn has, besides its own tools and those of a chat, `send_to_phone`
(saves an answer in the chat and notifies the user), `learn_voice` and
`forget_voice`. A device tool of the same name is left out.

## Reminders

`GET /api/v1/devices/reminders` with the device token answers
`{"version", "now", "reminders": [{"id", "message", "dueAt"}]}`: what is due
within the coming year, and what was due within the last hour and nobody has
confirmed. The device speaks each reminder at `dueAt` by its own clock.

With `?version=` set to the version it already has, the request waits up to 50
seconds for a change. Ask again right after each answer. The list is empty when
the owner turned **Speak reminders** off.

`POST /api/v1/devices/reminders/{id}/done` confirms a reminder that is due. It
disappears from every device, and its notification counts as read. Reading the
notification in the app has the same effect the other way round.

## Speech

`POST /api/v1/devices/speech` with `{"text": "..."}` (at most 2000 characters, 30
requests a minute) reads a text out in the device's voice. The answer is
`audio/pcm;rate=24000`, 16 bit, little endian, mono, sent while it is made.

## Voices

`learn_voice` keeps a voiceprint made by a small speaker encoder in the backend
(package `voiceid`, the network and weights of Resemblyzer, Apache License 2.0).
A turn's audio is compared only when the owner has learnt voices.

Measured on 40 speakers of LibriSpeech (dev-clean), each learnt from 12 seconds,
in households of two to four people with clear 1.5 to 5 second requests:

| Result | Share |
| --- | --- |
| Recognised | 86 to 92 % |
| Taken for another known person | under 0.5 % |
| Left open | the rest |
| A guest taken for a known person | 1 to 13 %, more often with longer requests and more people |

With loud noise (15 dB), more than half of the requests are left open. A request
under about 1.2 seconds of speech is never compared. The result picks a calendar
and a chat; it must not permit anything.
