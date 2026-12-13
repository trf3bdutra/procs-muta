# HERO18810 · extensão do Gab. Muta, painel lateral ao lado do PJe

Nome desde a 0.19.3 (antes: Muta). Os identificadores internos (`window.Muta*`, chaves de armazenamento, `muta-pje.zip`, `atualizar-muta.cmd`) continuam os mesmos, para não perder dados nem atalhos.

Extensão do Chrome/Edge (Manifest V3) que abre o **Muta** num painel lateral, ao lado dos autos e das tarefas do PJe 2º grau do TRF-3.
Base: o HTML independente *muta-independente-prontuario-completo* (Prontuário + Acervo).

## O que muda na 0.90 · etiquetar no PJe
Pedido do gestor (12/12/2026): a HERO põe e tira etiquetas do PJe, em vez de só copiar o nome para colar.
- **Quadro "No PJe agora"** (`etiquetar.js`) no Acompanhamento › Etiquetas, na Triagem e no passo Etiquetas do Roteiro: lê as etiquetas que o processo tem agora no PJe (Reler), remove com × e inclui pelo campo com a lista do cadastro do gabinete. Toda gravação abre antes uma confirmação na própria tela (Confirmar | Cancelar) e mostra o resultado de cada etiqueta.
- **Etiquetar N no PJe**: as sugeridas da triagem e as devidas pelo catálogo que faltam no PJe viram um botão que abre a mesma confirmação. "Copiar" continua.
- **Gravação** (`etiquetar-fundo.js`, service worker) pela sessão do PJe aberta no Chrome, com as rotas do painel do usuário: acha o processo nas tarefas (`recuperarProcessosTarefaPendenteComCriterios`), lê o cadastro (`processoTags/todas`), inclui pelo nome (`processoTags/inserir`) e remove pelo código (`processoTags/remover`). Lista fechada de rotas; escrita nunca repetida sozinha; o resultado vem da releitura do processo.
- **Limites**: só etiquetas que já existem no cadastro do gabinete (nome fora dele cria etiqueta nova: só o gestor, marcando a caixa própria); etiqueta posta pela automação do PJe não se remove por aqui; cada gravação fica no registro local `hero-etq-registro` (300 últimas, com quem, quando, processo e resultado). Lote (`hero-etq-lote`) pronto no service worker, só para o gestor, ainda sem tela.
- [conferir no PJe real] o formato de `tagsProcessoList` (código da etiqueta e marca de automação) e a resposta do `inserir`; rotas conferidas no código do painel do PJe do TRF-3 em 12/12/2026.

## O que muda na 0.82 · prontuário no padrão do painel da Pauta
O painel lateral passa a seguir o painel do processo da Pauta do Ex Officio (`gabinete.js › hpRender`; estilo no bloco 0.82 do fim de `hero-design.css`):
- cabeçalho com a fase, o item e a sessão, o cartão do processo (número, classe, alertas, assunto, tipo de julgamento e partes), as etapas Minuta · Correção · Liberação (toque marca hoje) e quem minuta e quem corrige;
- abas Acompanhamento (encaminhamento, solicitações, sinalizações e notas) · Caso · Admissibilidade · Julgamento (na monocrática, "Ato e decisão") · Autos · Gerador, cada uma com a contagem do que está preenchido;
- todos os campos são da ficha (`campoRot`) e gravam nela; o que o painel da Pauta guardava só no cartão — recurso relacionado, tutela, DPU, IDs do comprovante e da guia, valor recolhido, outro requisito, advogado, OAB, procuração, substabelecimento, ED, agravo interno, retratação, agravo de instrumento e remessa necessária, comentário ao corretor — passou a morar na ficha (`_ficha.js › CART_FICHA`), e a Pauta e a HERO leem o mesmo dado;
- botão **Ficha** no cabeçalho abre a ficha completa por cima do painel.
**0.82.1 · sugestões:** campo vazio mostra o valor sugerido com "usar" (e "usar as N sugestões" na seção), vindo da leitura dos autos (`MutaAutos.sugestoes`) ou de regras (`gabinete.js › hpRegra`): prazo legal pelo tipo de julgamento, prazo em dobro e representação por ente público ou DPU nas partes, tempestividade pelo calendário forense, preparo pela espécie e pela AJG, decisão recorrida pela espécie, remessa pela classe, tópico-síntese sem o INSS, honorários recursais em ED e mandado de segurança, responsável = quem está no painel. Nada grava sem "usar". Campos de texto com valores de costume (`ficha.json › sugestoes`: tipo de julgamento, AJG, DPU, vício dos ED, custas, honorários, juízo de origem, proveito econômico, próxima ação…) viram caixa com lista, sem impedir outro valor.
**0.82.2 · enxuto:** abas Acompanhamento · Triagem (caso e admissibilidade) · Produção (julgamento) · Autos; o Gerador foi para o Corretor (cabeçalho Corretor | Gerador, `gabinete.js › hpCorretor`; Textos | Comparação ficam dentro do Corretor). Campos que a resposta de outro dispensa saem da tela (comprovante e guia só com preparo recolhido; advogado e procuração pela representação; parecer pelo MPF — `hpVis`), os secundários ficam atrás de "+ N campos", e campo preenchido ou com sugestão sempre aparece. Seções sem caixa, campos curtos em duas colunas, controles mais baixos, sugestão numa linha e cálculo do prazo recolhido.
**0.82.3 · como o painel da Pauta:** rótulo à esquerda e controle à direita, uma linha por campo com filete tracejado; campos irmãos numa linha só (decisão na origem · ID · data, intimação · protocolo, prazo · em dobro, comprovante · guia, devido · recolhido, advogado · OAB, procuração · substabelecimento, parecer · sentido, honorários · consectários; `hpSecoes` com `['@row', rótulo, campos]`, `hpLinha`); lista com mais de 3 opções vira menu (`HP_CHIP`); campo secundário oculto aparece como atalho "+ Nome" e abre só ele (`G.hpVer`).
**0.82.4 · elementos do painel da Pauta:** os mesmos símbolos e cores do painel lateral da Pauta do Ex Officio — seção em caixa branca com título mono dourado numerado, rótulo acima e filete pontilhado entre os campos, opções em pílula com marcador colorido (verde, vermelho, como `SGX_COR`; `HP_COR`) e a escolhida preenchida, "Em dobro" e "Dispensa DPU" como caixas de marcar (`hpCk`), número em mono com a classe em etiqueta cinza e os alertas em pílula rosada, partes com ícone, Etapas com ícone dourado e pessoas em pílula com as iniciais (`hpPessoa`). Sai a aba Autos: o inteiro teor é lido e gravado no acervo sozinho também nesta versão (`autos.js › gravarSozinho`), e na Triagem fica só o cartão "Autos · inteiro teor" com a situação e "Ler agora"/"Reler" (`hpAutosCard`).
**0.83.12:** a ronda registra no Controle de pauta a liberação achada no PJe (só registra; divergências listadas).
**0.83.11:** liberação registrada sozinha quando as caixas Liberar relatório, voto e ementa estão todas marcadas no editor da tarefa Aguardando a sessão.
**0.83.10:** "Ler dos autos" na Revisão: relatório, voto e ementa da minuta do acórdão lidos dos Autos digitais › Documentos (sem abrir o editor da tarefa).
**0.83.8:** a ronda mostra cada processo assim que é lido (barra de progresso e placar ao vivo).
**0.83.7:** ronda em duas frentes: além do Painel do magistrado, as caixas de liberação (relatório, voto, ementa) na tarefa Aguardando a sessão, para os processos da pauta.
**0.83.6:** Notificações vira Comunicação, com as Chegadas abaixo do Para decidir e relatório em PDF; Monitoramento só com as pautas; a última ronda fica na tela durante a nova; ícone "abrir no PJe" nas listas.
**0.83.5:** aba Produção do prontuário vira Julgamento; Corretor vira Produção (Revisão | Gerador), sem a aba Comparação — a comparação abre pelo botão "Comparar textos".
**0.83.4:** Diligências e Notificações no padrão do Ex Officio; Solicitações e Sustentações enxutas no Monitoramento; Custas · gratuidade no Julgamento; ronda sem ficar presa em "Rondando…"; processo clicado no Painel do magistrado abre na HERO.
**0.83.2:** Triagem e Produção voltam a ter a linha nos campos curtos (rótulo à esquerda, controle à direita); pílulas, linhas combinadas e textos longos seguem com o rótulo em cima.
**0.83.1:** botão Pauta da barra abre o Controle de pauta do site; Solicitações e Sustentações passam ao Monitoramento › Pautas, abaixo da ronda das pautas (0.83.0: Monitoramento em duas vistas, Chegadas | Pautas).
**0.82.16:** o botão Ficha abre o site com o diálogo padrão da ficha do processo (`gabinete-cmt.com/?ficha=<CNJ>`, `index.html › fichaPorEndereco`; `gabinete.js › hpFichaDialogo` grava antes a fila do painel); etiqueta dupla com o tipo de julgamento abreviado (Ap, AI, AgInt, ED, RemNec, JR, 1º julg; `hpTjAbrev`); sem o indicador de precedentes no cabeçalho (ficam na aba Caso).
**0.82.15:** etiqueta dupla no cabeçalho — classe (azul) | tipo de julgamento (roxo), no lugar da classe solta e da linha "· tipo" (`.hp-tg2`); o mesmo no painel lateral do Ex Officio (`pm2Tg2`).
**0.82.14:** destinado o processo, a etapa da triagem sai das Etapas (o destino aparece no cabeçalho delas: colegiado ou monocrática). Caso passa a ser a 2ª aba, separada da Triagem: caracterização, processo e origem, recursos e peças e, no fim, os precedentes relacionados com "Consultar no Compendium", como no painel da Pauta (`hpPrec`, `hpPrecComp`); o indicador "N precedentes" do cabeçalho abre essa aba. A Triagem fica com Encaminhamento, o cartão dos autos e a admissibilidade.
**0.82.13 · precedentes relacionados:** seção no fim do Acompanhamento, como no painel da Pauta (Ementário do Compendium: curados e série histórica), e indicador "N precedentes" no cabeçalho, que leva até ela (`hpPrec`, `MutaPrecedentes.qtd`, evento `muta:prec`). Busca mais fina (`precedentes.js`): percentuais, leis e súmulas viram palavras próprias (28,86% → p28x86; Lei 8.622 → lei8622; Súmula 111 → sum111); temas e súmulas também dos citados nos autos, da tese e dos precedentes da ficha; palavras também do detalhamento do caso; desempate por mesma classe, curado do gabinete e julgado recente; cada julgado mostra as palavras raras em comum. Teste: `apoio/ex-officio/tests/hero-precedentes-busca.test.js`.
**0.82.12:** Notas sobre o caso (detalhamento, sínteses e anotações gerais) no rodapé recolhível do cartão do cabeçalho, com a contagem no resumo (`hpNotas('rod')`; aberto ou fechado fica lembrado, `hero-notas-ab`); o Acompanhamento fica só com as Sinalizações.
**0.82.11:** Encaminhamento sem o responsável (fica só no cabeçalho, no lugar de minuta e correção enquanto o processo não é triado); para quem ainda não foi triado, "Providência ou ato" com opções de um toque — conferir tempestividade, preparo, intimação, gratuidade; despacho, decisão monocrática, inclusão em pauta — e texto livre (`hpProv`, grava `origem.Próxima ação`); depois do destino, só destino e seleção prévia.
**0.82.10:** as solicitações (sustentação oral presencial, por videoconferência, preferência) entram pelas Sinalizações: opções no seletor de tipo, grupo "Solicitações" com cartão próprio e × para retirar o pedido (`pauta.Sustentação oral`; `snIncluir` com tipo `so:`); a seção Solicitações saiu. Sínteses como no resumo do prontuário: texto em Georgia com filete à esquerda (dourado no detalhamento e na síntese fática, petróleo na síntese processual); título do caso em Georgia com a etiqueta da seção (`hpSecao`).
**0.82.9:** Notas sobre o caso num bloco só (`hpNotas`): Detalhamento do caso, Síntese fática e Síntese processual com o texto à vista (✎ edita, "+ registrar" abre o campo; `G.hpEd`) e as Anotações gerais (o registro de `origem.Observações`); detalhamento e síntese fática saíram da Caracterização.
**0.82.8:** o Encaminhamento abre a aba Triagem (seguido do cartão dos autos); o Acompanhamento fica com Sinalizações, Notas e Solicitações; os controles de monitoramento (urgência, meta, sobrestamento, caso sensível) saem do painel — ficam na página Monitoramento do Ex Officio e na ficha.
**0.82.7 · Acompanhamento como a aba do painel da Pauta** (`hpSinal`, `hpMonit`, `hpNotas`, `hpSol`): 1 Sinalizações no alto (contadores em pílula, tipo e "+" no título, grupos Intercorrências · Pendências · Avisos em cartões com filete à esquerda, marcar resolvida, excluir, resolvidas recolhidas, campo "Nova sinalização" com Enter), 2 Encaminhamento, 3 Monitoramento (urgência, meta, sobrestamento e caso sensível com Sim/Não e o aviso de sigilo), 4 Notas sobre o caso e 5 Solicitações (recolhida sem pedido). A Observação saiu da Caracterização: é o registro das notas.
**0.82.6:** na triagem, antes do destino, o cabeçalho mostra só o responsável (`origem.Responsável`); minuta e correção (ou revisão) aparecem depois do destino.
**0.82.5 · etapas em duas fases** (`gabinete.js › hpEtapas/hpMarcarEtapa`): até o destino, Autos (automática, não trava) · Análise (`Status da triagem` = Triado) · Destino (confirma `Destino - Confirmado em/por`; sem destino escolhido, leva ao Encaminhamento). Destinado — destino confirmado, destino gravado com a triagem concluída, processo em pauta ou produção iniciada —, a triagem vira um passo feito com o destino (Colegiado ou Monocrática) e seguem as etapas do destino, de onde parou: Minuta · Correção · Liberação, ou Minuta · Revisão · Enviada · Assinada.
O desenho anterior (faces Resumo · Encaminhamento · Autuação · Caso e os roteiros) volta com `localStorage.setItem('hero-painel','v53')`. Ficam só no painel da Pauta: papéis das partes, análise guiada, alíquota da calculadora do preparo e especificação das peças.

