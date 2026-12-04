# Agent Sandbox: tek süreç (API + derlenmiş arayüz)
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8892
EXPOSE 8892
USER node
CMD ["node", "apps/server/dist/server.mjs"]
