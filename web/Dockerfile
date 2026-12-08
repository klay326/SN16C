# Build the static site, then serve it with nginx.
FROM node:22-alpine AS build
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Tests replay the firmware fixtures from SN16CTests/Fixtures; copy them for the build stage too.
COPY SN16CTests/Fixtures /SN16CTests/Fixtures
RUN npm test && npm run build

FROM nginx:alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
