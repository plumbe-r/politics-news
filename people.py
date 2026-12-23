"""People to know.

OFFICES: jobs whose current holder is looked up on Wikipedia every morning, so names stay right.
  [group, job, Wikipedia page for the job, fallback name, how to use this job in an essay, topic]
  The fallback is only used if the lookup has never worked. It was right on 23 December 2026.
JUSTICES and PAST are written by hand.
"""

OFFICES = [
 ["UK government", "Prime Minister", "Prime Minister of the United Kingdom", "Andy Burnham", "Compare their control over cabinet, party and Parliament with earlier PMs. Ask what their power rests on right now.", "uk-executive"],
 ["UK government", "Chancellor of the Exchequer", "Chancellor of the Exchequer", "John Healey", "The Chancellor can rival or restrain a PM, as Gordon Brown did with Tony Blair. Good for the balance of power in cabinet.", "uk-executive"],
 ["UK government", "Home Secretary", "Home Secretary", "Shabana Mahmood", "Responsible for policing and immigration, where rights and security clash. Good for ministerial responsibility.", "uk-executive"],
 ["UK government", "Foreign Secretary", "Foreign Secretary (United Kingdom)", "Ed Miliband", "Often overshadowed by the PM on big foreign decisions, which supports the presidential argument.", "uk-executive"],
 ["UK government", "Lord Chancellor and Justice Secretary", "Lord Chancellor", "Alex Norris", "Has a legal duty to defend the independence of judges, even against colleagues.", "uk-relations"],
 ["UK Parliament and parties", "Leader of the Opposition", "Leader of the Opposition (United Kingdom)", "Kemi Badenoch", "Leads scrutiny at PMQs. Judge how much the opposition changes policy when the government has a large majority.", "uk-parliament"],
 ["UK Parliament and parties", "Speaker of the House of Commons", "Speaker of the House of Commons (United Kingdom)", "Lindsay Hoyle", "Decides on urgent questions and amendments, so affects how well the Commons can scrutinise.", "uk-parliament"],
 ["UK Parliament and parties", "Liberal Democrat leader", "Leader of the Liberal Democrats (UK)", "Ed Davey", "Use for how smaller parties win influence under First Past the Post.", "uk-parties"],
 ["UK Parliament and parties", "Reform UK leader", "Leader of Reform UK", "Nigel Farage", "Use for the rise of multi-party politics, and for pressure a party can apply with few seats.", "uk-parties"],
 ["UK nations", "First Minister of Scotland", "First Minister of Scotland", "John Swinney", "Use for devolution, minority government and the independence debate.", "uk-constitution"],
 ["UK nations", "First Minister of Wales", "First Minister of Wales", "Rhun ap Iorwerth", "Use for how devolved politics can differ from Westminster.", "uk-constitution"],
 ["UK courts", "President of the UK Supreme Court", "President of the Supreme Court of the United Kingdom", "Lord Reed", "Use for judicial independence. Few people could name them, unlike US justices, which says a lot about how the courts differ.", "uk-relations"],
 ["US executive", "President", "President of the United States", "Donald Trump", "Weigh formal powers against informal ones, and compare each action with what Congress and the courts allowed.", "us-presidency"],
 ["US executive", "Vice President", "Vice President of the United States", "JD Vance", "Breaks ties in the Senate and is next in line. The importance of the role depends on the president.", "us-presidency"],
 ["US executive", "Secretary of State", "United States Secretary of State", "Marco Rubio", "Leads diplomacy, but the president sets foreign policy. Good for the cabinet's limited role.", "us-presidency"],
 ["US executive", "Attorney General", "United States Attorney General", "", "Heads the Justice Department. Raises questions about independence from the president.", "us-presidency"],
 ["US Congress", "Speaker of the House", "Speaker of the United States House of Representatives", "Mike Johnson", "Controls the House agenda. Use for party leadership and divisions in Congress.", "us-congress"],
 ["US courts", "Chief Justice", "Chief Justice of the United States", "John Roberts", "Presides over the Court and assigns majority opinions. Often shown as trying to protect its reputation.", "us-court"],
]

# [name, appointed by, joined, how to use them]
JUSTICES = [
 ["Clarence Thomas", "George H. W. Bush", "1991", "The longest-serving justice now and a strong originalist."],
 ["Samuel Alito", "George W. Bush", "2006", "Wrote the Dobbs opinion that overturned Roe v Wade."],
 ["Sonia Sotomayor", "Barack Obama", "2009", "The first Hispanic justice, known for forceful liberal dissents."],
 ["Elena Kagan", "Barack Obama", "2010", "A liberal justice who had not been a judge before joining."],
 ["Neil Gorsuch", "Donald Trump", "2017", "An originalist who wrote Bostock in 2020, showing justices don't always do what's expected."],
 ["Brett Kavanaugh", "Donald Trump", "2018", "Confirmed 50 to 48 after bitter hearings. Evidence of politicised appointments."],
 ["Amy Coney Barrett", "Donald Trump", "2020", "Confirmed days before an election, unlike Merrick Garland, who was refused a hearing in 2016."],
 ["Ketanji Brown Jackson", "Joe Biden", "2022", "The first Black woman on the Court. Use for representation."],
]

