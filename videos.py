"""Revision videos: the list in library/videos.txt, checked every morning, plus new ones from the channels it follows.

Nothing here can stop the news from being published. If YouTube can't be reached, the last good answers are kept.
"""

import json
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
AGENT = {"User-Agent": "Mozilla/5.0 (compatible; PoliticsNewsFeed/2.0; runs twice a day)", "Accept-Language": "en-GB,en"}
OEMBED = "https://www.youtube.com/oembed?format=json&url="
FEED = "https://www.youtube.com/feeds/videos.xml?channel_id="
KEEP = 40           # newest videos to keep


def load():
    groups, follow, channels, topic = {}, [], {}, None
    for line in (HERE / "library" / "videos.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("~follow "):
            _, ident, name = line.split(" ", 2)
            channels[ident] = name
        elif line.startswith("@@"):
            topic = groups.setdefault(line[2:].strip(), [])
        else:
            ident, title = [p.strip() for p in line.split(" | ", 1)]
            if ident.startswith("+"):
                ident = ident[1:]
                follow.append(ident)
            topic.append([ident, title])
    return groups, follow, channels


GROUPS, FOLLOW, CHANNELS = load()


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=20) as response:
        return response.read(6_000_000)


def look_up(ident):
    """Returns (id, channel name, channel page), (id, None, None) if it's gone, or (id, False, None) if we couldn't tell."""
    try:
        found = json.loads(get(OEMBED + urllib.parse.quote("https://www.youtube.com/watch?v=" + ident, safe="")))
        return ident, str(found["author_name"]), str(found.get("author_url", ""))
    except urllib.error.HTTPError as error:
        return ident, None if error.code in (400, 401, 403, 404) else False, None
    except Exception:
        return ident, False, None


def new_videos(ident, name, score):
    space = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "m": "http://search.yahoo.com/mrss/"}
    found = []
    for entry in ET.fromstring(get(FEED + ident)).findall("a:entry", space):
        video, title = entry.findtext("yt:videoId", "", space), entry.findtext("a:title", "", space).strip()
        about = (entry.findtext("m:group/m:description", "", space) or "")[:400]
        link = entry.find("a:link", space)
        if not re.fullmatch(r"[\w-]{11}", video) or not title or (link is not None and "/shorts/" in link.get("href", "")) or re.search(r"\blive\b|#shorts", title, re.I):
            continue
        best = max((score(title, about, region) for region in ("uk", "us")), key=lambda s: s[2])
        if best[0] and best[2] >= 3:       # a topic word in the title, not just the description
            found.append({"id": video, "title": title[:140], "channel": name, "day": entry.findtext("a:published", "", space)[:10], "topic": best[0][0]})
    return found


def refresh(cache_path, score, note):
    """Checks every link, finds new videos and returns what the page needs."""
    try:
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
    except Exception:
        cache = {}
    names, gone, channels = cache.get("names", {}), set(cache.get("gone", [])), {**cache.get("channels", {}), **CHANNELS}
    everything = [v for group in GROUPS.values() for v, _ in group]
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(look_up, everything))
    pages, unsure = {}, 0
    dead = [i for i, name, _ in answers if name is None]
    if len(dead) > len(everything) / 3:      # YouTube is refusing us, not removing a third of the list overnight
        note(f"Videos: YouTube refused {len(dead)} checks, so yesterday's list was kept")
        dead = []
        answers = [a for a in answers if a[1]]
    for ident, name, page in answers:
        if name:
            names[ident] = name
            pages[ident] = page
            gone.discard(ident)
        elif name is False:
            unsure += 1
    gone.update(dead)
    for ident in FOLLOW:                     # turn "the channel that made this video" into a channel id, once
        page = pages.get(ident)
        if page and not any(n == names[ident] for n in channels.values()):
            try:
                hit = re.search(rb'"(?:externalId|channelId)":"(UC[\w-]{22})"', get(page))
                if hit:
                    channels[hit[1].decode()] = names[ident]
            except Exception:
                pass
    fresh, failed = {v["id"]: v for v in cache.get("new", [])}, 0
    for ident, name in channels.items():
        try:
            fresh.update({v["id"]: v for v in new_videos(ident, name, score)})
        except Exception:
            failed += 1
    latest = sorted((v for v in fresh.values() if v["id"] not in everything), key=lambda v: v["day"], reverse=True)[:KEEP]
    note(f"Videos: {len(everything) - len(gone)} of {len(everything)} links shown, {unsure} couldn't be checked today, {len(latest)} new ones from {len(channels) - failed} of {len(channels)} channels")
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps({"names": names, "gone": sorted(gone), "channels": channels, "new": latest}, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"groups": {t: [[i, title, names.get(i, "")] for i, title in group if i not in gone] for t, group in GROUPS.items()}, "new": latest}
