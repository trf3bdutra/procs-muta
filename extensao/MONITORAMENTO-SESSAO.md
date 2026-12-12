# Monitoramento da sessão · especificação do protótipo (HERO18810 + Ex Officio)

Versão 1 · 11/12/2026. Desenho combinado com o Bruno. Verificação feita no PJe 2G (versão 2.13.2.1), só em leitura, na sessão de 15/12/2026 (id 5932).

## 1. Objetivo

Acompanhar, sem abrir processo por processo, a situação dos processos pautados:

- se o Gab. A já lançou voto (minuta);
- se o voto já foi liberado aos demais julgadores;
- o que acontece no painel do magistrado (votos dos outros gabinetes, vista, destaque, adiamento etc.).

O monitoramento de entrada nos processos das tarefas de chegada é outro uso, que o Bruno já tem. Não faz parte desta especificação.

Processos sigilosos entram normalmente. O bloqueio de sigilo da HERO não se aplica aqui.

## 2. Fonte dos dados

A fonte é o **Painel do magistrado na sessão**.

| Item | Onde fica |
|---|---|
| Calendário das sessões | `/pje/Painel/painel_usuario/Painel_Usuario_Magistrado_2_Grau/listView.seam` |
| Sessão | `/pje/Painel/painel_usuario/sessao.seam?idsess_=<id>` |
| Conteúdo do painel | iframe em `colegiado-frontend.trf3.jus.br/work.html`, com parâmetros de sessão e token de autenticação na URL |

Regras da fonte:

- O token (`idTokenAuth`) nunca é gravado nem enviado ao app.
- A lista fica dentro de um shadow DOM.
- A extensão precisa de permissão de host para `colegiado-frontend.trf3.jus.br`, com content script em todos os frames.
- A pauta chega por WebSocket. O IndexedDB "Pje" estava vazio, então não serve de fonte.

### 2.1 O que se lê de cada processo

Cada processo é um `div.processoPauta`. A pauta de 15/12 tinha 478 deles, todos presentes no DOM.

| Dado | Atributo ou elemento | Leitura |
|---|---|---|
| Relator | `data-id-orgao-julgador-relator` | 393 = Gab. A; 394 = Gab. B (153 processos, conferido pelo resumo); 395 = Gab. C [VALIDAR] |
| Voto lançado pelo órgão atual | classe `julgou`; `data-votos` (ids dos órgãos que votaram) | Com `julgou`, o Gab. A tem voto. |
| Posição de cada gabinete | `#graficoBarraPreview [title]` | Ex.: "1 Concorda (14.3%) · Gab. A", "6 Não proferido", "1 Pendente de Liberação · Gab. B" |
| Situação do julgamento | `data-situacao-julgamento` | AJ = aguardando julgamento (466). NJ e EJ: significado [VALIDAR] |
| Marcas | `data-adiado`, `data-vista`, `data-destaque`, `data-oral`, `data-preferencia`, `data-num-notas`, `data-proclamacao-pendente-revisao`, `data-relator-vencido`, `data-relator-venceu`, `data-excluido`, `data-tipo-inclusao` | Eventos da frente 1 |
| Ids | `data-id-processo-trf`, `data-id-sessao-pauta-processo-trf` | Chave do evento, junto com o número CNJ |

### 2.2 Liberação

A liberação do voto do próprio gabinete **não aparece** nos atributos da lista. O caminho confirmado é este:

1. Abrir o **Resumo de pauta**.
2. No bloco "Relator: Gab. A", acionar o item **"Votos Pendentes de Liberação"**. É um elemento `a.resumo-item` com `data-categoria` e `data-descricao`.
3. A lista é filtrada e só os pendentes ficam visíveis (`offsetParent !== null`).

O filtro só altera a exibição e não grava nada no PJe.

Conferência na sessão de 15/12, Gab. A, 193 processos:

| Situação | Qtde |
|---|---|
| Sem voto ("Não proferido") | 22 |
| Com voto, pendente de liberação | 102 |
| Com voto, liberado | 69 |

### 2.3 Pontos a validar no protótipo

- Se "Votos Pendentes de Liberação" cobre também relatório e ementa, ou só o voto. Na tarefa, cada processo tem as caixas "Liberar relatório", "Liberar voto" e "Liberar ementa". [VALIDAR]
- Se uma minuta salva no editor sem dispositivo aparece como "Não proferido". Se aparecer, "sem voto" quer dizer "sem voto lançado", e não "sem texto". [VALIDAR]
- Os rótulos de divergência e de ressalva no gráfico. Até agora foram vistos "Concorda", "Não proferido" e "Pendente de Liberação". [VALIDAR]
- O significado dos códigos NJ e EJ. [VALIDAR]

### 2.4 Fonte auxiliar: lista das tarefas

A lista das tarefas sai por `POST /pje/seam/resource/rest/pje-legacy/painelUsuario/recuperarProcessosTarefaPendenteComCriterios/<tarefa>/false`.

