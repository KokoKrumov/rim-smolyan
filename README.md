# Регионален исторически музей „Стою Шишков“ – Смолян

Част от изходния код на официалния уебсайт на Регионалния исторически музей „Стою Шишков“ – Смолян.

## 📋 Описание

Уебсайтът представя най-големия музей в Средните Родопи, който съхранява веществената памет на обитателите на най-високите части на планината през различните исторически периоди.

### Основни страници

- **Фондове** (`/collections`) – основни фондове и виртуални колекции, със страници за отделните експонати и навигация със стрелките на клавиатурата.
- **Експозиции** (`/exhibitions`) – постоянни и временни експозиции и архив.
- **Новини и събития** (`/news-and-events`) – общ списък и отделни списъци с новини (`/news`) и събития (`/events`). Pagination се показва след приключване на зареждането. Текущата страница е с плътен фон и bold номер само когато е отворена чрез `?page=` и докато infinite scroll не зареди следваща страница.
- **Къща музей „Ласло Наги“** (`/house-museum-laszlo-nagy`) – информация за художника, експозицията и посещенията.
- **За музея и музейни игри** (`/about-us`, `/museum-games`) – история, образователни програми и игри.
- **Услуги, цени и контакти** (`/services`, `/prices`, `/contact-us`) – услуги, билети, работно време и връзка с музея.
- **Подкрепа и административна информация** (`/support-us`, `/administrative`) – начини за подкрепа, документи и проекти.

## 🛠️ Технологичен стек

- **Frontend Framework:** React
- **State Management:** Redux Toolkit
- **Routing:** React Router
- **UI компоненти:** React Bootstrap, Styled Components
- **Интернационализация:** React Intl
- **Данни:** WordPress REST API, Axios
- **Build и стилове:** Vite, Sass (SCSS)
- **Публикуване:** Apache и PHP
- **Тестове:** Vitest и Playwright, с TypeScript

## 🚀 Инсталация и стартиране

### Предварителни изисквания

- Node.js, съвместим с `engines.node` в [`package.json`](package.json)
- npm
- PHP е необходим на сървъра и локално само за тестовете на PHP входната точка.

### Стъпки за инсталация

1. Клонирайте хранилището:

   ```bash
   git clone https://github.com/KokoKrumov/rim-smolyan.git
   cd rim-smolyan
   ```

2. Инсталирайте зависимостите според `package-lock.json`:

   ```bash
   npm ci
   ```

3. Стартирайте Vite в режим `dev`:

   ```bash
   npm run start:dev
   ```

По подразбиране сайтът се отваря на `http://localhost:3000` и използва staging WordPress API.

## 🔧 Конфигурация

Vite зарежда конфигурацията от [`environments/`](environments/) според избрания режим:

| Режим | Файл | Предназначение |
| --- | --- | --- |
| `dev` | [`.env.dev`](environments/.env.dev) | Локална разработка със staging WordPress API |
| `e2e` | [`.env.e2e`](environments/.env.e2e) | Playwright тестове с API mocks |
| `prod` | [`.env.prod`](environments/.env.prod) | Официалният сайт |
| `staging` | [`.env.staging`](environments/.env.staging) | Staging сайтът |

`VITE_API_URL` задава базовия URL на WordPress REST API, а `VITE_DOMAIN` – домейна на сайта без протокол.

## 📦 Build и публикуване

| Команда | Резултат |
| --- | --- |
| `npm run build:dev` | Build с настройките за режим `dev`. |
| `npm run build:prod` | Production build и `sitemap.xml`. |
| `npm run build:staging` | Staging build и `sitemap.xml`. |
| `npm run build` | Vite build в режим `production`; не зарежда `.env.prod` и не генерира sitemap. |
| `npm run start:prod` | Локален Vite сървър в режим `prod`, без изпълнение на PHP. |
| `npm run preview` | Локален преглед на вече създаден build, без изпълнение на PHP. |

Build файловете се записват в `build/`. Vite записва HTML шаблона като `react.html`,
копира `public/index.php` и генерира `seo.json`. При публикуване с Apache
използвайте `build/` като директория на сайта и настройте `index.php` като входна
точка за началната страница. Конфигурацията в [`deployment/.htaccess`](deployment/.htaccess)
насочва маршрутите на приложението към `index.php`. Vite не копира файловете от
[`deployment/`](deployment/); добавете ги към публикувания build според средата.
В [`robots.txt`](deployment/robots.txt) адресът на sitemap е за официалния домейн.

### SEO и sitemap

Заглавията, описанията и правилата за canonical URL са в
[`seoPages.json`](src/utilities/seoPages.json). За нова статична страница добавете
маршрут в [`AppRoutes.js`](src/components/AppRoutes.js) и SEO записи в `bg.pages`
(български) и `en.pages` (английски). Двете секции `bg` и `en` имат еднаква структура
(`siteName`, `notFound`, `pages`); `aliases` и `paginated` са общи за двата езика.
Vite записва SEO данните и URL адресите на сайта и API в `build/seo.json`.

PHP връща началния HTML с SEO данни на български. За разпознати URL адреси на статии
и експонати връща HTTP 200 с данните на съответната секция, без заявка към WordPress.
React зарежда съдържанието и обновява SEO данните за конкретната публикация.
Ако WordPress потвърди, че публикацията липсва, React задава `noindex`, но началният
HTTP статус остава 200. Непознатите маршрути връщат HTTP 404. При избор на английски
React използва английските SEO текстове за статичните страници; езиковата настройка
се пази в браузъра.