## O que muda na 0.80.3 · Cortex desativado
O Cortex (correção e comparação de minutas em /amicus/cortex/) saiu do sistema em 11/12/2026, a pedido do gestor. Na extensão:
- sai a aba Lote (`lote.js`) e a fonte "Cortex" do Comparar, que já estavam fora da navegação desde a 0.45;
- sai o selo **= Cortex** / **≠ Cortex** dos cartões da lista do PJe; ao atualizar, a extensão apaga o último confronto guardado (`muta-collectio-conf`), para o selo antigo não voltar;
- sai o botão "Transferir texto do PJe ao Cortex" da Triagem.
As seções abaixo são o histórico de cada versão: as que citam o Cortex descrevem como ele funcionava.

## O que muda na 0.70 · prontuário ampliado
- Mantém os roteiros, a extração, OCR, seleção, gravação e exportação dos autos originais.
- Classificação funcional multivalorada por ID, sugestões revisáveis e filtros sem alterar a cronologia; referências classificadas na produção. Não grava trechos de autos sigilosos na ficha compartilhada.
- Edição das tabelas documentais na extensão; sucumbência da decisão recorrida por capítulo, resultado por recurso, indicadores consultivos de honorários (Tema 1.059/STJ), custas e gratuidade.
- Campos de produção estruturados e variáveis da ficha, condicionadas à espécie do julgamento. Preserva os campos históricos.
- A prévia universal continua disponível; alterações ali não gravam na ficha. A apresentação original permanece disponível.

## O que muda na 0.51 · Cortex com o PJe aberto (gestor)

- Processo de lote abre a aba Minuta já no Cortex (só o gestor, quando ela estava no Comparar); fora de lote, volta ao Comparar. Com o editor à vista, lê e confronta sozinho.
- Topo: lote, sessão, item, situação, quem minutou e corrigiu (com as datas), **Referência** — a versão final, quando existe; senão, a vigente; qualquer versão pode ser escolhida — e o **veredito**: "PJe igual ao Cortex" ou "N parágrafos diferentes (voto 2, ementa 1)", com a versão em que o PJe está quando é outra ("o Cortex tem versão mais nova, falta colar no PJe").
- Modos: **Editor × Cortex** (por seção, com contagem; cabeçalho automático do PJe e títulos fora), **Minuta** (todas as versões — final, vigente, no PJe, referência —, texto com Copiar por seção e Conformidade da versão) e **Informações** (perfil no lote, ajustes, pendências, peças e transferir o texto do PJe).
- **PJe conferido: marcar vN** — quando o PJe é igual à referência, registra no Cortex a versão que está no PJe (ação minuta-pje).
- Cartões da lista do PJe (gestor, aguardando sessão): tag **= Cortex** / **≠ Cortex** pelo último confronto (`muta-collectio-conf`).

## O que muda na 0.50 · 2ª seta sem duplicados e com preenchimento automático

- Saíram da 2ª seta: Pendências (é o campo das Sinalizações › Pendência) e Etiquetas do gabinete (as do PJe estão na 1ª seta; as que faltam, em Regras do catálogo). Complexidade só aparece quando calculada.
- **Situação para julgar** é calculada pelas sinalizações: Pendente com pendência ou intercorrência em aberto; senão, Pronto para julgar (gravada na ficha). "marcar à mão" para motivo fora das sinalizações (escolha guardada no navegador; "voltar ao cálculo").
- Preenchidos sozinhos, só se vazios, com a marca "auto" e Desfazer no alto da seta: tipo de caso (assunto detalhado do Caput ou assunto), tipo de voto (minuta-matriz da Conformidade ou tipo de julgamento e resultado) e hipótese do artigo 932 (fundamento e resultado da monocrática) — `gabinete.js › derivados/autoGab`.
- Pela leitura dos autos (marca "autos", Desfazer em Autos): questões do processo, uma por tese dos recursos, e síntese do processo, montada da sentença e dos recursos — `autos.js › derivAutos`.

## O que muda na 0.49.1 · setas do cartão revistas; prévia com a lista do PJe

- 1ª seta do cartão: "autuação e partes", em blocos com título — Partes, Autuação (tarefa, órgão, seção, datas e situação atual) e Etiquetas do PJe.
- 2ª seta: "síntese · questões · encaminhamento · controles" — os controles (urgência, meta, sobrestamento, caso sensível) vieram da 1ª seta para o fim desta. Mesmo desenho de blocos, campos alinhados à margem.
- Lista do PJe: número de outro processo citado dentro do cartão (etiqueta "CONEXO …") não vira cartão; o quadro de sinalizações aberto não tira mais a faixa do cartão de origem.
- Prévia (/extensao/previa/, aberta como a aba "HERO · prévia" do /amicus, só logados): a lista do "PJe" roda o `conteudo-pje.js` de verdade (faixa de sinalizações, etiquetas personalizadas, botões HERO e Etiquetas, quadro com "+ Incluir"), por `scripts/extensao/previa/pje-shim.js`; sinalização só grava com "Gravar de verdade".

