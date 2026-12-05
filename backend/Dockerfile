FROM node:22-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/*.js ./
COPY backend/migrations ./migrations
COPY frontend /app/frontend
COPY voice-module/static/recorder.js /app/voice-module/static/recorder.js
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 DAWAAI_DB_PATH=/data/dawaai.sqlite
EXPOSE 8000
CMD ["node", "server.js"]
