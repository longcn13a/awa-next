import { DatabaseExecutor } from '../database/database.service';

const rules = {
  tt133: {
    accounts: ['6321', '5153', '6353'], sales: ['51111', '51121', '51131'],
    parameters: ['511;2;632;51114,51124,51134;51112,51122,51132;51113,51123,51133;3331;3331', '51111,51121,51131;2;3331;51112,51122,51132', '511;3331;632;51114,51124,51134;51112,51122,51132;51113,51123,51133', '51113,51123,51133;1;3331', '51114,51124,51134;1;3331;51112,51122,51132'],
    report: ['51111,51121,51131', '51112,51113,51114,51122,51123,51124,51132,51133,51134,131'],
  },
  tt200: {
    accounts: ['63211', '5152', '6351'], sales: ['5111', '5112', '5113'],
    parameters: ['511;2;632;5213;5211;5212;3331;3331', '511;2;3331;5211', '511;3331;632;5213;5211;5212', '5212;1;3331', '5213;1;3331;5211'],
    report: ['511', '521,131'],
  },
} as const;

async function applyAccountingRule(tx: DatabaseExecutor, type: 'tt133' | 'tt200', code: string | null, optionValue: string | null): Promise<void> {
  const rule = rules[type];
  const accounts = ['M_TK_CL_VT', 'M_TK_CL_LAI', 'M_TK_CL_LO'];
  for (let i = 0; i < accounts.length; i++) await tx.query('UPDATE dbo.options SET value = $2, "default" = $2 WHERE name = $1', [accounts[i], rule.accounts[i]]);
  const menus = ['04.06.24', '04.06.04', '04.06.16', '04.06.08', '04.06.07'];
  for (let i = 0; i < menus.length; i++) await tx.query('UPDATE dbo.command SET parameter = $2 WHERE menu_id = $1', [menus[i], rule.parameters[i]]);
  for (const [menu, visible] of [['02.13.08', type === 'tt200'], ['02.13.10', type === 'tt133'], ['02.13.09', false]] as const) {
    await tx.query('UPDATE dbo.command SET hide_yn = $2 WHERE menu_id = $1', [menu, visible ? 0 : 1]);
  }
  for (let i = 0; i < rule.sales.length; i++) await tx.query('UPDATE dbo.dmtkdusnkbh SET tk_du = $2 WHERE stt = $1', [i + 1, rule.sales[i]]);
  for (const [field, account, other] of [['DT', '131', rule.report[0]], ['GT', '511', rule.report[1]], ['Z_SP', '632', '156']] as const) {
    await tx.query("UPDATE dbo.dmmaubcct SET tk = $2, tk_du = $3 WHERE mau_bc = 'GLTCHD44' AND field_name = $1", [field, account, other]);
  }
  await tx.query("UPDATE dbo.options SET value = $1 WHERE name = 'M_SO_KT'", [code]);
  await tx.query("UPDATE dbo.options SET value = $1 WHERE name = 'M_MAU_TT_QD'", [optionValue]);
  const rows = await tx.query<{ mau: string | null }>('SELECT mau FROM dbo.ttqd WHERE ttqd = $1::citext AND nhom_bc = SUBSTR($2::citext, 7, 8)', [type, optionValue]);
  const selected = rows.rows.length ? rows.rows[rows.rows.length - 1].mau : null;
  await tx.query("UPDATE dbo.options SET value = $1 WHERE name = 'M_MAU_TT_QD2'", [selected]);
}

