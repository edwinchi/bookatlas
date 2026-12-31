# TASK-0034: Study Together and invite rewards

Owner request (2026-12-31): a "Study Together" menu with everything a student portal needs, for students in Cameroon and
the Netherlands first and worldwide later, and a referral reward system.

BooksAtlas's own code, design and texts. Nothing is copied from another portal.

## What a student finds (page `/study-together`, one address per part: `#papers`, `#teachers`, …)

| Part | What it does | Built on |
|---|---|---|
| Past papers | The Netherlands: the written central exams from 2021 (122 subjects, about 4,000 documents) open inside BooksAtlas with their marking schemes, per level and year. Cameroon and Cambridge: the official sites, checked every month; a paper downloaded there opens here from the student's device. Plus papers shared by members | new |
| For teachers | Schemes of work, progression sheets, lesson notes, syllabuses; official sources; sharing your own | new |
| Questions and answers | Ask by level and subject, answer, mark the best answer, report | new |
| Study groups | Private groups with an invite code and messages, per level and subject | reading groups |
| Classes | Reading lists, due dates, quizzes, progress | schools and teams (exists) |
| Study books | Cameroon's official school list, Dutch classics, free classics | bookstore (exists) |
| Scholarships and jobs | Official scholarship sites; teaching jobs and scholarships sent in by members | new |
| Study Companion | Beside an open paper or on its own: explains, gives a hint, checks an answer against the marking scheme, makes practice questions, answers questions. 5 a day, 40 for Plus Unlimited | reading tools (exists) |
| Invite friends | Free Plus days for both when the friend really studies | new |

A country, level and subject are chosen once and remembered on the device. Adding a country is one entry in
`lib/bookatlas-catalog/src/study.ts` (levels) and `components/study/studyData.ts` (names and official links).

## Study Companion
- **What it gets.** The question with the text before it, the text or source it is about, the pages as pictures (at most 6) and, only for
  "Check my answer", its part of the marking scheme. Sources ("Tekst 6", "bron 3", "figuur 1") are looked up in the separate booklet, the
  worksheet or earlier pages: `components/study/paperText.ts`. Measured on 122 papers (one per subject and level) on 2026-12-31: every
  question and its marking scheme found; the source found for 99.6% of the questions that name one. The rest point to books such as Binas.
- **Papers of pictures only** (music, dance, drama): questions come from the marking scheme; the student opens the page.
- **Models** (`study/tutor.ts`): the next one starts when one fails or stays silent for 14 seconds; the first good answer wins. Plus members get
  the stronger models for the first 15 answers a day.
  - `OPENROUTER_API_KEY`: paid models with "do not collect data". About $0.001 per quick answer and $0.007 to $0.015 per strong one.
  - `ANTHROPIC_API_KEY` and `OPENAI_API_KEY`: when set, these are used instead.
  - `STUDY_GEMINI=on`: adds Gemini. Off by default: Google's terms do not allow the API in services likely to be used by people under 18.
- **Exam list.** The list of 2026-12-31 is part of the page and shows at once; the server's newer list replaces it.

## Rights

- Dutch central exams: the State allows copying "without any change and with the source named" unless a paper says
  otherwise (examenblad.nl, Copyright, read 2026-12-31). Papers are shown unchanged, with the source and a link to the
  official copy. The site's robots.txt asks AI makers not to use it for training: the text service behind the Study
  Companion must be one that does not train on what it receives.
- Cameroon GCE Board and OBC: no permission to copy was found, so we only link. Ask both boards for written permission
  before hosting their papers.
- Members confirm that they made the file, have permission, or that it may be shared freely. An administrator looks at
  every item before it is shown. Anyone signed in can report an item; three reports hide it. People without an account
  use the copyright form.

## Safety

Accounts are for people of 16 and older. Names show as first name and initial. Phone numbers and email addresses are
refused in public questions, answers and shared descriptions. Three reports hide a post until an administrator looks.

## Invite rewards

- Everyone has a personal link. The friend must be new (account at most 14 days old) and use one link only.
- The reward comes when the friend has read on BooksAtlas on 3 different days, 30 minutes in total, or takes a paid
  Plus Unlimited membership. Then both get 7 free days of Plus Unlimited.
- At most 12 rewarded friends in 365 days for the person who invites. No money, no transfer.
- Free days are saved until the reader starts them, so a paying member does not lose them. They end by themselves.
- The person who invites sees the friend's first name and initial and whether the reward was earned, never what was read.
- BooksAtlas sends no invitation emails: people share their own link.

### A free month for sharing (`SHARE_MONTH`)

- Share 6 files or links and invite 3 friends: 30 free days, once per account, on top of the 7 days per friend.
- A file or link counts when an administrator has placed it; jobs and scholarships do not count. A friend counts when the friend has really studied (the same rule as above).
- The days are given when the member opens "Invite friends", in the same database step that fills `invites.month_at`, so never twice.
- The owner runs `migrations-2026-12-31-share-month.sql` first. Without that column the offer stays hidden for members and nothing else changes.

## Dutch study books (`dutchBookList.ts`)

- 138 books: school methods, Binas and the exam books, each with the publisher's page. All links were checked on 2026-12-31.
- There is no official national list: schools choose. The methods come from table 16 of the evaluation of the Wet Gratis Schoolboeken (2026D15826) and the publishers' own lists.
- Binas is shown only for the exams where it is allowed (Stcrt. 2025, 22373): basis has its own edition for NaSk 1, kgt for NaSk 1 and 2, havo/vwo also for biology. Check this list every year.
- Covers are shown small (300 px) from the publishers' own servers (allowed in the security policy: `vercel.json` and `pageCsp.ts`). Without a cover, or when it does not load, a tile with the title is shown.
- Every July: a new edition of the exam books, so titles, pages and covers need an update. No list yet for mbo and higher education.

## Data (owner runs `migrations-2026-12-31-study-together.sql`)

`study_items`, `study_posts`, `study_reports`, `study_checks`, `study_usage` (Study Companion answers a day), `invites`, `referrals`. Files go to the private bucket `bookatlas-study`
(PDF, at most 4 MB) and reach the reader through the server in pieces. Until the SQL has run, the page shows the papers,
official links, books and the Study Companion, and says that sharing opens shortly.

## Keeping it current

- The daily schedule (`CRON_SECRET`) checks a part of the official pages and links twice a day, so everything is seen at
  least once a month (28 days); from May to August the pages of the current exam year are seen every three days
  (`study/sources.ts`).
- New subjects, years, papers and marking schemes found on examenblad.nl appear by themselves; a changed file is fetched
  again. A site that does not answer is marked on the page and in the administrator's list, never removed by itself.
- A paper is fetched from the official site the first time a student opens it, then kept in the private storage.
- A file over 30 MB is not opened here (50 of about 4,070 on 2026-12-31, nearly all geography, up to 103 MB): the reader
  says so and shows a button to the official site, and the Study Companion names the parts that it cannot see. The log line is `study.paper_too_large`; `study.paper_unavailable` is a site that did not answer.
- An administrator can check at once: Study Together, Review, "Check now".

## Later

Papers for Cameroon after permission, more countries, paid vacancies for schools.
