# Beyoracle Magic Gatcha — Next.js on Railway (monorepo root = build context)
#
# Railway service variable:
#   RAILWAY_DOCKERFILE_PATH=magic-gatcha/Dockerfile
#
# Build-time (required — baked into Next bundle via next.config.mjs):
#   GACHA_CONFIG + NEXT_PUBLIC_GACHA_CONFIG=<tenant config PDA>
#   — or —
#   NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY + NEXT_PUBLIC_GACHA_NONCE=0
#
# Deploy:
#   railway service link gatcha && railway up --detach

FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY magic-gatcha ./magic-gatcha
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm install --frozen-lockfile --filter @beyoracle/magic-gatcha...

FROM deps AS build
# next.config.mjs resolves tenant PDAs at build — set in Railway build variables.
ARG GACHA_CONFIG
ARG NEXT_PUBLIC_GACHA_CONFIG
ARG NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY
ARG NEXT_PUBLIC_GACHA_NONCE
ARG NEXT_PUBLIC_SOL_RPC_ENDPOINT
ENV GACHA_CONFIG=$GACHA_CONFIG
ENV NEXT_PUBLIC_GACHA_CONFIG=$NEXT_PUBLIC_GACHA_CONFIG
ENV NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY=$NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY
ENV NEXT_PUBLIC_GACHA_NONCE=$NEXT_PUBLIC_GACHA_NONCE
ENV NEXT_PUBLIC_SOL_RPC_ENDPOINT=$NEXT_PUBLIC_SOL_RPC_ENDPOINT
RUN pnpm --filter @beyoracle/magic-gatcha build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/magic-gatcha ./magic-gatcha
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /app/pnpm-lock.yaml ./pnpm-lock.yaml
WORKDIR /app/magic-gatcha
EXPOSE 3000
CMD ["sh", "-c", "exec pnpm exec next start -H 0.0.0.0 -p ${PORT:-3000}"]
