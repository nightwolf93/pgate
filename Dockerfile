FROM node:20-slim AS base
RUN npm install -g pnpm@latest

WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/dashboard/package.json packages/dashboard/

RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/dashboard/ packages/dashboard/
COPY packages/server/ packages/server/

RUN pnpm --filter @pgate/shared build && \
    pnpm --filter @pgate/dashboard build && \
    pnpm --filter @pgate/server build

FROM node:20-slim
RUN npm install -g pnpm@latest

WORKDIR /app
COPY --from=base /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=base /app/packages/shared/package.json packages/shared/
COPY --from=base /app/packages/shared/dist packages/shared/dist/
COPY --from=base /app/packages/server/package.json packages/server/
COPY --from=base /app/packages/server/dist packages/server/dist/
COPY --from=base /app/packages/dashboard/dist packages/dashboard/dist/

RUN pnpm install --frozen-lockfile --prod

EXPOSE 80 443
ENV PGATE_HTTP_PORT=80
ENV PGATE_HTTPS_PORT=443

CMD ["node", "packages/server/dist/index.js"]
