# Local builds compile the verified artifact here. CI overrides this named stage
# with the digest-pinned image produced by docker/ffmpeg/Dockerfile.
FROM alpine:3.25 AS ffmpeg-builder

ARG FFMPEG_VERSION=9.0.1
ARG OPENSSL_VERSION=3.5.9
ARG OPENSSL_SHA256=603f5602e2eef00d77fbd429d34dcd5822bb301757a1bc9cdb24c670f1eb859a

# Use an upstream-verified static FFmpeg build. Alpine 3.24 packages FFmpeg
# 8.1.2, which is affected by CVE-2026-64830 and CVE-2026-64831.
# musl gives threads a 128 KiB stack, which FFmpeg's MPEG-TS demuxer overflows after
# a few seconds of input. The linker flag raises it to 8 MiB, the usual glibc size;
# the MPEG-TS run at the end fails the build if it crashes again.
RUN apk add --no-cache \
      build-base \
      curl \
      gnupg \
      linux-headers \
      nasm \
      perl \
      xz \
      zlib-dev \
    && mkdir -p /tmp/ffmpeg-source /tmp/gnupg /opt/ffmpeg/bin \
    && chmod 700 /tmp/gnupg \
    && curl --fail --location --silent --show-error \
      --output /tmp/ffmpeg-source/ffmpeg.tar.xz \
      "https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz" \
    && curl --fail --location --silent --show-error \
      --output /tmp/ffmpeg-source/ffmpeg.tar.xz.asc \
      "https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz.asc" \
    && curl --fail --location --silent --show-error \
      --output /tmp/ffmpeg-source/ffmpeg-devel.asc \
      "https://ffmpeg.org/ffmpeg-devel.asc" \
    && curl --fail --location --silent --show-error \
      --output /tmp/openssl.tar.gz \
      "https://github.com/openssl/openssl/releases/download/openssl-${OPENSSL_VERSION}/openssl-${OPENSSL_VERSION}.tar.gz" \
    && echo "${OPENSSL_SHA256}  /tmp/openssl.tar.gz" | sha256sum -c - \
    && GNUPGHOME=/tmp/gnupg gpg --batch --import /tmp/ffmpeg-source/ffmpeg-devel.asc \
    && GNUPGHOME=/tmp/gnupg gpg --batch --fingerprint \
      | grep -F "FCF9 86EA 15E6 E293 A564  4F10 B432 2F04 D676 58D8" \
    && GNUPGHOME=/tmp/gnupg gpg --batch --verify \
      /tmp/ffmpeg-source/ffmpeg.tar.xz.asc /tmp/ffmpeg-source/ffmpeg.tar.xz \
    && mkdir -p /tmp/openssl-source \
    && tar -xzf /tmp/openssl.tar.gz -C /tmp/openssl-source --strip-components=1 \
    && cd /tmp/openssl-source \
    && ./config no-shared no-tests no-apps no-docs --prefix=/opt/openssl --libdir=lib \
    && make -j"$(getconf _NPROCESSORS_ONLN)" \
    && make install_sw \
    && tar -xJf /tmp/ffmpeg-source/ffmpeg.tar.xz -C /tmp/ffmpeg-source --strip-components=1 \
    && cd /tmp/ffmpeg-source \
    && PKG_CONFIG_PATH=/opt/openssl/lib/pkgconfig ./configure \
      --prefix=/opt/ffmpeg \
      --enable-static \
      --disable-shared \
      --disable-debug \
      --disable-doc \
      --disable-ffplay \
      --enable-openssl \
      --pkg-config-flags=--static \
      --extra-cflags=-I/opt/openssl/include \
      --extra-ldflags=-L/opt/openssl/lib \
      --extra-ldexeflags="-static -Wl,-z,stack-size=8388608" \
    && make -j"$(getconf _NPROCESSORS_ONLN)" \
    && make install \
    && /opt/ffmpeg/bin/ffmpeg -version \
    && /opt/ffmpeg/bin/ffprobe -version \
    && /opt/ffmpeg/bin/ffmpeg -hide_banner -loglevel error \
      -f lavfi -i testsrc2=size=640x360:rate=25 -f lavfi -i sine=sample_rate=48000 \
      -t 20 -c:v mpeg2video -c:a aac -f mpegts /tmp/smoke.ts \
    && /opt/ffmpeg/bin/ffmpeg -hide_banner -loglevel error \
      -f mpegts -i pipe:0 -map 0:a:0 -f null - < /tmp/smoke.ts \
    && rm /tmp/smoke.ts

FROM golang:1.27.5-bookworm AS builder
USER 0
ARG APP_VERSION=dev
# Define cache locations for Go build
ENV GOCACHE=/tmp/go-cache
ENV GOPATH=/go
ENV HOME=/tmp

WORKDIR /app

COPY go.mod go.sum ./