# [group, name, when, summary, key moments, how to use them, topic]
PAST = [
 ["Past UK leaders", "Margaret Thatcher", "PM 1979 to 1990", "Conservative who promoted free markets, privatisation and a strong state.", ["1982: victory in the Falklands", "1984 to 1985: defeats the miners' strike", "1990: poll tax unrest and loss of cabinet support"], "The best example of a dominant PM who still depended on colleagues. Also use for the New Right.", "uk-executive"],
 ["Past UK leaders", "John Major", "PM 1990 to 1997", "Conservative whose small majority and party splits over Europe limited him.", ["1992: Black Wednesday", "1993: Maastricht rebellion", "1997: heavy election defeat"], "Shows how a small majority and lost economic competence weaken a PM.", "uk-executive"],
 ["Past UK leaders", "Tony Blair", "PM 1997 to 2007", "Created New Labour and won three elections.", ["1998: devolution and the Human Rights Act", "2003: Iraq War", "2005: third win with a smaller majority"], "Use for presidential style, constitutional reform and the Third Way.", "uk-executive"],
 ["Past UK leaders", "Gordon Brown", "Chancellor 1997 to 2007, PM 2007 to 2010", "Powerful Chancellor whose time as PM was shaped by the financial crisis.", ["1997: gives the Bank of England control of interest rates", "2008: bank rescue", "2010: loses the election"], "Use for a rival inside cabinet, and for events shaping a leader.", "uk-executive"],
 ["Past UK leaders", "David Cameron", "PM 2010 to 2016", "Led the first coalition since the Second World War.", ["2011: Fixed-term Parliaments Act", "2014: Scottish referendum", "2016: resigns after the EU vote"], "Use for coalition, referendums and One Nation language.", "uk-executive"],
 ["Past UK leaders", "Theresa May", "PM 2016 to 2019", "Tried to deliver Brexit without a majority after 2017.", ["2017: loses her majority", "January 2019: beaten by 230 votes", "2019: resigns"], "The best example of Parliament constraining a PM.", "uk-parliament"],
 ["Past UK leaders", "Boris Johnson", "PM 2019 to 2022", "Won a majority of 80 and completed Brexit.", ["2019: prorogation ruled unlawful", "2020: Covid emergency powers", "2022: resigns after mass resignations"], "Shows both executive dominance and how fast it can end.", "uk-executive"],
 ["Past UK leaders", "Liz Truss", "PM for 49 days in 2022", "Resigned after her economic plans caused market turmoil.", ["September 2022: mini-budget", "October 2022: resigns"], "Governing competency, and limits on a PM from outside Parliament.", "uk-executive"],
 ["Past UK leaders", "Keir Starmer", "PM 2024 to 2026", "Led Labour back to power in 2024 with 411 seats.", ["2024: landslide on about 34% of votes", "2026: resigns and is replaced by Andy Burnham"], "Shows that a huge majority doesn't mean deep support.", "uk-electoral"],
 ["Past US presidents", "Franklin D. Roosevelt", "President 1933 to 1945", "Expanded the federal government with the New Deal.", ["1933: New Deal begins", "1937: tries and fails to add justices to the Court", "1944: wins a fourth term"], "Background for federal and presidential power. Pair it with a recent example.", "us-presidency"],
 ["Past US presidents", "Lyndon B. Johnson", "President 1963 to 1969", "Passed major civil rights laws by persuading Congress.", ["1964: Civil Rights Act", "1965: Voting Rights Act", "1968: doesn't seek another term amid Vietnam"], "The classic example of the power to persuade.", "us-presidency"],
 ["Past US presidents", "Richard Nixon", "President 1969 to 1974", "Resigned over the Watergate scandal.", ["1972: break-in at Watergate", "1974: loses United States v Nixon and resigns"], "Use for the imperial presidency and for checks working.", "us-presidency"],
 ["Past US presidents", "Ronald Reagan", "President 1981 to 1989", "Conservative who cut taxes and raised defence spending.", ["1981: major tax cuts", "1986: Iran-Contra affair becomes public"], "Use for the modern Republican Party and presidential persuasion.", "us-elections"],
 ["Past US presidents", "George W. Bush", "President 2001 to 2009", "Led the response to 9/11 and the Iraq War.", ["2000: wins after Bush v Gore", "2001: Patriot Act", "2003: Iraq War"], "Use for crisis increasing presidential power.", "us-presidency"],
 ["Past US presidents", "Barack Obama", "President 2009 to 2017", "The first Black president, known for healthcare reform.", ["2010: Affordable Care Act", "2012: DACA", "2016: Senate blocks Merrick Garland"], "Use for unified and divided government, and executive action.", "us-presidency"],
 ["Past US presidents", "Joe Biden", "President 2021 to 2025", "Passed large spending laws with very narrow majorities.", ["2021: infrastructure law", "2022: Ketanji Brown Jackson confirmed", "2023: student loan plan struck down"], "Use for how the courts and Congress limit a president.", "us-presidency"],
]