- A resposta é JSON, no formato `{count, entities}`.
- Cada entidade traz `idProcesso`, `numeroProcesso`, `dataChegada`, `nomeTarefa`, `tagsProcessoList`, `ultimoMovimento`, `sigiloso`, `prioridade` e outros campos.
- O sufixo `/false` devolveu 181 processos, enquanto "Minhas tarefas" mostrava 79. Conferir o que faz o sufixo `/true`. [VALIDAR]

Não é a fonte de minuta nem de liberação. Fica disponível para cruzamentos.

### 2.5 O que a HERO já tem

- `cmt.js` já lê as caixas de liberação do editor do processo aberto.
- O prontuário já marca a etapa "Liberada" quando o processo está pautado e as caixas estão marcadas.
- A ronda da sessão completa isso em bloco, sem abrir processo. Quando a pessoa abre o processo, a leitura do editor continua valendo e deve bater com a da ronda. Se divergir, prevalece a mais recente.
- `sessao.js` existe na extensão: conferir o que já faz antes de criar módulo novo. [VALIDAR]

### 2.6 Segunda frente da ronda: a tarefa (0.83.7)

Autorizada pelo gestor em 11/12/2026, só para os processos da pauta do app.

- Lista: `recuperarProcessosTarefaPendenteComCriterios/[Sessão] Aguardando a sessão/false`, paginada de 100 em 100; fica só o que está na pauta do app (`/api/pauta?data=`).
- Caixas: a página da tarefa de cada processo (`/pje/Processo/movimentar.seam?idProcesso=<id>&newTaskId=<idTaskInstance>`), lida por GET, traz `…:checkLiberarRelatorio`, `…:checkLiberarVoto` e `…:checkLiberarEmenta` com o estado marcado. Quatro leituras por vez; nada é marcado, salvo nem movimentado. Para o PJe, equivale a abrir cada tarefa.
- O texto da minuta não vem nessa página (o editor carrega à parte).
- Resultado em `chrome.storage.local "hero-ronda-tarefa:<data>"`: liberados (as três caixas), parciais, nada liberado, fora da tarefa, sem caixas e erros (`ronda-fundo.js › rondarTarefa`, `ronda.js › tarefaHtml`).

### 2.7 Relatórios (0.83.13)

O gerador `relatorio-monitoramento.html` monta três relatórios a partir das leituras acima e da pauta do app:

| Relatório | O que mostra | Fonte da situação |
|---|---|---|
| Situação dos votos | em pauta, liberados, não liberados, retirados, em mesa e vindos de sessão anterior; não liberados por revisor | caixa "Liberar voto" na tarefa; sem ela, o painel; sem ele, a data de liberação do app |
| Minutas | minutados, corrigidos e liberados; por servidor e por revisor; sem minuta, sem correção, corrigidos sem liberação | datas do Controle de pauta + liberação conferida |
| Acórdãos | depois da sessão, em que tarefa de sessão está cada processo julgado | listas das tarefas de sessão (`hero-acordaos:<data>`) |

Lido na sessão de 15/12/2026 (Gab. A, 193 processos):

- `data-tipo-inclusao`: PA = pauta (176), ME = apresentado em mesa (13), AD = vindo de sessão anterior (4). A aba Mesa do painel mostra ME e AD juntos (17).
- Retirados: `data-adiado="true"` e `data-situacao-julgamento="NJ"` (8). O Resumo de pauta conta esses 8 também em "Proclamados": em pauta = 193 − 8 = 185, não 177.
- "Votos Pendentes de Liberação" (38) = os 37 não liberados conferidos na tarefa + o item 57, retirado. O painel e a tarefa bateram.
- Processos da pauta ficam também em "[Sessão - ED] Aguardando a sessão"; a busca de "Minhas tarefas" esconde parte deles, por isso a leitura usa as listas completas (`/false`).
- Tarefas de sessão depois do julgamento [VALIDAR nomes e fluxo]: "[Sessão] Lançar movimentações" e "[Sessão] Assinar Inteiro Teor" (e as "- ED"). Nomes inexistentes também respondem 200 com 0 processos.

## 3. Frentes acompanhadas

1. **Processos relatados pelo Gab. A.** Para cada processo: voto lançado, liberação, posição dos demais gabinetes, vista, destaque, sustentação oral, preferência, adiado ou retirado (ligado aos "Retidos" do Ex Officio), notas novas e proclamação pendente de revisão.
2. **Processos dos outros gabinetes.** Voto do relator recém-liberado e processos liberados em que o Gab. A ainda não votou. Alimenta o trabalho de votar nos outros gabinetes.
3. **Sessão como um todo.** Contagens do Resumo de pauta ao longo do dia: pendentes, proclamados, retirados, apresentados em mesa e documentos não lidos.

## 4. Quando roda

Todos os horários seguem o fuso de Cuiabá (UTC-4). O monitoramento cobre todas as sessões abertas com pauta.

