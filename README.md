# Paisagismo Demo

Sistema de gestão para empresas de paisagismo, com cadastro de clientes e contas a pagar com **geração automática de contas recorrentes**.

> Esta é uma versão de demonstração, para portfólio, de um sistema de gestão que desenvolvi. O código foi reduzido a três módulos, migrado para TypeScript no back-end e anonimizado: todos os dados são fictícios.

![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)
![Node](https://img.shields.io/badge/Node-22-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

---

## O problema

Empresas pequenas de serviços, como as de paisagismo, costumam controlar clientes e despesas em planilhas. As contas fixas (aluguel, internet, diaristas, licenciamento de veículos) precisam ser lançadas à mão todo mês, o que abre espaço para esquecimentos, lançamentos em dobro e pagamentos em atraso.

O sistema centraliza o cadastro de clientes e o controle de contas a pagar. As contas recorrentes são lançadas sozinhas, na data certa e com a antecedência configurada, e o status de atraso fica sempre correto.

## Funcionalidades

**Login**
- Autenticação com JWT e senha com hash bcrypt
- Limite de tentativas por IP contra força bruta
- Desativar um usuário revoga o acesso mesmo com o token ainda válido

**Clientes**
- Pessoa física ou jurídica, com contatos e vários endereços (preenchimento automático pelo CEP via ViaCEP)
- Busca por nome, e-mail, CPF/CNPJ ou telefone, com ou sem máscara
- Exclusão lógica, que preserva o histórico

**Contas a pagar**
- Cadastro, edição, baixa (quitar) e cancelamento, com regras de transição de status
- Status **atrasado calculado na consulta**: nunca fica desatualizado
- Filtros por status, período, categoria e texto
- **Anexos** (boletos, notas, comprovantes): até 5 por conta, com validação do conteúdo real do arquivo

**Recorrências**
- Frequências semanal, mensal e anual
- Dia 31 ajustado ao último dia do mês, e 29/02 tratado em anos não bissextos
- Antecedência configurável (ex.: lançar 5 dias antes do vencimento), data de início e de fim
- Geração automática diária com **node-cron**, na subida do servidor (cobre o tempo em que ficou parado) e sob demanda pelo botão "Gerar agora"
- **Idempotente**: rodar várias vezes, ou ao mesmo tempo, nunca duplica contas

## Stack

| Camada | Tecnologias |
|---|---|
| Front-end | React 18, Vite, React Router, Tailwind CSS, Radix UI, Axios |
| Back-end | Node.js 22, Express 5, **TypeScript (strict)**, Zod, mysql2, node-cron, JWT, Multer |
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

A cada subida, o container da API aplica as migrations pendentes e, como o compose define `SEED_ON_START=true`, recria os dados fictícios de demonstração. As contas das recorrências são geradas logo em seguida pelo próprio motor. Para manter os dados entre reinícios, remova `SEED_ON_START` do `docker-compose.yml`.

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
| `APP_TIMEZONE` | `America/Sao_Paulo` | Fuso usado para "hoje" e para o cron |
| `RECORRENCIA_CRON` | `0 6 * * *` | Horário da geração automática |
| `CRON_ENABLED` | `true` | Desliga o agendador (réplicas extras, testes) |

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

O foco dos testes é a geração de contas recorrentes, a parte com mais regras e mais risco do sistema.

- **Unitários** (sem banco): virada de mês e de ano, dia 31 em meses de 30 dias e em fevereiro, ano bissexto, 29/02 na recorrência anual, semanal atravessando o ano, antecedência, data de fim, recuperação de ciclos atrasados e uma simulação do cron rodando todos os dias de janeiro a abril.
- **Idempotência**: execução repetida e execuções simultâneas (cron + subida do servidor + botão) não duplicam contas, e uma conta cancelada não é recriada.
- **Integração** (MySQL real, no CI): cinco execuções concorrentes contra o banco geram cada conta uma única vez; datas são lidas sem deslocamento de fuso; um erro de chave estrangeira é reportado em vez de silenciosamente ignorado.

```bash
cd backend && npm test
```

## Decisões técnicas

**Idempotência garantida pelo banco.** Uma chave única em `(idRecorrencia, dataVencimento)` garante que uma recorrência gera no máximo uma conta por vencimento. O motor tenta inserir e trata apenas o erro de duplicidade (`ER_DUP_ENTRY`). Com isso não há corrida entre o cron, a subida do servidor e o botão manual, nem entre várias instâncias da API.
- `INSERT IGNORE` foi descartado porque transforma *qualquer* erro (chave estrangeira inválida, valor truncado) em aviso, e a conta simplesmente não é criada.
- `ON DUPLICATE KEY UPDATE` foi descartado porque o driver mysql2 liga `CLIENT_FOUND_ROWS` por padrão, e aí `affectedRows` não distingue inserção de duplicata.

**Cálculo de datas em funções puras.** As regras de calendário ([calendario.ts](backend/src/modules/recorrencias/calendario.ts)) trabalham com datas `AAAA-MM-DD` e recebem "hoje" por parâmetro. Não dependem do relógio, do fuso do servidor nem do banco, o que as torna determinísticas e fáceis de testar. O motor ([gerador.ts](backend/src/modules/recorrencias/gerador.ts)) depende de uma interface de repositório. Em produção ela é implementada com MySQL; nos testes, com uma versão em memória que reproduz a chave única.

**Fuso explícito.** "Hoje" e o horário do cron usam `APP_TIMEZONE`, e não o fuso do servidor, que em hospedagens costuma ser UTC. O mysql2 está configurado com `dateStrings`, para que uma coluna `DATE` nunca vire um `Date` deslocado em um dia.

**"Atrasado" é derivado, não armazenado.** O status gravado é só `pendente`, `pago` ou `cancelado`. "Atrasado" é calculado na consulta comparando o vencimento com a data de hoje. Assim, uma leitura nunca precisa escrever no banco e o status nunca fica desatualizado.

**Validação na borda com Zod.** Toda entrada passa por um schema, e campos que não estão nele são descartados. Isso impede, por exemplo, que uma requisição grave `status: 'pago'` direto no cadastro de uma conta.

**Anexos no banco (BLOB).** Para o volume desta aplicação (poucos arquivos pequenos por conta), guardar os anexos no MySQL simplifica backup, deploy e consistência: apagar a conta apaga os anexos, por chave estrangeira com `CASCADE`. Num volume maior, o caminho seria um object storage (S3 ou similar), guardando só a referência no banco. O conteúdo é conferido pela assinatura do arquivo (magic bytes), já que o tipo informado pelo navegador pode ser forjado.

**Escopo do back-end em TypeScript, front-end em JavaScript.** A migração para TypeScript priorizou o back-end, onde ficam as regras de negócio. O front-end continua em JSX.

**Fora do escopo da demo.** O sistema original também tem projetos, orçamentos, pedidos, produtos, estoque, contas a receber, notificações e trilha de auditoria. Esses módulos foram removidos desta versão.

## Estrutura

```
backend/
  db/                 migrations, seeds e CLI do Knex
  src/
    config/           variáveis de ambiente validadas e pool do MySQL
    middlewares/      autenticação, upload e tratamento de erros
    modules/
      auth/           login
      clientes/
      contasPagar/
      anexos/
      categorias/
      recorrencias/   calendario.ts (puro), gerador.ts (motor), repositório, CRUD
    jobs/             agendador (node-cron)
  tests/
    unit/
    integration/
frontend/
  src/
    pages/            login, clientes, contas a pagar, recorrências
    components/       layout e componentes de UI
.github/workflows/    CI
docker-compose.yml
```

## Problema conhecido no Windows

Se `npm test` mostrar *"Vitest failed to find the current suite"*, o terminal provavelmente foi aberto com a letra do drive em minúsculo (`c:\...`, comum no terminal integrado do VS Code). Isso faz o Vite carregar o runner duas vezes. Entre na pasta usando a letra maiúscula (`cd C:\...\backend`) e rode de novo. O problema não ocorre no Linux nem no macOS.
