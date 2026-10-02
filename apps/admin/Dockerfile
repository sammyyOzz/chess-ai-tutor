# Mirrors apps/client/Dockerfile: `target: dev` gives Vite's dev server, which
# is what docker-compose uses. The default (last) stage is the production image
# — static files behind nginx, no build tooling and no Node in the runtime.

FROM node:20-alpine AS deps

WORKDIR /app

# Yarn classic, to match the committed v1 lockfile and CI.
RUN corepack enable && corepack prepare yarn@1.22.22 --activate

COPY package.json .
COPY yarn.lock ./
RUN yarn install --frozen-lockfile


# --- development -------------------------------------------------------------
FROM deps AS dev

COPY . .

EXPOSE 5174

CMD ["yarn", "dev"]


# --- build -------------------------------------------------------------------
FROM deps AS build

COPY . .

# Vite inlines this into the bundle, so it has to be present at build time.
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

RUN yarn build


# --- production --------------------------------------------------------------
FROM nginx:1.27-alpine AS production

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
