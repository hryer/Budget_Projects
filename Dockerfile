# Static file server for the Budgety demo (no backend).
FROM caddy:2-alpine

# The stock binary carries cap_net_bind_service as a file capability; we only
# bind :8080, and that file cap makes exec fail under cap_drop ALL +
# no-new-privileges, so ship a copy without it.
RUN cp /usr/bin/caddy /usr/bin/caddy.tmp && mv /usr/bin/caddy.tmp /usr/bin/caddy \
 && chmod 0755 /usr/bin/caddy

COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY index.html app.js style.css favicon.svg /srv/
COPY fonts /srv/fonts

# Caddy state is throwaway (no TLS, admin off); keep it on the /tmp tmpfs so
# the container only needs a writable /tmp under read_only.
ENV XDG_CONFIG_HOME=/tmp/caddy/config XDG_DATA_HOME=/tmp/caddy/data
USER 65534:65534
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
