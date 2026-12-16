# ESPECIFICAÇÃO — App de pesagem com balança e identificação do trabalhador

> Ficheiro de contexto. Qualquer assistente de IA (Claude, Replit, etc.) deve **ler este ficheiro por inteiro antes de escrever ou alterar código** e manter-se dentro do que aqui está decidido. Quando algo aqui estiver marcado **[CONFIRMAR]**, não assumir: perguntar ou testar com o hardware real.

Última atualização: 16/12/2026

---

## 1. Objetivo

Registar pesagens de fruta (mirtilo) na colheita, associando automaticamente **trabalhador + peso**, com o mínimo de passos manuais:

1. A caixa com o cartão do trabalhador é colocada na balança.
2. O operador aproxima o telemóvel do cartão (NFC).
3. A app reconhece o trabalhador e **congela o peso estável** da balança.
4. O trabalhador classifica a qualidade e confirma. O registo é enviado.

## 2. Quem usa e como trabalhamos

- O responsável do projeto **não tem competências de programação**. Prioridades: **intuitivo, fácil, redundante e estável**. Ser gratuito não é prioridade.
- Instruções para o assistente de IA:
  - Trabalhar em **passos pequenos**, um de cada vez, e explicar o que muda em linguagem simples.
  - Dar sempre os comandos exatos a copiar e colar.
  - Sugerir um **commit no GitHub** a cada passo que funcione.
  - Nunca substituir o sistema atual sem um piloto bem-sucedido.
  - Quando houver dúvida sobre hardware, pedir um teste real em vez de adivinhar.

## 3. Estado atual (a não partir)

- App web de registo de colheita: **React/Vite** (frontend), **Express/Node.js** (backend), **Supabase** (base de dados).
- Alojamento: Vercel (frontend) e Render (backend).
- Funcionalidades existentes: controlo de acessos por códigos fixos, edição e eliminação de registos de pesagem e presença, exportação de crachás com QR code, relatórios de ranking por período, vários turnos por dia, compatibilidade com leitor de códigos (Inateck BCST-35, que funciona como teclado).
- Fluxo atual: **Windows + cabo + QR code**. Funciona e é o **plano de reserva**.
- Problema conhecido por resolver: o registo de pesagem da tarde falha para trabalhadores com vários turnos.

## 4. Hardware

### Balança
- **Baxtran FFN**, código 260304, saída RS232 (DB9).
- Ligação ao telemóvel: cabo **USB-C → RS232 (DB9 macho)** da DST. Chip do cabo: **[CONFIRMAR]** (FTDI, Prolific ou CH340).
- Parâmetros série: 8 bits de dados, 1 stop bit, sem paridade. Baud rate: o manual indica opções 1200, 2400 e 4800 **[CONFIRMAR no equipamento]**.

### Configuração da balança (menus UF)
- **UF-6 (saída RS232):** 232 0 desativada; 232 1 estável Formato 1; 232 2 stream Formato 1; 232 3 manual Formato 1; 232 4 estável Formato 2; 232 5 stream Formato 2.
- **Usar em teste: 232 5 (stream, Formato 2)**, porque o manual documenta que o Formato 2 distingue peso **estável/instável** e **bruto/líquido**. Como o Formato 1 indica estabilidade **[CONFIRMAR]**.
- **UF-7:** baud rate. **UF-9:** velocidade do stream (modos normal, rápido, lento). Começar por normal.
- **Antes de escrever o parser:** capturar os bytes reais que a balança envia (com uma app de terminal série) e guardar exemplos no repositório. O Formato 2 usa frames ASCII de tamanho fixo (12, 13 ou 15 bytes conforme a unidade) terminados em CR LF **[CONFIRMAR com os bytes reais]**.

### Telemóveis de teste
- OPPO Reno4 Z 5G (USB-C com OTG). NFC: **[CONFIRMAR]**.
- Moto G73 5G também considerado (USB-C com OTG).
- Uma app web em Chrome no Android **não consegue** ler porta série por cabo USB nestes aparelhos (isso só chega com o Android 17). Por Bluetooth já funciona no Chrome.

