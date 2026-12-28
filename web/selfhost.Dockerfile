FROM rust:1.99.1-trixie AS core
RUN apt-get update && apt-get install -y --no-install-recommends clang jq llvm
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry --mount=type=cache,target=/src/groundstation/target web/build-core.sh

FROM node:26-trixie AS web
WORKDIR /src
COPY . .
COPY --from=core /src/web/src/core/pkg web/src/core/pkg
RUN cd web && npm ci && npm run build

FROM nginx:1.31.7-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web /src/web/dist /usr/share/nginx/html
