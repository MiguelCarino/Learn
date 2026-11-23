/* =====================================================================
   Carino Learn — Survival Languages: the guide in Spanish
   Reader-language pack for Spanish speakers (neutral Latin American,
   Mexican-leaning, informal "tú"). It mirrors survival-en.js key for
   key; a missing key falls back to the English there.

   The reader's own language is left out on purpose: there is no tips.es
   and no head.es, because a Spanish speaker never picks Spanish to learn.
   Sound comparisons are written for a Spanish ear (the r of "pero", ñ,
   the Spanish j), not translated from the English reference words, and
   head.<language> is the head start Spanish gives, not the English one.

   Markup is the platform's tiny markdown: `code` and **bold** only.
   `exercise` is plain text. {lang} is the language being learned, in
   lower case ("japonés", "ruso", "portugués"); {n}/{a}/{b} are numbers.
   ===================================================================== */

window.SURVIVAL_L10N = window.SURVIVAL_L10N || {};
window.SURVIVAL_L10N["es"] = {
  langs: { es: "español", ja: "japonés", ru: "ruso", pt: "portugués" },

  ui: {
    title: "Idiomas de supervivencia",
    tag: "24 · 48 · 72 horas",
    blurb: "Japonés, ruso o portugués contra reloj: unas cien frases, un puñado de moldes de frase y un plan para cada día.",
    intro:
      "En uno, dos o tres días aterrizas, empiezas un trabajo o conoces a una familia, y no hablas el idioma. " +
      "Este es el plan para las horas que tienes: **qué aprender primero, qué saltarte y cómo hacer que se te quede**. " +
      "Elige abajo el idioma y tu reloj. Las primeras 24 horas te vuelven alguien a quien la gente puede ayudar, las " +
      "siguientes 24 te permiten resolver cosas y las últimas 24 te permiten tratar con la gente y con los problemas. " +
      "No vas a hablar con fluidez. Vas a poder arreglártelas.",
    tracks: [
      "Primeras 24 horas · sobrevivir",
      "Horas 24 a 48 · resolver",
      "Horas 48 a 72 · personas y problemas",
    ],
    hours: "{n} h",

    /* the picker at the top */
    vizTitle: "Tu idioma, tu reloj",
    vizBlurb: "Elige qué necesitas hablar y cuánto tiempo tienes. Todas las etapas, los mazos de frases y la guía rápida de abajo siguen el idioma que elijas, y el horario sigue tu reloj.",
    iNeed: "Necesito hablar",
    iHave: "Tengo",
    clock: "{n} horas",
    dayHead: "Horas {a} a {b}",
    review: "Repasa todos los mazos en voz alta, primero las frases que fallaste",
    reviewTime: "30 min",
    sleep: "Duerme de 7 a 8 horas",
    stop24: "Con 24 horas, detente después de la etapa 3. Si te sobra alguna hora, úsala para repetir los mazos, no para empezar otros.",
    stop48: "Con 48 horas, detente después de la etapa 6 y ensaya esas escenas en voz alta, sin notas.",
    slack: "Las demás horas son para comer, trasladarte y descansar. No las llenes con más estudio.",
    total: "{n} horas de estudio",
    ticksNote: "Tus marcas se guardan por separado para cada idioma.",
    voiceYes: "Los botones de reproducción usan una voz en {lang} instalada en este dispositivo. No se envía nada a ningún sitio.",
    voiceNo: "Este dispositivo no tiene instalada una voz en {lang}, así que no hay botones de reproducción. Todo lo demás funciona igual.",

    /* the phrase decks */
    deckTitles: {
      2: "Mazo: las dieciocho básicas",
      3: "Mazo: números y dinero",
      4: "Mazo: los moldes",
      5: "Mazo: comida, transporte, una cama",
      6: "Mazo: palabras que vas a oír",
      7: "Mazo: personas",
      8: "Mazo: problemas",
    },
    deckBlurb: "Lee cada una en voz alta. Luego oculta un lado y ponte a prueba: toca una tarjeta para comprobar tu respuesta.",
    hideTarget: "Ocultar {lang}",
    hideMeaning: "Ocultar significado",
    shuffle: "Barajar",
    play: "Reproducir",
    count: "{n} frases",

    /* labels on the text block of each stage */
    labelPlan: "el plan",
    labelDrill: "{lang} · lee en voz alta",
    labelScene: "{lang} · — es la otra persona",

    /* cheat-sheet */
    refPocket: "Tarjeta de bolsillo",
    refPocketFoot: "Copia estas doce en papel. A un teléfono se le acaba la batería; a una tarjeta, no.",
    refNumbers: "Números",
    refTrouble: "Emergencias",
    refHear: "Palabras que vas a oír",
    colSay: "Se dice",
    colMeans: "Significado",
  },

  stages: [
    { /* 0 */
      tag: "hora 0",
      title: "Triaje: lo que dan estas horas",
      payoff: "No vas a aprender {lang} en tres días. Nadie lo logra. Lo que sí puedes es volverte alguien a quien la gente puede ayudar: unas cien frases dichas con claridad, unos cuantos moldes de frase, los números y el valor para usarlos. Esta etapa pone el reloj y las reglas.",
      concepts: ["recordar, no releer", "siempre en voz alta", "dormir es estudiar", "el teléfono, de respaldo"],
      walk: [
        "**Dilo todo en voz alta.** Esto lo tiene que aprender tu boca, no solo tus ojos. Susurra si hace falta; leer en silencio no cuenta.",
        "**Ponte a prueba en lugar de releer.** Tapa el lado en {lang}, dilo a partir del significado y luego comprueba. Cada mazo de abajo tiene un botón para ocultarlo.",
        "**Rondas cortas y espaciadas.** Veinticinco minutos de estudio, cinco de descanso. Vuelve a cada mazo tres veces: justo después, unas horas más tarde y antes de dormir.",
        "**Duerme la noche completa.** Las palabras nuevas se fijan en la memoria mientras duermes. Desvelarte te cuesta más de lo que te dan esas horas.",
        "**Prepara tu teléfono ahora.** Descarga un paquete de traducción sin conexión y un mapa sin conexión mientras todavía tengas internet. Es tu respaldo, no tu plan: las baterías se acaban y en los mostradores hay ruido.",
      ],
      exercise: "1. Elige tu reloj arriba: 24, 48 o 72 horas.\n2. Escribe en papel lo que de verdad necesitas: dónde duermes, cómo llegas, qué tienes que comprar, a quién tienes que ver.\n3. Descarga el paquete de traducción sin conexión y el mapa sin conexión del lugar al que vas.\n4. Métete una tarjeta y un bolígrafo en el bolsillo. Irás llenando la tarjeta sobre la marcha.",
      drills: [
        "Di en voz alta, en tu propio idioma, las cinco situaciones que más probablemente te van a tocar. Esas deciden qué estudias primero.",
        "Pon un temporizador de 25 minutos. Úsalo en todas las rondas de hoy.",
        "Cuéntale a alguien que estás haciendo esto. Al final vas a querer tener con quién ensayar.",
      ],
      note: "¿Por qué tan pocas frases? Cien frases que dices sin pensar valen más que mil que solo reconoces. Bajo estrés recurres a lo automático, así que todo el plan consiste en volver automático un conjunto pequeño.",
    },
    { /* 1 */
      tag: "horas 1 a 3",
      title: "Primero los sonidos, luego los letreros",
      payoff: "Una frase dicha con los sonidos equivocados es una frase que nadie entiende. Dos horas dedicadas a cómo suena el {lang}, y a los letreros que tienes que poder leer, se recuperan en cada frase que venga después.",
      concepts: ["vocales", "acento y ritmo", "los sonidos difíciles", "letreros de supervivencia"],
      exercise: "1. Lee las líneas de arriba en voz alta, despacio, tres veces.\n2. Grábate con el teléfono y escúchate una vez. Corrige el sonido que más se aleja.\n3. Si los mazos de abajo muestran botones de reproducción, escucha y copia el ritmo.\n4. Copia en tu tarjeta de bolsillo los letreros de supervivencia de las notas.",
      drills: [
        "Di cada línea a media velocidad y luego a velocidad normal. Lento y claro se entiende; rápido y borroso, no.",
        "Exagera el ritmo de cada palabra. Se siente ridículo, y es lo que vuelve reconocible la palabra.",
        "Habla encima de la voz: reproduce una frase y dila al mismo tiempo, no después.",
      ],
      note: "Vas a conservar tu acento, y está bien. Busca sonar claro, no nativo. Quien te escucha perdona la gramática equivocada mucho antes que los sonidos que no logra asociar con una palabra.",
    },
    { /* 2 */
      tag: "horas 3 a 6",
      title: "Las frases que sostienen el primer día",
      payoff: "Dieciocho frases cubren saludar, agradecer, disculparte, no entender, preguntar el precio, encontrar un baño y pedir ayuda. Solo con ellas puedes pasar un día, porque cada una invita a la otra persona a ayudarte.",
      concepts: ["saludar y agradecer", "no entiendo", "dónde, cuánto", "ayuda"],
      exercise: "1. Abre el mazo de abajo y di las dieciocho en voz alta, leyendo.\n2. Oculta el lado en {lang}. Di cada una a partir de su significado y toca para comprobar.\n3. Anota en tu tarjeta de bolsillo las que fallaste y repite solo esas.\n4. Vuelve en tres horas, y otra vez antes de dormir. Tres pasadas cortas, no una larga.",
      drills: [
        "Saluda, pregunta el precio de algo que tengas en el escritorio, da las gracias y despídete, sin mirar.",
        "Di la frase de no entender y la de más despacio, una tras otra, hasta que salgan como un solo gesto.",
        "Señala tres objetos y di cada vez la frase de “este, por favor”.",
      ],
      note: "La frase más valiosa de la lista es la de no entender, dicha con calma y pronto. Convierte una conversación que vas perdiendo en una en la que la otra persona habla más despacio, señala y escribe.",
    },
    { /* 3 */
      tag: "horas 6 a 8",
      title: "Números, dinero y señalar",
      payoff: "Precios, andenes, números de habitación, horarios: casi todo lo que te dice un desconocido es un número. Aprende del uno al diez, las decenas, cien y mil, y aprende a pasar un bolígrafo cuando el número llega demasiado rápido.",
      concepts: ["del 1 al 10", "decenas y centenas", "el precio", "tarjeta o efectivo"],
      exercise: "1. Cuenta del uno al diez en voz alta y luego hacia atrás.\n2. Lee en voz alta todos los números que veas a tu alrededor: precios, el reloj, tu número de teléfono dígito por dígito.\n3. Di el precio de cinco cosas en la moneda local, usando decenas y centenas.\n4. Practica la jugada: preguntas el precio, no lo captas, pides que te lo escriban.",
      drills: [
        "Di tu número de teléfono dígito por dígito.",
        "Di la fecha de hoy y la hora como números sueltos.",
        "Alguien dice un precio demasiado rápido. ¿Cuáles son tus dos frases?",
      ],
      note: "Si el número es largo, no hace falta que lo digas. Escríbelo en la calculadora del teléfono y voltea la pantalla. Eso se entiende en todas partes.",
    },
    { /* 4 */
      tag: "horas 24 a 27",
      title: "Moldes que hacen cien frases",
      payoff: "Una frase es una sola oración. Un molde es una oración con un hueco: quisiera ___, dónde está ___, tiene ___. Aprende el molde una vez y cada sustantivo que aprendas, o que señales, se convierte en una oración.",
      concepts: ["quisiera ___", "dónde está ___", "tiene ___", "necesito ___", "¿se puede?"],
      exercise: "1. Di cada molde en voz alta con tres palabras distintas en el hueco.\n2. ¿No tienes la palabra? Señala y usa el molde con “esto”. Sigue funcionando.\n3. Escribe diez sustantivos que de verdad vas a necesitar (tu hotel, tu medicina, tu parada) y búscalos ahora, mientras tienes tiempo.\n4. Recorre todos los moldes con esos diez sustantivos.",
      drills: [
        "Pregunta dónde están tres lugares.",
        "Pide tres cosas con cortesía.",
        "Di que necesitas una cosa y luego que no quieres otra.",
      ],
      note: "No estudies tablas de verbos esta semana. Un molde cortés bien dicho vale más que un verbo que sabes conjugar de seis maneras y no encuentras mientras la fila espera detrás de ti.",
    },
    { /* 5 */
      tag: "horas 27 a 30",
      title: "Comida, transporte y una cama",
      payoff: "Hay tres cosas que se repiten cada día de un viaje: comer, llegar a algún lado y dormir en algún lado. Cada una sigue un guion, y un guion se puede ensayar.",
      concepts: ["pedir y pagar", "boletos", "taxi", "registro en el hotel", "alergias"],
      exercise: "1. Ensaya en voz alta el guion del restaurante, desde que te sientas hasta que pagas.\n2. Ensaya la compra de un boleto a un lugar al que de verdad vas a ir.\n3. Ensaya el registro en el hotel: reservación, nombre, una noche.\n4. Si tienes una alergia o sigues una dieta, escribe esa frase en tu tarjeta en {lang}, grande y clara. Enseña la tarjeta. No confíes en poder decirla.",
      drills: [
        "Pide agua y pide la cuenta.",
        "Dile a un conductor que pare aquí.",
        "Di que tienes una reservación y da tu nombre.",
      ],
      note: "Para todo lo que afecte tu salud, como alergias y medicinas, una tarjeta escrita en {lang} es mejor que hablar. En cuanto puedas, pide que la revise alguien que domine el idioma o un farmacéutico. Aquí un error pesa más que en cualquier otra parte.",
    },
    { /* 6 */
      tag: "horas 30 a 33",
      title: "Entender la respuesta",
      payoff: "Preguntar es la mitad fácil. La respuesta vuelve rápido y con palabras que no estudiaste. No puedes aprender a entenderlo todo, así que aprende las pocas palabras de las que están hechas las respuestas y aprende a preguntar de modo que te respondan en corto.",
      concepts: ["izquierda, derecha, derecho", "hoy, mañana", "abierto, cerrado", "preguntas de sí o no"],
      exercise: "1. Oculta el lado del significado en el mazo y traduce cada palabra conforme la lees.\n2. Pide a una persona que diga las palabras en desorden, o usa el botón de reproducción. Señala a la izquierda, a la derecha o al frente según las oigas.\n3. Convierte las preguntas abiertas en preguntas de sí o no: en vez de ¿dónde está la estación?, di ¿la estación, por aquí? y señala con la mano.\n4. Practica el ciclo de reparación: repita por favor, más despacio por favor, escríbalo por favor.",
      drills: [
        "Escucha “izquierda” y “derecha” diez veces en desorden y señala cada vez.",
        "Haz una pregunta que solo se pueda responder con sí o no.",
        "Repite lo que entendiste: “¿a la izquierda y luego derecho?”. Repetirlo atrapa los errores.",
      ],
      note: "Escucha la palabra que conoces, no la oración. En la respuesta a “¿dónde está la estación?”, lo único que importa es izquierda, derecha, derecho, cerca y lejos. Lo demás es relleno que puedes ignorar.",
    },
    { /* 7 */
      tag: "horas 48 a 51",
      title: "Personas: cortesía y charla",
      payoff: "Para el tercer día ya te encuentras dos veces con las mismas personas: quien te hospeda, un colega, la persona del mostrador. Un saludo con el nivel adecuado de cortesía, tu nombre, de dónde eres y por qué estás aquí convierten un trámite en buena voluntad, y la buena voluntad te consigue ayuda.",
      concepts: ["formal por defecto", "nombre y origen", "por qué estás aquí", "gracias y respuestas"],
      exercise: "1. Arma tu presentación de treinta segundos: saludo, nombre, de dónde eres, por qué estás aquí, mucho gusto.\n2. Dila en voz alta hasta que te salga en menos de treinta segundos y sin notas.\n3. Aprende qué se responde a “gracias” y a “¿cómo está?”.\n4. Ensáyala con una persona si puedes. El contacto visual cambia cómo se siente.",
      drills: [
        "Preséntate en cuatro oraciones.",
        "Saluda a alguien por la mañana y luego por la noche.",
        "Alguien te da las gracias. Responde.",
      ],
      note: "Si dudas, sé formal. Demasiada cortesía suena un poco tiesa. Demasiada confianza puede sonar grosera, y no sabrás cuál de las dos cosas hiciste.",
    },
    { /* 8 */
      tag: "horas 51 a 53",
      title: "Problemas: salud, policía, objetos perdidos",
      payoff: "Ojalá nunca uses este mazo, y justo por eso tiene que ser automático. Bajo estrés no vas a armar oraciones. Vas a decir lo que ensayaste.",
      concepts: ["médico, ambulancia", "me duele aquí", "pérdida y robo", "números de emergencia"],
      exercise: "1. Di cada frase del mazo en voz alta, dos veces.\n2. Escribe en tu tarjeta: el número de emergencias local, la dirección donde te hospedas en {lang}, un nombre y un número de contacto, tus alergias y medicinas.\n3. Busca la dirección y el teléfono de tu embajada o consulado y guárdalos sin conexión.\n4. Ensaya una escena: te sientes mal, pides un médico, señalas dónde te duele.",
      drills: [
        "Pídele a alguien que llame a una ambulancia.",
        "Di que te robaron el teléfono.",
        "Di “déjeme en paz” con firmeza y fuerte. El volumen es parte de la frase.",
      ],
      note: "En una emergencia real, usa cualquier idioma y cualquier gesto, y llama al número. Los operadores de emergencias muchas veces pueden conseguir un intérprete o a alguien que hable inglés. Este mazo acorta los primeros treinta segundos. No sustituye la ayuda profesional.",
    },
    { /* 9 */
      tag: "horas 53 a 56",
      title: "Prueba final: un día completo, en voz alta",
      payoff: "Hasta ahora todo fueron piezas. Ahora recorre un día entero en {lang}, de la mañana a la noche, en voz alta y sin notas. Lo que se rompa aquí es lo que arreglas antes de necesitarlo de verdad.",
      concepts: ["ensayo general", "sin notas", "tarjeta de bolsillo", "después de la hora 72"],
      exercise: "1. Lee el día de arriba en voz alta una vez, con el texto.\n2. Recórrelo otra vez sin mirar. Marca cada línea en la que te detuviste.\n3. Corrige solo las líneas marcadas y recórrelo una tercera vez.\n4. Termina tu tarjeta de bolsillo: las doce frases que más fallas, tus números, tus líneas de emergencia.\n5. Sal y úsalo. Empieza por la conversación real más fácil que encuentres: compra una botella de agua.",
      drills: [
        "Recorre las escenas en desorden: saludar, comprar, comer, viajar, registrarte, pedir ayuda.",
        "Pide a alguien que te responda con palabras del mazo “palabras que vas a oír” y reacciona a ellas.",
        "Haz el día completo en voz baja en un lugar público. Superar la vergüenza es parte del entrenamiento.",
      ],
      note: "Después de la hora 72, sigue con el mismo método y amplíalo: diez palabras nuevas al día, sacadas de lo que necesitaste y no tenías, repasadas las mismas tres veces. Las palabras que te faltaron en una situación real son las que se quedan.",
    },
  ],

  /* the head start a Spanish speaker has with each language */
  head: {
    ja: "**Tu ventaja por hablar español:** la pronunciación. Las cinco vocales japonesas son casi exactamente las del español, y las sílabas japonesas son abiertas (consonante más vocal), como muchas del español. Lee las líneas romanizadas como si fueran español, con estos ajustes: la `h` se aspira, como una j suave; la `j` es la j inglesa (“dy”); la `z` zumba, no es una s; la `y` siempre es consonante; y la `r` siempre es el toque simple de `pero`, nunca la rr de `perro`. Una raya sobre la vocal (`ō`) significa que dura el doble. Los préstamos vienen del inglés, no del español: `hoteru`, `takushī`, `kōhī`.",
    ru: "**Tu ventaja por hablar español:** la `р` rusa es tu r, simple o vibrante, y las vocales básicas se parecen a las tuyas, así que tu acento arranca con ventaja sobre el de quien habla inglés. El ruso no tiene artículos ni “ser” o “estar” en presente, y por eso suena a español de telegrama: `Где туалет?` es literalmente “¿Dónde baño?”. El acento cambia de sílaba de una palabra a otra, como en español, pero nunca se escribe, así que apréndelo con cada palabra. Una costumbre que tienes que agregar: la `о` sin acento se dice a. En cuanto puedas leer cirílico, ya conoces `ресторан`, `такси`, `паспорт`, `банк`, `телефон`.",
    pt: "**Tu ventaja por hablar español:** ya puedes leer casi todo el portugués, y te van a entender buena parte de tu español si hablas despacio. Tu trabajo es el sonido, no el vocabulario: vocales nasales, una `o` final que se dice u, y `de` / `te`, que en Brasil se dicen “yi” / “chi”. Conversiones rápidas: el `-ción` del español se vuelve `-ção`, `-dad` se vuelve `-dade`, `ll-` muchas veces se vuelve `ch-` (`llave` → `chave`, `lluvia` → `chuva`) y `h-` muchas veces se vuelve `f-` (`hacer` → `fazer`, `hablar` → `falar`). Falsos amigos: `esquisito` significa raro, `apelido` es un apodo, `embaraçada` es avergonzada, `puxar` es jalar, `polvo` es un pulpo, `borracha` es una goma de borrar y `oficina` es un taller (una oficina es `escritório`).",
  },

  tips: {
    ja: {
      shape: [
        "De los idiomas de esta guía, el japonés es el más difícil de leer y, si hablas español, uno de los más fáciles de pronunciar. En tres días vas a hablar a partir de texto romanizado y a reconocer un puñado de letreros; leer llega mucho después.",
        "Las frases hechas hacen casi todo el trabajo. El japonés tiene una frase lista para casi cada momento cotidiano, y la gente las usa tal como aparecen aquí.",
        "Sáltate esta semana: los kanji que no sean letreros de supervivencia, las formas verbales informales y los contadores. Las formas corteses `-masu` y `desu` de esta guía sirven con cualquier desconocido.",
      ],
      sounds: [
        "**Cinco vocales cortas y puras:** `a i u e o`, casi las mismas del español. Una raya sobre la vocal (`ō`, `ū`) significa que dura el doble. La duración cambia la palabra, así que alárgala: `arigatō`.",
        "**Cada sílaba dura lo mismo** y ninguna lleva acento. Di `a-ri-ga-tō` plano y parejo, sin sílaba fuerte. Resiste la costumbre del español de cargar la penúltima.",
        "**`r`** es siempre el toque suave de la r de `pero`, nunca la rr de `perro`, ni siquiera al principio de palabra: `roku`. **`f`** es un soplo suave entre los dos labios, sin tocar los dientes. **`g`** siempre es dura, como en “gato”, también antes de e, i: `genki` se dice “guenki”. **`sh`** es el “shhh” de pedir silencio.",
        "**Una consonante doble es una pausa mínima:** `kippu` es ki, pausa, pu. **`n`** al final de sílaba es un tiempo aparte: `su-mi-ma-se-n`.",
        "**`u` e `i` muchas veces casi no suenan** junto a `s`, `k`, `t` y `h`: `desu` suena “des”, `-masu` suena “mas” y `shite`, “shte”.",
      ],
      reading: [
        "La partícula `は` se escribe “ha” y se dice `wa`; `を` se dice `o`. Las líneas romanizadas ya muestran lo que hay que decir.",
        "Letreros que debes conocer: `出口` salida, `入口` entrada, `駅` estación, `円` yen, `男` hombres, `女` mujeres, `お手洗い` o `トイレ` baño, `禁止` prohibido, `押` empuje, `引` jale, `営業中` abierto, `準備中` todavía no abre.",
        "Si el tercer día te sobran horas, aprende katakana: los menús y las palabras extranjeras se escriben con él, y muchas son inglés disfrazado (`コーヒー` kōhī, café; `ホテル` hoteru, hotel).",
      ],
      numbers: [
        "Los números son regulares: 11 es `jū-ichi` (diez-uno), 20 es `ni-jū` (dos-diez), 25 es `ni-jū-go`. El cuatro y el siete tienen dos lecturas cada uno; `yon` y `nana` son las seguras.",
        "Los números grandes se agrupan de diez mil en diez mil: `ichi-man` es 10 000, así que 30 000 yenes son `san-man en`. El precio casi siempre aparece en la pantalla de la caja, así que lee las cifras.",
      ],
      frames: [
        "**El verbo va al final** y el hueco al principio: `___ o kudasai` (___, por favor), `___ wa doko desu ka` (___, ¿dónde está?).",
        "**`ka` al final hace la pregunta.** El orden de las palabras no cambia: `arimasu` es “hay” y `arimasu ka` es “¿hay?”.",
        "**Unas palabritas después del sustantivo marcan su función:** `wa` el tema, `o` lo que recibe la acción, `ni` el destino, `de` el medio (no es el “de” español). Déjalas exactamente como están en los moldes.",
        "**Omite “yo” y “tú”.** Como en español, el verbo solo basta: `Wakarimasen` es una oración completa. Decirle `anata` (tú, usted) a un desconocido suena brusco; usa su nombre más `-san`, o nada.",
      ],
      eating: [
        "Llama al personal con `Sumimasen!`, dicho en voz alta de un lado al otro del local; es normal y es lo que se espera. Puedes señalar el menú, o la comida de muestra del aparador, y decir `Kore o onegai shimasu`.",
        "En Japón no se deja propina. Paga en la caja junto a la puerta, pon el dinero en la bandejita y di `Gochisōsama deshita` al salir.",
      ],
      hearing: [
        "Un “no” directo es raro. `Chotto…` (un poco…), una aspiración entre dientes o `muzukashii desu` (es difícil) quieren decir que no. Los brazos cruzados o los índices cruzados significan que no se puede.",
        "`Hai` significa “te escucho” tantas veces como significa “sí”. Confirma todo lo importante repitiéndolo con `… desu ka`.",
      ],
      polite: [
        "`Sumimasen` son tres frases en una: disculpe, perdón y gracias por la molestia. Si dudas, dilo.",
        "Añade `-san` al nombre de los demás (`Tanaka-san`), nunca al tuyo. Los saludos y los agradecimientos van con una pequeña inclinación de cabeza.",
        "`Onegai shimasu` pide algo y `arigatō gozaimasu` lo agradece. `Daijōbu desu` significa “está bien” y, con un pequeño gesto de la mano, “no, gracias”.",
      ],
      trouble: [
        "Números de emergencia en Japón: **110** policía, **119** ambulancia y bomberos. Un `kōban` (`交番`) es un pequeño puesto de policía de barrio; ahí los agentes dan indicaciones y reciben reportes de objetos perdidos.",
        "Lo que se pierde muy a menudo alguien lo entrega. Pregunta en la oficina de la estación o en el `kōban` más cercano antes de darlo por perdido.",
      ],
    },

    ru: {
      shape: [
        "El ruso parece más difícil de empezar de lo que es: el alfabeto se aprende en una tarde, y después casi todas las palabras se dicen más o menos como se escriben.",
        "La dificultad real son las terminaciones. Los sustantivos cambian sus últimas letras según su función en la oración. Te vas a equivocar y te van a entender igual; esta guía da frases completas para que las terminaciones ya vengan bien.",
        "Sáltate esta semana: los casos, el aspecto verbal y los verbos de movimiento. El alfabeto sí apréndelo, porque sin él no puedes leer un mapa del metro.",
      ],
      sounds: [
        "**El acento lo es todo.** En cada palabra hay una sílaba fuerte, y las líneas romanizadas la marcan con una tilde, como en español: `spasíbo`. El texto ruso normal no la marca, así que apréndela junto con la palabra.",
        "**Una `o` sin acento se dice a:** `хорошо` es “jarashó” y `спасибо` es “spasíba”. Una `е` sin acento tira hacia i.",
        "**`ы`** (escrita `y` en las líneas romanizadas) no existe en español: di una i con la lengua echada hacia atrás y sin redondear los labios: `вы`, `четыре`. **`х`** (`kh`) es la j española de “jamón”.",
        "**El signo blando `ь`** (un apóstrofo en las líneas romanizadas) suaviza la consonante anterior, como si la siguiera una i brevísima: `пять`. **`ж`** (`zh`) no existe en español: es el “shhh” de pedir silencio, pero con voz, como la j francesa de “bonjour”. **`щ`** (`shch`) es una sh larga y suave.",
        "**Las consonantes se amontonan y algunas se callan:** `Здравствуйте` se dice “ZDRAST-vui-tie”, con la primera `в` muda, y sin meter una e delante: no es “esdrast”. La `г` de `сегодня` se dice v.",
      ],
      reading: [
        "Aprende hoy las 33 letras. Amigas: `А К М О Т` se ven y suenan como esperas. Falsas amigas: `В` es v (con los dientes sobre el labio, no una b), `Н` es n, `Р` es r, `С` es s, `У` es u, `Х` es kh, tu j. Formas nuevas: `Б` b, `Г` g (siempre dura), `Д` d, `Ж` zh, `З` z (zumba, no es una s), `И` i, `Л` l, `П` p, `Ф` f, `Ц` ts, `Ч` ch, `Ш` sh, `Я` ya, `Ю` yu.",
        "Letreros que debes conocer: `ВЫХОД` salida, `ВХОД` entrada, `МЕТРО` metro, `КАССА` taquilla o caja, `ТУАЛЕТ` baño (`М` hombres, `Ж` mujeres), `ОТКРЫТО` abierto, `ЗАКРЫТО` cerrado, `АПТЕКА` farmacia, `ОТ СЕБЯ` empuje, `НА СЕБЯ` jale.",
        "Muchas palabras son internacionales en cuanto las puedes leer: `ресторан`, `такси`, `аэропорт`, `паспорт`, `банк`, `кафе`.",
      ],
      numbers: [
        "Después de un número, el sustantivo cambia de terminación (`1 рубль`, `2 рубля`, `5 рублей`). Ignóralo esta semana: di el número y el sustantivo en cualquier forma.",
        "Del 11 al 19 terminan en `-надцать` (`двенадцать`, 12) y las decenas en `-дцать` o `-десят` (`тридцать`, 30; `пятьдесят`, 50). `Сорок` (40) y `девяносто` (90) son irregulares.",
      ],
      frames: [
        "**No hay “un” ni “el”, ni “es” o “está” en presente:** `Где туалет?` es literalmente “¿Dónde baño?” y `Это вокзал` es “Esto estación”.",
        "**Tener es `У меня есть ___`**, literalmente “junto a mí hay”. Para preguntarle a un desconocido, di `У вас есть ___?` Para negar un verbo, pon `не` delante: `не понимаю`.",
        "**`Можно?`** (¿se puede?) es la palabra suelta más útil del ruso. Señala un asiento, una puerta, un plato o tu cámara y dila. La respuesta es `можно` (sí) o `нельзя` (no se puede).",
        "**Una pregunta son las mismas palabras con la voz subiendo** en la palabra clave, como en español: `Это метро.` y `Это метро?`",
      ],
      eating: [
        "Pide la cuenta con `Счёт, пожалуйста`. En los restaurantes se acostumbra una propina de alrededor del 10 %, que no viene incluida.",
        "`Пожалуйста` significa por favor, aquí tiene y de nada. Lo vas a oír mucho más de lo que lo vas a decir.",
      ],
      hearing: [
        "Las respuestas cortas son normales y no son groseras: `Да`, `Нет`, `Не знаю` (no sé), `Прямо` (todo derecho). Puede que los desconocidos sonrían menos de lo que acostumbras; eso no dice nada sobre qué tan dispuestos están a ayudar.",
        "Pon atención a `направо`, `налево`, `прямо`, `рядом` (aquí cerca), `далеко` (lejos) y `нет` o `нету` (no hay).",
      ],
      polite: [
        "**`Вы`** es el “usted” y el único trato correcto con desconocidos y con cualquier persona mayor. `Ты`, el “tú”, es para amigos y niños. Las frases de esta guía usan `вы`.",
        "`Здравствуйте` es el saludo neutro para cualquier hora del día. `Привет` es solo para amigos.",
        "Los verbos en pasado que hablan de ti cambian según tu género, algo que el español no hace: `я потерял` si eres hombre, `я потеряла` si eres mujer. Los mazos muestran las dos formas.",
      ],
      trouble: [
        "Número de emergencias en Rusia: **112** desde cualquier teléfono. El **103** comunica directo con la ambulancia y el **102** con la policía. Otros países donde se habla ruso tienen sus propios números, así que verifícalos.",
        "Lleva siempre tu pasaporte, o una copia junto con la de tus documentos de entrada. La policía puede pedírtelos.",
      ],
    },

    pt: {
      shape: [
        "Esta guía enseña portugués de Brasil. Se entiende en Portugal, Angola y Mozambique, aunque el acento de Portugal es más rápido y se come las vocales.",
        "Leído, el portugués es casi español; oído, es otra cosa: vocales nasales, sonidos suaves que el español no tiene y finales que se apagan. Dedica tus horas a los sonidos; la gramática ya casi la traes.",
        "Sáltate esta semana: los tiempos verbales y las formas de `tu`. El género de los sustantivos casi siempre coincide con el español, y cuando no (`a viagem`, `o leite`) te entienden igual. `Você` se conjuga como “usted” y, con las formas de esta guía, sirve con todo el mundo en Brasil.",
      ],
      sounds: [
        "**Vocales nasales:** `ã`, `õ` y cualquier vocal antes de una `m` o `n` que cierra la sílaba se dicen por la nariz, y la m o la n no se pronuncia. El español no las tiene. `Não` es un “nau” nasal, `sim` un “si” nasal y `bem` un “bei” nasal.",
        "**Una `o` final suena u y una `e` final suena i:** `obrigado` es “obrigadu” y `noite` es “nóichi”.",
        "**En casi todo Brasil, `t` y `d` antes del sonido i se vuelven ch y una y fuerte** (la j inglesa de “jeans”): `noite` “nóichi”, `dia` “yía”, `de` “yi”.",
        "**`nh`** es la ñ (`banheiro`) y **`lh`** es una l fundida con una i, como el “li” de “aliado” dicho rápido (`trabalho`). **`ch`** y casi siempre **`x`** suenan “sh”, el sonido de pedir silencio; la `ch` nunca es la ch española. **`j`**, y **`g` antes de `e` o `i`**, son ese mismo sonido con voz, como la j francesa de “bonjour”, nunca la j española: `hoje`, `longe`.",
        "**`r`** al principio de palabra, y **`rr`**, suenan en Brasil como una j suave: `reserva` empieza con “je” y `Rio` es “Jíu”. Una sola `r` entre vocales es la r de `pero`. **`ç`** es s. Una `s` entre vocales zumba como una abeja, igual que la `z`: `reserva`, `Brasil`. **`l`** al final de sílaba suena u: `Brasil` termina en “íu”.",
      ],
      reading: [
        "Los acentos marcan la sílaba fuerte, como en español, y además el timbre de la vocal: `á é ó` abiertas, `â ê ô` cerradas, `ã õ` nasales. Sin acento, la sílaba fuerte suele ser la penúltima.",
        "Letreros que debes conocer: `SAÍDA` salida, `ENTRADA` entrada, `EMPURRE` empuje, `PUXE` jale (se parece a “empuje” y significa lo contrario), `ABERTO` abierto, `FECHADO` cerrado, `BANHEIRO` o `SANITÁRIOS` baños, `PROIBIDO` prohibido.",
      ],
      numbers: [
        "Además de `um` y `uma`, el dos también tiene femenino: `dois` y `duas`. `Cem` es exactamente 100, igual que “cien”; por encima pasa a `cento`, y lleva `e`: `cento e vinte`.",
        "Al dictar teléfonos y códigos, los brasileños dicen `meia` (media, de media docena) en lugar de `seis`. En los precios, `1.000` es mil y `1,50` es uno cincuenta: el punto y la coma van al revés que en México y otros países que usan punto decimal.",
      ],
      frames: [
        "**`Tem`** hace tres trabajos: “¿tiene?”, “¿hay?” y “hay”. `Tem wi-fi?` `Tem.` Es la palabra más útil de Brasil.",
        "**Para decir que sí, repite el verbo en vez de decir `sim`:** `Tem água?` `Tem.` `Você fala inglês?` `Falo.` Lo vas a oír todo el tiempo.",
        "**Para negar, `não` va antes del verbo, igual que en español:** `Não entendo`, `Não quero`. Los brasileños suelen agregar un segundo `não` al final: `Não quero, não`.",
        "**`Eu queria`** (literalmente “yo quería”) es la forma cortés de pedir, como “quisiera”; `eu quero` es directo, pero no grosero en una tienda. **`Onde fica ___?`** es el “¿dónde queda?” natural para lugares.",
      ],
      eating: [
        "La cuenta suele incluir un 10 % de servicio (`serviço`). Se acostumbra pagarlo y no se espera nada más. Pídela con `A conta, por favor`.",
        "Brasil dice `banheiro`, `cardápio`, `celular` y `ônibus` (baño, carta, celular y autobús). Portugal dice `casa de banho`, `ementa`, `telemóvel` y `autocarro`.",
      ],
      hearing: [
        "Los brasileños acortan las palabras, como el español coloquial con “'tá” y “pa'”: `está` se vuelve `tá`, `para` se vuelve `pra`, `você` se vuelve `cê`. `Tá bom`, o solo `tá`, quiere decir “está bien”.",
        "Pon atención a `direita`, `esquerda`, `em frente` o `reto` (todo derecho), `perto` (cerca), `longe` (lejos), `ali` (allá) y `não tem` (no hay).",
      ],
      polite: [
        "**“Gracias” concuerda con quien habla:** un hombre dice `obrigado` y una mujer dice `obrigada`, sin importar con quién hablen.",
        "`Você` es el trato de todos los días en Brasil: no suena tan formal como “usted”. Con personas mayores y en situaciones formales, di `o senhor` a un hombre y `a senhora` a una mujer.",
        "`Tudo bem?` es la pregunta y también la respuesta: “¿Todo bien?” “Todo bien.” `Oi` es el hola de todos los días; `Olá` es un poco más formal.",
      ],
      trouble: [
        "Números de emergencia en Brasil: **190** policía, **192** ambulancia, **193** bomberos. En Portugal: **112**.",
        "Grita `Socorro!` para pedir ayuda, igual que en español. Una `farmácia` puede orientarte con problemas menores, y en las ciudades grandes muchas cierran tarde.",
      ],
    },
  },
};
