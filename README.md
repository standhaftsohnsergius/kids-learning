# Kids-Learning («Школа Колобка») — Web (PWA) и Android

Единый проект детской обучающей игры для **3–8 лет** (5 разделов, 54 занятия, локальные профили детей, прогнозируемый возраст и адаптивная автогенерация уровней):
- **Web / PWA:** https://standhaftsohnsergius.github.io/Kids-Learning/ — работает в браузере, устанавливается на главный экран и кешируется офлайн через Service Worker (`sw.js`).
- **Android:** `app/` — лёгкая WebView-обёртка `org.kolobok.school` без внешних зависимостей (`SharedPreferences` для профилей и прогресса, нативный `MediaPlayer` для встроенных HD-голосов и fallback на системный TTS, отступы Android 15, портрет и альбом на телефонах и планшетах).

Текущая версия: [`VERSION`](VERSION) (`1.14.1`, `versionCode 25`). История версий — в [`CHANGELOG.md`](CHANGELOG.md), правила версионирования и релизов — в [`AGENTS.md`](AGENTS.md), методическое описание и скриншоты — в [`docs/ОПИСАНИЕ.md`](docs/ОПИСАНИЕ.md).

## Структура

```text
├── VERSION                  # Единый источник VERSION_CODE и VERSION_NAME (SemVer X.Y.Z)
├── CHANGELOG.md             # История релизов по SemVer (как в Garden-Book)
├── AGENTS.md                # Правила разработки, проверок и релизов
├── tools/build_voices.py    # Генератор встроенных офлайн-голосов (Silero TTS v4 + ffmpeg)
├── web/                     # Единый исходник для веба и Android WebView
│   ├── index.html
│   ├── styles.css
│   ├── engine.js            # Адаптивный движок, возрастные группы, генератор уровней
│   ├── music.js             # Классическая фоновая музыка (Web Audio, офлайн)
│   ├── voices.js            # Плеер встроенных HD-голосов и шаблонов фраз
│   ├── voices-data.js       # Карта таймингов аудио-спрайтов
│   ├── audio/               # Офлайн CBR MP3-спрайты (Ксения и Евгений)
│   ├── app.js               # Экраны, профили, авто-тропинка уровней (Режим Б), игры
│   ├── sw.js                # Offline Service Worker для PWA (с Range 206 для MP3)
│   ├── manifest.json
│   ├── icon.svg
│   └── fonts/               # Встроенный шрифт Nunito (кириллица + латиница, OFL)
├── app/                     # Android-оболочка org.kolobok.school
│   ├── build.gradle         # Читает ../VERSION и ../web
│   └── src/main/
├── build.sh                 # Автономная сборка APK без Gradle и сети
├── docs/                    # Описание проекта и скриншоты
└── .github/workflows/       # Сборка APK, релизы на тегах v* и деплой GitHub Pages
```

## Локальный запуск веб-версии

```bash
python3 -m http.server 8080 --directory web
```

Откройте `http://localhost:8080/`. Профили, прогресс и настройки в браузере сохраняются локально в `localStorage`.

## Сборка Android APK

### Тестовая сборка (без секретов)

```bash
bash build.sh --debug    # -> build/kolobok.apk (временный debug-ключ)
```

### Релизная сборка (тем же ключом, что и v1.2.0)

Параметры подписи лежат **вне репозитория**: `~/.secrets/kolobok.env` (права `600`). `build.sh` читает их из окружения и падает, если переменных нет. Keystore `kolobok.keystore` в git не попадает.

```bash
bash build.sh            # -> build/kolobok.apk
```

Скрипт автоматически находит JDK 17+ и Android SDK (`ANDROID_HOME`, `/opt/android-sdk` или `~/.local/toolchain/sdk`), выбирает `build-tools` 35.0.0 / 34.0.0, проверяет подпись и выводит `sha256` и размер APK.

### Сборка в Android Studio / Gradle

Откройте корень репозитория (с `settings.gradle`) в Android Studio и выполните `gradle :app:assembleDebug` (нужны Android SDK Platform 35 и JDK 17). `app/build.gradle` подключает папку `web/` напрямую через `assets.srcDirs`, без дублирования файлов.

## GitHub Actions и релизы

- **Сборка APK (`.github/workflows/android-apk.yml`)**: собирает `build/kolobok.apk` на каждый push/PR в `main` и тег `v*` (на тегах прикладывает APK к GitHub Release). Без секретов подписи (`KOLOBOK_KEYSTORE_B64`, `KOLOBOK_KS_PASS`, `KOLOBOK_KEY_PASS`) автоматически собирает debug-APK (`bash build.sh --debug`).
- **Веб-версия (`.github/workflows/pages.yml`)**: автоматически публикует `web/` на [GitHub Pages](https://standhaftsohnsergius.github.io/Kids-Learning/) при каждом обновлении `main`.
- **Версионирование**: строгий SemVer `X.Y.Z`, синхронный с `VERSION`, `web/sw.js` и `CHANGELOG.md`, и теги `vX.Y.Z` с описаниями на русском (подробнее — в [`AGENTS.md`](AGENTS.md)).

## Последние релизы

Подробный список изменений для каждой версии ведётся в [`CHANGELOG.md`](CHANGELOG.md) и в разделе [GitHub Releases](https://github.com/standhaftsohnsergius/Kids-Learning/releases).

- `v1.6.0` (`versionCode 7`) — профили детей с говорящей русской клавиатурой, возрастные рекомендации (`3–4`, `5–6`, `7–8`), прогнозируемый возраст, динамическая сложность и оба режима автогенерации (**А: Гибрид**, **Б: Авто-путь**), переименование в `Kids-Learning`.
- `v1.5.0` (`versionCode 6`) — 5-й раздел «Счёт и математика» с Ёжиком (10 занятий), тропинка уровней, уроки 11–12 в моторике и чтении, клавиатура в «Две ладошки» (всего 54 занятия).
- `v1.4.0` (`versionCode 5`) — редизайн «Игровой 3D» (Duolingo ABC / Toca Boca).
- `v1.3.0` (`versionCode 4`) — единая база Web (PWA) + Android `org.kolobok.school`.
- `v1.2.0` — исходный подписанный APK (`kolobok-1.2.apk`, sha256 `4a6db65405f7c1a4f366e4f0c67be57443551486d72d2b3db4270bb059a64d9d`, 49 869 байт).
