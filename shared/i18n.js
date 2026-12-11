// Interface translations. English is the default; the choice is stored in
// chrome.storage.local as `language`. Code that runs outside extension pages
// (content script, functions injected into the source tab) cannot import this
// module, so it passes { key, params } objects that extension pages translate
// with localize().
export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' }
];

const MESSAGES = {
  en: {
    'language.label': 'Language',

    'popup.settings': 'Settings',
    'popup.keywords': 'Include words',
    'popup.keywordsPlaceholder': 'For example: alpha, package, v2',
    'popup.keywordsHint': 'A file is listed if it contains at least one of these words. Leave empty to take everything.',
    'popup.excludeKeywords': 'Exclude words',
    'popup.excludeKeywordsPlaceholder': 'For example: preview, old, deprecated',
    'popup.excludeKeywordsHint': 'If the file name or URL contains any of these words, the attachment is skipped.',
    'popup.start': '▶ Start',
    'popup.stop': '■ Stop',
    'popup.found': 'Found:',
    'popup.round': 'Round:',
    'popup.siteHint': 'Open a website page and click “Start”.',
    'popup.noActiveTab': 'Active tab not found',
    'popup.listTitle': 'Found attachments',
    'popup.clear': 'Clear',
    'popup.search': 'Search found files',
    'popup.searchPlaceholder': 'File name, .package, .rar…',
    'popup.shown': 'Showing {shown} of {total}',
    'popup.shownNoAccess': 'Showing {shown} of {total} · No access: {count}',
    'popup.empty': 'The list is empty.',
    'popup.noMatches': 'Nothing matches your search.',
    'popup.noAccess': '🔒 No access to the attachment',
    'popup.remove': 'Remove from list',
    'popup.downloadZip': '⬇ Download all as ZIP',
    'popup.downloadZipAvailable': '⬇ Download available as ZIP ({count})',
    'popup.downloadZipMatches': '⬇ Download matches as ZIP ({count})',
    'popup.downloadSeparate': 'Download separately',
    'popup.downloadSeparateCount': 'Download separately ({count})',
    'popup.footer': 'Downloads the available files shown in the list',
    'status.idle': 'Ready to start',
    'status.scanning': 'Scanning and scrolling…',
    'status.finished': 'Scan complete',
    'status.stopped': 'Stopped by user',
    'status.error': 'Error',
    'status.ready': 'Ready',
    'popup.error.unsupportedPage': 'Open a regular http/https page of your site. Chrome internal pages cannot be scanned.',
    'popup.error.siteDenied': 'Without permission for the current site, the extension cannot build a ZIP from the found files.',
    'popup.error.inject': 'Could not connect to the page: {error}',
    'popup.error.requestAccess': 'Could not request access to the site files: {error}',
    'popup.error.stop': 'Could not stop scanning: {error}',
    'popup.error.downloadDenied': 'Downloading needs access to the addresses of the found files. Permission was not granted.',

    'options.pageTitle': 'Settings — Attachment Collector',
    'options.title': 'Scan settings',
    'options.intro': 'Adapt the extension to the site markup and pick your own accent color.',
    'options.appearance': 'Appearance',
    'options.appearanceNote': 'Interface language and accent color for the popup, settings and download page.',
    'options.language': 'Interface language',
    'options.pickAccent': 'Pick accent color',
    'options.hexAccent': 'HEX accent',
    'options.selector': 'Attachment element CSS selector',
    'options.selectorHint': 'By default, links and elements with data-download-url/data-attachment-url are checked.',
    'options.extensions': 'File extensions',
    'options.extensionsHint': 'Comma-separated. Used when strict file detection is on.',
    'options.scrollDelay': 'Delay after scrolling, ms',
    'options.stagnantRounds': 'Unchanged rounds before stopping',
    'options.maxRounds': 'Maximum scroll rounds',
    'options.archiveName': 'ZIP archive name',
    'options.sameOrigin': 'Only find files on the same domain as the open page',
    'options.strict': 'Treat only download/data-* links or URLs with a known file extension as attachments',
    'options.save': 'Save',
    'options.reset': 'Reset settings',
    'options.saved': 'Saved.',
    'options.wasReset': 'Settings reset.',
    'options.error.hex': 'HEX color must be in #RRGGBB or #RGB format.',
    'options.error.selector': 'CSS selector error: {error}',

    'archive.pageTitle': 'Building ZIP — Attachment Collector',
    'archive.zipTitle': 'Building ZIP archive',
    'archive.separateTitle': 'Downloading files',
    'archive.preparing': 'Preparing…',
    'archive.loading': 'Loading files…',
    'archive.buildZip': 'Build ZIP',
    'archive.downloadFiles': 'Download files',
    'archive.retry': 'Retry failed',
    'archive.allowAndRetry': 'Allow access and retry',
    'archive.close': 'Close tab',
    'archive.failedTitle': 'Failed to download',
    'archive.zipNote': 'The ZIP is built locally in browser memory. For very large sets of files, use several smaller batches.',
    'archive.separateNote': 'Files are saved one by one to the Attachment Collector folder in Downloads, with their original extensions.',
    'archive.summary': 'Files selected: {count}. Keep the source page open until the download finishes.',
    'archive.readyToDownload': 'Ready to download',
    'archive.checking': 'Downloading and checking files…',
    'archive.savingFile': 'Saving file…',
    'archive.savingZip': 'Building and saving ZIP…',
    'archive.savedCount': 'Files saved: {count}',
    'archive.nothingSaved': 'No files saved',
    'archive.failedCount': 'Failed to download: {count}. You can retry only these files.',
    'archive.allSaved': 'All files saved.',
    'archive.error.allFailed': 'Could not download the files. The reasons are listed below; error pages were not saved as attachments.',
    'archive.error.save': 'Save error',
    'archive.error.zipLimit': 'The archive is close to the 4 GB limit. Download this file separately or in another batch.',
    'archive.error.denied': 'Access not granted. For Patreon attachments, allow access to patreon.com and patreonusercontent.com.',
    'archive.error.noJob': 'Download job not found. Go back to the extension and choose a download again.',

    'unavailable.patreonPreview': 'Patreon shows a preview of a locked attachment. Sign in to an account with access to the post and scan again.',

    'error.invalidSelector': 'Invalid CSS selector: {error}',
    'error.needFileServer': 'Access to the file server {origin} is required. Click “Allow access and retry”.',
    'error.noServerAccess': 'Access to the attachment server was not granted. Click “Allow access and retry”, including access to patreonusercontent.com for Patreon files.',
    'error.redirectLoop': 'Circular download redirect.',
    'error.tooManyRedirects': 'Too many download redirects.',
    'error.http': 'HTTP {status}.',
    'error.httpDenied': 'HTTP {status}. Open the site and check that you are signed in and can access the attachment.',
    'error.partial': 'The server returned only part of the file. Retry the download.',
    'error.errorMessage': 'The server returned an error message instead of the attachment. Reload the page and scan again.',
    'error.errorText': 'The server returned error text instead of the file. Check your access to the attachment.',
    'error.emptyFile': 'The server returned an empty file. Retry the download.',
    'error.ambiguousLinks': 'The page has several links to the file. Could not tell which one is the attachment.',
    'error.htmlInsteadOfFile': 'The site returned an HTML page instead of the file. Open the source page, check that you are signed in and can access the file, then scan again.',
    'error.unsupportedUrl': 'Unsupported attachment address.',
    'error.siteLoop': 'The site redirects the download in a loop. Refresh the attachment list.',
    'error.fetchFailed': 'Could not get the file from {host}. Check the extension access to the site and the file server, then retry the download.',
    'error.fetchFailedBrowser': 'Could not get the file from {host}. Browser: {errors}. Check the extension access to the site and the file server, then retry the download.',
    'error.downloadFailed': 'Could not download the attachment.',
    'error.tooManyPages': 'Too many intermediate pages before the file. Refresh the attachment list.',
    'error.saveInterrupted': 'Saving interrupted: {reason}',
    'error.downloadCanceled': 'download canceled',
    'error.sourceNavigated': 'The source tab moved to another site. Open the attachments page and scan again.',
    'error.sourceDataLost': 'Download data was lost. Do not close or reload the source tab.',
    'error.sourceUnavailable': 'The source tab is unavailable. Keep the attachments page open.',
    'error.zipTooManyFiles': 'ZIP without Zip64 supports at most 65535 files.',
    'error.zipFileTooLarge': 'File {name} is larger than 4 GB and needs Zip64.',
    'error.zipTooLargeSplit': 'The archive exceeded 4 GB and needs Zip64. Split the download into several parts.',
    'error.zipTooLarge': 'The archive exceeded 4 GB and needs Zip64.'
  },
  ru: {
    'language.label': 'Язык',

    'popup.settings': 'Настройки',
    'popup.keywords': 'Слова для отбора',
    'popup.keywordsPlaceholder': 'Например: alpha, package, v2',
    'popup.keywordsHint': 'Файл попадёт в список, если содержит хотя бы одно слово. Пустое поле = брать всё.',
    'popup.excludeKeywords': 'Не учитывать слова',
    'popup.excludeKeywordsPlaceholder': 'Например: preview, old, deprecated',
    'popup.excludeKeywordsHint': 'Если имя файла или URL содержит хотя бы одно из этих слов, вложение будет пропущено.',
    'popup.start': '▶ Старт',
    'popup.stop': '■ Стоп',
    'popup.found': 'Найдено:',
    'popup.round': 'Раунд:',
    'popup.siteHint': 'Откройте страницу сайта и нажмите «Старт».',
    'popup.noActiveTab': 'Активная вкладка не найдена',
    'popup.listTitle': 'Найденные вложения',
    'popup.clear': 'Очистить',
    'popup.search': 'Поиск в найденных файлах',
    'popup.searchPlaceholder': 'Имя файла, .package, .rar…',
    'popup.shown': 'Показано {shown} из {total}',
    'popup.shownNoAccess': 'Показано {shown} из {total} · Нет доступа: {count}',
    'popup.empty': 'Список пока пуст.',
    'popup.noMatches': 'По вашему запросу ничего не найдено.',
    'popup.noAccess': '🔒 Нет доступа к вложению',
    'popup.remove': 'Удалить из списка',
    'popup.downloadZip': '⬇ Скачать всё в ZIP',
    'popup.downloadZipAvailable': '⬇ Скачать доступное в ZIP ({count})',
    'popup.downloadZipMatches': '⬇ Скачать найденное в ZIP ({count})',
    'popup.downloadSeparate': 'Скачать по отдельности',
    'popup.downloadSeparateCount': 'Скачать по отдельности ({count})',
    'popup.footer': 'Скачиваются доступные файлы, показанные в списке',
    'status.idle': 'Готово к запуску',
    'status.scanning': 'Сканирование и прокрутка…',
    'status.finished': 'Сканирование завершено',
    'status.stopped': 'Остановлено пользователем',
    'status.error': 'Ошибка',
    'status.ready': 'Готово',
    'popup.error.unsupportedPage': 'Откройте обычную http/https-страницу вашего сайта. Внутренние страницы Chrome сканировать нельзя.',
    'popup.error.siteDenied': 'Без разрешения на текущий сайт расширение не сможет собрать ZIP из найденных файлов.',
    'popup.error.inject': 'Не удалось подключиться к странице: {error}',
    'popup.error.requestAccess': 'Не удалось запросить доступ к файлам сайта: {error}',
    'popup.error.stop': 'Не удалось остановить сканирование: {error}',
    'popup.error.downloadDenied': 'Для загрузки нужен доступ к адресам найденных файлов. Разрешение не было выдано.',

    'options.pageTitle': 'Настройки — Attachment Collector',
    'options.title': 'Настройки сканирования',
    'options.intro': 'Адаптируйте расширение под разметку сайта и выберите собственный цветовой акцент.',
    'options.appearance': 'Внешний вид',
    'options.appearanceNote': 'Язык интерфейса и цветовой акцент для popup, настроек и страницы загрузки.',
    'options.language': 'Язык интерфейса',
    'options.pickAccent': 'Выбрать акцентный цвет',
    'options.hexAccent': 'HEX-акцент',
    'options.selector': 'CSS-селектор элементов вложений',
    'options.selectorHint': 'По умолчанию проверяются ссылки и элементы с data-download-url/data-attachment-url.',
    'options.extensions': 'Расширения файлов',
    'options.extensionsHint': 'Через запятую. Используется, когда включено строгое распознавание файлов.',
    'options.scrollDelay': 'Задержка после прокрутки, мс',
    'options.stagnantRounds': 'Раундов без изменений до остановки',
    'options.maxRounds': 'Максимум раундов прокрутки',
    'options.archiveName': 'Имя ZIP-архива',
    'options.sameOrigin': 'Искать только файлы с того же домена, что и открытая страница',
    'options.strict': 'Считать вложениями только download/data-* ссылки или URL с известным расширением файла',
    'options.save': 'Сохранить',
    'options.reset': 'Сбросить настройки',
    'options.saved': 'Сохранено.',
    'options.wasReset': 'Настройки сброшены.',
    'options.error.hex': 'HEX-цвет должен быть в формате #RRGGBB или #RGB.',
    'options.error.selector': 'Ошибка CSS-селектора: {error}',

    'archive.pageTitle': 'Сборка ZIP — Attachment Collector',
    'archive.zipTitle': 'Сборка ZIP-архива',
    'archive.separateTitle': 'Скачивание файлов',
    'archive.preparing': 'Подготовка…',
    'archive.loading': 'Загрузка файлов…',
    'archive.buildZip': 'Собрать ZIP',
    'archive.downloadFiles': 'Скачать файлы',
    'archive.retry': 'Повторить неудачные',
    'archive.allowAndRetry': 'Разрешить доступ и повторить',
    'archive.close': 'Закрыть вкладку',
    'archive.failedTitle': 'Не удалось загрузить',
    'archive.zipNote': 'ZIP создаётся локально в памяти браузера. Для очень больших наборов файлов лучше использовать несколько меньших партий.',
    'archive.separateNote': 'Файлы сохраняются по одному в папку Attachment Collector внутри загрузок, с исходными расширениями.',
    'archive.summary': 'Выбрано файлов: {count}. Оставьте исходную страницу открытой до завершения загрузки.',
    'archive.readyToDownload': 'Готово к загрузке',
    'archive.checking': 'Загрузка и проверка файлов…',
    'archive.savingFile': 'Сохранение файла…',
    'archive.savingZip': 'Формирование и сохранение ZIP…',
    'archive.savedCount': 'Сохранено файлов: {count}',
    'archive.nothingSaved': 'Файлы не сохранены',
    'archive.failedCount': 'Не удалось скачать: {count}. Можно повторить только эти файлы.',
    'archive.allSaved': 'Все файлы сохранены.',
    'archive.error.allFailed': 'Не удалось скачать файлы. Причины указаны ниже; страницы ошибок не сохранялись как вложения.',
    'archive.error.save': 'Ошибка сохранения',
    'archive.error.zipLimit': 'Архив приблизился к пределу 4 ГБ. Скачайте этот файл отдельно или другой партией.',
    'archive.error.denied': 'Доступ не предоставлен. Для вложений Patreon разрешите доступ к patreon.com и patreonusercontent.com.',
    'archive.error.noJob': 'Задание не найдено. Вернитесь к расширению и снова выберите скачивание.',

    'unavailable.patreonPreview': 'Patreon показывает превью закрытого вложения. Войдите в аккаунт с доступом к публикации и повторите поиск.',

    'error.invalidSelector': 'Некорректный CSS-селектор: {error}',
    'error.needFileServer': 'Нужен доступ к серверу файлов {origin}. Нажмите «Разрешить доступ и повторить».',
    'error.noServerAccess': 'Не предоставлен доступ к серверу вложений. Нажмите «Разрешить доступ и повторить», включая доступ к patreonusercontent.com для файлов Patreon.',
    'error.redirectLoop': 'Циклическое перенаправление загрузки.',
    'error.tooManyRedirects': 'Слишком много перенаправлений загрузки.',
    'error.http': 'HTTP {status}.',
    'error.httpDenied': 'HTTP {status}. Откройте сайт и проверьте вход в аккаунт и доступ к вложению.',
    'error.partial': 'Сервер вернул только часть файла. Повторите загрузку.',
    'error.errorMessage': 'Сервер вернул сообщение об ошибке вместо вложения. Обновите страницу и повторите поиск.',
    'error.errorText': 'Сервер вернул текст ошибки вместо файла. Проверьте доступ к вложению.',
    'error.emptyFile': 'Сервер вернул пустой файл. Повторите загрузку.',
    'error.ambiguousLinks': 'На странице несколько ссылок на файл. Не удалось однозначно определить вложение.',
    'error.htmlInsteadOfFile': 'Вместо файла сайт вернул HTML-страницу. Откройте исходную страницу, проверьте вход и доступ к файлу, затем повторите поиск.',
    'error.unsupportedUrl': 'Неподдерживаемый адрес вложения.',
    'error.siteLoop': 'Сайт перенаправляет загрузку по кругу. Обновите список вложений.',
    'error.fetchFailed': 'Не удалось получить файл с {host}. Проверьте доступ расширения к сайту и серверу файлов, затем повторите загрузку.',
    'error.fetchFailedBrowser': 'Не удалось получить файл с {host}. Браузер: {errors}. Проверьте доступ расширения к сайту и серверу файлов, затем повторите загрузку.',
    'error.downloadFailed': 'Не удалось загрузить вложение.',
    'error.tooManyPages': 'Слишком много промежуточных страниц перед файлом. Обновите список вложений.',
    'error.saveInterrupted': 'Сохранение прервано: {reason}',
    'error.downloadCanceled': 'загрузка отменена',
    'error.sourceNavigated': 'Исходная вкладка перешла на другой сайт. Откройте страницу вложений и повторите поиск.',
    'error.sourceDataLost': 'Данные загрузки потеряны. Не закрывайте и не обновляйте исходную вкладку.',
    'error.sourceUnavailable': 'Исходная вкладка недоступна. Оставьте страницу вложений открытой.',
    'error.zipTooManyFiles': 'ZIP без Zip64 поддерживает максимум 65535 файлов.',
    'error.zipFileTooLarge': 'Файл {name} больше 4 ГБ и требует Zip64.',
    'error.zipTooLargeSplit': 'Архив превысил 4 ГБ и требует Zip64. Разбейте загрузку на несколько частей.',
    'error.zipTooLarge': 'Архив превысил 4 ГБ и требует Zip64.'
  }
};

