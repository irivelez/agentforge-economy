FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --legacy-peer-deps --production=false
COPY . .
# Patch mpl-agent-registry with v0.2.0 dist (adds agentRegistrationUri support)
COPY patches/mpl-agent-registry-dist/ node_modules/@metaplex-foundation/mpl-agent-registry/dist/
EXPOSE 3000
CMD ["npx", "tsx", "src/server.ts"]
