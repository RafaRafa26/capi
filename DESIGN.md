# Capi — Design System

Fonte única de verdade para a interface do app (as rotas em `src/app/o/[orgId]/(app)`).
A landing page (`.landing`) tem identidade própria e fica fora deste documento.

Os valores vivem em código, não aqui: **`src/app/globals.css`** guarda os tokens e
**`src/components/ui/*`**, `page.tsx` e `empty-state.tsx` guardam os componentes.
Este arquivo explica como usá-los. Se um valor daqui divergir do CSS, vale o CSS.

## Princípios

O Capi é ferramenta de trabalho diário (modo *Operate*): o usuário está no meio de
uma tarefa financeira e precisa ler valores, achar um lançamento e agir.

1. **Dado antes de decoração.** Valor, vencimento e situação vêm primeiro. Sem
   cards decorativos, gradientes ou ilustrações em telas de trabalho.
2. **Um jeito para cada problema.** Toda listagem usa `Table`, toda página usa
   `Page`, todo vazio usa `EmptyState`. Antes de criar um padrão, procure o que já existe.
3. **Cor com significado.** Roxo marca ação e seleção. Verde, vermelho e âmbar
   marcam dinheiro que entrou, que atrasou e que pede atenção. Fora disso, neutro.
   Valor zerado não ganha cor: "R$ 0,00" em vermelho é um alarme falso.
4. **Nada depende só da cor.** Toda cor semântica vem com texto ("Vencida",
   "Vence hoje") ou ícone com rótulo.
5. **Denso, mas respirando.** Tabelas compactas (13px, linhas de 40px ou mais),
   com espaço maior entre seções do que dentro delas.

## Tokens

### Cor

| Token | Uso | Claro | Escuro |
|---|---|---|---|
| `primary` | Botão principal, item ativo, foco | roxo `#7818e0` | igual (texto branco por cima) |
| `link` | Link e ação só de texto | roxo | lilás `#9e69fa` (o roxo fica ~3:1 no fundo escuro) |
| `positive` | Recebido, entrada | verde escuro `#007a4a` | verde da marca `#00ff9d` |
| `negative` | Vencido, saída, erro | vermelho `#dc2626` | vermelho claro |
| `warning` | Vence hoje, pendência | âmbar `#b45309` | âmbar claro |
| `info` | Conciliado, informação | roxo | lilás |
| `muted` / `muted-foreground` | Faixas de resumo / texto secundário | `0.97` / `0.52` (OKLCH L) | `0.269` / `0.708` |
| `border`, `input`, `ring` | Bordas, campos, anel de foco | | |

- Texto com roxo: use `text-link`, nunca `text-primary`. Assim o escuro continua legível.
- Marcadores e categorias usam a roda de matizes em `--marker-*` e `--category-*`.
  Só servem para distinguir itens e não carregam significado.
- `muted-foreground` foi escurecido de 0.556 para 0.52 porque o texto secundário
  também aparece sobre `bg-muted`, onde 0.556 dava 4,4:1 (abaixo do AA).

### Tipografia

Uma família só, **Manrope**, para tudo. **Geist Mono** só para código e atalhos (`kbd`).
Escala base da Atlassian (corpo 14/20, pequeno 12/16):

| Classe | Tamanho / altura de linha | Uso |
|---|---|---|
| `text-metric` | 28 / 32, tracking -0.015em | Número principal de KPI (saldo, totais de repasse) |
| `text-lg` | 18 / 28 | Título da página no cabeçalho, valores dos cards de resumo |
| `text-base` | 16 / 24 | Títulos de card e diálogo |
| `text-sm` | 14 / 20 | Corpo, botões, campos |
| `text-data` | 13 / 20 | Linhas de tabela e listas densas |
| `text-xs` | 12 / 16 | Cabeçalho de tabela, rótulos, texto auxiliar |
| `text-caption` | 11 / 16 | Tags, marcadores e microrrótulos |

- Pesos: 400 (texto), 500 (rótulos, nomes), 600 (títulos, valores). 700/800 só na landing.
- Valores monetários e datas usam algarismos tabulares. Dentro de `<table>` isso
  já é global; fora dela, use `tabular-nums`.
- Não use tamanhos arbitrários (`text-[13px]`). Se faltar um degrau, crie o token.

### Espaçamento

A escala de 4px do Tailwind, que corresponde à da Atlassian (base 8px, meios-passos de 4).

- **Dentro de um controle ou grupo:** 4–8px (`gap-1`, `gap-2`).
- **Entre controles de uma toolbar:** 8px (`gap-2`).
- **Entre blocos de uma página:** 20px (`gap-5`, padrão do `Page`).
- **Entre seções:** 32px (`gap-8`, por exemplo em Marcadores e Membros).
- **Margem lateral da página:** 16px no celular e 24px a partir de `sm`.

### Forma e profundidade

- Raio base `--radius` 10px. Campos e botões `rounded-lg`, cards e tabelas `rounded-xl`, tags `rounded-full`.
- Bordas definem as superfícies. Sombra só no item selecionado de um grupo
  segmentado (`shadow-sm`) e em sobreposições (popover, menu, diálogo).
- Ícones: **lucide**, traço padrão. Tamanho 16px em botões, 14px (`size-3.5`) em
  linhas de tabela. Nunca use emoji ou glifos (✓, ‹) no lugar de ícone.

### Layout

- `--container-page` 1280px (`max-w-page`) é a largura de conteúdo de todas as páginas.
- `--app-header-height` 56px é a altura do cabeçalho fixo. Elementos fixos abaixo
  dele usam `top-(--app-header-height)`.
