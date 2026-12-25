# Publicar a demo na Oracle Cloud (Always Free)

Passo a passo para colocar o Paisagismo Demo no ar, de graça, numa VM da Oracle
Cloud, com HTTPS e dados resetados todo dia.

**Resultado:** `https://seu-nome.duckdns.org` abrindo o sistema, rodando o
mesmo `docker compose` do ambiente local.

**Tempo estimado:** 40 a 60 minutos na primeira vez.

> Os limites do plano gratuito mudam de tempos em tempos. Confira as condições
> atuais em oracle.com/cloud/free antes de criar a conta.

---

## 1. Criar a conta

1. Acesse oracle.com/cloud/free e clique em **Start for free**.
2. Escolha a **região** com cuidado. Ela não pode ser trocada depois, e os
   recursos gratuitos só existem na região inicial. Para o Brasil, use
   **Brazil East (São Paulo)** ou **Brazil Southeast (Vinhedo)**.
3. O cadastro pede **cartão de crédito** só para verificação. Enquanto você
   usar recursos marcados como *Always Free*, não há cobrança.

## 2. Criar a VM

1. No painel: **Compute → Instances → Create instance**.
2. **Name:** `paisagismo-demo`.
3. **Image and shape → Edit**:
   - Image: **Canonical Ubuntu 24.04**.
   - Shape: **Ampere (ARM) → VM.Standard.A1.Flex**, com **1 OCPU e 6 GB de
     memória**. É mais que suficiente e fica dentro do gratuito.
4. **Networking:** mantenha a VCN padrão e marque **Assign a public IPv4
   address**.
5. **Add SSH keys:** escolha **Generate a key pair for me** e clique em
   **Save private key**. Guarde o arquivo `.key` num lugar seguro: sem ele você
   não acessa a VM.
6. Clique em **Create**. Quando ficar **Running**, anote o **Public IP
   address**.

> Se aparecer **"Out of capacity"**, falta máquina ARM livre na região naquele
> momento. Tente de novo mais tarde ou em outro *Availability Domain*. É comum e
> passa.

## 3. Liberar as portas 80 e 443

Uma VM nova da Oracle bloqueia tudo, exceto SSH, em **dois lugares**. É preciso
liberar nos dois.

**3.1. Na rede da Oracle (Security List):**

1. Abra a instância → clique na **Subnet** → **Security Lists** → **Default
   Security List**.
2. **Add Ingress Rules**, duas vezes:
   - Source CIDR `0.0.0.0/0`, protocolo TCP, **Destination Port 80**.
   - Source CIDR `0.0.0.0/0`, protocolo TCP, **Destination Port 443**.

Não abra 3306 (MySQL), 3001 (API) nem 8080. Só o Caddy fica exposto.

**3.2. No firewall da própria VM:** isso fica para o passo 5, depois do
primeiro acesso.

## 4. Acessar a VM por SSH

No Windows, pelo PowerShell ou pelo Git Bash:

```bash
ssh -i "C:/caminho/para/ssh-key.key" ubuntu@IP_PUBLICO
```

Se o Windows reclamar das permissões da chave ("bad permissions"), no
PowerShell:

```powershell
icacls "C:\caminho\para\ssh-key.key" /inheritance:r /grant:r "$($env:USERNAME):R"
```

## 5. Preparar o servidor

Todos os comandos daqui em diante são **dentro da VM**.

```bash
# Atualiza o sistema
sudo apt update && sudo apt upgrade -y

# Libera 80 e 443 no firewall da VM (a imagem Ubuntu da Oracle vem com
# regras de iptables que recusam tudo, menos SSH)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Instala o Docker (script oficial) e deixa o usuário usar sem sudo
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
```

Saia (`exit`) e entre de novo por SSH para o grupo `docker` valer. Teste com
`docker run --rm hello-world`.

## 6. Um endereço grátis (DuckDNS)

1. Entre em duckdns.org com uma conta Google ou GitHub.
2. Crie um subdomínio, por exemplo `paisagismo-demo` →
   `paisagismo-demo.duckdns.org`.
3. Em **current ip**, coloque o **IP público da VM** e clique em
   **update ip**.

Se você já tem um domínio, crie um registro **A** apontando para o IP da VM.

## 7. Baixar o projeto

O repositório precisa estar no GitHub. Se for privado, crie um *deploy key*
ou use um token de acesso.

```bash
git clone https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git paisagismo
cd paisagismo
```

## 8. Configurar segredos de produção