Canonical URL са без крайна наклонена черта, с изключение на началната страница (`/`).
За списъците с новини и събития canonical URL запазва `?page=` за страници след първата.

Production и staging командите генерират `build/sitemap.xml` след Vite build-а.
Генераторът включва статичните страници от `seo.json`, началните страници на колекциите
и публикациите от WordPress. Той извлича публикациите с една страницирана заявка за
всички нужни категории и премахва дублираните canonical URL. WordPress API трябва да
е достъпен при генерирането.
Готовият sitemap се публикува заедно с build-а и не се съхранява в Git.

## 🧪 Тестове

```bash
npm run test:unit                 # Vitest unit/component тестове
npm run test:unit -- store actions
npm run test:unit:watch           # Vitest в watch режим
npm run test:unit:coverage
npm run test:all                  # unit тестове, след това e2e тестове
```

Vitest тестовете са написани на TypeScript и са разположени в папки `__tests__/` в
[`src/`](src/). `npm run test:unit` първо проверява типовете чрез
[`tsconfig.unit.json`](tsconfig.unit.json). Тестовете могат да импортират JavaScript
файловете на приложението. Тестовете в [`phpEntry.test.ts`](src/__tests__/phpEntry.test.ts)
използват вградения PHP сървър и се пропускат, ако `php` не е наличен.

### End-to-end тестове (Playwright)

```bash
npx playwright install chromium firefox webkit   # еднократно – сваля браузърите
npm run test:e2e
npm run test:e2e -- prices --project=chromium
npm run test:e2e -- --ui
```

Тестовете в [`e2e/`](e2e/) се изпълняват в Chromium, Firefox и WebKit.
`npm run test:e2e` първо проверява типовете чрез [`e2e/tsconfig.json`](e2e/tsconfig.json).
Playwright стартира Vite в режим `e2e` на `http://127.0.0.1:3100`.

Импортирайте `test` и `expect` от [`e2e/support/test.ts`](e2e/support/test.ts).
Този файл подменя WordPress отговорите с fixtures от [`e2e/fixtures/`](e2e/fixtures/),
блокира външните заявки и отчита API заявки без mock като грешка в теста.
За конкретен сценарий регистрирайте `mockPost` или `mockCategoryPosts` преди навигацията.

## 📁 Структура на проекта

```
rim-smolyan/
├── src/
│   ├── actions/         # Redux actions за съвместимост
│   ├── api/             # Клиенти за WordPress API и локални JSON файлове
│   ├── assets/          # Изображения, шрифтове и SCSS стилове
│   ├── components/      # React маршрути, страници и общи компоненти
│   ├── store/           # Redux Toolkit store, slices и selectors
│   ├── styles/          # Споделени променливи за стилове
│   ├── translations/    # Преводи на български и английски
│   └── utilities/       # Помощни функции и SEO конфигурация
├── public/              # PHP входна точка и статични файлове
├── deployment/          # Apache конфигурация и robots.txt
├── environments/        # Конфигурация за Vite режимите
├── scripts/             # Генериране на sitemap
├── e2e/                 # End-to-end тестове (Playwright)
└── build/               # Генерирани файлове, извън Git
```

### Преводи и съдържание

При промяна на интерфейса обновете българските и английските текстове в
[`src/translations/`](src/translations/). За съдържание от WordPress проверете
съответните заявки в [`src/store/`](src/store/) и [`src/api/`](src/api/).

Описанията на категориите съдържат URL адресите на изображенията за преглед, но не
и размерите им. При добавяне или замяна на статично изображение за преглед на
колекция обновете размерите му в
[`collectionPreviewImageProps.js`](src/utilities/collectionPreviewImageProps.js).
Така се запазва място за изображението още преди зареждането му, без да се променя
съотношението на страните.

## 📄 Лиценз и авторски права

Изходният код на приложението в това хранилище е лицензиран под
[EUPL-1.2](LICENSE). Лицензът се отнася до кода на проекта, включително
програмните файлове и стиловете, освен ако за конкретен компонент не е посочено
друго. [Официалният български превод на EUPL-1.2](https://interoperable-europe.ec.europa.eu/sites/default/files/inline-files/EUPL%20v1_2%20BG.txt)
е предоставен от Европейската комисия.

Лицензът на кода не предоставя права върху музейни снимки, текстове, архивни
материали, лога и други визуални материали, нито върху съдържание, получено от
WordPress. Тези материали може да имат отделни правоносители и условия за ползване.
Шрифтовете и софтуерът на трети страни също остават под съответните си лицензи;
например лицензът за Sofia Sans е в
[`src/assets/fonts/SofiaSans/OFL.txt`](src/assets/fonts/SofiaSans/OFL.txt).

## 🔗 Контакти и полезни връзки

- [Официален сайт на РИМ – Смолян](https://museumsmolyan.eu/)
- [Контакти на музея](https://museumsmolyan.eu/contact-us)
- [Facebook](https://www.facebook.com/museum.smolyan)
- [Instagram](https://www.instagram.com/museumsmolyan)
