/**
 * Демонстраційні дані реєстру: екосистеми, дозволені теги, користувачі та бібліотеки.
 * Описи бібліотек складено самостійно українською мовою; посилання ведуть на
 * публічні репозиторії відповідних проєктів.
 * @module db/seed-data
 */

export const ECOSYSTEMS = [
  { name: 'JavaScript', packageManager: 'npm', installTemplate: 'npm install {package}' },
  { name: 'TypeScript', packageManager: 'npm', installTemplate: 'npm install {package}' },
  { name: 'Python', packageManager: 'pip', installTemplate: 'pip install {package}' },
  { name: 'PHP', packageManager: 'Composer', installTemplate: 'composer require {package}' },
  { name: 'Java', packageManager: 'Gradle', installTemplate: "implementation '{package}'" },
  { name: 'C#', packageManager: 'NuGet', installTemplate: 'dotnet add package {package}' },
  { name: 'Rust', packageManager: 'Cargo', installTemplate: 'cargo add {package}' },
  { name: 'Go', packageManager: 'Go modules', installTemplate: 'go get {package}' },
  { name: 'Ruby', packageManager: 'RubyGems', installTemplate: 'gem install {package}' },
];

export const TAGS = [
  'api',
  'async',
  'backend',
  'cli',
  'data-science',
  'database',
  'date-time',
  'framework',
  'frontend',
  'http',
  'json',
  'logging',
  'machine-learning',
  'orm',
  'security',
  'testing',
  'ui',
  'utilities',
  'validation',
  'web',
];

/** Демонстраційні користувачі (пароль для всіх – DEMO_PASSWORD). */
export const DEMO_PASSWORD = 'User12345!';
export const USERS = [
  { key: 'olena', email: 'olena.koval@example.com', displayName: 'Олена Коваль' },
  { key: 'andrii', email: 'andrii.melnyk@example.com', displayName: 'Андрій Мельник' },
  { key: 'iryna', email: 'iryna.bondar@example.com', displayName: 'Ірина Бондар' },
  { key: 'taras', email: 'taras.shevchuk@example.com', displayName: 'Тарас Шевчук' },
  { key: 'mariia', email: 'mariia.lysenko@example.com', displayName: 'Марія Лисенко' },
  { key: 'dmytro', email: 'dmytro.hnatiuk@example.com', displayName: 'Дмитро Гнатюк' },
];

/**
 * Бібліотеки. Поле owner – ключ користувача ('admin' – адміністратор),
 * ratings – оцінки інших користувачів (формують середній рейтинг).
 */
