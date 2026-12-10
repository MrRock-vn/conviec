FROM node:20-alpine

WORKDIR /app

# Create non-root user for container security (Defense in Depth)
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src

RUN mkdir -p /app/storage && chown -R appuser:appgroup /app

USER appuser

EXPOSE 5000

CMD ["node", "src/server.js"]
