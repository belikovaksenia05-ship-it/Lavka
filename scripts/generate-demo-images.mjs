import fs from 'node:fs/promises';
import path from 'node:path';

const outDir = path.resolve('client/public/demo-images');

const CATEGORY_PROMPTS = {
  1: 'collection of handmade pearl and silver earrings on white background, jewelry product catalog photography',
  2: 'rack with stylish women dresses, fashion boutique photography, soft daylight',
  3: 'women skirts neatly arranged in clothing boutique, fashion catalog photography',
  4: 'mens trousers and chinos folded on wooden shelf, premium menswear store',
  5: 'mens classic business suits on hangers in tailor shop, luxury menswear',
  6: 'mens shirts neatly hanging in a boutique, premium fashion photography',
  7: 'colorful plush toys and wooden educational toys for kids on a shelf',
  8: 'school supplies flat lay with backpack, notebooks, pencils, pens and rulers on a desk',
  9: 'cute kids clothing collection, tshirts, pants and shirts in pastel colors, flat lay',
  10: 'sports and hobby goods, fishing rod, soccer ball, bicycle and yoga mat on white background',
};

const PRODUCT_PROMPTS = [
  // women-earrings (100-106)
  'studio photo of elegant handmade silver earrings with white pearl, white background, jewelry product catalog',
  'studio photo of gold hoop handmade earrings on light marble surface, jewelry catalog photography',
  'studio photo of ceramic earrings with painted flowers, soft pastel background, jewelry catalog',
  'studio photo of minimalist silver geometric earrings on white background, modern jewelry catalog',
  'studio photo of earrings with natural blue gemstone, jewelry shop product catalog photography',
  'studio photo of long elegant evening earrings with crystals, dark velvet background, jewelry catalog',
  'studio photo of jewelry gift set in luxury box with earrings and pendant on white background',
  // women-dresses (107-113)
  'studio photo of woman wearing a beige linen midi dress, fashion ecommerce photography on white background',
  'studio photo of elegant black evening dress with belt on mannequin, fashion catalog photography',
  'studio photo of light blue cotton shirt dress on hanger, fashion ecommerce photography',
  'studio photo of summer floral print dress flat lay on light background, womens fashion catalog',
  'studio photo of beige knitted straight dress on mannequin, fashion ecommerce',
  'studio photo of green wrap dress on mannequin, fashion catalog photography',
  'studio photo of cream handmade dress with floral embroidery on hanger, boutique fashion photography',
  // women-skirts (114-120)
  'studio photo of beige pleated midi skirt on mannequin, fashion ecommerce photography',
  'studio photo of blue denim midi skirt on hanger, fashion catalog photography',
  'studio photo of black pencil skirt on mannequin, womens fashion catalog',
  'studio photo of beige linen skirt with buttons on hanger, fashion ecommerce',
  'studio photo of red circle skirt flat lay on light background, womens fashion',
  'studio photo of warm woolen plaid skirt on mannequin, fall fashion catalog',
  'studio photo of designer skirt with abstract print on mannequin, fashion catalog',
  // men-pants (121-127)
  'studio photo of classic dark grey mens trousers on hanger, mens fashion catalog photography',
  'studio photo of beige mens chinos folded on white background, mens ecommerce catalog',
  'studio photo of light linen mens summer pants on mannequin, mens fashion catalog',
  'studio photo of grey mens sport joggers folded on white background, sportswear catalog',
  'studio photo of blue mens straight fit jeans on hanger, mens denim catalog',
  'studio photo of brown corduroy mens pants on hanger, mens fashion catalog',
  'studio photo of black slim fit mens office trousers on hanger, mens fashion catalog',
  // men-suits (128-134)
  'studio photo of charcoal grey two piece mens business suit on mannequin, luxury menswear catalog',
  'studio photo of dark blue mens business suit on mannequin, premium menswear catalog',
  'studio photo of beige linen mens summer suit on mannequin, menswear catalog',
  'studio photo of black formal mens suit on mannequin for graduation, menswear catalog',
  'studio photo of grey three piece mens suit on mannequin with waistcoat, luxury menswear catalog',
  'studio photo of light beige mens wedding suit on mannequin, menswear catalog photography',
  'studio photo of checked casual mens suit on mannequin, modern menswear catalog',
  // men-shirts (135-141)
  'studio photo of white cotton mens shirt on hanger, menswear ecommerce catalog photography',
  'studio photo of beige linen short sleeve mens shirt on mannequin, summer menswear catalog',
  'studio photo of red plaid flannel mens shirt on hanger, menswear catalog photography',
  'studio photo of light blue mens office shirt on hanger, premium menswear catalog',
  'studio photo of blue denim mens shirt on hanger, casual menswear catalog photography',
  'studio photo of black mens dress shirt on hanger, formal menswear catalog photography',
  'studio photo of oversized white mens shirt on mannequin, modern menswear catalog',
  // kids-toys (142-148)
  'studio photo of cute orange plush fox toy on white background, kids toys catalog photography',
  'studio photo of colorful wooden building blocks for kids on white background, toys catalog',
  'studio photo of handmade fabric doll for kids on light background, toys catalog photography',
  'studio photo of colorful set of toy cars for kids on white background, toys catalog',
  'studio photo of wooden educational shape sorter toy for kids on white background, toys catalog',
  'studio photo of brown teddy bear plush toy on white background, kids toys catalog',
  'studio photo of magnetic construction set with colorful pieces on white background, kids toys catalog',
  // school-supplies (149-155)
  'studio photo of school backpack with notebooks and pens on white background, school supplies catalog',
  'studio photo of school pencil case full of stationery items on white background, school supplies catalog',
  'studio photo of stack of school notebooks tied with ribbon on white background, school supplies catalog',
  'studio photo of school paint set with palette and brushes on white background, art supplies catalog',
  'studio photo of school desk organizer with pens and rulers on white background, stationery catalog',
  'studio photo of set of colored pencils fan layout on white background, school supplies catalog',
  'studio photo of school folder with paper sheets on white background, school supplies catalog',
  // kids-clothes (156-162)
  'studio photo of red plaid kids shirt on hanger, childrens fashion catalog photography',
  'studio photo of kids printed cotton tshirt on white background, childrens fashion catalog',
  'studio photo of kids beige cotton pants on hanger, childrens fashion catalog photography',
  'studio photo of kids summer outfit with tshirt and shorts flat lay on white background, childrens fashion',
  'studio photo of kids warm cotton hoodie on hanger, childrens clothing catalog photography',
  'studio photo of kids blue jeans on white background, childrens fashion catalog',
  'studio photo of kids white formal dress shirt on hanger, childrens fashion catalog photography',
  // hobby-goods (163-169)
  'studio photo of telescopic fishing rod with reel on white background, sports equipment catalog',
  'studio photo of classic black and white soccer ball on white background, sports equipment catalog',
  'studio photo of modern city bicycle on white background, bicycle store catalog photography',
  'studio photo of orange basketball ball on white background, sports equipment catalog photography',
  'studio photo of artist painting set with brushes, palette and tubes on white background, art supplies catalog',
  'studio photo of rolled purple yoga mat on white background, fitness equipment catalog',
  'studio photo of family board game box with pieces around on wooden table, board game catalog',
];