## O que muda na 0.49 · Assinatura nas Deliberações; avisos e inclusão no alto nas sinalizações

- **Deliberações › Assinatura** (primeira sub-aba): as decisões submetidas à assinatura, que estavam no sino › Desembargador. As com registro de urgência ficam no topo, com faixa vermelha e o selo da urgência (tipo, nível, dias). Ações: Marcar assinada e Devolver com apontamento (vira diligência). O sino perdeu a aba do Desembargador.
- **Sinalizações** (prontuário e quadro do PJe): novo tipo **Aviso** (campo `triagem.Avisos` da ficha), ao lado de Pendência e Intercorrência. Incluir passou a ser como em Notas: botão no alto ("+ Incluir sinalização" no prontuário; "+ Incluir" no quadro do PJe), que abre o campo com o seletor do tipo. No quadro do PJe o seletor também traz Nota, e os campos de inclusão do pé de cada coluna saíram.

## O que muda na 0.48.2 · Diligências por fase

- A aba Diligências divide a lista em seções recolhíveis por fase do andamento — A fazer, Em andamento, Em revisão e Concluída —, cada uma com o total; Concluída começa fechada e mostra as 30 mais recentes. Mudar a etapa leva o cartão para a seção certa; os filtros Comigo, Que criei e Todas valem dentro das seções.

## O que muda na 0.48.1 · sem "Prontuários salvos"; Diligências completas

- Saiu o seletor "Prontuários salvos" do topo (prontuário local antigo); o painel segue o processo aberto no PJe.
- **Diligências**: além de etapa e diligência nova, editar (título, destinatário, prioridade, prazo, processo, descrição), excluir (só quem criou, com confirmação) e responder as dirigidas a quem está conectado (conclui, salvo "manter aberta").
- Na prévia (/extensao/previa/), Diligências e Deliberações gravam sempre, sem depender de "Gravar de verdade".

## O que muda na 0.48 · Diligências e Deliberações; Controle só do gestor; etiquetas personalizadas para todos

- **Diligências** (Desembargador e gestor): o quadro de diligências do Ex Officio, pela mesma API (`/api/pendencias`). Filtros Comigo | Que criei | Todas, concluídas sob demanda, mudança de etapa e diligência nova (o processo aberto vem preenchido). Contador na aba: diligências abertas com quem está conectado.
- **Deliberações** (Desembargador e gestor), de `/api/painel?cmt=1`: Dúvidas (responder, com opção de manter aberta), Pauta (pedidos de retirada e de adiamento: deferir grava a situação na pauta e responde; indeferir só responde; confirmação antes) e Sustentação (pedidos de sustentação oral e de preferência, com item da pauta ou "a vincular").
- **Controle** (só o gestor): Prazos e Etiquetas saíram do sino para esta aba. O sino fica com Desembargador, PJe, Gabinete, Chegadas e Versão.
- **Etiquetas personalizadas no PJe**: botão "Etiquetas personalizadas/do PJe" na lista de tarefas, para todos (`conteudo-pje.js › etqLigadas/botaoEtq`, `muta-prazos › etqPers`). Sem escolha, vale o comportamento anterior (só no modo em desenvolvimento).

## O que muda na 0.47 · Processo com o Roteiro; controles na 1ª seta; Ementário com Parágrafos; Diretrizes na Minuta; Comparar compacto

- **Prontuário**: abas Processo e Autos. O Roteiro entrou na aba Processo, depois de sinalizações e notas; os controles (urgência, meta, sobrestamento, caso sensível) foram para a 1ª seta do cartão ("autuação, partes e controles").
- **Ementário**: sub-abas Precedentes | Parágrafos-padrão (o botão Parágrafos saiu da barra).
- **Minuta**: Diretrizes virou parte da Minuta (Comparar | Gerador | Cortex — gestor — | Diretrizes | Conformidade).
- **Comparar** compacto: o texto do editor numa linha (parte e botão ao lado; erro numa linha); opções e legenda numa linha, só com o texto lido.
- Saiu o botão "?" (Como usar).

## O que muda na 0.46 · 2ª seta do cartão: síntese, questões, mérito e encaminhamento

- O cartão do processo tem duas setas, com rótulo: "autuação e partes" (a de antes) e "síntese · questões · encaminhamento" (`gabinete.js › merEnc`): síntese do processo e questões; mérito (tipo de caso, especificidades, síntese fática, complexidade, tipo de voto); encaminhamento (situação para julgar, hipótese do artigo 932 quando monocrática, pendências, etiquetas do gabinete e as sugestões de etiquetas). O destino vem do tipo de ato.
- 0.46.1: saiu do prontuário o quadro "Registro da triagem" (com "Comparar o editor com a triagem").
- Saíram do Roteiro as fases Mérito e Encaminhamento (`roteiro.js › NO_CARTAO`) e da aba Processo o quadro "Síntese e questões". Os campos da 2ª seta só são desenhados com ela aberta.

## O que muda na 0.45 · Minuta: Comparar enxuto, matriz na Conformidade, Cortex só do gestor

- **Comparar** só com Modelos, Precedentes, Texto colado e 28,86% (quando é o caso). Saíram Minuta-matriz, Cortex, Triagem e Parágrafos-padrão (`comparar.js › FORA_CMP`; o código fica).
- **Conformidade** ganhou o quadro "Estrutura × minuta-matriz": os elementos obrigatórios da peça e, bloco a bloco, a minuta-matriz do processo (`comparar.js › estruturaConformidade`).
- **Cortex** saiu de baixo do Comparar e virou aba própria da Minuta, visível só para o gestor (`gerador.js › gestor`).

## O que muda na 0.44 · Autos: íntegra; documentos do Roteiro em Autos; sugestão de tipo de ato

- **Leitura dos autos**: só "Ler os autos" / "Reler". Sempre a íntegra: a cronologia toda e o texto de todos os documentos (principais primeiro), três de cada vez (`autos.js › extrairIntegra`). Saíram "Cronologia toda", "Peças principais" e "Preencher sozinho" (o preenchimento dos campos vazios segue, com Desfazer em A conferir).
- **Documentos do Roteiro em Autos**: "Decisão impugnada" (ED, AgInt, retratação ou quando há ID), "Parecer do MPF" e "Procuração" entram em Peças e documentos, cada um com os seus documentos da cronologia (`gabinete.js › PECAS_DOC`). No Roteiro, os campos de documento já preenchidos (sentença, decisão impugnada, parecer, procuração) aparecem só como indicação, com "em Autos"; vazios, continuam preenchíveis ali (`roteiro.js › DOC_RT`).
- **Tipo de ato**: sem tipo gravado, o cartão sugere um ("sugerido: …", clique para usar) pela tarefa do PJe, pela triagem (urgência pendente, hipótese de monocrática, retratação), pelas últimas peças dos autos (desistência ou acordo, pedido de tutela, petição intercorrente, contrarrazões ou parecer) ou pela classe (`gabinete.js › sugerirAto`). Nada é gravado sem o clique.

## O que muda na 0.43 · Gerador só com relatório e ementa

- 0.43.1: saíram os botões "Localizar no Cortex" e "Mandar ao Cortex" do texto do editor (Comparar); o Cortex segue no quadro de baixo.
- Por ora (pedido do gestor), o Gerador mostra só o relatório e a ementa; dispositivo, acórdão e proclamação continuam no código, desligados em `gerador.js › PECAS`. O resultado escolhido segue valendo para o cabeçalho e o item IV da ementa.

## O que muda na 0.42 · Minuta: Conformidade em aba própria, matriz do processo, cabeçalho fora

- **Conformidade** deixou o rodapé fixo e virou a terceira parte da Minuta: Comparar | Gerador | Conformidade. O título mostra a nota e o número de avisos altos e médios (`gerador.js › modo`, `painel.html › #min-conf.aba`).
- **Minuta-matriz** sem lista para escolher: vale a do pronunciamento (tipo de ato do Prontuário ou tarefa do PJe) e do tipo de julgamento do processo; sem uma que case, confere-se a estrutura do gabinete (`comparar.js › matrizDoProcesso`).
- **Cabeçalho automático do PJe** (brasão, tribunal, endereço, classe e número, relator, partes, advogados, "NÃO ASSINÁVEL"; na decisão, tudo antes de "Vistos.") fica fora de todas as conferências (`conformidade-motor.js › cabecalhoPje`).

## O que muda na 0.41 · sinalizações em todo cartão e no cabeçalho; minuta e correção nos aguardando sessão

- Todo cartão da lista do PJe tem o botão de sinalizações na faixa do topo; sem sinalização, um sino discreto que abre o quadro para incluir pendência, intercorrência ou nota (`conteudo-pje.js › botaoVazio`). Vale também para processo ainda sem ficha.
- Lista com um só processo (e o mesmo aberto à direita): o cartão é achado pela caixa de seleção (`cartoesLista › umSo`); o cabeçalho do processo aberto ("ApCiv … - [Tarefa]") não é mais tomado por cartão.
- Cabeçalho do processo aberto no painel (`sinaisCabecalho`) e cabeçalho dos autos digitais (`sinaisAutos`, com busca do número no alto da página quando o cabeçalho não é conhecido): os mesmos botões.
- Processos aguardando sessão: tags "M" (minuta) e "C" (correção) com o primeiro nome, no cartão e nos cabeçalhos (`equipeHtml`).