export async function updateOptionValue(tx: DatabaseExecutor, name: string, value: string, userId: number, unit: string): Promise<void> {
  const flags = await tx.query<{ user_option: boolean; dvcs_option: boolean; exists: boolean; accounting: boolean; hddt: boolean; vat: boolean; electronic: boolean }>(`SELECT
    EXISTS(SELECT 1 FROM dbo.options WHERE name = $1::citext AND user_option = 1) AS user_option,
    EXISTS(SELECT 1 FROM dbo.options WHERE name = $1::citext AND dvcs_option = 1) AS dvcs_option,
    EXISTS(SELECT 1 FROM dbo.options WHERE name = $1::citext) AS exists,
    lower($1::citext) = lower('M_MAU_TT_QD2') AS accounting,
    lower($1::citext) = lower('M_SD_HDDT') AS hddt,
    lower($1::citext) = lower('M_HD_THUE_CK') AS vat,
    lower($1::citext) = lower('M_TT_AD_HDDT') AS electronic`, [name]);
  const f = flags.rows[0];
  if (f.accounting && f.exists) {
    const info = await tx.query<{ value: string | null; type: string | null }>(`SELECT (ttqd::text || ';' || nhom_bc::varchar(1))::dbo.udt_ten_dien_giai AS value, ttqd AS type
      FROM dbo.ttqd WHERE mau = $1::citext OR mau2 = $1::citext LIMIT 1`, [value]);
    const data = info.rows[0];
    const type = data?.type?.toLowerCase();
    const visible = type === 'tt133' ? '02.13.10' : type === 'tt200' ? '02.13.08' : type === 'qd48' ? '02.13.09' : null;
    if (visible) {
      await tx.query("UPDATE dbo.command SET hide_yn = CASE WHEN menu_id = $1 THEN 0 ELSE 1 END WHERE menu_id IN ('02.13.08','02.13.09','02.13.10')", [visible]);
    }
    if (type === 'tt133' || type === 'tt200') {
      const code = await tx.query<{ value: string | null }>("SELECT value FROM dbo.options WHERE name = 'M_SO_KT'", []);
      const accountCode = code.rows.length ? code.rows[code.rows.length - 1].value : null;
      // The original dynamic EXEC receives NULL and does nothing if an input is NULL.
      if (accountCode !== null && data?.value != null) await applyAccountingRule(tx, type, accountCode, data.value);
    } else {
      await tx.query("UPDATE dbo.options SET value = $1 WHERE name = 'M_MAU_TT_QD'", [data?.value ?? null]);
    }
  }
  if (f.user_option) {
    const exists = await tx.query('SELECT 1 FROM dbo.userpro WHERE name = $1::citext AND user_id = $2', [name, userId]);
    if (!exists.rows.length) await tx.query(`INSERT INTO dbo.userpro (user_id, stt, attribute, name, type, descript, descript2, value, "default", formattype, inputmask)
      SELECT $2, stt, attribute, $1, type, descript, descript2, $3, "default", formattype, inputmask FROM dbo.options WHERE name = $1::citext`, [name, userId, value]);
    else await tx.query('UPDATE dbo.userpro SET value = $3 WHERE name = $1::citext AND user_id = $2', [name, userId, value]);
  }
  if (f.dvcs_option) {
    const exists = await tx.query('SELECT 1 FROM dbo.dmdvcspro WHERE name = $1::citext AND ma_dvcs = $2::citext', [name, unit]);
    if (!exists.rows.length) await tx.query(`INSERT INTO dbo.dmdvcspro (ma_dvcs, stt, attribute, name, type, descript, descript2, value, "default", formattype, inputmask)
      SELECT $2, stt, attribute, $1, type, descript, descript2, $3, "default", formattype, inputmask FROM dbo.options WHERE name = $1::citext`, [name, unit, value]);
    else await tx.query('UPDATE dbo.dmdvcspro SET value = $3 WHERE name = $1::citext AND ma_dvcs = $2::citext', [name, unit, value]);
  }
  if (!f.user_option && !f.dvcs_option) await tx.query('UPDATE dbo.options SET value = $2 WHERE name = $1::citext', [name, value]);
  if (f.hddt) await tx.query(`UPDATE dbo.command SET hide_yn = CASE WHEN EXISTS (SELECT 1 FROM dbo.options WHERE name = $1::citext AND value = 1) THEN 0 ELSE 1 END
    WHERE menu_id IN (SELECT menu_id FROM dbo.menu_hddt)`, [name]);
  if (f.vat) await tx.query("UPDATE dbo.sysvar SET value = $1 WHERE name = 'M_CHECK_VOUCHER'", [value]);
  if (f.electronic) {
    await tx.query("UPDATE dbo.command SET hide_yn = CASE WHEN ($1::citext = '1') = (menu_id = '04.30.24') THEN 0 ELSE 1 END WHERE menu_id IN ('04.30.24','04.30.29')", [value]);
    await tx.query(`UPDATE dbo.dmdm SET filter = CASE WHEN $1::citext = '1' THEN ' ma_ct in (''HDA'',''HD1'',''HD3'',''HD4'',''PXF'',''HD7'',''HD8'',''HDR'')' ELSE ' ma_ct in (''HDA'',''HD1'',''HD3'',''HD4'',''PXF'',''HD8'',''HDR'')' END WHERE ma_dm = 'dmct2'`, [value]);
  }
}
