# Manual Operacional FisioStar: Passo a Passo Clique a Clique (Recepção e Financeiro)

Este tutorial detalha **onde clicar em cada tela, botão e menu** do sistema FisioStar para que os atendimentos sejam registrados corretamente pela **Recepção** e a folha seja conferida e quitada sem erros pelo **Financeiro**.

---

## PARTE 1: GUIA DA RECEPÇÃO (AGENDA E ATENDIMENTOS)

---

### Passo 1: Como criar um novo agendamento com valor correto
1. No menu lateral esquerdo da tela, clique em **Agenda Geral** (ícone de calendário).
2. Clique no botão azul **"+ Novo Agendamento"** no topo superior direito da tela (ou clique duas vezes diretamente no espaço em branco do horário desejado na grade).
3. Na janela que se abrir (*Novo Agendamento*):
   - **Campo "Profissional"**: Clique na caixa de seleção e escolha o nome do fisioterapeuta (ex: *Dr. Pedro Santos*). O sistema carrega automaticamente o valor-hora do profissional.
   - **Campo "Paciente"**: Clique na barra de pesquisa, digite o nome, CPF ou telefone do paciente e clique no paciente correspondente que aparecer na lista suspensa.
   - **Campo "Data" e "Horário"**: Verifique se o dia, início e fim estão corretos.
   - **Campo "Procedimento"**: Clique na caixa e selecione a especialidade atendida (ex: *Fisioterapia*, *Pilates Clínico*, *Avaliação*, *Natação*). **Importante**: é esse campo que define o percentual de comissão do profissional.
   - **Campo de Valor**:
     - *Se o paciente tem plano/pacote ativo*: Não precisa alterar nada, o sistema abate da cota do plano.
     - *Se for atendimento particular / avulso*: Marque a caixa de seleção **"Lançar atendimento no financeiro"** e digite o valor no campo **"Valor (R$)"**.
4. No rodapé direito do modal, clique no botão azul **"Salvar Agendamento"**.

---

### Passo 2: Como dar presença no atendimento (Mudar para "Realizada")
> ⚠️ **Atenção**: O financeiro só calcula comissão e pagamento sobre atendimentos que estão com status **Realizada**. Se o paciente compareceu e o status continuar "Agendada", o valor do profissional ficará zerado no fechamento.

1. No menu lateral esquerdo, clique em **Agenda Geral**.
2. Localize o card do atendimento na grade e clique em cima dele.
3. No modal que abrir:
   - Procure o campo **"Status"** (dropdown).
   - Clique e mude de **"Agendada"** para **"Realizada"** (cor verde).
   - *Se o paciente faltou sem avisar e a clínica for cobrar a sessão*: Deixe o status como **Realizada** ou marque a opção **"Desmarcação em Cima da Hora (Atendimento Cobrado)"**.
   - *Se o paciente desmarcou com antecedência*: Mude o status para **"Cancelada"** ou **"Falta"**.
4. No rodapé direito, clique no botão azul **"Salvar Agendamento"**.

---

### Passo 3: Rotina de Fechamento de Turno da Recepção (Checklist)
1. Às **12:00** (fim do turno da manhã) e às **18:00 / 19:00** (fim do turno da tarde):
2. Abra a **Agenda Geral**.
3. Passe os olhos na coluna do dia de cada profissional:
   - **Nenhum agendamento do dia pode ficar amarelo ("Agendada")**.
   - Se o paciente foi atendido $\rightarrow$ deve estar verde (**Realizada**).
   - Se não compareceu $\rightarrow$ deve estar cinza/vermelho (**Falta** / **Cancelada**).

---

## PARTE 2: GUIA DO FINANCEIRO (FECHAMENTO DA FOLHA)

---

### Passo 1: Acessar a tela de conferência de folha
1. No menu lateral esquerdo, clique em **Financeiro Geral** (ícone de cifrão `$`).
2. No topo da tela:
   - No seletor de unidade, escolha a clínica (ex: *Araranguá*, *Arroio do Silva* ou deixe em *Todas as Unidades (Consolidado)*).
   - No seletor de mês, use os botões **"<"** e **">"** para posicionar no mês que deseja fechar (ex: *Novembro de 2026*).
3. Logo abaixo, clique na primeira sub-aba: **"Conferência de Folha & Sessões"** (botão com ícone de escudo azul).

---

### Passo 2: Entender e alternar a "Base Folha"
No card **"Comparativo: Agenda FisioStar vs Financeiro"**, você verá três botões lado a lado:
- **Botão "Realizadas"**: Clique nele para fazer o fechamento oficial (calcula comissões estritamente sobre quem já foi atendido).
- **Botão "Confirmadas"**: Clique para visualizar sessões confirmadas + realizadas.
- **Botão "Toda a Agenda"**: Clique para ver a **Projeção Futura** (calcula quanto a clínica vai faturar e pagar se todos os horários agendados do mês forem cumpridos).

