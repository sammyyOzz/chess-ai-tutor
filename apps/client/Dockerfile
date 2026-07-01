FROM node:20-alpine

WORKDIR /app

# Enable yarn
RUN corepack enable && corepack prepare yarn@stable --activate

COPY package.json .
COPY yarn.lock* .
RUN yarn install

COPY index.html .
COPY vite.config.mts .
COPY tsconfig.json .
COPY src/ src/

EXPOSE 5173

CMD ["yarn", "dev"]
