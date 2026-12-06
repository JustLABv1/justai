# Headless browser bot that joins a web meeting and forwards its audio to JustAI.
# One container runs one bot for one meeting; see README.md.
#
# Wolfi (glibc, rolling, CVE-focused) keeps the image free of the long tail of unfixed Debian
# vulnerabilities. The base is pinned by its multi-arch index digest; Renovate bumps it.
FROM cgr.dev/chainguard/wolfi-base:latest@sha256:f451ed0bb366a673c00f8c785c525714aee443096c7e2376b7b98aa0b74c88d7

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright

COPY requirements.txt /tmp/requirements.txt
# Only Playwright's headless Chromium shell is needed. Its `--with-deps` installer only knows
# apt, so the shared libraries the shell links against are installed explicitly (libatomic is
# for Playwright's bundled Node driver; font-liberation gives pages a basic font).
# pip is removed afterwards: nothing is installed at runtime, and its vendored libraries are
# the only Python packages scanners would flag.
RUN apk add --no-cache \
        python-3.13 \
        py3.13-pip \
        alsa-lib \
        at-spi2-core \
        dbus-libs \
        eudev-libs \
        font-liberation \
        libatk-1.0 \
        libatk-bridge-2.0 \
        libatomic \
        libdrm \
        libnspr \
        libnss \
        libxcomposite \
        libxdamage \
        libxfixes \
        libxkbcommon \
        libxrandr \
        mesa-gbm \
        'openssl-4.0-libcrypto>=4.0.4-r0' \
        'openssl-4.0-libssl>=4.0.4-r0' \
    && python3.13 -m pip install --root-user-action=ignore --break-system-packages \
        -r /tmp/requirements.txt \
    && python3.13 -m playwright install --only-shell chromium \
    && apk del --no-cache py3.13-pip \
    && rm -rf /tmp/requirements.txt \
    && ln -sf /usr/bin/python3.13 /usr/bin/python \
    && adduser -D -u 10001 bot

WORKDIR /app
COPY meeting_bot /app/meeting_bot
COPY tests /app/tests

USER bot
ENTRYPOINT ["python", "-m", "meeting_bot"]
