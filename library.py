"""The library: elections, leaders, cases, laws, groups, numbers, quotes, deeper lesson sections and model essays.

All the words live in library/*.txt so they're easy to edit:
  @@ id | name | main topic        starts a collection, with one line of introduction under it
  # Name | short detail | topic    starts an entry (the topic is optional)
  text                             what happened
  > text                           how to use it
"""

import re
from pathlib import Path

from course import LESSONS

HERE = Path(__file__).parent / "library"


def blocks(pattern):
    for path in sorted(HERE.glob(pattern)):
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                yield re.sub(r'"([^"]+)"', r"“\1”", line.strip())


def load():
    shelves = []
    for line in blocks("[0-9]-*.txt"):
        if line.startswith("@@"):
            ident, name, topic = [p.strip() for p in line[2:].split("|")]
            shelves.append({"id": ident, "name": name, "topic": topic, "intro": "", "items": []})
        elif line.startswith("# "):
            parts = [p.strip() for p in line[2:].split("|")]
            shelves[-1]["items"].append({"name": parts[0], "detail": parts[1], "topic": parts[2] if len(parts) > 2 else shelves[-1]["topic"], "text": "", "use": ""})
        elif line.startswith("> "):
            shelves[-1]["items"][-1]["use"] = line[2:]
        elif shelves[-1]["items"]:
            shelves[-1]["items"][-1]["text"] = (shelves[-1]["items"][-1]["text"] + " " + line).strip()
        else:
            shelves[-1]["intro"] = line
    return shelves


def add_deeper():
    """Adds the 'Go deeper' section to each lesson. They're listed in the same order as the lessons."""
    topic, n = None, -1
    for line in blocks("deeper-*.txt"):
        if line.startswith("@@"):
            topic, n = line[2:].strip(), -1
        elif line.startswith("# "):
            n += 1
            LESSONS[topic][n]["deep"] = [line[2:], ""]
        else:
            LESSONS[topic][n]["deep"][1] += line


def essays():
    result = []
    for line in blocks("essays.txt"):
        if line.startswith("@@"):
            title, question, topic, number = [p.strip() for p in line[2:].split("|")]
            result.append({"title": title, "question": question, "plan": [topic, int(number)], "parts": []})
        elif line.startswith("# "):
            result[-1]["parts"].append([line[2:], "", ""])
        elif line.startswith("> "):
            result[-1]["parts"][-1][2] = line[2:]
        else:
            result[-1]["parts"][-1][1] += line
    return result


SHELVES = load()
ESSAYS = essays()
add_deeper()


def comparisons():
    return [[p.strip() for p in line[2:].split("|")] for line in blocks("compare.txt")]


def results():
    """Election results for the charts: {"UK": [[year, turnout, seats, [[party, votes %, seats], ...]], ...], "US": ...}"""
    found = {"UK": [], "US": []}
    for line in blocks("results.txt"):
        if not line.startswith("#"):
            when, turnout, seats, parties = [p.strip() for p in line.split("|")]
            country, year = when.split(" ", 1)
            found[country].append([year, None if turnout == "-" else float(turnout), int(seats),
                                   [[name, float(votes), int(won)] for name, votes, won in (p.split() for p in parties.split(";"))]])
    return found


def angles():
    """Political background for news stories: [region, pattern, heading, topic, lesson index, paragraphs]."""
    found = []
    for line in blocks("angles.txt"):
        if line.startswith("@@"):
            region, rest = line[2:].split("|", 1)
            pattern, name, topic, number = [p.strip() for p in rest.rsplit("|", 3)]
            assert int(number) <= len(LESSONS[topic]), name
            found.append([region.strip(), re.compile(pattern.strip(), re.I), name, topic, int(number) - 1, []])
        elif not line.startswith("#"):
            found[-1][5].append(line)
    return found


def concepts():
    """What a story affects. Returns {id: {name, topic, lesson, means, ask, uk: [[pattern, why]], us: ..., "uk*": {topic: why}}}."""
    found, now = {}, None
    for line in blocks("concepts.txt"):
        if line.startswith("@@"):
            ident, name, topic, number = [p.strip() for p in line[2:].split("|")]
            LESSONS[topic][int(number) - 1]                 # stops the build if the lesson doesn't exist
            now = found[ident] = {"name": name, "topic": topic, "lesson": int(number) - 1, "means": "", "ask": "", "uk": [], "us": [], "uk*": {}, "us*": {}}
        elif line.startswith("#"):
            continue
        elif line.startswith("= "):
            now["means"] = line[2:]
        elif line.startswith("? "):
            now["ask"] = line[2:]
        else:
            side, rest = line.split(":", 1)
            look, why = [p.strip() for p in rest.split("=>")]
            if side.endswith("*"):
                now[side][look] = why
            else:
                weak = look.startswith("~")
                now[side].append([re.compile(r"(?:" + look.lstrip("~ ") + ")", re.I), why, weak])
    return found


def true_false():
    rows = [[p.strip() for p in line.split(" | ")] for line in blocks("truefalse.txt") if not line.startswith("#")]
    return [[answer == "T", claim, why, topic] for answer, claim, why, topic in rows]


def paragraphs():
    found = []
    for line in blocks("paragraphs.txt"):
        if line.startswith("@@"):
            question, topic = [p.strip() for p in line[2:].split("|")]
            found.append({"question": question, "topic": topic})
        elif not line.startswith("#"):
            name, text = line.split(": ", 1)
            found[-1][name] = [p.strip() for p in text.split(";")] if name == "problems" else text
    return found


def extra_cards(topic):
    """Flashcards made from the library: [question, answer, how to use it, kind]."""
    cards = []
    for shelf in SHELVES:
        kind = shelf["id"].split("-")[0]
        for item in shelf["items"]:
            if item["topic"] != topic:
                continue
            if kind in ("cases", "laws"):
                cards.append([item["name"], item["text"], item["use"], kind[:-1]])
            elif kind == "stats":
                cards.append([item["detail"], item["name"], "Say where it comes from and what it proves.", "number"])
            elif kind == "quotes":
                cards.append([item["name"], item["detail"], item["text"], "quote"])
    return cards