let current = DEFAULT_LANGUAGE;

export function normalizeLanguage(value) {
  return Object.hasOwn(MESSAGES, value) ? value : DEFAULT_LANGUAGE;
}

export function getLanguage() {
  return current;
}

export function setLanguage(value) {
  current = normalizeLanguage(value);
  if (globalThis.document?.documentElement) document.documentElement.lang = current;
  return current;
}

export async function loadLanguage() {
  const { language } = await chrome.storage.local.get({ language: DEFAULT_LANGUAGE });
  return setLanguage(language);
}

export async function saveLanguage(value) {
  const language = setLanguage(value);
  await chrome.storage.local.set({ language });
  return language;
}

export function hasMessage(key) {
  return Object.hasOwn(MESSAGES[DEFAULT_LANGUAGE], key);
}

export function messageKeys(language = DEFAULT_LANGUAGE) {
  return Object.keys(MESSAGES[normalizeLanguage(language)]);
}

export function t(key, params = {}) {
  const template = MESSAGES[current][key] ?? MESSAGES[DEFAULT_LANGUAGE][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(params, name) ? String(params[name]) : match));
}

// Accepts a { key, params } message or text that is already final.
export function localize(message) {
  if (message && typeof message === 'object' && typeof message.key === 'string') return t(message.key, message.params);
  return message ? String(message) : '';
}

const ATTRIBUTES = [['i18nPlaceholder', 'placeholder'], ['i18nTitle', 'title'], ['i18nAriaLabel', 'aria-label']];

export function translatePage(root = document) {
  for (const element of root.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const [dataKey, attribute] of ATTRIBUTES) {
    const selector = `[data-${dataKey.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`;
    for (const element of root.querySelectorAll(selector)) element.setAttribute(attribute, t(element.dataset[dataKey]));
  }
}

export function fillLanguageSelect(select) {
  select.textContent = '';
  for (const { code, name } of LANGUAGES) select.add(new Option(name, code, false, code === current));
  select.value = current;
}