## O que muda na 0.40 · Conformidade confere a minuta contra os autos

- **IDʼs × autos lidos** (`conformidade-motor.js › pecaCitada`, grupo "Autos"): cada "(ID …)" da minuta é procurado na cronologia lida na aba Autos. Se não está lá, aviso (baixo enquanto a cronologia não foi lida toda). Se está, e o texto o atribui a outra peça ("à sentença (ID …)" quando o ID é a apelação), aviso alto. Só se aponta quando o ID vem colado ao nome da peça; quando há um ato no meio ("foram rejeitados (ID …)", "opinou … (ID …)", "integrada em embargos (ID …)"), o ID é do ato e nada se aponta. Testado em 195 minutas do acervo com os autos extraídos: nenhum falso "peça trocada".
- **Objeto do dispositivo** (`objetoDe`): o acórdão espelha o que o voto decide ("à apelação" × "às apelações e à remessa necessária"); dois ou mais recursos no relatório com um só decidido no dispositivo, sem dizer qual, também é apontado.
- **Questões do prontuário** (triagem › Alegações): a questão sem palavra-chave no voto é apontada para conferência (artigo 489, § 1º, IV, do CPC); não vale quando o recurso não é conhecido ou fica prejudicado.
- A Conformidade volta a analisar quando os autos são lidos (evento `muta:autos`).

## O que muda na 0.39 · gravar na ficha com o inteiro teor

- **Autos › Peças e documentos**: cada documento tem uma caixa; as peças principais começam marcadas e qualquer outro pode ser marcado ("Marcar: principais · todos · nenhum"). Um só botão, **"Gravar N na ficha"**, lê o que falta e grava os marcados: o registro em "Outras peças e ocorrências" (tipo, ID, data e detalhamento; o que já está noutro campo da ficha não se repete) e o **inteiro teor** em `acervo/autos/<CNJ>.json.gz` (o mesmo arquivo do Caput e da Ex Officio), juntado por ID ao que já existe (`api/_ficha.js › gravarAutos/juntarAutos`, POST `/api/pauta?ficha=1` com `autos`). O documento gravado mostra "gravado".
- 0.39.1: em cada documento, o detalhamento ocupa uma linha só e o **inteiro teor** é um campo que se expande (lê o texto ao abrir; OCR, JSON e PDF no título do campo).
- **Minuta**: saiu o seletor "Pronunciamento"; o tipo vem do tipo de ato (Prontuário › Processo) ou da tarefa do PJe.

## O que muda na 0.38 · Autos preenche o Roteiro; Gerador na aba Minuta

- **Preenchimento automático** (`autos.js › autoPreencher`): lidos os autos, o painel lê sozinho as peças principais e põe nos campos **vazios** da ficha o que a leitura achou (sentença, recursos, contrarrazões, MPF, tempestividade, procuração…); do que os alertas sugerem, só o tipo de julgamento (sem divergência) e a remessa necessária. Nunca troca o que já está gravado; o que diverge fica em "A conferir". Os campos postos levam a marca "autos" (no Roteiro, também no título do passo) até serem mudados. "Desfazer" limpa o que ainda está como a leitura pôs e não o repõe naquele processo. Desliga em Autos › "Preencher sozinho" (`localStorage hero18810:autoPreencher`).
- **Aba Autos** reorganizada: (1) Leitura dos autos — botões e o resumo do que foi achado (sentença ou decisão agravada, recursos, contrarrazões, MPF, procuração; "não lida" ou "não achada"); (2) A conferir — os campos preenchidos (recolhível), os alertas e as divergências com a ficha (a antiga Conferência e o antigo "Preencher pelos autos" juntos); (3) Peças e documentos — uma só lista: em "Principais", cada peça da ficha com os seus documentos da cronologia (`docsDoGrupo`); em "Todos", a cronologia inteira.
- **Gerador** saiu do Prontuário e foi para a **Minuta** (Comparar | Gerador, `gerador.js › modo/pintar`); acompanha o prontuário aberto. Endereço `#ger` abre direto.

## O que muda na 0.37 · prontuário revisto, peça por peça

Testado com 12 processos reais do acervo (apelação, remessa, agravo de instrumento com agravo interno, MS, 28,86%, SFH, tributário, OAB), nas quatro abas, sem erro de tela.
- Leitura das razões (teses): saem assinatura com OAB, endereçamento ("Exmo."), cabeçalho de vara, número de processo, endereço, data solta, nome de empresa, dispositivo de decisão citado, trecho de ementa ou de afetação citado, frase de prosa, palavra cortada por OCR, título processual (tempestividade, síntese, pedidos) e tópico cortado; numeração e número de página saem do título. Cerca de 1.240 → 1.160 itens em 400 processos, com bem menos lixo.
- Dispositivo da sentença na 3ª pessoa também depois de "e" ("confirmou a liminar e concedeu a segurança"); "Fundamento" não começa mais no meio de uma palavra.
- Agravo de instrumento: a cópia da decisão agravada juntada como "Documentos Diversos — Decisão recorrida" é reconhecida; o recurso é a petição do agravo; agravos internos ficam fora do quadro de recursos. Remessa necessária sem recurso: a sentença é localizada.
- Gerador: sem resultado do voto na ficha, nenhum é presumido ([VALIDAR] e aviso); no agravo de instrumento, "o que a decisão decidiu", a decisão agravada vem da origem, a parte vai pela posição na origem ([VALIDAR] com o nome do agravante quando a capa não diz), "reformar a decisão agravada"; advogado lido como parte vira o polo que ele representa; recurso único sem parte, com contrarrazões identificadas, sai como o outro polo; título da peça não entra como alegação; remessa sem "conhece em parte".
- Peças: no agravo de instrumento, "Sentença" aparece como "Decisão agravada".
- Cabeçalho: a etapa atual vem depois da última feita (processo da pauta sem triagem confirmada não fica preso em "Para triagem"); etapa pulada aparece riscada.
- Gravação que falha aparece no topo do prontuário, com "Tentar de novo", até gravar; Roteiro não deixa erro solto no console.

## O que muda na 0.36 · só sinalizações fora do prontuário; o resto em desenvolvimento

- Nos cartões da lista do PJe ficam só os ícones de sinalização (urgência, avisos, intercorrências, pendências, notas), na faixa do topo, que abrem o quadro de detalhes.
- Selos do cartão (classificação, estado, designação, trilha, pendências recolhíveis, próxima providência, sugeridas), redesenho das etiquetas, tarefas por etapa no painel do usuário e quadro de assinatura no PJe passam ao "Modo em desenvolvimento" (sino › Prazos), desligado por padrão. O código continua; nada foi apagado.
- Dúvidas e decisões para assinar chegam como notificação; o clique abre a janela do HERO com o item na frente (cmt.html), com responder, devolver e marcar assinada, com cópia ao gestor.

## O que muda na 0.35 · painel do usuário por etapa do fluxo

- Nas colunas "Tarefas" e "Minhas tarefas" do painel do usuário do PJe, a lista alfabética dá lugar a 7 grupos (desenho "Painel do PJe — reorganização e redesign"): 1 Assinar e liberar, 2 Sessão com prazo, 3 Recursos internos, 4 Chegadas a examinar, 5 Produção e triagem, 6 Aguardando sessão e 7 Sobrestados (6 e 7 recolhidos), e Outras tarefas no fim.
- O prefixo entre colchetes vira etiqueta (Sessão, Sessão-ED, ED, Ag. Int, SU, Instâncias); cada linha tem barra de volume (laranja nos grupos 1 e 2) e as etiquetas do PJe (APTO, BRUNO, URGENTE).
- A lista do PJe fica escondida e continua sendo atualizada; clicar numa linha do HERO clica na linha original. "ver a lista do PJe" no pé da coluna volta à lista original (e "agrupar por etapa" volta ao HERO); o botão HERO desligado também devolve a lista.
- Quadro do Desembargador: entra dentro da coluna Assinaturas, abaixo da barra azul, sem empurrar as outras colunas.

## O que muda na 0.34 · liga e desliga o modo HERO na lista

- Botão "HERO ligado / desligado" no canto de baixo da lista de tarefas do PJe, acima de "Ocultar a lista". Desligado, somem os selos, as sinalizações e as sugeridas, e as etiquetas voltam ao desenho do PJe. Um clique liga de novo.
- A escolha fica neste navegador e é a mesma de sino › Prazos (selos e redesenho das etiquetas).

## 0.33.1 · correções no PJe real

- O quadro do Desembargador entrava no menu lateral estreito (o ícone de assinaturas tem o mesmo nome): agora só entra no título largo de uma coluna, fora de menus.
- Os selos do cartão caíam numa coluna estreita à direita do número quando a linha do número é flexível: agora entram abaixo dela, na largura do cartão.

## O que muda na 0.33 · topo, pendências e APTO

- Sinalizações (urgência, avisos, intercorrências, notas) saíram do corpo do cartão: ficam na faixa rosada do topo, onde o PJe põe datas e ícones.
- Designação (minuta e correção) e a trilha de produção ficam na mesma linha.
- Pendências recolhíveis no próprio cartão: o título mostra quantas estão abertas; marcar resolve (ou reabre) na ficha.
- A classificação não repete o que o cartão já mostra (assunto na linha azul, seção como etiqueta).
- Etiqueta APTO vira só o símbolo: círculo verde com visto; "APTO - CONFERIR" em contorno tracejado. O nome volta ao passar o mouse.
- Saiu a linha de movimentação.

