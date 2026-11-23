/* =====================================================================
   Carino Learn — Survival Languages: the guide in English
   One of five reader-language packs (en, es, pt-BR, ja, ru). This is the
   only Learn module whose content is translated, because its readers are
   by definition not all English speakers. The other packs follow this
   file key for key; a missing key falls back to the English here.

   Text goes through the platform's tiny markdown: `code` and **bold**
   only. `exercise` is shown as plain preformatted text, so no markup
   there. {lang} is the language being learned, {n}/{a}/{b} are numbers.

   tips.<language>.<group> are the notes about one language, shown as the
   numbered lines of a stage:
     shape → stage 0   sounds, reading → 1   numbers → 3   frames → 4
     eating → 5        hearing → 6           polite → 7    trouble → 8
   head.<language> is the head start this reader's own language gives.
   ===================================================================== */

window.SURVIVAL_L10N = window.SURVIVAL_L10N || {};
window.SURVIVAL_L10N["en"] = {
  langs: { es: "Spanish", ja: "Japanese", ru: "Russian", pt: "Portuguese" },

  ui: {
    title: "Survival Languages",
    tag: "24 · 48 · 72 hours",
    blurb: "Spanish, Japanese, Russian or Portuguese against the clock: about a hundred phrases, a handful of sentence frames and a plan for each day.",
    intro:
      "In one, two or three days you land, start a job or meet a family, and you do not speak the language. " +
      "This is the plan for the hours you have: **what to learn first, what to skip, and how to make it stick**. " +
      "Pick the language and your clock below. The first 24 hours make you someone people can help, the next 24 " +
      "let you get things done, and the last 24 let you deal with people and with trouble. " +
      "It will not make you fluent. It will make you functional.",
    tracks: [
      "First 24 hours · survive",
      "Hours 24 to 48 · get things done",
      "Hours 48 to 72 · people and problems",
    ],
    hours: "{n} h",

    /* the picker at the top */
    vizTitle: "Your language, your clock",
    vizBlurb: "Choose what you need to speak and how long you have. Every stage, phrase deck and cheat-sheet below follows the language you pick, and the timetable follows your clock.",
    iNeed: "I need to speak",
    iHave: "I have",
    clock: "{n} hours",
    dayHead: "Hours {a} to {b}",
    review: "Review every deck aloud, missed phrases first",
    reviewTime: "30 min",
    sleep: "Sleep 7 to 8 hours",
    stop24: "With 24 hours, stop after stage 3. Use any hour left to repeat the decks, not to start new ones.",
    stop48: "With 48 hours, stop after stage 6 and rehearse those scenes aloud, without notes.",
    slack: "The other hours are for eating, travelling and resting. Do not fill them with more study.",
    total: "{n} hours of study",
    ticksNote: "Your ticks are kept separately for each language.",
    voiceYes: "Play buttons use a {lang} voice installed on this device. Nothing is sent anywhere.",
    voiceNo: "This device has no {lang} voice installed, so there are no play buttons. Everything else works the same.",

    /* the phrase decks */
    deckTitles: {
      2: "Deck: the core eighteen",
      3: "Deck: numbers and money",
      4: "Deck: the frames",
      5: "Deck: food, transport, a bed",
      6: "Deck: words you will hear",
      7: "Deck: people",
      8: "Deck: trouble",
    },
    deckBlurb: "Read each one aloud. Then hide one side and test yourself: tap a card to check your answer.",
    hideTarget: "Hide {lang}",
    hideMeaning: "Hide meaning",
    shuffle: "Shuffle",
    play: "Play",
    count: "{n} phrases",

    /* labels on the text block of each stage */
    labelPlan: "the plan",
    labelDrill: "{lang} · read aloud",
    labelScene: "{lang} · — is the other person",

    /* cheat-sheet */
    refPocket: "Pocket card",
    refPocketFoot: "Copy these twelve onto paper. A phone can run out of battery; a card cannot.",
    refNumbers: "Numbers",
    refTrouble: "Emergencies",
    refHear: "Words you will hear",
    colSay: "Say it",
    colMeans: "Meaning",
  },

  stages: [
    { /* 0 */
      tag: "hour 0",
      title: "Triage: what these hours can buy",
      payoff: "You will not learn {lang} in three days. Nobody does. What you can do is become someone people can help: about a hundred phrases said clearly, a few sentence frames, the numbers, and the nerve to use them. This stage sets the clock and the rules.",
      concepts: ["recall, not rereading", "aloud, always", "sleep is study", "phone as backup"],
      walk: [
        "**Say everything aloud.** Your mouth has to learn this, not only your eyes. Whisper if you must; silent reading does not count.",
        "**Test yourself instead of rereading.** Cover the {lang} side, say it from the meaning, then check. Each deck below has a hide button for this.",
        "**Short rounds, spaced out.** Twenty-five minutes on, five off. Come back to each deck three times: right after, a few hours later, and before sleep.",
        "**Sleep the full night.** New words are fixed in memory while you sleep. An all-nighter costs more than the hours it gives.",
        "**Set up your phone now.** Download an offline translation pack and an offline map while you still have a connection. It is your backup, not your plan: batteries die and counters are noisy.",
      ],
      exercise: "1. Pick your clock above: 24, 48 or 72 hours.\n2. Write your real needs on paper: where you sleep, how you get there, what you must buy, who you must meet.\n3. Download the offline translation pack and the offline map for where you are going.\n4. Put a card and a pen in your pocket. You will fill the card as you go.",
      drills: [
        "Say out loud, in your own language, the five situations you are most likely to face. Those decide what you study first.",
        "Set a timer for 25 minutes. Use it for every round today.",
        "Tell one person you are doing this. You will want someone to rehearse with at the end.",
      ],
      note: "Why so few phrases? A hundred phrases you can say without thinking beat a thousand you can only recognise. Under stress you fall back on what is automatic, so the whole plan is about making a small set automatic.",
    },
    { /* 1 */
      tag: "hours 1 to 3",
      title: "Sounds first, then signs",
      payoff: "A phrase said with the wrong sounds is a phrase nobody understands. Two hours on how {lang} sounds, and on the signs you must be able to read, pay back on every sentence after it.",
      concepts: ["vowels", "stress and rhythm", "the hard sounds", "survival signs"],
      exercise: "1. Read the lines above aloud, slowly, three times.\n2. Record yourself on your phone and listen once. Fix the one sound that is furthest off.\n3. If the decks below show play buttons, listen and copy the rhythm.\n4. Copy the survival signs from the notes onto your pocket card.",
      drills: [
        "Say each line at half speed, then at normal speed. Slow and clear is understood; fast and blurred is not.",
        "Exaggerate the rhythm of each word. It feels silly, and it is what makes the word recognisable.",
        "Shadowing: play a phrase and say it along with the voice, not after it.",
      ],
      note: "You will keep an accent, and that is fine. Aim for clear, not for native. Listeners forgive wrong grammar much faster than sounds they cannot map to a word.",
    },
    { /* 2 */
      tag: "hours 3 to 6",
      title: "The phrases that carry the first day",
      payoff: "Eighteen phrases cover greeting, thanking, apologising, not understanding, asking the price, finding a toilet and calling for help. With these alone you can get through a day, because every one of them invites the other person to help you.",
      concepts: ["greet and thank", "I don't understand", "where, how much", "help"],
      exercise: "1. Open the deck below and say all eighteen aloud, reading.\n2. Hide the {lang} side. Say each one from its meaning, then tap to check.\n3. Mark the ones you missed on your pocket card and repeat only those.\n4. Come back in three hours, and again before sleep. Three short passes, not one long one.",
      drills: [
        "Greet, ask the price of something on your desk, thank and say goodbye, without looking.",
        "Say the phrase for not understanding and the phrase for slower, one after the other, until they come out as one move.",
        "Point at three objects and say the phrase for 'this one, please' each time.",
      ],
      note: "The most valuable phrase on the list is the one for not understanding, said calmly and early. It turns a conversation you are losing into one where the other person slows down, points and writes.",
    },
    { /* 3 */
      tag: "hours 6 to 8",
      title: "Numbers, money and pointing",
      payoff: "Prices, platforms, room numbers, times: most of what strangers tell you is a number. Learn one to ten, the tens, a hundred and a thousand, and learn to hand over a pen when the number comes too fast.",
      concepts: ["1 to 10", "tens and hundreds", "the price", "card or cash"],
      exercise: "1. Count from one to ten aloud, then backwards.\n2. Read aloud every number you can see around you: prices, the clock, your phone number digit by digit.\n3. Say the price of five things in the local currency, using tens and hundreds.\n4. Practise the move: ask the price, fail to catch it, ask them to write it down.",
      drills: [
        "Say your phone number digit by digit.",
        "Say today's date and the time as plain numbers.",
        "Someone says a price too fast. What are your two phrases?",
      ],
      note: "When the number is long you do not have to say it. Type it on your phone's calculator and turn the screen around. That is understood everywhere.",
    },
    { /* 4 */
      tag: "hours 24 to 27",
      title: "Frames that make a hundred sentences",
      payoff: "A phrase is one sentence. A frame is a sentence with a hole in it: I'd like ___, where is ___, do you have ___. Learn the frame once and every noun you pick up, or point at, becomes a sentence.",
      concepts: ["I'd like ___", "where is ___", "do you have ___", "I need ___", "may I?"],
      exercise: "1. Say each frame aloud with three different words in the hole.\n2. No word for it? Point, and use the frame with 'this'. It still works.\n3. Write ten nouns you will really need (your hotel, your medicine, your stop) and look them up now, while you have time.\n4. Run every frame with those ten nouns.",
      drills: [
        "Ask where three places are.",
        "Ask politely for three things.",
        "Say you need one thing, then that you do not want another.",
      ],
      note: "Do not study verb tables this week. One polite frame said correctly is worth more than a verb you can conjugate six ways and cannot find while a queue waits behind you.",
    },
    { /* 5 */
      tag: "hours 27 to 30",
      title: "Food, transport and a bed",
      payoff: "Three transactions repeat every day of a trip: eating, getting somewhere and sleeping somewhere. Each one follows a script, and a script can be rehearsed.",
      concepts: ["order and pay", "tickets", "taxi", "check-in", "allergies"],
      exercise: "1. Rehearse the restaurant script aloud, from sitting down to paying.\n2. Rehearse buying a ticket to a place you will really go.\n3. Rehearse checking in: reservation, name, one night.\n4. If you have an allergy or a diet, write that sentence on your card in {lang}, large and clear. Show the card. Do not rely on saying it.",
      drills: [
        "Order water and ask for the bill.",
        "Tell a driver to stop here.",
        "Say you have a reservation and give your name.",
      ],
      note: "For anything that affects your health, such as allergies and medicines, a written card in {lang} beats speech. Have it checked by a fluent speaker or a pharmacist when you can. A mistake here matters more than anywhere else.",
    },
    { /* 6 */
      tag: "hours 30 to 33",
      title: "Understanding the answer",
      payoff: "Asking is the easy half. The answer comes back fast, in words you did not study. You cannot learn to understand everything, so learn the few words answers are made of, and learn to shape questions so the answers are short.",
      concepts: ["left, right, straight", "today, tomorrow", "open, closed", "yes or no questions"],
      exercise: "1. Hide the meaning side of the deck and translate each word as you read it.\n2. Have a person, or the play button, say the words in random order. Point left, right or straight as you hear them.\n3. Turn open questions into yes or no questions: not 'where is the station?' but 'the station, this way?' with your hand.\n4. Practise the repair loop: repeat please, slower please, write it please.",
      drills: [
        "Hear 'left' and 'right' ten times in random order and point each time.",
        "Ask a question that can only be answered yes or no.",
        "Say back what you understood: 'left, then straight?' Repeating it catches mistakes.",
      ],
      note: "Listen for the one word you know, not for the sentence. In a reply to 'where is the station', the only parts that matter are left, right, straight, near and far. The rest is padding you can ignore.",
    },
    { /* 7 */
      tag: "hours 48 to 51",
      title: "People: politeness and small talk",
      payoff: "By day three you meet the same people twice: the host, the colleague, the person at the counter. A greeting at the right level of politeness, your name, where you are from and why you are here turn a transaction into goodwill, and goodwill gets you help.",
      concepts: ["formal by default", "name and origin", "why you are here", "thanks and replies"],
      exercise: "1. Build your thirty-second introduction: greeting, name, where you are from, why you are here, nice to meet you.\n2. Say it aloud until it takes under thirty seconds without notes.\n3. Learn the reply to 'thank you' and to 'how are you'.\n4. Rehearse it with a person if you can. Eye contact changes how it feels.",
      drills: [
        "Introduce yourself in four sentences.",
        "Greet someone in the morning, then in the evening.",
        "Someone thanks you. Answer.",
      ],
      note: "When unsure, be formal. Too polite sounds a little stiff. Too familiar can sound rude, and you will not know which one you did.",
    },
    { /* 8 */
      tag: "hours 51 to 53",
      title: "Trouble: health, police, lost things",
      payoff: "You hope never to use this deck, which is exactly why it has to be automatic. Under stress you will not build sentences. You will say what you rehearsed.",
      concepts: ["doctor, ambulance", "it hurts here", "lost and stolen", "emergency numbers"],
      exercise: "1. Say every phrase in the deck aloud, twice.\n2. Write on your card: the local emergency number, the address where you are staying in {lang}, a contact name and number, your allergies and medicines.\n3. Find the address and phone of your embassy or consulate and save them offline.\n4. Rehearse one scene: you are ill, you ask for a doctor, you point to where it hurts.",
      drills: [
        "Ask someone to call an ambulance.",
        "Say your phone was stolen.",
        "Say 'leave me alone' firmly and loudly. Volume is part of the phrase.",
      ],
      note: "In a real emergency use any language and any gesture, and call the number. Emergency operators can often bring in an interpreter or an English speaker. This deck shortens the first thirty seconds. It does not replace professional help.",
    },
    { /* 9 */
      tag: "hours 53 to 56",
      title: "Capstone: one full day, aloud",
      payoff: "Everything so far was pieces. Now run a whole day in {lang}, morning to night, aloud and without notes. Whatever breaks here is what you fix before you need it for real.",
      concepts: ["dress rehearsal", "no notes", "pocket card", "after hour 72"],
      exercise: "1. Read the day above aloud once, with the text.\n2. Run it again without looking. Mark every line where you stopped.\n3. Fix only the marked lines, then run it a third time.\n4. Finish your pocket card: the twelve phrases you miss most, your numbers, your emergency lines.\n5. Go and use it. Start with the easiest real conversation you can find: buy a bottle of water.",
      drills: [
        "Run the scenes in random order: greet, buy, eat, travel, check in, ask for help.",
        "Have someone answer you with words from the 'words you will hear' deck, and react to them.",
        "Do the whole day quietly in a public place. Getting over the embarrassment is part of the training.",
      ],
      note: "After hour 72, keep the same method and widen it: ten new words a day, taken from what you needed and did not have, reviewed the same three times. The words you were missing in a real situation are the ones that stick.",
    },
  ],

  /* the head start an English speaker has with each language */
  head: {
    es: "**Your head start from English:** thousands of shared words. English words in -tion are usually `-ción` (`información`, `reservación`), -ty is `-dad` (`universidad`), and -al stays (`hospital`, `animal`). Guess, say it with Spanish vowels, and you will often be right. Two traps: `embarazada` means pregnant, not embarrassed, and `constipado` means having a cold.",
    ja: "**Your head start from English:** almost nothing looks familiar, but modern Japanese is full of English loanwords reshaped to Japanese sounds: `hoteru` hotel, `takushī` taxi, `kōhī` coffee, `toire` toilet, `kādo` card, `basu` bus. If you lack a word, say the English one slowly with a vowel after each consonant. It works surprisingly often.",
    ru: "**Your head start from English:** more than the alphabet suggests. Once you can read Cyrillic, `ресторан`, `такси`, `паспорт`, `телефон`, `аэропорт`, `туалет`, `банк` and `доктор` are words you already know. Your main job in the first hours is the alphabet.",
    pt: "**Your head start from English:** many shared words. English -tion is usually `-ção` (`informação`, `estação`), -ty is `-dade` (`cidade`, `universidade`), and -al stays (`hospital`). If you know any Spanish, Portuguese will read as familiar and sound foreign. Two traps: `puxe` on a door means pull, and `pretender` means to intend.",
  },

  tips: {
    es: {
      shape: [
        "Spanish is the friendliest of the four for a beginner: it is written the way it is said, and people in most Spanish-speaking countries are patient with learners.",
        "This guide uses Latin American Spanish. In Spain you will hear `vosotros` and a lisped `c` and `z`; everything here is still understood there.",
        "Skip this week: verb tenses, the subjunctive and the gender of nouns. Get a gender wrong and you are still understood.",
      ],
      sounds: [
        "**Five vowels, always the same:** `a e i o u`, roughly ah, eh, ee, oh, oo. Never weaken them and never glide them, even at the end of a word.",
        "**Stress** falls on the second-to-last syllable when a word ends in a vowel, `n` or `s`, and on the last one otherwise. A written accent overrides the rule: `habitación`.",
        "**`h` is silent** (`hola`, `hoy`). **`j`**, and **`g` before `e` or `i`**, are a strong breathy h: `lejos`.",
        "**`ll` and `y`** sound like the y in 'yes'. **`ñ`** is the ny in 'canyon': `mañana`, `baño`.",
        "**`r`** is one quick tap of the tongue, like the middle of American 'butter'; **`rr`** and an `r` at the start of a word are rolled. **`qu`** is a plain k: `izquierda`. **`z`**, and **`c` before `e` or `i`**, are s in Latin America: `gracias`.",
      ],
      reading: [
        "Questions and exclamations open with an upside-down mark: `¿…?` and `¡…!`. In speech a question is often just a rising tone on the same words.",
        "Signs to know: `SALIDA` exit, `ENTRADA` entrance, `EMPUJE` push, `JALE` or `TIRE` pull, `ABIERTO` open, `CERRADO` closed, `BAÑOS` or `ASEOS` toilets, `PROHIBIDO` forbidden.",
      ],
      numbers: [
        "From 31 to 99, numbers are built by adding: `treinta y cinco` is thirty and five. `Cien` is exactly 100; above that it becomes `ciento`: `ciento veinte`.",
        "Prices are often said without the currency. Spain and most of South America write `1.000` for a thousand and `1,50` for one and a half; Mexico writes `1,000` and `1.50`.",
      ],
      frames: [
        "**Drop the pronoun.** `Quiero` already means 'I want'; `yo quiero` is only for emphasis.",
        "**To negate, put `no` before the verb:** `No quiero`, `No entiendo`.",
        "**`Quisiera`** is the polite 'I would like'; `quiero` is a plain 'I want'. Use `quisiera` with strangers.",
        "**`Hay`** (said like the English word 'eye') means both 'there is' and 'there are', and `¿Hay…?` asks it: `¿Hay wifi?`",
      ],
      eating: [
        "Staff will not bring the bill until you ask: `La cuenta, por favor`. Tipping varies: 10 to 15 % is expected in Mexico, while in Spain a little change is enough.",
        "A ticket is a `boleto` in Latin America and a `billete` in Spain. `Reservación` is the Mexican word and `reserva` the one used in Spain; both are understood everywhere.",
      ],
      hearing: [
        "Fast Spanish runs words together. In the Caribbean, Andalusia and many coastal areas the `s` at the end of a syllable is dropped, so `gracias` can sound like 'gracia'.",
        "Filler you can ignore: `pues`, `este`, `bueno`, `o sea`. Words that matter: `aquí`, `allá`, `derecha`, `izquierda`, and `derecho` (straight on), which is one letter away from `derecha` (right). Check with your hand.",
      ],
      polite: [
        "**`Usted`** is the formal 'you' and the safe default with strangers, older people and officials. The phrases in this guide use it.",
        "People greet when they walk into a shop, a lift or a waiting room: `Buenos días` until midday, `Buenas tardes` until dark, `Buenas noches` after that.",
        "Words that describe you change with your gender: `perdido` for a man, `perdida` for a woman. The decks show both.",
      ],
      trouble: [
        "Emergency number: **112** in Spain, **911** in Mexico and several other Latin American countries. Others differ, so check the number for the country you are in and write it on your card.",
        "A `farmacia` can advise on minor problems; look for the green cross. The `farmacia de guardia` is the one that stays open at night.",
      ],
    },

    ja: {
      shape: [
        "Japanese is the hardest of the four to read and one of the easiest to pronounce. In three days you will speak from romanised text and recognise a handful of signs; reading comes much later.",
        "Set phrases do most of the work. Japanese has a ready-made phrase for almost every everyday moment, and people use them exactly as written here.",
        "Skip this week: kanji beyond the survival signs, casual verb forms and counters. The polite `-masu` and `desu` forms in this guide are right for every stranger.",
      ],
      sounds: [
        "**Five short, pure vowels:** `a i u e o`. A line over a vowel (`ō`, `ū`) means hold it for twice the time. Length changes the word, so hold it: `arigatō`.",
        "**Every syllable gets the same beat** and no syllable is stressed. Say `a-ri-ga-tō` flat and even, with no strong syllable.",
        "**`r`** is one light tap, somewhere between an English r, l and d. **`f`** is a soft breath through both lips. **`g`** is always hard, as in 'go'.",
        "**A doubled consonant is a tiny pause:** `kippu` is ki, pause, pu. **`n`** at the end of a syllable is a beat of its own: `su-mi-ma-se-n`.",
        "**`u` and `i` often go almost silent** next to `s`, `k`, `t` and `h`: `desu` sounds like 'dess', `-masu` like 'mass', `shite` like 'shte'.",
      ],
      reading: [
        "The particle `は` is written 'ha' and said `wa`; `を` is said `o`. The romanised lines already show what to say.",
        "Signs to know: `出口` exit, `入口` entrance, `駅` station, `円` yen, `男` men, `女` women, `お手洗い` or `トイレ` toilet, `禁止` forbidden, `押` push, `引` pull, `営業中` open, `準備中` not open yet.",
        "With hours to spare on day three, learn katakana: menus and foreign words are written in it, and many are English in disguise (`コーヒー` kōhī, coffee; `ホテル` hoteru, hotel).",
      ],
      numbers: [
        "Numbers are regular: 11 is `jū-ichi` (ten-one), 20 is `ni-jū` (two-ten), 25 is `ni-jū-go`. Four and seven have two readings each; `yon` and `nana` are the safe ones.",
        "Big numbers are grouped by ten thousand: `ichi-man` is 10,000, so 30,000 yen is `san-man en`. The price is nearly always shown on the till display, so read the digits.",
      ],
      frames: [
        "**The verb comes last** and the hole comes first: `___ o kudasai` (___, please), `___ wa doko desu ka` (___, where is it?).",
        "**`ka` at the end makes a question.** The word order does not change: `arimasu` is 'there is', `arimasu ka` is 'is there?'",
        "**Small words after a noun mark its job:** `wa` the topic, `o` the thing acted on, `ni` the destination, `de` the means. Keep them exactly as in the frames.",
        "**Leave out 'I' and 'you'.** `Wakarimasen` is a full sentence. Saying `anata` (you) to a stranger sounds blunt; use their name plus `-san`, or nothing.",
      ],
      eating: [
        "Call staff with `Sumimasen!`, said aloud across the room; it is normal and expected. Pointing at the menu or at the model food in the window with `Kore o onegai shimasu` is fine.",
        "There is no tipping in Japan. Pay at the till by the door, put the money on the small tray, and say `Gochisōsama deshita` as you leave.",
      ],
      hearing: [
        "A direct 'no' is rare. `Chotto…` (a little…), a drawn-in breath or `muzukashii desu` (it is difficult) all mean no. Crossed arms or crossed index fingers mean not possible.",
        "`Hai` means 'I am listening' as often as it means 'yes'. Confirm anything important by repeating it back with `… desu ka`.",
      ],
      polite: [
        "`Sumimasen` is three phrases in one: excuse me, sorry, and thank you for your trouble. When in doubt, say it.",
        "Add `-san` to other people's names (`Tanaka-san`), never to your own. A small bow of the head goes with greetings and thanks.",
        "`Onegai shimasu` asks for something and `arigatō gozaimasu` thanks for it. `Daijōbu desu` means 'it's fine' and, with a small wave of the hand, 'no thank you'.",
      ],
      trouble: [
        "Emergency numbers in Japan: **110** police, **119** ambulance and fire. A `kōban` (`交番`) is a small neighbourhood police box; officers there give directions and take reports of lost property.",
        "Lost things are very often handed in. Ask at the station office or the nearest `kōban` before you assume something is gone.",
      ],
    },

    ru: {
      shape: [
        "Russian looks harder than it is to start: the alphabet takes an afternoon, and after that most words are said roughly as written.",
        "The real difficulty is endings. Nouns change their last letters according to their role in the sentence. You will get them wrong and still be understood; this guide gives whole phrases so the endings are already right.",
        "Skip this week: cases, verb aspect and verbs of motion. Do learn the alphabet, because you cannot read a metro map without it.",
      ],
      sounds: [
        "**Stress is everything.** One syllable in each word is strong, and the romanised lines mark it with an accent: `spasíbo`. Normal Russian text does not mark it, so learn it with the word.",
        "**An unstressed `o` is said like a:** `хорошо` is 'kharashó' and `спасибо` is 'spasíba'. An unstressed `е` drifts toward i.",
        "**`ы`** (written `y` in the romanised lines) is like the i in 'bit' with the tongue pulled back: `вы`, `четыре`. **`х`** (`kh`) is the ch in Scottish 'loch'.",
        "**The soft sign `ь`** (an apostrophe in the romanised lines) softens the consonant before it, as if a tiny y followed: `пять`. **`ж`** (`zh`) is the s in 'measure'. **`щ`** (`shch`) is a long, soft sh.",
        "**Consonants pile up and some go quiet:** `Здравствуйте` is said 'ZDRAST-vuy-tye', with the first `в` silent. The `г` in `сегодня` is said v.",
      ],
      reading: [
        "Learn the 33 letters today. Friends: `А К М О Т` look and sound as you expect. False friends: `В` is v, `Н` is n, `Р` is r, `С` is s, `У` is u, `Х` is kh. New shapes: `Б` b, `Г` g, `Д` d, `Ж` zh, `З` z, `И` i, `Л` l, `П` p, `Ф` f, `Ц` ts, `Ч` ch, `Ш` sh, `Я` ya, `Ю` yu.",
        "Signs to know: `ВЫХОД` exit, `ВХОД` entrance, `МЕТРО` metro, `КАССА` ticket office or till, `ТУАЛЕТ` toilet (`М` men, `Ж` women), `ОТКРЫТО` open, `ЗАКРЫТО` closed, `АПТЕКА` pharmacy, `ОТ СЕБЯ` push, `НА СЕБЯ` pull.",
        "Many words are international once you can read them: `ресторан`, `такси`, `аэропорт`, `паспорт`, `банк`, `кафе`.",
      ],
      numbers: [
        "After a number the noun changes its ending (`1 рубль`, `2 рубля`, `5 рублей`). Ignore that this week: say the number and the noun in any form.",
        "The teens end in `-надцать` (`двенадцать`, 12) and the tens in `-дцать` or `-десят` (`тридцать`, 30; `пятьдесят`, 50). `Сорок` (40) and `девяносто` (90) are irregular.",
      ],
      frames: [
        "**No 'a' or 'the', and no 'is' in the present:** `Где туалет?` is literally 'Where toilet?' and `Это вокзал` is 'This station'.",
        "**To have is `У меня есть ___`**, literally 'by me there is'. To ask a stranger, say `У вас есть ___?` To negate a verb, put `не` before it: `не понимаю`.",
        "**`Можно?`** (may I, is it allowed?) is the most useful single word in Russian. Point at a seat, a door, a dish or your camera and say it. The answer is `можно` (yes) or `нельзя` (not allowed).",
        "**A question is the same words with a rising tone** on the key word: `Это метро.` and `Это метро?`",
      ],
      eating: [
        "Ask for the bill with `Счёт, пожалуйста`. A tip of about 10 % is usual in restaurants and is not included.",
        "`Пожалуйста` means please, here you are, and you're welcome. You will hear it far more often than you say it.",
      ],
      hearing: [
        "Short answers are normal and are not rude: `Да`, `Нет`, `Не знаю` (I don't know), `Прямо` (straight on). Strangers may smile less than you are used to; it says nothing about how helpful they will be.",
        "Listen for `направо`, `налево`, `прямо`, `рядом` (close by), `далеко` (far), and `нет` or `нету` (there isn't any).",
      ],
      polite: [
        "**`Вы`** is the formal 'you' and the only correct one for strangers and anyone older. `Ты` is for friends and children. The phrases in this guide use `вы`.",
        "`Здравствуйте` is the neutral hello for any time of day. `Привет` is for friends only.",
        "Past-tense verbs about yourself change with your gender: `я потерял` for a man, `я потеряла` for a woman. The decks show both.",
      ],
      trouble: [
        "Emergency number in Russia: **112** from any phone. **103** reaches the ambulance directly and **102** the police. Other Russian-speaking countries have their own numbers, so check.",
        "Carry your passport, or a copy of it and of your entry documents, at all times. Police can ask to see them.",
      ],
    },

    pt: {
      shape: [
        "This guide teaches Brazilian Portuguese. It is understood in Portugal, Angola and Mozambique, though the accent in Portugal is faster and swallows vowels.",
        "Portuguese reads almost like Spanish and sounds quite different: nasal vowels, soft sh and zh sounds, and endings that fade. Spend your sound hours here; the grammar can wait.",
        "Skip this week: verb tenses, the `tu` forms and the gender of nouns. `Você` with the verb forms in this guide works for everyone in Brazil.",
      ],
      sounds: [
        "**Nasal vowels:** `ã`, `õ`, and any vowel before an `m` or `n` that closes the syllable, are said through the nose, and the m or n itself is not pronounced. `Não` is a nasal 'now', `sim` a nasal 'see', `bem` a nasal 'bay'.",
        "**A final `o` sounds like u and a final `e` like i:** `obrigado` is 'obrigadu' and `noite` is 'noy-chee'.",
        "**In most of Brazil, `t` and `d` before an i sound become ch and j:** `noite` 'noy-chee', `dia` 'jee-a', `de` 'jee'.",
        "**`nh`** is the ny in 'canyon' (`banheiro`) and **`lh`** is the lli in 'million' (`trabalho`). **`ch`** and usually **`x`** are sh. **`j`**, and **`g` before `e` or `i`**, are the s in 'measure': `hoje`, `longe`.",
        "**`r`** at the start of a word, and **`rr`**, are a breathy h in Brazil: `reserva` is 'heh-ZEHR-va' and `Rio` is 'HEE-u'. A single `r` between vowels is a tap. **`ç`** is s. **`l`** at the end of a syllable sounds like w: `Brasil` is 'bra-ZEEW'.",
      ],
      reading: [
        "Accents mark stress and the quality of the vowel: `á é ó` open, `â ê ô` closed, `ã õ` nasal. Without an accent, stress is usually on the second-to-last syllable.",
        "Signs to know: `SAÍDA` exit, `ENTRADA` entrance, `EMPURRE` push, `PUXE` pull (it looks like 'push' and means the opposite), `ABERTO` open, `FECHADO` closed, `BANHEIRO` or `SANITÁRIOS` toilets, `PROIBIDO` forbidden.",
      ],
      numbers: [
        "One and two have feminine forms: `um` and `uma`, `dois` and `duas`. `Cem` is exactly 100; above that it becomes `cento`: `cento e vinte`.",
        "Brazilians say `meia` (half, as in half a dozen) instead of `seis` when reading out phone numbers and codes. In prices, `1.000` is a thousand and `1,50` is one and a half.",
      ],
      frames: [
        "**`Tem`** does three jobs: do you have, is there, and there is. `Tem wi-fi?` `Tem.` It is the most useful word in Brazil.",
        "**Say yes by repeating the verb, not with `sim`:** `Tem água?` `Tem.` `Você fala inglês?` `Falo.` You will hear this constantly.",
        "**To negate, put `não` before the verb:** `Não entendo`, `Não quero`. Brazilians often add a second `não` at the end: `Não quero, não`.",
        "**`Eu queria`** (literally 'I wanted') is the polite way to ask; `eu quero` is direct but not rude in a shop. **`Onde fica ___?`** is the natural 'where is' for places.",
      ],
      eating: [
        "The bill usually includes a 10 % service charge (`serviço`). Paying it is customary and nothing more is expected. Ask with `A conta, por favor`.",
        "Brazil says `banheiro`, `cardápio`, `celular` and `ônibus`. Portugal says `casa de banho`, `ementa`, `telemóvel` and `autocarro`.",
      ],
      hearing: [
        "Brazilians shorten words: `está` becomes `tá`, `para` becomes `pra`, `você` becomes `cê`. `Tá bom`, or just `tá`, means OK.",
        "Listen for `direita`, `esquerda`, `em frente` or `reto` (straight on), `perto`, `longe`, `ali` (there), and `não tem` (there isn't any).",
      ],
      polite: [
        "**Thank you agrees with the speaker:** a man says `obrigado` and a woman says `obrigada`, whoever they are talking to.",
        "`Você` is the everyday 'you' in Brazil. With older people and in formal situations say `o senhor` to a man and `a senhora` to a woman.",
        "`Tudo bem?` is both the question and the answer: 'All well?' 'All well.' `Oi` is the everyday hello; `Olá` is a little more formal.",
      ],
      trouble: [
        "Emergency numbers in Brazil: **190** police, **192** ambulance, **193** fire. In Portugal: **112**.",
        "Shout `Socorro!` to call for help. A `farmácia` can advise on minor problems, and in big cities many stay open late.",
      ],
    },
  },
};
