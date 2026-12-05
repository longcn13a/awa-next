import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { normalizeVoucherWrite } from '../src/accounting/k020101/normalize-voucher-write';

const actor = { user_id: 7, user_name: 'fixture' };
const base = { so_ct: '01', ma_nt: 'VND', status: '1', ma_qs: 'BOOK' };

test('PK1 input normalizes JSON rows, preserves decimal strings and uses authenticated actor', () => {
  const result = normalizeVoucherWrite('add', { ...base, user_id: 99, user_name: 'attacker', ty_gia: ' 1.250 ', ngay_ct: '2024-01-02',
    Detail: JSON.stringify([{ tk_i: '111', ps_no: '123456789012345.6789', ignored: 'x' }]),
    DetailTax: JSON.stringify([{ so_ct0: 'INV', ngay_ct0: '2024-01-03', t_thue: '0.01' }]) }, actor);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.userId, 7); assert.equal(result.value.userName, 'fixture');
  assert.equal(result.value.master.ty_gia, '1.250');
  assert.deepEqual(result.value.detail, [{ tk_i: '111', ps_no: '123456789012345.6789' }]);
  assert.deepEqual(result.value.detailTax, [{ so_ct0: 'INV', t_thue: '0.01', ngay_ct0: '2024-01-03' }]);
});

test('PK1 partial edit preserves absent fields and accepts zero amounts', () => {
  const result = normalizeVoucherWrite('edit', { stt_rec: 'REC', dien_giai: 'Updated', Detail: '[{"ps_no":0}]' }, actor);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.voucherId, 'REC'); assert.deepEqual(result.value.master, { dien_giai: 'Updated' });
  assert.deepEqual(result.value.detail, [{ ps_no: 0 }]); assert.deepEqual(result.value.detailTax, []);
  const nullable = normalizeVoucherWrite('edit', { stt_rec: 'REC', dien_giai: null }, actor);
  assert.equal(nullable.ok, true); if (nullable.ok) assert.deepEqual(nullable.value.master, {});
});

test('PK1 input rejects missing fields, malformed rows and invalid financial values', () => {
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, so_ct: ' ' }, actor), { ok: false, code: 'VALIDATE001', field: 'so_ct' });
  assert.deepEqual(normalizeVoucherWrite('edit', {}, actor), { ok: false, code: 'VALIDATE001', field: 'stt_rec' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, Detail: '{bad' }, actor), { ok: false, code: 'VALIDATE002', field: 'Detail' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, Detail: '[null]' }, actor), { ok: false, code: 'VALIDATE002', field: 'Detail' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, ty_gia: '1;DROP' }, actor), { ok: false, code: 'VALIDATE002', field: 'ty_gia' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, DetailTax: '[{"t_thue":"NaN"}]' }, actor), { ok: false, code: 'VALIDATE002', field: 'DetailTax.t_thue' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, ngay_ct: 'invalid' }, actor), { ok: false, code: 'VALIDATE002', field: 'ngay_ct' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, ngay_ct: '2024-02-31' }, actor), { ok: false, code: 'VALIDATE002', field: 'ngay_ct' });
  assert.deepEqual(normalizeVoucherWrite('add', { ...base, DetailTax: '[{"ngay_ct0":"2023-02-29T09:00:00Z"}]' }, actor), { ok: false, code: 'VALIDATE002', field: 'DetailTax.ngay_ct0' });
  assert.equal(normalizeVoucherWrite('add', { ...base, ngay_ct: '2024-02-29' }, actor).ok, true);
  assert.deepEqual(normalizeVoucherWrite('add', base, { user_id: 1, user_name: '' }), { ok: false, code: 'SYS030' });
});
