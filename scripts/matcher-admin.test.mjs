import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const panel = readFileSync(new URL('../js/features/admin-panel.js', import.meta.url), 'utf8');
const window = { CCMB_LABELS: { status: { APPROVED: 'Đang bán', RESERVED: 'Đã cọc', SOLD: 'Đã bán' } } };
const ctx = vm.createContext({ window, URL, console });
vm.runInContext(panel, ctx, { filename: 'admin-panel.js' });

const { matchRequestListings, parseBudgetRange, buildRequestZaloReply } = window.CCMBAdmin;
assert.equal(typeof matchRequestListings, 'function');
assert.equal(typeof parseBudgetRange, 'function');
assert.equal(typeof buildRequestZaloReply, 'function');

const plain = v => (v ? { ...v } : v);
// Budget parsing edge cases (including Vietnamese shorthand and phone-number immunity)
assert.deepEqual(plain(parseBudgetRange('500k - 1 triệu')), { min: 500_000, max: 1_000_000 });
assert.deepEqual(plain(parseBudgetRange('500 – 1 triệu')), { min: 500_000, max: 1_000_000 });
assert.deepEqual(plain(parseBudgetRange('1 - 2 triệu')), { min: 1_000_000, max: 2_000_000 });
assert.deepEqual(plain(parseBudgetRange('dưới 1,5tr')), { min: 0, max: 1_500_000 });
assert.deepEqual(plain(parseBudgetRange('trên 3 triệu')), { min: 3_000_000, max: Infinity });
assert.deepEqual(plain(parseBudgetRange('tầm 1tr5 SĐT 0985290542')), { min: 1_050_000, max: 2_025_000 });
assert.equal(parseBudgetRange('Liên hệ Zalo 0985290542 nhờ tư vấn'), null);

const species = [
  { id: 'sp-cm', name: 'Chào Mào', slug: 'chao-mao' },
  { id: 'sp-cg', name: 'Cu Gáy', slug: 'cu-gay' },
  { id: 'sp-vk', name: 'Vành Khuyên', slug: 'vanh-khuyen' }
];
const listings = [
  { id: 'a1', code: 'CM-01', title: 'Chào Mào mộc dở Huế', item_type: 'BIRD', status: 'APPROVED', species_id: 'sp-cm', species: species[0], price: 1_200_000, bird_traits: 'Mộc dở, bao trống', bird_profile: { diet: 'Cám dưỡng' } },
  { id: 'a2', code: 'CM-02', title: 'Chào Mào thuần đi giàn', item_type: 'BIRD', status: 'APPROVED', species_id: 'sp-cm', species: species[0], price: 2_800_000, bird_traits: 'Thuần, hót đấu' },
  { id: 'a3', code: 'CM-03', title: 'Chào Mào thương lượng', item_type: 'BIRD', status: 'APPROVED', species_id: 'sp-cm', species: species[0], price: 0, price_negotiable: true },
  { id: 's1', code: 'CM-SOLD', title: 'Chào Mào mộc dở đã bán', item_type: 'BIRD', status: 'SOLD', species_id: 'sp-cm', species: species[0], price: 1_000_000 },
  { id: 'p1', code: 'CM-PEND', title: 'Chào Mào mộc dở chờ duyệt', item_type: 'BIRD', status: 'PENDING', species_id: 'sp-cm', species: species[0], price: 1_000_000 },
  { id: 'r1', code: 'CM-RES', title: 'Chào Mào mộc dở đã cọc', item_type: 'BIRD', status: 'RESERVED', species_id: 'sp-cm', species: species[0], price: 1_000_000 },
  { id: 'h1', code: 'CM-HID', title: 'Chào Mào mộc dở ẩn', item_type: 'BIRD', status: 'HIDDEN', species_id: 'sp-cm', species: species[0], price: 1_000_000 },
  { id: 'x1', code: 'CM-REJ', title: 'Chào Mào mộc dở từ chối', item_type: 'BIRD', status: 'REJECTED', species_id: 'sp-cm', species: species[0], price: 1_000_000 },
  { id: 'c1', code: 'CG-01', title: 'Cu Gáy giọng trầm', item_type: 'BIRD', status: 'APPROVED', species_id: 'sp-cg', species: species[1], price: 1_100_000 },
  { id: 'acc1', code: 'PK-01', title: 'Lồng chào mào nan tre', item_type: 'ACCESSORY', status: 'APPROVED', price: 900_000 }
];

// Matches species + price range + excludes SOLD/PENDING/RESERVED/HIDDEN/REJECTED/negotiable/wrong species/accessory
const m1 = matchRequestListings({ subject: 'Đặt tìm chim', message: 'Tìm Chào mào mộc dở tầm 1 - 2 triệu, khu vực Hải Phòng' }, listings, species);
assert.deepEqual(Array.from(m1, x => x.id), ['a1']);

// Keyword ranking without budget
const m2 = matchRequestListings({ subject: 'Tìm Chào mào', message: 'Mình muốn con thuần đi giàn' }, listings, species);
assert.equal(m2[0].id, 'a2');
assert.ok(m2.every(l => l.status === 'APPROVED' && l.species_id === 'sp-cm'));

// No match (different species)
const m3 = matchRequestListings({ subject: 'Tìm Vành Khuyên', message: 'Cần mua dưới 500k' }, listings, species);
assert.deepEqual([...m3], []);

// Generic message without species/budget/keywords does not invent matches
const m4 = matchRequestListings({ subject: 'Liên hệ', message: 'Chào shop nhờ tư vấn giúp mình' }, listings, species);
assert.deepEqual([...m4], []);

// Zalo reply formatting with matches
const replyHit = buildRequestZaloReply({ name: 'Anh Hùng', message: 'Tìm Chào mào 1-2 triệu' }, m1, { contact_name: 'Ms Phượng', hotline: '0985290542' }, 'https://chimcanhmienbac.vercel.app');
for (const part of ['Anh Hùng', 'CM-01', '1.200.000 đ', 'https://chimcanhmienbac.vercel.app/share?id=a1', '0985290542']) {
  assert.ok(replyHit.includes(part), `Missing ${part} in reply: ${replyHit}`);
}

// Zalo reply formatting with zero matches
const replyMiss = buildRequestZaloReply({ name: 'Chị Lan', message: 'Tìm Vành Khuyên' }, [], { contact_name: 'Ms Phượng', hotline: '0985290542' }, 'https://chimcanhmienbac.vercel.app');
assert.ok(replyMiss.includes('Chị Lan') && replyMiss.includes('chưa có sẵn') && replyMiss.includes('0985290542'));

// Truncates reply list to 5 matches with remaining count note
const many = Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, code: `CM-1${i}`, title: `Chào Mào ${i}`, status: 'APPROVED', price: 1_200_000 }));
const replyMany = buildRequestZaloReply({ name: 'Anh Nam' }, many, { contact_name: 'Ms Phượng', hotline: '0985290542' }, 'https://chimcanhmienbac.vercel.app');
assert.ok(replyMany.includes('7 con khớp') && replyMany.includes('CM-14') && !replyMany.includes('CM-15') && replyMany.includes('còn 2 con khác'));

console.log('OK: Admin bird-request matcher, budget parser, APPROVED-only filter & Zalo reply templates');
