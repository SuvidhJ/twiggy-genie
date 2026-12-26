#!/usr/bin/env bash
# Creates everything on Azure once: database, web app, settings. Run `az login` first, then:
#   NAME=twiggy-genie-abc AI_URL=https://... AI_KEY=... bash scripts/azure.sh
# Later versions are deployed by .github/workflows/ci.yml, or by hand:
#   az webapp deploy -g twiggy -n $NAME --src-path app.zip --type zip
# When db/migrations has a new file, bring the database up to date first: OWNER_DATABASE_URL=... npm run migrate
set -euo pipefail
: "${NAME:?Choose a name that is unique in all of Azure}"
: "${AI_URL:?The address of the model API, ending in /v1}" "${AI_KEY:?Its key}"
GROUP=${GROUP:-twiggy} REGION=${REGION:-centralindia} DATABASE=$NAME-db
OWNER_PASSWORD=$(openssl rand -hex 16) APP_PASSWORD=$(openssl rand -hex 16)
export MSYS_NO_PATHCONV=1   # Git Bash on Windows would rewrite arguments that start with a slash

echo "1/4 Database (about five minutes)"
az group create -n "$GROUP" -l "$REGION" -o none
az postgres flexible-server create -g "$GROUP" -n "$DATABASE" -l "$REGION" --version 18 \
  --tier Burstable --sku-name Standard_B1ms --storage-size 32 --storage-auto-grow Disabled \
  --admin-user owner_login --admin-password "$OWNER_PASSWORD" --public-access Enabled --yes -o none
az postgres flexible-server db create -g "$GROUP" -s "$DATABASE" -n twiggy -o none
# 0.0.0.0 means "from inside Azure". The password and TLS protect it.
az postgres flexible-server firewall-rule create -g "$GROUP" -s "$DATABASE" -n azure \
  --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0 -o none

echo "2/4 Tables and dataset"
HERE=$(curl -s https://api.ipify.org)
az postgres flexible-server firewall-rule create -g "$GROUP" -s "$DATABASE" -n setup \
  --start-ip-address "$HERE" --end-ip-address "$HERE" -o none
SERVER=$DATABASE.postgres.database.azure.com:5432/twiggy?sslmode=verify-full
OWNER_DATABASE_URL="postgres://owner_login:$OWNER_PASSWORD@$SERVER" APP_DB_PASSWORD="$APP_PASSWORD" node db/build.ts
az postgres flexible-server firewall-rule delete -g "$GROUP" -s "$DATABASE" -n setup --yes -o none

echo "3/4 Web app"
az appservice plan create -g "$GROUP" -n "$NAME-plan" --sku B1 --is-linux -o none
az webapp create -g "$GROUP" -p "$NAME-plan" -n "$NAME" --runtime "NODE:24-lts" --https-only true -o none
az webapp config set -g "$GROUP" -n "$NAME" --always-on true --http20-enabled true --ftps-state Disabled \
  --min-tls-version 1.2 --startup-file "exec node start.mjs" -o none
az webapp log config -g "$GROUP" -n "$NAME" --docker-container-logging filesystem -o none

echo "4/4 Settings"
SITE=https://$(az webapp show -g "$GROUP" -n "$NAME" --query defaultHostName -o tsv)
az webapp config appsettings set -g "$GROUP" -n "$NAME" -o none --settings \
  APP_URL="$SITE" BETTER_AUTH_SECRET="$(openssl rand -hex 32)" AI_URL="$AI_URL" AI_KEY="$AI_KEY" \
  DATABASE_URL="postgres://genie_app:$APP_PASSWORD@$SERVER" \
  NODE_OPTIONS=--max-old-space-size=512 WEBSITES_CONTAINER_STOP_TIME_LIMIT=30
echo "Ready for the first version: $SITE"