## O que muda na 0.32 · estado atual em gerúndio

- O estado atual do cartão é uma frase com verbo no gerúndio e os dias: "Aguardando contrarrazões · há 12 d", "Minutando · José", "Corrigindo · Bruno", "Aguardando apreciação da liminar", "Aguardando assinatura do Relator", "Aguardando a sessão de 07/12", "Aguardando triagem".
- Vem da ficha (assinatura, urgência, sobrestamento, MPF, pendências, etapa) e, sem ficha, da tarefa do PJe (`etiquetas.js › estado`). Cores: âmbar aguardando, azul em andamento, vermelho urgência, roxo assinatura, cinza sobrestado, verde concluído.
- Designação, trilha e sinalizações ficam só como ícones, na linha de baixo; saíram a pílula da etapa e a da tarefa.

## O que muda na 0.31 · um padrão visual por família de informação

- Classificação (seção, assunto, subassunto do DataJud, especificidade da triagem e tipo de caso): chips suaves índigo com ícone; a seção é sólida, subassunto e especificidade em contorno.
- Estado atual: etapa com ponto de cor (triagem cinza, minuta azul, correção âmbar, liberação verde-petróleo, assinatura roxo, liberado verde), tarefa do PJe e dias, designação em avatares, trilha e sinalizações.
- Movimentação: último movimento do PJe numa linha, em cinza, com a data à direita.
- Próxima providência (ficha › origem › Próxima ação): aviso com ícone em ladrilho azul.
- Etiquetas sugeridas: contorno tracejado, "+ nome", clique copia.

## O que muda na 0.30 · tipo de caso, etiquetas sugeridas e quadro do Desembargador

- Cartão da lista do PJe: o **tipo de caso** da triagem do app abre o bloco do HERO18810; abaixo, as **etiquetas sugeridas** pela triagem (as registradas no prontuário e as calculadas: seção, preparo, representação, tempestividade, MPF, liminar, monocrática e o próprio tipo de caso) e pelo catálogo, só as que ainda não estão no cartão. Ficam tracejadas na cor do tipo; o clique copia uma, "copiar N" copia todas. O PJe não é alterado.
- Quadro do Desembargador (perfil desembargador e gestor): as decisões submetidas à assinatura e as dúvidas da página /cmt aparecem no topo da coluna **Para assinatura** do painel do usuário do PJe e no sino, aba "Desembargador". Cada item traz ato, tipo de julgamento, urgência, meta, prazo, dias de espera, título e tópico-síntese, caso e partes, nota de atenção do revisor, quem minutou e corrigiu e a trilha. Ações: marcar assinada (no app), devolver com apontamento e responder dúvida. Cada ação feita pela extensão vai com cópia ao gestor.
- Atualização a cada minuto; o que chega de novo vira notificação para o Desembargador. Nos cartões da lista, o selo "Para assinar" marca os processos submetidos.
- Liga e desliga em sino › Prazos › "Quadro do Desembargador no PJe". Se a coluna não for achada, o console mostra `[HERO18810] coluna "Para assinatura" não encontrada nesta tela`.

## O que muda na 0.29 · Minuta: estrutura, folha e janela grande; cartões no desenho do app

- Minuta-matriz: nenhuma matriz vem escolhida; sem escolha, o texto do editor é conferido só com a estrutura do gabinete
  (elementos obrigatórios do acórdão ou da monocrática e os avisos de estrutura, ementa e resultado do motor).
- Vistas "Recortes" e "Folha": a folha mostra o texto inteiro do editor com a formatação lida do PJe (títulos, negrito,
  itálico, recuo), com as diferenças à margem (amarelo mudou, verde só no editor, riscado falta).
- "Lado a lado em janela" e "Folha em janela": abre uma janela do tamanho da tela (`janela.html`), fonte × editor
  alinhados parágrafo a parágrafo. Conformidade: botão "Tela cheia", que acompanha as novas análises.
- Cartões do PJe no desenho do app: designação com avatar de iniciais (MINUTA / CORREÇÃO), trilha lápis → check →
  enviar em círculos tracejados que ficam verdes (data só no minutado) e sinalizações em ícones com contagem em círculo.

## O que muda na 0.28 · designação e trilha de produção nos cartões

- No cartão do processo (lista do PJe), quando designado: "Minuta: nome" e "Correção: nome" como etiquetas, e a trilha
  de produção em círculos — Min. (data) · Corr. (data) · Lib. (data); círculo cheio quando feito.

## O que muda na 0.27 · leitura da sentença medida no acervo, avisos e aba Autos

- Medido em 600 processos do acervo (`acervo/autos`): sentença localizada em 457; resultado 66% → 84%, honorários
  67% → 88%, custas 63% → 84%, fundamento 42% → 51%. Causas corrigidas: (1) a última decisão antes do recurso era a dos
  embargos de declaração — agora ela integra a sentença de mérito, de onde saem resultado, honorários e custas; (2)
  título colado ao dispositivo ("DISPOSITIVOIsto posto"); (3) fechos sem "Ante o exposto" ("Desta forma, julgo…").
- Conferência dos autos avisa quando a sentença não foi lida, é digitalizada (sem texto) ou a leitura não identificou
  resultado, decisão, honorários ou custas; e quando a decisão recorrida não está na cronologia lida.
- Aba Autos: "Documentos (cronologia do PJe)" com filtro "Principais" (decisões, recursos, contrarrazões, parecer,
  procuração, custas e inicial) e "Todos", sem repetir os botões de leitura; data igual em formatos diferentes não
  aparece mais como divergência.
- Diretrizes: todas as seções na faixa do topo, sem rolagem lateral.

## O que muda na 0.26 · sem emojis

- Selos, quadro de sinalizações, etiquetas redesenhadas, sino, relatório e notificações usam ícones SVG de traço
  (`MutaEtiquetas.ICONES`), não emojis. Nas categorias de etiqueta, "icone" é uma chave (raio, estrela, alerta,
  calendario, alvo, check, camadas, secao, pessoa, balanca, etiqueta). O "✓" que marca item resolvido na ficha continua.

## O que muda na 0.25 · inserir no editor do PJe

- Parágrafos-padrão: botão "Inserir" põe o parágrafo no editor do PJe, na posição do cursor (sem cursor no editor, no fim).
- Ementário: "Citar no editor" insere "Classe número, Rel. Des. Fed. NOME, DJEN data:" e a ementa entre aspas, em itálico
  e com recuo. A inserção é uma colagem (o editor converte para o formato dele); o texto também fica copiado.

## O que muda na 0.24 · quadro de sinalizações com registro

- O quadro dos ícones abre em 4 painéis lado a lado: Avisos | Intercorrências | Pendências | Notas (com a síntese e as
  questões da triagem). Em intercorrências e pendências, a caixa de marcar resolve (✓) ou reabre; cada painel tem campo
  para incluir. Grava na ficha do processo pelo serviço de fundo (lê a ficha atual e muda só a linha), com o login do painel.

## O que muda na 0.23 · sinalizações em ícones e lista recolhível

- Nos cartões da lista de tarefas e no cabeçalho dos autos digitais: ícones com contagem — ⚡ urgência, 🔔 avisos,
  ⛔ intercorrências, ⚑ pendências, 📝 notas. O clique abre um quadro com os detalhes (lidos da ficha).
- Botão "⇤ Ocultar a lista" (canto inferior esquerdo do PJe) recolhe a coluna da lista de processos para dar espaço
  ao editor e à tarefa; a escolha fica neste navegador.

## O que muda na 0.22 · etiquetas redesenhadas e só urgências notificadas

- **Redesenho das etiquetas do PJe** nos cartões da lista de tarefas, para toda a equipe: cada tipo (`categorias` em
  `padrao/etiquetas-gabinete.json`) com cor, estilo (sólido, suave, contorno) e ícone — Urgência, Prioridade legal,
  Conferência, Sessão, Meta, Fluxo, Lote e tema, Seção, Designação, Classe e espécie e Matéria. Vale a
  primeira expressão que combinar com o nome. O gestor edita tipos e cores no sino › Etiquetas; só muda a aparência.
- **Selos** logo abaixo do número do processo (o cartão do PJe tem altura limitada e escondia o que ia no fim).
  Diagnóstico no console da página: `[HERO18810] lista do PJe`.
- **Notificações**: alertas da lista (tempo na tarefa etc.) ficam só no sino. O Chrome avisa apenas chegadas novas com
  urgência ou liminar (só o gestor) e avisos do app. Chegada = número nunca visto cujo cartão mostra só datas recentes
  (até 2 dias); sem a "base" da 0.21.

## O que muda na 0.21 · notificações do app e chegadas do PJe

- **Avisos do app do gabinete** (`/api/notificacoes`) entram na extensão a cada 5 minutos (`chrome.alarms`). Os urgentes
  e importantes novos viram notificação do Chrome com 🏛 e ícone azul (`icones/app-128.png`); os da lista do PJe saem com
  ⚖ e ícone laranja (`icones/pje-128.png`). No sino do painel, abas separadas: **PJe** (alertas da lista) e **Gabinete**
  (avisos do app, com etiqueta App ou PJe e barra azul ou laranja). O número no ícone soma os dois; vermelho se houver
  alerta do PJe, azul se só houver aviso do app. Na primeira leitura, os avisos já existentes não disparam notificação.
