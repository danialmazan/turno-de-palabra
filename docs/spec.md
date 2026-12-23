# Turno de palabra: specification

Status: all sections and the weekly update built locally, 23 December 2026; nothing published. Name: Turno de palabra, at `danielalmazan.com/turno-de-palabra`.

## Purpose

A free, Spanish-first website where anyone can explore what is said and voted in the Congreso de los Diputados.
No political knowledge needed. Three questions it must answer within 30 seconds:

1. Who is talking about a topic, and is that changing?
2. What does this deputy do: speeches, votes, questions?
3. How did each party and deputy vote on this?

## Decisions made

| Topic | Decision |
|---|---|
| Audience | General public |
| Period | Full XV legislature (2023–2026) at launch; XVI added as it happens |
| Source | Reforma Digital, with our own copy; every item links to the official record |
| Lead feature | Word explorer: preset searches first, then the user's own |
| Topics | Published keyword lists, no AI classification |
| Comparisons | Figures with context; no "best/worst" rankings |
| Speeches | Plenary by default; committees available through a filter |
| Photos | Wikimedia Commons with credit; initials where there is none |
| Language | Spanish first, English later |
| Hosting | Static site on GitHub Pages, under danielalmazan.com |

## Pages

### 1. Home: word explorer
- Opens on a finished chart, never an empty search box, with one plain-language sentence saying what it shows.
- Preset chips, e.g. vivienda, inmigración, corrupción, amnistía, sanidad. Then a search box, "Prueba con tu palabra".
- Compare up to four words or topics.
- Chart: mentions per 10,000 words by month, by party. Switch to raw counts.
- Below: which parties and deputies use it most, and the actual quotes, newest first.
- Each quote shows speaker, party, date, session and a link to the official PDF.
- Filters: party, dates, Pleno / comisiones. The state lives in the URL, so any view can be shared.

### 2. Deputies
- Index: search by name; filter by party and constituency.
Built locally. Two choices made while building: no ranking or sorting by activity, and vote results are shown as counts,
with the majority each vote needed worked out by `pipeline/mayorias.py` (see 4. Votes), not taken from the source.
- Profile: photo or initials, party, constituency, dates in office, committees.
- Activity over time: speeches, words spoken, written questions.
- Votes: full searchable record, participation, and how often they differ from their group's majority.
- Characteristic words: those they use much more than the chamber average.
- Every figure sits beside the party's and chamber's median (full-term deputies only; at least five people). Notes flag
  ministers, part-term deputies, changes of group and people who chair sessions.
- "Differs from group" is not calculated for Grupo Mixto, which holds several parties. Secret votes are left out.
- Characteristic words are Spanish only: otherwise they fill up with ordinary Catalan, Galician or Basque words.
- Biographies and declarations of interests are in the source but not used: they include family details.

### 3. Parties
Built locally. A party's vote is what most of its voting members did; ties and full absences are left out of comparisons.
People count under the party they had on each date. Topics over time are reached through the word explorer.
- Topics discussed over time and characteristic words.
- Voting record, and a matrix of how often each pair of parties votes alike.
- List of deputies.

### 4. Votes
Built locally. Votes on the same text and day are listed together. Each vote page can be split by party or by parliamentary
group. The seat map groups dots by party; it is not the real seating.
Two votes were secret and only show totals.
- **Result:** APROBADO / NO APROBADO (icon, text and colour), and what that means for that kind of vote. Ties are shown as repeated.
- **Majority needed:** simple by default (art. 79 of the Reglamento). 176 for the final vote on an organic law, also after the
  Senate, for lifting a Senate veto on one, for the first investiture vote and for reforming the Reglamento; 210 for reforming the
  Constitution. Only the final vote on the whole counts for this; amendments and parts need a simple majority. 29 votes needed more than simple.
- **Text:** one button: the BOE for decree-laws, otherwise the initiative's page on congreso.es (not the exact amendment or
  version). The source's initiative numbers are checked against the plenary agenda; 84 of 2,185 votes have none and link to that day's votes.
- Every external link on the site ends in a north-east arrow.
- Filterable list by date, topic, type and result.
- Vote page: result, seat map coloured by vote, breakdown by party, deputies who split from their group.

### 5. Topics
Built locally at `/temas/` and `/temas/<id>/`, for the 16 topics in `config/temas.json`.
- One page per topic: trend, parties, people, quotes, related votes and the exact keyword list, with how often each word is said.
- Votes are related when their title contains one of the words, so votes that do not name the topic are missed. The page says so.
- The index is alphabetical, and each small chart has its own scale: word lists differ, so topics cannot be compared by their totals.

