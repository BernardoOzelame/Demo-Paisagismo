# Paisagismo Demo

Sistema de gestão para empresas de paisagismo: clientes, projetos, orçamentos e pedidos, estoque, contas a pagar e a receber, notificações e trilha de auditoria.

> Esta é uma versão de demonstração, para portfólio, de um sistema de gestão que desenvolvi. O back-end foi migrado para TypeScript e revisado módulo a módulo (os bugs e falhas de segurança encontrados foram corrigidos), e tudo foi anonimizado: os dados são fictícios.

![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)
![Node](https://img.shields.io/badge/Node-22-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

---

## O problema

Empresas pequenas de serviços, como as de paisagismo, costumam controlar tudo em planilhas: o orçamento enviado ao cliente, o pedido fechado, o material que sai do estoque, as parcelas a receber e as contas fixas do mês. As informações ficam espalhadas, o estoque nunca bate, parcelas são esquecidas e ninguém sabe dizer quanto um projeto já rendeu.

O sistema junta esse ciclo: **orçamento → pedido → baixa no estoque → parcelas a receber → projeto**. Os números (saldo, status de atraso, estoque) são calculados pelo servidor, em transações, para nunca ficarem desatualizados.

## Funcionalidades

**Dashboard**
- Indicadores calculados no servidor com uma única chamada: pedidos em aberto, contas a pagar e a receber em alerta, estoque crítico, projetos em andamento
- Cada card leva para a lista com o mesmo filtro, então o número do card bate com o que aparece na lista

**Clientes**
- Pessoa física ou jurídica, com contatos e vários endereços (preenchimento automático pelo CEP via ViaCEP)
- Busca por nome, e-mail, CPF/CNPJ ou telefone, com ou sem máscara
- Exclusão lógica, que preserva o histórico

**Projetos**
- Status com regras de transição (que ajustam as datas de início e término), um ou mais clientes vinculados e anexos
- Resumo financeiro do projeto (total, recebido, a receber, atrasado), com base nas contas a receber vinculadas
- Não é possível excluir um projeto com saldo em aberto

**Orçamentos e pedidos**
- Itens com produtos do estoque; o preço vem do cadastro, não do navegador
- Conversão de orçamento em pedido protegida contra execução dupla
- O pedido baixa o estoque e gera as parcelas em contas a receber na mesma transação
- Impressão de orçamento e pedido

**Produtos e estoque**
- Produtos com variações (ex.: vaso P/M/G), serviços, fotos (até 10 por produto) e busca de imagem na Wikipedia
- Movimentações de entrada, saída e balanço com histórico (saldo anterior e posterior, usuário, motivo)
- Situação do estoque (normal, crítico, zerado) por mínimo e máximo
- Importação por planilha `.xlsx`, tudo ou nada

**Contas a pagar**
- Cadastro, edição, baixa (quitar) e cancelamento, com regras de transição de status
- Status **atrasado calculado na consulta**: nunca fica desatualizado
- **Anexos** (boletos, notas, comprovantes) com validação do conteúdo real do arquivo

**Recorrências**
- Frequências semanal, mensal e anual; dia 31 ajustado ao fim do mês e 29/02 tratado em anos não bissextos
- Antecedência configurável, data de início e de fim
- Geração automática diária com **node-cron**, na subida do servidor e pelo botão "Gerar agora"
- **Idempotente**: rodar várias vezes, ou ao mesmo tempo, nunca duplica contas

**Contas a receber**
- **Recebimentos parciais** (dinheiro, Pix, cartão, boleto, transferência, cheque) e estorno
- Status pendente, parcial, recebido ou cancelado, derivado do valor recebido
- O valor fica travado depois do primeiro recebimento, e só dá para cancelar depois de estornar o que entrou

**Categorias**
- Hierarquia de dois níveis (categoria e subcategoria), usada em contas e produtos
- Uma categoria em uso não pode ser excluída

**Notificações**
- Avisos de contas vencendo ou vencidas e de estoque baixo, gerados periodicamente
- Lidas e não lidas por usuário; o aviso some sozinho quando o problema é resolvido

**Auditoria**
- Registro de criações, alterações, exclusões e logins, com antes e depois só dos campos permitidos (nunca senhas)
- Falhas ao gravar a auditoria não derrubam a operação do usuário
- Expurgo automático dos registros antigos e tela de consulta com filtros

**Usuários e acesso**
- Login com JWT, senha com hash bcrypt e limite de tentativas por IP
- Desativar um usuário revoga o acesso mesmo com o token ainda válido
- Nesta demo **todos os usuários são administradores**: não há perfis de permissão

## Stack

| Camada | Tecnologias |
|---|---|
| Front-end | React 18, Vite, React Router, Tailwind CSS, Radix UI, Axios |
| Back-end | Node.js 22, Express 5, **TypeScript (strict)**, Zod, mysql2, node-cron, JWT, Multer, ExcelJS |
| Banco | MySQL 8, migrations e seeds com Knex |
| Qualidade | Vitest, ESLint (typescript-eslint, react-hooks), GitHub Actions |
| Infra | Docker (multi-stage), nginx |

## Como rodar

### Com Docker (recomendado)

Requer Docker e Docker Compose.

```bash
docker compose up --build
```

Acesse **http://localhost:8080** e entre com:

| E-mail | Senha |
|---|---|
| `demo@paisagismo.dev` | `demo1234` |

A cada subida, o container da API aplica as migrations pendentes e, como o compose define `SEED_ON_START=true`, recria os dados fictícios de demonstração. Para manter os dados entre reinícios, remova `SEED_ON_START` do `docker-compose.yml`.

### Sem Docker

Requer Node.js 22 ou mais recente e um MySQL 8 acessível.

```bash
# 1. Back-end
cd backend
cp .env.example .env        # ajuste DB_* e JWT_SECRET
npm install
npm run db:migrate
npm run db:seed             # ATENÇÃO: apaga e recria os dados
npm run dev                 # http://localhost:3001

# 2. Front-end (em outro terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxy de /api para a porta 3001)
```

### Publicar na internet

O passo a passo para colocar a demo no ar de graça (VM do nível gratuito do Google Cloud, com HTTPS e reset diário dos dados) está em [docs/deploy-google-cloud.md](docs/deploy-google-cloud.md).

### Variáveis de ambiente (back-end)

| Variável | Padrão | Descrição |
|---|---|---|
| `DB_HOST` / `DB_PORT` | `localhost` / `3306` | Servidor MySQL |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | obrigatórias | Credenciais e banco |
| `DB_SSL` | `false` | Conexão TLS com verificação do certificado (use em produção com banco gerenciado) |
| `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | `false` | Necessário no MySQL 8 sem TLS (autenticação `caching_sha2_password`). Permite que alguém no caminho da rede troque a chave, então só ligue em rede isolada (Docker, CI) |
| `JWT_SECRET` | obrigatória (mín. 32 caracteres) | Segredo de assinatura dos tokens |
| `JWT_EXPIRES_IN` | `5h` | Validade do token |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Origens liberadas no CORS (separadas por vírgula) |
| `MAX_FILE_SIZE_MB` | `10` | Tamanho máximo de anexo |
| `APP_TIMEZONE` | `America/Sao_Paulo` | Fuso usado para "hoje" e para os agendamentos |
| `RECORRENCIA_CRON` | `0 6 * * *` | Horário da geração automática de recorrências |
| `CRON_ENABLED` | `true` | Desliga os agendadores (réplicas extras, testes) |
| `TRUST_PROXY` | `1` | Quantos proxies reversos ficam na frente da API (1 com o nginx do Docker; 2 com Caddy + nginx). Define o IP real usado no limite de login e na auditoria |
| `AUDITORIA_RETENCAO_DIAS` | `90` | Dias que os registros de auditoria são mantidos antes do expurgo diário |

As variáveis são validadas na inicialização: a API não sobe com configuração inválida.

### Scripts

| Back-end | |
|---|---|
| `npm run dev` | API com recarga automática (tsx) |
| `npm test` | Testes (os de integração rodam com `TEST_DB=1`) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:migrate` / `db:rollback` / `db:seed` | Banco de dados |
| `npm run build` | Compila para `dist/` |

## Testes

Os testes cobrem as partes com mais regras e mais risco: dinheiro, estoque, datas e concorrência.

- **Unitários** (sem banco):
  - calendário das recorrências (virada de mês e ano, dia 31, bissexto, antecedência);
  - saldo de recebimentos parciais e estornos, em centavos;
  - cálculo de totais, descontos e parcelas de pedidos;
  - movimentação e situação de estoque;
  - regras de status de projetos e de notificações;
  - validação de URL no download de imagens.
- **Integração** (MySQL real, no CI):
  - recorrências concorrentes geram cada conta uma única vez;
  - recebimento e estorno com bloqueio de linha;
  - um orçamento convertido duas vezes ao mesmo tempo vira um único pedido;
  - a baixa de estoque e as parcelas são desfeitas juntas no cancelamento;
  - importação de planilha tudo ou nada;
  - notificações resolvidas automaticamente;
  - auditoria sem campos sensíveis e sem derrubar a operação.

```bash
cd backend && npm test                 # unitários
cd backend && TEST_DB=1 npm test       # unitários + integração (precisa de MySQL)
```

## Decisões técnicas

**Dinheiro em centavos, estoque em milésimos.** Valores monetários são somados e divididos como inteiros (centavos), e quantidades de estoque como milésimos. Isso elimina erros de ponto flutuante, como parcelas que somadas não fecham o total.

**Transações com bloqueio de linha.** Recebimentos, estornos, movimentações de estoque e conversão de orçamento usam `SELECT ... FOR UPDATE` dentro de uma transação. Duas requisições simultâneas não conseguem, por exemplo, receber além do saldo ou converter o mesmo orçamento duas vezes.

**O banco como segunda barreira.** Além da validação na API, o MySQL tem `CHECK` (valor recebido entre zero e o total, estoque não negativo) e chaves únicas. Um bug na aplicação vira erro, e não dado corrompido.

**Idempotência garantida pelo banco.** Uma chave única em `(idRecorrencia, dataVencimento)` garante que uma recorrência gera no máximo uma conta por vencimento. O motor tenta inserir e trata apenas o erro de duplicidade (`ER_DUP_ENTRY`).
- `INSERT IGNORE` foi descartado porque transforma *qualquer* erro (chave estrangeira inválida, valor truncado) em aviso, e a conta simplesmente não é criada.
- `ON DUPLICATE KEY UPDATE` foi descartado porque o driver mysql2 liga `CLIENT_FOUND_ROWS` por padrão, e aí `affectedRows` não distingue inserção de duplicata.

**Regras de negócio em funções puras.** Calendário ([calendario.ts](backend/src/modules/recorrencias/calendario.ts)), saldo ([saldo.ts](backend/src/modules/contasReceber/saldo.ts)), estoque ([estoque.ts](backend/src/modules/produtos/estoque.ts)) e cálculos de pedidos ([calculos.ts](backend/src/modules/pedidos/calculos.ts)) recebem tudo por parâmetro, inclusive "hoje". Não dependem do relógio nem do banco, o que as torna determinísticas e fáceis de testar.

**Fuso explícito.** "Hoje" e os agendamentos usam `APP_TIMEZONE`, e não o fuso do servidor, que em hospedagens costuma ser UTC. Nenhuma consulta usa `CURDATE()`. O mysql2 está configurado com `dateStrings`, para que uma coluna `DATE` nunca vire um `Date` deslocado em um dia.

**Status derivados, não armazenados.** "Atrasado" é calculado na consulta comparando o vencimento com a data de hoje; "parcial" e "recebido" saem do valor recebido. Uma leitura nunca precisa escrever no banco, e o status nunca fica desatualizado.

**Validação na borda com Zod.** Toda entrada passa por um schema, e campos que não estão nele são descartados. Isso impede que uma requisição grave `status: 'pago'` no cadastro de uma conta ou defina o preço de um item de pedido.

**Download de imagens sem SSRF.** A busca de fotos na Wikipedia só baixa de `https://upload.wikimedia.org`, sem seguir redirecionamentos, com limite de tempo e de tamanho.

**Anexos no banco (BLOB).** Para o volume desta aplicação, guardar os anexos no MySQL simplifica backup, deploy e consistência (apagar o registro apaga os anexos, por `CASCADE`). Num volume maior, o caminho seria um object storage. O tipo do arquivo é conferido pela assinatura (magic bytes), já que o tipo informado pelo navegador pode ser forjado.

**Back-end em TypeScript, front-end em JavaScript.** A migração para TypeScript priorizou o back-end, onde ficam as regras de negócio. O front-end continua em JSX.

## Estrutura

```
backend/
  db/                 migrations, seeds e CLI do Knex
  src/
    config/           variáveis de ambiente validadas e pool do MySQL
    middlewares/      autenticação, upload e tratamento de erros
    modules/          um diretório por módulo: rotas, schemas (Zod), service e regras puras
    jobs/             agendadores (node-cron): recorrências, notificações, expurgo
  tests/
    unit/
    integration/
frontend/
  src/
    pages/            uma pasta por módulo
    components/       layout e componentes de UI
docs/                 deploy
.github/workflows/    CI
docker-compose.yml
```

## Problema conhecido no Windows

Se `npm test` mostrar *"Vitest failed to find the current suite"*, o terminal provavelmente foi aberto com a letra do drive em minúsculo (`c:\...`, comum no terminal integrado do VS Code). Isso faz o Vite carregar o runner duas vezes. Entre na pasta usando a letra maiúscula (`cd C:\...\backend`) e rode de novo. O problema não ocorre no Linux nem no macOS.
