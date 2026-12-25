# Publicar a demo no Google Cloud (nível gratuito)

Passo a passo para colocar o Paisagismo Demo no ar, de graça, numa VM `e2-micro` do Google Cloud, com HTTPS e dados resetados todo dia.

**Resultado:** `https://seu-nome.duckdns.org` abrindo o sistema, rodando o mesmo `docker compose` do ambiente local.

**Tempo estimado:** 40 a 60 minutos na primeira vez.

> **Limites do nível gratuito** (confira em cloud.google.com/free, porque eles mudam):
> - uma VM **e2-micro** (2 vCPUs compartilhadas, 1 GB de RAM) por mês, só nas regiões `us-west1`, `us-central1` ou `us-east1`;
> - 30 GB de disco **padrão** (*standard*);
> - 1 GB de tráfego de saída por mês. Para uma demo de portfólio sobra.
>
> Fora disso, cobra. O passo 2 cria um alerta de orçamento para você saber na hora se algo sair do gratuito.

---

## 1. Criar a conta

1. Acesse cloud.google.com/free e clique em **Comece a usar gratuitamente**, com a sua conta Google.
2. Em **Tipo de conta**, escolha **Individual (pessoa física)** e informe o **seu** CPF e o **seu** cartão. O cartão é só para verificação.
3. A conta começa com um teste grátis (créditos por 90 dias). Quando o teste acabar, o Google pede para **ativar a conta completa** para os recursos continuarem ligados. Os recursos do nível gratuito continuam sem custo depois disso.

## 2. Alerta de orçamento (faça antes de tudo)

1. Menu ☰ → **Faturamento → Orçamentos e alertas → Criar orçamento**.
2. Valor: **R$ 5**. Alertas em 50%, 90% e 100%.

Se chegar algum e-mail desse alerta, alguma coisa saiu do gratuito: veja **Faturamento → Relatórios** para descobrir o quê.

## 3. Criar a VM

1. Menu ☰ → **Compute Engine → Instâncias de VM**. Na primeira vez, clique em **Ativar** a API e espere 1 a 2 minutos.
2. **Criar instância** e preencha **exatamente** assim. Cada item fora disso pode gerar cobrança:

| Campo | Valor |
|---|---|
| Nome | `paisagismo-demo` |
| Região | **us-east1 (Carolina do Sul)**, a mais próxima do Brasil entre as gratuitas |
| Série / Tipo de máquina | **E2 → e2-micro** |
| Disco de inicialização → **Alterar** | Sistema **Ubuntu**, versão **Ubuntu 24.04 LTS (x86/64)**, tipo **Disco permanente padrão** (*Standard persistent disk*), **30 GB** |
| Firewall | Marque **Permitir tráfego HTTP** e **Permitir tráfego HTTPS** |

> O tipo de disco padrão da tela costuma ser **"Disco permanente equilibrado"** (*balanced*), que **não** é gratuito. Troque para **padrão**.

3. Antes de criar, o painel à direita mostra uma estimativa de custo mensal. Ela pode não descontar o nível gratuito: o que vale é o alerta do passo 2.
4. Clique em **Criar**. Quando a VM aparecer com ✔, anote o **IP externo**.

Não é preciso mexer em firewall de sistema operacional: as caixas HTTP/HTTPS já liberam as portas 80 e 443 na rede do Google, e a imagem Ubuntu do Google não bloqueia nada por dentro. Não abra 3306 (MySQL), 3001 (API) nem 8080.

## 4. Acessar a VM

Na lista de instâncias, clique em **SSH** ao lado da VM. Abre um terminal no navegador, sem chave para gerenciar.

Todos os comandos daqui em diante são **dentro desse terminal**.

## 5. Preparar o servidor

```bash
# Atualiza o sistema
sudo apt update && sudo apt upgrade -y

# 2 GB de swap: com 1 GB de RAM, MySQL + API + build das imagens não cabem sem isso
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Instala o Docker (script oficial) e deixa o seu usuário usar sem sudo
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Feche a janela do SSH e abra de novo, para o grupo `docker` valer. Teste com `docker run --rm hello-world` e confira a swap com `free -h`.

## 6. Um endereço grátis (DuckDNS)

1. Entre em duckdns.org com uma conta Google ou GitHub.
2. Crie um subdomínio, por exemplo `paisagismo-demo`. O endereço fica `paisagismo-demo.duckdns.org`.
3. Em **current ip**, coloque o **IP externo da VM** e clique em **update ip**.

O IP externo da VM é *temporário*: ele muda se a VM for desligada e ligada de novo. Para o DuckDNS acompanhar sozinho, deixe a VM avisar o IP a cada 5 minutos. Copie o **token** que aparece no topo da página do DuckDNS e rode, trocando os dois valores:

```bash
mkdir -p ~/duckdns
cat > ~/duckdns/atualizar.sh <<'EOF'
#!/bin/sh
curl -s "https://www.duckdns.org/update?domains=paisagismo-demo&token=SEU_TOKEN&ip=" -o ~/duckdns/ultimo.log
EOF
chmod 700 ~/duckdns/atualizar.sh
(crontab -l 2>/dev/null; echo '*/5 * * * * ~/duckdns/atualizar.sh') | crontab -
```

O token é um segredo: o `chmod 700` deixa o arquivo legível só para você. Não coloque esse arquivo no repositório.

Se você já tem um domínio, crie um registro **A** apontando para o IP da VM e pule esta parte. Nesse caso vale reservar um IP estático em **Rede VPC → Endereços IP**, mas confira o preço antes, porque ele pode não ser gratuito.

## 7. Baixar o projeto

O repositório precisa estar no GitHub. Se for privado, use um *deploy key* ou um token de acesso.

```bash
cd ~
git clone https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git paisagismo
cd paisagismo
```

## 8. Configurar segredos de produção

Nunca use em produção as senhas de exemplo do repositório. Gere valores novos:

```bash
# Rode 3 vezes e guarde cada resultado
openssl rand -base64 36
```

Use um para o `JWT_SECRET`, um para a senha do usuário do MySQL e um para a senha root do MySQL.

**8.1. `backend/.env`:** copie o exemplo e edite.

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

Ajuste principalmente estas variáveis:

| Variável | Valor em produção |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | o segredo gerado (mínimo 32 caracteres) |
| `DB_PASSWORD` | a nova senha do usuário do MySQL |
| `ALLOWED_ORIGINS` | `https://paisagismo-demo.duckdns.org` |
| `APP_TIMEZONE` | `America/Sao_Paulo` |
| `CRON_ENABLED` | `true` |
| `TRUST_PROXY` | `2` (Caddy + nginx na frente da API; sem isso todos os visitantes dividem o mesmo limite de tentativas de login) |

