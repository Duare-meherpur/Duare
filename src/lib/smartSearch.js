
// DUARE-V28 smart search: Bangla / English / Banglish + spelling tolerance
const GROUPS = [
  ['তেল','tel','oil','soybean','soyabin','সয়াবিন'],
  ['চাল','chal','rice','miniket','মিনিকেট'],
  ['ডাল','dal','lentil','মসুর','mosur'],
  ['আটা','ata','flour'],
  ['ময়দা','moyda','maida','flour'],
  ['চিনি','chini','sugar'],
  ['লবণ','lobon','salt'],
  ['ডিম','dim','egg'],
  ['দুধ','dudh','milk'],
  ['সাবান','saban','soap'],
  ['শ্যাম্পু','shampoo','sampu'],
  ['পেঁয়াজ','peyaj','onion'],
  ['রসুন','rosun','garlic'],
  ['আলু','alu','potato'],
  ['মসলা','মশলা','mosla','spice','হলুদ','holud','turmeric','মরিচ','morich','chili','জিরা','jira','ধনিয়া','dhonia'],
  ['গ্যাস','gas','lpg','cylinder','সিলিন্ডার'],
  ['বিস্কুট','biscuit'],
  ['চা','cha','tea'],
  ['কফি','coffee','kofi'],
  ['সবজি','sobji','vegetable','veg'],
  ['মাছ','mach','fish'],
  ['মুরগি','murgi','chicken'],
  ['গরু','goru','beef'],
  ['ফল','fol','fruit'],
  ['পাউরুটি','pauruti','bread','বেকারি','bakery','কেক','cake','মিষ্টি','misti'],
  ['ওষুধ','osudh','medicine','মেডিসিন'],
  ['ভাত','bhat','rice'],
  ['ঘি','ghee','ghi'],
  ['মধু','modhu','honey'],
  ['বাদাম','badam','nut','peanut'],
  ['খেজুর','khejur','date'],
  ['সেমাই','semai','vermicelli'],
  ['নুডলস','noodles','নুডুলস'],
  ['টুথপেস্ট','toothpaste'],
  ['ডিটারজেন্ট','detergent','পাউডার','powder'],
  ['টিস্যু','tissue'],
  ['পানি','pani','water'],
  ['জুস','juice','jus'],
  ['দই','doi','yogurt','curd'],
  ['পনির','ponir','cheese'],
  ['মাখন','makhon','butter']
];

export function normalizeSearchText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))
    .replace(/ী/g, 'ি').replace(/ূ/g, 'ু')
    .replace(/শ/g, 'স').replace(/ষ/g, 'স')
    .replace(/ণ/g, 'ন')
    .replace(/য়/g, 'য').replace(/ড়/g, 'র').replace(/ঢ়/g, 'র')
    .replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function expandToken(token) {
  const t = normalizeSearchText(token);
  const out = new Set([t]);
  for (const g of GROUPS) {
    const ng = g.map(normalizeSearchText);
    if (ng.includes(t)) ng.forEach((x) => out.add(x));
  }
  return [...out];
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function scoreProduct(p, query) {
  const q = normalizeSearchText(query);
  if (!q) return 0;
  const name = normalizeSearchText(p.name);
  const brand = normalizeSearchText(p.brand);
  const cat = normalizeSearchText(p.category);
  const keys = normalizeSearchText(p.search_keywords);
  const hay = [name, brand, cat, keys, normalizeSearchText(p.unit)].join(' ');
  const hayTokens = hay.split(' ').filter(Boolean);
  let score = 0;
  if (name === q) score += 200;
  if (name.startsWith(q)) score += 120;
  if (name.includes(q)) score += 90;
  if (keys.split(' ').includes(q)) score += 100;
  for (const rawToken of q.split(' ')) {
    let best = 0;
    for (const token of expandToken(rawToken)) {
      if (name.split(' ').includes(token)) best = Math.max(best, 80);
      else if (keys.split(' ').includes(token)) best = Math.max(best, 75);
      else if (brand.split(' ').includes(token) || cat.split(' ').includes(token)) best = Math.max(best, 55);
      else if (token.length >= 2 && hay.includes(token)) best = Math.max(best, 45);
      else if (token.length >= 3) {
        for (const ht of hayTokens) {
          const d0 = editDistance(token, ht); const d = (token.length === ht.length && [...token].sort().join('') === [...ht].sort().join('')) ? Math.min(d0, 1) : d0;
          const allowed = token.length >= 6 ? 2 : 1;
          if (d <= allowed) best = Math.max(best, 35 - d * 5);
        }
      }
    }
    score += best;
  }
  return score;
}

export function hasExactMatch(products, query) {
  const q = normalizeSearchText(query);
  return (products || []).some((p) => {
    const name = normalizeSearchText(p.name);
    const keys = normalizeSearchText(p.search_keywords);
    return name.includes(q) || keys.split(' ').includes(q) ||
      q.split(' ').some((t) => expandToken(t).some((x) => name.split(' ').includes(x) || keys.split(' ').includes(x)));
  });
}

export function smartSearchProducts(products, query) {
  const list = products || [];
  const scored = list.map((p) => ({ p, s: scoreProduct(p, query) }))
    .filter((x) => x.s >= 30)
    .sort((a, b) => b.s - a.s);
  if (scored.length) return scored.map((x) => x.p);
  const popular = list.filter((p) => p.is_popular);
  return (popular.length ? popular : list).slice(0, 12);
}
