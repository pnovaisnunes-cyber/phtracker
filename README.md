# Métricas das Campanhas — painel próprio (tipo Utmify, sem assinatura)

Mostra, por campanha: **valor gasto, vendas, faturamento, lucro, ROAS, CPA,
impressões, cliques, CTR, CPC e CPM**. Períodos: hoje, ontem, 7/14/30 dias
ou todo o período.

- **Gasto e métricas** vêm direto da API do Meta Ads (Marketing API).
- **Vendas** vêm por webhook da plataforma de checkout (Braip, Kiwify,
  Hotmart ou outra que mande JSON) casando `utm_campaign` com o nome da
  campanha. Sem webhook, usa as compras do pixel que o Meta já mostra.

Sem dependências: só Node 18+. Custo de hospedagem pode ser zero no começo
(Vercel free) ou o mesmo VPS do bot X1.

## Rodar local (testar)

```bash
cd utmify-do-paulo
npm test     # testes dos cálculos
npm start    # http://localhost:3000
```

Sem token configurado o painel abre com aviso de "Meta não conectado" e
valores zerados — nenhum número é inventado.

## Conectar qualquer conta (login com Facebook, igual Utmify)

O painel tem o botão **Conectar conta Meta**: a pessoa entra com o
Facebook, autoriza, e entram **todas as contas de anúncio que ela tiver
acesso**, de qualquer BM. Pode conectar mais de um login; conta repetida
não duplica. A permissão pedida é de gestão (`ads_management` +
`business_management`), igual ao Utmify: além de ler as métricas, o
painel **pausa e ativa campanha e muda o orçamento diário** (botões na
tabela, sempre com confirmação, e cada ação fica registrada em
`data/audit.json`). Por isso a senha do painel é obrigatória em produção. O token de
cada login dura cerca de 60 dias; vencendo, é só clicar em conectar de
novo. Os tokens ficam só no servidor (`data/connections.json`).

Para liberar o botão, uma vez só:

1. Em developers.facebook.com, crie um app seu com o caso de uso de
   **criar e gerenciar anúncios com a Marketing API** e o **Facebook Login**.
2. No app, em Facebook Login > Configurações, cadastre em **URIs de
   redirecionamento OAuth válidos**:
   `https://SEU-DOMINIO/auth/meta/callback`
   (para testar local, `http://localhost:3000/auth/meta/callback`).
3. Cadastre no servidor/Vercel (nunca em chat ou print):
   - `META_APP_ID` e `META_APP_SECRET` (do app)
   - `APP_BASE_URL` (endereço público do painel)
   - `DASHBOARD_PASSWORD` (senha do painel)
   - `WEBHOOK_SECRET` (segredo do webhook de vendas)

Limite do Meta: para as **suas** contas e pessoas com função no app, o
acesso padrão a `ads_management` basta, sem revisão. Para conectar contas de
**outras empresas** (virar produto público), o Meta exige acesso
avançado via App Review e verificação da empresa.

### Alternativa: token manual de uma BM

Se preferir não expirar, dá para somar um token de **usuário do sistema**
de uma BM específica: crie o usuário do sistema nas configurações da BM,
atribua o app e as contas com "visualizar desempenho", gere o token com
`ads_read` e cadastre `META_ACCESS_TOKEN` + `META_AD_ACCOUNT_IDS`. Ele
convive com os logins conectados.

## Ligar as vendas (webhook)

No painel, aba **Conectar → Vendas da plataforma (webhook)**, toque em
**Copiar URL do webhook** (na tela ela aparece mascarada; a cópia leva o
segredo) e cole na área de webhooks/postback/integrações da plataforma de
checkout (Braip, Kiwify, Hotmart ou outra), marcando os eventos de **venda
pendente** e **venda aprovada/paga**. É essa URL que dispara as
notificações de venda e casa a venda com a campanha. A mesma seção mostra
quantas vendas já chegaram por webhook e quando foi a última, e tem o
botão **Enviar venda de teste** (só dispara a notificação rotulada como
teste; não entra nas métricas).

Por baixo, a URL é:

```
https://SEU-DOMINIO/api/webhook/vendas?secret=SEU_WEBHOOK_SECRET
```

(Exige `WEBHOOK_SECRET` cadastrado no servidor; sem ele o webhook recusa
tudo e a seção avisa. A URL completa só é entregue a quem já entrou com a
senha do painel, via `GET /api/webhook/info`.)

E use UTMs nos anúncios com `utm_campaign` igual ao nome da campanha, por
exemplo `utm_campaign={{campaign.name}}` nos parâmetros de URL do anúncio
(aba **UTMs** do painel monta isso). Assim cada venda cai na campanha
certa e o lucro/ROAS fica real, não só o do pixel.

> Armazenamento: rodando local ou em VPS, os dados (conexões Meta, vendas,
> inscrições de notificação) ficam em arquivos JSON na pasta `data/`. No
> Vercel o disco é temporário, então conecte um **Blob privado** ao projeto
> (Storage → Create → Blob, acesso Private): com `BLOB_READ_WRITE_TOKEN` ou
> `BLOB_STORE_ID` nas variáveis, o painel guarda os JSONs no Blob,
> criptografados com o segredo do servidor, e a conexão não cai mais a cada
> republicação. Sem Blob, ele volta ao disco temporário. Se trocar a senha
> do painel/`WEBHOOK_SECRET`, os dados guardados ficam ilegíveis e é só
> reconectar as contas.

## Publicar no Vercel

Importe a pasta como projeto no Vercel, cadastre as 4 variáveis acima e
faça deploy. O `vercel.json` já roteia tudo para a API.

## Vendas do X1 no WhatsApp

O bot do funil X1 (`workspace/funil-x1-bot`) já avisa este painel a cada
Pix confirmado — principal de R$ 9,90 e kit extra de +R$ 10 — mandando
valor, produto, txid e o ID do anúncio de origem (referral do
Click-to-WhatsApp). O painel resolve anúncio → campanha e casa a venda
com o gasto dela, além de mostrar os cards **Vendas X1 WhatsApp** e
**Faturamento X1**.

Para ligar: no painel do bot, em Integrações, cadastre a URL de webhook
`https://SEU-DOMINIO/api/webhook/vendas?secret=SEU_WEBHOOK_SECRET`.
Sem conta Meta conectada, a venda X1 entra no faturamento total; com a
conta conectada, ela cai na campanha certa.

## Contas de BM (ex.: Raquel Kids)

Ao conectar, o painel busca as contas pessoais (`/me/adaccounts`) **e**
as contas das BMs do login (`/me/businesses` → `owned_ad_accounts` e
`client_ad_accounts`), deduplicando por ID e guardando o nome da BM.
Se uma BM não liberar, as demais contas entram mesmo assim. Campanha
sem entrega no período aparece zerada, com status e orçamento.

Se o login não trouxer a BM, crie uma configuração no app em
**Login do Facebook para Empresas → Configurações** (selecionando as
permissões de anúncios/empresas), cadastre o ID dela na variável
`META_LOGIN_CONFIG_ID` no servidor e reconecte pelo botão do painel.
