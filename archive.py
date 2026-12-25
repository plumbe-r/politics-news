"""Real political events since 2022, read from Wikipedia's year pages (CC BY-SA), which cite the original news reports.

Only the dates, the short descriptions and the links to the reports are used. Nothing here is written by AI.
"""

import html
import re

FIRST_YEAR = 2022
VERSION = 1            # raise this to make every year download again
# The first page that exists is used
PAGES = {"uk": ["{} in United Kingdom politics and government", "{} in the United Kingdom"], "us": ["{} in the United States"]}
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
_M = "|".join(MONTHS)
_DATE = re.compile(rf"^(?:(\d{{1,2}})(?:\s*(?:[–—-]|and|to)\s*\d{{1,2}})?\s+({_M})|({_M})\s+(\d{{1,2}}))(?!\d)(?:\s*(?:[–—-]|to)\s*(?:{_M})?\s*\d{{0,2}}(?:\s*(?:{_M}))?(?=\s*(?:[–—:-]|$)))?\s*[–—:-]*\s*")
_SKIP = re.compile(r"^(?:births|deaths|holidays|publications|see also|references|notes|external links|incumbents|further reading|sport|music|arts|film|television|art|demographics|births and deaths)\b", re.I)
_REF = re.compile(r"<ref([^>]*?)/>|<ref([^>]*)>(.*?)</ref>", re.S | re.I)
OUTLETS = {"bbc.co": "BBC News", "theguardian.com": "The Guardian", "sky.com": "Sky News", "telegraph.co": "The Telegraph", "independent.co": "The Independent",
           "ft.com": "Financial Times", "thetimes": "The Times", "itv.com": "ITV News", "politico": "Politico", "reuters.com": "Reuters", "apnews.com": "AP News",
           "cnn.com": "CNN", "nytimes.com": "The New York Times", "washingtonpost.com": "The Washington Post", "npr.org": "NPR", "nbcnews.com": "NBC News",
           "cbsnews.com": "CBS News", "abcnews": "ABC News", "foxnews.com": "Fox News", "thehill.com": "The Hill", "wsj.com": "The Wall Street Journal",
           "gov.uk": "GOV.UK", "parliament.uk": "UK Parliament", "politicshome.com": "PoliticsHome", "axios.com": "Axios", "usatoday.com": "USA Today", "pbs.org": "PBS"}


def tidy(text):
    """Wikitext to plain text."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = _REF.sub("", text)
    text = re.sub(r"\{\{\s*(?:snd|spnd|spaced ndash|ndash|en dash|dash)\s*\}\}", " – ", text, flags=re.I)
    text = re.sub(r"\{\{\s*!\s*\}\}", "|", text)
    text = re.sub(r"\{\{\s*(?:convert|cvt)\s*\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", text, flags=re.I)
    text = re.sub(r"\{\{\s*(?:nowrap|nobr|lang\|\w+|abbr|ship\|\w*)\s*\|([^|}]*)[^}]*\}\}", r"\1", text, flags=re.I)
    for _ in range(3):
        text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:File|Image|Category):[^\[\]]*(?:\[\[[^\[\]]*\]\][^\[\]]*)*\]\]", "", text, flags=re.I)
    text = re.sub(r"\[\[(?:[^\[\]|]*\|)?([^\[\]|]*)\]\]", r"\1", text)
    text = re.sub(r"\[https?://\S+\s+([^\]]+)\]", r"\1", text)
    text = re.sub(r"'{2,5}", "", re.sub(r"<[^>]+>", " ", text))
    text = re.sub(r"\s+", " ", html.unescape(text).replace("\xa0", " ")).strip()
    return re.sub(r"\s+([.,;:])", r"\1", text)


def field(cite, *names):
    for name in names:
        found = re.search(rf"\|\s*{name}\s*=\s*((?:\[\[.*?\]\]|\{{\{{.*?\}}\}}|[^|}}])*)", cite, re.S | re.I)
        if found and found[1].strip():
            return found[1].strip()
    return ""


def report(cite):
    """One citation as a link, or None if it isn't a usable web report."""
    url = re.search(r"\|\s*url\s*=\s*(https?://[^\s|}]+)", cite, re.I) or re.search(r"\[(https?://[^\s\]]+)", cite)
    if not url or re.search(r"twitter\.com|//x\.com|wikipedia\.org|youtube\.com|facebook\.com|instagram", url[1]):
        return None
    title = re.sub(r"\s+[-–—|]\s+(?:BBC News|CBS News|CNN(?: Politics)?|NPR|The Guardian|Sky News|ABC News|NBC News|POLITICO|Politico|Reuters|AP News|GOV\.UK)\s*$", "", tidy(field(cite, "title")))
    outlet = next((name for part, name in OUTLETS.items() if part in url[1]), "") or tidy(field(cite, "work", "website", "newspaper", "publisher", "agency"))
    outlet = re.sub(r"^www\.", "", outlet) or re.sub(r"^www\.", "", url[1].split("/")[2])
    return {"outlet": outlet[:40], "title": title, "url": html.unescape(url[1]), "comment": ""}


def events(wikitext, year):
    """Every dated entry on a year page as {day, text, links}."""
    named = {}
    for m in _REF.finditer(wikitext):
        name = re.search(r'name\s*=\s*"?([^"/>]+?)"?\s*$', (m[2] or "").strip())
        if name and m[3]:
            named[name[1].strip()] = m[3]
    # Put each entry on one line: citations often contain line breaks
    text = re.sub(r"<!--.*?-->", "", wikitext, flags=re.S)
    text = _REF.sub(lambda m: m[0].replace("\n", " "), text)
    result, day, blocked = [], "", False
    for line in text.split("\n"):
        head = re.match(r"^(={2,6})\s*(.*?)\s*=+\s*$", line)
        if head:
            name = tidy(head[2])
            if len(head[1]) == 2:
                blocked = bool(_SKIP.match(name))
            continue
        bullet = re.match(r"^(\*+)\s*(.*)$", line)
        if blocked or not bullet:
            continue
        depth, raw = len(bullet[1]), bullet[2]
        links = []
        for m in _REF.finditer(raw):
            name = re.search(r'name\s*=\s*"?([^"/>]+?)"?\s*$', ((m[1] if m[1] is not None else m[2]) or "").strip())
            found = report(m[3] or (named.get(name[1].strip(), "") if name else ""))
            if found and all(found["url"] != l["url"] for l in links):
                links.append(found)
        plain = tidy(raw)
        date = _DATE.match(plain)
        if date and depth == 1:
            number, month = (date[1], date[2]) if date[1] else (date[4], date[3])
            if 1 <= int(number) <= 31:
                day = f"{year}-{MONTHS.index(month) + 1:02d}-{int(number):02d}"
                plain = plain[date.end():].strip()
        if not day or len(plain) < 30:
            continue
        if depth > 2 and result and result[-1]["day"] == day:
            result[-1]["text"] += " " + plain
            result[-1]["links"] += links
        else:
            result.append({"day": day, "text": plain[0].upper() + plain[1:], "links": links})
    return result
