# GreenData (`expo.greendatasoft.ru`) — Справочник API, DOM-селекторов и интеграций

Документ собран по результатам инспекции живого стенда `https://expo.greendatasoft.ru` и кодовой базы `gd-helper-extension`. Предназначен для быстрой разработки новых фич и создания скилла для работы со стендом GreenData.

---

## 1. URL-структура и навигация SPA

- **Базовый origin:** `https://expo.greendatasoft.ru`
- **Карточка объекта:** `/#/card/{cardId}/type/{typeId}?_k={routeKey}`
  - Пример: `/#/card/10244/type/10177?_k=xzit98`
  - `cardId` — числовой ID объекта (`10244`)
  - `typeId` — числовой ID типа объекта (`10177`)
  - `_k=...` — временный ключ React Router (при сравнении URL нужно отбрасывать `?_k=...`)
- **Боковое меню (`aside` / `[role="complementary"]`):** открывается кнопкой `i.fa.fa-bars.sidebar-control-button` в `.navbar-header.flex-container`.

### Ключевые маршруты меню

| Раздел | Маршрут | Примечания |
|---|---|---|
| Задачи | `#/registry/Task` | Ident `TASKS`, модуль `WfProcessTaskRegistry`, тип `103361` (`WF_PROCESS_TASK`). Кнопки `+` на тулбаре нет. |
| Задачи и проверки | `#/REGISTRY/TASK_CHECK/TASK_CHECK/8253590` | Реестр проверок |
| Задачи Тест | `#/REGISTRY/WF_PROCESS_TASK/WF_PROCESS_TASK/1202504` | Тестовый реестр задач |
| Создание обновлений | `#/CreateUpdate` | `Администрирование → Обновления → Создание обновлений` |
| Установка обновлений | `#/InstallUpdate` | `Администрирование → Обновления → Установка обновлений` |
| Сохранённые обновления | `#/SavedUpdates` | `Администрирование → Обновления → Сохранённые обновления` |
| Пакеты обновлений (РЭЦ) | `#/REGISTRY/MARMOT_GUF_BATCH/MARMOT_GUF_BATCH` | Тип `7341632`, заголовок `РЭЦ. Пакет обновлений` |
| Аудит действий / изменений / обновлений | `#/REGISTRY/SYS_AU_ACTION/SYS_AU_ACTION/827043` и др. | Раздел `Администрирование → Аудит` (`SYS_AU_CHANGE_TYPE_ATTR`, `SYS_AU_UPDATE`, `SYS_AU_ACC_*`) |
| Журналы сбоев интеграций | `#/REGISTRY/MONITOR_FAIL_SAVE_FILE/...`, `MONIITOR_FILE_TRANS_ESM`, `CMDM_OPERATIONS_BOOK` | `Администрирование → Управление объектами` |

---

## 2. Backend API стенда GreenData

Все запросы выполняются с текущей сессионной cookie (`credentials: 'include'`) из контекста вкладки браузера.

### Определение типа объекта и метаданных карточки

1. **По `typeId` (быстрый справочник типов):**
   - `POST /api/sys/objTypes/list` с телом `{ "ids": [10177] }`
   - Ответ:
     ```json
     {
       "10177": {
         "id": 10177,
         "name": "Выражение",
         "ident": "SYS_OBJ_TYPE_EXP",
         "localeNames": { "en": "Expression", "ru": "Выражение" }
       }
     }
     ```
   - Также доступен `GET /api/sys/objTypesByIds`.

2. **По `cardId` (активный визуал и тип владельца):**
   - `GET /api/sys/dynamicObjects/{cardId}/visuals/active?screenWidth=...`
   - Полезные поля ответа:
     - `name`: например, `"Форма по умолчанию для \"Выражение\""`
     - `ownerTypeId`: `10177`
     - `ownerType`: `{ id: 10177, name: "Выражение", ident: "SYS_OBJ_TYPE_EXP", localeNames: { en: "Expression", ru: "Выражение" } }`

3. **Список динамических объектов (карточка целиком):**
   - `POST /api/sys/dynamicObjects/list`
   - Поля объекта `<uuid>.data.values`:
     - `ID.value` → `10244`
     - `NAME.value` / `NAME.locales.ru` → `"Объект №10244"`
     - `TYPE_ID.value[0].values` → `{ ID.value: 10177, NAME.value: "Выражение", IDENT.value: "SYS_OBJ_TYPE_EXP" }`

4. **Атрибуты типа и визуалы:**
   - `GET /api/sys/objTypes/{typeId}/objAttrs` (`contextObjType.{ id, name, ident }`)
   - `POST /api/sys/objTypes/{typeId}/visuals`
   - `POST /api/sys/objTypes/{typeId}/objectFolderId?objId={cardId}`
   - `GET /api/sys/objectTypes/{typeId}/objExtTypes`

### Сбои, задачи и обновления

- **Сбои объекта:** `GET /api/wf/objects/{cardId}/failures` → возвращает массив сбоев (или `[]`).
- **Задачи WF:** `POST /api/wf/tasks/` и проверка прав `GET /api/sys/accessRigths/checkAccess?idOrUuidOrIdent=103361&privilegeIdent=CREATE`.
- **Обновления:**
  - `GET /api/sys/update/isCreateUpdateAllowed`
  - `GET /api/sys/audit/updates/last`
  - `GET /api/sys/update/git/enabled`
  - `POST /api/sys/registries/225877/flat-tree-paginated`
- **Отладка / Sentry:** `GET /api/debug/isAllowed`, `GET /api/sys/sentry/properties/`.

