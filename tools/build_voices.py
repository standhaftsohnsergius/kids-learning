#!/usr/bin/env python3
"""Generate offline neural Russian voice sprites for Kids-Learning («Школа Колобка») using Silero TTS v4.

Outputs:
  web/audio/xenia.mp3     (Silero v4 speaker 'xenia' — Ксения, warm female)
  web/audio/eugene.mp3    (Silero v4 speaker 'eugene' — Евгений, friendly male)
  web/voices-data.js      (window.KBVoiceMaps with [startSec, durSec] for each clip)

Usage:
  python3 tools/build_voices.py
  python3 tools/build_voices.py --voice xenia
"""
import argparse
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
OUT_AUDIO = WEB / "audio"
OUT_DATA = WEB / "voices-data.js"
MODEL_DIR = ROOT / "build" / "models"
MODEL_PATH = MODEL_DIR / "v4_ru.pt"
MODEL_URL = "https://models.silero.ai/models/tts/ru/v4_ru.pt"

VOICES = {
    "xenia": {"speaker": "xenia"},
    "eugene": {"speaker": "eugene"},
}

SAMPLE_RATE = 24000
PAD_MS = 220
BITRATE = "24k"

NUM_WORDS = [
    "ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять",
    "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать",
    "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать", "двадцать",
]