export const LIBRARIES = [
  {
    name: 'Express',
    packageName: 'express',
    version: '4.21.2',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/expressjs/express',
    owner: 'olena',
    tags: ['web', 'backend', 'framework', 'http'],
    description:
      'Мінімалістичний і гнучкий веб-фреймворк для Node.js: маршрутизація, ланцюжки проміжних обробників (middleware) та зручна робота з HTTP-запитами й відповідями.',
    ratings: [5, 5, 4, 5],
  },
  {
    name: 'React',
    packageName: 'react',
    version: '18.3.1',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/facebook/react',
    owner: 'andrii',
    tags: ['frontend', 'ui'],
    description:
      'Бібліотека для побудови користувацьких інтерфейсів із компонентів. Декларативний опис стану, віртуальний DOM і хуки для повторного використання логіки.',
    ratings: [5, 5, 5, 4, 5],
  },
  {
    name: 'Axios',
    packageName: 'axios',
    version: '1.7.9',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/axios/axios',
    owner: 'olena',
    tags: ['http', 'api', 'async'],
    description:
      'HTTP-клієнт на основі промісів для браузера та Node.js із перехоплювачами запитів, тайм-аутами, скасуванням і автоматичним перетворенням JSON.',
    ratings: [5, 4, 4],
  },
  {
    name: 'Lodash',
    packageName: 'lodash',
    version: '4.17.21',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/lodash/lodash',
    owner: 'taras',
    tags: ['utilities'],
    description:
      'Набір утиліт для роботи з масивами, об’єктами, рядками та функціями: глибоке копіювання, debounce і throttle, групування та сортування колекцій.',
    ratings: [4, 4, 3, 5],
  },
  {
    name: 'Day.js',
    packageName: 'dayjs',
    version: '1.11.13',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/iamkun/dayjs',
    owner: 'iryna',
    tags: ['date-time', 'utilities'],
    description:
      'Легка бібліотека для розбору, перевірки, форматування та обчислень з датами, API якої сумісний із Moment.js, а розмір не перевищує кількох кілобайтів.',
    ratings: [5, 4],
  },
  {
    name: 'Jest',
    packageName: 'jest',
    version: '29.7.0',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/jestjs/jest',
    owner: 'mariia',
    tags: ['testing'],
    description:
      'Фреймворк тестування JavaScript-коду з паралельним запуском тестів, моками модулів, тестуванням знімками та вбудованим звітом про покриття коду.',
    ratings: [5, 4, 5],
  },
  {
    name: 'Sequelize',
    packageName: 'sequelize',
    version: '6.37.5',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/sequelize/sequelize',
    owner: 'admin',
    tags: ['orm', 'database'],
    description:
      'ORM для Node.js з підтримкою PostgreSQL, MySQL, MariaDB, SQLite та MSSQL: опис моделей, асоціації, транзакції та міграції схеми бази даних.',
    ratings: [4, 3, 4],
  },
  {
    name: 'Winston',
    packageName: 'winston',
    version: '3.17.0',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/winstonjs/winston',
    owner: 'dmytro',
    tags: ['logging'],
    description:
      'Універсальна бібліотека журналювання для Node.js з рівнями важливості, форматами виведення та транспортами для файлів, консолі й зовнішніх сервісів.',
    ratings: [4, 4],
  },
  {
    name: 'Zod',
    packageName: 'zod',
    version: '3.24.1',
    ecosystem: 'TypeScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/colinhacks/zod',
    owner: 'andrii',
    tags: ['validation', 'json'],
    description:
      'Бібліотека оголошення схем і валідації даних для TypeScript, що автоматично виводить статичні типи з опису схеми та надає зрозумілі повідомлення про помилки.',
    ratings: [5, 5, 4],
  },
  {
    name: 'Prisma',
    packageName: 'prisma',
    version: '6.1.0',
    ecosystem: 'TypeScript',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/prisma/prisma',
    owner: 'taras',
    tags: ['orm', 'database'],
    description:
      'ORM для Node.js і TypeScript з декларативною схемою даних, генерацією міграцій та типобезпечним клієнтом запитів до реляційних і документних СУБД.',
    ratings: [4, 5],
  },
  {
    name: 'Requests',
    packageName: 'requests',
    version: '2.32.3',
    ecosystem: 'Python',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/psf/requests',
    owner: 'mariia',
    tags: ['http', 'api'],
    description:
      'Проста й виразна HTTP-бібліотека для Python: сесії з cookies, автентифікація, завантаження файлів, автоматичне декодування відповіді та повторні спроби.',
    ratings: [5, 5, 4, 5],
  },
  {
    name: 'Django',
    packageName: 'Django',
    version: '5.1.4',
    ecosystem: 'Python',
    license: 'BSD-3-Clause',
    repositoryUrl: 'https://github.com/django/django',
    owner: 'admin',
    tags: ['web', 'backend', 'framework', 'orm'],
    description:
      'Високорівневий веб-фреймворк Python з вбудованим ORM, адміністративною панеллю, системою шаблонів і захистом від типових атак (CSRF, XSS, SQL-ін’єкції).',
    ratings: [5, 4, 5],
  },
  {
    name: 'Flask',
    packageName: 'Flask',
    version: '3.1.0',
    ecosystem: 'Python',
    license: 'BSD-3-Clause',
    repositoryUrl: 'https://github.com/pallets/flask',
    owner: 'dmytro',
    tags: ['web', 'backend', 'framework'],
    description:
      'Легкий WSGI-фреймворк для створення веб-застосунків і REST API на Python з мінімальним набором обов’язкових залежностей і системою розширень.',
    ratings: [4, 4, 5],
  },
  {
    name: 'NumPy',
    packageName: 'numpy',
    version: '2.2.1',
    ecosystem: 'Python',
    license: 'BSD-3-Clause',
    repositoryUrl: 'https://github.com/numpy/numpy',
    owner: 'iryna',
    tags: ['data-science'],
    description:
      'Фундаментальна бібліотека наукових обчислень на Python: багатовимірні масиви, векторизовані операції, лінійна алгебра та генерація випадкових чисел.',
    ratings: [5, 5],
  },
  {
    name: 'pandas',
    packageName: 'pandas',
    version: '2.2.3',
    ecosystem: 'Python',
    license: 'BSD-3-Clause',
    repositoryUrl: 'https://github.com/pandas-dev/pandas',
    owner: 'iryna',
    tags: ['data-science'],
    description:
      'Інструменти аналізу та обробки табличних даних: структура DataFrame, групування, об’єднання таблиць, робота з часовими рядами та пропущеними значеннями.',
    ratings: [5, 4, 4],
  },
  {
    name: 'scikit-learn',
    packageName: 'scikit-learn',
    version: '1.6.0',
    ecosystem: 'Python',
    license: 'BSD-3-Clause',
    repositoryUrl: 'https://github.com/scikit-learn/scikit-learn',
    owner: 'mariia',
    tags: ['machine-learning', 'data-science'],
    description:
      'Бібліотека машинного навчання: класифікація, регресія, кластеризація, зниження розмірності, відбір ознак і оцінювання якості моделей.',
    ratings: [5, 4],
  },
  {
    name: 'pytest',
    packageName: 'pytest',
    version: '8.3.4',
    ecosystem: 'Python',
    license: 'MIT',
    repositoryUrl: 'https://github.com/pytest-dev/pytest',
    owner: 'taras',
    tags: ['testing'],
    description:
      'Фреймворк тестування Python з лаконічними перевірками через assert, фікстурами, параметризацією тестів і розширюваною системою плагінів.',
    ratings: [5, 5, 4],
  },
  {
    name: 'Laravel',
    packageName: 'laravel/framework',
    version: '11.36.1',
    ecosystem: 'PHP',
    license: 'MIT',
    repositoryUrl: 'https://github.com/laravel/framework',
    owner: 'andrii',
    tags: ['web', 'backend', 'framework'],
    description:
      'Веб-фреймворк PHP з виразним синтаксисом, ORM Eloquent, чергами задач, плануванням подій і вбудованою системою автентифікації користувачів.',
    ratings: [4, 5, 4],
  },
  {
    name: 'Guzzle',
    packageName: 'guzzlehttp/guzzle',
    version: '7.9.2',
    ecosystem: 'PHP',
    license: 'MIT',
    repositoryUrl: 'https://github.com/guzzle/guzzle',
    owner: 'olena',
    tags: ['http', 'api', 'async'],
    description:
      'HTTP-клієнт для PHP, що спрощує надсилання запитів та інтеграцію з веб-сервісами; підтримує асинхронні запити, проміжні обробники та потокову передачу.',
    ratings: [4, 4],
  },
  {
    name: 'Monolog',
    packageName: 'monolog/monolog',
    version: '3.8.1',
    ecosystem: 'PHP',
    license: 'MIT',
    repositoryUrl: 'https://github.com/Seldaek/monolog',
    owner: 'dmytro',
    tags: ['logging'],
    description:
      'Бібліотека журналювання для PHP з обробниками для файлів, сокетів, поштових скриньок, баз даних і зовнішніх сервісів моніторингу.',
    ratings: [4],
  },
  {
    name: 'Guava',
    packageName: 'com.google.guava:guava:33.4.0-jre',
    version: '33.4.0',
    ecosystem: 'Java',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/google/guava',
    owner: 'admin',
    tags: ['utilities'],
    description:
      'Базові бібліотеки Google для Java: незмінні колекції, кешування, примітиви, обробка рядків, утиліти паралелізму та вводу-виводу.',
    ratings: [5, 4],
  },
  {
    name: 'Jackson Databind',
    packageName: 'com.fasterxml.jackson.core:jackson-databind:2.18.2',
    version: '2.18.2',
    ecosystem: 'Java',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/FasterXML/jackson-databind',
    owner: 'taras',
    tags: ['json'],
    description:
      'Серіалізація та десеріалізація об’єктів Java у JSON і назад з підтримкою анотацій, власних серіалізаторів і поліморфних типів.',
    ratings: [4, 4, 3],
  },
  {
    name: 'Newtonsoft.Json',
    packageName: 'Newtonsoft.Json',
    version: '13.0.3',
    ecosystem: 'C#',
    license: 'MIT',
    repositoryUrl: 'https://github.com/JamesNK/Newtonsoft.Json',
    owner: 'andrii',
    tags: ['json'],
    description:
      'Високопродуктивний фреймворк для роботи з JSON у .NET: серіалізація об’єктів, LINQ to JSON, перетворення між JSON і XML.',
    ratings: [5, 4],
  },
  {
    name: 'Serilog',
    packageName: 'Serilog',
    version: '4.2.0',
    ecosystem: 'C#',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/serilog/serilog',
    owner: 'dmytro',
    tags: ['logging'],
    description:
      'Бібліотека структурованого журналювання для .NET із великою кількістю приймачів подій та збагаченням записів контекстними властивостями.',
    ratings: [5],
  },
  {
    name: 'Serde',
    packageName: 'serde',
    version: '1.0.217',
    ecosystem: 'Rust',
    license: 'MIT',
    repositoryUrl: 'https://github.com/serde-rs/serde',
    owner: 'olena',
    tags: ['json'],
    description:
      'Фреймворк для ефективної та узагальненої серіалізації й десеріалізації структур даних Rust у JSON, YAML, TOML та інші формати.',
    ratings: [5, 5],
  },
  {
    name: 'Tokio',
    packageName: 'tokio',
    version: '1.42.0',
    ecosystem: 'Rust',
    license: 'MIT',
    repositoryUrl: 'https://github.com/tokio-rs/tokio',
    owner: 'andrii',
    tags: ['async', 'backend'],
    description:
      'Асинхронне середовище виконання для Rust: багатопотоковий планувальник задач, неблокуючий мережевий ввід-вивід, таймери та канали.',
    ratings: [5, 4],
  },
  {
    name: 'Gin',
    packageName: 'github.com/gin-gonic/gin',
    version: '1.10.0',
    ecosystem: 'Go',
    license: 'MIT',
    repositoryUrl: 'https://github.com/gin-gonic/gin',
    owner: 'taras',
    tags: ['web', 'backend', 'framework', 'http'],
    description:
      'Високопродуктивний HTTP веб-фреймворк для Go з маршрутизатором на основі radix-дерева, групуванням маршрутів і валідацією вхідних даних.',
    ratings: [4, 5, 4],
  },
  {
    name: 'Cobra',
    packageName: 'github.com/spf13/cobra',
    version: '1.8.1',
    ecosystem: 'Go',
    license: 'Apache-2.0',
    repositoryUrl: 'https://github.com/spf13/cobra',
    owner: 'mariia',
    tags: ['cli'],
    description:
      'Бібліотека для створення консольних застосунків на Go з підкомандами, прапорцями, автоматичною довідкою та автодоповненням у командній оболонці.',
    ratings: [4],
  },
  {
    name: 'Ruby on Rails',
    packageName: 'rails',
    version: '8.0.1',
    ecosystem: 'Ruby',
    license: 'MIT',
    repositoryUrl: 'https://github.com/rails/rails',
    owner: 'admin',
    tags: ['web', 'framework', 'backend'],
    description:
      'Повностековий веб-фреймворк Ruby, побудований на принципі «конвенції замість конфігурації»: ORM Active Record, міграції, фонові задачі.',
    ratings: [4, 4],
  },
  {
    name: 'Devise',
    packageName: 'devise',
    version: '4.9.4',
    ecosystem: 'Ruby',
    license: 'MIT',
    repositoryUrl: 'https://github.com/heartcombo/devise',
    owner: 'iryna',
    tags: ['security', 'web'],
    description:
      'Гнучке рішення автентифікації для Rails на основі Warden: реєстрація, підтвердження e-mail, відновлення пароля та блокування облікових записів.',
    ratings: [4, 3],
  },
];

