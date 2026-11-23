/* =====================================================================
   Carino Learn — Survival Languages: the guide in Brazilian Portuguese
   One of five reader-language packs (en, es, pt-BR, ja, ru). It follows
   survival-en.js key for key; a missing key falls back to the English.

   The reader's own language is left out on purpose: there is no tips.pt
   and no head.pt, because a Portuguese reader never picks Portuguese.
   The pronunciation notes are not a translation of the English ones:
   every comparison is made against Brazilian Portuguese sounds, and
   head.<language> is the head start Portuguese gives.

   Text goes through the platform's tiny markdown: `code` and **bold**
   only. `exercise` is plain preformatted text, so no markup there.
   {lang} is the language being learned (the lowercase names in `langs`),
   {n}/{a}/{b} are numbers.
   ===================================================================== */

window.SURVIVAL_L10N = window.SURVIVAL_L10N || {};
window.SURVIVAL_L10N["pt-BR"] = {
  langs: { es: "espanhol", ja: "japonês", ru: "russo", pt: "português" },

  ui: {
    title: "Idiomas de sobrevivência",
    tag: "24 · 48 · 72 horas",
    blurb: "Espanhol, japonês ou russo contra o relógio: cerca de cem frases, um punhado de moldes de frase e um plano para cada dia.",
    intro:
      "Em um, dois ou três dias você desembarca, começa num emprego ou conhece uma família, e não fala o idioma. " +
      "Este é o plano para as horas que você tem: **o que aprender primeiro, o que deixar de lado e como fazer tudo fixar**. " +
      "Escolha abaixo o idioma e o seu prazo. As primeiras 24 horas fazem de você alguém que as pessoas conseguem ajudar, " +
      "as 24 seguintes permitem resolver as coisas, e as últimas 24 permitem lidar com pessoas e com problemas. " +
      "Você não vai ficar fluente. Vai conseguir se virar.",
    tracks: [
      "Primeiras 24 horas · sobreviver",
      "Das 24 às 48 horas · resolver as coisas",
      "Das 48 às 72 horas · pessoas e problemas",
    ],
    hours: "{n} h",

    /* the picker at the top */
    vizTitle: "Seu idioma, seu prazo",
    vizBlurb: "Escolha o que você precisa falar e quanto tempo tem. Todas as etapas, os baralhos de frases e o guia rápido abaixo acompanham o idioma escolhido, e o cronograma acompanha o seu prazo.",
    iNeed: "Preciso falar",
    iHave: "Tenho",
    clock: "{n} horas",
    dayHead: "Horas {a} a {b}",
    review: "Revise todos os baralhos em voz alta, começando pelas frases que você errou",
    reviewTime: "30 min",
    sleep: "Durma de 7 a 8 horas",
    stop24: "Com 24 horas, pare depois da etapa 3. Se sobrar alguma hora, use para repetir os baralhos, não para começar outros.",
    stop48: "Com 48 horas, pare depois da etapa 6 e ensaie essas cenas em voz alta, sem anotações.",
    slack: "As outras horas são para comer, se deslocar e descansar. Não encha esse tempo com mais estudo.",
    total: "{n} horas de estudo",
    ticksNote: "Suas marcações ficam guardadas separadamente para cada idioma.",
    voiceYes: "Os botões de áudio usam uma voz em {lang} instalada neste aparelho. Nada é enviado para lugar nenhum.",
    voiceNo: "Este aparelho não tem uma voz em {lang} instalada, então não há botões de áudio. Todo o resto funciona igual.",

    /* the phrase decks */
    deckTitles: {
      2: "Baralho: as dezoito essenciais",
      3: "Baralho: números e dinheiro",
      4: "Baralho: os moldes",
      5: "Baralho: comida, transporte, uma cama",
      6: "Baralho: palavras que você vai ouvir",
      7: "Baralho: pessoas",
      8: "Baralho: apuros",
    },
    deckBlurb: "Leia cada uma em voz alta. Depois oculte um dos lados e se teste: toque em um cartão para conferir a resposta.",
    hideTarget: "Ocultar {lang}",
    hideMeaning: "Ocultar significado",
    shuffle: "Embaralhar",
    play: "Ouvir",
    count: "{n} frases",

    /* labels on the text block of each stage */
    labelPlan: "o plano",
    labelDrill: "{lang} · leia em voz alta",
    labelScene: "{lang} · — é a outra pessoa",

    /* cheat-sheet */
    refPocket: "Cartão de bolso",
    refPocketFoot: "Copie estas doze no papel. O celular pode ficar sem bateria; um cartão, não.",
    refNumbers: "Números",
    refTrouble: "Emergências",
    refHear: "Palavras que você vai ouvir",
    colSay: "Como se diz",
    colMeans: "Significado",
  },

  stages: [
    { /* 0 */
      tag: "hora 0",
      title: "Triagem: o que estas horas podem render",
      payoff: "Você não vai aprender {lang} em três dias. Ninguém aprende. O que dá para fazer é virar alguém que as pessoas conseguem ajudar: cerca de cem frases ditas com clareza, alguns moldes de frase, os números e a coragem de usar tudo isso. Esta etapa acerta o relógio e as regras.",
      concepts: ["lembrar, não reler", "sempre em voz alta", "dormir é estudar", "celular como reserva"],
      walk: [
        "**Diga tudo em voz alta.** É a sua boca que precisa aprender, não só os olhos. Sussurre se for preciso; leitura silenciosa não conta.",
        "**Teste-se em vez de reler.** Cubra o lado em {lang}, diga a frase a partir do significado e só depois confira. Cada baralho abaixo tem um botão de ocultar para isso.",
        "**Rodadas curtas e espaçadas.** Vinte e cinco minutos de estudo, cinco de pausa. Volte a cada baralho três vezes: logo em seguida, algumas horas depois e antes de dormir.",
        "**Durma a noite inteira.** É durante o sono que as palavras novas se fixam na memória. Virar a noite custa mais do que as horas que rende.",
        "**Prepare o celular agora.** Baixe um pacote de tradução offline e um mapa offline enquanto ainda tem conexão. É a sua reserva, não o seu plano: bateria acaba e balcão é barulhento.",
      ],
      exercise: "1. Escolha o seu prazo acima: 24, 48 ou 72 horas.\n2. Escreva no papel as suas necessidades reais: onde você vai dormir, como chega lá, o que precisa comprar, quem precisa encontrar.\n3. Baixe o pacote de tradução offline e o mapa offline do lugar para onde você vai.\n4. Ponha um cartão e uma caneta no bolso. Você vai preencher o cartão ao longo do caminho.",
      drills: [
        "Diga em voz alta, no seu idioma, as cinco situações que você mais provavelmente vai enfrentar. São elas que decidem o que estudar primeiro.",
        "Ajuste um cronômetro para 25 minutos. Use em todas as rodadas de hoje.",
        "Conte a uma pessoa que você está fazendo isto. No final, você vai querer alguém com quem ensaiar.",
      ],
      note: "Por que tão poucas frases? Cem frases que você diz sem pensar valem mais que mil que você só reconhece. Sob estresse a gente recorre ao que é automático, então o plano inteiro serve para tornar automático um conjunto pequeno.",
    },
    { /* 1 */
      tag: "horas 1 a 3",
      title: "Primeiro os sons, depois as placas",
      payoff: "Uma frase dita com os sons errados é uma frase que ninguém entende. Duas horas dedicadas a como o {lang} soa, e às placas que você precisa saber ler, se pagam em cada frase que vier depois.",
      concepts: ["vogais", "tônica e ritmo", "os sons difíceis", "placas de sobrevivência"],
      exercise: "1. Leia as linhas acima em voz alta, devagar, três vezes.\n2. Grave a sua voz no celular e ouça uma vez. Corrija o som que estiver mais longe do certo.\n3. Se os baralhos abaixo tiverem botões de áudio, ouça e copie o ritmo.\n4. Copie as placas de sobrevivência das notas para o seu cartão de bolso.",
      drills: [
        "Diga cada linha na metade da velocidade, depois na velocidade normal. Devagar e claro se entende; rápido e embolado, não.",
        "Exagere o ritmo de cada palavra. Parece bobo, e é o que torna a palavra reconhecível.",
        "Técnica da sombra: ponha uma frase para tocar e fale junto com a voz, não depois dela.",
      ],
      note: "Você vai continuar com sotaque, e tudo bem. Busque ser claro, não parecer nativo. Quem ouve perdoa gramática errada muito mais rápido do que sons que não consegue associar a uma palavra.",
    },
    { /* 2 */
      tag: "horas 3 a 6",
      title: "As frases que sustentam o primeiro dia",
      payoff: "Dezoito frases dão conta de cumprimentar, agradecer, pedir desculpas, não entender, perguntar o preço, achar um banheiro e pedir socorro. Só com elas você atravessa um dia, porque cada uma convida a outra pessoa a ajudar você.",
      concepts: ["cumprimentar e agradecer", "não entendo", "onde, quanto", "socorro"],
      exercise: "1. Abra o baralho abaixo e diga as dezoito em voz alta, lendo.\n2. Oculte o lado em {lang}. Diga cada uma a partir do significado e toque para conferir.\n3. Marque no cartão de bolso as que você errou e repita só essas.\n4. Volte daqui a três horas e de novo antes de dormir. Três passadas curtas, não uma longa.",
      drills: [
        "Cumprimente, pergunte o preço de algo que está na sua mesa, agradeça e se despeça, sem olhar.",
        "Diga a frase de não entender e a de pedir mais devagar, uma atrás da outra, até saírem como um movimento só.",
        "Aponte para três objetos e diga a frase de 'este, por favor' a cada vez.",
      ],
      note: "A frase mais valiosa da lista é a de não entender, dita com calma e logo no começo. Ela transforma uma conversa que você está perdendo em outra, em que a pessoa fala mais devagar, aponta e escreve.",
    },
    { /* 3 */
      tag: "horas 6 a 8",
      title: "Números, dinheiro e apontar",
      payoff: "Preços, plataformas, números de quarto, horários: quase tudo o que um desconhecido diz a você é um número. Aprenda de um a dez, as dezenas, cem e mil, e aprenda a entregar uma caneta quando o número vier rápido demais.",
      concepts: ["1 a 10", "dezenas e centenas", "o preço", "cartão ou dinheiro"],
      exercise: "1. Conte de um a dez em voz alta, depois de trás para a frente.\n2. Leia em voz alta todos os números que estiverem à vista: preços, o relógio, o seu telefone algarismo por algarismo.\n3. Diga o preço de cinco coisas na moeda local, usando dezenas e centenas.\n4. Treine a jogada: pergunte o preço, não entenda, peça para escreverem.",
      drills: [
        "Diga o seu número de telefone, algarismo por algarismo.",
        "Diga a data de hoje e a hora como números simples.",
        "Alguém diz um preço rápido demais. Quais são as suas duas frases?",
      ],
      note: "Quando o número é comprido, você não precisa dizer. Digite na calculadora do celular e vire a tela para a pessoa. Isso se entende em qualquer lugar.",
    },
    { /* 4 */
      tag: "horas 24 a 27",
      title: "Moldes que rendem cem frases",
      payoff: "Uma frase pronta é uma frase só. Um molde é uma frase com uma lacuna: eu queria ___, onde fica ___, tem ___. Aprenda o molde uma vez e todo substantivo que você aprender, ou apontar, vira uma frase.",
      concepts: ["eu queria ___", "onde fica ___", "tem ___", "preciso de ___", "posso?"],
      exercise: "1. Diga cada molde em voz alta com três palavras diferentes na lacuna.\n2. Não sabe a palavra? Aponte e use o molde com 'isto'. Funciona do mesmo jeito.\n3. Escreva dez substantivos de que você vai precisar de verdade (seu hotel, seu remédio, sua parada) e procure agora, enquanto há tempo.\n4. Passe por todos os moldes com esses dez substantivos.",
      drills: [
        "Pergunte onde ficam três lugares.",
        "Peça três coisas com educação.",
        "Diga que precisa de uma coisa e, depois, que não quer outra.",
      ],
      note: "Não estude tabelas de verbos esta semana. Um molde educado dito do jeito certo vale mais que um verbo que você conjuga de seis formas e não acha na hora, com uma fila esperando atrás de você.",
    },
    { /* 5 */
      tag: "horas 27 a 30",
      title: "Comida, transporte e uma cama",
      payoff: "Três transações se repetem todos os dias de uma viagem: comer, chegar a algum lugar e dormir em algum lugar. Cada uma segue um roteiro, e roteiro se ensaia.",
      concepts: ["pedir e pagar", "passagens", "táxi", "check-in", "alergias"],
      exercise: "1. Ensaie em voz alta o roteiro do restaurante, de sentar até pagar.\n2. Ensaie a compra de uma passagem para um lugar aonde você vai mesmo.\n3. Ensaie o check-in: reserva, nome, uma noite.\n4. Se você tem alergia ou restrição alimentar, escreva essa frase no cartão em {lang}, grande e legível. Mostre o cartão. Não conte só com a fala.",
      drills: [
        "Peça água e depois a conta.",
        "Diga a um motorista para parar aqui.",
        "Diga que tem uma reserva e dê o seu nome.",
      ],
      note: "Para tudo o que afeta a sua saúde, como alergias e remédios, um cartão escrito em {lang} vale mais que a fala. Quando puder, peça a alguém fluente ou a um farmacêutico para conferir o texto. Um erro aqui pesa mais do que em qualquer outro lugar.",
    },
    { /* 6 */
      tag: "horas 30 a 33",
      title: "Entender a resposta",
      payoff: "Perguntar é a metade fácil. A resposta volta rápido, com palavras que você não estudou. Não dá para aprender a entender tudo, então aprenda as poucas palavras de que as respostas são feitas e aprenda a fazer perguntas que pedem respostas curtas.",
      concepts: ["esquerda, direita, em frente", "hoje, amanhã", "aberto, fechado", "perguntas de sim ou não"],
      exercise: "1. Oculte o lado do significado no baralho e traduza cada palavra à medida que lê.\n2. Peça a alguém que diga as palavras em ordem aleatória, ou use o botão de áudio. Aponte para a esquerda, para a direita ou para a frente conforme ouvir.\n3. Transforme perguntas abertas em perguntas de sim ou não: em vez de 'onde fica a estação?', diga 'a estação, por aqui?' apontando com a mão.\n4. Treine o ciclo de conserto: repita, por favor; mais devagar, por favor; escreva, por favor.",
      drills: [
        "Ouça 'esquerda' e 'direita' dez vezes em ordem aleatória e aponte a cada vez.",
        "Faça uma pergunta que só possa ser respondida com sim ou não.",
        "Repita o que você entendeu: 'esquerda, depois em frente?' Repetir pega os erros.",
      ],
      note: "Preste atenção na palavra que você conhece, não na frase inteira. Na resposta a 'onde fica a estação', só importam esquerda, direita, em frente, perto e longe. O resto é enchimento que você pode ignorar.",
    },
    { /* 7 */
      tag: "horas 48 a 51",
      title: "Pessoas: educação e bate-papo",
      payoff: "No terceiro dia você já encontra as mesmas pessoas pela segunda vez: o anfitrião, o colega, a pessoa do balcão. Um cumprimento no grau certo de formalidade, o seu nome, de onde você é e por que está ali transformam uma transação em boa vontade, e boa vontade rende ajuda.",
      concepts: ["formal por padrão", "nome e origem", "por que você está aqui", "agradecimentos e respostas"],
      exercise: "1. Monte a sua apresentação de trinta segundos: cumprimento, nome, de onde você é, por que está aqui, muito prazer.\n2. Diga em voz alta até caber em menos de trinta segundos, sem anotações.\n3. Aprenda a responder a 'obrigado' e a 'como vai?'.\n4. Se puder, ensaie com uma pessoa. Olhar nos olhos muda a sensação.",
      drills: [
        "Apresente-se em quatro frases.",
        "Cumprimente alguém de manhã e depois à noite.",
        "Alguém agradece a você. Responda.",
      ],
      note: "Na dúvida, seja formal. Formal demais soa só um pouco engessado. Íntimo demais pode soar grosseiro, e você não vai saber qual dos dois fez.",
    },
    { /* 8 */
      tag: "horas 51 a 53",
      title: "Apuros: saúde, polícia, objetos perdidos",
      payoff: "Você espera nunca usar este baralho, e é exatamente por isso que ele precisa estar automático. Sob estresse você não monta frases. Você diz o que ensaiou.",
      concepts: ["médico, ambulância", "dói aqui", "perdido e roubado", "números de emergência"],
      exercise: "1. Diga todas as frases do baralho em voz alta, duas vezes.\n2. Escreva no cartão: o número de emergência local, o endereço de onde você está hospedado escrito em {lang}, um nome e um telefone de contato, suas alergias e seus remédios.\n3. Encontre o endereço e o telefone da sua embaixada ou do seu consulado e salve offline.\n4. Ensaie uma cena: você está passando mal, pede um médico e aponta onde dói.",
      drills: [
        "Peça a alguém que chame uma ambulância.",
        "Diga que roubaram o seu celular.",
        "Diga 'me deixe em paz' com firmeza e bem alto. O volume faz parte da frase.",
      ],
      note: "Numa emergência de verdade, use qualquer idioma e qualquer gesto, e ligue para o número. Os atendentes muitas vezes conseguem chamar um intérprete ou alguém que fale inglês. Este baralho encurta os primeiros trinta segundos. Não substitui ajuda profissional.",
    },
    { /* 9 */
      tag: "horas 53 a 56",
      title: "Desafio final: um dia inteiro, em voz alta",
      payoff: "Até aqui foram peças soltas. Agora faça um dia inteiro em {lang}, da manhã à noite, em voz alta e sem anotações. O que quebrar aqui é o que você conserta antes de precisar de verdade.",
      concepts: ["ensaio geral", "sem anotações", "cartão de bolso", "depois da hora 72"],
      exercise: "1. Leia o dia acima em voz alta uma vez, com o texto.\n2. Faça de novo sem olhar. Marque cada linha em que você travou.\n3. Corrija só as linhas marcadas e faça uma terceira vez.\n4. Termine o cartão de bolso: as doze frases que você mais erra, seus números, suas linhas de emergência.\n5. Vá usar. Comece pela conversa real mais fácil que encontrar: compre uma garrafa de água.",
      drills: [
        "Faça as cenas em ordem aleatória: cumprimentar, comprar, comer, se deslocar, fazer check-in, pedir ajuda.",
        "Peça a alguém que responda com palavras do baralho 'palavras que você vai ouvir' e reaja a elas.",
        "Faça o dia inteiro baixinho num lugar público. Vencer a vergonha faz parte do treino.",
      ],
      note: "Depois da hora 72, mantenha o método e amplie: dez palavras novas por dia, tiradas do que você precisou e não tinha, revisadas nas mesmas três vezes. As palavras que faltaram numa situação real são as que ficam.",
    },
  ],

  /* the head start a Portuguese speaker has with each language */
  head: {
    es: "**Sua vantagem vindo do português:** você já consegue ler quase todo o espanhol, e quem fala espanhol entende muita coisa do português falado devagar. O som do espanhol é mais simples que o seu: cinco vogais apenas, nenhuma nasal, nada reduzido. Pronuncie cada vogal inteira; não transforme o `o` final em u nem o `de` em 'dji'. Conversões rápidas: `-ção` vira `-ción`, `-dade` vira `-dad`, `ch-` muitas vezes vira `ll-` (`chave` → `llave`) e `f-` muitas vezes vira `h-` (`fazer` → `hacer`, `falar` → `hablar`). Falsos amigos: `embarazada` é grávida, `exquisito` é delicioso, `apellido` é sobrenome, `oficina` é escritório, `polvo` é pó, `borracha` é uma mulher bêbada, `vaso` é copo e `largo` é comprido.",
    ja: "**Sua vantagem vindo do português:** maior do que você imagina. As sílabas do japonês são abertas como as suas, e alguns empréstimos antigos vieram do português (`pan` pão, `tabako`, `botan` botão). Leia as linhas romanizadas com estes ajustes: as vogais nunca são nasais nem reduzidas (o `o` final continua o, o `e` continua e); o `h` é aspirado, como o `r` brasileiro de `rato`; o `r` é sempre o r de `caro`; `j` é 'dj'; `ch` é 'tch'; e o `s` entre vogais continua s. Um traço sobre a vogal (`ō`) manda segurar o som pelo dobro do tempo. Os empréstimos modernos vêm do inglês: `hoteru`, `takushī`.",
    ru: "**Sua vantagem vindo do português:** vários sons do russo já são seus. `ж` é o j de `hoje`, `ш` é o ch de `chave`, e o russo enfraquece as vogais átonas mais ou menos como o português (um `о` átono soa como a, do jeito que o seu `o` final soa como u). `р` é o r de `caro`. A sílaba tônica muda de palavra para palavra, como em português, mas nunca vem escrita, então aprenda a tônica junto com cada palavra. Quando conseguir ler o cirílico, você já conhece `ресторан`, `такси`, `паспорт`, `банк`, `кафе`.",
  },

  tips: {
    es: {
      shape: [
        "O espanhol é o mais amigável dos quatro para quem está começando, e mais ainda para você: se escreve como se fala, e na maioria dos países de língua espanhola as pessoas têm paciência com quem está aprendendo.",
        "Este guia usa o espanhol da América Latina. Na Espanha você vai ouvir `vosotros` e o `c` e o `z` ditos com a língua entre os dentes; tudo o que está aqui também é entendido lá.",
        "Deixe de lado esta semana: tempos verbais e subjuntivo. A gramática é quase a sua, então gaste as horas com os sons e com as palavras que mudam. O gênero dos substantivos quase sempre é o mesmo do português; alguns trocam (`la leche`, `el viaje`), mas quem erra o gênero é entendido do mesmo jeito.",
      ],
      sounds: [
        "**Cinco vogais, sempre iguais:** `a e i o u`. Não existe a diferença entre é e ê, nem entre ó e ô: fique perto de ê e ô. Não existe vogal nasal. Nunca enfraqueça as vogais, nem no fim da palavra: o `o` final é o, não u, e o `e` final é e, não i.",
        "**A tônica** cai na penúltima sílaba quando a palavra termina em vogal, `n` ou `s`, e na última nos outros casos. O acento escrito passa por cima da regra: `habitación`.",
        "**O `h` é mudo**, como em português (`hola`, `hoy`). **`j`**, e **`g` antes de `e` ou `i`**, são um som aspirado forte, parecido com o r de `rato` e nunca com o j de `hoje`: `lejos`.",
        "**`ll` e `y`** soam como um i forte, o de `maio`, em muitos lugares quase 'dj'. **`ñ`** é o seu `nh`: `mañana`, `baño`.",
        "**`r`** é uma batida rápida da língua, o r de `caro`; **`rr`** e o `r` em início de palavra são vibrados com a ponta da língua, não aspirados como o r de `rato`. **`qu`** é um k simples: `izquierda`. **`z`**, e **`c` antes de `e` ou `i`**, são s na América Latina: `gracias`. O som de z do português não existe em espanhol, e o `s` entre vogais continua s.",
      ],
      reading: [
        "Perguntas e exclamações abrem com um sinal de cabeça para baixo: `¿…?` e `¡…!`. Na fala, como em português, a pergunta muitas vezes é só a mesma frase com a entonação subindo.",
        "Placas para conhecer: `SALIDA` saída, `ENTRADA` entrada, `EMPUJE` empurre, `JALE` ou `TIRE` puxe, `ABIERTO` aberto, `CERRADO` fechado, `BAÑOS` ou `ASEOS` banheiros, `PROHIBIDO` proibido.",
      ],
      numbers: [
        "De 31 a 99 os números se montam como em português: `treinta y cinco` é trinta e cinco. `Cien` é exatamente 100; acima disso vira `ciento`, como o seu cento, mas sem o 'e' depois: `ciento veinte`.",
        "Os preços muitas vezes são ditos sem a moeda. A Espanha e quase toda a América do Sul escrevem `1.000` para mil e `1,50` para um e meio, como no Brasil. O México faz o contrário: `1,000` e `1.50`.",
      ],
      frames: [
        "**Deixe o pronome de fora.** `Quiero` já quer dizer 'eu quero'; `yo quiero` é só para dar ênfase. O espanhol omite o pronome bem mais do que o português do Brasil.",
        "**Para negar, ponha `no` antes do verbo:** `No quiero`, `No entiendo`. É o seu 'não', sem o som nasal.",
        "**`Quisiera`** é o 'eu queria' educado; `quiero` é um 'eu quero' direto. Use `quisiera` com desconhecidos.",
        "**`Hay`** (diz-se 'ai') é o seu 'há', ou o 'tem' do dia a dia: vale para uma coisa ou para várias, e `¿Hay…?` faz a pergunta: `¿Hay wifi?` Só não use `hay` para perguntar se alguém tem algo: isso é `¿Tiene…?`",
      ],
      eating: [
        "O garçom não traz a conta até você pedir: `La cuenta, por favor`. A gorjeta varia: no México se espera de 10% a 15%, enquanto na Espanha uns trocados bastam.",
        "Passagem é `boleto` na América Latina (nada a ver com o boleto bancário) e `billete` na Espanha. `Reservación` é a palavra mexicana e `reserva` a usada na Espanha; as duas são entendidas em qualquer lugar.",
      ],
      hearing: [
        "O espanhol rápido emenda as palavras. No Caribe, na Andaluzia e em muitas regiões de litoral, o `s` do fim da sílaba some, e `gracias` pode soar como 'gracia'.",
        "Palavras de enchimento que você pode ignorar: `pues`, `este`, `bueno`, `o sea`. Palavras que importam: `aquí`, `allá`, `derecha`, `izquierda` e `derecho` (em frente), que está a uma letra de `derecha` (direita) e ainda parece o seu 'direito'. Confirme com a mão.",
      ],
      polite: [
        "**`Usted`** é o tratamento formal, parecido com 'o senhor' e 'a senhora', só que usado com muito mais gente: é o padrão seguro com desconhecidos, pessoas mais velhas e autoridades. Como 'você', pede o verbo na terceira pessoa. Não troque por `tú`, que é íntimo. As frases deste guia usam `usted`.",
        "As pessoas cumprimentam ao entrar numa loja, num elevador ou numa sala de espera: `Buenos días` até o meio-dia, `Buenas tardes` até escurecer, `Buenas noches` depois disso.",
        "As palavras que descrevem você mudam conforme o seu gênero, como em português: `perdido` para homem, `perdida` para mulher. Os baralhos mostram as duas formas.",
      ],
      trouble: [
        "Número de emergência: **112** na Espanha, **911** no México e em vários outros países da América Latina. Nos demais o número muda, então confira o do país onde você está e anote no cartão.",
        "Uma `farmacia` pode orientar em problemas simples; procure a cruz verde. A `farmacia de guardia` é a de plantão, que fica aberta à noite.",
      ],
    },

    ja: {
      shape: [
        "O japonês é o mais difícil dos quatro para ler e um dos mais fáceis de pronunciar. Em três dias você vai falar a partir do texto romanizado e reconhecer um punhado de placas; ler fica para bem depois.",
        "As frases feitas fazem a maior parte do trabalho. O japonês tem uma frase pronta para quase todo momento do dia a dia, e as pessoas usam essas frases exatamente como estão escritas aqui.",
        "Deixe de lado esta semana: kanji além das placas de sobrevivência, formas verbais informais e contadores. As formas educadas em `-masu` e `desu` deste guia servem para qualquer desconhecido.",
      ],
      sounds: [
        "**Cinco vogais curtas e puras:** `a i u e o`. O `e` e o `o` ficam perto de ê e ô, e nenhuma vogal é nasal. Um traço sobre a vogal (`ō`, `ū`) manda segurar o som pelo dobro do tempo. A duração muda a palavra, então segure: `arigatō`.",
        "**Toda sílaba tem o mesmo tempo** e nenhuma é tônica. Diga `a-ri-ga-tō` plano e uniforme, sem sílaba forte. O costume do português de carregar numa sílaba é o que você precisa segurar.",
        "**`r`** é uma batida leve, o r de `caro`, inclusive no começo da palavra, onde o português usaria o r de `rato`. **`f`** é um sopro suave entre os dois lábios, sem encostar os dentes. **`g`** é sempre o g de `gato`, mesmo antes de `e` e `i`.",
        "**Consoante dobrada é uma pausa minúscula:** `kippu` é ki, pausa, pu. **`n`** no fim da sílaba vale um tempo só dele e é dito de verdade, não só como vogal nasal: `su-mi-ma-se-n`.",
        "**O `u` e o `i` muitas vezes quase somem** ao lado de `s`, `k`, `t` e `h`: `desu` soa como 'dess', `-masu` como 'mass', `shite` como 'chte' (o `sh` é o ch de `chave`). E o `de` continua de: nunca 'dji'.",
      ],
      reading: [
        "A partícula `は` se escreve 'ha' e se diz `wa`; `を` se diz `o`. As linhas romanizadas já mostram o que dizer.",
        "Placas para conhecer: `出口` saída, `入口` entrada, `駅` estação, `円` iene, `男` homens, `女` mulheres, `お手洗い` ou `トイレ` banheiro, `禁止` proibido, `押` empurre, `引` puxe, `営業中` aberto, `準備中` ainda não abriu.",
        "Se sobrarem horas no terceiro dia, aprenda o katakana: cardápios e palavras estrangeiras são escritos nele, e muitas são inglês disfarçado (`コーヒー` kōhī, café; `ホテル` hoteru, hotel).",
      ],
      numbers: [
        "Os números são regulares: 11 é `jū-ichi` (dez-um), 20 é `ni-jū` (dois-dez), 25 é `ni-jū-go`. Quatro e sete têm duas leituras cada; `yon` e `nana` são as seguras.",
        "Os números grandes se agrupam de dez mil em dez mil: `ichi-man` é 10.000, então 30.000 ienes são `san-man en`. O preço quase sempre aparece no visor do caixa, então leia os algarismos.",
      ],
      frames: [
        "**O verbo vem por último** e a lacuna vem primeiro: `___ o kudasai` (___, por favor), `___ wa doko desu ka` (___, onde fica?).",
        "**`ka` no fim faz a pergunta.** A ordem das palavras não muda: `arimasu` é 'tem', `arimasu ka` é 'tem?'",
        "**Palavrinhas depois do substantivo marcam a função dele:** `wa` o tópico, `o` o que sofre a ação, `ni` o destino, `de` o meio. Mantenha cada uma exatamente como nos moldes.",
        "**Deixe 'eu' e 'você' de fora.** `Wakarimasen` é uma frase completa. Dizer `anata` (você) a um desconhecido soa seco; use o nome da pessoa mais `-san`, ou nada.",
      ],
      eating: [
        "Chame o atendente com `Sumimasen!`, dito em voz alta para o salão inteiro; é normal e esperado. Pode apontar para o cardápio ou para as réplicas de comida da vitrine e dizer `Kore o onegai shimasu`.",
        "No Japão não se dá gorjeta. Pague no caixa perto da porta, ponha o dinheiro na bandejinha e diga `Gochisōsama deshita` ao sair.",
      ],
      hearing: [
        "Um 'não' direto é raro. `Chotto…` (um pouco…), o ar puxado entre os dentes ou `muzukashii desu` (é difícil) querem dizer não. Braços cruzados ou os dois indicadores cruzados querem dizer que não dá.",
        "`Hai` quer dizer 'estou ouvindo' tantas vezes quanto quer dizer 'sim'. Confirme tudo o que for importante repetindo com `… desu ka`.",
      ],
      polite: [
        "`Sumimasen` são três frases em uma: com licença, desculpe e obrigado pelo incômodo. Na dúvida, diga.",
        "Acrescente `-san` ao nome dos outros (`Tanaka-san`), nunca ao seu. Uma leve inclinação da cabeça acompanha cumprimentos e agradecimentos.",
        "`Onegai shimasu` pede alguma coisa e `arigatō gozaimasu` agradece por ela. `Daijōbu desu` quer dizer 'tudo bem' e, com um pequeno aceno da mão, 'não, obrigado'.",
      ],
      trouble: [
        "Números de emergência no Japão: **110** polícia, **119** ambulância e bombeiros. Um `kōban` (`交番`) é um pequeno posto policial de bairro; os policiais dali ensinam o caminho e registram objetos perdidos.",
        "Objetos perdidos são devolvidos com muita frequência. Pergunte na sala da estação ou no `kōban` mais próximo antes de dar alguma coisa por perdida.",
      ],
    },

    ru: {
      shape: [
        "O russo parece mais difícil de começar do que é: o alfabeto leva uma tarde, e depois disso a maioria das palavras se diz mais ou menos como se escreve.",
        "A dificuldade de verdade são as terminações. Os substantivos mudam as últimas letras conforme a função na frase. Você vai errar e ser entendido mesmo assim; este guia dá frases inteiras para que as terminações já venham certas.",
        "Deixe de lado esta semana: casos, aspecto verbal e verbos de movimento. Mas aprenda o alfabeto, porque sem ele não dá para ler um mapa do metrô.",
      ],
      sounds: [
        "**A tônica é tudo.** Uma sílaba de cada palavra é forte, e as linhas romanizadas marcam essa sílaba com um acento: `spasíbo`. Esse acento só mostra a sílaba forte, não uma vogal aberta. O texto russo normal não marca nada, então aprenda a tônica junto com a palavra.",
        "**O `о` átono se diz como a:** `хорошо` é 'kharashó' e `спасибо` é 'spasíba'. É o mesmo reflexo que faz o seu `o` final soar u. Um `е` átono puxa para i, como o seu `e` final.",
        "**`ы`** (escrito `y` nas linhas romanizadas) não existe em português: diga um i com a língua recuada e os lábios sem arredondar, a meio caminho entre i e u: `вы`, `четыре`. **`х`** (`kh`) é o r de `rato` bem raspado no fundo da boca, como o `j` do espanhol.",
        "**O sinal brando `ь`** (um apóstrofo nas linhas romanizadas) amolece a consoante anterior, como se viesse um i curtíssimo depois dela: `пять`. É a distância que vai do seu n ao seu `nh`. **`ж`** (`zh`) é o j de `hoje`, e o `sh` das linhas romanizadas é o ch de `chave`. **`щ`** (`shch`) é esse ch mais longo e mais suave.",
        "**As consoantes se amontoam e algumas se calam:** `Здравствуйте` se diz 'ZDRAST-vuy-tye', com o primeiro `в` mudo. O `г` de `сегодня` se diz v. Não encaixe um i de apoio entre as consoantes nem depois da última, como o português faz.",
      ],
      reading: [
        "Aprenda as 33 letras hoje. Amigas: `А К М О Т` têm a cara e o som que você espera. Falsas amigas: `В` é v, `Н` é n, `Р` é r, `С` é s, `У` é u, `Х` é kh. Formas novas: `Б` b, `Г` g, `Д` d, `Ж` zh, `З` z, `И` i, `Л` l, `П` p, `Ф` f, `Ц` ts, `Ч` ch, `Ш` sh, `Я` ya, `Ю` yu. Nessa romanização, `ch` se lê 'tch', `sh` é o ch de `chave` e `zh` é o j de `hoje`.",
        "Placas para conhecer: `ВЫХОД` saída, `ВХОД` entrada, `МЕТРО` metrô, `КАССА` bilheteria ou caixa, `ТУАЛЕТ` banheiro (`М` homens, `Ж` mulheres), `ОТКРЫТО` aberto, `ЗАКРЫТО` fechado, `АПТЕКА` farmácia, `ОТ СЕБЯ` empurre, `НА СЕБЯ` puxe.",
        "Muitas palavras são internacionais depois que você consegue ler: `ресторан`, `такси`, `аэропорт`, `паспорт`, `банк`, `кафе`.",
      ],
      numbers: [
        "Depois de um número, o substantivo muda de terminação (`1 рубль`, `2 рубля`, `5 рублей`). Ignore isso esta semana: diga o número e o substantivo em qualquer forma.",
        "Os números de 11 a 19 terminam em `-надцать` (`двенадцать`, 12) e as dezenas em `-дцать` ou `-десят` (`тридцать`, 30; `пятьдесят`, 50). `Сорок` (40) e `девяносто` (90) são irregulares.",
      ],
      frames: [
        "**Não há artigos, nem 'é' ou 'está' no presente:** `Где туалет?` é, ao pé da letra, 'Onde banheiro?' e `Это вокзал` é 'Isto estação'.",
        "**Ter é `У меня есть ___`**, ao pé da letra 'junto de mim há'. Para perguntar a um desconhecido, diga `У вас есть ___?` Para negar um verbo, ponha `не` antes dele: `не понимаю`.",
        "**`Можно?`** (posso?, pode?) é a palavra mais útil do russo. Aponte para um assento, uma porta, um prato ou a sua câmera e diga. A resposta é `можно` (pode) ou `нельзя` (não pode).",
        "**A pergunta são as mesmas palavras com a entonação subindo** na palavra-chave, como em português: `Это метро.` e `Это метро?`",
      ],
      eating: [
        "Peça a conta com `Счёт, пожалуйста`. Uma gorjeta de uns 10% é comum em restaurantes e não vem incluída.",
        "`Пожалуйста` quer dizer por favor, aqui está e de nada. Você vai ouvir essa palavra muito mais do que dizer.",
      ],
      hearing: [
        "Respostas curtas são normais e não são grosseria: `Да`, `Нет`, `Не знаю` (não sei), `Прямо` (em frente). Desconhecidos podem sorrir menos do que você está acostumado; isso não diz nada sobre o quanto vão ajudar.",
        "Fique atento a `направо`, `налево`, `прямо`, `рядом` (pertinho), `далеко` (longe) e `нет` ou `нету` (não tem).",
      ],
      polite: [
        "**`Вы`** é o tratamento formal, como 'o senhor' e 'a senhora', e o único correto para desconhecidos e para qualquer pessoa mais velha. `Ты` é para amigos e crianças. As frases deste guia usam `вы`.",
        "`Здравствуйте` é o olá neutro para qualquer hora do dia. `Привет` é só para amigos.",
        "Os verbos no passado que falam de você mudam conforme o seu gênero: `я потерял` para homem, `я потеряла` para mulher. Os baralhos mostram as duas formas.",
      ],
      trouble: [
        "Número de emergência na Rússia: **112** de qualquer telefone. O **103** chama direto a ambulância e o **102** a polícia. Outros países de língua russa têm números próprios, então confira.",
        "Ande sempre com o passaporte, ou com uma cópia dele e dos seus documentos de entrada. A polícia pode pedir para ver.",
      ],
    },
  },
};