- **Chegadas (só o gestor)**: o app não tem esse registro; ele nasce na extensão. A cada leitura da lista de tarefas do
  PJe, número nunca visto e novo no gabinete (sem ficha, ou entrou na tarefa há até 2 dias) vira chegada. A primeira lista
  vira a base, sem avisos. Urgência pelo texto do cartão (liminar, tutela, efeito suspensivo, medicamento, cirurgia,
  oncológico, réu preso, bloqueio de valores…) e pelo que a ficha já tiver; urgente avisa na hora (⚡📥, fica na tela até
  ser vista). Registro local (45 dias) e no site (`apoio/chegadas.json`, `GET|POST /api/pauta?chegadas=1`, 90 dias,
  só o gestor), que também põe as urgências e o relatório do dia na central de notificações do app.
- **Relatório do fim do dia** (padrão 18:00, ajustável no sino › Prazos): notificação com o total do dia que abre
  `relatorio.html` (com urgência primeiro, copiar e imprimir). Sino › Chegadas mostra as de hoje.
- Ao atualizar, aceite a permissão nova de alarmes.

## O que muda na 0.20 · Gerador

- **Prontuário › Gerador** (`gerador.js`): relatório, dispositivo do voto, ementa, acórdão e proclamação do julgamento
  no padrão do gabinete, pelo tipo de julgamento (Apelação, Remessa Necessária, Agravo de Instrumento, Embargos de
  Declaração, Agravo Interno, Juízo de Retratação) e pelo resultado escolhido (o da ficha vem marcado). Fórmulas do
  Padrão Muta 1 e 2 e do Padrão de ementa do gabinete, sem reescrever; dados da ficha e, onde ela está vazia, da
  leitura dos autos. O que não se confirma sai como `[VALIDAR: …]`, destacado, com a contagem em cada bloco.
  "Copiar" leva o texto com negrito e itálico para colar no PJe. Nada é gravado.
- Honorários da sentença no padrão "quem paga · quanto e sobre o quê · observações", com 😭 no rótulo (0.19.3).

## O que muda na 0.19 · prazos, alertas e etiquetas do gabinete

- **Selos na lista de tarefas do PJe** (`conteudo-pje.js`, `etiquetas.js`): em cada cartão de processo, a etapa
  (triagem, minuta, correção, liberação, assinatura), as iniciais de quem minuta e de quem corrige, ⚡ urgência não
  apreciada com os dias, ⛔ intercorrências, ⚑ pendências, ⏱ dias na tarefa, ★ meta, ⏸ sobrestado, ♥ caso sensível e
  🏷 as etiquetas do gabinete que faltam no PJe (o toque copia; nada é aplicado no PJe). Os dados vêm em lote de
  `GET /api/pauta?fichas=CNJ1,CNJ2,…` (até 150; exige o login do painel). Um número que o servidor não devolve só é
  pedido de novo depois de 2 minutos.
- **Catálogo de etiquetas do gabinete** (`padrao/etiquetas-gabinete.json`; `GET`/`POST /api/pauta?etiquetas=1`): nome,
  cor, descrição e condições sobre o resumo do processo (todas devem valer; operações `tem`, `vazio`, `igual`, `contem`,
  `re`, `maior`). Só o gestor grava. No painel: sino na faixa do topo → aba Etiquetas.
- **Prazos e alertas** (`fundo.js`, `alertas.js`): a cada leitura da lista, o serviço de fundo guarda os alertas,
  mostra no ícone da extensão quantos processos têm alerta vermelho e manda notificação do Chrome (no máximo 3 novas
  por vez; a mesma uma vez por dia por processo e tipo). Limites ajustáveis no sino → Prazos (urgência: 2 dias;
  tempo na tarefa: 30 dias, vermelho no dobro); selos e notificações podem ser desligados. Vale por navegador.
- **Roteiro → Etiquetas:** bloco "Regras do catálogo" com as etiquetas que as regras indicam para o processo, as que
  já estão no PJe e "+ sugerir" para incluir nas sugeridas; "Copiar" leva as que faltam.
- **Autos → conferência:** sugere a data da intimação da decisão recorrida (primeira ciência, intimação ou publicação
  na cronologia entre a decisão e o recurso) para "Intimação / publicação" da tempestividade, a conferir.
- Ao atualizar: recarregue a extensão e a aba do PJe e aceite a permissão nova de notificações.
- **0.19.2 · Peças › extrair da peça:** o ID e a data vêm da cronologia; decisão, resultado, honorários, custas,
  remessa, tutela, fundamento e providências só saem do texto. Cada grupo de Peças mostra "Extrair da peça (ID …)"
  (lê o texto no PJe e preenche os campos vazios), "Ler com OCR e preencher" quando a peça é digitalizada, ou
  "Preencher N campos pela leitura" quando o texto já foi lido. Nada que já esteja gravado é trocado; o que a leitura
  não achar fica indicado para preencher à mão.

## O que muda na 0.18

- **Textos justificados** (com hifenização em português) no texto do editor, no texto dos documentos dos autos, nas
  ementas e inteiros teores do Ementário, nos parágrafos-padrão e nas diretrizes.
- **Negrito, itálico e sublinhado onde houver:** o leitor do PJe (`conteudo-pje.js`, `leve()`) guarda, de cada parágrafo do
  editor e dos documentos HTML dos autos, uma versão só com `<b>`, `<i>` e `<u>` (pela marca ou pelo estilo calculado);
  o painel mostra essa versão. Recuo de citação e centralização do editor também. No Ementário, o cabeçalho em caixa alta
  da ementa sai em negrito, como no acórdão. PDF lido por pdf.js ou OCR continua sem formatação.
- Recarregue a aba do PJe depois de atualizar (o leitor mudou).
- **0.18.2:** etiquetas de classe e de tipo de julgamento no mesmo padrão (sugestão ainda não gravada, tracejada);
  corrige o erro que parava o painel quando havia tipo de julgamento gravado e sugestão diferente dos autos; sem espaço vazio
  depois das sub-abas do prontuário.

## O que muda na 0.17

- **Prontuário com três modos: Processo · Autos · Roteiro.** A aba Produção saiu (revisão, pauta e julgamento, revisão do
  acórdão ficam no Ex Officio); o **tipo de ato** virou uma pílula no cartão, à esquerda de quem minuta e de quem corrige.
- Sub-abas compactas (nome e número na mesma linha; a dica explica o número).
- **Peças** (sentença, origem, recursos e contrarrazões, outras peças) num cartão só, com uma seção por grupo.
- Partes no rodapé expansível da autuação.
- Avisos de gravação ("Não gravou…", "Alterações a gravar…") na faixa acima das abas.
- **0.17.1 · Ementário:** busca e filtros numa faixa colada às abas (ícones para buscar, limpar, abrir o Compêndio e
  recarregar); sem busca, a lista abre nos **precedentes relacionados ao processo** (filtro inicial, com "Todo o Ementário");
  resultados no visual dos relacionados, cada um com Expandir (ementa, resultado, inteiro teor, vincular, copiar, comparar),
  Compendium ↗ e Copiar ementa.
- **0.17.2:** tema claro em branco e cinza (sem bege); Parágrafos e Diretrizes com a busca numa faixa colada às abas e
  resultados em cartões; aviso de gravação como ícone na faixa do topo (mensagem na dica); **Peças** na aba Autos, em ordem
  fixa por seção, com resumo na seção fechada, campos curtos lado a lado e tabelas como listas compactas.

## O que muda na 0.16

- **Modos do Prontuário: Processo · Autos · Roteiro de triagem · Produção**, com a contagem embaixo de cada um (em
  aberto, peças lidas, passos conferidos, campos preenchidos), sublinhados como as abas da gaveta da pauta.
- **Cartão do processo:** tipo de julgamento ao lado da classe (o da ficha; a leitura dos autos sugere, ✓ grava);
  **assunto detalhado** logo abaixo do assunto (o do Caput; na falta, o da ficha, incluído pelo ícone — campo novo
  `triagem.Assunto detalhado`, que o Caput também mostra); controles do PJe (acompanhar, trocar de aba, prontuários,
  tema, ajuda) em ícones no canto do cartão; designação editável nas pílulas (só o gestor).
- **Processo:** sinalizações, notas, síntese e questões, situação atual, sentença e demais peças da ficha e **Controles num
  cartão só** (urgência, meta, sobrestamento, caso sensível: Sim/Não e, com Sim, a razão). Saiu o grupo Acompanhamento.
- **Autos (novo):** conferência automática e a lista de peças com ID, data, hora, categoria, movimentos e **detalhamento**;
  por peça, Ver texto, OCR, **JSON** e ↗ (PDF); **Baixar inteiro teor (JSON)** lê tudo e baixa no formato de
  `acervo/autos/<CNJ>.json.gz` (o mesmo do Caput e da Ex Officio). Nos autos digitais, o painel abre neste modo.
- **Roteiro de triagem** substitui o modo Triagem e reúne todos os campos: cada passo tem "Mais campos", os alertas dos
  autos vão para o passo a que se referem, etiquetas e o registro do lote entram no roteiro e o que sobrar fica em
  "Outros campos da triagem".
- **Produção:** tipo de ato · pronunciamento no topo (acórdão, decisão monocrática, urgência, despacho, admissibilidade,
  retratação, homologação, outro destino); saíram "Designação e minuta" (está no cartão) e "Lote e correção (Index)";
  a decisão da monocrática num cartão só, sem repetir campos.
- **0.16.1:** etapa **Triagem** antes de Minuta (marca `triagem.Destino - Confirmado em/por`); a faixa do usuário (nome,
  Atualizar, Ex Officio, Sair) fica no topo do painel, acima das abas.