- Exceção: **Contas e Extratos** é um *workspace* mestre-detalhe que ocupa a
  largura toda (lista de contas à esquerda, extrato à direita). No celular, a
  lista fica acima do extrato.

## Componentes de página

### `Page` (`src/components/page.tsx`)
Container de toda página do app, com largura, margens e ritmo vertical padronizados.

### `PageToolbar`
Linha acima de uma listagem, nesta ordem:
1. Ação de criar da página (`Novo contato`, botão primário, tamanho padrão). Ela
   fica à esquerda para não empilhar com o botão global **Registrar** do cabeçalho.
2. Busca (`type="search"`, com `aria-label`) e filtros.
3. Ações secundárias (Exportar), empurradas para a direita com `ml-auto`.

No celular, busca e select ocupam a largura toda (`w-full sm:w-64`).

### `PageSection`
Seção titulada (`h2`, 14px semibold) com descrição e ação opcionais.

### Cabeçalho do app
Título da página (`h1`) à esquerda, com truncamento. À direita, ações globais
(ocultar valores e Registrar). No celular, Registrar vira só o ícone "+".

## Componentes de dados

### `Table` (`src/components/ui/table.tsx`)
- Cabeçalho de 40px (Carbon "md"), rótulo 12px `muted-foreground`, corpo `text-data`.
- Hover em todas as linhas, inclusive as não clicáveis, para o olho seguir a linha.
- **Celular:** a tabela rola na horizontal. Passe uma largura mínima
  (`className="min-w-180"`) e nunca esmague colunas.
- Números alinhados à direita (`text-right`). Ações de linha na última coluna,
  com botões `icon-sm` (28px) em `text-muted-foreground`.
- **Linha clicável:** o `<tr>` recebe `onClick` para o mouse, e o título da
  linha é um `<button>` que leva à mesma ação pelo teclado. Nunca use
  `role="button"` no `<tr>`, porque isso apaga a semântica de tabela para leitores de tela.
- **Ordenação:** o `<th>` recebe `aria-sort`. Só a coluna ordenada mostra a seta;
  as outras mostram a seta no hover e no foco.
- **Paginação:** sempre abaixo da tabela, dentro de `<nav aria-label="Paginação">`.
  Página atual com `aria-current="page"`, botões com ícone de chevron.

### `EmptyState` (`src/components/empty-state.tsx`)
Substitui a tabela inteira (sem cabeçalho nem rodapé) quando não há nada a mostrar.
- **Primeiro uso:** título ("Nenhum contato cadastrado ainda") e o próximo passo
  ("Cadastre o primeiro pelo botão Novo contato").
- **Sem resultado:** título ("Nenhum lançamento com esses filtros"), o que ajustar
  e a ação **Limpar filtros**.
- Nunca deixe o usuário num beco sem saída.

### Resumos e KPIs
- Faixa segmentada (Contas a receber/pagar): os botões filtram a tabela e usam
  `aria-pressed`. A célula ativa fica `bg-card` com `ring` e `shadow-sm`.
- Cards de KPI: rótulo `text-sm muted`, valor `text-metric`, explicação `text-xs muted`.

## Estados e interação

- **Foco:** todo elemento focável mostra anel visível. Componentes do `ui/`
  desenham `ring-3 ring-ring/50`; o resto herda o *fallback* global
  `:focus-visible` (contorno de 2px na cor `ring`).
- **Desabilitado:** `opacity-50`, sem ponteiro. Explique o motivo perto do
  controle sempre que não for óbvio.
- **Carregando:** use *skeletons* com o mesmo layout da página
  (`src/components/page-skeletons.tsx`), nunca um spinner no meio do conteúdo.
  Botão em ação troca o rótulo ("Excluindo...") e fica desabilitado.
- **Movimento:** 150–200ms, só para mudança de estado. Nada de coreografia na carga da página.

### Feedback (segundo o Fluent 2)
- **Toast** (`sonner`): confirmação de algo que acabou de acontecer, ou status
  vindo de outro lugar. Uma ou duas frases curtas, sem "com sucesso".
- **Mensagem inline**: erro que precisa ser resolvido antes de continuar. Fica
  junto do campo ou no topo do formulário, em `text-destructive`.
- **Diálogo de confirmação**: obrigatório antes de qualquer ação destrutiva
  (excluir, estornar, desconciliar). O texto diz o que acontece com os dados
  ("Os lançamentos ficarão sem marcador") e o botão repete o verbo ("Excluir").

## Acessibilidade (WCAG 2.1 AA)

- Contraste mínimo de 4,5:1 para texto e 3:1 para texto grande e ícones de estado.
  Confira nos dois temas.
- Todo campo tem rótulo: visível ou `aria-label`. Placeholder não conta como rótulo.
- Botões só com ícone sempre têm `aria-label`.
- `color-scheme` acompanha o tema, para barras de rolagem e controles nativos (datas) seguirem o escuro.
- Alvos de toque têm 24px no mínimo (botões `icon-sm` ou maiores em listas).

## Referências consultadas

- IBM Carbon: tabela de dados (alturas de linha, toolbar, ordenação, paginação)
  e o padrão de estados vazios.
- Atlassian: espaçamento (base 8px) e tipografia (corpo 14/20, pequeno 12/16, métrica 28/32).
- GitHub Primer: anatomia do PageHeader (título, descrição, ações).
- Microsoft Fluent 2: MessageBar (inline × toast × diálogo, `aria-live`).
