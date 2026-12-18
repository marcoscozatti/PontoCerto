# PontoCerto

App de registro de ponto com sistema paralelo de justificativas (atraso, saída
antecipada, entrada antecipada, outros), histórico e relatório mensal para envio ao RH.

## Estrutura

```
pontocerto/
├── index.html          → app inteiro (login, home, registrar, histórico, relatório)
├── css/style.css        → visual (vinho + dourado, como no seu app de referência)
├── js/supabase-config.js → credenciais do Supabase (você precisa preencher)
├── js/app.js             → toda a lógica (auth, marcações, relatório)
├── js/import-comprovante.js → importação do PDF do Comprovante de Registro de Ponto (REP)
├── sql/schema.sql        → script para criar a tabela no Supabase
└── README.md
```

## Como colocar no ar (5 passos)

**1. Crie o projeto no Supabase**
Acesse https://supabase.com → "New project" → escolha nome, senha do banco e região.

**2. Rode o schema**
No painel do projeto, vá em **SQL Editor → New query**, cole o conteúdo de
`sql/schema.sql` e clique em **Run**. Isso cria a tabela `marcacoes` já com as
permissões (RLS) para que cada usuário só veja as próprias marcações.

**3. Pegue suas chaves**
Vá em **Project Settings → API** e copie:
- **Project URL**
- **anon public key**

**4. Configure o app**
Abra `js/supabase-config.js` e substitua:
```js
const SUPABASE_URL = 'COLE_AQUI_A_SUA_PROJECT_URL';
const SUPABASE_ANON_KEY = 'COLE_AQUI_A_SUA_ANON_KEY';
```

**5. Abra o `index.html`**
Pode abrir direto no navegador (duplo clique) ou publicar em qualquer hospedagem
estática (Vercel, Netlify, GitHub Pages, ou até um bucket S3). Na primeira vez,
clique em "Criar conta" para se cadastrar com e-mail e senha.

> Dica: por padrão o Supabase exige confirmação de e-mail antes do primeiro
> login. Se quiser testar rapidamente sem configurar envio de e-mail, vá em
> **Authentication → Settings** e desative "Confirm email".

## Como o sistema de justificativas funciona

- Toda marcação (entrada/saída) pode receber uma **Categoria** opcional:
  Entrada antecipada, Saída antecipada, Atraso ou Outro — mais uma descrição
  livre. Isso é registrado **no ato**, junto com a marcação, então funciona
  como o "sistema paralelo" que você pediu: a ocorrência já fica documentada
  na hora, sem depender de lembrar disso depois.
- No **Relatório Mensal**, todas as marcações do mês (com ou sem categoria)
  aparecem numa tabela pronta para conferência. Você escolhe mês/ano, pode
  **exportar em PDF** (usa a função de impressão do navegador, então dá pra
  salvar como PDF) ou **enviar por e-mail** (abre seu cliente de e-mail com
  o relatório já preenchido no corpo da mensagem, pronto para mandar ao RH
  no início do mês seguinte).

## Minha Conta

Tela para guardar **nome completo** e **registro (matrícula/ID)** — usados
para preencher automaticamente a Carta de Compensação — e trocar a senha da
conta. Preencha isso antes de usar a Carta de Compensação.

## Preencher PDF do RH automaticamente

No Relatório Mensal, é possível subir o PDF "Relatório de Justificativa de
Ponto" da Senac (modelo RVE0202R). O app:
- Preenche o campo **Motivo** nas datas que já pedem justificativa e que têm
  descrição registrada no PontoCerto.
- Nos dias marcados como **"Ímpar"**, preenche as colunas 1ªMar–8ªMar com os
  horários que você registrou no PontoCerto mas que não aparecem no relógio
  eletrônico (comparação com tolerância de 10 minutos).

- Também preenche 1ªMar–8ªMar em dias **não** marcados como "Ímpar" quando o
  PontoCerto tem horários extras que o relógio não registrou (ex.: um almoço
  não batido). A sequência completa (ex.: 10:07, 12:05, 13:30, 17:30, 18:30,
  22:42) é escrita na folha e o saldo do dia é recalculado descontando todos
  os intervalos.

Tudo roda no seu navegador — nada é enviado a nenhum servidor.

## Carta de Compensação de Horas (Excel)

