export function allocationDivision(actor: string, column: string): string {
  return `EXISTS (
    SELECT 1 FROM dbo.userinfo AS u WHERE u.user_id = ${actor} AND coalesce(u.trang_thai, '1') = '1'
      AND (u.is_admin::text = '1' OR EXISTS (
        SELECT 1 FROM unnest(string_to_array(u.ma_dvcs::text, ',')) AS permitted(code)
        WHERE btrim(permitted.code)::citext = btrim(${column}::text)::citext
      ))
  )`;
}