/** Заявки, що очікують модерації (для демонстрації панелі адміністратора). */
export const PENDING_LIBRARIES = [
  {
    name: 'Fastify',
    packageName: 'fastify',
    version: '5.2.0',
    ecosystem: 'JavaScript',
    license: 'MIT',
    repositoryUrl: 'https://github.com/fastify/fastify',
    owner: 'dmytro',
    tags: ['web', 'backend', 'framework'],
    description:
      'Швидкий веб-фреймворк для Node.js з низькими накладними витратами, валідацією за JSON Schema та системою плагінів.',
  },
  {
    name: 'Pydantic',
    packageName: 'pydantic',
    version: '2.10.4',
    ecosystem: 'Python',
    license: 'MIT',
    repositoryUrl: 'https://github.com/pydantic/pydantic',
    owner: 'olena',
    tags: ['validation'],
    description: 'Валідація даних і керування налаштуваннями за допомогою анотацій типів Python.',
  },
];

/** Відхилена заявка (відображається у кабінеті автора з причиною). */
export const REJECTED_LIBRARY = {
  name: 'left-pad',
  packageName: 'left-pad',
  version: '1.3.0',
  ecosystem: 'JavaScript',
  license: 'MIT',
  repositoryUrl: 'https://github.com/left-pad/left-pad',
  owner: 'olena',
  tags: ['utilities'],
  description: 'Доповнення рядка символами зліва до заданої довжини.',
  reason: 'Пакет позначено як застарілий: аналогічна функція String.prototype.padStart є вбудованою в мову.',
};

/** Пропозиція змін до опублікованої бібліотеки (заявка типу update). */
export const PENDING_UPDATE = {
  library: 'Day.js',
  author: 'iryna',
  changes: {
    version: '1.11.15',
    description:
      'Легка бібліотека для розбору, перевірки, форматування та обчислень з датами і часовими поясами, API якої сумісний із Moment.js, а розмір не перевищує кількох кілобайтів.',
  },
};

/** Короткі тексти відгуків для різних оцінок. */
export const REVIEW_TEXTS = {
  5: [
    'Чудова документація і стабільний API, використовую в кількох проєктах.',
    'Відмінна продуктивність, жодних проблем під навантаженням.',
    'Найкращий варіант у своїй категорії, рекомендую.',
  ],
  4: [
    'Добре працює, але для деяких сценаріїв доводиться шукати приклади в issue.',
    'Зручна бібліотека, хотілося б більше прикладів у документації.',
  ],
  3: ['Виконує свою задачу, проте є сучасніші альтернативи.'],
};
