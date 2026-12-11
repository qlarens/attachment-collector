<div align="center">

<img src="icons/icon128.png" width="96" alt="Attachment Collector">

# Attachment Collector

**Расширение Chrome: находит вложения на странице и скачивает их одним ZIP или по отдельности.**

[![Version](https://img.shields.io/badge/version-1.2.1-7c5cff?style=flat-square)](../../releases/latest)
[![Chrome 106+](https://img.shields.io/badge/Chrome-106%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#установка)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853?style=flat-square)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-success?style=flat-square)](package.json)
[![License: CC BY-NC-ND 4.0](https://img.shields.io/badge/license-CC_BY--NC--ND_4.0-2563EB?style=flat-square)](LICENSE.txt)

</div>

## Возможности

- 🔍 Прокручивает страницу сама и собирает ссылки на файлы
- 🎯 Фильтры по словам: отбор, исключение, поиск по найденному
- 📦 Скачивание по отдельности или в один ZIP
- 🗂 Исходные форматы: `.package`, `.ts4script`, `.zip`, `.rar`, `.pdf`, изображения и др.
- 🔐 Вложения Patreon, доступные вашему аккаунту
- 🔁 Прогресс, список ошибок и повтор неудачных загрузок

## Установка

1. Скачайте `Attachment-Collector-1.2.1.zip` из [Releases](../../releases/latest) и распакуйте в постоянную папку.
2. Откройте `chrome://extensions/` и включите **Режим разработчика**.
3. Нажмите **Загрузить распакованное расширение** и выберите папку с `manifest.json`.

> [!NOTE]
> Не удаляйте папку после установки: Chrome загружает расширение из неё. Для обновления замените её содержимое и нажмите ⟳ на карточке расширения.

## Использование

1. Откройте страницу с вложениями. Войдите в аккаунт, если файлы закрыты.
2. Нажмите значок расширения, затем **▶ Старт**. Разрешите доступ к сайту.
3. Нажмите **⬇ Скачать всё в ZIP** или **Скачать по отдельности**.
4. Не закрывайте исходную страницу и вкладку загрузки до конца.

| Поле | Когда | Пример |
| --- | --- | --- |
| Слова для отбора | до сканирования | `hair, clothes` — хотя бы одно слово |
| Не учитывать слова | до сканирования | `preview, old` — пропустить файл |
| Поиск в найденных | после сканирования | `hair .package` — все слова сразу |

Отдельные файлы попадают в `Загрузки/Attachment Collector`. Задержка прокрутки, число раундов, расширения файлов и имя ZIP меняются в настройках (⚙).

<details>
<summary><b>Частые вопросы</b></summary>

- **Список пуст.** Очистите фильтры, увеличьте задержку прокрутки, отключите поиск только по тому же домену.
- **У вложения Patreon «Нет доступа».** Войдите в аккаунт с доступом к посту, обновите страницу и просканируйте снова.
- **Зачем доступ к `patreonusercontent.com`.** На этом сервере Patreon хранит сами файлы.
- **Часть файлов не скачалась.** Нажмите **Повторить неудачные** на вкладке загрузки. Если сессия истекла, войдите заново и пересканируйте.
- **Большой ZIP.** Архив должен быть меньше 4 ГБ. Крупные коллекции качайте частями.

</details>

## Разработка

Node.js 22+, без зависимостей.

```sh
npm test               # unit-тесты
npm run test:browser   # браузерные проверки на http://127.0.0.1:8765/tests/browser.html
npm run pack           # сборка в dist/: ZIP, список файлов, SHA-256
```

```
background.js   service worker: настройки, перенаправления загрузок
content.js      сканер страницы
ui/             popup, настройки, вкладка загрузки
shared/         загрузка, имена файлов, разрешения, ZIP
tests/          node:test и браузерный стенд
```

## Лицензия

[CC BY-NC-ND 4.0](LICENSE.txt) © Clarence Everhart (qlarens)