### Cartões
- Cartões ou pulseiras **NTAG213 ou NTAG215**, em PVC. Evitar MIFARE Classic.
- Imprimir no mesmo cartão o **QR code e o chip NFC**, para haver fallback.

## 5. Arquitetura decidida

- **Uma única base de código React**, empacotada como app Android com **Capacitor**, com plugins nativos para USB-serial, Bluetooth e NFC.
- O **modo de procura de NFC fica no Capacitor** (mais robusto do que Web NFC, que só funciona no Chrome Android, exige um toque inicial para começar a ler e o ecrã ligado).
- O código fica separado em duas camadas, para trocar hardware sem mexer no resto:
  - `ScaleReader`: adaptadores para Web Serial (PC e Bluetooth), USB nativo (Android) e Bluetooth nativo, mais o **peso manual**.
  - `WorkerIdentifier`: adaptadores para NFC, QR com câmara, leitor tipo teclado (Inateck) e **número digitado**.
- **Online primeiro** (Supabase), com **reenvio automático**: se a rede cair, guardar localmente a pesagem e enviar quando voltar.
- Substituir os códigos de acesso fixos por **autenticação real** (por exemplo Supabase Auth) antes de abrir a vários operadores.

## 6. Redundância (obrigatória)

| Função | Principal | Alternativas |
|---|---|---|
| Peso | Cabo USB | Bluetooth, depois peso manual |
| Trabalhador | NFC | QR com câmara, leitor de teclado, número digitado |
| Ligação | Online | Reenvio automático |

- O operador escolhe o modo no ecrã de **configuração do posto**, sem mexer em código.
- Ecrã de **diagnóstico**: mostra os bytes recebidos da balança, o estado de cada ligação (balança, NFC, rede) e o último peso lido.

## 7. Regras da pesagem

- O peso só é aceite se a balança o indicar como **estável** e estiver acima de um **mínimo configurável**.
- Se o cartão for lido antes de o peso estabilizar: esperar alguns segundos ou avisar o operador.
- **Congelar** o peso no momento da leitura do cartão e mostrá-lo no ecrã com o nome do trabalhador.
- Evitar duplicados: exigir que a balança volte **perto de zero** antes de aceitar nova leitura, e ignorar o mesmo cartão durante alguns segundos.
- Classificação de qualidade com **botões grandes e coloridos**, e **um único botão de confirmar**.
- Por decidir: quem toca no ecrã (operador ou trabalhador). Pode obrigar a um tablet no posto.

## 8. Fases (cada uma só avança depois de testada com hardware real)

1. **Preparação:** capturar os bytes reais da balança e testar se os cartões NTAG são lidos com a caixa em cima da balança. Confirmar o chip do cabo e se o telemóvel tem NFC.
2. **Capacitor:** empacotar a app atual e instalá-la no telemóvel, mantendo QR e leitor. Nada pode deixar de funcionar.
3. **Balança:** cabo USB, depois Bluetooth, mais ecrã de diagnóstico e peso manual.
4. **NFC com modo de procura:** piloto num posto, com 20 a 30 trabalhadores, **em paralelo** com o sistema atual.
5. **Classificação, confirmação e autenticação:** abrir a vários operadores.

**Critério para avançar:** a fase anterior funciona no campo com o hardware real, sem perder registos.

## 9. Riscos e pontos em aberto

- Interferência da plataforma metálica da balança na leitura NFC: testar com o cartão dentro da caixa.
- O cabo USB prende o telemóvel à balança: o Bluetooth dá mais liberdade.
- O identificador NFC pode ser copiado (o QR também): manter auditoria por supervisor.
- Os serviços gratuitos de backend podem adormecer quando parados: avaliar planos pagos no Render e no Supabase.
- Rever a parte nativa (USB, Bluetooth, NFC) com um programador Android freelancer, por poucas horas, como segunda camada de segurança.
