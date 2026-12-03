# Te Convidei: API

Backend da plataforma de gestão de convidados para casamentos e outros eventos: convites digitais com
QR Code, confirmação de presença, validação à entrada, mesas, orçamento, fornecedores e planos pagos.

NestJS 10, Prisma 5, PostgreSQL. PDFs dos convites gerados com Chromium (Puppeteer).

## Arrancar em desenvolvimento

```bash
cp .env.example .env          # preencha JWT_SECRET e JWT_REFRESH_SECRET (instruções no ficheiro)
docker compose up -d postgres # Postgres em localhost:5432 (POSTGRES_PORT no .env muda a porta)
npm install
npx prisma migrate deploy
npm run prisma:seed:accounts  # contas de demonstração (noivo, fornecedor, admin)
npm run prisma:seed:templates # modelos de convite
npm run dev                   # http://localhost:3001, documentação em /api
```

A API recusa arrancar sem `DATABASE_URL`, `JWT_SECRET` e `JWT_REFRESH_SECRET`.

### Contas de demonstração (só desenvolvimento)

| Papel | Email | Palavra-passe |
|---|---|---|
| Organizador | `noivo@teconvidei.com` | `demo123` |
| Fornecedor | `fornecedor@teconvidei.com` | `demo123` |
| Administrador | `admin@teconvidei.com` | `admin123` |

Mudam com `SEED_DEMO_PASSWORD` e `SEED_ADMIN_PASSWORD`. Em produção ambas são obrigatórias.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | API com recarga automática |
| `npm test` | testes unitários |
| `npm run build` / `npm run start:prod` | compila e arranca a versão compilada |
| `npm run prisma:seed:accounts` | cria as contas de demonstração (idempotente) |
| `npm run prisma:seed:templates` | carrega os modelos de convite (`-- --update` volta a escrever os existentes) |
| `npx ts-node --transpile-only scripts/preview-templates.ts <modelo>` | pré-visualiza um modelo de convite |

## Como está organizado

- `src/modules/<módulo>/`: auth, weddings, guests, invitations, seating, budget, gifts, gallery,
  vendors, billing, admin. Controllers finos, lógica nos serviços, DTOs com `class-validator`.
- `src/shared/infrastructure/access`: verificação de propriedade. Todo o acesso a dados de um evento
  passa por `AccessService.assertWeddingAccess` (dono do evento ou ADMIN).
- `prisma/migrations`: as migrações são a única fonte do esquema. Valores novos de enum vão numa
  migração separada da que os usa.

## Convites

- O envio devolve `202` e corre em segundo plano; o progresso fica no convite (`sendTotal`, `sendSent`,
  `sendFailed`, `sendSkipped`) e a interface consulta-o. Se o servidor reiniciar a meio, o convite
  volta a rascunho com a explicação.
- Os modelos são ficheiros em `src/modules/invitations/application/templates` (ver o README dessa pasta).
- A página pública do evento (`/e/<slug>`) veste-se com o modelo escolhido. `InvitationThemeService`
  desenha o modelo com dados de amostra no mesmo Chromium dos PDFs. Lê os tipos de letra e as cores
  dos nomes, do texto e das etiquetas, esconde o texto e o QR Code e fotografa só a arte. O tema vai em
  `GET /public/events/:slug` (campo `theme`) e a arte em `GET /public/events/:slug/backdrop`. O
  resultado fica em memória até o modelo ser editado. Se o Chromium falhar ou demorar mais de 12
  segundos, a página sai com o estilo da casa.
- Cada convidado tem um token pessoal: dá acesso à página de resposta (`/rsvp/<token>`) e é o que o QR
  Code contém. O check-in exige sessão do organizador e cada convite só entra uma vez.

## Pagamentos (Eterim Pays)

Passe por evento, em Kwanzas, por Multicaixa Express ou Referência. Documentação: https://eterim.vero.ao/app/docs

1. Peça à Eterim a API Key (`epk_...`) e o Webhook Secret (`whsec_...`) e preencha
   `ETERIM_API_KEY` e `ETERIM_WEBHOOK_SECRET`.
2. Configure na Eterim o URL do webhook: `https://<o-seu-domínio>/payments/webhooks/eterim`.
3. Ponha `PAYMENTS_SIMULATE=false`.

Com `PAYMENTS_SIMULATE=true` (só fora de produção) o checkout não chama a Eterim e a página
`/checkout/simulado/<id>` do frontend permite escolher o resultado.

O webhook valida a assinatura HMAC sobre o corpo cru, é idempotente, confere o valor pago e nunca
recua um pagamento já confirmado. Os preços e limites dos planos estão na tabela `plans`.

## Preços e pacotes

O admin muda tudo em `/admin/precos`, sem tocar no código:

- **Planos:** preço, convidados, fotos e convites impressos incluídos, e se o plano está à venda. Podem
  criar-se planos novos. O plano `DIGITAL_PRINT` (Digital + Papel, 100 convidados e 100 impressos) é criado
  no arranque, se não existir.
- **Convite impresso avulso:** o preço por unidade.
- **Pacote personalizado:** taxa base, preço por convidado digital e por convite impresso, e os limites.
  O cliente escolhe as quantidades em `/dashboard/plano` e o servidor calcula o preço.

Um preço novo só vale para as compras seguintes. Trocar de pacote cobra a diferença e nunca pode tirar
convidados, fotos ou impressos ao evento.

## Convites impressos

Extra disponível em qualquer plano: um convite em papel por convidado, com o nome, o QR code e o código de
entrada (os mesmos do convite digital). Os convites incluídos no pacote do evento gastam-se primeiro; os
restantes pagam-se ao preço avulso, que fica gravado em cada encomenda. Uma encomenda toda coberta pelo
pacote passa logo a `PAID`. `PRINTED_INVITE_PRICE_KZ` só define o preço inicial, antes de o admin o mudar. O pagamento usa a Eterim e o mesmo webhook dos planos: quando
o pagamento é confirmado, a encomenda passa a `PAID`. A equipa acompanha as encomendas em
`/admin/print-orders`, onde descarrega o PDF para a gráfica (uma página A4 por convite) e avança o estado
até à entrega.

## Produção

```bash
docker build -t teconvidei-api .
docker run -p 3001:3001 --env-file .env.production teconvidei-api
```

A imagem aplica as migrações ao arrancar. Defina `NODE_ENV=production` (desliga o Swagger e o CORS
alargado), `FRONTEND_URL`, `CORS_ORIGINS` e as variáveis de email (`SMTP_*`).
