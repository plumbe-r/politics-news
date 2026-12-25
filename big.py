"""What counts as big news. A story gets in if one of its headlines matches a rule below,
or if at least BIG_OUTLETS outlets are reporting it."""

import re

BIG_OUTLETS = 4

_I = re.IGNORECASE
_LEADERS = (r"(?:prime minister|\bPM\b|president|vice[- ]president|chancellor|home secretary|foreign secretary|health secretary|defence secretary|"
            r"secretary of state|attorney general|speaker|first minister|deputy prime minister|(?:labour|tory|conservative|lib dem|liberal democrat|"
            r"reform(?: uk)?|green|snp|plaid|party) leader|cabinet minister|chief justice|supreme court justice)")
_BODIES = r"(?:\bMPs|\bpeers|commons|\blords|parliament|congress|senate|senators|\bhouse|holyrood|senedd|stormont)"

# (reason shown in the app, patterns)
RULES = [
    ("Change of leader or top job", [
        _LEADERS + r"\b.{0,40}\b(?:resigns?|resigned|quits?|sacked|fired|ousted|steps? down|stepping down|stood down|removed|dies|sworn in|retires?|retiring)\b",
        r"\b(?:resigns?|quits?|sacks?|sacked|fires|ousts?|ousted|steps? down|sworn in|appoints?|appointed|names|named|becomes|elected|confirmed)\b (?:as |by )?(?:the |new |next |uk |us |britain's |acting )*" + _LEADERS,
        r"\b(?:wins?|won) (?:the )?(?:\w+ ){0,2}leadership\b", r"\bcabinet reshuffle\b", r"\breshuffles? (?:the |his |her )?cabinet\b"]),
    ("Election or referendum", [
        r"\b(?:general|snap) election (?:called|announced|results?|date)\b", r"\bcalls? (?:a |an )?(?:snap |early )?(?:general )?election\b",
        r"\bexit polls?\b", r"\b(?:wins?|won|loses?|lost|victory|defeat|landslide|holds?|gains?|takes?) .{0,40}\b(?:by-?election|general election|presidential election|midterms?|referendum)\b",
        r"\b(?:by-?election|general election|presidential election|midterms?|referendum)\b.{0,30}\b(?:results?|wins?|won|victory|defeat|landslide|called)\b",
        r"\b(?:wins?|won|takes?|flips?|loses?|keeps?) (?:back )?control of (?:the )?(?:senate|house|congress)\b"]),
    ("Major court ruling", [
        r"\bsupreme court\b.{0,40}\b(?:rules|ruled|ruling|strikes down|struck down|overturns?|upholds?|blocks|blocked|backs|sides with|rejects|allows|limits|unlawful|unconstitutional)\b",
        r"\b(?:struck down|overturned|blocked|upheld|ruled unlawful|ruled unconstitutional) (?:by|at) (?:the )?(?:\w+ )?supreme court\b"]),
    ("Big vote or new law", [
        _BODIES + r"\b.{0,30}\b(?:votes?|voted) (?:down\b|(?:against|for|to|through)\b.{0,60}\b(?:bill|act|deal|budget|law|reform|amendment|treaty|motion|war|strikes|abolish|ban|impeach|remove|tariffs?)\b)",
        _BODIES + r"\b.{0,20}\b(?:passes|passed|rejects?|rejected|defeats?|defeated|approves?|approved|overrides?)\b.{0,60}\b(?:bill|act|deal|budget|law|reform|amendment|treaty|veto|motion|plans?|resolution)\b",
        r"\b(?:bill|act|legislation)\b.{0,30}\b(?:becomes law|passes|passed|defeated|signed into law|royal assent)\b", r"\broyal assent\b", r"\bsigns? .{0,60}\binto law\b", r"\bvetoe[sd]\b"]),
    ("Changing how the country is run", [
        r"\b(?:abolish|scrap|replace)\w*\b.{0,25}\b(?:house of lords|the lords|electoral college|filibuster|first past the post|human rights act)\b",
        r"\b(?:elected (?:senate|second chamber)|codified constitution|written constitution|independence referendum|constitutional amendment|proportional representation|votes at 16)\b.{0,40}\b(?:announced?|unveil\w*|bill|law|approved|agreed|confirmed)\b",
        r"\b(?:announces?|unveils?|confirms?|publishes)\b.{0,40}\b(?:elected (?:senate|second chamber)|independence referendum|constitutional amendment|lords reform|votes at 16|devolution)\b"]),
    ("National crisis", [
        r"\bgovernment shutdown (?:begins|starts|ends|over)\b", r"\bgovernment shuts down\b", r"\bimpeach(?:ed|es)\b", r"\b(?:votes? to|house votes on) impeach\b",
        r"\bno[- ]confidence (?:vote|motion)\b", r"\b(?:declares?|declared) (?:a )?(?:war|(?:national |state of )?emergency)\b", r"\b(?:government|coalition|executive) collapses?\b",
        r"\binvokes? (?:article|the insurrection act|the 25th amendment)\b"]),
    ("Budget", [r"\b(?:autumn|spring|the|chancellor's) (?:budget|statement)\b.{0,40}\b(?:announces?|raises?|cuts?|unveils?|tax\w*|at a glance|key points)\b",
                r"\b(?:unveils?|delivers?|announces?|presents?)\b.{0,20}\b(?:budget|spring statement|autumn statement|spending review)\b"]),
]
RULES = [(name, [re.compile(p, _I) for p in patterns]) for name, patterns in RULES]