- **0.16.2:** a faixa do usuário fica integrada ao cabeçalho, com botões quadrados (atualizar, Ex Officio, tema, sair);
  a tarefa do PJe e a situação atual ficam dentro do expansível "Autuação, partes e situação" do cartão.
- **0.16.3:** os botões do PJe (acompanhar, trocar de aba, prontuários, ajuda) ficam na faixa do topo, quadrados; o
  cabeçalho do processo vira uma faixa escura de ponta a ponta (cores da base do app); número, classe e tipo numa linha, sem
  repetir a classe por extenso; Controles em cartõezinhos compactos (meta sem razão).
- **0.16.4:** **Precedentes relacionados** no modo Processo (o mesmo critério da gaveta do Ex Officio: temas, assunto,
  assunto detalhado e questões; curados e série histórica; links para o Ementário do Compendium) — `precedentes.js`; a faixa
  do topo aparece também sem processo aberto e antes do login, com os botões do PJe.
- **0.16.5:** dicas ao passar o cursor em todos os campos (o que é e o que preencher) e botões (o que fazem) — `dicas.js`
  e `dicaCampo` em `gabinete.js`; precedentes relacionados no topo da aba Ementário; faixa do processo em bege mais fechado
  (noite no escuro), sem o título "Etapas"; assunto detalhado só com o ícone à direita do assunto; autuação, partes e
  situação num rodapé expansível da faixa (fechado, só a alça).
- Listas curtas e Sim/Não viram botões em todo o prontuário; cabeçalho das abas branco no tema claro.

## O que muda na 0.15

- **Cabeçalho no formato da gaveta "Para minuta" da pauta.** Fase (para minuta, correção, liberação; na monocrática,
  revisão, envio e assinatura) e dias na tarefa; número, classe e alertas; assunto e tipo; partes; autuação recolhida.
  **Etapas** em linha: tocar na próxima marca hoje, tocar na última feita desfaz (campos `producao.*` da ficha, os mesmos da
  pauta). **Designação** em pílulas (minuta e correção).
- **Sinalizações** em cartões no modo Processo: pendências e intercorrências da ficha (uma por linha), com caixa de
  resolvida, exclusão e "Nova sinalização" (Enter). Saíram da lista de campos da Triagem para não repetir.
- **Notas sobre o caso** em log (`origem.Observações`, "data hora · autor · texto"), com "+ Incluir nota" (Ctrl+Enter).
- **Decisão da monocrática** em botões (hipótese do artigo 932, resultado, tópico-síntese) e honorários; as datas das etapas e
  os campos da decisão não se repetem nos grupos de Produção.

## O que muda na 0.14

- **Tema escuro, padrão do painel**, nas cores do Ex Officio escuro (azul-noite, linhas finas, rótulos em mono versalete,
  destaque em ouro, abas sublinhadas como os filtros da pauta). O botão ◐ ao lado do "?" volta ao tema claro; a escolha fica
  neste navegador (`tema.js`, carregado no `<head>` para não piscar). As cores fixas do CSS viraram variáveis
  (`--field`, `--line`, `--soft`), comuns aos dois temas.

## O que muda na 0.13

- **Roteiro (novo modo do Prontuário: Processo · Triagem · Roteiro · Produção).** A triagem em passos, pelo tipo de
  julgamento (Padrão Muta 2: roteiro-mestre e por espécie), em linha do tempo por fase: recurso, admissibilidade, Ministério
  Público, preliminares e prejudiciais, mérito e encaminhamento. Cada passo mostra só os campos da ficha que lhe dizem
  respeito (os mesmos do modo Triagem), com estado ✓ conferido, ! alerta ou ○ a conferir, e a dica do padrão. Passos que
  dependem de condição só aparecem quando valem (embargos, agravo interno, retratação, mandado de segurança, AJG,
  procuração, descrição da preliminar, hipótese de monocrática). O tipo vem da espécie, da classe e da tarefa; os botões
  no topo trocam ou somam tipos. A leitura dos autos aparece em cada campo ("Autos: … · Usar"), e "Usar todas" grava de uma
  vez. Passo sem campo na ficha tem "Conferi", guardado só neste navegador. Código em `roteiro.js`.
- **Visual compacto (0.12.3).** Botões, campos e abas menores; mensagens explicativas longas viraram dica ao passar o mouse.
- **Aba 28,86% (0.12.2)** só aparece nos processos do 28,86%.

## O que muda na 0.12

- **OCR local.** Cada documento dos autos tem "Inteiro teor", "OCR" e "↗" (abre o PDF no PJe). "Inteiro teor" lê a camada
  de texto e manda ao OCR só as páginas digitalizadas; "OCR" passa todas as páginas pelo OCR (texto ruim ou ausente).
  O OCR é o Tesseract em português, dentro da própria extensão (`vendor/tesseract`, `ocr.js`): nada sai do computador.
  Lê até 30 páginas por documento; o texto por OCR vem marcado para conferir nomes, números e datas.

## O que muda na 0.11

Cinco abas, nesta ordem: **Prontuário, Minuta, Ementário, Parágrafos-padrão e Diretrizes**. A Ajuda fica no botão "?" ao lado
do processo. As abas não têm mais cabeçalho grande: logo abaixo delas vem o cartão do processo.

- **Prontuário único (Processo · Triagem · Produção).** Prontuário e Triagem viraram um só, sem duplicar campos e sem a
  chave "Ficha do gabinete / Prontuário completo". Pauta e monocrática só aparecem em Produção.
- **Cartão do processo.** Autuação e partes no topo: classe, assunto, órgão, distribuição, valor da causa, prioridades,
  polos e advogados, etiquetas.
- **Processo.** Assunto detalhado, síntese do processo e questões (itens; automáticas quando o texto permite, manuais
  sempre); controles (urgência, meta, sobrestamento, caso sensível); "Situação atual" no lugar da Tramitação.
- **Documentos dos autos.** Na página dos autos digitais, a lista de documentos com ID, data e hora da juntada e nome; cada
  um com campo de especificação (vai para "Outras peças e ocorrências"), "Ver texto" (extrai o inteiro teor, inclusive de
  PDF, por pdf.js) e "PDF" (abre o documento no PJe). Só leitura: nada é gravado no PJe. O antigo "Registro de autos
  extraídos do PJe" saiu; a lista é o único lugar.
- **Preencher pelos autos.** Sentença, origem, recursos e contrarrazões e outras peças saem do inteiro teor lido (motor
  `padrao-inteiro-teor.js`, o mesmo do site), como sugestões para confirmar.
- **Triagem automática (sugestões para conferir).** Tempestividade (calendário forense, prazo em dobro da Fazenda), preparo,
  procuração, órgão prolator (ED e agravo interno), MPF no 2º grau (inclusive parte idosa), contrarrazões com preliminar,
  remessa necessária, Pix, gratuidade e tipo de julgamento (ED pela tarefa; os demais pelas etiquetas, conferidos pelo
  último recurso).
- **Minuta (Lote + Comparar + Conformidade).** Tipo de pronunciamento (automático: "Aguardando a sessão" → acórdão); caixa
  minimizável com o texto do editor e botões para localizar o processo no Cortex e mandar o texto para lá; "Comparar
  com", por padrão a minuta-matriz do tipo de julgamento (confere a estrutura: blocos presentes, parecidos, ausentes e
  vagas preenchidas), além de Cortex, modelos, precedentes, texto colado, triagem, 28,86% e parágrafos-padrão;
  Conformidade num rodapé fixo e minimizável, com a nota e as contagens.
- **Parágrafos-padrão.** Busca por palavra e categoria; "Copiar" leva o texto com as vagas em [MAIÚSCULAS].
- **Diretrizes.** O Manual CMT por capítulos e a lista de caça, com busca.


## O que faz (0.10)

O painel lê o número CNJ do processo aberto no PJe e acompanha esse processo em todas as abas. Ele lê tanto os autos digitais
(número no título) quanto o painel de tarefas do PJe, que é carregado num quadro de `frontend-pje.app.trf3.jus.br`
(número no cabeçalho da tarefa, “ApCiv 5001289-76.2023.4.03.6006 - [Sessão] Aguardando a sessão”).
"Acompanhar o PJe" desligado congela o processo aberto; a lista no topo reabre qualquer prontuário salvo.

- **Lista de tarefas (0.10).** O processo escolhido na lista do PJe (clique no cartão ou na caixa de seleção) passa a ser o
  do painel, mesmo sem abrir a tarefa; cliques no editor e em campos de texto não contam.
- **Trocar de aba (0.10).** Com "Trocar de aba" ligado, a aba do painel segue a tela do PJe: autos digitais → Triagem (e
  lê o painel esquerdo dos autos); tarefa com o editor da minuta → Comparar (e lê a minuta; a Conformidade analisa a mesma
  leitura). Só troca quando o processo ou a tela mudam.
- **Peças dos autos digitais (0.10).** Na Triagem, "Ler o painel dos autos" lê a cronologia da página dos autos (ID, tipo,
  descrição, data e movimentos de cada documento), separa as peças relevantes (decisões, recursos, MPF, petições, provas),
  confere os IDs registrados na triagem e, em "Preencher o prontuário", completa só os campos vazios do prontuário: decisão
  de origem, recursos e contrarrazões, ID do parecer do MPF e "Outras peças". Código em `autos.js`.
- **Abas já abertas (0.10).** Ao instalar ou atualizar, a extensão põe o leitor nas abas do PJe já abertas (permissão
  `scripting`), sem precisar recarregar a página.

