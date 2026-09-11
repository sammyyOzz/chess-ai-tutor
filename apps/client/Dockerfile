# Two ways out of this file: `target: dev` gives Vite's dev server, which is
# what docker-compose uses. The default (last) stage is the production image —
# static files behind nginx, no build tooling and no Node in the runtime.

FROM node:20-alpine AS deps

WORKDIR /app

# Yarn classic, to match the committed v1 lockfile and CI. Installing under
# yarn 4 makes it rewrite the lockfile in berry format, which then loses to the
# tracked one on the next COPY and leaves the build unable to resolve anything.
RUN corepack enable && corepack prepare yarn@1.22.22 --activate

COPY package.json .
COPY yarn.lock ./
RUN yarn install --frozen-lockfile


# --- development -------------------------------------------------------------
FROM deps AS dev

COPY . .

EXPOSE 5173

CMD ["yarn", "dev"]


# --- build -------------------------------------------------------------------
FROM deps AS build

COPY . .

# Vite inlines these into the bundle, so unlike the API's settings they have to
# be present at build time. Passed with --build-arg VITE_API_URL=...
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# Optional: without it the Google button is simply not rendered.
ARG VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID

# The public origin, e.g. https://thechesstutor.com. Baked into the canonical
# URL, the link-preview tags and sitemap.xml, which all need absolute URLs.
ARG VITE_SITE_URL
ENV VITE_SITE_URL=$VITE_SITE_URL

RUN yarn build


# --- production --------------------------------------------------------------
FROM nginx:1.27-alpine AS production

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
