# nginx edge with the JustAI routing baked in, for platforms that cannot
# bind-mount config files (OpenShip, Coolify, ...). The plain compose stack
# mounts default.conf.template instead and does not need this image.
FROM nginx:1.31-alpine
COPY default.conf.template /etc/nginx/templates/default.conf.template
ENV PUBLIC_HOST=_