Reaproveita os dias marcados como **"Débito"** no mesmo PDF processado acima
(usa o valor de "Saldo do dia" de cada um) para preencher automaticamente a
planilha modelo de Carta de Compensação: data de hoje, nome/registro (de
"Minha Conta") e uma linha por dia de débito (data + horas + minutos). Baixe
a carta pronta para assinar e entregar. **Processe o PDF do RH antes de usar
esta seção.**

## Horário gravado na data errada e dias fora da Escala

- Se o relógio gravou um horário num dia (ex.: sexta 07:45) mas ele pertence ao dia
  seguinte/anterior (ex.: sábado, onde você lançou 07:45 no PontoCerto), o app move
  o horário para o dia certo, completa a folha e escreve uma nota no Motivo dos dois
  dias. A tela avisa quais horários foram movidos. Só move quando o dia de origem não
  tem marcação sua perto daquele horário.
- Dia fora da Escala (sábado, folga): tudo o que foi trabalhado vira crédito no
  Banco de Horas (intervalo: 15 min para mais de 4h até 6h15 entre entrada e saída, 1h
  acima de 6h15, ou o real se você lançou as marcações do intervalo). O corte é 6h15 porque
  o limite de 6h da CLT (art. 71) é de trabalho, e o intervalo não conta como jornada:
  6h15 de presença = 6h trabalhadas + 15 min de intervalo.
- Dia com número ímpar de horários conhecidos (3, 5...): o saldo NÃO é recalculado
  (mantém o do RH) e o aviso pede a marcação que falta.
- Se há horários reais e o intervalo da Escala (ex.: jantar 17:30–18:30) cai dentro de um
  período trabalhado sem nenhum intervalo conhecido ali, o app o inclui e avisa na tela.
- Um horário seu a até 10 min de um horário do relógio conta como o mesmo ponto.

## EDUCOR / dia trabalhado fora do ponto

Em Registrar Ponto (e na edição) existe a categoria **EDUCOR / dia trabalhado fora do
ponto**. Lance uma marcação nessa categoria na data do dia (a hora dela é ignorada) com a
descrição desejada. Ao processar o PDF: o Motivo é preenchido e, se o relógio não tem nenhuma
marcação naquele dia, o dia é creditado como a jornada completa da Escala (saldo 0 no Banco
de Horas). Se o relógio tem marcações no dia, o saldo do RH é mantido e a tela avisa.

**Antes de usar**, rode no SQL Editor do Supabase (uma vez):
```sql
alter table public.marcacoes drop constraint if exists marcacoes_categoria_check;
alter table public.marcacoes add constraint marcacoes_categoria_check check (categoria in ('entrada_antecipada','saida_antecipada','atraso','entrada_antecipada','saida_antecipada','atraso','outro','educor','saida_atrasada','home_office','justificativa_medica','compensacao','suspensao'));
```

## Importar Comprovante de Registro de Ponto (REP)

Na Home, **Importar Comprovante** lê o PDF "Comprovante de Registro de Ponto do
Trabalhador" baixado do app de ponto da empresa (o que traz NSR, data e hora de cada
batida) e grava as marcações no PontoCerto com origem **REP**. Não precisa de acesso ao
sistema da empresa nem de API: o PDF é lido no navegador (pdf.js).

- Antes de gravar, uma prévia mostra cada batida, com data, horário e tipo editáveis.
- O comprovante não diz se a batida é entrada ou saída: o tipo é sugerido alternando na
  ordem do dia, contando as marcações que já existem nesse dia.
- Batida que já está no PontoCerto (mesmo NSR na descrição, ou até 2 min de diferença no
  mesmo dia) vem desmarcada, então reimportar o mesmo PDF não duplica nada.
- Cada marcação importada leva na descrição `Comprovante REP – NSR <número>`.
- Batidas que o relógio grava na data errada (ex.: entrada de sábado registrada na sexta)
  aparecem na data do comprovante: corrija a data na prévia antes de importar.

Não precisa rodar SQL: a origem `rep` já existe no schema.

### Categorias Saída atrasada, Home office e Justificativa médica
São apenas etiquetas para identificar a ocorrência no histórico e no relatório; não alteram o cálculo de saldo.

### Categoria Compensação / recesso
Para dias inteiros compensados com horas do Banco de Horas (ex.: recesso de fim de ano), sem marcação de ponto. Crie uma marcação na data do dia (a hora não importa) com esta categoria e uma descrição. Ao processar o PDF: o Motivo é preenchido, a hora da marcação é ignorada, o saldo do RH (débito da jornada) é mantido e o dia entra no Banco de Horas mesmo que seja posterior ao último dia com ponto batido. Os dias também ficam disponíveis para a Carta de Compensação. Exige a constraint atualizada no Supabase (SQL acima).

