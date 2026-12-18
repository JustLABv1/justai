# JustAI website

Public homepage for JustAI. A static Next.js export served by nginx; it is not
part of the product and is not installed by the Helm chart or Compose stack.

```bash
pnpm install
pnpm dev          # http://localhost:3100
pnpm build        # writes the static site to out/
```

## Design

Colors, font and logo follow the app (`services/frontend/app/globals.css`) and
the logo kit (`design/justai-logo-kit/GUIDELINES.md`): Paper/Ink neutrals, one
primary blue, system UI font, light and dark via `prefers-color-scheme`.

`components/processing-timeline.tsx` is a port of the app's
`ProcessingTimeline`; `video-pipeline-demo.tsx` drives it with a scripted run.
`components/speaker-name-flow.tsx` is a port of the app's `SpeakerNameFlow`;
`speakers.tsx` shows it with invented names. When an app component changes, copy
the drawing code over again.

## Container

```bash
docker build -t justai-website services/website
docker run -p 8080:8080 justai-website   # health: /healthz
```

With Compose (`compose.yaml`; read-only container, no capabilities):

```bash
cd services/website
docker compose up -d                  # pulls ghcr.io/justlabv1/justai-website:latest
docker compose up -d --build          # or build from source
```

`WEBSITE_PORT` (default `8080`), `WEBSITE_BIND` (default `127.0.0.1`, set
`0.0.0.0` without a reverse proxy on the host) and `WEBSITE_IMAGE` can be set
in the environment or a `.env` file next to `compose.yaml`.

`.github/workflows/website.yml` publishes
`ghcr.io/justlabv1/justai-website:latest` and `:sha-<commit>` on every change
to `services/website` on `main`, independent of JustAI releases. The image runs
as non-root nginx on port 8080 and needs no configuration.