Nunca use em produção as senhas de exemplo do repositório. Gere valores novos:

```bash
# Rode 3 vezes e guarde cada resultado
openssl rand -base64 36
```

Use um para o `JWT_SECRET`, um para a senha do usuário do MySQL e um para a
senha root do MySQL.

**8.1. `backend/.env`:** copie o exemplo e edite:

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

Ajuste principalmente:

| Variável | Valor em produção |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | o segredo gerado (mínimo 32 caracteres) |
| `DB_PASSWORD` | a nova senha do usuário do MySQL |
| `ALLOWED_ORIGINS` | `https://paisagismo-demo.duckdns.org` |
| `APP_TIMEZONE` | `America/Sao_Paulo` |
| `SEED_ON_START` | `true` (é o que permite o reset diário, passo 11) |
| `CRON_ENABLED` | `true` |
| `TRUST_PROXY` | `2` (Caddy + nginx na frente da API; sem isso todos os visitantes dividem o mesmo limite de tentativas de login) |

**8.2. `docker-compose.yml`:** troque, nele, a senha root do MySQL e a senha
do usuário pelas novas (a do usuário tem que ser igual ao `DB_PASSWORD`).

Confira também a seção `ports:` de cada serviço:

- **mysql** e **backend** não devem publicar portas (`3306:3306`, `3001:3001`).
  Remova essas linhas se existirem: os containers se falam pela rede interna
  do Compose.
- **frontend** deve publicar só no localhost, para o Caddy alcançar e a
  internet não: `"127.0.0.1:8080:80"`.

> Por que isso importa: portas publicadas pelo Docker passam por cima do
> firewall da VM. O bloqueio da Security List (passo 3) protege, mas não vale
> depender só dele.

## 9. Subir o sistema

```bash
docker compose up -d --build
docker compose logs -f backend
```

A primeira build em ARM leva alguns minutos. Quando aparecer
`API do Paisagismo Demo em http://localhost:3001`, saia dos logs com
`Ctrl+C` (os containers continuam rodando) e teste:

```bash
curl -s http://127.0.0.1:8080/ | grep -o "<title>[^<]*"
# esperado: <title>Paisagismo Demo
```

## 10. HTTPS com Caddy

O Caddy fica na frente de tudo e emite e renova o certificado HTTPS sozinho.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Edite `/etc/caddy/Caddyfile` (`sudo nano /etc/caddy/Caddyfile`), apague o
conteúdo e coloque:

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

Abra `https://paisagismo-demo.duckdns.org` no navegador e entre com
`demo@paisagismo.dev` / `demo1234`.

## 11. Reset diário dos dados

O login demo é público: qualquer visitante pode criar, editar e apagar dados.
Reiniciar o backend roda o seed de novo (`SEED_ON_START=true`), e a demo volta
ao estado original.

```bash
crontab -e
```

Adicione a linha (todo dia às 4h, horário de Brasília):

```
0 7 * * * cd /home/ubuntu/paisagismo && docker compose restart backend >> /home/ubuntu/reset-demo.log 2>&1
```

O cron da VM roda em UTC: 7h UTC = 4h em Brasília.

## 12. Atualizar quando houver mudanças

```bash
cd ~/paisagismo
git pull
docker compose up -d --build
```

---

## Checklist de segurança

- [ ] `JWT_SECRET` e as senhas do MySQL são novos, nenhum deles igual aos do
      repositório.
- [ ] Só as portas 22, 80 e 443 estão abertas na Security List.
- [ ] O MySQL e a API não publicam portas no `docker-compose.yml`; o frontend
      publica só em `127.0.0.1`.
- [ ] `ALLOWED_ORIGINS` tem só o domínio de produção.
- [ ] O arquivo `.key` do SSH está guardado e fora de qualquer repositório.
- [ ] O `.env` de produção existe só na VM (o `.gitignore` já impede o commit).
- [ ] O reset diário está no `crontab -l`.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| O navegador não abre nada (timeout) | Porta 80/443 fechada na Security List **ou** no iptables (passos 3 e 5) |
| Caddy não emite o certificado | O DuckDNS não aponta para o IP certo, ou a porta 80 está fechada |
| `Out of capacity` ao criar a VM | Falta máquina ARM na região naquele momento; tente mais tarde |
| Backend reinicia em loop | Senha do `backend/.env` diferente da do `docker-compose.yml`; veja `docker compose logs backend` |
| Login funciona, mas a API dá erro de CORS | `ALLOWED_ORIGINS` sem o `https://` ou com o domínio errado |
