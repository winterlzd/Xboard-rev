# Upstream revision d826a3b32f73bde24acce2a3ab033c6538ce121d
FROM ghcr.io/cedar2025/xboard@sha256:493c71b7c991c40eb3e114ccc6cbeda89d42b31e5a6341dd3eb9d7929dd7c13f

WORKDIR /www
COPY base.sha256 overlay.sha256 core.patch admin.json patch_admin.py /tmp/tsubasa/
COPY TsubasaService.php app/Services/
COPY 2026_12_30_000002_create_v2bx_tsubasa_peers.php database/migrations/
RUN sha256sum -c /tmp/tsubasa/base.sha256 \
    && git apply --unidiff-zero /tmp/tsubasa/core.patch \
    && python3 /tmp/tsubasa/patch_admin.py \
    && sha256sum -c /tmp/tsubasa/overlay.sha256 \
    && rm -r /tmp/tsubasa
