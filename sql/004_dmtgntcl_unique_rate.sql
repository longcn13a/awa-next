-- Manual migration only. Review the target and data-loss policy before applying.
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT ma_nt, nam, ky, MIN(stt_rec) AS min_stt_rec
      FROM dbo.dmtgntcl
      GROUP BY ma_nt, nam, ky
      HAVING COUNT(*) > 1
    ) AS duplicate_groups
    JOIN dbo.dmtgntcl AS rates
      ON rates.ma_nt IS NOT DISTINCT FROM duplicate_groups.ma_nt
      AND rates.nam IS NOT DISTINCT FROM duplicate_groups.nam
      AND rates.ky IS NOT DISTINCT FROM duplicate_groups.ky
      AND rates.stt_rec = duplicate_groups.min_stt_rec
    GROUP BY duplicate_groups.ma_nt, duplicate_groups.nam, duplicate_groups.ky
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot deduplicate dbo.dmtgntcl: duplicate key rows share the lowest stt_rec';
  END IF;
END
$$;

WITH ranked_rates AS (
  SELECT ctid, ROW_NUMBER() OVER (
    PARTITION BY ma_nt, nam, ky
    ORDER BY stt_rec
  ) AS duplicate_rank
  FROM dbo.dmtgntcl
)
DELETE FROM dbo.dmtgntcl AS rates
USING ranked_rates
WHERE rates.ctid = ranked_rates.ctid
  AND ranked_rates.duplicate_rank > 1;

ALTER TABLE dbo.dmtgntcl
  ADD CONSTRAINT uq_dmtgntcl_ma_nt_nam_ky
  UNIQUE NULLS NOT DISTINCT (ma_nt, nam, ky);

COMMIT;