**8.2. `docker-compose.yml`:**

- **Senhas:** troque a senha root e a senha do usuário do MySQL pelas novas. A senha do usuário tem que ser igual ao `DB_PASSWORD`.
- **`SEED_ON_START=true`:** confira que continua definido para o backend. É ele que permite o reset diário do passo 11.
- **Portas:** confira a seção `ports:` de cada serviço.
  - O **mysql** e o **backend** não devem publicar portas (`3306:3306`, `3001:3001`). Remova essas linhas se existirem: os containers se falam pela rede interna do Compose.
  - O **frontend** deve publicar só no localhost, para o Caddy alcançar e a internet não: `"127.0.0.1:8080:80"`.
- **Memória do MySQL** (recomendado com 1 GB de RAM): no serviço `mysql`, adicione

  ```yaml
  command: ["--performance-schema=OFF", "--innodb-buffer-pool-size=64M"]
  ```

  Isso tira uns 200 MB do consumo do MySQL, mais que suficiente para os dados da demo.

> **Por que tirar as portas:** portas publicadas pelo Docker passam por cima do firewall do sistema. O firewall do Google (passo 3) também protege, mas não vale depender só dele.

## 9. Subir o sistema

```bash
docker compose up -d --build
docker compose logs -f backend
```

Com 1 GB de RAM, a primeira build leva **de 5 a 15 minutos**. Quando aparecer `API do Paisagismo Demo em http://localhost:3001`, saia dos logs com `Ctrl+C` (os containers continuam rodando) e teste:

```bash
curl -s http://127.0.0.1:8080/ | grep -o "<title>[^<]*"
# esperado: <title>Paisagismo Demo
```

Se a build travar ou o terminal cair, confira a swap (`free -h`) e rode `docker compose up -d --build` de novo. A build continua de onde parou.

## 10. HTTPS com Caddy

O Caddy fica na frente de tudo e emite e renova o certificado HTTPS sozinho.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Edite `/etc/caddy/Caddyfile` (`sudo nano /etc/caddy/Caddyfile`), apague o conteúdo e coloque:

```
paisagismo-demo.duckdns.org {
    encode gzip
    reverse_proxy 127.0.0.1:8080
}
```

Aplique:

```bash
sudo systemctl reload caddy
```

Abra `https://paisagismo-demo.duckdns.org` no navegador e entre com `demo@paisagismo.dev` / `demo1234`.

## 11. Reset diário dos dados

O login demo é público: qualquer visitante pode criar, editar e apagar dados. Reiniciar o backend roda o seed de novo (`SEED_ON_START=true`), e a demo volta ao estado original.

```bash
(crontab -l; echo '0 7 * * * cd ~/paisagismo && docker compose restart backend >> ~/reset-demo.log 2>&1') | crontab -
crontab -l    # deve mostrar a linha do DuckDNS e a do reset
```

O cron da VM roda em UTC: 7h UTC equivale a 4h em Brasília.

## 12. Atualizar quando houver mudanças

```bash
cd ~/paisagismo
git pull
docker compose up -d --build
```

---

## Checklist de segurança e de custo

- [ ] O alerta de orçamento está criado (passo 2).
- [ ] A VM é **e2-micro** numa região gratuita, com disco **padrão** de até 30 GB.
- [ ] `JWT_SECRET` e as senhas do MySQL são novos, diferentes dos do repositório.
- [ ] Só HTTP e HTTPS foram liberados no firewall, além do SSH que já vem aberto.
- [ ] O MySQL e a API não publicam portas no `docker-compose.yml`, e o frontend publica só em `127.0.0.1`.
- [ ] `ALLOWED_ORIGINS` tem só o domínio de produção, e `TRUST_PROXY=2`.
- [ ] O `.env` de produção e o token do DuckDNS existem só na VM.
- [ ] As linhas do DuckDNS e do reset diário aparecem no `crontab -l`.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| O navegador não abre nada (timeout) | Caixas **Permitir tráfego HTTP/HTTPS** desmarcadas na VM (edite a instância e marque) |
| Caddy não emite o certificado | O DuckDNS não aponta para o IP atual da VM (veja `cat ~/duckdns/ultimo.log`, deve ser `OK`) |
| A build morre ou a VM congela | Falta de memória: confira a swap (`free -h`) e as opções de memória do MySQL (passo 8.2) |
| Backend reinicia em loop | Senha do `backend/.env` diferente da do `docker-compose.yml`. Veja `docker compose logs backend` |
| Login funciona, mas a API dá erro de CORS | `ALLOWED_ORIGINS` sem o `https://` ou com o domínio errado |
| Chegou e-mail do alerta de orçamento | Disco *balanced*, VM fora das regiões gratuitas ou tipo de máquina diferente de e2-micro |
