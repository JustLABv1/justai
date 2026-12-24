# Voice devices

With a voice device, for example a smart speaker running JustAI firmware, you
talk to JustAI hands-free. The device answers as you: with the models, tools and
knowledge of the workspace you added it in.

## Connect a device {#connect}

1. Turn the device on. It shows a code such as “ABCD-2345”.
2. Open **Profile → Voice devices** and choose **Add device**.
3. Enter the code and a name, for example “Kitchen”.

The code is valid for ten minutes. Only enter codes from a device in front of
you: whoever has the device talks to JustAI as you.

If a device cannot show a code, choose **Use a token instead** and enter the
token on the device.

## Settings {#settings}

- **Answers**, **Speech recognition** and **Speech output** choose the AI
  endpoint for each task. With a ChatGPT plan JustAI can answer, but not listen
  or speak. That needs another endpoint.
- **Check the wake word twice** keeps the device from reacting to ordinary
  conversation. JustAI checks the recording of the wake word again.
- **Keep listening after an answer** allows follow-up questions without the wake
  word. Better leave it off in rooms where people talk a lot.

- **Speak reminders** has the device announce your JustAI reminders on time.

## Reminders and answers on your phone {#reminders}

Say “Remind me at six to take out the bins”. The reminder arrives in the app as
usual, and your devices speak it when it is due. Confirm it on one device or
open the notification, and it is done everywhere.

If an answer is long or has links, say “Send that to my phone”. JustAI saves it
in the chat and sends you a notification.

## Who is speaking {#voices}

If several people use a device, JustAI can learn their voices. Each person says
“Learn my voice, I am Ada” and answers a few easy questions. From then on JustAI
chooses their calendar and starts a chat of their own when they ask something.
All chats stay in the history of the account the device belongs to.

- JustAI keeps an encrypted voiceprint, no recordings. Delete it under
  **Known voices** or by saying “Forget my voice”.
- Only learn voices of people who agree to it.
- Recognition is a guess. With very short requests or in noise JustAI often
  cannot tell, and then says so. A similar voice or a recording can fool it, so
  it never unlocks or permits anything.

## Good to know {#notes}

- Conversations appear in your chat history. A new chat starts after a pause of
  five minutes.
- JustAI does not run tools that need approval through a voice device. Use the
  app for those.
- Anyone in the room can talk to the device and hears your answers.
- A device you remove loses access immediately. If a platform administrator signs
  you out everywhere, you have to connect it again too.
