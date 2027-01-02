# Politics News Feed - A Levels

UK and US politics every morning, matched to A-level Politics topics. It runs on GitHub for free and doesn't use Claude.

## Set-up

1. Upload everything in this folder to the repository, including the `.github` folder.
2. **Settings > Pages**: set **Source** to **GitHub Actions**.
3. **Actions > Morning update > Run workflow**.

The page appears at `https://YOUR-USERNAME.github.io/politics-news/`.

After that it makes a new page each morning and again around 5pm, UK time. GitHub often starts timed jobs late, so it checks every half hour until the page is done. It also updates whenever you upload files.

## Changing things

| To change | Edit |
|---|---|
| News outlets | `sources.json` |
| Topics, essay debates, key terms | `topics.py` (add new debates at the end of a list) |
| Classic examples, thinkers | `extras.py` |
| Essay plans, exam guide | `plans.py` and `deep.py` (same order as the debates in `topics.py`) |
| Flashcard questions | `cards.py` |
| Model answers, predictions, links | `guide.py` |
| The lessons | `course/*.txt` (the format is explained at the top of `course.py`) |
| Example questions | `questions.txt` |
| The library (elections, leaders, cases, laws, groups, numbers, quotes) | `library/1-elections.txt` to `6-facts.txt` |
| "Go deeper" parts of lessons, model essays, UK and USA table | `library/deeper-*.txt`, `essays.txt`, `compare.txt` |
| "What this affects" links (mandate, sovereignty and so on) | `library/concepts.txt` |
| Background on news stories | `library/angles.txt` |
| Videos | `library/videos.txt` (one line each: video id, then title) |
| News archive since 2022 | `archive.py` |
| History timelines | `timelines.py` |
| What counts as Big news | `big.py` |
| People, and which jobs are looked up | `people.py` |
| Practice sources and mark schemes | `practice.py` |
| Exam dates | `EXAMS` near the top of the exam code in `static/app.js` |
| Colours and layout | `static/app.css` |
| Number of stories | `STORIES` near the top of `build.py` |
| Update time | the `cron` lines in `.github/workflows/update.yml` (minute first, then hour) |
| AI model | `AI_MODEL` in the same file |

## If something goes wrong

- **"Deployment failed, try again later":** this is GitHub's publishing step. The app tries three times by itself. If it still fails, open the run and press **Re-run jobs > Re-run failed jobs**, which only repeats that step.
- **Red cross in Actions:** click the run, then the step with the cross, to see the message.
- **An outlet is missing:** the bottom of the page lists any that didn't load. The rest still work.
- **No AI summaries:** the page uses the outlets' own words when the AI fails or its answer doesn't match the sources.
- **It stopped updating:** GitHub pauses schedules in repositories with no activity for 60 days. Open Actions and press **Enable workflow**.

## Good to know

- Every day's stories are saved in `data/`. Don't delete that folder.
- Every AI line passes four checks (names and numbers, copying, and two more AI readings). Lines that fail are removed.
- Predictions are guesses based on past topics. Update `PREDICT` in `guide.py` and the exam dates after each summer's exams.
- Your folders, notes, essays and progress are stored in your browser, one set per device. Use **Send** and **Add** in **Folders** to move them.
- Events from before the app started come from Wikipedia's year pages, which link to the original reports. Finished years are downloaded once and kept in `data/archive`.
- If you change the update time in `update.yml`, change `NEXT` in `static/app.js` too, so the countdown stays right.
- The lessons are original and were checked in December 2026. Recent facts will date, so update them each year.
- Who holds each job is checked on Wikipedia every morning. If that fails, the last known names stay.
- News timelines are matched automatically, so remove any story that doesn't belong.
- AI write-ups and topic matches can be wrong. Read the linked article before using it in an essay.
- The AI writes only from the text outlets put in their feeds, so some stories have more detail than others.
- Background notes come from Wikipedia (CC BY-SA). Icons are from Lucide (ISC) and the headline font is Figtree (OFL).
- Headlines and blurbs belong to the outlets and always link back to them.
