/* =====================================================================
   Carino Learn — course data: Survival Languages
   One phrase table for the whole module. Every phrase is written in the
   four languages taught (es, ja, ru, pt) and in English, so the same row
   is both the lesson (the column of the language being learned) and its
   meaning (the column of the reader's own language).

     key: { en, es, pt, ja: [text, rōmaji], ru: [text, transliteration], g? }

   - `___` is a hole the learner fills.
   - `g` overrides the meaning: a string for every reader (digits), or an
     object per reader language when the row names its own language.
   - Rōmaji is Hepburn with macrons. Russian is transliterated with the
     stressed vowel accented; where spelling misleads (г said v, что said
     shto) it follows the sound.
   - Spanish is Latin American, Portuguese is Brazilian. The polite forms
     (usted, você, -masu, вы) are used throughout.
   Scenes, decks and the pocket card below are lists of keys.
   ===================================================================== */

window.SURVIVAL_DATA = {
  phrases: {
    /* ---- deck 2: the core eighteen ---- */
    hello:        { en: "Hello", es: "Hola", pt: "Olá", ja: ["こんにちは", "Konnichiwa"], ru: ["Здравствуйте", "Zdrástvuyte"] },
    thanks:       { en: "Thank you", es: "Gracias", pt: "Obrigado (obrigada)", ja: ["ありがとうございます", "Arigatō gozaimasu"], ru: ["Спасибо", "Spasíbo"] },
    please:       { en: "Please", es: "Por favor", pt: "Por favor", ja: ["お願いします", "Onegai shimasu"], ru: ["Пожалуйста", "Pozháluysta"] },
    excuse:       { en: "Excuse me", es: "Disculpe", pt: "Com licença", ja: ["すみません", "Sumimasen"], ru: ["Извините", "Izviníte"] },
    yes:          { en: "Yes", es: "Sí", pt: "Sim", ja: ["はい", "Hai"], ru: ["Да", "Da"] },
    no:           { en: "No", es: "No", pt: "Não", ja: ["いいえ", "Iie"], ru: ["Нет", "Nyet"] },
    nounderstand: { en: "I don't understand", es: "No entiendo", pt: "Não entendo", ja: ["わかりません", "Wakarimasen"], ru: ["Я не понимаю", "Ya ne ponimáyu"] },
    english:      { en: "Do you speak English?", es: "¿Habla inglés?", pt: "Você fala inglês?", ja: ["英語を話せますか", "Eigo o hanasemasu ka"], ru: ["Вы говорите по-английски?", "Vy govoríte po-anglíyski?"] },
    slower:       { en: "Slower, please", es: "Más despacio, por favor", pt: "Mais devagar, por favor", ja: ["もう少しゆっくりお願いします", "Mō sukoshi yukkuri onegai shimasu"], ru: ["Помедленнее, пожалуйста", "Pomédlenneye, pozháluysta"] },
    bathroom:     { en: "Where is the bathroom?", es: "¿Dónde está el baño?", pt: "Onde fica o banheiro?", ja: ["トイレはどこですか", "Toire wa doko desu ka"], ru: ["Где туалет?", "Gde tualét?"] },
    howmuch:      { en: "How much is it?", es: "¿Cuánto cuesta?", pt: "Quanto custa?", ja: ["いくらですか", "Ikura desu ka"], ru: ["Сколько стоит?", "Skól'ko stóit?"] },
    thisone:      { en: "This one, please", es: "Este, por favor", pt: "Este, por favor", ja: ["これをお願いします", "Kore o onegai shimasu"], ru: ["Вот это, пожалуйста", "Vot éto, pozháluysta"] },
    help:         { en: "Help!", es: "¡Ayuda!", pt: "Socorro!", ja: ["助けて！", "Tasukete!"], ru: ["Помогите!", "Pomogíte!"] },
    needhelp:     { en: "I need help", es: "Necesito ayuda", pt: "Preciso de ajuda", ja: ["助けてください", "Tasukete kudasai"], ru: ["Мне нужна помощь", "Mne nuzhná pómoshch'"] },
    myname:       { en: "My name is ___", es: "Me llamo ___", pt: "Meu nome é ___", ja: ["___です", "___ desu"], ru: ["Меня зовут ___", "Menyá zovút ___"] },
    write:        { en: "Can you write it down?", es: "¿Puede escribirlo?", pt: "Pode escrever?", ja: ["書いてもらえますか", "Kaite moraemasu ka"], ru: ["Напишите, пожалуйста", "Napishíte, pozháluysta"] },
    bye:          { en: "Goodbye", es: "Adiós", pt: "Tchau", ja: ["さようなら", "Sayōnara"], ru: ["До свидания", "Do svidániya"] },
    notwell:      { en: "I don't speak English well", es: "No hablo bien español", pt: "Não falo bem português", ja: ["日本語があまり話せません", "Nihongo ga amari hanasemasen"], ru: ["Я плохо говорю по-русски", "Ya plókho govoryú po-rússki"],
                    g: { en: "I don't speak the language well", es: "No hablo bien el idioma", pt: "Não falo bem o idioma", ja: "この言葉はあまり話せません", ru: "Я плохо говорю на этом языке" } },

    /* ---- deck 3: numbers and money ---- */
    n1:    { en: "One", es: "Uno", pt: "Um", ja: ["いち", "Ichi"], ru: ["Один", "Odín"], g: "1" },
    n2:    { en: "Two", es: "Dos", pt: "Dois", ja: ["に", "Ni"], ru: ["Два", "Dva"], g: "2" },
    n3:    { en: "Three", es: "Tres", pt: "Três", ja: ["さん", "San"], ru: ["Три", "Tri"], g: "3" },
    n4:    { en: "Four", es: "Cuatro", pt: "Quatro", ja: ["よん", "Yon"], ru: ["Четыре", "Chetýre"], g: "4" },
    n5:    { en: "Five", es: "Cinco", pt: "Cinco", ja: ["ご", "Go"], ru: ["Пять", "Pyat'"], g: "5" },
    n6:    { en: "Six", es: "Seis", pt: "Seis", ja: ["ろく", "Roku"], ru: ["Шесть", "Shest'"], g: "6" },
    n7:    { en: "Seven", es: "Siete", pt: "Sete", ja: ["なな", "Nana"], ru: ["Семь", "Sem'"], g: "7" },
    n8:    { en: "Eight", es: "Ocho", pt: "Oito", ja: ["はち", "Hachi"], ru: ["Восемь", "Vósem'"], g: "8" },
    n9:    { en: "Nine", es: "Nueve", pt: "Nove", ja: ["きゅう", "Kyū"], ru: ["Девять", "Dévyat'"], g: "9" },
    n10:   { en: "Ten", es: "Diez", pt: "Dez", ja: ["じゅう", "Jū"], ru: ["Десять", "Désyat'"], g: "10" },
    n20:   { en: "Twenty", es: "Veinte", pt: "Vinte", ja: ["にじゅう", "Nijū"], ru: ["Двадцать", "Dvádtsat'"], g: "20" },
    n50:   { en: "Fifty", es: "Cincuenta", pt: "Cinquenta", ja: ["ごじゅう", "Gojū"], ru: ["Пятьдесят", "Pyat'desyát"], g: "50" },
    n100:  { en: "One hundred", es: "Cien", pt: "Cem", ja: ["ひゃく", "Hyaku"], ru: ["Сто", "Sto"], g: "100" },
    n1000: { en: "One thousand", es: "Mil", pt: "Mil", ja: ["せん", "Sen"], ru: ["Тысяча", "Týsyacha"], g: "1000" },
    card:      { en: "Can I pay by card?", es: "¿Puedo pagar con tarjeta?", pt: "Posso pagar com cartão?", ja: ["カードで払えますか", "Kādo de haraemasu ka"], ru: ["Можно картой?", "Mózhno kártoy?"] },
    cash:      { en: "Cash", es: "Efectivo", pt: "Dinheiro", ja: ["現金", "Genkin"], ru: ["Наличные", "Nalíchnyye"] },
    expensive: { en: "It's too expensive", es: "Es muy caro", pt: "É muito caro", ja: ["高すぎます", "Takasugimasu"], ru: ["Слишком дорого", "Slíshkom dórogo"] },
    whattime:  { en: "What time?", es: "¿A qué hora?", pt: "A que horas?", ja: ["何時ですか", "Nanji desu ka"], ru: ["Во сколько?", "Vo skól'ko?"] },

    /* ---- deck 4: the frames ---- */
    f_like:     { en: "I'd like ___, please", es: "Quisiera ___, por favor", pt: "Eu queria ___, por favor", ja: ["___をください", "___ o kudasai"], ru: ["Можно ___, пожалуйста?", "Mózhno ___, pozháluysta?"] },
    f_where:    { en: "Where is ___?", es: "¿Dónde está ___?", pt: "Onde fica ___?", ja: ["___はどこですか", "___ wa doko desu ka"], ru: ["Где ___?", "Gde ___?"] },
    f_have:     { en: "Do you have ___?", es: "¿Tiene ___?", pt: "Tem ___?", ja: ["___はありますか", "___ wa arimasu ka"], ru: ["У вас есть ___?", "U vas yest' ___?"] },
    f_need:     { en: "I need ___", es: "Necesito ___", pt: "Preciso de ___", ja: ["___が必要です", "___ ga hitsuyō desu"], ru: ["Мне нужно ___", "Mne núzhno ___"] },
    f_near:     { en: "Is there ___ near here?", es: "¿Hay ___ cerca?", pt: "Tem ___ aqui perto?", ja: ["近くに___はありますか", "Chikaku ni ___ wa arimasu ka"], ru: ["Здесь рядом есть ___?", "Zdes' ryádom yest' ___?"] },
    f_going:    { en: "I'm going to ___", es: "Voy a ___", pt: "Vou para ___", ja: ["___に行きます", "___ ni ikimasu"], ru: ["Я еду в ___", "Ya yédu v ___"] },
    f_dontwant: { en: "I don't want ___", es: "No quiero ___", pt: "Não quero ___", ja: ["___はいりません", "___ wa irimasen"], ru: ["Я не хочу ___", "Ya ne khochú ___"] },
    mayi:       { en: "May I?", es: "¿Se puede?", pt: "Posso?", ja: ["いいですか", "Ii desu ka"], ru: ["Можно?", "Mózhno?"] },
    whatis:     { en: "What is this?", es: "¿Qué es esto?", pt: "O que é isto?", ja: ["これは何ですか", "Kore wa nan desu ka"], ru: ["Что это?", "Shto éto?"] },
    lost:       { en: "I'm lost", es: "Estoy perdido (perdida)", pt: "Estou perdido (perdida)", ja: ["道に迷いました", "Michi ni mayoimashita"], ru: ["Я заблудился (заблудилась)", "Ya zabludílsya (zabludílas')"] },

    /* ---- deck 5: food, transport, a bed ---- */
    table:       { en: "A table for two, please", es: "Una mesa para dos, por favor", pt: "Uma mesa para dois, por favor", ja: ["二人です", "Futari desu"], ru: ["Столик на двоих, пожалуйста", "Stólik na dvoíkh, pozháluysta"] },
    menu:        { en: "The menu, please", es: "La carta, por favor", pt: "O cardápio, por favor", ja: ["メニューをお願いします", "Menyū o onegai shimasu"], ru: ["Меню, пожалуйста", "Menyú, pozháluysta"] },
    water:       { en: "Water", es: "Agua", pt: "Água", ja: ["水", "Mizu"], ru: ["Вода", "Vodá"] },
    bill:        { en: "The bill, please", es: "La cuenta, por favor", pt: "A conta, por favor", ja: ["お会計をお願いします", "Okaikei o onegai shimasu"], ru: ["Счёт, пожалуйста", "Shchyot, pozháluysta"] },
    delicious:   { en: "It was delicious", es: "Estuvo delicioso", pt: "Estava delicioso", ja: ["ごちそうさまでした", "Gochisōsama deshita"], ru: ["Было очень вкусно", "Býlo óchen' fkúsno"] },
    allergic:    { en: "I'm allergic to ___", es: "Soy alérgico (alérgica) a ___", pt: "Sou alérgico (alérgica) a ___", ja: ["___アレルギーがあります", "___ arerugī ga arimasu"], ru: ["У меня аллергия на ___", "U menyá allergíya na ___"] },
    nomeat:      { en: "I don't eat meat", es: "No como carne", pt: "Não como carne", ja: ["肉は食べません", "Niku wa tabemasen"], ru: ["Я не ем мясо", "Ya ne yem myáso"] },
    ticket:      { en: "A ticket to ___, please", es: "Un boleto a ___, por favor", pt: "Uma passagem para ___, por favor", ja: ["___までの切符を一枚ください", "___ made no kippu o ichimai kudasai"], ru: ["Один билет до ___, пожалуйста", "Odín bilét do ___, pozháluysta"] },
    goesto:      { en: "Does this go to ___?", es: "¿Este va a ___?", pt: "Este vai para ___?", ja: ["これは___に行きますか", "Kore wa ___ ni ikimasu ka"], ru: ["Это идёт до ___?", "Éto idyót do ___?"] },
    station:     { en: "The station", es: "La estación", pt: "A estação", ja: ["駅", "Eki"], ru: ["Вокзал", "Vokzál"] },
    airport:     { en: "The airport", es: "El aeropuerto", pt: "O aeroporto", ja: ["空港", "Kūkō"], ru: ["Аэропорт", "Aeropórt"] },
    stophere:    { en: "Stop here, please", es: "Pare aquí, por favor", pt: "Pare aqui, por favor", ja: ["ここで止めてください", "Koko de tomete kudasai"], ru: ["Остановите здесь, пожалуйста", "Ostanovíte zdes', pozháluysta"] },
    reservation: { en: "I have a reservation", es: "Tengo una reservación", pt: "Tenho uma reserva", ja: ["予約しています", "Yoyaku shite imasu"], ru: ["У меня бронь", "U menyá bron'"] },
    room:        { en: "A room for one night", es: "Una habitación para una noche", pt: "Um quarto para uma noite", ja: ["一泊お願いします", "Ippaku onegai shimasu"], ru: ["Номер на одну ночь", "Nómer na odnú noch'"] },
    wifi:        { en: "Is there Wi-Fi?", es: "¿Hay wifi?", pt: "Tem wi-fi?", ja: ["Wi-Fiはありますか", "Waifai wa arimasu ka"], ru: ["Есть вай-фай?", "Yest' vay-fáy?"] },

    /* ---- deck 6: words you will hear ---- */
    left:     { en: "Left", es: "A la izquierda", pt: "À esquerda", ja: ["左", "Hidari"], ru: ["Налево", "Nalévo"] },
    right:    { en: "Right", es: "A la derecha", pt: "À direita", ja: ["右", "Migi"], ru: ["Направо", "Naprávo"] },
    straight: { en: "Straight ahead", es: "Todo derecho", pt: "Em frente", ja: ["まっすぐ", "Massugu"], ru: ["Прямо", "Pryámo"] },
    here:     { en: "Here", es: "Aquí", pt: "Aqui", ja: ["ここ", "Koko"], ru: ["Здесь", "Zdes'"] },
    there:    { en: "There", es: "Allá", pt: "Ali", ja: ["あそこ", "Asoko"], ru: ["Там", "Tam"] },
    near:     { en: "Near", es: "Cerca", pt: "Perto", ja: ["近い", "Chikai"], ru: ["Близко", "Blízko"] },
    far:      { en: "Far", es: "Lejos", pt: "Longe", ja: ["遠い", "Tōi"], ru: ["Далеко", "Dalekó"] },
    today:    { en: "Today", es: "Hoy", pt: "Hoje", ja: ["今日", "Kyō"], ru: ["Сегодня", "Sevódnya"] },
    tomorrow: { en: "Tomorrow", es: "Mañana", pt: "Amanhã", ja: ["明日", "Ashita"], ru: ["Завтра", "Záftra"] },
    now:      { en: "Now", es: "Ahora", pt: "Agora", ja: ["今", "Ima"], ru: ["Сейчас", "Seychás"] },
    later:    { en: "Later", es: "Más tarde", pt: "Mais tarde", ja: ["あとで", "Ato de"], ru: ["Позже", "Pózzhe"] },
    open:     { en: "Open", es: "Abierto", pt: "Aberto", ja: ["開いています", "Aite imasu"], ru: ["Открыто", "Otkrýto"] },
    closed:   { en: "Closed", es: "Cerrado", pt: "Fechado", ja: ["閉まっています", "Shimatte imasu"], ru: ["Закрыто", "Zakrýto"] },
    nothave:  { en: "We don't have any", es: "No hay", pt: "Não tem", ja: ["ありません", "Arimasen"], ru: ["У нас нет", "U nas nyet"] },
    wait:     { en: "One moment", es: "Un momento", pt: "Um momento", ja: ["少々お待ちください", "Shōshō omachi kudasai"], ru: ["Подождите", "Podozhdíte"] },
    repeat:   { en: "Can you repeat that?", es: "¿Puede repetir?", pt: "Pode repetir?", ja: ["もう一度お願いします", "Mō ichido onegai shimasu"], ru: ["Повторите, пожалуйста", "Povtoríte, pozháluysta"] },
    means:    { en: "What does ___ mean?", es: "¿Qué significa ___?", pt: "O que significa ___?", ja: ["___はどういう意味ですか", "___ wa dō iu imi desu ka"], ru: ["Что значит ___?", "Shto znáchit ___?"] },

    /* ---- deck 7: people ---- */
    morning:   { en: "Good morning", es: "Buenos días", pt: "Bom dia", ja: ["おはようございます", "Ohayō gozaimasu"], ru: ["Доброе утро", "Dóbroye útro"] },
    evening:   { en: "Good evening", es: "Buenas noches", pt: "Boa noite", ja: ["こんばんは", "Konbanwa"], ru: ["Добрый вечер", "Dóbryy vécher"] },
    meet:      { en: "Nice to meet you", es: "Mucho gusto", pt: "Muito prazer", ja: ["はじめまして", "Hajimemashite"], ru: ["Очень приятно", "Óchen' priyátno"] },
    meettoo:   { en: "Nice to meet you, too", es: "Igualmente", pt: "Igualmente", ja: ["はじめまして。よろしくお願いします", "Hajimemashite. Yoroshiku onegai shimasu"], ru: ["Мне тоже очень приятно", "Mne tózhe óchen' priyátno"] },
    yourname:  { en: "What is your name?", es: "¿Cómo se llama?", pt: "Como você se chama?", ja: ["お名前は？", "Onamae wa?"], ru: ["Как вас зовут?", "Kak vas zovút?"] },
    howareyou: { en: "How are you?", es: "¿Cómo está?", pt: "Tudo bem?", ja: ["お元気ですか", "Ogenki desu ka"], ru: ["Как у вас дела?", "Kak u vas delá?"] },
    fine:      { en: "Fine, thank you", es: "Bien, gracias", pt: "Tudo bem, obrigado (obrigada)", ja: ["元気です", "Genki desu"], ru: ["Хорошо, спасибо", "Khoroshó, spasíbo"] },
    from:      { en: "I'm from ___", es: "Soy de ___", pt: "Sou de ___", ja: ["___から来ました", "___ kara kimashita"], ru: ["Я из ___", "Ya iz ___"] },
    work:      { en: "I'm here for work", es: "Estoy aquí por trabajo", pt: "Estou aqui a trabalho", ja: ["仕事で来ました", "Shigoto de kimashita"], ru: ["Я здесь по работе", "Ya zdes' po rabóte"] },
    holiday:   { en: "I'm here on holiday", es: "Estoy de vacaciones", pt: "Estou de férias", ja: ["観光で来ました", "Kankō de kimashita"], ru: ["Я здесь в отпуске", "Ya zdes' v ótpuske"] },
    welcome:   { en: "You're welcome", es: "De nada", pt: "De nada", ja: ["どういたしまして", "Dō itashimashite"], ru: ["Не за что", "Né za shto"] },
    noproblem: { en: "No problem", es: "No hay problema", pt: "Sem problema", ja: ["大丈夫です", "Daijōbu desu"], ru: ["Ничего страшного", "Nichevó stráshnovo"] },
    like:      { en: "I like it", es: "Me gusta", pt: "Eu gosto", ja: ["好きです", "Suki desu"], ru: ["Мне нравится", "Mne nrávitsya"] },
    cheers:    { en: "Cheers!", es: "¡Salud!", pt: "Saúde!", ja: ["乾杯！", "Kanpai!"], ru: ["За здоровье!", "Za zdoróv'ye!"] },

    /* ---- deck 8: trouble ---- */
    doctor:    { en: "I need a doctor", es: "Necesito un médico", pt: "Preciso de um médico", ja: ["医者が必要です", "Isha ga hitsuyō desu"], ru: ["Мне нужен врач", "Mne núzhen vrach"] },
    ambulance: { en: "Call an ambulance", es: "Llame a una ambulancia", pt: "Chame uma ambulância", ja: ["救急車を呼んでください", "Kyūkyūsha o yonde kudasai"], ru: ["Вызовите скорую", "Výzovite skóruyu"] },
    police:    { en: "Call the police", es: "Llame a la policía", pt: "Chame a polícia", ja: ["警察を呼んでください", "Keisatsu o yonde kudasai"], ru: ["Вызовите полицию", "Výzovite polítsiyu"] },
    hurts:     { en: "It hurts here", es: "Me duele aquí", pt: "Dói aqui", ja: ["ここが痛いです", "Koko ga itai desu"], ru: ["У меня болит здесь", "U menyá bolít zdes'"] },
    sick:      { en: "I feel sick", es: "Me siento mal", pt: "Estou passando mal", ja: ["気分が悪いです", "Kibun ga warui desu"], ru: ["Мне плохо", "Mne plókho"] },
    pharmacy:  { en: "Pharmacy", es: "Farmacia", pt: "Farmácia", ja: ["薬局", "Yakkyoku"], ru: ["Аптека", "Aptéka"] },
    hospital:  { en: "Hospital", es: "Hospital", pt: "Hospital", ja: ["病院", "Byōin"], ru: ["Больница", "Bol'nítsa"] },
    passport:  { en: "I lost my passport", es: "Perdí mi pasaporte", pt: "Perdi meu passaporte", ja: ["パスポートをなくしました", "Pasupōto o nakushimashita"], ru: ["Я потерял (потеряла) паспорт", "Ya poteryál (poteryála) pásport"] },
    stolen:    { en: "My phone was stolen", es: "Me robaron el teléfono", pt: "Roubaram meu celular", ja: ["携帯を盗まれました", "Keitai o nusumaremashita"], ru: ["У меня украли телефон", "U menyá ukráli telefón"] },
    alone:     { en: "Leave me alone", es: "Déjeme en paz", pt: "Me deixe em paz", ja: ["やめてください", "Yamete kudasai"], ru: ["Оставьте меня в покое", "Ostáv'te menyá v pokóye"] },
    fire:      { en: "Fire!", es: "¡Fuego!", pt: "Fogo!", ja: ["火事です！", "Kaji desu!"], ru: ["Пожар!", "Pozhár!"] },
    embassy:   { en: "The embassy", es: "La embajada", pt: "A embaixada", ja: ["大使館", "Taishikan"], ru: ["Посольство", "Posól'stvo"] },
    insurance: { en: "I have insurance", es: "Tengo seguro", pt: "Tenho seguro", ja: ["保険に入っています", "Hoken ni haitte imasu"], ru: ["У меня есть страховка", "U menyá yest' strakhóvka"] },
  },

  /* words dropped into a frame's hole inside a scene, already in the form
     that frame needs (Russian "воду" after "Можно", "вода" after "есть") */
  fills: {
    station:      { en: "the station",  es: "la estación",  pt: "a estação",    ja: ["駅", "eki"],          ru: ["вокзал", "vokzál"] },
    pharmacy:     { en: "the pharmacy", es: "la farmacia",  pt: "a farmácia",   ja: ["薬局", "yakkyoku"],   ru: ["аптека", "aptéka"] },
    aPharmacy:    { en: "a pharmacy",   es: "una farmacia", pt: "uma farmácia", ja: ["薬局", "yakkyoku"],   ru: ["аптека", "aptéka"] },
    embassy:      { en: "the embassy",  es: "la embajada",  pt: "a embaixada",  ja: ["大使館", "taishikan"], ru: ["посольство", "posól'stvo"] },
    waterWanted:  { en: "water",        es: "agua",         pt: "água",         ja: ["水", "mizu"],         ru: ["воду", "vódu"] },
    waterThere:   { en: "water",        es: "agua",         pt: "água",         ja: ["水", "mizu"],         ru: ["вода", "vodá"] },
  },

  /* the phrase deck shown after each stage */
  decks: {
    2: ["hello", "thanks", "please", "excuse", "yes", "no", "nounderstand", "english", "slower", "write",
        "bathroom", "howmuch", "thisone", "help", "needhelp", "myname", "notwell", "bye"],
    3: ["n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8", "n9", "n10", "n20", "n50", "n100", "n1000",
        "card", "cash", "expensive", "whattime"],
    4: ["f_like", "f_where", "f_have", "f_need", "f_near", "f_going", "f_dontwant", "mayi", "whatis", "lost"],
    5: ["table", "menu", "water", "bill", "delicious", "allergic", "nomeat", "ticket", "goesto", "station",
        "airport", "stophere", "reservation", "room", "wifi"],
    6: ["left", "right", "straight", "here", "there", "near", "far", "today", "tomorrow", "now", "later",
        "open", "closed", "nothave", "wait", "repeat", "means"],
    7: ["morning", "evening", "meet", "yourname", "howareyou", "fine", "from", "work", "holiday", "welcome",
        "noproblem", "like", "cheers"],
    8: ["doctor", "ambulance", "police", "hurts", "sick", "pharmacy", "hospital", "passport", "stolen",
        "alone", "fire", "embassy", "insurance"],
  },

  /* stage 1: lines chosen to exercise each language's own sounds */
  drill: {
    es: ["thanks", "bathroom", "howmuch", "needhelp", "left", "right", "today", "tomorrow", "far", "room", "reservation"],
    ja: ["hello", "thanks", "excuse", "bathroom", "howmuch", "ticket", "n100", "n10", "wait", "sick", "delicious"],
    ru: ["hello", "thanks", "please", "bathroom", "howmuch", "n4", "n5", "fine", "today", "needhelp", "bill"],
    pt: ["thanks", "no", "yes", "bathroom", "n1", "n3", "today", "tomorrow", "far", "right", "evening"],
  },

  /* the twelve for the paper card */
  pocket: ["hello", "thanks", "please", "excuse", "nounderstand", "slower", "write", "english",
           "bathroom", "howmuch", "thisone", "needhelp"],
  numbers: ["n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8", "n9", "n10", "n20", "n50", "n100", "n1000"],

  /* one short scene per stage: [who, ...parts]; a part is a phrase key or
     [frame key, fill key]. "them" lines are the other person. */
  scenes: {
    2: [
      ["you",  "hello", "excuse", "bathroom"],
      ["them", "there"],
      ["you",  "nounderstand", "slower"],
      ["them", "there", "right"],
      ["you",  "thanks", "bye"],
    ],
    3: [
      ["you",  "hello", "howmuch"],
      ["them", "n20"],
      ["you",  "write"],
      ["you",  "card"],
      ["them", "no", "cash"],
      ["you",  "thisone", "thanks"],
    ],
    4: [
      ["you",  "excuse", ["f_where", "station"]],
      ["them", "straight", "left"],
      ["you",  ["f_near", "aPharmacy"]],
      ["them", "yes", "there"],
      ["you",  ["f_have", "waterThere"]],
      ["them", "yes"],
      ["you",  ["f_like", "waterWanted"], "thanks"],
    ],
    5: [
      ["you",  "hello", "table"],
      ["you",  "menu", ["f_like", "waterWanted"]],
      ["you",  "nomeat", "thisone"],
      ["you",  "delicious", "bill"],
      ["you",  "card"],
      ["them", "yes"],
      ["you",  "hello", "reservation", "myname"],
      ["them", "wait"],
      ["you",  "wifi"],
    ],
    6: [
      ["you",  "excuse", ["f_where", "station"]],
      ["them", "straight", "right", "near"],
      ["you",  "repeat", "slower"],
      ["them", "straight", "right"],
      ["you",  ["f_where", "pharmacy"]],
      ["them", "closed", "tomorrow"],
      ["you",  "whattime"],
      ["them", "n9"],
      ["you",  "thanks"],
    ],
    7: [
      ["you",  "morning", "meet", "myname"],
      ["them", "meettoo"],
      ["you",  "from", "work"],
      ["you",  "notwell"],
      ["them", "noproblem"],
      ["you",  "thanks"],
      ["them", "welcome"],
    ],
    8: [
      ["you",  "help", "sick", "hurts"],
      ["them", "wait"],
      ["you",  "doctor", "ambulance"],
      ["you",  "insurance"],
      ["you",  "excuse", "stolen", "police"],
      ["you",  "passport", ["f_where", "embassy"]],
    ],
    9: [
      ["you",  "morning", ["f_like", "waterWanted"], "howmuch"],
      ["them", "n5"],
      ["you",  "card"],
      ["them", "yes"],
      ["you",  "excuse", ["f_where", "station"]],
      ["them", "straight", "left", "near"],
      ["you",  "ticket", "whattime"],
      ["them", "now"],
      ["you",  "hello", "table", "menu"],
      ["you",  "nomeat", "thisone"],
      ["you",  "delicious", "bill"],
      ["you",  "sick", ["f_near", "aPharmacy"]],
      ["them", "closed", "tomorrow"],
      ["you",  "evening", "reservation", "myname"],
      ["them", "wait"],
      ["you",  "wifi", "thanks"],
    ],
  },
};