const ITEMS = [
  ...Object.entries(CATEGORY_PROMPTS).map(([id, prompt]) => [Number(id), prompt]),
  ...PRODUCT_PROMPTS.map((prompt, index) => [100 + index, prompt]),
];

await fs.mkdir(outDir, { recursive: true });

const REGENERATE = process.argv.includes('--force');

async function download([id, prompt], attempt = 1) {
  const filePath = path.join(outDir, `${id}.jpg`);
  try {
    if (!REGENERATE) {
      const existing = await fs.stat(filePath).catch(() => null);
      if (existing && existing.size > 10_000) {
        return { id, status: 'skip' };
      }
    }

    const fullPrompt = [
      prompt,
      'professional product photography',
      'sharp focus',
      'high resolution',
      'no text',
      'no watermark',
    ].join(', ');

    const url = new URL(
      `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}`
    );
    url.searchParams.set('width', '900');
    url.searchParams.set('height', '650');
    url.searchParams.set('seed', String(id));
    url.searchParams.set('nologo', 'true');

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'vk-magazine-coursework/1.0 (catalog seed)',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('image')) throw new Error(`type ${type}`);

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 10_000) throw new Error(`size ${buffer.length}`);

    await fs.writeFile(filePath, buffer);
    return { id, status: 'ok', size: buffer.length };
  } catch (err) {
    if (attempt < 4) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      return download([id, prompt], attempt + 1);
    }
    return { id, status: 'fail', error: err.message };
  }
}

const CONCURRENCY = 3;
const queue = [...ITEMS];
const results = [];

async function worker() {
  while (queue.length) {
    const item = queue.shift();
    const result = await download(item);
    results.push(result);
    const done = results.length;
    const total = ITEMS.length;
    console.log(`[${done}/${total}] ${result.status} ${result.id}${result.error ? ' — ' + result.error : ''}`);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const failed = results.filter((r) => r.status === 'fail');
console.log(`\nDone. ok=${results.filter((r) => r.status === 'ok').length} skip=${results.filter((r) => r.status === 'skip').length} fail=${failed.length}`);
if (failed.length) {
  for (const item of failed) console.log('  fail', item.id, item.error);
  process.exit(1);
}
