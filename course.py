"""The full course: reads the lessons in course/*.txt and picks the best one for each news story.

File format:  @@ topic id
              # Title | E spec point | A spec point
              paragraphs, with **bold** for key words
              > advice for the exam
              ? question :: answer
"""

import math
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent


def load():
    lessons, topic = {}, None
    for path in sorted((HERE / "course").glob("*.txt")):
        for block in re.split(r"\n\s*\n|\n(?=[>?#@])", path.read_text(encoding="utf-8")):
            block = block.strip()
            if not block:
                continue
            if block.startswith("@@"):
                topic = lessons.setdefault(block[2:].strip(), [])
            elif block.startswith("# "):
                title, edexcel, aqa = [p.strip() for p in block[2:].split("|")]
                topic.append({"title": title, "edexcel": re.sub(r"^E ", "", edexcel), "aqa": re.sub(r"^A ", "", aqa), "text": [], "tip": "", "check": []})
            elif block.startswith("> "):
                topic[-1]["tip"] = block[2:]
            elif block.startswith("? "):
                topic[-1]["check"].append([p.strip() for p in block[2:].split("::")])
            else:
                topic[-1]["text"].append(re.sub(r"\s+", " ", block))
    return lessons


def questions():
    result, topic = {}, None
    for line in (HERE / "questions.txt").read_text(encoding="utf-8").splitlines():
        if line.startswith("@@"):
            topic = result.setdefault(line[2:].strip(), [])
        elif line.strip():
            topic.append([p.strip() for p in line.split(" | ")])
    return result


LESSONS = load()
QUESTIONS = questions()


class Matcher:
    """Finds the lesson, and the three neighbouring paragraphs in it, closest to a piece of news."""

    def __init__(self, words):
        self.words = words
        self.docs = [(t, i, Counter(words(l["title"]) * 3 + words(" ".join(l["text"])))) for t, ls in LESSONS.items() for i, l in enumerate(ls)]
        spread = Counter(w for *_, d in self.docs for w in d)
        self.idf = {w: math.log(1 + len(self.docs) / n) for w, n in spread.items()}
        self.vectors = [(t, i, self.vector(d)) for t, i, d in self.docs]

    def vector(self, counts):
        v = {w: (1 + math.log(n)) * self.idf[w] for w, n in counts.items() if w in self.idf}
        size = math.sqrt(sum(x * x for x in v.values())) or 1
        return {w: x / size for w, x in v.items()}

    def pick(self, title, text, topics):
        story = self.vector(Counter(self.words(title) * 2 + self.words(text)))
        best, score = None, 0.0
        for topic in topics:
            for t, i, v in self.vectors:
                if t == topic:
                    s = sum(x * v.get(w, 0) for w, x in story.items())
                    if s > score:
                        best, score = (t, i), s
        if not best:
            return [topics[0], 0, 0] if topics and topics[0] in LESSONS else None
        paragraphs = LESSONS[best[0]][best[1]]["text"]
        hits = [sum(story.get(w, 0) * self.idf.get(w, 0) for w in set(self.words(p))) for p in paragraphs]
        start = max(range(max(1, len(hits) - 2)), key=lambda n: sum(hits[n:n + 3]))
        return [best[0], best[1], start]