def norm_key(text: str) -> str:
    s = str(text or "").lower()
    s = re.sub(r"[\U00010000-\U0010FFFF\u2600-\u27BF\uFE0F\u200D]", " ", s)
    s = re.sub(r"[«»„“”\"'`]", " ", s)
    s = s.replace("—", " ").replace("–", " ")
    s = re.sub(r"[.!?,;:()\[\]{}…]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def sanitize_for_silero(text: str) -> str:
    """Convert digits, ranges, and punctuation into clean Cyrillic text for Silero v4."""
    s = str(text or "")
    s = re.sub(r"[\U00010000-\U0010FFFF\u2600-\u27BF\uFE0F\u200D]", " ", s)
    s = re.sub(r"[«»„“”\"'`]", "", s)

    # Exact grammatical replacements for known ranges and counters
    replacements = [
        (r"\b3\s*[–-]\s*4\s+года\b", "три, четыре года"),
        (r"\b5\s*[–-]\s*6\s+лет\b", "пять, шесть лет"),
        (r"\b7\s*[–-]\s*8\s+лет\b", "семь, восемь лет"),
        (r"\b6\s*[–-]\s*8\s+раз\b", "шесть — восемь раз"),
        (r"\bдо\s+10\b", "до десяти"),
        (r"\bдо\s+5\b", "до пяти"),
        (r"\bдо\s+6\b", "до шести"),
        (r"\b5\s+штук\b", "пять штук"),
        (r"\b10\s+раз\b", "десять раз"),
        (r"\b8\s+раз\b", "восемь раз"),
        (r"\b6\s+раз\b", "шесть раз"),
        (r"\b3\s+раза\b", "три раза"),
        (r"\b3\s+пары\b", "три пары"),
        (r"\b4\s+пары\b", "четыре пары"),
        (r"\b4\s+кусочка\b", "четыре кусочка"),
        (r"\b6\s+кусочков\b", "шесть кусочков"),
        (r"\b9\s+кусочков\b", "девять кусочков"),
        (r"\b12\s+кусочков\b", "двенадцать кусочков"),
        (r"\b100\b", "сто"),
    ]
    for pat, rep in replacements:
        s = re.sub(pat, rep, s, flags=re.I)

    # Replace remaining standalone numbers 0..20
    def num_sub(m):
        n = int(m.group(0))
        return NUM_WORDS[n] if 0 <= n < len(NUM_WORDS) else m.group(0)

    s = re.sub(r"\b\d+\b", num_sub, s)
    s = s.replace("…", ".").replace("–", " — ")
    # Keep only Cyrillic, Silero stress '+', spaces, and gentle punctuation
    s = re.sub(r"[^а-яА-ЯёЁ\s+.,!?:—-]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_js_data() -> dict:
    """Use Node to read exact runtime content tables from web/engine.js and web/app.js."""
    script = r"""
const fs = require('fs');
const vm = require('vm');
const app = fs.readFileSync('web/app.js', 'utf8');
const eng = fs.readFileSync('web/engine.js', 'utf8');

const ctx = { window: {} };
vm.runInNewContext(eng, ctx);
const E = ctx.window.KBEngine;

const pickArr = name => {
  const m = eng.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);`));
  return m ? eval(m[1]) : [];
};
const pickObj = (src, name) => {
  const m = src.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`));
  return m ? eval('(' + m[1] + ')') : {};
};
const pickInlineObj = (src, name) => {
  const m = src.match(new RegExp(`const ${name} = (\\{[^\\n]+\\});`));
  return m ? eval('(' + m[1] + ')') : {};
};
const pickAppArr = name => {
  const m = app.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\n\\]);`));
  return m ? eval(m[1]) : [];
};

const SECTIONS_M = app.match(/const SECTIONS = (\[[\s\S]*?\n\]);/);
const SECTIONS = eval(SECTIONS_M[1]);
const CH_NAMES = [...app.matchAll(/name:\s*'([^']+)'/g)]
  .map(m => m[1])
  .filter(n => ['Колобок','Лисичка','Мишутка','Зайка','Совушка','Ёжик'].includes(n));

const EXER = pickObj(app, 'EXER');
const NUM_TALE = pickObj(app, 'NUM_TALE');
const LETTER_SAY = pickInlineObj(app, 'LETTER_SAY');
const LETTER_TALE = pickInlineObj(app, 'LETTER_TALE');
const READ = pickAppArr('READ');
const PUZZ = pickAppArr('PUZZ');

const sylls = new Set();
const syllIntros = new Set();
const words = new Set();
const firstWords = new Set();
const oddReasons = new Set();

for (const g of pickArr('READ_SYLLS')) {
  g.intro.forEach(s => { sylls.add(s); syllIntros.add(s); });
  g.pool.forEach(s => sylls.add(s));
}
for (const w of [...pickArr('READ_BUILD_2'), ...pickArr('READ_BUILD_3')]) {
  const ss = w.slice(0, -1);
  ss.forEach(s => sylls.add(s));
  words.add(ss.join(''));
}
for (const d of pickArr('READ_DECOYS')) sylls.add(d);
for (const w of [...pickArr('READ_WORDPIC_1'), ...pickArr('READ_WORDPIC_2')]) words.add(w[0]);
for (const w of pickArr('READ_FIRST')) firstWords.add(w[0]);
for (const o of pickArr('ODD_BANK')) oddReasons.add(o[2]);

for (const L of READ) {
  if (L.intro && L.type === 'syll') L.intro.forEach(s => { sylls.add(s); syllIntros.add(s); });
  if (L.pool && L.type === 'syll') L.pool.forEach(s => sylls.add(s));
  if (L.words) L.words.forEach(w => { const ss = w.slice(0, -1); ss.forEach(s => sylls.add(s)); words.add(ss.join('')); });
  if (L.decoys) L.decoys.forEach(d => sylls.add(d));
  if (L.items && L.type === 'wordpic') L.items.forEach(w => words.add(w[0]));
  if (L.items && L.type === 'first') L.items.forEach(w => firstWords.add(w[0]));
}
for (const L of PUZZ) {
  if (L.type === 'odd' && L.tasks) L.tasks.forEach(t => oddReasons.add(t[2]));
}

const appHints = [...app.matchAll(/hint:\s*'([^']+)'/g)].map(m => m[1]).filter(x => !x.endsWith(': '));
const engHints = [
  ...[...eng.matchAll(/hint:\s*'([^']+)'/g)].map(m => m[1]),
  ...[...eng.matchAll(/hint:\s*`([^`]+)`/g)].map(m => m[1])
].filter(x => !x.includes('${'));

const whackLabels = pickArr('WHACK_SETS').map(w => w.label);

console.log(JSON.stringify({
  kbSound: E.KB_SOUND,
  ageLabels: Object.values(E.AGE_GROUPS).map(a => a.label),
  sections: SECTIONS.map(s => ({ guide: s.guide, desc: s.desc })),
  chNames: [...new Set(CH_NAMES)],
  exer: EXER,
  numTale: NUM_TALE,
  letterSay: LETTER_SAY,
  letterTale: LETTER_TALE,
  sylls: [...sylls].sort(),
  syllIntros: [...syllIntros].sort(),
  words: [...words].sort(),
  firstWords: [...firstWords].sort(),
  oddReasons: [...oddReasons].sort(),
  appHints: [...new Set(appHints)].sort(),
  engHints: [...new Set(engHints)].sort(),
  whackLabels,
}));
"""
    res = subprocess.run(["node", "-e", script], cwd=str(ROOT), capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def build_clip_table(data: dict) -> dict[str, str]:
    """Return ordered dict mapping normalized clip key -> Russian Silero TTS text."""
    clips: dict[str, str] = {}

    def add(key_src: str, tts_text: str | None = None):
        k = norm_key(key_src)
        if not k:
            return
        if k not in clips:
            clips[k] = sanitize_for_silero(tts_text if tts_text is not None else key_src)

    # 1. Greetings, profiles, home, rest, voice test
    add("Привет, дружочек!", "Прив+ет, друж+очек!")
    add("Мастерская художника! Выбирай цвет и рисуй, что захочешь!", "Мастерск+ая худ+ожника! Выбир+ай цвет и рис+уй, что зах+очешь!")
    add("Нарисуй пальчиком, чего не хватает на картинке, и нажми Готово!", "Нарис+уй п+альчиком, чег+о не хват+ает на карт+инке, и нажм+и Гот+ово!")
    add("Какой классный рисунок! Сейчас давай проведём пальчиком по дорожке — а порисовать сможем в Мастерской!", "Как+ой кл+ассный рис+унок! Сейч+ас дав+ай провед+ём п+альчиком по дор+ожке — а порисов+ать см+ожем в Мастерск+ой!")
    add("Какая красота! Ты настоящий художник!", "Как+ая красот+а! Ты насто+ящий худ+ожник!")
    add("Сначала нарисуй немного пальчиком!", "Снач+ала нарис+уй немн+ого п+альчиком!")
    add("Послушай нотки на ксилофоне и повтори их в том же порядке!", "Посл+ушай н+отки на ксилоф+оне и повтор+и их в том же пор+ядке!")
    add("Послушай два звука и выбери: второй выше или ниже?", "Посл+ушай два зв+ука и в+ыбери: втор+ой в+ыше или н+иже?")
    add("Послушай звук: он короткий или длинный?", "Посл+ушай звук: он кор+откий или дл+инный?")
    add("Послушай барабанчик и отстучи такой же ритм!", "Посл+ушай бараб+анчик и отстуч+и так+ой же ритм!")
    add("Зайка приветствует тебя! Нотки, ритм, ксилофон и музыкальный слух", "З+айка прив+етствует теб+я! Н+отки, ритм, ксилоф+он и музык+альный слух.")
    for s in [
        "Доброе утро",
        "Добрый день",
        "Добрый вечер",
        "Я Колобок. Выбери, во что поиграем.",
        "Кто сегодня играет? Выбери себя или нажми плюсик!",
        "Нажми на буквы, чтобы написать своё имя!",
        "Можно поменять имя, героя или возраст.",
        "Привет! Я Колобок. Как тебя зовут? Нажимай буквы!",
        "Ты отлично позанимался! Пора отдохнуть. Потянись, как котик, и посмотри в окно.",
        "Привет! Это Колобок. Давай играть.",
    ]:
        add(s)

    for nm in data["chNames"]:
        add(f"Я {nm}!", f"Я {nm}!")

    for lbl in data["ageLabels"]:
        add(lbl, lbl)

    # Section guide welcomes
    guide_map = {
        "bunny": "Зайка",
        "bear": "Мишутка",
        "owl": "Совушка",
        "fox": "Лисичка",
        "hedgehog": "Ёжик",
    }
    for sec in data["sections"]:
        gn = guide_map[sec["guide"]]
        add(f"{gn} приветствует тебя! {sec['desc']}")

    # 2. Praise, retry, lesson runner phrases
    for s in [
        "Молодец!",
        "Здорово!",
        "Ты умница!",
        "Великолепно!",
        "Супер!",
        "Три звезды!",
        "Уровень вырос!",
        "Верно!",
        "Правильно!",
        "Умница!",
        "Отлично! Следующая дорожка.",
        "Ура! Все дорожки пройдены!",
        "Старайся вести пальчик по дорожке. Продолжай с того места, где остановился!",
        "Начни с зелёного кружка. Зелёное колечко показывает, куда вести дальше.",
        "Почти! Попробуй ещё.",
        "Посмотри внимательно, я подсвечу правильный ответ.",
        "Прочитай слово и найди картинку",
        "Что будет дальше?",
        "Чья это тень?",
        "Что здесь лишнее?",
        "Время вышло! Нажми «Дальше».",
        "Время вышло! Нажми «Готово».",
        "Зарядка сделана! Ты силач!",
        "Запомнил? Теперь найди пары!",
        "Пара найдена!",
        "Подсмотри одну секундочку!",
        "Смотри внимательно!",
        "Теперь твоя очередь!",
        "Ой, другой огонёк. Смотрим ещё раз!",
        "Вот этот огонёк!",
        "Все ягодки собраны!",
        "Ой! Это не ягодка. Будь внимателен!",
        "Жми только на ягодку. Пчёлку и грибок не трогай.",
        "Нужно нажать двумя руками сразу! Ещё раз.",
        "Вместе! Отлично!",
        "Две ладошки — молодцы!",
        "Левая рука — на левый кружок, правая — на правый. Жми в одну секунду!",
        "Точное отражение!",
        "В зеркале эта клеточка пустая. Посмотри на левую сторону.",
        "Вот одна клеточка!",
        "Картинка собрана! Какая красота!",
        "Этот кусочек живёт в другом месте.",
        "Теперь нажми на место, куда положить кусочек.",
        "Смотри, какая картинка должна получиться!",
        "Лисичка нашла Колобка! Ура!",
        "Фиолетовые точки показывают дорогу!",
        "Посчитай, сколько здесь картинок, и нажми нужную цифру.",
        "Сравни две кучки: слева больше, меньше или поровну?",
        "Посчитай по порядку и найди, какая цифра спряталась.",
        "Посчитай пустые клеточки — их как раз столько, сколько нужно!",
        "Посчитай, сколько осталось!",
        "Внимательно смотри на знак: плюс или минус!",
    ]:
        add(s)

    for lbl in data["whackLabels"]:
        add(f"Нажимай только на {lbl}! Остальных не трогай.")

    for h in data["appHints"]:
        add(h)
    for h in data["engHints"]:
        add(h)
    for r in data["oddReasons"]:
        add(r)

    # Exercises: split title & steps so intro composes cleanly without duplicating audio
    for ex in data["exer"].values():
        add(ex["n"])
        add(" ".join(ex["steps"]))

    # Number tales (1..10)
    for _, tale in data["numTale"].items():
        add(tale)

    # Letter tales (6 vowels)
    letter_tale_tts = {
        "А": "А — как домик с крылечком. Поёт: а-а-а!",
        "У": "У — как веточка. Гудит, как поезд: у-у-у!",
        "О": "О — круглая, как бублик. Удивляется: о-о-о!",
        "Ы": "Ы — толстячок с палочкой: ы-ы-ы!",
        "И": "И — как лесенка набок: и-и-и!",
        "Э": "Э — как ушко: э-э-э!",
    }
    for letter, tale in data["letterTale"].items():
        add(tale, letter_tale_tts.get(letter, tale))

    # 3. 33 keyboard letter names (KB_SOUND)
    for _, name in data["kbSound"].items():
        tts = name + "!" if len(name) == 1 and name in "аеёиоуыэюя" else name
        add(name, tts)

    # 4. Complete short phrases for letters ("найди букву X") + isolated sounds
    letter_pron = {
        "а": "а", "у": "у", "о": "о", "ы": "ы", "и": "и", "э": "э", "ё": "ё",
        "м": "эм", "с": "эс", "л": "эль", "н": "эн", "п": "пэ", "т": "тэ",
        "к": "ка", "р": "эр", "в": "вэ", "б": "бэ", "д": "дэ", "г": "гэ",
        "з": "зэ", "ш": "ша", "ж": "жэ", "ф": "эф", "х": "ха", "ц": "цэ",
        "ч": "че", "щ": "ща", "й": "и краткое", "е": "е", "ю": "ю", "я": "я",
    }
    for _, l_low in data["letterSay"].items():
        pron = letter_pron.get(l_low, l_low)
        add(l_low, pron + "!")
        add(f"найди букву {l_low}", f"Найди букву {pron}!")

    # 5. Syllables (48) with explicit vowel stress '+' for crisp Silero diction
    def stress_syll(sy: str) -> str:
        low = sy.lower()
        for i, ch in enumerate(low):
            if ch in "аеёиоуыэюя":
                return low[:i] + ("+" + ch if ch != "ё" else ch) + low[i + 1:] + "!"
        return low + "!"

    for sy in data["sylls"]:
        add(sy, stress_syll(sy))

    # Smooth phonetic merge clips (Вариант 1): протяжные согласные тянут гласную (маа, шаа, ноо...)
    smooth_c = set("МЛНСВШРЗЖФХ")
    for sy in data["syllIntros"]:
        if sy[0] in smooth_c and len(sy) == 2:
            c, v = sy[0].lower(), sy[1].lower()
            key = f"{c}{v}{v}"
            tts = f"{c}{v}{v}{v}." if v == "ё" else f"{c}+{v}{v}{v}."
            add(key, tts)

    # 6. Words & phrases from READ and engine.js
    word_tts_override = {
        "ЛИСА ИДЕТ": "Лис+а ид+ёт.",
        "ЛУНА": "Лун+а.",
        "КОЗА": "Коз+а.",
        "ГОРА": "Гор+а.",
        "ВОДА": "Вод+а.",
        "РОЗА": "Р+оза.",
        "СОВА": "Сов+а.",
        "ДОРОГА": "Дор+ога.",
        "МАШИНА": "Маш+ина.",
        "СОБАКА": "Соб+ака.",
        "РАКЕТА": "Рак+ета.",
        "МОЛОКО": "Молок+о.",
        "РАДУГА": "Р+адуга.",
        "БАНАНЫ": "Бан+аны.",
        "КОРОВА": "Кор+ова.",
        "ЁЖИК": "Ёжик.",
        "АРБУЗ": "Арб+уз.",
        "ЗАМОК": "З+амок.",
        "КАША": "К+аша.",
        "ТУЧА": "Т+уча.",
        "ШУБА": "Ш+уба.",
        "РЫБА": "Р+ыба.",
        "ЛИСА": "Лис+а.",
        "МАМА": "М+ама.",
        "УТКА": "+Утка.",
        "МЯЧ": "М+яч.",
        "СЛОН": "Сл+он.",
        "ДОМ": "Д+ом.",
        "КОТ": "К+от.",
        "СОК": "С+ок.",
        "ЛЕС": "Л+ес.",
        "МАК": "М+ак.",
        "СЫР": "С+ыр.",
        "ЖУК": "Ж+ук.",
        "СУП": "С+уп.",
        "НОС": "Н+ос.",
        "ТИГР": "Т+игр.",
        "ШАР": "Ш+ар.",
        "ВОЛК": "В+олк.",
        "КОТ СПИТ": "К+от сп+ит.",
        "МАМА И Я": "М+ама и +я.",
        "РЫБА В ВОДЕ": "Р+ыба в вод+е.",
        "ДОМ И ЛЕС": "Д+ом и л+ес.",
        "ЛУНА НА НЕБЕ": "Лун+а на н+ебе.",
    }
    for w in set(data["words"]) | set(data["firstWords"]):
        add(w, word_tts_override.get(w, w.capitalize() + "."))

    # 7. Numbers 0..20
    for i, nw in enumerate(NUM_WORDS):
        add(str(i), nw + ".")

    # 8. Composable template fragments for reading & math
    fragments = [
        ("читаем вместе", "Читаем вместе"),
        ("слушай вместе", "Слушай вместе"),
        ("найди слог", "Найди слог"),
        ("собери слово", "Собери слово"),
        ("нужен слог", "Нужен слог"),
        ("с какой буквы начинается слово", "С какой буквы начинается слово"),
        ("начинается на", "начинается на"),
        ("читай по буквам и слогам", "Читай по буквам и слогам"),
        ("найди цифру", "Найди цифру"),
        ("здесь", "Здесь"),
        ("давай посчитаем вместе их", "Давай посчитаем вместе. Их"),
        ("считаем вместе всего", "Считаем вместе! Всего"),
        ("точно это", "Точно! Это"),
        ("сколько будет", "Сколько будет"),
        ("плюс", "плюс"),
        ("равно", "равно"),
        ("больше", "больше"),
        ("меньше", "меньше"),
        ("было", "Было"),
        ("убрали", "убрали"),
        ("сколько осталось", "Сколько осталось?"),
        ("правильно осталось", "Правильно! Осталось"),
        ("у нас есть", "У нас есть"),
        ("сколько не хватает чтобы стало", "Сколько не хватает, чтобы стало"),
        ("и", "и"),
        ("это", "это"),
        ("посчитай пустые клеточки их", "Посчитай пустые клеточки: их"),
        ("слева", "Слева"),
        ("а справа", "а справа"),
        ("клювик знака смотрит туда где меньше", "Клювик знака смотрит туда, где меньше!"),
        ("посчитай все картинки вместе их", "Посчитай все картинки вместе: их"),
        ("посчитай только те картинки которые не зачёркнуты их", "Посчитай только те картинки, которые не зачёркнуты: их"),
        ("прибавь к", "Прибавь к"),
        ("ещё", "ещё"),
        ("получится", "получится"),
        ("отсчитай от", "Отсчитай от"),
        ("назад", "назад"),
        ("раза получится", "раза: получится"),
        ("назови числа по порядку", "Назови числа по порядку"),
        ("сколько", "сколько"),
    ]
    for k, tts in fragments:
        add(k, tts)

    return clips


def load_silero_model():
    import torch
    torch.set_num_threads(4)
    if not MODEL_PATH.exists() or MODEL_PATH.stat().st_size < 10_000_000:
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        print(f"Downloading Silero v4 model to {MODEL_PATH}...", flush=True)
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return torch.package.PackageImporter(str(MODEL_PATH)).load_pickle("tts_models", "model")


def save_tensor_wav(tensor, wav_path: pathlib.Path):
    import array
    import torch
    arr = tensor.detach().cpu().to(torch.float32)
    peak = float(arr.abs().max().item()) if arr.numel() else 0.0
    if peak > 0.99:
        arr = arr * (0.99 / peak)
    ints = (arr.clamp(-1.0, 1.0) * 32767.0).to(torch.int16).tolist()
    pcm = array.array("h", ints)
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(str(wav_path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


def wav_duration(wav_path: pathlib.Path) -> float:
    with wave.open(str(wav_path), "rb") as w:
        return w.getnframes() / float(w.getframerate())


def process_and_trim(raw_wav: pathlib.Path, out_wav: pathlib.Path) -> float:
    """Conservatively trim dead edges (-48dB), pad tail slightly, and normalize loudness."""
    af = (
        "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-48dB,"
        "areverse,"
        "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-48dB,"
        "areverse,"
        "apad=pad_dur=0.04,"
        "dynaudnorm=f=150:g=11:p=0.90:m=5"
    )
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-i", str(raw_wav),
        "-af", af,
        "-ac", "1", "-ar", str(SAMPLE_RATE), "-c:a", "pcm_s16le",
        str(out_wav),
    ]
    subprocess.run(cmd, check=True)
    dur = wav_duration(out_wav)
    if dur < 0.12:
        shutil.copy2(raw_wav, out_wav)
        dur = wav_duration(out_wav)
    return dur


def realign_mp3_timing_map(
    mp3_path: pathlib.Path,
    old_map: dict[str, list[float]],
) -> tuple[dict[str, list[float]], int, int]:
    """Realign clip [startSec, durSec] against actual decoded MP3 PCM to eliminate LAME encoder delay."""
    import array
    import math

    cmd = [
        "ffmpeg", "-v", "error",
        "-i", str(mp3_path),
        "-f", "s16le", "-ac", "1", "-ar", str(SAMPLE_RATE),
        "pipe:1",
    ]
    out = subprocess.check_output(cmd)
    pcm = array.array("h")
    pcm.frombytes(out)
    total_len = len(pcm)
    total_sec = total_len / float(SAMPLE_RATE)
    edge = int(0.02 * SAMPLE_RATE)

    def tail_rms(s0: int, s1: int) -> float:
        seg = pcm[max(0, s0):min(total_len, s1)]
        sub = seg[-edge:] if len(seg) > edge else seg
        if not sub:
            return 0.0
        return math.sqrt(sum(x * x for x in sub) / len(sub)) / 32768.0

    items = sorted(old_map.items(), key=lambda kv: kv[1][0])
    new_map: dict[str, list[float]] = {}
    tail_cuts_before = 0
    tail_cuts_after = 0
    prev_end = 0.0

    for idx, (key, (st, dur)) in enumerate(items):
        if tail_rms(int(st * SAMPLE_RATE), int((st + dur) * SAMPLE_RATE)) > 0.05:
            tail_cuts_before += 1

        next_st = items[idx + 1][1][0] if idx + 1 < len(items) else total_sec
        w0 = max(0, int((st + 0.015) * SAMPLE_RATE))
        w1 = min(total_len, int(min(next_st + 0.030, st + dur + 0.140) * SAMPLE_RATE))
        wseg = pcm[w0:w1]

        nz = [i for i, x in enumerate(wseg) if abs(x) > 120]
        if not nz:
            nz = [i for i, x in enumerate(wseg) if abs(x) > 40]

        if nz:
            speech_start = (w0 + nz[0]) / float(SAMPLE_RATE)
            speech_end = (w0 + nz[-1]) / float(SAMPLE_RATE)
            rs = max(prev_end, max(0.0, speech_start - 0.028))
            re_ = min(total_sec, min(next_st + 0.030, speech_end + 0.055))
            ndur = max(0.12, re_ - rs)
        else:
            rs = max(prev_end, st)
            ndur = max(0.12, dur)

        rs_r = round(rs, 3)
        dur_r = round(ndur, 3)
        if idx + 1 < len(items) and rs_r + dur_r > next_st + 0.030:
            dur_r = round(max(0.12, (next_st + 0.030) - rs_r), 3)

        if tail_rms(int(rs_r * SAMPLE_RATE), int((rs_r + dur_r) * SAMPLE_RATE)) > 0.05:
            tail_cuts_after += 1

        new_map[key] = [rs_r, dur_r]
        prev_end = rs_r + dur_r

    return new_map, tail_cuts_before, tail_cuts_after


def build_voice(model, voice_id: str, speaker: str, clips: dict[str, str]) -> dict[str, list[float]]:
    print(f"\n=== Building voice: {voice_id} (Silero v4 speaker='{speaker}', {len(clips)} clips) ===", flush=True)
    pad_frames = int(SAMPLE_RATE * PAD_MS / 1000)
    pad_bytes = b"\x00\x00" * pad_frames

    timing_map: dict[str, list[float]] = {}
    items = list(clips.items())

    with tempfile.TemporaryDirectory() as td:
        td_path = pathlib.Path(td)
        master_wav = td_path / f"{voice_id}_master.wav"
        raw_wav = td_path / "raw.wav"
        clip_wav = td_path / "clip.wav"
        cursor_frames = 0

        with wave.open(str(master_wav), "wb") as mw:
            mw.setnchannels(1)
            mw.setsampwidth(2)
            mw.setframerate(SAMPLE_RATE)

            for idx, (key, text) in enumerate(items, 1):
                if not text or not re.search(r"[а-яА-ЯёЁ]", text):
                    raise RuntimeError(f"Empty/non-Cyrillic text for key={key!r}: {text!r}")
                try:
                    audio = model.apply_tts(
                        text=text,
                        speaker=speaker,
                        sample_rate=SAMPLE_RATE,
                        put_accent=True,
                        put_yo=True,
                    )
                except Exception:
                    # Retry without explicit '+' stress marker in case a single token triggers it
                    clean_fb = text.replace("+", "")
                    audio = model.apply_tts(
                        text=clean_fb,
                        speaker=speaker,
                        sample_rate=SAMPLE_RATE,
                        put_accent=True,
                        put_yo=True,
                    )
                save_tensor_wav(audio, raw_wav)
                dur = process_and_trim(raw_wav, clip_wav)
                if dur < 0.08:
                    raise RuntimeError(f"Clip too short ({dur:.3f}s) for {voice_id}/{key!r} text={text!r}")

                with wave.open(str(clip_wav), "rb") as cw:
                    frames = cw.readframes(cw.getnframes())
                    nframes = cw.getnframes()

                start_sec = round(cursor_frames / float(SAMPLE_RATE), 3)
                dur_sec = round(nframes / float(SAMPLE_RATE), 3)
                timing_map[key] = [start_sec, dur_sec]
                mw.writeframes(frames)
                mw.writeframes(pad_bytes)
                cursor_frames += nframes + pad_frames

                if idx % 50 == 0 or idx == len(items):
                    print(f"  [{voice_id}] {idx}/{len(items)} synthesized", flush=True)

        total_sec = cursor_frames / float(SAMPLE_RATE)
        OUT_AUDIO.mkdir(parents=True, exist_ok=True)
        out_mp3 = OUT_AUDIO / f"{voice_id}.mp3"
        cmd_enc = [
            "ffmpeg", "-y", "-loglevel", "error",
            "-i", str(master_wav),
            "-c:a", "libmp3lame",
            "-b:a", BITRATE, "-minrate", BITRATE, "-maxrate", BITRATE, "-bufsize", "48k",
            "-ar", str(SAMPLE_RATE), "-ac", "1",
            "-write_xing", "0",
            str(out_mp3),
        ]
        subprocess.run(cmd_enc, check=True)
        timing_map, before_cuts, after_cuts = realign_mp3_timing_map(out_mp3, timing_map)
        size_mb = out_mp3.stat().st_size / (1024 * 1024)
        print(
            f"  [{voice_id}] DONE: {out_mp3.name} ({size_mb:.2f} MB, {total_sec:.1f}s, "
            f"{len(timing_map)} clips, tail_cuts {before_cuts}->{after_cuts})",
            flush=True,
        )

    return timing_map


def write_voices_data(maps: dict[str, dict[str, list[float]]]):
    lines = [
        "'use strict';",
        "/* Автоматически сгенерировано tools/build_voices.py (Silero TTS v4) — не редактировать вручную. */",
        "window.KBVoiceMaps = " + json.dumps(maps, ensure_ascii=False, separators=(",", ":")) + ";",
        "",
    ]
    OUT_DATA.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nWrote {OUT_DATA} ({OUT_DATA.stat().st_size / 1024:.1f} KB)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", choices=list(VOICES.keys()), help="Build only one voice")
    ap.add_argument("--realign", action="store_true", help="Realign web/voices-data.js to existing MP3 PCM without resynthesis")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        print("ffmpeg is required", file=sys.stderr)
        sys.exit(1)

    if args.realign:
        raw = OUT_DATA.read_text(encoding="utf-8")
        m = re.search(r"window\.KBVoiceMaps\s*=\s*(\{.*\});", raw, re.S)
        if not m:
            raise RuntimeError(f"Could not parse {OUT_DATA}")
        maps = json.loads(m.group(1))
        targets = [args.voice] if args.voice else list(VOICES.keys())
        for vid in targets:
            mp3_path = OUT_AUDIO / f"{vid}.mp3"
            new_map, before_cuts, after_cuts = realign_mp3_timing_map(mp3_path, maps[vid])
            maps[vid] = new_map
            print(f"[{vid}] realigned {len(new_map)} clips: tail_cuts {before_cuts} -> {after_cuts}")
        write_voices_data(maps)
        return

    data = extract_js_data()
    clips = build_clip_table(data)
    print(f"Total unique clips to synthesize: {len(clips)}")

    model = load_silero_model()

    maps: dict[str, dict[str, list[float]]] = {}
    if OUT_DATA.exists() and args.voice:
        raw = OUT_DATA.read_text(encoding="utf-8")
        m = re.search(r"window\.KBVoiceMaps\s*=\s*(\{.*\});", raw, re.S)
        if m:
            maps = json.loads(m.group(1))

    targets = [args.voice] if args.voice else list(VOICES.keys())
    for vid in targets:
        maps[vid] = build_voice(model, vid, VOICES[vid]["speaker"], clips)

    write_voices_data(maps)


if __name__ == "__main__":
    main()
