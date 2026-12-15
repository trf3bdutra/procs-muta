# Coletas agendadas · jurisprudência do Relator, Amicus e DJEN no acervo fonte

Roteiro das rotinas que mantêm atualizados:

- a série histórica do Des. Fed. Carlos Muta (`precedentes/jurisprudencia`), que alimenta o Ementário do Compendium;
- os julgados dos Gabs. B e C (`precedentes/collegium`), que alimentam o Amicus;
- as publicações do Gab. A no DJEN, guardadas em `acervo/djen` e levadas às colunas "DJEN · …" do acervo fonte (`acervo/fonte.json` e `fonte.csv`).

O DJEN (`comunicaapi.pje.jus.br`) e a Base de Jurisprudência do TRF-3 (`web.trf3.jus.br`) não respondem da nuvem. As duas coletas rodam no computador do gabinete. O resto roda sozinho no GitHub.

## 1. Visão geral

| Rotina | Onde | Quando | O que faz |
|---|---|---|---|
| **Diária · DJEN** | computador do gabinete | todo dia, 6h40 (Cuiabá) | Lê o DJEN dos Gabs. A, B e C. Acrescenta à série do Relator os acórdãos e as monocráticas terminativas. Acrescenta ao Collegium os julgados dos Gabs. B e C. Grava num lote todas as comunicações do Gab. A. Envia tudo num commit. |
| **Semanal · TRF-3** | computador do gabinete, com navegador | segunda-feira, 7h20 (Cuiabá) | Confere a Base de Jurisprudência do TRF-3. Acrescenta o que o DJEN não trouxe (intimação só pelo sistema) e completa registros sem inteiro teor. |
| DJEN → acervo fonte e ficha | GitHub (`djen-fonte.yml`) | a cada lote enviado pela diária | Junta o lote ao histórico `acervo/djen/processos.json.gz`, atualiza as colunas "DJEN · …" de quem já está na fonte e registra na ficha a assinatura e a publicação das monocráticas e dos acórdãos. |
| Carga do acervo fonte | GitHub (`acervo-fonte.yml`) | a cada "Atualizar acervo fonte" | Regra do gabinete; histórico das movimentações de tarefa; histórico do DJEN para quem entrou na fonte; DataJud. |
| Publicação | GitHub (`vercel-caput.yml`) | a cada envio | Republica o Compendium e o Amicus com a coleta nova. |

Sem o computador do gabinete, a parte do acervo fonte também roda pelo navegador: Ex Officio › Caput › Acervo fonte e regras › DJEN › **Rodar agora** (lê o Gab. A dos últimos 30 dias e envia o lote; a API do DJEN responde ao navegador). A série do Relator e o Amicus continuam dependendo da diária.

A janela de cada coleta diária começa 30 dias antes da última coleta registrada (`--margem 30`). Isso pega publicação atrasada. Repetição não entra duas vezes: o histórico junta pelo link do documento.

## 2. Requisitos do computador

- Python 3.10 ou mais novo (só a biblioteca padrão).
- Node 20 ou mais novo (os testes do Amicus rodam no fim da coleta diária).
- Git com permissão de envio no `trf3bdutra/procs-muta`, e o repositório clonado.
- Acesso a `comunicaapi.pje.jus.br` e a `web.trf3.jus.br` (rede do gabinete).
- Para a semanal: navegador com acesso à Base de Jurisprudência.

## 3. Primeira vez: histórico do DJEN no acervo fonte

Rode uma vez, antes de ligar a diária. A carga lê o DJEN mês a mês e envia um commit por mês. O workflow `djen-fonte.yml` processa cada um.

```
cd <pasta do procs-muta>
git pull --rebase
python scripts/jurisprudencia/coletar_djen.py --so-fonte --de 2024-01-01
```

A data inicial decide até onde vai o histórico. Cada mês leva alguns minutos (1 segundo entre requisições). Se a carga parar no meio, rode de novo a partir do mês que faltou (`--de`): o que já entrou não se repete.

