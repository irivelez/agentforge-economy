FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --legacy-peer-deps
COPY . .
RUN npx tsc || true
EXPOSE 3000
CMD ["npx", "tsx", "src/server.ts"]