### Categoria Suspensão / abono
Para dias sem expediente (ex.: vésperas de feriado) que o RH ainda não marcou como abonados na folha. Crie uma marcação na data (a hora não importa) com esta categoria e uma descrição. Ao processar o PDF, só o Motivo é preenchido: a hora é ignorada e nenhum saldo é alterado nem importado para o Banco de Horas.

## Possíveis próximos passos

- Geolocalização real no botão "Marcar" (hoje o ícone é só visual).
- Aprovação do RH: um segundo papel de usuário que marca marcações como
  "justificado" depois de revisar.
- Notificação por e-mail automática (via Supabase Edge Function) todo início
  de mês, lembrando de enviar o relatório.

Peça que eu implemente qualquer um desses quando quiser evoluir o app.

## Login com Google (opcional)

Além de e-mail/senha, o app agora tem um botão "Entrar com o Google" na tela de
login. Para funcionar, é preciso configurar em dois lugares:

1. **Google Cloud Console** (console.cloud.google.com): crie um OAuth Client ID
   (tipo "Web application") e, em "Authorized redirect URIs", adicione:
   ```
   https://SEU-PROJETO.supabase.co/auth/v1/callback
   ```
   (troque pelo seu Project URL do Supabase). Copie o Client ID e Client Secret.

2. **Painel do Supabase**: Authentication → Providers → Google → ative e cole
   o Client ID/Secret. Depois, em Authentication → URL Configuration, adicione
   a URL onde o app roda (ex.: `http://127.0.0.1:5500` para testes locais, e a
   URL real depois de hospedar) em "Redirect URLs".

Sem essa configuração, o botão aparece mas mostra um erro ao clicar — o login
por e-mail/senha continua funcionando normalmente enquanto isso.

## Banco de Horas (Dashboard)

Toda vez que você processa um PDF do RH no Relatório Mensal, o saldo de cada
dia (positivo, negativo ou neutro) é importado automaticamente para uma nova
tabela no Supabase (`banco_horas_dias`). A tela **Banco de Horas** (no menu
principal) mostra:
- Saldo atual acumulado, em destaque
- Gráfico de evolução do saldo ao longo do tempo
- Os 5 maiores créditos e os 5 maiores débitos
- Resumo mês a mês, com saldo do mês e saldo acumulado

**Importante:** rode o bloco novo do `sql/schema.sql` (tabela
`banco_horas_dias`) no SQL Editor do Supabase antes de usar essa tela, caso
seu projeto já existisse antes dessa atualização.

## Saldo inicial (calibração com o sistema oficial)

Em **Minha Conta**, é possível informar o saldo de banco de horas que o
sistema oficial (RHevolution) mostra numa data específica ("Válido a partir
de"). O Banco de Horas do PontoCerto passa a somar só os dias processados
**depois** dessa data em cima desse valor de partida — assim os dois sistemas
ficam alinhados desde o início, em vez do PontoCerto calcular do zero.

## Prévia de mês em andamento + expurgar mês

Se você processar um PDF de um mês ainda em andamento (ex.: RH gerou o
relatório de setembro no dia 3, mostrando marcações só até o dia 2), o
Banco de Horas importa **só até o último dia com marcação real** — dias
futuros do mês (que aparecem no PDF como "0:00" por ainda não terem
acontecido) são ignorados, mesmo que a linha exista no PDF. Assim dá pra
usar o app como prévia do saldo a qualquer momento do mês.

Se algum mês ficou com dado errado no Banco de Horas (por exemplo, antes
dessa correção), use o ícone de lixeira ao lado de cada mês em "Resumo por
mês" para removê-lo do dashboard. Isso não apaga nada do Histórico nem do
PDF — só limpa o cálculo do Banco de Horas, e você pode reprocessar o PDF
daquele mês depois se quiser.

## Modelo da Carta de Compensação embutido

A planilha modelo (`assets/carta_compensacao_modelo.xlsx`) agora vem junto
com o app — não é mais preciso fazer upload dela toda vez. Se um dia o RH
mudar o layout da planilha, é só substituir esse arquivo (mesmo nome, mesma
pasta) pela nova versão e fazer o `git push`.
