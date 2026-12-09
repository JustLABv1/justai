# Container image maintenance

JustAI follows the JustScan/JustCD multi-stage pattern:

- Frontend: official Node 26.12.1 Alpine builder; only the Node binary and
  Next.js standalone output enter a clean Alpine 3.24 runtime. No npm, Yarn or
  Node headers are inherited.
- Backend: official Go 1.27.3 builder, CGO disabled, trimmed and stripped binary.
  Stable Alpine carries the required PDF/Python runtime, with a pinned pypdf.
- Combined: the same Alpine/musl runtime for Node, Python and Poppler; no mixed
  Debian/glibc Poppler libraries. Tini manages child processes.
- Pyannote: official CPython 3.14.9 Debian builder for manylinux CPU wheels.
  `prepare_runtime.py` copies CPython and its resolved shared libraries,
  certificates, timezone data and selected OS package provenance into scratch.
  It includes the glibc compatibility sonames required by manylinux wheels.
  No shell, OS package manager, pip, setuptools, bootstrap wheels, Python headers
  or static archives are shipped. filelock 4.2.1 fixes CVE-2026-112940.
- Pyannote OpenSSL: Debian trixie's libssl3t64 3.5.9 is affected by
  CVE-2026-95691 (QUIC client use-after-free), and upstream 3.5.10 has not been
  released yet. The `openssl-builder` stage builds the checksum-verified 3.5.9
  release with the upstream fix commit `f6244675` applied
  (`services/pyannote-diarizer/patches/`). Its shared libraries are installed in
  `/usr/local/lib`, which the dynamic linker searches first through
  `LD_LIBRARY_PATH` in both the preparation stage and the scratch image.
  `prepare_runtime.py` fails if CPython still resolves Debian's libssl/libcrypto,
  so the libssl3t64 files and its dpkg record are not shipped, and scanners do
  not report that OpenSSL version. Remove the
  stage and the patch once Debian ships a fixed libssl3t64 or OpenSSL 3.5.10 is
  released.
- Pyannote SQLite: Debian trixie's libsqlite3-0 3.46.1 is affected by
  CVE-2026-119373, CVE-2026-119374 and CVE-2026-119379, which Debian marks
  no-DSA for trixie. optuna (via pyannote.audio) imports `sqlite3` at import
  time, so `_sqlite3` cannot be removed. The `sqlite-builder` stage builds the
  SHA3-256-verified upstream SQLite 3.54.1 amalgamation with Debian's feature
  set (FTS3/4/5, R*Tree, session, dbstat, column metadata) and installs it the
  same way as OpenSSL. libsqlite3-0 is therefore not shipped or reported
  by scanners. Bump `SQLITE_VERSION` for upstream SQLite security releases.
- FFmpeg: source-verified static 9.0.1/OpenSSL 3.5.9 artifact; CI passes
  its digest-pinned image through the named `ffmpeg-builder` build context.
- Code runner: official CPython 3.13 slim image with pandas, numpy and
  matplotlib for the `run_code` chat tool. pip, setuptools and wheel are removed
  after installation (the service has no network at run time). The service
  starts as root so each run can get its own unprivileged user; it is deployed
  with every capability dropped except the six it needs, a read-only root file
  system and no network. PR checks run its tests and a sandbox-boundary probe
  with the production settings and scan the image like the others.
- Expat: backend and combined images build the checksum-verified 2.9.0 security
  backport as a signed APK, following JustCD. All runtime repositories stay on
  stable Alpine. See `services/backend/packaging/expat/README.md`.

All images run as non-root. Keep APK/selected dpkg records and Python wheel
metadata so scanners can identify the actual runtime components. Package removal
must remove the actual files; metadata must not be removed to hide findings.

## Scanning policy

PR image checks scan every application image and reject High/Critical
findings, including unfixed ones. No vulnerability ignore list or
`--ignore-unfixed` is used. CVE results are time- and architecture-dependent;
repeat scans on release images and on both deployment architectures (amd64 and
arm64).

The Pyannote image's optional torchcodec warning is expected: the service uses its
own bounded FFmpeg decoding path.

## Tests

Scan the images locally with Docker:

```sh
docker build -t justai-frontend:check services/frontend
docker build -t justai-backend:check services/backend
docker build -t justai-combined:check .
docker build -t justai-pyannote:check services/pyannote-diarizer
trivy image --scanners vuln justai-frontend:check
trivy image --scanners vuln justai-backend:check
trivy image --scanners vuln justai-combined:check
trivy image --scanners vuln justai-pyannote:check
```