| Tipo | Quando | O que faz |
|---|---|---|
| **Integral** | 11h30 · 13h30 · 15h30 · 17h00 · 18h30 | Lê todos os processos, aplica o filtro de liberação e gera os eventos. |
| **Leve** | A cada 30 min entre as integrais; a cada 15 min na véspera e no dia da sessão | Lê só os números do Resumo de pauta. Se algum mudar, antecipa a integral. |
| **Texto das minutas** | 1 vez, às 11h30 | Percorre os votos do Gab. A no visualizador e compara a impressão digital (hash) do texto com a versão anterior. |
| **Manual** | A qualquer momento | Botão "Rondar agora" (integral) ou "Só números" (leve). Não altera os horários fixos. |

Regras de execução:

- Fora desses horários nada roda.
- A integral das 18h30 fecha o dia com o resumo do que mudou desde as 11h30.
- O despertador do Chrome (`chrome.alarms`) abre a sessão numa aba de fundo, espera a pauta carregar, lê, envia ao app e fecha a aba.
- A extensão só lê. Ela nunca aciona votar, pedir vista, liberar ou qualquer outro controle que grave no PJe.
- Se o PJe estiver deslogado ou a pauta não carregar, a ronda registra "ronda parada" e avisa. Ela não trata isso como "nada mudou".
- Os intervalos ficam editáveis em Configurações globais › Regras › Notificação. Os valores acima são o padrão inicial.

## 5. Acionamento manual

**Na HERO18810, no painel lateral:**

- "Rondar agora", para a próxima sessão ou para uma sessão escolhida;
- "Só números";
- liga/desliga dos horários automáticos.

**No Ex Officio, no cabeçalho da sessão:**

- "Rondar agora". O app pede a ronda à extensão do computador do usuário, via `externally_connectable` ou `postMessage`.
- Sem extensão ou sem PJe logado, aparece o aviso "abra o PJe para rondar".
- Ao lado do botão: "Última ronda: 13h30 · automática" ou "· manual".

## 6. Gravação

O app grava eventos, não fotografias completas. A extensão guarda localmente a fotografia anterior de cada sessão e envia ao app só as diferenças.

Tabela `pje_eventos`, no Postgres do app:

```
id · sessao_id · processo (CNJ) · id_processo_trf · relator_id
tipo · antes (jsonb) · depois (jsonb)
origem (integral | leve | texto | manual) · capturado_em · capturado_por
```

Tipos de evento:

- `voto_lancado`, `voto_removido`
- `voto_liberado`, `liberacao_desfeita`
- `minuta_texto_alterado` (com o hash antes e depois)
- `voto_outro_gabinete` (gabinete e posição), `voto_relator_liberado` (frente 2)
- `vista`, `destaque`, `sustentacao_oral`, `preferencia`, `adiado`, `retirado`
- `nota_nova`, `proclamacao_pendente`
- `resumo_sessao` (contagens; frente 3)
- `ronda_parada`

Regras de gravação:

- Dois eventos iguais do mesmo processo, com o mesmo `depois`, contam como repetição e são descartados.
- O texto completo da minuta só é guardado quando o hash muda. Isso permite abrir a versão no Comparar.

## 7. Exibição e avisos

**Ex Officio · sessão:**

- placar do Gab. A, por exemplo "Liberados 69 · Pendentes 102 · Sem voto 22", com filtros por situação;
- linha do tempo em cada processo;
- quadro de evolução do Resumo de pauta (frente 3).

**Sino:**

| Categoria das preferências | Eventos |
|---|---|
| Pendências e revisões para você | Frente 1: voto de outro gabinete, vista, destaque, adiado ou retirado, nota nova, texto alterado após correção. Frente 2: votos liberados pelos outros relatores e pendentes de voto do Gab. A. |
| Falhas e urgências (sempre ativas) | Na véspera e no dia da sessão: "N votos ainda não liberados" e "N processos sem voto". Também "ronda parada". |

A frente 3 aparece só como quadro, sem aviso.

## 8. Ordem do protótipo

**Situação em 11/12/2026:** item 1 entregue na versão 0.79.0 (`ronda.js`, `ronda-fundo.js`, `ronda-sessao.js`), visível só para o gestor na aba Pauta. Leitura testada no painel real da sessão de 15/12: 9,6 s, 193 processos do Gab. A, contagem igual à do Resumo de pauta. Diferença do desenho da seção 2.1: os rótulos "Relator", "Voto" e "Assunto" da lista são desenhados por CSS, então o leitor pega relator e voto pela posição das linhas depois de "#ordem". O token da URL do painel vale uma vez: a ronda sempre abre pelo `sessao.seam`.


1. Integral manual numa sessão real, só com voto e liberação do Gab. A, exibida numa lista simples. Serve para resolver os itens [VALIDAR] da seção 2.3.
2. Horários automáticos, checagem leve e `pje_eventos`.
3. Placar e linha do tempo no Ex Officio, e avisos no sino.
4. Frentes 2 e 3.
5. Comparação de texto das 11h30.

## 9. Pendências de decisão

- Quais eventos da frente 1 vão para o sino e quais ficam só na linha do tempo. O padrão inicial é o da seção 7.
- Manter ou não a checagem leve entre as integrais. O padrão inicial é manter.
