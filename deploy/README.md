# Deploy na Hostinger

A aplicação corre num VPS da Hostinger (Ubuntu 22.04 ou 24.04). Backend, frontend e proxy HTTPS (Caddy) correm em contentores Docker. O PostgreSQL é um serviço instalado no sistema operativo, com cópia de segurança diária em `/var/backups/teconvidei`.

Há dois repositórios, cada um com o seu workflow: `teconvidei-backend` (que também guarda esta pasta `deploy/`) e `teconvidei` (frontend). Um push para `main` num deles corre os testes, constrói a imagem, publica-a no GitHub Container Registry e liga-se ao VPS por SSH para atualizar só esse serviço. A versão de cada serviço fica em `/opt/teconvidei/tags.env`. As migrações da base de dados são aplicadas no arranque do backend. O primeiro deploy tem de ser o do backend, porque é ele que envia o compose, o Caddyfile e o script ao servidor.

## Preparação única

1. Gerar uma chave SSH só para o deploy (no seu computador): `ssh-keygen -t ed25519 -f deploy_key -N ""`.
2. No VPS, como root: copiar `deploy/setup-server.sh` e correr `bash setup-server.sh "$(cat deploy_key.pub)"`. Instala o Docker e o PostgreSQL, cria a base de dados, o utilizador `deploy`, a firewall e as cópias de segurança.
3. Criar `/opt/teconvidei/.env` a partir de `deploy/.env.production.example` e `chmod 600`. A palavra-passe da base de dados fica em `/root/.teconvidei-db-password`.
4. DNS: registos A de `convideite.com`, `www.convideite.com` e `api.convideite.com` para o IP do VPS. O Caddy obtém os certificados sozinho quando os registos propagarem.
5. Em cada um dos dois repositórios, em Settings > Environments, criar o ambiente `production` com os mesmos segredos:
   - `SSH_HOST`: IP ou nome do VPS
   - `SSH_USER`: `deploy`
   - `SSH_PORT`: opcional, por omissão 22
   - `SSH_PRIVATE_KEY`: conteúdo de `deploy_key`
   - `SSH_KNOWN_HOSTS`: resultado de `ssh-keyscan -t ed25519 IP_DO_VPS`
   Opcional, em Variables do frontend: `NEXT_PUBLIC_API_URL` (por omissão `https://api.convideite.com`).
   Login com Google: `GOOGLE_CLIENT_ID` no backend e `NEXT_PUBLIC_GOOGLE_CLIENT_ID` no frontend (mesmo valor; no frontend é lido no build).
6. As imagens ficam privadas no GHCR. O deploy usa o `GITHUB_TOKEN` do próprio workflow para as descarregar, sem guardar credenciais no servidor. Cada deploy só descarrega a imagem do seu próprio repositório, por isso não é preciso partilhar pacotes entre os dois.

## Notas

- As fotos da galeria ficam em `/opt/teconvidei/uploads` (fora dos contentores). Convém incluir esta pasta nas cópias de segurança.
- Para repor uma versão anterior, edite no servidor a linha `BACKEND_TAG` ou `FRONTEND_TAG` de `/opt/teconvidei/tags.env` para o SHA antigo e corra `docker compose --env-file tags.env -f docker-compose.prod.yml up -d`.
- O Postgres só aceita ligações de `localhost` e da rede dos contentores (`172.30.0.0/24`), e a firewall não expõe a porta 5432 ao exterior.
- Uma migração destrutiva corre sozinha no deploy. Faça `pg_dump` antes de publicar alterações desse tipo.
