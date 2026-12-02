#!/usr/bin/env bash
# Prepara um VPS Ubuntu 22.04/24.04 da Hostinger. Correr uma vez, como root:
#   bash setup-server.sh "<chave pública SSH do GitHub Actions>"
# É seguro repetir: cada passo verifica o que já existe.
set -euo pipefail

DEPLOY_PUBKEY="${1:-}"
DB_NAME=teconvidei
DB_USER=teconvidei
DOCKER_SUBNET=172.30.0.0/24
DOCKER_GATEWAY=172.30.0.1
APP_DIR=/opt/teconvidei

[ "$(id -u)" = 0 ] || { echo "Corra como root." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

echo "==> Pacotes base"
apt-get update -y
apt-get install -y ca-certificates curl gnupg ufw postgresql postgresql-contrib

echo "==> Docker"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "==> Utilizador de deploy"
if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
fi
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
if [ -n "$DEPLOY_PUBKEY" ] && ! grep -qF "$DEPLOY_PUBKEY" /home/deploy/.ssh/authorized_keys 2>/dev/null; then
  echo "$DEPLOY_PUBKEY" >> /home/deploy/.ssh/authorized_keys
fi
[ -f /home/deploy/.ssh/authorized_keys ] && chmod 600 /home/deploy/.ssh/authorized_keys && chown deploy:deploy /home/deploy/.ssh/authorized_keys
install -d -m 755 -o deploy -g deploy "$APP_DIR" "$APP_DIR/uploads"

echo "==> PostgreSQL (serviço do sistema)"
PG_VER="$(ls /etc/postgresql | sort -n | tail -1)"
PG_CONF="/etc/postgresql/${PG_VER}/main/postgresql.conf"
PG_HBA="/etc/postgresql/${PG_VER}/main/pg_hba.conf"

# Ouve em todas as interfaces porque a rede Docker só existe depois do arranque; o acesso é
# limitado em pg_hba.conf (só localhost e a rede dos contentores) e pela firewall.
if ! grep -q "^listen_addresses = '\*'" "$PG_CONF"; then
  sed -i "s/^#\?listen_addresses.*/listen_addresses = '*'/" "$PG_CONF"
fi
if ! grep -q "$DOCKER_SUBNET" "$PG_HBA"; then
  echo "host    ${DB_NAME}    ${DB_USER}    ${DOCKER_SUBNET}    scram-sha-256" >> "$PG_HBA"
fi
systemctl enable postgresql
systemctl restart postgresql

DB_PASS_FILE=/root/.teconvidei-db-password
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  DB_PASS="$(openssl rand -hex 24)"
  sudo -u postgres psql -c "CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASS}';"
  umask 077
  echo "$DB_PASS" > "$DB_PASS_FILE"
  echo "Palavra-passe da base de dados criada e guardada em ${DB_PASS_FILE}"
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"
fi

echo "==> Firewall"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
# Só os contentores da aplicação chegam ao PostgreSQL
ufw allow from "$DOCKER_SUBNET" to any port 5432 proto tcp
ufw --force enable

echo "==> Cópias de segurança diárias da base de dados"
install -d -m 700 /var/backups/teconvidei
cat > /etc/cron.daily/teconvidei-backup <<'EOF'
#!/bin/sh
set -e
OUT=/var/backups/teconvidei/teconvidei-$(date +%F).sql.gz
sudo -u postgres pg_dump teconvidei | gzip > "$OUT"
find /var/backups/teconvidei -name '*.sql.gz' -mtime +14 -delete
EOF
chmod +x /etc/cron.daily/teconvidei-backup

echo
echo "Servidor pronto."
echo "1) Preencha ${APP_DIR}/.env (modelo: deploy/.env.production.example)."
[ -f "$DB_PASS_FILE" ] && echo "   Palavra-passe da base de dados: $(cat "$DB_PASS_FILE")"
echo "2) Aponte os registos DNS A de convideite.com, www e api para o IP deste servidor."
echo "3) Configure os segredos no GitHub e faça push para main."
