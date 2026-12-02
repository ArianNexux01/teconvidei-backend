# Modelos de convite

Cada modelo é um par de ficheiros nesta pasta:

- `<nome>.html`: o convite, uma página A4 em vertical.
- `<nome>.meta.json`: como o modelo aparece na escolha (nome, descrição, categoria, cores, etiquetas).

O `<nome>` só pode ter letras minúsculas, números e hífens (por exemplo `art-deco`). Os modelos são
carregados para a base de dados com `npm run prisma:seed:templates`, que lê todos os `*.meta.json`.

## Ficheiro meta

```json
{
  "displayName": "Art Déco",
  "description": "Geometria dourada sobre azul-marinho, ao estilo dos anos 20",
  "category": "classic",
  "colors": ["#0f1b3d", "#c9a24b", "#f4ecd8"],
  "tags": ["Luxo", "Geométrico", "Formal"]
}
```

`colors` tem sempre três cores (fundo, destaque, texto ou segundo destaque) e serve de amostra na
escolha. As categorias usadas são: `romantic`, `rustic`, `classic`, `modern`, `botanical`, `minimalist`,
`vintage`, `boho`, `tropical`, `african`, `elegant`.

## Regras do HTML

1. **Uma só página A4.** `@page { size: A4; margin: 0 }`, `body` com `width: 210mm; height: 297mm;
   overflow: hidden; margin: 0`. Todo o conteúdo, incluindo o QR Code, tem de caber dentro da página.
   Se passar, o PDF sai com duas páginas ou o QR fica cortado.
2. **Sem JavaScript** e **sem imagens externas.** Ornamentos com CSS, SVG inline ou `data:` URIs.
   Tipos de letra só por Google Fonts (`<link>`), no máximo dois por modelo, sempre com alternativa
   genérica na pilha (`'Playfair Display', Georgia, serif`).
3. **PDF leve e rápido:** cada PDF tem de ter menos de 1,5 MB e gerar-se em menos de 6 segundos
   (a ferramenta de pré-visualização avisa). Evite filtros SVG pesados (`feTurbulence`,
   `feGaussianBlur` grandes, `feDisplacementMap`) e sombras desfocadas enormes: o Chromium rasteriza-os
   ao tamanho total e o PDF sai com dezenas de MB, que muitos servidores de email recusam. Para
   texturas (papel, mármore, aguarela), crie a imagem uma vez e embuta-a como JPEG em `data:` URI
   (cerca de 1240x1754 px, qualidade 70 a 80). O texto e o QR Code ficam sempre como HTML.
4. **Cores de fundo têm de imprimir:** `-webkit-print-color-adjust: exact; print-color-adjust: exact`.
5. **Português de Portugal e de Angola**, sem emojis: "Cerimónia", "Receção", "Traje",
   "Confirme a sua presença". Textos curtos.
6. **Tem de resistir a dados longos.** Nomes de 50 caracteres, locais de 70, mensagem de 300. Use
   `overflow-wrap: anywhere`, tamanhos em `clamp()` ou reduza com classes, e teste a variante `long`.
7. **Campos opcionais:** `ceremonyAddress`, `receptionAddress`, `dressCode`, `customMessage` e os
   nomes dos pais podem estar vazios. Embrulhe cada um (com a respetiva etiqueta) em
   `{{#if nome}}...{{/if}}` para não ficarem etiquetas sozinhas. Não há aninhamento de `{{#if}}`.
   O bloco dos pais deve ter a classe `parents` (fica escondido quando não há nomes).

## Conteúdo obrigatório

- Os dois nomes do casal e a data (`dayOfWeek`, `dayNumber`, `monthName`, `year`).
- Cerimónia e receção: hora e local. Morada quando existir.
- Vestuário/traje (quando existir) e mensagem (quando existir).
- `Para: {{guestName}}`, o nome de quem recebe o convite.
- **O QR Code:** `<img src="{{qrcodeDataUrl}}" alt="QR Code do convite">`, com pelo menos 28 mm de
  lado, fundo claro à volta (zona de silêncio) e a frase "Apresente este QR Code à entrada".
- **Código do convite** (recomendado): `{{#if inviteCode}}Código do convite {{inviteCode}}{{/if}}` junto ao QR Code. Quem não conseguir mostrar o QR diz este código ao protocolo.
- Ligação para responder: `<a href="{{rsvpUrl}}">Confirmar presença</a>`.

## Variáveis

`guestName`, `coupleName1`, `coupleName2`, `initials`, `dayOfWeek`, `dayNumber`, `monthName`,
`monthYear`, `year`, `ceremonyTime`, `ceremonyVenue`, `ceremonyAddress`, `ceremonyGoogleMapsLink`,
`receptionTime`, `receptionVenue`, `receptionAddress`, `receptionGoogleMapsLink`, `customMessage`,
`dressCode`, `qrcodeDataUrl`, `rsvpUrl`, `inviteCode`, `parent1Name1`, `parent1Name2`, `parent2Name1`,
`parent2Name2`, `nameLength` e `textLength`. Os valores já vêm escapados: escreva `{{coupleName1}}` diretamente no HTML.

## Ajustar tamanhos ao conteúdo

`nameLength` vale `short` (nomes até 12 letras), `medium` (até 22) ou `long`; `textLength` mede o conjunto de
locais, moradas, traje e mensagem (`short` até 200 caracteres, `medium` até 420, `long` acima). Ponha-as como
classe no `body` (`<body class="names-{{nameLength}} text-{{textLength}}">`) e ajuste os tamanhos no CSS:
nomes curtos podem ser enormes, nomes longos têm de encolher.

## Pré-visualização

Na pasta `backend`:

```
npx ts-node --transpile-only scripts/preview-templates.ts <nome> --variant short,long,minimal,parents --out <pasta>
```

Grava um PNG por variante e avisa se o PDF tiver mais de uma página ou se houver elementos fora da
página. Um modelo só está pronto quando as quatro variantes passam sem avisos e o aspeto foi visto.

## Esqueleto

`_skeleton.html` é a base de composição que os modelos copiam e restilizam (não é um modelo: o nome
começa por `_`). Já resolve a hierarquia, que é o que separa um convite bonito de um convite
correto: nomes enormes em caligrafia, linha da data com filetes, blocos de cerimónia e receção
legíveis e o QR Code como um bilhete integrado. Troque as variáveis de `:root`, os tipos de letra e
a imagem de fundo (`--art`).
