# FrameRoam Focus (versão modificada)

Extensão para o Google Chrome que leva vídeos e imagens da web para uma janela própria, de preferência no
segundo monitor.

> Esta é uma versão modificada e **não oficial** da extensão [FrameRoam Focus](https://frameroam.workningen.com)
> 2.0.0. Ela não é publicada nem mantida pelos autores da extensão original. Veja [Créditos](#créditos).

![À esquerda, a janela de controle mostra a segunda tela em escala, com a foto de uma água-viva ampliada e a parte que ficou de fora em transparência. À direita, a mesma foto em tela cheia no segundo monitor.](docs/screenshots/viewer.jpg)

*À esquerda, a janela de controle no monitor principal. À direita, o que aparece no segundo monitor.*

## O que ela faz

- **Vídeos em janela própria.** Abre o vídeo da aba numa janela à parte, com rotação, zoom, tela cheia,
  volume, velocidade e avanço pelo teclado. Você escolhe o monitor, a posição e o tamanho da janela.
- **Imagens no segundo monitor.** Clique com o botão direito numa imagem de qualquer site. A imagem abre em
  tela cheia no outro monitor. No monitor principal fica uma janela de controle que mostra a segunda tela
  em escala, com a imagem dentro, para dar zoom e mover a imagem.
- **Galeria de imagens.** Guarda imagens do computador e da web, com filtro por data. Qualquer uma delas vai
  para o segundo monitor com um clique.
- **Plano de fundo.** Escolha a cor, o degradê ou a foto que aparece em volta da imagem na segunda tela.

## Instalação

A extensão não está na Chrome Web Store. Para instalar a partir deste repositório:

1. Baixe o código: `git clone https://github.com/Deivison07/FrameRoamFocusMod.git`. Outra opção é usar
   **Code › Download ZIP** no GitHub e descompactar.
2. No Chrome, abra `chrome://extensions`.
3. Ative o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e selecione a pasta do projeto, a que contém o `manifest.json`.
5. Fixe o ícone do FrameRoam Focus na barra de ferramentas para ter acesso rápido.

Requer o Chrome 102 ou mais recente. Para atualizar, baixe a versão nova e clique em ↻ no cartão da
extensão em `chrome://extensions`.

## Como usar

### Vídeos

1. Abra uma página com um vídeo e clique no ícone da extensão.

   <img src="docs/screenshots/popup.png" width="350" alt="Popup da extensão com o aviso Vídeo em reprodução encontrado e os botões Abrir player e Fechar player.">

2. Clique em **Abrir player**. O vídeo abre numa janela própria, no monitor definido nas configurações.
   Para fechar, use **Fechar player**.

![Player em janela própria mostrando um vídeo de Yosemite, com os controles de rotação, zoom, tamanho da janela e tela cheia no alto, e a barra de reprodução e o volume embaixo.](docs/screenshots/player.jpg)

No YouTube há também um botão de segunda tela na barra do próprio player. Ele pode ser desligado nas
configurações.

Situações especiais:

- **O Chrome pede um clique na página:** aparece um botão azul **Abrir player** no topo da página. Clique
  nele uma vez.
- **Vídeo protegido, que não pode ser copiado para outra janela:** ele abre no Picture-in-Picture do
  Chrome.

### Imagens no segundo monitor

1. Clique com o botão direito numa imagem e escolha **FrameRoam Focus › Enviar para o segundo monitor**.
2. A imagem abre em tela cheia no outro monitor. A janela de controle abre no monitor do navegador.
3. Na janela de controle:
   - role a roda do mouse para dar zoom; o ponto sob o cursor fica parado;
   - arraste para mover a imagem;
   - dê um clique duplo para ajustar a imagem à tela.

   A parte da imagem que ficou fora da tela aparece em transparência.

Fechar qualquer uma das duas janelas fecha a outra.

Se houver um só monitor, ou se a opção **Mesmo monitor do navegador** estiver escolhida, as duas janelas
abrem lado a lado, sem tela cheia.

Alguns sites bloqueiam o uso das suas imagens fora da própria página. Nesses casos a extensão tenta ler a
imagem pela página. Se não conseguir, avisa que a imagem não pôde ser carregada.

### Galeria de imagens

Abra a galeria pelo botão de imagem no popup da extensão. Para adicionar imagens:

- **Do computador:** use **Adicionar do computador**, arraste os arquivos para a página ou cole com
  <kbd>Ctrl</kbd>+<kbd>V</kbd>.
- **Da web:** clique com o botão direito numa imagem e escolha
  **FrameRoam Focus › Adicionar à galeria de imagens**.

A galeria guarda uma cópia da imagem. Quando o site não permite cópia, guarda só o endereço, e a imagem
recebe o selo **Só o link**. Essa imagem deixa de aparecer se o site a remover.

As imagens são agrupadas pelo dia em que foram adicionadas. Para filtrar, use **Adicionadas em**: Hoje,
Ontem, Últimos 7 dias, Últimos 30 dias ou Datas personalizadas (De / Até).

![Galeria de imagens filtrada pelos últimos 7 dias, com as fotos agrupadas em Hoje e Ontem. Cada cartão mostra o nome, a hora, a origem (Computador ou o site), o tamanho e o botão Segundo monitor; uma das fotos tem o selo Só o link.](docs/screenshots/gallery.jpg)

Para mostrar uma imagem no segundo monitor, clique na miniatura ou em **Segundo monitor**. Ao excluir uma
imagem, aparece a opção **Desfazer** por alguns segundos.

### Plano de fundo

Na janela de controle, clique em **Plano de fundo** ou aperte <kbd>B</kbd>. As opções são:

- 8 cores;
- 3 degradês;
- a própria imagem, desfocada;
- 8 fotos de paisagens;
- outra cor qualquer, no seletor de cor.

A escolha aparece na hora na segunda tela e fica salva para as próximas imagens.

![Painel de plano de fundo aberto na janela de controle, com a opção A própria imagem, desfocada escolhida. No segundo monitor, uma foto vertical da Ponte de Manhattan aparece sobre uma versão desfocada dela mesma.](docs/screenshots/background.jpg)

### Configurações

Para abrir as configurações, use o botão de ajustes no popup, ou clique com o botão direito no ícone da
extensão e escolha **Opções**.

| Opção | Vale para |
| --- | --- |
| **Monitor:** outro monitor (automático), mesmo monitor do navegador ou um monitor específico | vídeos e imagens |
| Posição na tela, largura e altura, e lembrar onde a janela ficou por último | vídeos |
| Abrir em tela cheia no monitor escolhido | vídeos; no outro monitor as imagens sempre abrem em tela cheia |
| Fechar o player quando o vídeo terminar (anúncios do YouTube são ignorados) | vídeos |
| Ao trocar de vídeo, reabrir o player com o vídeo que está tocando | vídeos |
| Mostrar o botão de segunda tela na barra do player do YouTube | vídeos |

<img src="docs/screenshots/options.jpg" width="520" alt="Página de configurações com o mapa dos dois monitores, o campo Monitor e a nota de que ele também vale para as imagens, a posição na tela, a largura e a altura, e as opções de comportamento.">

## Atalhos de teclado

### Player de vídeo

| Tecla | Ação |
| --- | --- |
| <kbd>Espaço</kbd> ou clique no vídeo | Reproduzir ou pausar |
| <kbd>←</kbd> <kbd>→</kbd> | Voltar ou avançar 5 s |
| <kbd>Ctrl</kbd> + <kbd>←</kbd> <kbd>→</kbd> | Voltar ou avançar 10 s |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> | Voltar ou avançar 30 s |
| <kbd>↑</kbd> <kbd>↓</kbd> | Volume |
| <kbd>M</kbd> | Ativar ou desativar o som |
| <kbd>Shift</kbd> + <kbd>,</kbd> / <kbd>Shift</kbd> + <kbd>.</kbd> | Diminuir ou aumentar a velocidade em 0,25× |
| <kbd>Shift</kbd> + <kbd>0</kbd> | Voltar à velocidade normal |
| <kbd>R</kbd> | Girar 90° |
| <kbd>+</kbd> <kbd>-</kbd> | Zoom |
| <kbd>0</kbd> | Redefinir rotação e zoom |
| <kbd>F</kbd> ou clique duplo | Tela cheia |
| <kbd>Esc</kbd> | Sair da tela cheia |

### Visualizador de imagens (janela de controle)

| Tecla | Ação |
| --- | --- |
| Roda do mouse | Zoom em volta do cursor |
| Arrastar | Mover a imagem |
| <kbd>+</kbd> <kbd>-</kbd> | Zoom |
| <kbd>0</kbd> ou clique duplo | Ajustar à tela |
| <kbd>1</kbd> | Tamanho real |
| <kbd>R</kbd> | Girar 90° |
| Setas | Mover 20 px |
| <kbd>Shift</kbd> + setas | Mover 100 px |
| <kbd>B</kbd> | Abrir ou fechar o painel de plano de fundo |
| <kbd>F</kbd> | Ligar ou desligar a tela cheia da janela da imagem |
| <kbd>Esc</kbd> | Fechar o painel; se ele já estiver fechado, fechar o visualizador |

Na própria segunda tela, <kbd>F</kbd> liga e desliga a tela cheia e <kbd>Esc</kbd> sai dela.

## Permissões

| Permissão | Para quê |
| --- | --- |
| `activeTab` e `scripting` | Encontrar o vídeo da aba atual e ler uma imagem pela página quando o site bloqueia a cópia. Só valem na aba em que você clicou na extensão ou no menu. |
| `contextMenus` | Mostrar o menu do botão direito nas imagens. |
| `storage` | Salvar as configurações, a última posição do player e o plano de fundo escolhido. |
| `system.display` | Saber quais monitores existem e o tamanho de cada um. |
| `unlimitedStorage` | Deixar a galeria guardar muitas imagens. |
| Acesso a `www.youtube.com` | Mostrar o botão de segunda tela no player do YouTube e recolocá-lo nas abas do YouTube que já estavam abertas quando a extensão é atualizada. |

## Privacidade

- **Os dados ficam no seu computador.** As configurações ficam no armazenamento do Chrome e a galeria fica
  num banco de dados local da extensão (IndexedDB).
- **Não há envio para servidores.** A extensão não envia nada a servidores próprios nem a terceiros.
- **Imagens da web são baixadas do site de origem.** Ao adicionar uma imagem da web à galeria, a extensão a
  baixa do site que a hospeda, como o navegador faz ao exibi-la.
- **As fotos de plano de fundo vêm junto com a extensão.** Escolher uma delas não acessa a internet.

## Idiomas

Estes textos estão em 18 idiomas:

- o menu do botão direito;
- os textos que já existiam na extensão original, como o player de vídeo e a maior parte do popup.

Os textos novos estão em português e inglês: configurações, visualizador de imagens, galeria e os botões
novos do popup. Nos outros idiomas, eles aparecem em inglês.

## Estrutura do projeto

| Arquivo | Função |
| --- | --- |
| `manifest.json` | Declaração da extensão (Manifest V3) |
| `background.js` | Service worker: posicionamento das janelas, menu de contexto e abertura do visualizador de imagens |
| `popup.*` | Popup do ícone da extensão |
| `player.js` | Player de vídeo, injetado na página do vídeo |
| `youtube.js` | Botão de segunda tela no player do YouTube |
| `options.*` | Página de configurações |
| `image-control.*` | Janela de controle das imagens, com a segunda tela em escala |
| `image-display.*` | Janela da imagem na segunda tela |
| `gallery.*` | Galeria de imagens |
| `shared/` | Código comum: configurações, busca de vídeo, leitura de imagens, armazenamento da galeria e planos de fundo |
| `backgrounds/` | Fotos de plano de fundo e miniaturas |
| `_locales/` | Traduções |

O projeto não tem etapa de build: os arquivos são carregados no Chrome como estão.

## Créditos

- **Extensão original:** [FrameRoam Focus](https://frameroam.workningen.com) 2.0.0. O player de vídeo e a
  interface base vêm dela. Os direitos sobre a extensão original são dos seus autores.
- **Fotos de plano de fundo:** [Unsplash](https://unsplash.com), sob a
  [Licença Unsplash](https://unsplash.com/license). Os fotógrafos estão listados em
  [backgrounds/CREDITS.md](backgrounds/CREDITS.md).
- **Fotos das capturas de tela:** também do Unsplash. Os créditos estão em
  [docs/screenshots/CREDITS.md](docs/screenshots/CREDITS.md).