## 4. Rotina diária · DJEN

Comando único (o mesmo da tarefa agendada):

```
cd <pasta do procs-muta>
python scripts/jurisprudencia/coletar_djen.py
```

No Windows, o atalho `scripts/jurisprudencia/rotina-diaria.cmd` faz o mesmo e guarda o registro em `%LOCALAPPDATA%\procs-muta\coleta-djen.log`. Serve para o Agendador de Tarefas do Windows ou para qualquer agente que só precise executar um arquivo.

O script, em ordem:

1. `git pull --rebase`.
2. Testa o DJEN. Sem resposta 200, para com "DJEN inacessível — coleta não feita" (código de saída 2) e nada é enviado.
3. Lê o Gab. A (101584) com texto integral. Os acórdãos e as monocráticas terminativas vão para `completar_djen.py`. Todas as comunicações vão para `acervo/djen/entrada/<AAAAMMDD-HHMMSS>.json.gz`.
4. Lê os Gabs. B (98372) e C (102009). Os julgados vão para `collegium.py`.
5. Confere: o total da série e do Collegium nunca cai; `SHA256SUMS` das duas pastas; `gerar.py`; `build.py`; busca em texto; testes do Amicus.
6. Commit "Jurisprudência: coleta de DD/MM/AAAA (+N acórdãos, +M monocráticas; Collegium +K; acervo fonte: X comunicações do Gab. A)" e envio na `main`.

Para testar sem enviar: `--sem-envio`. Para uma janela explícita: `--de AAAA-MM-DD --ate AAAA-MM-DD`.

### Texto da tarefa agendada (diária)

```
Coleta diária do DJEN para o repositório procs-muta (gabinete do Des. Fed. Carlos Muta, TRF-3).
Responda em português do Brasil, em texto direto.

1. Na pasta do procs-muta deste computador, rode: python scripts/jurisprudencia/coletar_djen.py
   Não altere o script nem os arquivos do repositório à mão.
2. Se terminar com "DJEN inacessível", relate isso em uma linha e encerre.
3. Se parar com "o total caiu" ou "checksums não batem", não tente corrigir: copie a mensagem e encerre.
4. Se terminar bem, relate em até 4 linhas: janela lida, acórdãos e monocráticas novos do Relator,
   novos do Collegium, comunicações do Gab. A enviadas ao acervo fonte e se o envio (push) deu certo.
```

## 5. Rotina semanal · Base de Jurisprudência do TRF-3

A semanal cobre o que o DJEN não traz: decisões intimadas só pelo sistema e registros que entraram só com ementa (`conteudo_texto: apenas_ementa`). Não substitui a diária.

