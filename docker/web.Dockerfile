FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci
ARG API_URL=http://api:4000
ENV API_URL=$API_URL
RUN npm run build -w @linkgrab/web
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@linkgrab/web"]
