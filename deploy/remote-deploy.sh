#!/usr/bin/env bash
# Corre no servidor (chamado pelo GitHub Actions de cada repositório).
# Uso: remote-deploy.sh <backend|frontend>   Variáveis: GHCR_USER, GHCR_OWNER, IMAGE_TAG.
# O token do registo chega pelo stdin. Só o serviço indicado é atualizado.
set -euo pipefail

SERVICE="${1:?indique o serviço: backend ou frontend}"
case "$SERVICE" in
  backend)  TAG_VAR=BACKEND_TAG;  PORT=3001 ;;
  frontend) TAG_VAR=FRONTEND_TAG; PORT=3000 ;;
  *) echo "Serviço desconhecido: $SERVICE" >&2; exit 1 ;;
esac

cd /opt/teconvidei

if [ ! -f .env ]; then
  echo "Falta /opt/teconvidei/.env (copie deploy/.env.production.example e preencha)." >&2
  exit 1
fi
if [ ! -f docker-compose.prod.yml ]; then
  echo "Falta docker-compose.prod.yml: faça primeiro o deploy do backend." >&2
  exit 1
fi

docker login ghcr.io -u "$GHCR_USER" --password-stdin

# Cada repositório só mexe na sua versão; a do outro serviço mantém-se
touch tags.env
grep -v "^${TAG_VAR}=" tags.env > tags.env.new || true
echo "${TAG_VAR}=${IMAGE_TAG}" >> tags.env.new
mv tags.env.new tags.env
echo "GHCR_OWNER=${GHCR_OWNER}" >> tags.env
sort -u -t= -k1,1 tags.env -o tags.env

COMPOSE="docker compose --env-file tags.env -f docker-compose.prod.yml"
$COMPOSE pull "$SERVICE"
$COMPOSE up -d --remove-orphans "$SERVICE"
# O Caddy lê o Caddyfile no arranque: recarrega-o se tiver mudado (e sobe-o se for a primeira vez)
$COMPOSE up -d caddy
$COMPOSE exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 || true

# O backend aplica as migrações ao arrancar, por isso pode demorar
for i in $(seq 1 40); do
  if $COMPOSE exec -T "$SERVICE" node -e \
    "fetch('http://localhost:${PORT}/').then(()=>process.exit(0)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    echo "${SERVICE} no ar."
    break
  fi
  if [ "$i" = 40 ]; then
    echo "${SERVICE} não respondeu a tempo. Últimos registos:" >&2
    $COMPOSE logs --tail=60 "$SERVICE" >&2
    exit 1
  fi
  sleep 3
done

docker logout ghcr.io >/dev/null 2>&1 || true
docker image prune -f >/dev/null
echo "Deploy de ${SERVICE} concluído: ${IMAGE_TAG}"
