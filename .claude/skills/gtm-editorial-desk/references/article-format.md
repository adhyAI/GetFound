# Article format

One JSON file for each article, queued with `getfound desk queue <file>` (or `gtm_desk_queue`):

`id`, `order`, `batch`, `site`, `lens`, `reader`, `question`, `title`, `description` (155 characters or fewer), `answer`, `body_md`, `next_step`, `claims` [{claim, url, checked}], `needs_from_owner` [text], `social_post`, `fact_check` {verdict, checked, changes, open}, `editor` {summary, scores, changes}, `status`, `note`.

Status is one of: review, approved, changes, dropped, published. Writers always queue as review.

## House rules

- One real question. The answer is in the first 50 words. The disclosure (if any) comes straight after.
- 650 to 950 words. A table only when it compares.
- Written for one named reader. Say who it isn't for and what can go wrong.
- Never claim that the publisher tested, built or measured something unless the owner supplied the proof. Anything only they can add goes in `needs_from_owner`.
- Example numbers are labelled as examples, with the arithmetic shown.
- Every factual claim has a source someone opened, with the date checked.
- Plain, direct English. No jargon, slogans or em dashes.
- Another lens's ground gets one line and a link.
- `body_md` carries the front matter gtm-article-writer expects (title, description, slug, author, published, updated, question, sources_checked) so `getfound article check` can run on it.

## Editor's scores, 1 to 5

Useful, Clear, Original, Accurate, On audience. Give 5 rarely. Below 3 on any of them goes back to the writer before the owner sees it.
