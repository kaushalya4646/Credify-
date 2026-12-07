-- Emails are now stored trimmed and in lower case (see src/lib/emailAddress.js), so the
-- unique constraint on "User"."email" also rules out addresses that differ only by case.
-- Bring existing rows in line. If two accounts would end up with the same address, stop
-- and list them instead: one has to be changed or removed by hand first.
DO $$
DECLARE
  clashes text;
BEGIN
  SELECT string_agg(e, ', ') INTO clashes
  FROM (
    SELECT lower(btrim(email)) AS e
    FROM "User"
    GROUP BY 1
    HAVING count(*) > 1
  ) d;
  IF clashes IS NOT NULL THEN
    RAISE EXCEPTION 'These email addresses belong to more than one account when letter case is ignored: %. Change or remove the extra accounts, then run the migration again.', clashes;
  END IF;
END $$;

UPDATE "User" SET "email" = lower(btrim("email")) WHERE "email" <> lower(btrim("email"));
