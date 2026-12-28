# Контракт конечного железнодорожного профиля v1

## Источник истины

JSON-совместимый объект без исполняемых строк. Рекомендуемое расширение файла — `*.railway`, совместимое прежнее — `*.railway.json`. Их содержимое и версия v1 одинаковы; CLI не определяет семантику по суффиксу. Сохраняйте одну авторитетную модель, не две вручную синхронизируемые копии. Строгий набор полей:

- `version: 1`, `name`, `initial`.
- `stations: [{id,label,terminal?}]`: уникальные ID, начальная и хотя бы одна конечная указаны; конечная не имеет исходящих путей.
- Необязательный `eventLabels: {eventId: "подпись"}` содержит только объявленные `tracks[].on`, не более 512 ключей. Непустая строка до 128 UTF-16 единиц без управляющих символов. Подписи исключительно для представления; не участвуют в dispatch, guards, проверке, сценариях или state keys. При отсутствии подписи показывается ID; одинаковые подписи оставляют ID различимым.
- `domains: {field: [value,...]}`: непустые конечные множества примитивов (null, boolean, string, safe integer без -0); `initialData` задаёт все и только объявленные поля.
- `tracks: [{id,from,to,on,when?,set?,effect?}]`: уникальный ID; `when` — конъюнкция равенств полей константам (пустая = истина); `set` — одновременные присваивания допустимых констант; `effect` — только имя намерения, без запуска внешнего действия.
- `forbidden: [{name,station,when?}]`: состояние запрещено, если совпадают станция и все равенства. Эти правила не являются условиями разрешения переходов.

ID: латинская буква, затем до 63 букв/цифр, дефисов или подчёркиваний (кроме зарезервированных ключей). Неявные значения, неизвестные поля, произвольные выражения и функции отвергаются. Ограничения: 128 станций, 512 путей, 32 поля по 32 значения; BFS по умолчанию 4096 достижимых конфигураций. Увеличение до 65536 — явная опция библиотеки, не обещание производительности.

## Операционная семантика

Конфигурация — (станция, полная оценка полей). Для одного события вычислить множество путей из станции с этим событием и истинным условием. Ровно один путь: атомарно применить `set`, перейти в `to`, вернуть имя эффекта. Ноль или два и более: `blocked` или `ambiguous`, исходная конфигурация неизменна, эффектов нет. Терминальные станции не переходят по последующим событиям. Никаких встроенных таймеров, скрытой конкуренции и автоматического исполнения эффекта.

`signals` даёт зелёный только единственному разрешённому пути на данное событие. Разные события могут иметь свои зелёные сигналы одновременно; выбор события принадлежит внешнему окружению.

## Проверка

`check` делает BFS по всем объявленным событиям на каждой достижимой конфигурации. Ключ конфигурации — ID станции и значения полей в стабильном порядке. Допускаются циклы. Нарушения: запрещённая конфигурация, неоднозначный переход, нетерминальный тупик, отсутствие достижимого конца после полного обхода. Свидетельства — кратчайшие маршруты BFS до соответствующей конфигурации, включающие событие/ID пути. При исчерпании лимита статус incomplete (если уже найдена ошибка — violation с complete=false); не выводить список недостижимых станций как доказанный в неполном обходе. Не проверяет гарантированное достижение конца при любом внешнем расписании, справедливость, временные свойства, I/O, конкурентное выполнение и реальные данные вне домена.

Фактическая трасса `replay` получена вызовом dispatch для каждой попытки события; blocked/ambiguous также сохраняются. HTML-проигрыватель читает эти результаты; у него нет собственного второго исполнителя. Для параллельных и встречных рельсов и повторных петель рисуются различные кривые по стабильным ID, подпись показывает ID, подсказка — событие/условия. Сведения о текущем шаге содержат его точный номер, статус, ID пройденного рельса или список неоднозначных кандидатов, исходную/целевую станции и данные; при blocked/ambiguous не подсвечивается несуществующее движение. Совпадения общих портов и пересечения плотных графов возможны, но геометрия не меняет семантику. Статический SVG — первая конфигурация того же представления, проверяемая на дрейф тестом.

## Дальнейшая композиция

Отдельно согласовать иерархический вызов станций/автоматов и ограниченных ресурсов (места/фишки из сетей Петри), явные события и выходы. Затем определить семантическое соответствие существующим ДРАКОН DSL и проверкам (не общий перевод произвольного графа). Не добавлять новые поля, пока исполнитель, визуализатор и проверяющий не разделяют одни и те же значения и переходы.

## Acceptance and generation

The canonical runtime is `src/railway-engine.cjs`; the ESM entry `src/railway.js` re-exports its public API. The text parser is the same as the extension at the [pinned downstream baseline](downstream-sync.md). It rejects duplicate keys, JSON nesting deeper than 16, source longer than 262144 UTF-16 code units, fractional/exponent/noncanonical or unsafe integer tokens (including `-0`), and unknown model fields. Importing an object is still supported by `defineRailway`; for text use `parseRailway`.

A separate `*.scenarios.json` document has `version:1`, exact expected `initial`, expected `check` report, and `scenarios:[{id,trace}]`. Each expected step contains `event,status,from,to,tracks,data,effects`. `tracks` is a one-element list for a moved transition, an empty list when blocked, or all matching candidate IDs in source order when ambiguous. `data` is the complete resulting valuation. The checker report uses the same fields as the executor; its finding paths use the same compact expected-step representation. Examples: [good](../examples/order.scenarios.json) and [intentionally broken](../examples/order-broken.scenarios.json). Define expectations independently from requirements. Matching the intentionally broken check is evidence that the failure is reproduced; it does not permit deployment.

`generate` validates source text and emits a deterministic, self-contained Node CommonJS module (`.cjs`). It contains the source text as a quoted string, the canonical runtime bytes, and source/runtime SHA-256 headers. It exports the compiled instance with `initial,signals,dispatch,replay,check`; it does not translate arbitrary source code, run effects, or specialize external adapters. `check-generated` compares the file byte-for-byte against current source and runtime; it is read-only. Only regenerate an output file marked generated by this tool. No generated code is authoritative. The finite model remains the source of truth, and the runtime is shared with the viewer.

CLI accepts at most 512 replay events and 128 acceptance scenarios with at most 512 expected steps each. CLI checking uses the original 4096-configuration default. The extension's interactive limit is lower (256); incomplete remains incomplete. Runtime changes require re-generation, parity tests and downstream synchronization.

### Единое представление SVG

`src/railway-diagram.cjs` — канонический портативный модуль **только представления**. Геометрия, векторные значки (депо, станция, конечная; условие/действие только для реально объявленных рельсов), форма и цвет сигналов, реальные ID и точный кадр одинаковы для CLI SVG, HTML replay и совместимого снимка VS Code. Не выводится фиктивный вызов: v1 не поддерживает вызовы/иерархию. Это не второй исполнитель. `diagram model output.svg [events...]` рисует последнее фактическое состояние; `--counterexample <zero-based finding index>` повторно воспроизводит найденный путь при лимите 256 и подсвечивает его. Обычный SVG без событий — начальный кадр, светлая тема. По сравнению с прежней круговой схемой учебный `order.svg` намеренно перегенерирован в карточки общего представления.

Annotation leaders are thin dotted presentation-only lines, never tracks. Label placement does not change the graph or executable state.