# Guesses, opinions and other countries' news don't count, however dramatic the headline
_MAYBE = re.compile(r"\?|\bmay\b|\b(?i:could|might|would|should|if|will|can|why|how|who is|who are|what|poll(?:s|ster)?|urge[sd]?|calls? for|calls? on|demands?|threatens?|threat|"
                    r"warns?|vows?|set to|expected|poised|bid to|hopes?|wants?|fears?|says?|claims?|considers?|considering|mulls?|years? (?:ago|since|on)|anniversary|"
                    r"former|ex|quiz|analysis|opinion|explained|review:|refuses|won't|will not|denies|rules out)\b")
_ABROAD = re.compile(r"\b(?:French|German|Israeli|Russian|Ukrainian|Chinese|Japanese|Korean|Indian|Canadian|Australian|Spanish|Italian|Polish|Hungarian|Turkish|Iranian|Brazilian|"
                     r"Argentine|Mexican|Irish|Dutch|Belgian|Swedish|Pakistani|Venezuelan|Syrian|Iraqi|Egyptian|Philippine|South African|Nigerian|EU|European|FIFA|UEFA|"
                     r"university|Harvard|Yale|Columbia|Penn|college president|club|company|council leader|mayor)\b(?! referendum)", _I)
_COLUMN = re.compile(r"\|\s*\S+ \S+")


def why_big(titles, outlets):
    """Return the reasons a story is big, or an empty list."""
    reasons = []
    for name, patterns in RULES:
        for title in titles:
            title = title.replace("’", "'").replace("‘", "'")
            if _MAYBE.search(title) or _ABROAD.search(title) or _COLUMN.search(title):
                continue
            if any(p.search(title) for p in patterns):
                reasons.append(name)
                break
    if outlets >= BIG_OUTLETS:
        reasons.append(f"{outlets} outlets covered it")
    return reasons[:2]


# Classic examples (titles from extras.py) that are worth knowing whatever you study
ALWAYS = {
    "UK": ["Scottish independence referendum, 2014", "EU referendum, 2016", "2024 general election", "Scotland Act 1998", "House of Lords Act 1999",
           "Brexit deal defeat, January 2019", "Prorogation case, 2019", "Boris Johnson resigns, 2022", "Liz Truss, 2022"],
    "USA": ["Marbury v Madison, 1803", "Brown v Board of Education, 1954", "United States v Nixon, 1974", "2000 presidential election", "Affordable Care Act, 2010",
            "Citizens United v FEC, 2010", "Trump impeachments, 2019 and 2021", "Dobbs v Jackson, 2022", "Trump v United States, 2024"],
}
