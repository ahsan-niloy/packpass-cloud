# Build from the repo root: docker build -f apps/api/Dockerfile .

FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY db/package.json db/
RUN npm ci -w @packpass/api --no-audit --no-fund
COPY apps/api/src apps/api/src
COPY packages/shared/src packages/shared/src
COPY db/src db/src
RUN npm run build -w @packpass/api

FROM node:24-alpine
# Turns Lambda events into normal web requests. It only starts on Lambda.
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.1.0 /lambda-adapter /opt/extensions/lambda-adapter
ENV NODE_ENV=production \
    API_HOST=0.0.0.0 \
    API_PORT=3001 \
    AWS_LWA_PORT=3001 \
    AWS_LWA_READINESS_CHECK_PATH=/api/health
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./
USER node
EXPOSE 3001
CMD ["node", "--enable-source-maps", "server.cjs"]
