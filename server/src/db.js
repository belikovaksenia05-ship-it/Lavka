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

  await query(`CREATE INDEX IF NOT EXISTS idx_products_kind ON products(kind);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);`);

  const { rows } = await query('SELECT COUNT(*)::int AS c FROM products');
  if (rows[0].c === 0) {
    await seedDemo();
  }
}

async function seedDemo() {
  const demo = [
    {
      kind: 'product', category: 'women',
      title: 'Платье ручной работы',
      description: 'Уникальное платье из натурального льна. Полностью сшито вручную, ограниченная серия.',
      price: 6900,
      photos: ['https://images.unsplash.com/photo-1539008835657-9e8e9680c956?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'men',
      title: 'Кожаный ремень',
      description: 'Ручная работа, натуральная кожа, латунная пряжка.',
      price: 3500,
      photos: ['https://images.unsplash.com/photo-1624222247344-550fb60583dc?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'kids',
      title: 'Мягкая игрушка «Лисёнок»',
      description: 'Игрушка ручной работы, гипоаллергенный наполнитель, размер 25 см.',
      price: 2200,
      photos: ['https://images.unsplash.com/photo-1556012018-50c5c0da73bf?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'kids',
      title: 'Вязаный комбинезон',
      description: 'Тёплый комбинезон для малышей, размеры 62–86.',
      price: 4100,
      photos: ['https://images.unsplash.com/photo-1519278409-1f56fdda7fe5?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'women',
      title: 'Сумка-шоппер из льна',
      description: 'Эко-сумка с авторской вышивкой.',
      price: 1800,
      photos: ['https://images.unsplash.com/photo-1597481499750-3e6b22637e12?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'men',
      title: 'Деревянные часы',
      description: 'Часы из натурального дуба, кварцевый механизм.',
      price: 5400,
      photos: ['https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=800'],
      videos: [],
    },
    {
      kind: 'service', category: 'tutor',
      title: 'Репетитор по математике — абонемент 4 занятия',
      description: 'Подготовка к ОГЭ/ЕГЭ. Опыт 8 лет. Занятия онлайн или офлайн.',
      price: 8000,
      photos: ['https://images.unsplash.com/photo-1509062522246-3755977927d7?w=800'],
      videos: [],
    },
    {
      kind: 'service', category: 'tutor',
      title: 'Репетитор по английскому — абонемент 10 занятий',
      description: 'Разговорный английский. Сертифицированный преподаватель.',
      price: 18000,
      photos: ['https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800'],
      videos: [],
    },
    {
      kind: 'service', category: 'dance',
      title: 'Абонемент на танцы — 4 занятия',
      description: 'Современная хореография для взрослых. Группы до 8 человек.',
      price: 3200,
      photos: ['https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=800'],
      videos: [],
    },
    {
      kind: 'service', category: 'dance',
      title: 'Абонемент на танцы — 10 занятий',
      description: 'Большой абонемент со скидкой. Хип-хоп, бачата, contemporary.',
      price: 7500,
      photos: ['https://images.unsplash.com/photo-1547153760-18fc86324498?w=800'],
      videos: [],
    },
    {
      kind: 'service', category: 'coach',
      title: 'Персональный тренер — 4 тренировки',
      description: 'Тренажёрный зал. Составление программы, ведение питания.',
      price: 6000,
      photos: ['https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800'],
      videos: [],
    },
    {
      kind: 'product', category: 'women',
      title: 'Серьги ручной работы',
      description: 'Авторские серьги из серебра 925 пробы.',
      price: 4700,
      photos: ['https://images.unsplash.com/photo-1535632787350-4e68ef0ac584?w=800'],
      videos: [],
    },
  ];

  for (const p of demo) {
    await query(
      `INSERT INTO products (kind, category, title, description, price, photos, videos, contact_vk_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [p.kind, p.category, p.title, p.description, p.price, p.photos, p.videos, null]
    );
  }
  console.log('[db] seeded demo products');
}
