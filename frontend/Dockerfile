# Static SPA build served by nginx, which also proxies /api to the Fastify API
# so the session cookie stays first-party.
#   docker build -t rosterpro-fe .
#   docker run -p 8080:80 -e API_UPSTREAM=http://host.docker.internal:4000 rosterpro-fe
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
ENV API_UPSTREAM=http://api:4000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/build/client /usr/share/nginx/html