---

### Passo 3: Localizar o colaborador na tabela
1. Logo acima da tabela, selecione a categoria desejada:
   - Clique em **"Corpo Clínico"** para ver fisioterapeutas e sócios.
   - Clique em **"Recepção & Secretárias"** para ver secretárias e quadro administrativo CLT.
2. Para encontrar rapidamente o profissional:
   - Clique no campo **"Buscar colaborador..."** e digite o nome (ex: *Pedro*).
   - Ou clique no botão **"Com Movimento"** para sumir da tela quem não teve atendimentos no mês.

---

### Passo 4: Conferir a planilha detalhada do fisioterapeuta
1. Na linha do profissional desejado, vá até a última coluna à direita e clique no botão **"Ações"** (com setinha para baixo).
2. No menu suspenso que abrir, clique em **"Conferir Folha (Planilha)"** (ícone de olho azul).
3. Na janela da planilha de auditoria que se abre:
   - No topo, você pode alternar entre três abas:
     - **Aba "Por Clientes"**: Mostra cada paciente atendido, a quantidade de sessões, o plano e a comissão calculada.
     - **Aba "Por Pacotes"**: Mostra pacotes fechados e pagos no mês (PIX, Cartão, Dinheiro).
     - **Aba "Por Sessões"**: Lista todas as sessões uma a uma com data, horário e valor.
   - **Caso de Cobertura entre Colegas**: Se o Dr. Pedro precisou que outro colega (ex: Dr. Gilmar) cobrisse uma sessão dele, localize a linha do atendimento, clique no seletor **"Cobertura"** e marque o fisioterapeuta que cobriu. O sistema já divide os 50% de comissão automaticamente para quem realmente realizou o atendimento.
   - **Conferir Vales**: Veja se há adiantamentos concedidos no mês. O valor aparece em destaque amarelo e é subtraído do total.
4. No canto inferior direito do modal, confira o **Valor Líquido a Pagar** e clique no botão azul **"Aprovar Fechamento"**.
5. O sistema salvará o espelho auditado e fechará o modal. Na tabela principal, o status mudará para o badge azul **"Pendente"**.

---

### Passo 5: Como lançar um vale / adiantamento avulso
Se um colaborador pediu adiantamento ou comprou algo pela clínica:
1. Na aba **Conferência de Folha & Sessões**, clique no botão amarelo **"+ Novo Vale"** (localizado no cabeçalho superior direito).
2. No formulário que abrir:
   - Selecione o **Colaborador**.
   - Digite o **Valor (R$)** (ex: `150,00`).
   - Informe a **Data do Vale**.
   - Selecione a **Forma de Pagamento** (ex: *PIX*, *Dinheiro*).
   - Digite o **Motivo / Descrição** (ex: *Adiantamento quinzenal*, *Farmácia*).
3. Clique em **"Salvar Vale"**. O valor entrará automaticamente como desconto na folha do colaborador no mês correspondente.

---

### Passo 6: Como quitar o pagamento após transferir o dinheiro
1. Após realizar a transferência bancária / PIX para o profissional:
2. Na tabela de folha, localize a linha do profissional.
3. Clique no botão **"Ações"** e selecione a opção **"Quitar Pagamento"** (ou clique diretamente no botão verde **"Quitar"**).
4. No modal de quitação:
   - Selecione a **Forma de Pagamento** (ex: *PIX*, *Transferência Bancária*).
   - Confirme a **Data do Pagamento**.
   - Se desejar, insira o código de autenticação bancária nas **Observações**.
5. Clique no botão verde **"Confirmar Quitação"**.
6. O status mudará imediatamente para o badge verde **"Quitado"**.

---

### Passo 7: Como emitir o comprovante / extrato (WhatsApp e Impressão)
1. Na linha do profissional, clique no botão **"Ações"**.
2. Clique em **"Exportar Extrato"** (ícone de download).
3. Na janela de exportação:
   - **Para imprimir**: Clique no botão cinza **"Imprimir Relatório"** (já sai formatado para papel A4 em folha timbrada).
   - **Para enviar no WhatsApp do profissional**: Clique no botão verde **"Enviar via WhatsApp"**. O sistema abre o WhatsApp Web com a mensagem detalhada já digitada contendo:
     - Total de atendimentos realizados.
     - Valor bruto faturado.
     - Salário fixo / Pró-labore (se houver).
     - Comissões produzidas.
     - Detalhamento de vales descontados.
     - Valor líquido final transferido.
