FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV DATABASE_PATH=/data/herd.sqlite
ENV PORT=47231

EXPOSE 47231

CMD ["npm", "start"]