# Run go mod download
RUN go mod download

COPY . .

# Build
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o justai-backend

# Temporary signed security backport, matching JustCD's stable-Alpine pattern.
# Keep source checksums and package metadata so scanners see the shipped version.
FROM alpine:3.25 AS expat-builder
RUN apk add --no-cache alpine-sdk
WORKDIR /src/expat
COPY packaging/expat/APKBUILD ./
# Alpine 3.25 moved abuild's default key directory to XDG config.
RUN abuild-keygen -a -n \
    && set -- /root/.config/abuild/*.rsa.pub \
    && if [ ! -f "$1" ]; then set -- /root/.abuild/*.rsa.pub; fi \
    && [ "$#" -eq 1 ] && [ -f "$1" ] \
    && cp "$1" /etc/apk/keys/ \
    && apk update \
    && abuild -F -r -P /packages \
    && mkdir -p /out/keys \
    && cp "$1" /out/keys/ \
    && find /packages -name 'libexpat-*.apk' -exec cp {} /out/ \; \
    && rm -f "${1%.pub}"

# Optional standalone relay image; the backend remains the default final target.
FROM builder AS relay-builder
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /app/justai-stream-relay ./cmd/stream-relay

FROM alpine:3.25 AS stream-relay
RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates \
    && addgroup -S -g 1001 relay \
    && adduser -S -D -H -u 1001 -G relay relay
COPY --from=relay-builder /app/justai-stream-relay /usr/local/bin/justai-stream-relay
COPY --from=ffmpeg-builder /opt/ffmpeg/bin/ffmpeg /usr/local/bin/ffmpeg
USER 1001:1001
EXPOSE 8080 8443
ENTRYPOINT ["/usr/local/bin/justai-stream-relay"]

FROM alpine:3.25 AS runner
ARG APP_VERSION=dev
WORKDIR /app

LABEL org.opencontainers.image.version=$APP_VERSION

COPY --from=expat-builder /out/keys/ /etc/apk/keys/
COPY --from=expat-builder /out/libexpat-*.apk /tmp/expat/
RUN apk upgrade --no-cache \
    && apk add --no-cache /tmp/expat/*.apk \
    && rm -rf /tmp/expat

# pip is only needed while installing pypdf. Remove packaging tools in the same
# layer so neither the final image nor its layer history keeps setuptools.
RUN apk add --upgrade --no-cache \
    ca-certificates \
    libcrypto3 \
    libssl3 \
    'libexpat>=2.9.0-r0' \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-data-deu \
    tesseract-ocr-data-eng \
    python3 \
    py3-pip \
    tzdata \
    wget \
    && python3 -m venv /opt/templates-venv \
    && /opt/templates-venv/bin/pip install --no-cache-dir pypdf==6.21.4 \
    && /opt/templates-venv/bin/python -c 'import pathlib, shutil, sysconfig; root = pathlib.Path(sysconfig.get_path("purelib")); [shutil.rmtree(path, ignore_errors=True) for name in ("pip", "setuptools", "pkg_resources", "_distutils_hack") for path in (root / name, *root.glob(name + "-*.dist-info"), *root.glob(name + "-*.egg-info"))]; (root / "distutils-precedence.pth").unlink(missing_ok=True); [path.unlink(missing_ok=True) for path in pathlib.Path("/opt/templates-venv/bin").glob("pip*")]' \
    && apk del py3-pip \
    && if apk info -e py3-setuptools >/dev/null 2>&1; then apk del py3-setuptools; fi \
    && rm -rf /usr/share/python-wheels
ENV JUSTAI_TEMPLATE_PYTHON=/opt/templates-venv/bin/python

COPY --from=builder /app/justai-backend /app/
COPY --from=ffmpeg-builder /opt/ffmpeg/bin/ffmpeg /opt/ffmpeg/bin/ffmpeg
COPY --from=ffmpeg-builder /opt/ffmpeg/bin/ffprobe /opt/ffmpeg/bin/ffprobe

ENV PATH=/opt/ffmpeg/bin:$PATH

RUN addgroup --system --gid 1001 justai
RUN adduser --system --uid 1001 justai

RUN mkdir -p /etc/justai \
    && chown -R justai:justai /etc/justai

RUN mkdir -p /app/data \
    && chown -R justai:justai /app/data

RUN chown -R justai:justai /app

ENV JUSTAI_ENV=production
ENV JUSTAI_PORT=8080
ENV JUSTAI_TRANSCRIPTION_LOCAL_STORAGE_PATH=/app/data/transcription

VOLUME [ "/etc/justai", "/app/data" ]

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=12 \
    CMD wget -q -O - http://127.0.0.1:8080/api/v1/health/ready >/dev/null || exit 1

USER justai

CMD [ "/app/justai-backend", "--config", "/etc/justai/config.yaml" ]