- **Triagem (0.9).** O prontuário de triagem do processo aberto no PJe, o mesmo do Caput · Triagem, lido da ficha única
  (`GET /api/pauta?ficha=<CNJ>`): admissibilidade, MPF e urgência, matéria e gestão, providências (editáveis; grava só o que
  mudou, por `POST /api/pauta?ficha=1`) e o registro da triagem do lote (grupo e modelo da matriz, proposta com o precedente,
  situação atual, caso, peças e teor dos autos com nota e trecho). Etiquetas sugeridas para o PJe, nas regras do Caput, com
  as que o processo já tem; um clique inclui no campo "Etiquetas sugeridas" e "Copiar" leva ao PJe. Botões para comparar o
  editor com a triagem e para transferir o texto do PJe ao Cortex. Código em `triagem.js`.
- **Prontuário completo, no GitHub.** O prontuário de cada processo fica em `acervo/prontuarios/<20 dígitos>.json` e se
  alimenta, nos dois sentidos, da ficha do processo (`acervo/operacional.json`) e do cartão da pauta (`acervo/sessoes/*.json`,
  o prontuário da Ex Officio e da LIA). Ao abrir o processo, o que a equipe registrou entra no prontuário (preenche o vazio;
  substitui o divergente se foi gravado depois do prontuário); cada alteração vai ao GitHub alguns segundos depois, num só
  commit com os campos correspondentes da ficha e do cartão (`POST /api/pauta?prontuario=1`, ver `apoio/ex-officio/api/_prontuario.js`).
  Duas pessoas editando ao mesmo tempo: as versões se juntam campo a campo (vale o que cada uma mudou). Sem login ou sem
  conexão, o prontuário segue neste navegador e sincroniza depois. Correspondências: `MAPA` (ficha) em `gabinete.js` e
  `CART` (cartão) em `sincronia.js`.
- **Ficha do gabinete.** A ficha única do processo da Ex Officio (`padrao/ficha.json` → `acervo/operacional.json`), com o login
  da equipe (cookie `cmt_eq`), gravada por `POST /api/pauta?ficha=1`.
- **Comparar.** O texto do editor da minuta no PJe (ou colado) contra: a triagem do processo (proposta, grupo e modelo da
  matriz e os precedentes citados, abertos pelo Ementário pelo número); a minuta do lote (Cortex); os modelos do banco
  (sugeridos pela semelhança); as minutas-matriz por recurso e resultado; a matriz modular e os acórdãos-modelo do 28,86%;
  os parágrafos-padrão; os precedentes do Ementário (vinculados ao prontuário ou pelo botão “Comparar com o editor”); ou
  texto colado. Parágrafos alinhados por LCS e pareados pela semelhança; palavra a palavra dentro do par. Trechos a preencher
  do modelo (`{{…}}`, `[PREENCHER]`) valem como vagas: o texto do editor que os ocupa aparece em amarelo. Motor em `comparador.js`.
- **Conformidade (ativável).** Confere a minuta do editor com o padrão do gabinete: estrutura das peças (Manual CMT),
  ementa CNJ 154/2024 adaptada (seções, numeração contínua, “saber se”, sem ID, rodapé), resultado coerente entre dispositivo,
  ementa, cabeçalho, acórdão e prontuário, verbo do resultado pela classe, honorários recursais (Tema 1.059/STJ), IDʼs da
  minuta contra as peças do prontuário e do cartão, pendências (`{{ }}`, `[VALIDAR]`), regras de redação do Compendium
  (`apoio/diretrizes.json`), alertas do Manual (`apoio/vade-mecum.json`) e a lista de caça do gabinete. Transcrições ficam
  fora das regras de redação. Com “Conformidade ativa”, relê o editor a cada 4 segundos e refaz a análise quando o texto
  muda; o número de alertas altos e médios aparece na aba. Motor em `conformidade-motor.js` (função pura, com testes).
- **Lote.** A minuta do processo nos lotes do Amicus Curiae · Cortex, com o perfil do processo e a comparação de sempre.
  **Transferir o texto do PJe para o Cortex (0.9):** lê o editor da tarefa de minuta, separa relatório, voto, ementa e
  acórdão pelos títulos e grava como nova versão da minuta do processo no lote (`POST /api/painel?lote=1 {acao:'minuta-versao'}`),
  vigente ou só guardada; as versões anteriores ficam no Cortex. Pede confirmação e confere se o editor é do mesmo processo.
- **Ementário do Compêndio.** Busca nos precedentes curados e na série histórica do Relator (sintaxe do Compêndio).
- **Só leitura no PJe.** O `conteudo-pje.js` lê o número do processo e, a pedido do painel, o texto do editor (parágrafos,
  classe, recuo, negrito e itálico). Não clica, não grava e não envia nada ao tribunal.

## Arquivos

```
manifest.json      MV3: painel lateral, permissões sidePanel e storage, acesso a www.gabinete-cmt.com (dados e API);
                   lê pje2g.trf3.jus.br e frontend-pje.app.trf3.jus.br (painel de tarefas), em todos os quadros
fundo.js           service worker: ícone abre o painel; junta o que cada quadro da aba vê (o mais forte e mais recente)
conteudo-pje.js    lê o número CNJ (título, cabeçalho da tarefa, número único) e o texto do editor da minuta
sincronia.js       prontuário ↔ GitHub (acervo/prontuarios), ficha e cartão da pauta
comparador.js      motor de comparação de textos (também usado nos testes)
fontes.js          materiais do gabinete publicados em /extensao/dados/base.json.gz (scripts/extensao/dados.py)
editor.js          leitura do editor do PJe compartilhada pelas abas Comparar e Conformidade (e leitura automática)
comparar.js        aba Comparar
conformidade-motor.js  regras da conformidade (função pura, com testes)
conformidade.js    aba Conformidade
painel.html/.css   painel (Prontuário, Ementário, Ajuda)
comum.js           site, download com gzip, diálogo de confirmação, número CNJ
prontuario.js      estado e gravação do prontuário, por processo (localStorage da extensão)
ficha.js           rascunho pessoal: ficha completa (análise guiada, julgamento, ciclo da minuta)
sessao.js          login do Ex Officio (/api/login) e chamadas à API do site
gabinete.js        ficha do gabinete (Ex Officio) e correspondência rascunho ↔ ficha
lote.js            aba Lote (Amicus Curiae · Index) e transferência do texto do PJe ao Cortex
triagem.js         aba Triagem (prontuário de triagem da ficha, registro do lote, etiquetas sugeridas)
autos.js           peças dos autos digitais (cronologia do PJe): conferência com a triagem e preenchimento do prontuário
ementario.js       busca no Ementário do Compêndio
pje.js             painel acompanha o processo da aba ativa
icones/            ícones 16, 32, 48 e 128
```

## Dados lidos do site (públicos)

Publicados pelo workflow `.github/workflows/vercel-caput.yml` em `https://www.gabinete-cmt.com/jurisprudencia/`:

| Arquivo | Origem |
| --- | --- |
| `curados.json.gz`, `curados-texto.json.gz` | `scripts/jurisprudencia/gerar_curados.py` (precedentes curados e inteiros teores) |
| `indice.json.gz` | série histórica resumida (`precedentes/jurisprudencia/indice.json.gz`) |
| `busca/indice.json`, `busca/A-AAAA.txt.gz`, `busca/M-AAAA.txt.gz` | `scripts/jurisprudencia/gerar_busca.py` |

## Instalação

O mesmo workflow publica o pacote em `https://www.gabinete-cmt.com/extensao/muta-pje.zip`.

1. Extraia o ZIP numa pasta permanente.
2. `chrome://extensions` › Modo do desenvolvedor › Carregar sem compactação › pasta com o `manifest.json`.
3. Fixe o ícone do Muta e abra-o com os autos na tela.

Para atualizar (desde a 0.19.1): dê dois cliques em `atualizar-muta.cmd`, na pasta da extensão. Ele baixa o ZIP do site
(curl e tar do Windows), copia os arquivos por cima e o `manifest.json` por último. O painel do Muta confere a cada
8 segundos se a versão do manifest em disco mudou e, se mudou, se recarrega sozinho (`chrome.runtime.reload()`):
não é preciso abrir `chrome://extensions`. Quando o site tem versão mais nova (`/extensao/versao.json`, gerado na
publicação), aparece "↑ versão" na faixa do topo. Sem o atalho (até a 0.19.0): extraia o ZIP sobre a mesma pasta
uma última vez e clique em Recarregar no cartão da extensão.
Não remova a extensão para atualizar: isso apaga os prontuários guardados nela.

## Testes

`node --test apoio/ex-officio/tests/extensao-muta.test.js apoio/ex-officio/tests/prontuario-extensao.test.js`
(motor de comparação, conformidade, leitura do cabeçalho da tarefa, pacote de dados e a API do prontuário com o GitHub simulado).

## Pendências

- [VALIDAR] Leitura no PJe2g real depois da 0.8: o painel de tarefas vem de `frontend-pje.app.trf3.jus.br` (conferido em
  19/11/2026) e a tarefa aberta de `pje2g.trf3.jus.br/pje/Processo/movimentar.seam`, num quadro dentro dele. Se o painel
  não reconhecer o processo, ajustar `RE_TAREFA`/`CABECALHOS`; se não ler o editor, ajustar `editores()` (`conteudo-pje.js`).
- [VALIDAR] Classes de estilo do editor do PJe (parágrafo sem recuo, citação): a conformidade usa o recuo e o negrito/itálico
  calculados; se o PJe marcar a citação por classe própria, incluí-la em `cita`.
- [VALIDAR] Política de instalação de extensões nos computadores do TRF-3.