### 6. The chair ("La Presidencia")
A section of its own, kept out of the general statistics.
- **Giving the floor:** how often, and to which parties and deputies.
- **Keeping order:** requests for silence, time warnings, refusals of the floor, calls to order (first, second, third).
- **Over time:** by month and by session, with one shared filter (all, silence, time, no floor, order), always per hour or per 100 turns, since sessions differ in length.
- **Who receives them:** by party and deputy, always with the exact quote and the link to the record.
- **Who is presiding:** president and vice-presidents, and committee chairs, compared only with context.
- Every category publishes its wording rules. Counts are called "detected in the transcript", not official sanctions.

Built locally at `/presidencia/`; rules in `pipeline/mesa.py`. Each kind counts once per chair turn, so totals are lower than a plain text count.

| Chair action, XV legislature | Plenary | Committees |
|---|---|---|
| Gives the floor to groups and Government | 8,400 | 8,728 |
| Asks for silence | 1,421 | 191 |
| Warns about time | 1,477 | 925 |
| Says someone does not have the floor | 34 | 111 |
| Calls to order | 91 | 29 |
| Asks someone to leave | 1 | 2 |

- All calls to order and refusals of the floor were read by hand, and so was every name inferred without the chair saying it. In doubt, "no identificado".
- Threats, reminders and quoted interruptions do not count. A cut microphone may leave no trace.
- Parties are ordered by seats and people by name, so it is not a ranking. Committee chairs are not named.

### 7. Easter egg: "Señor Figaredo, no tiene usted el turno de palabra"
- A nod to the running joke by Facu Díaz and Miguel Maldonado in *Quieto todo el mundo*.
- Trigger: searching "Figaredo" with "turno de palabra", or the full sentence, or "frigodedo". Ordinary searches for the deputy are unaffected.
- Effect: the line appears as a chair's interruption and the search box is briefly "switched off", then the real quotes appear.
  An original animated cartoon of him (our own SVG drawing) floats in the corner.
- The joke wording is marked as a joke. The record says "no tiene la palabra": at least 11 times to him, 7 in one committee
  session on 28 February 2024 (DSCD-15-CO-64). No use of "turno de palabra" to him by the chair was found.
- Text only: no clips, audio or images from the show. Respects reduced-motion settings; can be dismissed.
- His profile page stays the same as everyone else's.

### 8. Method
- Sources, licences, last update, definitions, known gaps, and how to report an error.

## What the data looks like

Measured on Reforma Digital's bulk download, published 25 November 2026.

| Item | Amount |
|---|---|
| Sessions with full text | 840 (7 have no date and need fixing) |
| Interventions | 77,576 in the 833 dated sessions |
| Words | 24.4 million: 10.8 plenary, 13.7 committee |
| Votes | 2,185, each with individual votes |
| Written questions | 44,322 |
| Deputies who served in the XV | 412 |

### Search without a server (built)
A single index of word → speeches replaces the separate trend files first planned. The browser works out trends, parties,
people and quotes from it, so every filter gives exact figures.

| File set | Uncompressed | Files |
|---|---|---|
| Word → speeches | about 32 MB | 1,024 |
| Speech texts | about 122 MB | 2,190 |
| Sessions, speakers, counts | 0.4 MB | 1 |

- 133,000 searchable terms: single words said at least twice, and 2–3 word expressions found in at least 12 speeches.
- Very common words (articles, prepositions...) are not searchable.

## Data rules

- **The chair is excluded from word statistics.** 44,150 of the interventions are labelled as the chair (MESA), mostly
  procedural. Otherwise the presidency would look like the most active speaker by far. It has its own section instead.
- **The source mislabels some guests as Government** (e.g. vice-presidents of associations). Only ministers and the
  prime minister are kept as Government.
- **Ministers and guests are separate.** Government (GOB) and committee witnesses (COMP) are not counted under a party.
- **Matching speakers.** Speeches give surnames, not IDs. 77% of words match one deputy exactly, and no two deputies share
  the same full surnames. The rest is mainly the chair, ministers who are not deputies, and guests; a small table will
  cover real mismatches (e.g. "De Olano Vela").
- **Party is not the same as group.** Grupo Mixto holds several parties, and electoral list does not always identify them.
  A hand-kept, dated table will assign each deputy's party, including changes during the term.
- **Regional PSOE labels** (PSC, PSdeG, PSE-EE, PSN, PSIB) are shown together as PSOE.
- **Languages.** Speeches also contain Catalan, e.g. "habitatge" appears 1,725 times. Topic lists must include
  co-official language terms, or parties using them will be undercounted. Check for duplicated translations.
- **Not voting is not the same as absent.** The data does not say why someone did not vote, so the site will not either.
- **Page furniture.** Some transcripts include page headers and repeated language notices, which must be removed first.
- **Run-together words.** The source sometimes loses the spaces between words. `pipeline/separar.py` puts them back when the
  pieces are common words normally seen side by side. It never changes a letter. Words of 24+ letters fell from 21,599 to
  about 6,200; the rest stay as they were, and a few splits are imperfect.