1. `git pull --rebase` na pasta do procs-muta.
2. Teste: `curl -s -o NUL -w "%{http_code}" https://web.trf3.jus.br/jurisprudencia/` (no Linux ou Mac, `-o /dev/null`). Sem 200, pare e relate "TRF-3 inacessível".
3. Período: publicações dos últimos 14 dias.
4. Na Base de Jurisprudência (https://web.trf3.jus.br/jurisprudencia), pesquise:
   - coleção Monocráticas, `relator_t: CARLOS MUTA`;
   - coleção TRF3/Acórdãos, `relator_t` ou `relator_acordao_t`: `CARLOS MUTA`.
   A lista resumida pagina em `/jurisprudencia/Home/ListaResumida/2?np=N`. Espere 1 segundo entre páginas. Em recusa (429 ou 5xx), espere e tente até 3 vezes; se continuar, pare e relate a lacuna.
5. Separe só o que falta na série. Para saber se já está: `python scripts/jurisprudencia/ler.py` (filtros por ano e espécie) ou o índice `precedentes/jurisprudencia/indice.json.gz` (número do processo, data e espécie).
6. Monte os lotes copiando o texto literalmente, sem resumir nem completar:
   - monocráticas: lista de `{processo, classe ("Sigla - NOME"), dec (DD/MM/AAAA), pub ("DJEN Data: DD/MM/AAAA" ou "Intimação via sistema Data: DD/MM/AAAA"), texto}`;
   - acórdãos: lista de `{processo, classe, orgao, julg (DD/MM/AAAA), pub, ementa}`.
7. Grave os lotes fora do repositório e rode:
   ```
   python scripts/jurisprudencia/acrescentar_monocraticas.py MONO.json --coleta AAAA-MM-DD --criterio "TRF-3, relator_t: CARLOS MUTA, publicação de DD/MM/AAAA a DD/MM/AAAA"
   python scripts/jurisprudencia/acrescentar_ementas.py ACORD.json --coleta AAAA-MM-DD --criterio "TRF-3, relator_t|relator_acordao_t: CARLOS MUTA, publicação de DD/MM/AAAA a DD/MM/AAAA"
   ```
8. Conferências: total igual ou maior; `SHA256SUMS` sem falha; `python gerar.py`; `python apoio/modus-operandi/fonte/build.py`; `python scripts/jurisprudencia/gerar_busca.py`.
9. Sem novidade, não faça commit. Com novidade: commit "Jurisprudência: conferência semanal no TRF-3 de DD/MM/AAAA (+N acórdãos, +M monocráticas)", `git pull --rebase` e `git push origin HEAD:main`.

### Texto da tarefa agendada (semanal)

```
Conferência semanal da jurisprudência do Des. Fed. Carlos Muta na Base de Jurisprudência do TRF-3,
para o repositório procs-muta. Responda em português do Brasil, em texto direto.

Siga o arquivo scripts/jurisprudencia/ROTINA.md, seção 5, passo a passo, na pasta do procs-muta deste computador.
Regras: copie os textos literalmente; nunca invente, resuma nem complete registro; não apague nada;
se o total cair ou os checksums falharem, não envie e relate.
Relate em até 5 linhas: período conferido, monocráticas e acórdãos acrescentados, páginas recusadas pelo
servidor e se o envio (push) deu certo.
```

## 6. DJEN no acervo fonte

`scripts/djen/fonte_djen.py` junta os lotes no histórico e aplica à fonte. Regras:

- O histórico `acervo/djen/processos.json.gz` guarda uma entrada por documento publicado pelo Gab. A. A chave é o link do PJe. O DJEN repete a comunicação para cada destinatário; aqui os destinatários e os advogados se somam numa entrada só. Nada é apagado.
- Cada entrada guarda: tipo do documento, tipo de comunicação, data de disponibilização, data da assinatura (lida do link), classe, link, número e hash da comunicação, meio, destinatários com polo, advogados com OAB, relator e os primeiros 400 caracteres do texto.
- A fonte só é completada para quem já está nela. Quem está no gabinete continua decidido pela carga do PJe. Processo que entra depois recebe o histórico na próxima carga do acervo fonte.
- Se o processo já tem colunas DJEN, elas são atualizadas. Os demais campos não mudam.
- O `procs-muta` é público. O começo do texto vem sem CPF, e-mail e telefone. Processo marcado como sigiloso na fonte fica sem nomes e sem texto nas colunas (Último texto, Destinatários, Advogados).
- "Disponibilização" é a data do DJEN. A publicação é o primeiro dia útil seguinte (Lei 11.419/2006, art. 4º, § 3º) e não é calculada aqui.

Colunas na fonte:

| Coluna | Conteúdo |
|---|---|
| DJEN · Publicações | documentos publicados pelo Gab. A |
| DJEN · Primeira disponibilização · Última disponibilização | AAAA-MM-DD |
| DJEN · Último documento · Última comunicação | tipo do documento e da comunicação mais recentes |
| DJEN · Último documento assinado em | data da assinatura, lida do link |
| DJEN · Último link · Último texto | link do PJe e começo do texto (300 caracteres) |
| DJEN · Último despacho · Última decisão · Último acórdão | tipo, disponibilização e assinatura de cada um |
| DJEN · Acórdãos · Monocráticas | quantos de cada |
| DJEN · Relator · Classe | lidos da publicação mais recente |
| DJEN · Destinatários | destinatários da publicação mais recente, com polo |
| DJEN · Advogados | todos os advogados intimados no processo, com OAB |
| DJEN · Última coleta | quando a coluna foi atualizada |

### Assinatura e publicação na ficha

A mesma junção registra na ficha (`acervo/operacional.json › producao`) a assinatura e a publicação achadas no DJEN. Só preenche campo vazio: o que a equipe registrou nunca é trocado. A origem fica no campo "DJEN - Registro".

| Caso | Condição | Campos |
|---|---|---|
| Monocrática | Destino Monocrática, com "Minutado em" | a primeira decisão do Gab. A assinada no dia da minuta ou depois: Data da assinatura (lida do link), Assinada, Data da publicação e Publicada. Se a equipe já registrou a assinatura, só a decisão assinada nesse mesmo dia completa a publicação. |
| Acórdão | outro destino, com "Data da liberação" | o primeiro acórdão assinado no dia da liberação ou depois: Acórdão assinado, Acórdão publicado e Data da publicação. |

A data da publicação é o primeiro dia com expediente depois da disponibilização, pelo calendário forense do gabinete (feriados, recesso e indisponibilidades do PJe; `scripts/djen/publicacao.js`). A assinatura registrada assim entra no Controle de decisões e nas atividades do dia, como a marcada à mão.

### Movimentações de tarefa

A cada carga do acervo fonte (botão "Atualizar acervo fonte"), `scripts/painel/movimentos_tarefa.py` compara a fonte de antes e a de depois e guarda em `acervo/movimentos/tarefas.json.gz` um evento por mudança: entrou no gabinete, mudou de tarefa (de → para), saiu da tarefa, saiu do gabinete. A data é a da chegada na tarefa informada pelo PJe; sem ela, a da carga. Nada se apaga. Na fonte, "Tarefa · Movimentações" e "Tarefa · Última movimentação". O registro é tão fino quanto as cargas: duas mudanças entre uma carga e outra aparecem como uma.

Relatório da última junção: `acervo/djen/ultimo-relatorio.json`. Lote ilegível vai para `acervo/djen/entrada/recusadas/` com o motivo.

Reaplicar à mão (sem lote novo): `python scripts/djen/fonte_djen.py --so-fonte --aplicar`. Simular: sem `--aplicar`.

## 7. Conferir se está rodando

- Último commit "Jurisprudência: coleta de …" no `procs-muta`: deve ser de hoje ou de ontem.
- Último "Acervo fonte: DJEN (…)" logo depois dele.
- `precedentes/jurisprudencia/MANIFESTO.json › coletas_incrementais` e `precedentes/collegium/MANIFESTO.json › ultima_coleta`.
- Na aba Actions do GitHub: "DJEN · acervo fonte" e "Caput na Vercel" sem falha.

## 8. Falhas comuns

| Mensagem | O que fazer |
|---|---|
| DJEN inacessível — coleta não feita | Rede do gabinete fora ou DJEN fora. A próxima diária recupera a janela (margem de 30 dias). |
| o total caiu | Nada foi enviado. Não corrija à mão; abra uma sessão de manutenção com a mensagem. |
| checksums não batem | Idem. |
| falhou: git push | Outra sessão enviou no meio. Rode `git pull --rebase` e `git push origin HEAD:main`. |
| Lote em `acervo/djen/entrada/recusadas/` | Leia o `.txt` ao lado. Corrigida a causa, rode a diária de novo; o lote recusado pode ser apagado. |
