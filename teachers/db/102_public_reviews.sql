-- 102_public_reviews.sql
-- A public teacher page must never hand a visitor a student's full legal name.
-- reviews.data carries studentName (the student's full name), and an anon SELECT
-- policy (reviews_public_read) made every published row readable with it.
-- Public pages now read public_reviews: published rows only, and the name cut to
-- a first name plus an initial, which still reads like a real student's review.
-- The build already narrows the same way in public_top_students (no name column,
-- prints "طالب متفوق") and public_teachers.

create or replace view public.public_reviews as
select
  r.id,
  r.teacher_id,
  r.rating,
  r.body,
  r.created_at,
  case
    when btrim(coalesce(r.data ->> 'studentName', '')) = '' then null
    else
      split_part(btrim(r.data ->> 'studentName'), ' ', 1)
      || case
           when split_part(btrim(r.data ->> 'studentName'), ' ', 2) <> ''
             then ' ' || left(split_part(btrim(r.data ->> 'studentName'), ' ', 2), 1) || '.'
           else ''
         end
  end as student_name
from public.reviews r
where (r.data ->> 'published')::boolean is true;

comment on view public.public_reviews is
  'Public teacher-page reviews: published only, author shown as first name + initial. No student id, no full name.';

grant select on public.public_reviews to anon, authenticated;

-- the base table stays for the teacher and the student who wrote the review
drop policy if exists reviews_public_read on public.reviews;
revoke select on public.reviews from anon;

notify pgrst, 'reload schema';