- **AI summaries in the source are not used.**

## Weekly update

Built in `.github/workflows/publicar.yml`. First published from GitHub on 23 December 2026; the Monday run has not happened yet.

1. Every Monday it reads Reforma Digital's index and stops if nothing changed.
2. Otherwise it downloads the data, rebuilds the site and checks it.
3. `pipeline/validar.py` refuses the data if votes or deputies disappear, if sessions or words drop more than 1%, if dates go
   backwards, or if a legislature that is not configured appears. The build itself stops on unknown parties, missing dates or votes that do not
   add up. Then all tests run.
4. If anything fails, the live site is not touched and GitHub emails the owner. The run's summary lists new names to review.
5. After publishing, the data used is kept as a GitHub release (77 MB each). Code changes are published from that copy, so they
   do not depend on the source being up.
6. The site always shows the date of the latest data.

**Main risk.** Reforma Digital is run by volunteers; its last publication was 25 November. congreso.es refuses automated
requests, so it cannot be an automatic fallback. We will not work around that block. Mitigations: keep our own copy, show
the data date, and ask the Congreso for permitted access.

**New legislature.** The XVI was constituted on 23 December 2026. Session, vote and initiative numbers restart, so legislatures
are never mixed: each has its own folder in `public/data`, its own medians and comparisons, and permanent addresses (`/xv/…`,
`/xvi/…`). The bare home page shows the latest one with data. The first addresses had no legislature and still lead to the XV.
- **It appears by itself** once the source brings XVI sessions and at least 300 deputies. Until then the home page says it is pending.
- **The XV freezes** the first time the source shows anything of the XVI, because the source keeps one record per person and would
  overwrite seats, dates and groups. Late XV sessions are still added. Our stored copy includes the frozen one.
- **Parties.** XV: by group each day. XVI: by the list each person was elected on, because groups can join several parties. Whoever
  leaves their party's group for the Mixto counts as "Mixto (otros)" from that day. An unknown list stops the update.
- **Rehearsed with invented data** (`pipeline/tests/simular.py`). We have not yet seen how Reforma Digital will publish the XVI: if
  its format changes, the update stops and the site stays as it was.

## Photos

166 of the 412 deputies have a free Commons photo, matched by name through Wikidata (`python3 -m pipeline.fotos`, run by
hand, not weekly). `config/fotos.json` keeps author, licence and source page, and the credit is displayed. Initials are the
normal fallback, designed to look deliberate. Official Congreso portraits are not used unless it confirms they may be reused.

## Licences and credit

- Reforma Digital / Escaño Abierto: CC BY 4.0, credited on every page.
- Congreso: cite source and update date; do not alter the content or its meaning.
- Quotes are verbatim, with enough context and a link to the full speech.

## Design and technology

- Vite, React and TypeScript with hand-built SVG charts, as in `por-decreto`; Python pipeline.
- `dani-style` typography and colours. Mobile first. Light by default, with a switch to dark that is remembered.
- Party colours always come with a label, so colour is never the only cue. Keyboard and screen-reader accessible.
- No accounts and no server.
- **Shared with the other danielalmazan.com projects:** "Daniel Almazán /" before the title (only the mark on phones), the Ko-fi
  band, a footer with the author link, data credit and project name, and Cloudflare Web Analytics with its opt-out.
- **Sharing:** each page has its own title, description, address and canonical link. All use one 1200×630 image drawn from the data.

## Build order

1. **Pipeline:** import, clean, match speakers and parties, validate.
2. **Word explorer**, with presets, own search and quotes.
3. **Deputy profiles** and index.
4. **Votes and parties.**
5. **The chair**, with its wording rules checked by hand, and the easter egg.
6. **Topics, method page and weekly update**, then launch.

Later: English, older legislatures, Senado, alerts, downloadable charts.

## Ready to launch when

- Vote totals match the recorded totals for every vote. **Done**, checked on every build.
- 20 random quotes match the official PDF, including speaker and date. **Done: 20 of 20.** One had lost its spaces in our
  source, which led to `separar.py`.
- 50 random detections per chair category are read by hand and at least 95% are correct. **Done for silence (50 of 50) and
  time (49 of 50, one borderline).**
- Every deputy resolves to a party on every date they served. **Done**, checked on every build.
- A search shows its chart within 2 seconds on a typical mobile connection. **Done in simulation** (Chrome, processor slowed
  4×): 0.1 s at 9 Mb/s and 0.3 s at 1.6 Mb/s. The first visit shows its chart in 1.0 s and 3.3 s.
- A deliberately broken update leaves the live site unchanged. **Tested locally**; a failed build on GitHub never reaches the publishing step.

Every page links to a new GitHub issue for reporting errors. 
## Open

- Whether to add or change any of the 16 topics or their keyword lists.
