import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn('[db] DATABASE_URL is not set. The server will fail to query the database.');
}

export const pool = new Pool({
  connectionString,
  ssl: connectionString && connectionString.includes('railway')
    ? { rejectUnauthorized: false }
    : false,
});

export async function query(text, params) {
  return pool.query(text, params);
}

export async function initSchema() {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT PRIMARY KEY,
      first_name TEXT,
      last_name TEXT,
      avatar TEXT,
      is_admin BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS groups (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'product' CHECK (kind IN ('product','service','both')),
      image_url TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS categories (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'product' CHECK (kind IN ('product','service','both')),
      description TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      owner_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      kind TEXT NOT NULL CHECK (kind IN ('product','service')),
      category TEXT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      price NUMERIC(12,2) NOT NULL DEFAULT 0,
      photos TEXT[] DEFAULT '{}',
      videos TEXT[] DEFAULT '{}',
      contact_vk_id BIGINT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS favorites (
      user_id BIGINT NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (user_id, product_id)
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_vk_id BIGINT,
      customer_name TEXT DEFAULT '',
      customer_vk TEXT DEFAULT '',
      contact_note TEXT DEFAULT '',
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_vk_id BIGINT,
      author_name TEXT DEFAULT '',
      author_avatar TEXT DEFAULT '',
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      text TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Migrations for existing deployments: add new columns if missing.
  await query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS group_slug TEXT`);
  await query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved'`);
  await query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS created_by BIGINT`);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved'`);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS author_name TEXT DEFAULT ''`);

  await query(`CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_vk_id);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);`);

  await query(`CREATE INDEX IF NOT EXISTS idx_products_kind ON products(kind);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_categories_group ON categories(group_slug);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);`);

  const productCount = await query('SELECT COUNT(*)::int AS c FROM products');
  const categoryCount = await query('SELECT COUNT(*)::int AS c FROM categories');
  const groupCount = await query('SELECT COUNT(*)::int AS c FROM groups');
  const groupedCheck = await query(`SELECT COUNT(*)::int AS c FROM categories WHERE group_slug IS NOT NULL`);

  // Reseed when data is missing OR when categories are not yet assigned to groups
  // (i.e. an older deployment is being upgraded to the grouped catalog).
  if (
    productCount.rows[0].c < 70 ||
    categoryCount.rows[0].c < 10 ||
    groupCount.rows[0].c < 5 ||
    groupedCheck.rows[0].c < 10
  ) {
    await seedDemo();
  }
}

async function seedDemo() {
  const groups = [
    ['women', 'Женские', 'product', 'women-dresses'],
    ['men', 'Мужские', 'product', 'men-suits'],
    ['kids', 'Детские', 'product', 'kids-toys'],
    ['hobby', 'Хобби', 'product', 'hobby-goods'],
    ['services', 'Услуги', 'service', 'services-tutoring'],
  ];

  // [slug, name, description, group_slug, kind]
  const categories = [
    ['women-earrings', 'Серьги ручной работы', 'Авторские серьги, украшения и подарочные комплекты', 'women', 'product'],
    ['women-dresses', 'Платья', 'Повседневные, вечерние и летние платья', 'women', 'product'],
    ['women-skirts', 'Юбки', 'Юбки разных фасонов для повседневных образов', 'women', 'product'],
    ['men-pants', 'Брюки', 'Классические, повседневные и спортивные брюки', 'men', 'product'],
    ['men-suits', 'Костюмы', 'Костюмы для офиса, праздника и деловых встреч', 'men', 'product'],
    ['men-shirts', 'Рубашки', 'Рубашки из хлопка, льна и плотной ткани', 'men', 'product'],
    ['kids-toys', 'Игрушки', 'Мягкие игрушки, развивающие наборы и конструкторы', 'kids', 'product'],
    ['school-supplies', 'Школьные принадлежности', 'Рюкзаки, пеналы, тетради и наборы для школы', 'kids', 'product'],
    ['kids-clothes', 'Детская одежда', 'Рубашки, футболки, штаны и комплекты для детей', 'kids', 'product'],
    ['hobby-goods', 'Товары для хобби', 'Удочки, мячи, велосипеды и товары для активного отдыха', 'hobby', 'product'],
    ['services-tutoring', 'Репетиторство', 'Занятия с репетитором и подготовка к экзаменам', 'services', 'service'],
    ['services-dancing', 'Танцы', 'Абонементы и индивидуальные занятия по танцам', 'services', 'service'],
  ];

  const productsByCategory = {
    'women-earrings': [
      ['Серебряные серьги с жемчугом', 3900, 'handmade pearl earrings'],
      ['Серьги-кольца ручной работы', 2500, 'gold hoop earrings'],
      ['Керамические серьги с цветами', 1800, 'ceramic earrings flowers'],
      ['Минималистичные серьги из серебра', 3200, 'minimal silver earrings'],
      ['Серьги с натуральным камнем', 4200, 'gemstone earrings'],
      ['Длинные вечерние серьги', 3600, 'evening earrings'],
      ['Подарочный набор украшений', 5900, 'jewelry gift set'],
    ],
    'women-dresses': [
      ['Льняное платье миди', 6900, 'linen midi dress'],
      ['Вечернее платье с поясом', 8900, 'evening dress'],
      ['Платье-рубашка из хлопка', 5400, 'shirt dress cotton'],
      ['Летнее платье с цветочным принтом', 4300, 'summer floral dress'],
      ['Трикотажное платье прямого кроя', 5100, 'knitted dress'],
      ['Платье на запах', 6200, 'wrap dress'],
      ['Платье ручной работы с вышивкой', 9700, 'embroidered dress'],
    ],
    'women-skirts': [
      ['Юбка плиссе', 3700, 'pleated skirt'],
      ['Джинсовая юбка миди', 4200, 'denim skirt'],
      ['Юбка-карандаш', 3900, 'pencil skirt'],
      ['Льняная юбка с пуговицами', 4500, 'linen skirt'],
      ['Юбка солнце', 3300, 'circle skirt'],
      ['Тёплая шерстяная юбка', 5600, 'wool skirt'],
      ['Юбка с авторским принтом', 4900, 'printed skirt'],
    ],
    'men-pants': [
      ['Классические тёмные брюки', 5900, 'classic men trousers'],
      ['Брюки чинос бежевые', 4700, 'men chinos'],
      ['Льняные летние брюки', 5200, 'linen men pants'],
      ['Спортивные брюки', 3500, 'men joggers'],
      ['Джинсовые брюки straight fit', 6100, 'men jeans'],
      ['Вельветовые брюки', 6800, 'corduroy pants men'],
      ['Зауженные офисные брюки', 6400, 'office men trousers'],
    ],
    'men-suits': [
      ['Костюм двойка графитовый', 18900, 'charcoal men suit'],
      ['Синий деловой костюм', 19900, 'blue business suit'],
      ['Летний льняной костюм', 16900, 'linen men suit'],
      ['Костюм для выпускного', 21900, 'formal men suit'],
      ['Костюм тройка', 24900, 'three piece suit'],
      ['Светлый свадебный костюм', 23900, 'wedding men suit'],
      ['Клетчатый костюм casual', 17900, 'checked men suit'],
    ],
    'men-shirts': [
      ['Белая хлопковая рубашка', 3900, 'white cotton shirt men'],
      ['Льняная рубашка с коротким рукавом', 4200, 'linen short sleeve shirt men'],
      ['Рубашка в клетку', 3500, 'plaid shirt men'],
      ['Голубая офисная рубашка', 4100, 'blue office shirt men'],
      ['Джинсовая рубашка', 4800, 'denim shirt men'],
      ['Чёрная вечерняя рубашка', 4500, 'black dress shirt men'],
      ['Рубашка оверсайз', 4300, 'oversized shirt men'],
    ],
    'kids-toys': [
      ['Мягкая игрушка лисёнок', 2200, 'fox plush toy'],
      ['Деревянный конструктор', 3100, 'wooden toy blocks'],
      ['Кукла ручной работы', 3600, 'handmade doll'],
      ['Набор машинок', 1900, 'toy cars kids'],
      ['Развивающий сортер', 2400, 'educational toy sorter'],
      ['Плюшевый медведь', 2700, 'teddy bear toy'],
      ['Магнитный конструктор', 4900, 'magnetic construction toy'],
    ],
    'school-supplies': [
      ['Школьный рюкзак', 3900, 'school backpack'],
      ['Пенал с канцелярией', 1200, 'pencil case stationery'],
      ['Набор тетрадей', 850, 'school notebooks'],
      ['Альбом и краски', 1400, 'paint set school'],
      ['Настольный органайзер', 1600, 'desk organizer stationery'],
      ['Набор цветных карандашей', 950, 'colored pencils'],
      ['Папка для уроков труда', 1100, 'school folder supplies'],
    ],
    'kids-clothes': [
      ['Детская рубашка в клетку', 2100, 'kids plaid shirt'],
      ['Футболка с принтом', 1300, 'kids tshirt'],
      ['Детские хлопковые штаны', 1900, 'kids pants'],
      ['Комплект футболка и шорты', 2600, 'kids summer outfit'],
      ['Тёплая толстовка', 2900, 'kids hoodie'],
      ['Джинсы для ребёнка', 2400, 'kids jeans'],
      ['Нарядная детская рубашка', 2700, 'kids dress shirt'],
    ],
    'hobby-goods': [
      ['Телескопическая удочка', 5200, 'fishing rod'],
      ['Футбольный мяч', 1900, 'soccer ball'],
      ['Городской велосипед', 28900, 'city bicycle'],
      ['Баскетбольный мяч', 2100, 'basketball ball'],
      ['Набор для рисования', 2400, 'painting hobby set'],
      ['Коврик для йоги', 1700, 'yoga mat'],
      ['Настольная игра для семьи', 3200, 'board game family'],
    ],
    'services-tutoring': [
      ['Репетитор по математике (4 занятия)', 4000, 'math tutoring'],
      ['Репетитор по английскому (10 занятий)', 9000, 'english tutoring'],
      ['Подготовка к ЕГЭ (4 занятия)', 5200, 'exam prep'],
    ],
    'services-dancing': [
      ['Абонемент на танцы (4 занятия)', 3200, 'dance class'],
      ['Абонемент на танцы (10 занятий)', 7000, 'dance subscription'],
      ['Индивидуальное занятие по танцам', 1500, 'private dance lesson'],
    ],
  };

  await query('DELETE FROM reviews');
  await query('DELETE FROM favorites');
  await query('DELETE FROM products');
  await query('DELETE FROM categories');
  await query('DELETE FROM groups');

  let groupSort = 1;
  for (const [slug, name, kind, coverSlug] of groups) {
    await query(
      `INSERT INTO groups (slug, name, kind, image_url, sort_order)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         kind = EXCLUDED.kind,
         image_url = EXCLUDED.image_url,
         sort_order = EXCLUDED.sort_order`,
      [slug, name, kind, photo(coverSlug), groupSort]
    );
    groupSort += 1;
  }

  let sortOrder = 1;
  for (const [slug, name, description, groupSlug, kind] of categories) {
    await query(
      `INSERT INTO categories (slug, name, kind, description, image_url, sort_order, group_slug, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',NULL)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         kind = EXCLUDED.kind,
         description = EXCLUDED.description,
         image_url = EXCLUDED.image_url,
         sort_order = EXCLUDED.sort_order,
         group_slug = EXCLUDED.group_slug,
         status = 'approved'`,
      [slug, name, kind, description, photo(slug), sortOrder, groupSlug]
    );
    sortOrder += 1;
  }

  for (const [slug, products] of Object.entries(productsByCategory)) {
    const category = categories.find(([categorySlug]) => categorySlug === slug);
    const kind = category?.[4] || 'product';
    for (const [title, price] of products) {
      await query(
        `INSERT INTO products (kind, category, title, description, price, photos, videos, contact_vk_id, status, author_name)
         VALUES ($1,$2,$3,$4,$5,$6,'{}',$7,'approved',$8)`,
        [
          kind,
          slug,
          title,
          `${title}. ${kind === 'service' ? 'Услуга' : 'Товар'} из каталога: ${category?.[1] || ''}. Реалистичная карточка для учебной витрины VK Mini Apps.`,
          price,
          [photo(slug)],
          null,
          'Витрина магазина',
        ]
      );
    }
  }
  console.log('[db] seeded groups, categories and demo products');
}

function photo(slug) {
  return `/demo-images/cat-${slug}.png`;
}
