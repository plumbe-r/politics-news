# Politics News Feed - A Levels

UK and US politics every morning, matched to A-level Politics topics. It runs on GitHub for free and doesn't use Claude.

## Set-up

1. Upload everything in this folder to the repository, including the `.github` folder.
2. **Settings > Pages**: set **Source** to **GitHub Actions**.
3. **Actions > Morning update > Run workflow**.

The page appears at `https://YOUR-USERNAME.github.io/politics-news/`.

After that it updates by itself at about 5:23am UK time, with a backup run at 7:41am. GitHub sometimes starts these late.

## Changing things

| To change | Edit |
|---|---|
| News outlets | `sources.json` |
| Topics, essay debates, key terms | `topics.py` (add new debates at the end of a list) |
| Classic examples, thinkers | `extras.py` |
| Number of stories | `STORIES` near the top of `build.py` |
| Update time | the `cron` lines in `.github/workflows/update.yml` (minute first, then hour) |
| AI model | `AI_MODEL` in the same file |

## If something goes wrong

- **Red cross in Actions:** click the run, then the step with the cross, to see the message.
- **An outlet is missing:** the bottom of the page lists any that didn't load. The rest still work.
- **No AI summaries:** the page uses the outlets' own words when the AI fails or its answer doesn't match the sources.
- **It stopped updating:** GitHub pauses schedules in repositories with no activity for 60 days. Open Actions and press **Enable workflow**.

## Good to know

- Every day's stories are saved in `data/`. Don't delete that folder.
- Your folders, notes and flashcard progress are stored in your browser, one set per device. Use **Folders > Download backup** to copy them across.
- AI summaries, topic matches and essay angles can be wrong. Read the linked article before using it in an essay.
- Headlines and blurbs belong to the outlets and always link back to them.