---

## 3. DOM-селекторы GreenData

### Название объекта на карточке (без дат и версий)

Приоритетный элемент — жирный инпут в контроле наименования:
```html
<div class="control" style="display: flex; flex-direction: column; width: 100%;">
  <span class="... full-width-tooltip">
    <input type="text" class="... base-theme-input" value="БП НБ ЮЛ. Стереть объект НБ из ЗИ при формировании новой НБ" style="text-align: left; font-weight: bold;">
  </span>
</div>
```
- **Селектор:** `.control .full-width-tooltip input.base-theme-input` (с проверкой `font-weight: bold` / `>= 600`), значение берётся из `input.value`.
- **Фоллбэк-селекторы заголовка:** `.page-name-wrapper .page-h` (`title` атрибут или текст без тултипов/иконок), `.page-header-title`, `.form-title`, `h1`.
- В заголовках может встречаться суффикс вида `(Версия №1 от YYYY-MM-DD)` — его стоит очищать при формировании имени файла.

### Тип объекта в тулбаре карточки

- **Контейнер:** `.visual-settings-control` / `.visualSettingsControl`
- **Внутренний текст метки:** `span[class*="LJdGz"], span[class*="zhI7f"], div[class*="_12uCt"]` (исключая тултип-дубликат `span[class*="_2I0rRBp"]` и кнопки `Выбрать элемент` / `Дополнительные действия`).
- Формат текста: `Форма по умолчанию для "<Тип>"` (например, `Форма по умолчанию для "Выражение"`).

### Таблица «Прикрепленные файлы» в релизном пакете

- **Ячейки наименований:** `td[data-cell="Наименование"]`, `td.e-rowcell[data-cell="Наименование"]`
- Имя `.guf`-файла берётся из `title`, `aria-label` или `textContent`.
- Стандартный формат файла в релизном пакете: `000380_CHR_REC_FINAPP-8241_Размер комиссии.guf`.

### Ошибки и уведомления в UI

- **Модальные окна ошибок:** `[role="dialog"]`, `.e-dialog`, `.ant-modal-content`, `.modal-content`, `.gd-error-modal`, `.swal2-popup`.
- **Тосты / алерты:** `.ant-notification-notice`, `.ant-message-notice`, `.alert-danger`, `.toast-error`, `[role="alert"]`.

---

## 4. Форма создания задачи GreenData (интеграция с YouTrack)

Поля идентифицируются по `data-ident` (или тексту label как фоллбэк):

| Поле | `data-ident` | Label |
|---|---|---|
| TFS (US/BP) | `TFS_STR` | `TFS (US/BP)` |
| YT/Git | `YT_STR` | `YT/Git` |
| Наименование задачи | `NAME_TASK_STR` | `Наименование задачи` |
| Модуль | `PROJECT_MODUL_ID` (или `*MODUL*`) | начинается с `модуль` |

- **Триггер выпадашки `Модуль`:** `[data-ident="PROJECT_MODUL_ID"] button.choose-element-icon` (`title="Выбрать элемент"`, не путать с соседней `button[title="Дополнительные действия"]`).
- **Портал списка:** рендерится в `body` как `.dropdown-selection`:
  - Поиск: `.dropdown-selection .dropdown-search input.input-search[placeholder="Поиск"]`
  - Опции: `ul.flat-dropdown-list > li[title="<name>"]` (значение по умолчанию: `Финансовый конвейер`). Escape портал не закрывает — закрывается повторным кликом по триггеру.

**Важно для React-валидации GreenData:** простая установка `el.value = ...` не снимает красную подсветку обязательного поля. Нужен «человеческий» ввод: `focus` → `document.execCommand('insertText')` (с фоллбэком на `Object.getOwnPropertyDescriptor(proto, 'value').set` + `InputEvent`) → `change` → `blur`.

---

## 5. Точки интеграции в `gd-helper-extension`

- **Определение типа/заголовка со вкладки и кэш `window.__gdObjTypeCache`:** [tabUtils.ts](file:///D:/Code/Vibe/guf-packer-extension/src/utils/tabUtils.ts) (`getActiveTabInfo`, `extractGreenDataPageNameFromDom`, `matchSectionForType`, `resolveDetectedTypeName`).
- **Автосбор скачанных `.guf` (чистые имена без дат):** [useAutoCollector.ts](file:///D:/Code/Vibe/guf-packer-extension/src/hooks/useAutoCollector.ts).
- **Автосвязка скачанных `.guf` с разделом «Задачи»:** [App.tsx](file:///D:/Code/Vibe/guf-packer-extension/src/sidepanel/App.tsx) (`autoMarkTaskItemCollected`).
- **Сверка с релизным пакетом и подсветка открытой карточки:** [FileTable.tsx](file:///D:/Code/Vibe/guf-packer-extension/src/components/table/FileTable.tsx), [FileRowItem.tsx](file:///D:/Code/Vibe/guf-packer-extension/src/components/table/FileRowItem.tsx).
- **Заполнение формы задачи из YouTrack:** [greenDataTaskFormInjector.ts](file:///D:/Code/Vibe/guf-packer-extension/src/utils/greenDataTaskFormInjector.ts).
- **Захват ошибок и сбоев в GD-Trace:** [greenDataErrorDetector.ts](file:///D:/Code/Vibe/guf-packer-extension/src/utils/greenDataErrorDetector.ts), [LogsTool.tsx](file:///D:/Code/Vibe/guf-packer-extension/src/components/logs/LogsTool.tsx).
