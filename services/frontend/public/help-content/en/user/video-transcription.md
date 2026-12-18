# Video transcription

Video transcription turns an existing recording into a searchable transcript with
speakers and a summary.

## Uploading a video {#upload}

1. Open **Video transcription** and click **New video transcription**.
2. Drop your video into the field or click to browse (MP4, MOV, MKV, WebM and
   more).
3. Give it a name and choose the language.
4. Decide whether JustAI should **Separate speakers** and **Polish grammar**.
   The defaults work for most recordings; under **Advanced settings** you choose
   the transcription, speaker separation and grammar models.
5. Click **Start transcription**.

The upload can be paused and resumed. You follow the processing on the next
page, where the first lines already appear as **Live transcript preview**. You
do not have to wait – JustAI processes the video in the background.

If speaker separation takes too long or you do not need it, stop it with **Skip
separation**; likewise grammar polish with **Skip grammar polish**.

## The finished transcript

- **Verbatim / Polished:** switch between the original text and the polished
  version.
- **Play the video:** click a line to jump to that moment in the video.
- **Search transcript:** finds passages and jumps to them.
- **Speaker summary:** shows the recognised speakers. **Play speaker sample**
  tells you who is meant; **Rename speaker** gives them the right name.

## Names from video captions {#name-captions}

For videos with printed name captions, for example from parliamentary TV or talk
shows, JustAI can read the names automatically. Your workspace needs an endpoint
with a vision model for this.

- **When uploading:** turn on **Separate speakers** and then **Recognize names**.
  Under **Advanced settings** you can choose the model and image budget and whether to **Apply
  consistent names automatically**.
- **Later:** in the finished video, choose **Read speaker name captions** in the
  speaker area and **Start caption analysis**.

JustAI reads the names from single video frames and matches them to the
separated voices; it does not recognise faces. Every match comes with an image
as evidence. Uncertain matches stay suggestions that you accept one by one under
**Review captions**.

## Next steps

Summaries, AI questions, sharing and export work as for every transcript, see
[Working with transcripts](/help/user/transcripts).
