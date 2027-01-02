"use strict";
const {today, sections, topics, exam, mistakes, icons, models, exemplars, predict, links, spot, people, marks, official, sources, timelines, always, years, questions, course, shelves, videoCount, concepts} = window.DATA;
const byId = Object.fromEntries(topics.map(t => [t.id, t]));
const $ = id => document.getElementById(id);
const main = $("main");
// Lets a view add lists and optional parts straight to the page
main.append = (...kids) => Element.prototype.append.apply(main, kids.flat(3).filter(k => k != null && k !== false && k !== ""));
const ICON = {"uk-democracy": "megaphone", "uk-parties": "flag", "uk-electoral": "vote", "uk-voting": "chart-column",
  "uk-constitution": "scroll-text", "uk-parliament": "landmark", "uk-executive": "door-closed", "uk-relations": "scale",
  "us-constitution": "scroll-text", "us-congress": "building-2", "us-presidency": "star", "us-court": "gavel", "us-elections": "vote",
  "comparative": "git-compare", "idea-liberalism": "lightbulb", "idea-conservatism": "crown", "idea-socialism": "users",
  "idea-feminism": "venus", "idea-nationalism": "globe", "idea-ecologism": "leaf", "idea-multiculturalism": "shapes", "idea-anarchism": "hand-fist"};

/* ---------------------------------------------------------- building blocks */
// Page content goes through el(), which only ever sets text, so feed content can't run as code.
function el(tag, props, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...kids.flat(Infinity).filter(k => k != null && k !== false && k !== ""));
  return node;
}
function icon(name, cls) {           // drawings come from our own icons folder, never from a feed
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "i " + (cls || "")); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = icons[name] || icons.newspaper;
  return svg;
}
const out = (url, ...kids) => el("a", {href: /^https?:\/\//.test(url) ? url : "#", target: "_blank", rel: "noopener noreferrer"}, kids);
const button = (cls, click, ...kids) => el("button", {type: "button", class: cls, onclick: click}, kids);
const niceDate = d => new Date(d + "T12:00:00").toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
const plural = (n, word) => n + " " + (n === 1 ? word : /[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s");
const key = s => s.links[0].url;
const storyHash = s => "#story/" + s.day + "/" + encodeURIComponent(key(s));
const topicOf = s => byId[s.topics[0]] || byId[s.ideas[0]];
const tone = s => { const t = topicOf(s); return "s-" + (t ? t.section : "none"); };
const picture = s => { const t = topicOf(s); return t ? ICON[t.id] : "newspaper"; };
const label = term => term.replace(/ \((congressional|elections|liberal|doctrine of|Congress|Supreme Court)\)$/, "");
const tokens = text => text.trim().toLowerCase().split(/\s+/).filter(Boolean);
function shuffle(list) {
  list = list.slice();
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
let toastTimer;
function toast(text) {
  const t = $("toast"); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2300);
}
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast("Your browser blocked copying"); }
}

/* ------------------------------------------------------------ saved things */
let warned = false;
const load = (name, empty) => { try { return JSON.parse(localStorage.getItem(name)) ?? empty; } catch { return empty; } };
function store(name, value) {
  try { localStorage.setItem(name, JSON.stringify(value)); }
  catch { if (!warned) toast("This browser isn't letting the page save"); warned = true; }
}
const tidy = list => Array.isArray(list) ? list.filter(f => f && typeof f.name === "string" && f.items && typeof f.items === "object")
  .map(f => ({name: f.name.slice(0, 60), items: Object.fromEntries(Object.entries(f.items).filter(([, s]) =>
    s && typeof s.title === "string" && typeof s.day === "string" && Array.isArray(s.links) && s.links[0] &&
    Array.isArray(s.topics) && Array.isArray(s.ideas)))})) : null;
let folders = tidy(load("folders", null)) || [{name: "Elections", items: {}}];
let notes = load("notes", {}), boxes = load("cards", {}), essays = load("essays", {}), read = load("read", []);
let stats = load("stats", {}), hidden = load("hidden", []), bigPicks = load("big", {}), lessonsDone = load("lessons", []);     // answers per topic; stories removed from timelines
const factText = f => Array.isArray(f) ? f[0] : f, factFrom = f => Array.isArray(f) ? f[1] : [];
const saveFolders = () => store("folders", folders);

let bank = null, bankFailed = false;
const days = {};
async function getBank() {
  if (bank) return bank;
  try { const r = await fetch("bank.json"); if (!r.ok) throw 0; bank = await r.json(); bankFailed = false; }
  catch { bankFailed = true; return today.stories; }
  return bank;
}
async function getDay(day) {
  if (day === today.day) return today.stories;
  if (days[day]) return days[day];
  try { const r = await fetch("days/" + day + ".json"); if (!r.ok) throw 0; return days[day] = await r.json(); } catch { return []; }
}

const saved = {};     // files that are only needed on some pages, fetched once
async function getFile(name, empty) {
  if (saved[name]) return saved[name];
  try { const r = await fetch(name); if (!r.ok) throw 0; return saved[name] = await r.json(); } catch { return empty; }
}
const getLessons = () => getFile("course.json", null);
const getYear = year => getFile("archive/" + year + ".json", []);
// The app's own stories plus the archive for the chosen years, newest first
async function withArchive(wanted) {
  const list = await getBank(), old = (await Promise.all(wanted.map(getYear))).flat(), seen = new Set(list.map(key));
  return list.concat(old.filter(s => !seen.has(key(s)))).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0);
}
// Lesson text with **bold** and *italic* marks
const rich = text => text.split(/(\*{1,3}[^*]+\*{1,3})/g).filter(Boolean).map(p => { const m = p.match(/^(\*{1,3})([^*]+)\*{1,3}$/); return m ? el(m[1].length === 1 ? "i" : "b", {}, m[2]) : p; });

/* --------------------------------------------------------------- folders */
const findFolder = name => folders.find(f => f.name.toLowerCase() === name.trim().toLowerCase());
const isSaved = s => folders.some(f => f.items[key(s)]);
function addFolder(name) {
  name = name.trim().slice(0, 60);
  if (!name) return null;
  if (findFolder(name)) { toast("You already have a folder called " + name); return null; }
  const f = {name, items: {}}; folders.push(f); saveFolders(); return f;
}
function folderForm(done) {
  const input = el("input", {type: "text", maxlength: "60", placeholder: "New folder name", "aria-label": "New folder name"});
  return el("form", {class: "tools", style: "margin:14px 0", onsubmit: e => {
    e.preventDefault(); const f = addFolder(input.value); if (f) { input.value = ""; done(f); } }}, input, el("button", {class: "btn alt"}, "Create"));
}
function chooseFolders(s, after) {
  const box = el("dialog", {"aria-label": "Save to folder"}), list = el("div");
  const draw = () => list.replaceChildren(...folders.map(f => {
    const tick = el("input", {type: "checkbox", onchange: () => { if (tick.checked) f.items[key(s)] = s; else delete f.items[key(s)]; saveFolders(); }});
    tick.checked = !!f.items[key(s)];
    return el("label", {class: "tick"}, tick, f.name);
  }));
  draw();
  box.append(el("h3", {}, "Save to folder"), el("p", {class: "small soft", style: "margin:4px 0 8px"}, s.title), list,
    folderForm(f => { f.items[key(s)] = s; saveFolders(); draw(); }),
    el("button", {type: "button", class: "btn", style: "width:100%", onclick: () => box.close()}, "Done"));
  box.addEventListener("click", e => { if (e.target === box) box.close(); });
  box.addEventListener("close", () => { box.remove(); after(); });
  document.body.append(box); box.showModal();
}
function noteText(s) {
  const lines = [s.title + " (" + niceDate(s.day) + ")", s.summary, ...(s.facts || []).map(f => "- " + factText(f) + (factFrom(f).length ? " (" + factFrom(f).join(", ") + ")" : ""))];
  if (s.topics.length) lines.push("Topics: " + s.topics.concat(s.ideas).filter(t => byId[t]).map(t => byId[t].name).join(", "));
  if (s.affects?.length) lines.push("Links to: " + s.affects.map(x => concepts[x[0]]?.[0]).filter(Boolean).join(", "));
  if (notes[key(s)]) lines.push("My note: " + notes[key(s)]);
  lines.push("Source: " + s.links[0].outlet + ", " + key(s));
  return lines.join("\n");
}
function noteBox(s) {
  const area = el("textarea", {rows: "3", placeholder: "How could I use this in an essay?", "aria-label": "My note on " + s.title,
    oninput: () => { if (area.value.trim()) notes[key(s)] = area.value; else delete notes[key(s)]; store("notes", notes); }});
  area.value = notes[key(s)] || "";
  return area;
}

/* ----------------------------------------------------------- story pieces */
const chips = ids => el("ul", {class: "chips", "aria-label": "A-level topics"}, ids.filter(i => byId[i]).map(i =>
  el("li", {class: "s-" + byId[i].section}, el("a", {href: "#topic/" + i}, icon(ICON[i]), byId[i].name))));
const isBig = s => key(s) in bigPicks ? !!bigPicks[key(s)] : !!s.big?.length;     // your own choice beats the rules
const bigWhy = s => s.big?.length ? s.big.join(" · ") : "Added by you";
function tile(s, showDate, why) {
  const t = topicOf(s);
  const star = button("star", () => chooseFolders(s, () => {
    star.setAttribute("aria-pressed", String(isSaved(s)));
    if (view()[0] === "folder") render();
  }), icon("bookmark"));
  star.setAttribute("aria-label", "Save to folder: " + s.title); star.setAttribute("aria-pressed", String(isSaved(s)));
  return el("article", {class: "tile " + tone(s) + (read.includes(key(s)) ? " read" : "")},
    el("div", {class: "pic"}, icon(picture(s))),
    el("h3", {}, el("a", {href: storyHash(s)}, s.title)),
    why && el("p", {class: "reason"}, icon("flame"), bigWhy(s)),
    el("p", {class: "sum"}, s.summary),
    conceptChips(s, 3),
    el("div", {class: "foot"}, el("span", {}, s.when === "evening" && s.day === today.day && today.stories.some(x => x.when === "morning") && el("b", {class: "flag new"}, "New this evening · "), !why && isBig(s) && el("b", {class: "flag"}, "Big news · "), el("b", {}, t ? t.name : "In the news"), " · " +
      (showDate ? niceDate(s.day) : s.links.length > 1 ? plural(s.links.length, "outlet") : s.links[0].outlet + " only")), star));
}
// Marks numbers, money, dates and percentages like a highlighter pen
function highlight(text) {
  return text.split(/((?:[£$€]\s?)?\d[\d,.]*\d?(?:\s?(?:%|per cent|percent|million|billion|trillion|bn|m|k)\b)?%?)/g)
    .map((part, i) => i % 2 && part ? el("mark", {}, part) : part);
}
const checkLevel = c => c.outlets >= 3 ? "Reported by " + c.outlets + " outlets" : c.outlets === 2 ? "Reported by 2 outlets" : "One outlet so far";
function checkBox(s) {
  const c = s.check;
  if (!c) return null;
  const ai = s.detail?.length || s.facts?.length;
  return el("div", {class: "box check"}, el("h2", {}, icon(c.flags.length ? "shield-alert" : "shield-check"), checkLevel(c)),
    c.flags.length ? el("ul", {class: "flags"}, c.flags.map(f => el("li", {}, f))) : el("p", {class: "small"}, "Several outlets agree on the main story, and nothing stood out as needing extra care."),
    c.related.map(r => el("p", {class: "small"}, el("b", {}, r.outlet + (r.ruling ? " (" + r.ruling + ")" : "") + ": "), out(r.url, r.title))),
    ai && el("p", {class: "small soft"}, "This write-up passed four checks: names and numbers match the sources, nothing is copied, and two more AI readings looked for errors." +
      (c.dropped ? " " + plural(c.dropped, "line") + " failed and " + (c.dropped === 1 ? "was" : "were") + " removed." : "")),
    el("p", {class: "small"}, el("a", {href: "#checks"}, "How to spot false news")));
}
const checkCard = c => el("div", {class: "box s-" + (c.region === "us" ? "usa" : "uk-politics")}, el("p", {class: "small soft"}, c.outlet + " · " + niceDate(c.day), c.ruling && el("span", {class: "tag", style: "margin-left:8px"}, "Rated " + c.ruling)),
  el("h3", {}, out(c.url, c.title)), c.blurb && el("p", {class: "soft"}, c.blurb));
const question = (t, d) => t.section === "ideas" ? "To what extent do you agree that “" + d + "”?" : "Evaluate the view that “" + d + "”";
const questionAQA = d => "“" + d + "” Analyse and evaluate this statement.";
const planLink = (t, i) => "#write/" + t.id + "/" + i;

function clashes(t, i) {
  const [rows, verdict] = t.plans[i], [open, extra, top] = t.deep[i];
  return [el("div", {class: "step"}, el("h4", {}, "Opening you could adapt"), el("p", {}, open)), rows.map(([theme, yes, no]) => el("div", {class: "clash"}, el("h4", {}, theme),
    el("p", {}, el("b", {}, "For the statement"), yes), el("p", {}, el("b", {}, "Against it"), no))),
    el("div", {class: "step"}, el("h4", {}, "More evidence"), el("p", {}, extra)),
    el("p", {class: "verdict"}, el("b", {}, "A judgement you could argue: "), verdict),
    el("div", {class: "step"}, el("h4", {}, "To reach the top level"), el("p", {}, top))];
}

// Takes turns between sources, so one doesn't fill the list
function pickMixed(list, n) {
  const groups = Object.values(list.reduce((a, x) => ((a[x.outlet] = a[x.outlet] || []).push(x), a), {})), result = [];
  for (let i = 0; result.length < Math.min(n, list.length); i++) for (const g of groups) if (g[i] && result.length < n) result.push(g[i]);
  return result;
}

/* ---------------------------------------------------------------- today */
let region = "all", period = "today";
const PERIODS = [["today", "Today", 0], ["week", "This week", 7], ["month", "This month", 30], ["all", "All time", 1e6]];
const segment = (label, items, value, change) => el("div", {class: "seg", role: "group", "aria-label": label}, items.map(([id, name]) => {
  const b = button("", () => change(id), name); b.setAttribute("aria-pressed", String(id === value)); return b; }));
const inPeriod = (s, id) => daysTo(s.day) > -PERIODS.find(p => p[0] === id)[2];     // "week" is today and the six days before

// Stories under a heading for each day, newest first
function byDay(list, limit) {
  const box = el("div");
  const draw = () => {
    const groups = {};
    for (const s of list.slice(0, limit)) (groups[s.day] = groups[s.day] || []).push(s);
    box.replaceChildren(...Object.entries(groups).map(([d, items]) => {
      const ago = -daysTo(d);
      return el("section", {class: "region"}, el("h2", {}, ago === 0 ? "Today" : ago === 1 ? "Yesterday" : new Date(d + "T12:00:00").toLocaleDateString("en-GB", {weekday: "long", day: "numeric", month: "long", year: ago > 300 ? "numeric" : undefined})),
        el("div", {class: "grid two"}, items.map(s => tile(s, false))));
    }), ...(list.length > limit ? [button("btn alt", () => { limit += 40; draw(); }, "Show more")] : []));
  };
  draw(); return box;
}
async function viewToday(live) {
  const done = today.stories.filter(s => read.includes(key(s))).length, next = nextExam();
  const top = el("div", {class: "bar"}, el("div", {class: "row"},
      segment("Choose a time period", PERIODS, period, id => { period = id; render(); }),
      segment("Choose a country", [["all", "All"], ["uk", "UK"], ["us", "USA"]], region, id => { region = id; render(); })),
    el("p", {class: "small soft"}, done + " of " + today.stories.length + " read today" + (next ? " · " + plural(next.days, "day") + " to " + next.name : "")));
  if (period !== "today") {
    const past = (await getBank()).filter(s => (region === "all" || s.region === region) && inPeriod(s, period)).reverse(); if (!live()) return;
    const first = past.length ? past[past.length - 1].day : today.day;
    return main.append(top, el("p", {class: "lede"}, bankFailed ? "Older stories couldn't be loaded, so this is just today's." : plural(past.length, "story") + " since " + niceDate(first) + "."), byDay(past, 40));
  }
  main.append(top);
  const list = today.stories.filter(s => region === "all" || s.region === region);
  const lead = list[0];
  if (lead) main.append(el("a", {class: "lead " + tone(lead), href: storyHash(lead)}, icon(picture(lead), "art"),
    el("p", {class: "kick"}, icon(picture(lead)), (topicOf(lead) || {name: "Top story"}).name),
    el("h1", {}, lead.title), el("p", {}, lead.summary), lead.affects?.length > 0 && el("p", {class: "small leadlinks"}, el("b", {}, "Links to: "), lead.affects.map(x => concepts[x[0]]?.[0]).filter(Boolean).join(", ")), el("span", {class: "go"}, "Read the full breakdown", icon("arrow-right"))));
  const huge = list.filter(isBig).length;
  if (huge) main.append(el("p", {class: "bignote"}, icon("flame"), el("a", {href: "#big"}, plural(huge, "story") + " in Big news today")));
  for (const [id, name] of [["uk", "UK"], ["us", "USA"]]) {
    if (region !== "all" && region !== id) continue;
    const rest = list.filter(s => s.region === id && s !== lead);
    main.append(el("section", {class: "region"}, el("h2", {}, name),
      rest.length ? el("div", {class: "grid two"}, rest.map(s => tile(s)))
        : el("p", {class: "soft"}, lead && lead.region === id ? "Just the one big story today." : "No stories could be loaded for this section today.")));
  }
  const strip = conceptStrip(list); if (strip) main.append(strip);
  const bit = region === "all" && await todaysBit(); if (!live()) return;
  if (bit) main.append(bit);
  const checked = (today.checks || []).filter(x => region === "all" || x.region === region);
  if (checked.length) main.append(el("section", {class: "region"}, el("h2", {}, "Fact checks"),
    el("p", {class: "lede"}, "Claims going round, tested by professional fact checkers."),
    el("div", {class: "grid two"}, pickMixed(checked, 4).map(checkCard)), el("p", {style: "margin-top:14px"}, el("a", {href: "#checks"}, "All fact checks, and how to spot false news"))));
  const deep = today.explainers.filter(x => region === "all" || x.region === region);
  if (deep.length) main.append(el("section", {class: "region"}, el("h2", {}, "Go deeper"),
    el("p", {class: "lede"}, "Longer reads by academics and experts. Good for the depth and recent evidence top answers need."),
    el("div", {class: "grid two"}, deep.map(x => el("div", {class: "box"}, el("h3", {}, out(x.url, x.title)),
      x.blurb && el("p", {class: "soft"}, x.blurb), el("p", {class: "small soft"}, x.outlet))))));
}

/* ---------------------------------------------------------------- story */
// The essay question sharing most words with a story. A pointer to think about, not a judgement
const stems = text => new Set((text.toLowerCase().match(/[a-z]{5,}/g) || []).map(w => w.slice(0, 7)));
function bestDebate(s, t, text) {
  const said = stems(text || s.title + " " + s.summary), count = x => [...stems(x)].filter(w => said.has(w)).length;
  const scores = t.debates.map((d, i) => count(d) * 3 + count(t.plans[i][0].flat().join(" ")));
  return scores.indexOf(Math.max(...scores));
}
async function viewStory(live, day, id) {
  let url = ""; try { url = decodeURIComponent(id || ""); } catch {}
  let s = day === today.day || (await getBank()).some(x => x.day === day) ? (await getDay(day)).find(x => key(x) === url) : null;
  if (!s && years.includes(+String(day).slice(0, 4))) s = (await getYear(day.slice(0, 4))).find(x => key(x) === url);
  if (!s) for (const f of folders) s = s || f.items[url];
  const lessons = s && s.lesson ? await getLessons() : null, conceptText = s?.affects?.length ? (await getLibrary()).concepts : null;
  if (!live()) return;
  const back = button("back", () => cameFrom ? history.back() : (location.hash = "#today"), icon("chevron-left"), "Back");
  if (!s) return main.append(back, el("h2", {}, "This story couldn't be loaded"), el("p", {class: "lede"}, "Check your internet connection and try again."));
  if (!read.includes(url)) { read.push(url); read = read.slice(-600); store("read", read); }

  const text = [s.title, s.summary, ...(s.detail || []), ...(s.facts || []).map(factText)].join(" ").toLowerCase();
  const reports = s.links.filter(l => !l.comment);
  const save = button("btn", () => chooseFolders(s, () => label2()), icon("bookmark"), el("span", {}));
  const label2 = () => save.lastChild.textContent = isSaved(s) ? "Saved" : "Save";
  label2();
  const bigText = () => isBig(s) ? "Remove from Big news" : "Add to Big news";
  const mark = button("btn alt", () => {
    const now = !isBig(s);
    if (now === !!s.big?.length) delete bigPicks[key(s)]; else bigPicks[key(s)] = now ? 1 : 0;
    store("big", bigPicks); mark.lastChild.textContent = bigText(); toast(now ? "Added to Big news" : "Removed from Big news");
  }, icon("flame"), el("span", {}, bigText()));
  const listen = listenButton(s.title, () => [[s.title, null], ...[...left.querySelectorAll(".body, .affect")].flatMap(x => readable(x, "h2, h3, p:not(.small)"))]);

  const top = el("div", {class: "top"}, el("h1", {}, s.title),
    el("p", {class: "small soft"}, niceDate(s.day) + " · " + reports.map(l => l.outlet).join(", ")),
    chips(s.topics.concat(s.ideas)),
    s.big?.length > 0 && el("p", {class: "reason"}, icon("flame"), "Big news: " + bigWhy(s)),
    el("div", {class: "row"}, save, mark, listen, button("btn alt", () => copy(noteText(s), "Copied as a revision note"), icon("copy"), "Copy as note")));

  const left = el("div"), side = el("aside");
  const written = s.detail && s.detail.length, from = reports.slice(0, 4).map(l => l.outlet).join(", ");
  const body = [s.summary, ...(s.detail || [])];
  left.append(el("section", {class: "sec body", id: "what"}, el("h2", {}, "What happened"), body.map(p => el("p", {}, p)),
    el("p", {class: "small soft"}, s.past ? ["Description from ", out(s.past, "Wikipedia"), " (CC BY-SA), which cites the reports below."]
      : written || s.ai ? "Written by AI from " + from + ". Check the article before you quote it." : "This is the preview " + s.links[0].outlet + " shares. Read the article for the full report."),
    el("p", {style: "margin-top:16px"}, el("a", {class: "btn alt", href: key(s), target: "_blank", rel: "noopener noreferrer"}, "Read it on " + s.links[0].outlet, icon("arrow-right")))));
  const linked = affectsBox(s, conceptText); if (linked) left.append(linked);
  if (s.facts?.length) left.append(el("section", {class: "sec"}, el("h2", {}, "Key facts"),
    el("ul", {class: "facts"}, s.facts.map(f => el("li", {}, icon("check"), el("span", {}, highlight(factText(f)), factFrom(f).length > 0 && el("span", {class: "from"}, factFrom(f).join(", "))))))));
  if (s.background?.length) left.append(el("section", {class: "sec"}, el("h2", {}, "Who and what"),
    el("div", {class: "who"}, s.background.map(b => el("div", {class: "box"}, el("h3", {}, out(b.url, b.name)), el("p", {}, b.text)))),
    el("p", {class: "small soft", style: "margin-top:8px"}, "From Wikipedia (CC BY-SA).")));
  if (s.context) { const ours = s.context.url.startsWith("#"); left.append(el("section", {class: "sec body"}, el("h2", {}, "The background: " + s.context.name), s.context.text.map(p => el("p", {}, ours ? rich(p) : p)),
    el("p", {class: "small soft"}, ours ? el("a", {href: s.context.url}, "Read the full lesson") : ["From ", out(s.context.url, "Wikipedia"), " (CC BY-SA). Matched automatically."]))); }
  const lesson = lessons && lessons[s.lesson[0]]?.[s.lesson[1]];
  if (lesson) left.append(el("section", {class: "sec body"}, el("h2", {}, "The politics behind it"), lesson.text.slice(s.lesson[2], s.lesson[2] + 3).map(p => el("p", {}, rich(p))),
    el("p", {style: "margin-top:16px"}, el("a", {class: "btn alt", href: "#lesson/" + s.lesson[0] + "/" + s.lesson[1]}, icon("graduation-cap"), "Full lesson: " + lesson.title))));
  const mainTopic = topicOf(s);
  if (mainTopic) { const n = bestDebate(s, mainTopic, text); left.append(el("section", {class: "sec"}, el("h2", {}, "Both sides of the argument"), el("p", {class: "lede"}, "“" + mainTopic.debates[n] + "”"), clashes(mainTopic, n))); }
  if (s.before?.length) left.append(el("section", {class: "sec"}, el("h2", {}, "What came before"), line(s.before.map(b => ({when: niceDate(b.day), title: b.title, href: "#story/" + b.day + "/" + encodeURIComponent(b.url), text: b.outlet})))));
  if (s.links.length > 1) left.append(el("section", {class: "sec"}, el("h2", {}, s.past ? "Original reports" : "How each outlet put it"),
    el("ul", {class: "list"}, s.links.map(l => el("li", {}, el("b", {}, l.outlet + (l.comment ? " (" + l.comment + ")" : "")), out(l.url, l.title))))));
  left.append(el("section", {class: "sec"}, el("h2", {}, "My note"), noteBox(s)));

  const box = checkBox(s); if (box) side.append(box);
  // Exam help: the essay question that shares most words with the story, to think about
  const t = topicOf(s);
  if (t) {
    const et = t, n = bestDebate(s, t, text);
    side.append(el("div", {class: "box s-" + et.section}, el("h2", {}, "Use it in an essay"), el("p", {class: "q"}, "“" + et.debates[n] + "”"),
      el("p", {}, "Your turn: does this story support that, go against it, or neither?"),
      el("div", {class: "row"}, el("a", {class: "btn alt", href: "#topic/" + et.id + "/" + n}, "See the essay plan"))));
    const all = s.topics.concat(s.ideas).filter(i => byId[i]).flatMap(i => Object.entries(byId[i].terms));
    const hit = all.filter(([a]) => text.includes(label(a).toLowerCase()));
    const terms = [...hit, ...all.filter(x => !hit.includes(x)).slice(n, n + 3)].slice(0, 4);
    if (terms.length) side.append(el("div", {class: "box"}, el("h2", {}, "Terms to use"), terms.map(([a, b]) => el("div", {class: "eg"}, el("b", {}, label(a)), el("p", {class: "small"}, b)))));
    if (t.examples.length) side.append(el("div", {class: "box"}, el("h2", {}, "Pair it with a classic example"),
      [0, 1].map(k => t.examples[(n + k) % t.examples.length]).map(([a, b, url]) => el("div", {class: "eg"}, el("b", {}, url ? out(url, a) : a), el("p", {class: "small"}, b)))));
  }
  const thread = threadsNow().find(x => x.items.some(i => i.url === url));
  if (thread) left.append(el("section", {class: "sec"}, el("h2", {}, "The story so far"), line(thread.items.map(i => ({when: niceDate(i.day), title: i.title, href: i.url === url ? null : "#story/" + i.day + "/" + encodeURIComponent(i.url), text: i.outlet})).reverse())));
  main.append(back, el("article", {class: "story " + tone(s)}, top, left, side));
  storyMap(top, left);

  const all = today.stories, at = all.findIndex(x => key(x) === url);
  if (at >= 0) main.append(el("div", {class: "pager"}, at > 0 ? el("a", {href: storyHash(all[at - 1])}, "Previous story") : el("span"),
    at + 1 < all.length && el("a", {href: storyHash(all[at + 1])}, "Next story")));
  const related = (await getBank()).filter(x => key(x) !== url && t && x.topics.includes(t.id)).slice(-4).reverse();
  if (live() && related.length) main.append(el("section", {class: "sec"}, el("h2", {}, "More on " + t.name), el("div", {class: "grid two"}, related.map(x => tile(x, true)))));
}

const panel = (href, pic, name, text) => el("a", {class: "panel", href}, icon(pic), el("h3", {}, name), el("p", {}, text));

/* --------------------------------------------------------------- topics */
async function viewTopics(live) {
  const list = await getBank(); if (!live()) return;
  const has = id => list.filter(s => s.topics.includes(id) || s.ideas.includes(id)).length;
  main.append(el("h1", {}, "Topics"), el("p", {class: "lede"}, "Everything for the course, for both Edexcel and AQA."), carryOn(),
    el("div", {class: "grid two region"}, panel("#course", "graduation-cap", "The full course", "A professor-style lesson for every point in both specs."), panel("#concepts", "link", "Ideas in the news", Object.keys(concepts).length + " ideas such as mandate and sovereignty, with every story that affects them."), panel("#library", "library", "The library", shelves.reduce((n, s) => n + s[3], 0) + " elections, leaders, cases, laws, numbers and quotes."), panel("#videos", "circle-play", "Videos", videoCount + " explainers, sorted by topic."), panel("#arguments", "messages-square", "Arguments", "Points and counter-points for every topic."), panel("#compare", "git-compare", "UK and USA side by side", "The comparisons that come up most."), panel("#timelines", "history", "Timelines", "How it all happened, plus news stories as they unfold."),
      panel("#people", "user-round", "People to know", "Who does what now, and past leaders worth quoting."), panel("#week", "calendar-days", "This week's roundup", "The stories most worth remembering.")),
    sections.map(([id, name]) => el("section", {class: "region s-" + id}, el("h2", {}, name), el("div", {class: "grid two"},
      topics.filter(t => t.section === id).map(t => el("a", {class: "topic", href: "#topic/" + t.id}, icon(ICON[t.id]), el("b", {}, t.name),
        el("span", {}, has(t.id) ? plural(has(t.id), "story") : "")))))));
}
const LIBRARY_FOR = {"uk-democracy": ["groups-uk", "laws-uk"], "uk-parties": ["elections-uk"], "uk-electoral": ["elections-uk", "referendums"], "uk-voting": ["elections-uk"], "uk-constitution": ["laws-uk"], "uk-parliament": ["rebellions", "laws-uk"], "uk-executive": ["pms", "resignations"], "uk-relations": ["cases-uk"],
  "us-constitution": ["laws-us"], "us-congress": ["laws-us", "uspower"], "us-presidency": ["presidents", "uspower"], "us-court": ["cases-us"], "us-elections": ["elections-us", "groups-us"], comparative: ["cases-uk", "cases-us", "groups-uk", "groups-us"]};
async function viewTopic(live, id, open) {
  const t = byId[id];
  if (!t) { location.hash = "#topics"; return; }
  const list = (await getBank()).slice().reverse(), clips = (await getVideos()).groups[id] || [], lib = await getLibrary(); if (!live()) return;
  const part = (name, ...kids) => { const s = el("section", {class: "sec"}, el("h2", {}, name), kids); parts.push([name, s]); return s; };
  const parts = [], box = el("div", {class: "s-" + t.section});
  const rows = pairs => pairs.map(([a, b, url]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {}, b), url && el("p", {class: "small"}, out(url, "Source: Wikipedia"))));
  part("Lessons", el("p", {class: "lede"}, "Start here. Each one covers a point in the spec in full."), lessonList(id));
  part("Essay plans", el("p", {class: "lede"}, "Each theme sets the two sides against each other, which is how top answers are built."),
    t.debates.map((d, i) => {
      const found = list.filter(s => s.topics.includes(id) && bestDebate(s, t) === i).slice(0, 6);
      return el("details", {class: "plan", open: String(i) === open}, el("summary", {}, d), el("div", {}, clashes(t, i),
        found.length > 0 && [el("h3", {style: "margin:4px 0 8px"}, "Recent news on this"), el("ul", {class: "list", style: "margin-bottom:16px"}, found.map(s => el("li", {},
          el("b", {}, niceDate(s.day)), el("a", {href: storyHash(s)}, s.title))))],
        el("a", {class: "btn alt", href: planLink(t, i)}, icon("pen-line"), "Practise this essay")));
    }));
  if (t.themes.length) part("The four themes", el("p", {class: "lede"}, "Organise 24-mark answers around these, comparing strands in every paragraph."),
    t.themes.map(([theme, same, split]) => el("div", {class: "clash"}, el("h4", {}, theme), el("p", {}, el("b", {}, "What they share"), same), el("p", {}, el("b", {}, "Where they split"), split))));
  if (Object.keys(t.thinkers).length) part("Key thinkers", rows(Object.entries(t.thinkers)));
  if (t.examples.length) part("Classic examples", rows(t.examples));
  if (clips.length) part("Videos", el("div", {class: "clips"}, clips.slice(0, 3).map(x => clip(x))), clips.length > 3 && el("p", {style: "margin-top:12px"}, el("a", {href: "#videos/" + id}, "All " + clips.length + " videos")));
  const near = LIBRARY_FOR[id] || [], numbers = lib.shelves.filter(x => ["thinkers", "stats", "quotes"].includes(x.id)).flatMap(x => x.items.filter(y => y.topic === id));
  if (near.length || numbers.length) part("Evidence", near.length > 0 && el("div", {class: "row", style: "margin-bottom:16px"}, near.map(x => { const s = shelves.find(y => y[0] === x); return el("a", {class: "btn alt", href: "#library/" + x}, icon(SHELF_ICON[x]), s[1]); })), el("div", {class: "numbers"}, numbers.map(x => entry(x))));
  part("Example questions", el("p", {class: "soft"}, questions[id].length + " exam-style questions for Edexcel and AQA. ", el("a", {href: "#questions/" + id}, "See them all")));
  part("Past news", el("p", {class: "soft"}, "Real events since " + years.at(-1) + " to use as evidence. ", el("a", {href: "#past/" + id}, "See past news on " + t.name)));
  part("Arguments", el("p", {class: "soft"}, "Every point beside its best counter-argument. ", el("a", {href: "#arguments/" + id}, "See the arguments for " + t.name)));
  const mine = timelines.filter(x => x.topic === id || (id === "uk-parliament" && x.id === "lords")), who = people.list.filter(p => p.topic === id);
  if (mine.length || who.length) part("Timelines and people", el("div", {class: "row"}, mine.map(x => el("a", {class: "btn alt", href: "#timeline/" + x.id}, icon("history"), x.title)), who.length > 0 && el("a", {class: "btn alt", href: "#people/" + id}, icon("user-round"), "People to know")));
  part("Quick facts", el("div", {}, t.cards.filter(c => !c[3]).map(([q, a, use]) => el("details", {class: "plan"}, el("summary", {}, q), el("div", {}, el("p", {}, a), el("p", {class: "small soft", style: "margin-top:6px"}, use))))));
  part("Key terms", termList([t]));
  const hits = list.filter(s => s.topics.includes(id) || s.ideas.includes(id));
  part("In the news", hits.length ? el("div", {class: "grid two"}, hits.slice(0, 12).map(s => tile(s, true))) : el("p", {class: "soft"}, "Nothing saved for this topic yet. Stories build up each morning."),
    hits.length > 12 && el("p", {style: "margin-top:12px"}, el("a", {href: "#past"}, "Search older stories")));
  box.append(el("a", {class: "back", href: "#topics"}, icon("chevron-left"), "All topics"),
    el("div", {class: "hero"}, el("div", {class: "pic"}, icon(ICON[id])), el("h1", {}, t.name)),
    el("div", {class: "jump"}, parts.map(([name, s]) => button("", () => s.scrollIntoView(), name)),
      button("", () => location.hash = "#cards/" + id, "Flashcards"), button("", () => location.hash = "#quiz/" + id, "Quiz")),
    ...parts.map(p => p[1]));
  main.append(box);
  if (open != null) box.querySelector("details[open]")?.scrollIntoView();
}
function termList(list) {
  const box = el("div"); let testing = false;
  const draw = () => {
    box.replaceChildren(button("btn alt", () => { testing = !testing; draw(); }, testing ? "Show definitions" : "Hide definitions to test myself"));
    for (const t of list) {
      if (list.length > 1) box.append(el("h2", {style: "margin-top:28px"}, t.name));
      box.append(el("dl", {}, Object.entries(t.terms).map(([a, b]) => {
        const dd = el("dd", {}, testing ? button("", () => dd.textContent = b, "Reveal") : b);
        return el("div", {class: "term"}, el("dt", {}, label(a)), dd);
      })));
    }
  };
  draw(); return box;
}

/* ---------------------------------------------------------- the course */
const lessonKey = (id, i) => id + "/" + course[id][i][0];
const lessonList = id => el("ol", {class: "lessons s-" + byId[id].section}, course[id].map(([title, e, a], i) => el("li", {class: lessonsDone.includes(lessonKey(id, i)) ? "done" : ""},
  el("a", {href: "#lesson/" + id + "/" + i}, title), el("span", {class: "small soft"}, "Edexcel " + e + " · AQA " + a + (lessonsDone.includes(lessonKey(id, i)) ? " · Done" : "")))));
function viewCourse() {
  const all = topics.flatMap(t => course[t.id].map((_, i) => lessonKey(t.id, i))), done = all.filter(k => lessonsDone.includes(k)).length;
  main.append(toTopics(), el("h1", {}, "The full course"), el("p", {class: "lede"}, all.length + " lessons covering every numbered point in the Edexcel spec, matched to AQA. " + (done ? "You've finished " + done + "." : "Work through them in any order.")),
    el("div", {class: "weak narrow", style: "border:0;padding-top:0"}, el("i", {}, el("u", {style: "width:" + done / all.length * 100 + "%;--c:var(--pol)"}))),
    sections.map(([id, name]) => el("section", {class: "region"}, el("h2", {}, name), topics.filter(t => t.section === id).map(t => el("details", {class: "plan s-" + id}, el("summary", {}, t.name, el("span", {class: "role"}, plural(course[t.id].length, "lesson"))), el("div", {}, lessonList(t.id)))))),
    el("p", {class: "small soft"}, "Written for this app from the specs and checked against public sources in December 2026. It isn't made or approved by Edexcel or AQA. For anything recent, check the news pages."));
}
// The two videos whose titles share most words with the lesson, or the first two
const pickNear = (clips, title) => { const said = stems(title); return clips.map((c, i) => [[...stems(c[1])].filter(w => said.has(w)).length * 100 - i, c]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]); };
async function viewLesson(live, id, n) {
  const all = await getLessons(); if (!live()) return;
  const t = byId[id], l = all?.[id]?.[n];
  if (!t || !course[id]?.[n]) { location.hash = "#course"; return; }
  if (!l) return main.append(toTopics("#course", "The full course"), el("h1", {}, "This lesson couldn't be loaded"), el("p", {class: "lede"}, "Check your internet connection and try again."));
  const k = lessonKey(id, n), words = l.text.concat(l.deep || []).join(" ").split(/\s+/).length;
  const plain = x => x.replace(/\*/g, "");
  const listen = listenButton(l.title, () => [[l.title, null], ...readable(main.querySelector(".lessonpage"), ".lesson p, .deeper h2, .deeper p, .tip h2, .tip p")]);
  const finish = button("btn", () => {
    if (lessonsDone.includes(k)) lessonsDone = lessonsDone.filter(x => x !== k); else lessonsDone.push(k);
    store("lessons", lessonsDone); finish.lastChild.textContent = lessonsDone.includes(k) ? "Done" : "Mark as done";
  }, icon("check"), el("span", {}, lessonsDone.includes(k) ? "Done" : "Mark as done"));
  const news = (await getBank()).filter(s => s.topics.includes(id)).slice(-3).reverse(), clips = (await getVideos()).groups[id] || []; if (!live()) return;
  store("last", [id, n]);
  const contents = el("aside", {class: "contents noread"}, el("h2", {}, t.name), el("ol", {}, course[id].map(([title], i) => el("li", {}, el("a", {href: "#lesson/" + id + "/" + i, "aria-current": i === n ? "page" : null}, title)))));
  main.append(el("div", {class: "withside s-" + t.section}, el("div", {class: "narrow lessonpage"}, el("a", {class: "back", href: "#topic/" + id}, icon("chevron-left"), t.name),
    el("h1", {}, l.title), el("p", {class: "small soft", style: "margin:10px 0 18px"}, "Edexcel " + l.edexcel + " · AQA " + l.aqa + " · " + Math.max(1, Math.round(words / 200)) + " min read"),
    el("div", {class: "row"}, listen, button("btn alt", () => copy(l.title + "\n\n" + l.text.map(plain).join("\n\n") + (l.deep ? "\n\nGo deeper: " + l.deep.map(plain).join("\n\n") : "") + "\n\nExam advice: " + plain(l.tip), "Lesson copied"), icon("copy"), "Copy")),
    el("div", {class: "body lesson"}, l.text.map(lessonPart)),
    l.deep && el("section", {class: "deeper"}, el("p", {class: "small kicker"}, icon("telescope"), "Go deeper"), el("h2", {}, l.deep[0]), el("p", {}, rich(l.deep[1]))),
    el("div", {class: "box tip"}, el("h2", {}, "In the exam"), el("p", {}, rich(l.tip))),
    el("section", {class: "sec"}, el("h2", {}, "Check yourself"), l.check.map(([q, a]) => el("details", {class: "plan"}, el("summary", {}, q), el("div", {}, el("p", {}, a))))),
    el("div", {class: "row sec"}, finish, el("a", {class: "btn alt", href: "#questions/" + id}, icon("file-check"), "Example questions"), el("a", {class: "btn alt", href: "#cards/" + id}, icon("layers"), "Flashcards")),
    clips.length > 0 && el("section", {class: "sec"}, el("h2", {}, "Watch"), el("div", {class: "clips"}, pickNear(clips, l.title).map(x => clip(x))), el("p", {style: "margin-top:12px"}, el("a", {href: "#videos/" + id}, "All videos on this topic"))),
    news.length > 0 && el("section", {class: "sec"}, el("h2", {}, "In the news"), el("ul", {class: "plainlist"}, news.map(s => el("li", {}, el("a", {href: storyHash(s)}, s.title), " (" + niceDate(s.day) + ")")))),
    el("div", {class: "pager"}, n > 0 ? el("a", {href: "#lesson/" + id + "/" + (n - 1)}, "Previous lesson") : el("span"), n + 1 < course[id].length && el("a", {href: "#lesson/" + id + "/" + (n + 1)}, "Next lesson"))), contents));
}

/* ----------------------------------------------------- example questions */
const TYPES = {E30: ["Edexcel", "30 marks", 43, "essay"], E24: ["Edexcel", "24 marks", 34, "ideas"], E12: ["Edexcel", "12 marks", 17, "compare"], E12T: ["Edexcel", "12 marks", 17, "compare"], A9: ["AQA", "9 marks", 14, "short"], A25: ["AQA", "25 marks", 39, "essay"]};
const wording = ([type, q]) => type === "E30" ? "Evaluate the view that " + q + "." : type === "A25" ? "“" + q + "” Analyse and evaluate this statement." : q;
const EXTRA = {E30: "You must consider this view and the alternative to this view in a balanced way.", E24: "You must use appropriate thinkers you have studied to support your answer and consider any differences in a balanced way."};
let askBoard = "all";
function viewQuestions(id) {
  const box = el("div"), pick = topicPick(id || "", () => draw()), tabs = el("div");
  const count = el("p", {class: "small soft", role: "status", style: "margin:14px 0"});
  const draw = () => {
    tabs.replaceChildren(segment("Choose an exam board", [["all", "Both boards"], ["Edexcel", "Edexcel"], ["AQA", "AQA"]], askBoard, b => { askBoard = b; draw(); }));
    let n = 0;
    box.replaceChildren(...topics.filter(t => !pick.value || t.id === pick.value).map(t => {
      const list = questions[t.id].map((q, i) => [q, i]).filter(([q]) => askBoard === "all" || TYPES[q[0]][0] === askBoard); n += list.length;
      return el("section", {class: "sec s-" + t.section}, el("h2", {}, t.name), list.map(([q, i]) => el("details", {class: "plan"}, el("summary", {}, wording(q), el("span", {class: "role"}, TYPES[q[0]].slice(0, 2).join(", "))),
        el("div", {}, el("p", {}, el("b", {}, "Where to start: "), q[2]), el("p", {style: "margin-top:12px"}, el("a", {class: "btn alt", href: "#question/" + t.id + "/" + i}, icon("pen-line"), "Answer it"))))));
    }));
    count.textContent = plural(n, "question");
  };
  main.append(toRevise(), el("h1", {}, "Example questions"), el("p", {class: "lede"}, "Exam-style questions in each board's wording, with a hint on where to start. They were written for this app, so they aren't real past papers."),
    el("div", {class: "tools"}, pick), tabs, count, box, el("p", {class: "sec"}, el("a", {href: "#links"}, "Find official past papers"), " · ", el("a", {href: "#marks"}, "Mark schemes")));
  draw();
}
const SHAPES = {
  get essay() { return [PARTS, CHECKS]; },
  ideas: [[["Introduction", "Define the idea and say whether agreement or disagreement is greater."], ["Human nature or main theme", "Compare at least two strands, then use a thinker as evidence."], ["The state or society", "Compare at least two strands, then use a thinker as evidence."], ["The economy or final theme", "Compare at least two strands, then use a thinker as evidence."], ["Conclusion", "Say how deep the disagreement goes, and why."]],
    ["I compare strands in every paragraph", "I use at least two thinkers accurately", "I organise by theme, not by thinker", "My judgement is clear from the introduction", "I say why agreement or disagreement matters more"]],
  compare: [[["Point 1", "Name the difference or similarity. Give evidence for both countries, then explain it."], ["Point 2", "Give evidence for both countries, then explain it."], ["Point 3", "Give evidence for both countries, then explain it."]],
    ["Every paragraph covers both the UK and the USA", "I use comparing words such as whereas", "I explain why the difference exists", "If the question names a theory, I use it in every point", "I haven't wasted time on a judgement"]],
  short: [[["Point 1", "Make the point, give a precise example and explain why it matters."], ["Point 2", "Make the point, give a precise example and explain why it matters."], ["Point 3", "Make the point, give a precise example and explain why it matters."]],
    ["I make three separate points", "Each has a specific example", "I explain each one instead of only describing it", "I haven't added an introduction or conclusion"]]};
function viewQuestion(id, i) {
  const t = byId[id], q = questions[id]?.[i];
  if (!t || !q) { location.hash = "#questions"; return; }
  const [board, marksText, minutes, shape] = TYPES[q[0]], n = bestDebate({title: q[1], summary: q[2]}, t);
  writingPad({id: "question/" + id + "/" + i, back: ["#questions/" + id, "Example questions"], topic: t, title: wording(q), note: board + ", " + marksText + ". " + (EXTRA[q[0]] || ""), minutes: [[board, minutes]], parts: SHAPES[shape][0], checks: SHAPES[shape][1],
    planName: "Show some help", plan: [el("p", {}, el("b", {}, "Where to start: "), q[2]), el("h3", {style: "margin:18px 0 8px"}, "Arguments you can use"), el("p", {class: "small soft"}, "From the closest essay plan: “" + t.debates[n] + "”"), clashes(t, n), el("h3", {style: "margin:18px 0 8px"}, "Lessons to reread"), lessonList(id)]});
}

/* ---------------------------------------- timelines, people, arguments */
const threadsNow = () => (today.threads || []).map(t => ({...t, items: t.items.filter(i => !hidden.includes(t.id + "|" + i.url))})).filter(t => new Set(t.items.map(i => i.day)).size > 1);
// A vertical line of events: {when, title, href, text, why, source, remove}
const line = events => el("ol", {class: "line"}, events.map(e => el("li", {}, el("span", {class: "when"}, e.when), el("h3", {}, e.href ? el("a", {href: e.href}, e.title) : e.title),
  e.text && el("p", {}, e.text), e.why && el("p", {class: "small"}, el("b", {}, "Why it matters: "), e.why), e.source && el("p", {class: "small"}, out(e.source, "Source: Wikipedia")), e.remove)));
const toTopics = (href, name) => el("a", {class: "back", href: href || "#topics"}, icon("chevron-left"), name || "Topics");
const about = (s, words) => words.length > 0 && new RegExp("(^|[^\\w])(" + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\w])", "i").test(s.title + " " + s.summary);

function viewTimelines() {
  const running = threadsNow();
  main.append(toTopics(), el("h1", {}, "Timelines"), el("p", {class: "lede"}, "Follow stories as they unfold, and see how the big changes happened."),
    el("section", {class: "sec"}, el("h2", {}, "Stories in the news"), running.length ? el("div", {class: "grid two"}, running.map(t => el("a", {class: "topic s-" + (byId[t.topic]?.section || "none"), href: "#thread/" + encodeURIComponent(t.id)},
      icon(ICON[t.topic] || "newspaper"), el("b", {}, t.title), el("span", {}, plural(t.items.length, "update"))))) : el("p", {class: "soft"}, "These build themselves when a story runs for more than one day. Check back in a few days.")),
    sections.map(([id, name]) => el("section", {class: "sec s-" + id}, el("h2", {}, name), el("div", {class: "grid two"}, timelines.filter(t => t.section === id).map(t => el("a", {class: "topic", href: "#timeline/" + t.id}, icon("history"), el("b", {}, t.title), el("span", {}, plural(t.events.length, "event"))))))));
}
async function viewTimeline(live, id) {
  const t = timelines.find(x => x.id === id);
  if (!t) { location.hash = "#timelines"; return; }
  const list = await getBank(); if (!live()) return;
  const news = list.filter(s => s.region === (t.section === "usa" ? "us" : "uk") && about(s, t.keywords)).slice(-6).reverse();
  main.append(toTopics("#timelines", "Timelines"), el("div", {class: "s-" + t.section}, el("h1", {}, t.title), el("p", {class: "lede"}, "Oldest first. ", el("a", {href: "#topic/" + t.topic}, "See the topic: " + byId[t.topic].name)),
    line(t.events.map(([when, title, text, why, source]) => ({when, title, text, why, source}))),
    el("section", {class: "sec"}, el("h2", {}, "In the news now"), news.length ? el("div", {class: "grid two"}, news.map(s => tile(s, true))) : el("p", {class: "soft"}, "No saved stories on this yet."))));
}
function viewThread(id) {
  let key0 = ""; try { key0 = decodeURIComponent(id || ""); } catch {}
  const t = threadsNow().find(x => x.id === key0);
  if (!t) return main.append(toTopics("#timelines", "Timelines"), el("h1", {}, "This timeline has ended"), el("p", {class: "lede"}, "There haven't been any recent updates. The stories are still in Past news."));
  main.append(toTopics("#timelines", "Timelines"), el("div", {class: "s-" + (byId[t.topic]?.section || "none")}, el("h1", {}, t.title), el("p", {class: "lede"}, "Newest first. Stories are matched automatically, so remove any that don't belong."),
    line(t.items.slice().reverse().map(i => ({when: niceDate(i.day), title: i.title, href: "#story/" + i.day + "/" + encodeURIComponent(i.url), text: i.outlet,
      remove: button("quiet", () => { hidden.push(t.id + "|" + i.url); store("hidden", hidden); render(); }, "Remove from timeline")})))));
}

async function viewPeople(live, topic) {
  const list = await getBank(); if (!live()) return;
  const chosen = byId[topic] ? people.list.filter(p => p.topic === topic) : people.list;
  const groups = [...new Set(chosen.map(p => p.group))], recent = d => d && Date.now() - new Date(d) < 21 * DAY;
  const search = el("input", {type: "search", placeholder: "Search people or jobs", "aria-label": "Search people"}), box = el("div");
  const draw = () => {
    const q = tokens(search.value), hit = chosen.filter(p => q.every(w => (p.name + " " + p.role + " " + p.group).toLowerCase().includes(w)));
    box.replaceChildren(...groups.filter(g => hit.some(p => p.group === g)).map(g => el("section", {class: "sec"}, el("h2", {}, g), hit.filter(p => p.group === g).map(p => {
      const news = list.filter(s => about(s, [p.name])).slice(-4).reverse();
      return el("details", {class: "plan s-" + byId[p.topic].section}, el("summary", {}, p.name, el("span", {class: "role"}, p.role)), el("div", {},
        p.left && el("p", {class: "verdict"}, "Wikipedia suggests they may have left this job. Check before you use it."),
        recent(p.new) && el("p", {class: "verdict"}, "New in this job" + (p.before ? ", replacing " + p.before : "") + "."),
        p.since && el("p", {class: "small soft"}, "Since " + p.since), p.text && el("p", {}, p.text),
        p.moments && el("ul", {class: "plainlist", style: "margin-top:10px"}, p.moments.map(m => el("li", {}, m))),
        el("div", {class: "step"}, el("h4", {}, "Use them in an essay"), el("p", {}, p.use)),
        news.length > 0 && el("div", {class: "step"}, el("h4", {}, "In your saved news"), el("ul", {class: "plainlist"}, news.map(s => el("li", {}, el("a", {href: storyHash(s)}, s.title), " (" + niceDate(s.day) + ")")))),
        el("p", {class: "small"}, out(p.url, "Read more on Wikipedia"))));
    }))), ...(hit.length ? [] : [el("p", {class: "soft"}, "Nobody matches that.")]));
  };
  search.addEventListener("input", draw);
  main.append(toTopics(), el("h1", {}, "People to know"), el("p", {class: "lede"}, people.checked ? "Jobs last checked against Wikipedia on " + niceDate(people.checked) + "." : "Jobs were correct on 23 December 2026. They'll be checked every morning once the app can reach Wikipedia.",
    byId[topic] && [" Showing " + byId[topic].name + ". ", el("a", {href: "#people"}, "Show everyone")]), el("div", {class: "tools"}, search), box);
  draw();
}

function viewArguments(id) {
  const box = el("div"), search = el("input", {type: "search", placeholder: "Search arguments, e.g. turnout", "aria-label": "Search arguments"}), pick = topicPick(id || "uk-democracy", () => draw());
  const draw = () => {
    const q = tokens(search.value), wide = q.length > 0 && !pick.value ? topics : pick.value ? [byId[pick.value]] : topics;
    const parts = wide.flatMap(t => t.debates.map((d, i) => [t, d, i, t.plans[i][0].filter(row => q.every(w => (d + " " + row.join(" ")).toLowerCase().includes(w)))])).filter(x => x[3].length);
    box.replaceChildren(...(parts.length ? parts.slice(0, 40).map(([t, d, i, rows]) => el("section", {class: "box s-" + t.section}, el("h2", {}, d), wide.length > 1 && el("p", {class: "small soft"}, t.name),
      rows.map(([theme, yes, no]) => el("div", {class: "versus"}, el("h4", {}, theme), el("div", {class: "pro"}, el("b", {}, "Argument"), el("p", {}, yes)), el("div", {class: "con"}, el("b", {}, "Counter-argument"), el("p", {}, no)))),
      el("p", {class: "verdict"}, el("b", {}, "Which wins? "), t.plans[i][1]), el("a", {class: "btn alt", href: "#topic/" + t.id + "/" + i}, "Full essay plan"))) : [el("p", {class: "soft"}, "Nothing matches. Try a different word or topic.")]));
  };
  search.addEventListener("input", draw);
  main.append(toTopics(), el("h1", {}, "Arguments"), el("p", {class: "lede"}, "Each point beside the best reply to it. Being able to answer the counter-argument is what earns judgement marks."), el("div", {class: "tools"}, pick, search), box);
  draw();
}

async function viewWeek(live) {
  const list = (await getBank()).filter(s => inPeriod(s, "week")); if (!live()) return;
  const seen = new Set(), best = list.map(s => ({s, score: s.links.length * 2 + (s.big?.length ? 6 : 0) + (s.ai ? 1 : 0) + (s.topics.length ? 2 : 0)})).sort((a, b) => b.score - a.score || b.s.day.localeCompare(a.s.day))
    .filter(({s}) => { const k = s.topics[0] || key(s); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6).map(x => x.s);
  main.append(toTopics(), el("h1", {}, "This week's roundup"), el("p", {class: "lede"}, best.length ? "One strong story for each topic from the last seven days. If you only learn a few examples, learn these." : "No stories yet this week."),
    best.map(s => { const t = topicOf(s); return el("section", {class: "box " + tone(s)}, el("p", {class: "small soft"}, niceDate(s.day) + " · " + s.links.filter(l => !l.comment).map(l => l.outlet).join(", ")), el("h2", {}, el("a", {href: storyHash(s)}, s.title)), el("p", {}, s.summary),
      t && el("p", {class: "small"}, el("b", {}, "Useful for: "), el("a", {href: "#topic/" + t.id}, t.name))); }),
    best.length > 0 && el("div", {class: "row sec"}, button("btn alt", () => copy(best.map(noteText).join("\n\n"), "Roundup copied"), icon("copy"), "Copy as notes")));
}

/* ------------------------------------------------------------- big news */
let bigSpan = "all", bigRegion = "all", bigShown = 24;
async function viewBig(live) {
  const every = (await withArchive(bigSpan === "all" ? years : [])).filter(isBig); if (!live()) return;
  const list = every.filter(s => (bigRegion === "all" || s.region === bigRegion) && (bigSpan === "all" || (bigSpan === "today" ? s.day === today.day : inPeriod(s, bigSpan)))), some = list.slice(0, bigShown);
  const change = f => { f(); bigShown = 24; render(); };
  main.append(el("h1", {}, "Big news"), el("p", {class: "lede"}, "The major events since " + years.at(-1) + ", all in one place. They still show up in Today and Past news too."),
    el("div", {class: "row", style: "margin-bottom:22px"}, segment("Choose a time period", PERIODS, bigSpan, id => change(() => bigSpan = id)),
      segment("Choose a country", [["all", "All"], ["uk", "UK"], ["us", "USA"]], bigRegion, id => change(() => bigRegion = id))),
    list.length ? [[...new Set(some.map(s => s.day.slice(0, 7)))].map(m => el("section", {class: "sec"}, el("h2", {}, monthName(m)), el("div", {class: "grid two"}, some.filter(s => s.day.startsWith(m)).map(s => tile(s, true, true))))),
        list.length > bigShown && el("div", {class: "sec"}, button("btn alt", () => { const y = scrollY; bigShown += 24; Promise.resolve(render()).then(() => scrollTo({top: y, behavior: "instant"})); }, "Show more"))]
      : el("div", {class: "box"}, el("p", {}, "Nothing big for this choice. Try a longer time period or both countries."),
        el("p", {class: "small soft", style: "margin-top:6px"}, "You can also open any story and press Add to Big news.")),
    el("section", {class: "region"}, el("h2", {}, "The all-time big ones"), el("p", {class: "lede"}, "Famous events that work in lots of essays, whatever is in the news."),
      Object.entries(always).filter(([name]) => bigRegion === "all" || name === (bigRegion === "uk" ? "UK" : "USA")).map(([name, titles]) => [el("h3", {style: "margin:20px 0 10px"}, name), el("div", {class: "grid two"}, titles.map(title => {
        const t = topics.find(x => x.examples.some(e => e[0] === title)), [, text, url] = t.examples.find(e => e[0] === title);
        return el("div", {class: "box s-" + t.section}, el("h3", {}, title), el("p", {}, text), el("p", {class: "small", style: "margin-top:8px"}, el("a", {href: "#topic/" + t.id}, t.name), url && [" · ", out(url, "Source: Wikipedia")]));
      }))])),
    el("details", {class: "plan sec"}, el("summary", {}, "How stories get in here"), el("div", {}, el("p", {}, "A story counts as big if its headline reports a change of leader, an election result, a major court ruling, a big vote or new law, a change to how the country is run, a national crisis or a Budget. It also gets in if at least four outlets cover it."),
      el("p", {style: "margin-top:8px"}, "Rules like these can miss things, so you can add or remove any story yourself."))));
}

/* ------------------------------------------------------------ past news */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = m => MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
async function viewPast(live, chosen) {
  let list = await withArchive([]); if (!live()) return;
  const search = el("input", {type: "search", placeholder: "Search since " + years.at(-1) + ", e.g. Partygate", "aria-label": "Search past news"});
  const all = []; for (const y of years) for (let m = y === +today.day.slice(0, 4) ? +today.day.slice(5, 7) : 12; m > 0; m--) all.push(y + "-" + String(m).padStart(2, "0"));
  const month = el("select", {"aria-label": "Choose a month"}, el("option", {value: ""}, "Any month"), years.map(y => el("option", {value: String(y)}, "All of " + y)), all.map(m => el("option", {value: m}, monthName(m))));
  let span = "all", place = "all"; const tabs = el("div", {class: "row", style: "margin-bottom:14px"});
  const drawTabs = () => tabs.replaceChildren(segment("Choose a time period", PERIODS, span, id => { span = id; month.value = ""; drawTabs(); reset(); }), segment("Choose a country", [["all", "All"], ["uk", "UK"], ["us", "USA"]], place, id => { place = id; drawTabs(); reset(); }));
  const topic = topicPick(byId[chosen] ? chosen : "", () => reset());
  const results = el("div", {class: "grid two"}), more = el("div", {style: "margin-top:18px"}), count = el("p", {class: "small soft", role: "status", style: "margin-bottom:12px"});
  let shown = 24, turn = 0;
  const draw = async () => {
    const mine = ++turn, need = month.value ? [month.value.slice(0, 4)] : span === "all" ? years : [];
    if (need.some(y => !saved["archive/" + y + ".json"])) { count.textContent = "Loading older news…"; }
    list = await withArchive(need); if (!live() || mine !== turn) return;
    const q = tokens(search.value);
    const hits = list.filter(s => (place === "all" || s.region === place) && (month.value ? s.day.startsWith(month.value) : span === "all" || (span === "today" ? s.day === today.day : inPeriod(s, span))) &&
      (!topic.value || s.topics.includes(topic.value) || s.ideas.includes(topic.value)) && q.every(w => (s.title + " " + s.summary).toLowerCase().includes(w)));
    count.textContent = hits.length ? plural(hits.length, "story") + (hits.length > 1 ? ", newest first" : "") : "Nothing matches. Try fewer words, another topic or another month.";
    results.replaceChildren(...hits.slice(0, shown).map(s => tile(s, true)));
    more.replaceChildren(...(hits.length > shown ? [button("btn alt", () => { shown += 24; draw(); }, "Show more")] : []));
  };
  const reset = () => { shown = 24; return draw(); };
  search.addEventListener("input", reset); month.addEventListener("change", () => { span = "all"; drawTabs(); reset(); });
  main.append(el("h1", {}, "Past news"), el("p", {class: "lede"}, "Real events in UK and US politics since January " + years.at(-1) + ", plus every story this app has saved."), tabs, el("div", {class: "tools"}, search, month, topic), count, results, more,
    el("p", {class: "small soft sec"}, "Events from before this app started come from Wikipedia's year pages and link to the original reports."));
  drawTabs(); await reset();
}

/* --------------------------------------------------------------- folders */
function viewFolders() {
  const pick = el("input", {type: "file", accept: ".json,application/json", hidden: true, onchange: () => pick.files[0] && restore(pick.files[0])});
  main.append(el("h1", {}, "Folders"), el("p", {class: "lede"}, "Your own collections. Press the bookmark on any story to add it."),
    el("div", {class: "grid two s-uk-politics"}, folders.map((f, i) => el("a", {class: "topic", href: "#folder/" + i}, icon("folder"), el("b", {}, f.name), el("span", {}, plural(Object.keys(f.items).length, "story"))))),
    folderForm(() => render()),
    el("section", {class: "sec"}, el("h2", {}, "Move my progress"),
      el("p", {class: "lede"}, "Your folders, notes, essays, flashcards and weak spots are saved on this device only. Press Send to make a file, get it to your other device, then open this page there and press Add. It joins them together and never deletes anything. Clearing your browser data wipes your progress, so keep a copy now and then."),
      el("div", {class: "row"}, button("btn", backup, icon("send"), "Send"), button("btn alt", () => pick.click(), icon("plus"), "Add"), pick)));
}
async function backup() {
  const text = JSON.stringify({politicsNews: 3, folders, notes, cards: boxes, essays, stats, big: bigPicks, lessons: lessonsDone});
  const file = new File([text], "politics-news-progress.json", {type: "application/json"});
  // Phones open the share menu; computers download the file
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({files: [file]})) {
    try { return await navigator.share({files: [file], title: "My politics progress"}); } catch (error) { if (error.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(file), a = el("a", {href: url, download: file.name});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function restore(file) {
  let data = {}, list = null;
  try { data = JSON.parse(await file.text()); list = tidy(data.folders); } catch {}
  if (!list) return toast("That isn't a progress file from this app");
  for (const f of list) { const mine = findFolder(f.name); if (mine) Object.assign(mine.items, f.items); else folders.push(f); }  // adds, never deletes
  for (const [k, v] of Object.entries(data.notes || {})) if (typeof v === "string" && !notes[k]) notes[k] = v;
  for (const [k, v] of Object.entries(data.cards || {})) if (v && v.box >= (boxes[k]?.box || 0)) boxes[k] = {box: +v.box || 0, due: +v.due || 0};
  for (const [k, v] of Object.entries(data.essays || {})) if (v && Array.isArray(v.text) && !essays[k]) essays[k] = {text: v.text.map(String), ticks: Array.isArray(v.ticks) ? v.ticks : []};
  for (const [k, v] of Object.entries(data.stats || {})) if (byId[k] && Array.isArray(v) && v.length > (stats[k] || []).length) stats[k] = v.slice(-40).map(x => x ? 1 : 0);
  saveFolders(); store("notes", notes); store("cards", boxes); for (const [k, v] of Object.entries(data.big || {})) if (/^https?:/.test(k) && !(k in bigPicks)) bigPicks[k] = v ? 1 : 0;
  if (Array.isArray(data.lessons)) lessonsDone = [...new Set(lessonsDone.concat(data.lessons.filter(x => typeof x === "string")))];
  store("lessons", lessonsDone); store("essays", essays); store("stats", stats); store("big", bigPicks);
  toast("Progress added"); render();
}
function viewFolder(id) {
  const f = folders[id];
  if (!f) { location.hash = "#folders"; return; }
  const list = Object.values(f.items).sort((a, b) => b.day.localeCompare(a.day));
  main.append(el("a", {class: "back", href: "#folders"}, icon("chevron-left"), "All folders"), el("h1", {}, f.name),
    el("div", {class: "row", style: "margin:14px 0 20px"},
      list.length > 0 && button("btn alt", () => copy(list.map(noteText).join("\n\n"), "Copied " + plural(list.length, "note")), icon("copy"), "Copy all as notes"),
      button("btn alt", () => {
        const name = (prompt("New name for this folder", f.name) || "").trim().slice(0, 60);
        if (!name || name === f.name) return;
        const clash = findFolder(name);
        if (clash && clash !== f) return toast("You already have a folder called " + name);
        f.name = name; saveFolders(); render();
      }, "Rename"),
      button("btn alt", () => {
        if (!confirm("Delete the folder “" + f.name + "”? The stories stay in Past news.")) return;
        folders.splice(id, 1); saveFolders(); location.hash = "#folders";
      }, "Delete")));
  if (!list.length) return main.append(el("p", {class: "soft"}, "Nothing here yet. Find a story in Today or Past news and press its bookmark."));
  const search = el("input", {type: "search", placeholder: "Search this folder", "aria-label": "Search this folder"}), box = el("div", {class: "grid two"});
  const draw = () => {
    const q = tokens(search.value), hits = list.filter(s => q.every(w => (s.title + " " + s.summary + " " + (notes[key(s)] || "")).toLowerCase().includes(w)));
    box.replaceChildren(...(hits.length ? hits.map(s => el("div", {}, tile(s, true), notes[key(s)] && el("p", {class: "small", style: "padding:9px 18px 0"}, el("b", {}, "My note: "), notes[key(s)])))
      : [el("p", {class: "soft"}, "Nothing matches.")]));
  };
  search.addEventListener("input", draw); main.append(el("div", {class: "tools"}, search), box); draw();
}

/* ---------------------------------------------------------------- revise */
const EXAMS = [["Paper 1", "2027-05-12"], ["Paper 2", "2027-05-24"], ["Paper 3", "2027-06-15"]];     // the same for Edexcel and AQA
const DAY = 86400e3, WAIT = [0, 1, 3, 7, 14, 30];          // days until a card comes back
function record(topic, good) { stats[topic] = [...(stats[topic] || []), good ? 1 : 0].slice(-40); store("stats", stats); }
const cardsFor = id => topics.filter(t => !id || t.id === id).flatMap(t => [
  ...Object.entries(t.terms).map(([a, b]) => ({id: t.id + "|" + a, front: label(a), back: b, topic: t, kind: "term"})),
  ...Object.entries(t.thinkers).map(([a, b]) => ({id: t.id + "|" + a, front: a, back: b, topic: t, kind: "thinker"})),
  ...t.examples.map(([a, b]) => ({id: t.id + "|" + a, front: a, back: b, topic: t, kind: "example"})),
  ...t.cards.map(([a, b, use, kind]) => ({id: t.id + "|" + a, front: a, back: b, more: use, topic: t, kind: kind || "fact"})),
  ...t.plans.flatMap(([rows, verdict], i) => rows.flatMap(([theme, yes, no]) => [[yes, no, "for"], [no, yes, "against"]].map(([mine, other, side]) =>
    ({id: t.id + "|" + i + theme + side, front: "“" + t.debates[i] + "”", hint: theme + ": what's the argument " + side + "?", back: mine, more: "The other side: " + other, topic: t, kind: "argument"})))),
  ...t.themes.map(([theme, same, split]) => ({id: t.id + "|t" + theme, front: t.name + ": " + theme.toLowerCase(), hint: "What do its strands share, and where do they split?", back: "Shared: " + same, more: "Split: " + split, topic: t, kind: "idea"}))]);
const DECKS = {"": "Every kind of card", term: "Key terms", thinker: "Key thinkers", example: "Classic examples", fact: "Quick facts", case: "Court cases", law: "Key laws", number: "Numbers", quote: "Quotes", argument: "Essay arguments", idea: "Political ideas"};
const isDue = c => (boxes[c.id]?.due || 0) <= Date.now();
function topicPick(value, change, first) {
  const pick = el("select", {"aria-label": "Choose a topic", onchange: () => change(pick.value)}, el("option", {value: ""}, first || "All topics"),
    sections.map(([id, name]) => el("optgroup", {label: name}, topics.filter(t => t.section === id).map(t => el("option", {value: t.id}, t.name)))));
  pick.value = byId[value] ? value : "";
  return pick;
}
const toRevise = () => el("a", {class: "back", href: "#revise"}, icon("chevron-left"), "Revise");
const daysTo = date => Math.round((new Date(date + "T12:00:00") - new Date(new Date().toDateString()).getTime() - 12 * 3600e3) / DAY);
const upcoming = () => EXAMS.map(([name, d]) => ({name, days: daysTo(d)})).filter(x => x.days >= 0);
const nextExam = () => upcoming()[0];

function viewRevise() {
  const all = cardsFor(""), known = all.filter(c => (boxes[c.id]?.box || 0) >= 3).length, soon = upcoming();
  main.append(el("h1", {style: "margin-bottom:18px"}, "Revise"), carryOn(),
    soon.length > 0 && el("div", {class: "count"}, soon.map(x => el("div", {}, el("b", {}, String(x.days)), (x.days === 1 ? "day to " : "days to ") + x.name))) || "",
    soon.length > 0 && el("p", {class: "small soft", style: "margin:-8px 0 22px"}, "Summer 2027 dates for Edexcel and AQA. Check them with your school."),
    [["Practise", [
      ["#cards", "layers", "Flashcards", all.length + " cards. Ones you know come back less often. You know " + known + " well so far."],
      ["#quiz", "circle-question-mark", "Quiz", "Ten quick questions on any topic."],
      ["#write", "pen-line", "Essay practice", "Plan or write to a timer, then check it against a detailed plan."],
      ["#questions", "file-check", "Example questions", Object.values(questions).flat().length + " exam-style questions for Edexcel and AQA, with hints."],
      ["#sources", "newspaper", "Source questions", "Practice sources with a timer and a model plan."],
      ["#mock", "clipboard-list", "Mock exams", "A full two-hour paper for either board, with a clock."],
      ["#connect", "git-compare", "What does it affect?", "Real headlines. Pick the idea each one connects to."],
      ["#fix", "wrench", "Fix the paragraph", "Spot what's wrong with a weak answer, then see a better one."],
      ["#truefalse", "circle-check", "True or false", "The mistakes students make most, in ten quick questions."],
      ["#order", "shuffle", "Put them in order", "Which case, law or crisis came first?"],
      ["#weak", "target", "Weak spots", "See which topics to work on next."]]],
    ["Learn", [
      ["#course", "graduation-cap", "The full course", "A detailed lesson for every point in both specs."],
      ["#videos", "circle-play", "Videos", videoCount + " explainers sorted by topic, plus new ones as they come out."],
      ["#library", "library", "The library", "Cases, laws, elections, leaders, numbers and quotes."],
      ["#terms", "book-open", "Key terms", "Search every definition."],
      ["#arguments", "messages-square", "Arguments", "Points and counter-points for every topic."],
      ["#models", "award", "Top answers", "Model answers explained, plus real marked answers from the exam boards."],
      ["#guide", "award", "How to get an A*", "What each question wants, and mistakes examiners keep seeing."],
      ["#marks", "check", "Mark schemes", "What each level looks like and how to move up."]]],
    ["Get ready", [
      ["#predict", "telescope", "Predictions", "What might come up, based on past Edexcel papers and what's in the news."],
      ["#links", "link", "Useful links", "Official sites, past papers and wider reading."],
      ["#checks", "search-check", "Fact checks", "Claims that have been tested, and how to spot false news."]]]]
      .map(([name, list]) => el("section", {class: "region"}, el("h2", {}, name), el("div", {class: "grid two"}, list.map(x => panel(...x))))));
}

/* ---------------------------------------- predictions, answers, links */
async function viewPredict(live) {
  const list = await getBank(); if (!live()) return;
  const recent = Date.now() - 30 * DAY, heat = {};
  for (const s of list) if (new Date(s.day) > recent) for (const id of s.topics) heat[id] = (heat[id] || 0) + 1;
  const hot = Object.entries(heat).sort((a, b) => b[1] - a[1]).slice(0, 6), top = hot[0]?.[1] || 1;
  main.append(toRevise(), el("h1", {}, "Predictions"), el("p", {class: "lede"}, "Educated guesses, not leaks. Nobody outside the exam board knows, so revise everything and use this to decide what to do first."));
  if (hot.length) main.append(el("section", {class: "sec"}, el("h2", {}, "Hot in the news"), el("p", {class: "lede"}, "Topics with the most stories in the last 30 days. Good places to find fresh evidence, whatever comes up."),
    el("div", {class: "heat"}, hot.map(([id, n]) => el("a", {class: "s-" + byId[id].section, href: "#topic/" + id}, el("span", {}, byId[id].name), el("i", {style: "width:" + Math.round(n / top * 100) + "%"}), el("b", {}, plural(n, "story")))))));
  main.append(el("p", {class: "box sec"}, "The lists below come from past Edexcel papers. AQA covers most of the same topics, but in its own pattern, so use them as a guide only if you do AQA."));
  for (const paper of ["Paper 1", "Paper 2", "Paper 3"]) main.append(el("section", {class: "sec"}, el("h2", {}, "Edexcel " + paper + ", " + predict.year), el("div", {class: "grid two"},
    predict.picks.filter(p => p[0] === paper).map(([, id, focus, chance, why, n]) => el("div", {class: "box s-" + byId[id].section},
      el("p", {class: "small soft"}, el("span", {class: "tag"}, chance), " " + byId[id].name), el("h3", {}, focus), el("p", {class: "soft"}, why),
      el("div", {class: "row"}, el("a", {class: "btn alt", href: "#topic/" + id + "/" + n}, "Closest essay plan")))))));
  main.append(el("section", {class: "sec"}, el("h2", {}, "What came up recently"), el("p", {class: "lede"}, "Less likely to be repeated straight away, though it does happen."),
    predict.recent.map(([year, items]) => el("details", {class: "plan"}, el("summary", {}, year), el("div", {}, el("ul", {class: "plainlist"}, items.map(x => el("li", {}, x))))))),
    el("p", {class: "small soft sec"}, "“Overdue” means it has never been a question's main focus. “Strong” means it's common or has a clear gap. “Possible” is a reasonable outside bet. Past topics from ", out(predict.source[1], predict.source[0]), "."));
}
async function viewModels(live) {
  const essaysFull = (await getLibrary()).essays; if (!live()) return;
  main.append(toRevise(), el("h1", {}, "Top answers"), el("p", {class: "lede"}, "Read how a strong answer is built, then look at real ones that examiners marked."),
    el("section", {class: "sec"}, el("h2", {}, "Model answers, explained"), el("p", {class: "lede"}, "Written for this app to show the method. They haven't been marked by an examiner, so learn the technique rather than the words."),
      models.concat(essaysFull).map(m => el("details", {class: "plan"}, el("summary", {}, m.title + ": " + m.question), el("div", {},
        m.parts.map(([name, text, why]) => el("div", {class: "model"}, el("h3", {}, name), el("p", {}, text), el("p", {class: "why"}, el("b", {}, "Why it works: "), why))),
        el("a", {class: "btn alt", href: planLink(byId[m.plan[0]], m.plan[1])}, icon("pen-line"), "Practise a question like this"))))),
    el("section", {class: "sec"}, el("h2", {}, "Real marked answers"), el("p", {class: "lede"}, "Published by the exam boards with comments on what earned the marks. These open as PDFs."),
      el("div", {class: "grid two"}, exemplars.map(([name, url, text]) => el("div", {class: "box"}, el("h3", {}, out(url, name)), el("p", {class: "soft"}, text))))));
}
function viewLinks() {
  main.append(toRevise(), el("h1", {}, "Useful links"), el("p", {class: "lede"}, "Trusted places to read more, check facts and find past papers."),
    links.map(([name, list]) => el("section", {class: "sec"}, el("h2", {}, name), el("div", {class: "grid two"}, list.map(([a, url, text]) => el("a", {class: "linkcard", href: url, target: "_blank", rel: "noopener noreferrer"}, el("b", {}, a), el("span", {}, text)))))));
}
function viewChecks() {
  const list = today.checks || [];
  main.append(toRevise(), el("h1", {}, "Fact checks"), el("p", {class: "lede"}, "This app can warn you when a story needs care, but only people with evidence can say if a claim is false. These come from Full Fact, FactCheck.org and PolitiFact."),
    el("section", {class: "sec"}, el("h2", {}, "How to spot false news"), el("div", {class: "grid two"}, spot.map(([a, b]) => el("div", {class: "box"}, el("h3", {}, a), el("p", {class: "soft"}, b))))),
    el("section", {class: "sec"}, el("h2", {}, "Recently checked"), list.length ? el("div", {class: "grid two"}, list.map(checkCard)) : el("p", {class: "soft"}, "No fact checks could be loaded today.")));
}
function viewGuide() {
  const board = b => el("section", {class: "sec", id: b.name}, el("h2", {}, b.name),
    b.types.map(([name, time, note, tips]) => el("details", {class: "plan"}, el("summary", {}, name), el("div", {}, el("p", {class: "soft", style: "margin-bottom:10px"}, time + ". " + note), el("ul", {class: "facts s-uk-politics"}, tips.map(x => el("li", {}, icon("check"), el("span", {}, x))))))),
    el("details", {class: "plan"}, el("summary", {}, "What's in each paper"), el("div", {}, b.papers.map(([name, size, parts]) => el("div", {class: "eg"}, el("b", {}, name), el("p", {class: "small soft"}, size), el("ul", {class: "plainlist"}, parts.map(p => el("li", {}, p))))))));
  main.append(toRevise(), el("h1", {}, "How to get an A*"), el("p", {class: "lede"}, "Edexcel and AQA side by side."),
    el("div", {class: "box verdict"}, el("p", {}, el("b", {}, "The biggest difference: "), "top answers pick a side, defend it from the first line to the last, and show why the other side is weaker on the same theme.")),
    el("div", {class: "boards"}, board(exam.edexcel), board(exam.aqa)),
    el("section", {class: "sec"}, el("h2", {}, "A paragraph that works"), el("div", {class: "box"}, [
      ["Point", "Make one claim that answers the question."], ["Evidence", "Give a specific, recent example."], ["Explain", "Say what the example proves."],
      ["Counter", "Give the best opposing argument on the same theme."], ["Judge", "Say which is stronger and why, then link back to the question."]].map(([a, x]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {}, x))))),
    el("section", {class: "sec"}, el("h2", {}, "Mistakes to avoid"), el("div", {class: "box"}, mistakes.map(m => el("div", {class: "eg"}, el("p", {}, m))))),
    el("p", {class: "small soft sec"}, "Based on the exam boards' specifications, papers and examiner reports. Go with your teacher if they say something different."));
}
function viewMarks() {
  main.append(toRevise(), el("h1", {}, "Mark schemes"), el("p", {class: "lede"}, "What examiners look for, in plain English, for both boards. Read the level above yours to see what to change."),
    el("div", {class: "boards"}, Object.entries(marks).map(([board, types]) => el("section", {class: "sec"}, el("h2", {}, board), types.map(m => el("details", {class: "plan"}, el("summary", {}, m.name), el("div", {},
      el("p", {class: "small soft", style: "margin-bottom:8px"}, m.split), m.levels.map(([n, range, text]) => el("div", {class: "level"}, el("b", {}, "Level " + n), el("span", {}, range + " marks"), el("p", {}, text))),
      el("div", {class: "step"}, el("h4", {}, "Limits to know"), el("ul", {class: "plainlist"}, m.limits.map(x => el("li", {}, x)))),
      el("div", {class: "step"}, el("h4", {}, "How to move up"), el("ul", {class: "plainlist"}, m.up.map(x => el("li", {}, "Level " + x))))))),
      el("h3", {style: "margin:22px 0 8px"}, "Official documents"), el("ul", {class: "plainlist"}, official[board].map(([name, url]) => el("li", {}, out(url, name))))))),
    el("p", {class: "small soft sec"}, "These are simplified. The official versions are what examiners use."));
}
function viewWeak() {
  const rows = topics.filter(t => (stats[t.id] || []).length).map(t => ({t, n: stats[t.id].length, right: Math.round(stats[t.id].reduce((a, x) => a + x, 0) / stats[t.id].length * 100)}));
  const sure = rows.filter(x => x.n >= 5).sort((a, b) => a.right - b.right), unsure = rows.filter(x => x.n < 5), none = topics.filter(t => !(stats[t.id] || []).length && t.section !== "ideas");
  const row = x => el("div", {class: "weak s-" + x.t.section}, el("a", {href: "#topic/" + x.t.id}, x.t.name), el("b", {}, x.right + "%"), el("i", {}, el("u", {style: "width:" + x.right + "%"})), el("span", {class: "row"}, el("a", {href: "#cards/" + x.t.id}, "Flashcards"), el("a", {href: "#quiz/" + x.t.id}, "Quiz"), el("span", {class: "soft"}, "last " + plural(x.n, "answer"))));
  main.append(toRevise(), el("h1", {}, "Weak spots"), el("p", {class: "lede"}, "Built from your last 40 quiz and flashcard answers on each topic."));
  if (!rows.length) return main.append(el("div", {class: "box narrow"}, el("p", {}, "Do a quiz or some flashcards and your weakest topics will show up here."), el("div", {class: "row"}, el("a", {class: "btn", href: "#quiz"}, "Start a quiz"))));
  main.append(el("div", {class: "narrow"}, sure.length > 0 && [el("section", {class: "sec"}, el("h2", {}, "Start with these"), sure.slice(0, 3).map(row)), sure.length > 3 && el("section", {class: "sec"}, el("h2", {}, "Everything else"), sure.slice(3).map(row))],
    unsure.length > 0 && el("section", {class: "sec"}, el("h2", {}, "Needs a few more answers"), el("p", {class: "lede"}, "Answer at least five questions to get a fair score."), unsure.map(row)),
    none.length > 0 && el("section", {class: "sec"}, el("h2", {}, "Not tried yet"), el("ul", {class: "chips"}, none.map(t => el("li", {class: "s-" + t.section}, el("a", {href: "#quiz/" + t.id}, t.name)))))));
}
function viewSources() {
  main.append(toRevise(), el("h1", {}, "Source questions"), el("p", {class: "lede"}, "For Edexcel's 30-mark source question, and good practice for AQA's 25-mark extract question. These sources were written for this app, so they aren't real articles or past papers."),
    el("div", {class: "grid two"}, sources.map((s, i) => el("a", {class: "topic s-" + byId[s.topic].section, href: "#source/" + i}, icon(ICON[s.topic]), el("b", {}, s.view[0].toUpperCase() + s.view.slice(1)), el("span", {}, essays["source/" + i]?.text.some(x => x.trim()) ? "Started" : s.paper)))),
    el("p", {class: "sec"}, el("a", {href: "#marks"}, "See how source questions are marked")));
}
function viewSource(i) {
  const s = sources[i];
  if (!s) { location.hash = "#sources"; return; }
  const t = byId[s.topic];
  writingPad({id: "source/" + i, back: ["#sources", "Source questions"], topic: t, title: "Using the source, evaluate the view that " + s.view + ".", aqa: "Analyse, evaluate and compare the arguments in the extract for and against the view that " + s.view + ".",
    minutes: [["Edexcel", 43], ["AQA", 39]], before: el("section", {class: "box source"}, el("h2", {}, "The source"), s.text.map(p => el("p", {}, p))),
    parts: [["Introduction", "Say what the debate is, what each side in the source argues and your judgement."], ...s.pairs.map((p, n) => ["Pair " + (n + 1), "Take one argument for and the reply to it. Quote a few words, test them with your own knowledge, then judge."]), ["Conclusion", "Which side of the source is stronger overall, and why?"]],
    checks: ["I use arguments from both sides of the source", "I pair up opposing arguments instead of listing them", "I quote short phrases from the source", "My own knowledge supports the source's points", "I say which argument is stronger in every pair", "My judgement is the same from start to finish"],
    plan: [s.pairs.map(([theme, yes, no, own]) => el("div", {class: "clash"}, el("h4", {}, theme), el("p", {}, el("b", {}, "In the source, for"), yes), el("p", {}, el("b", {}, "In the source, against"), no), el("p", {class: "wide"}, el("b", {}, "Your own knowledge"), own))), el("p", {class: "verdict"}, el("b", {}, "A judgement you could argue: "), s.judgement)]});
}

let deck = "";
function viewCards(id) {
  const pool = cardsFor(byId[id] ? id : "").filter(c => !deck || c.kind === deck), box = el("div", {class: "narrow"});
  let queue = shuffle(pool.filter(isDue)).slice(0, 20), early = false, done = 0, total = queue.length;
  const ask = {term: "What does it mean?", thinker: "What did they argue?", example: "Why does it matter?", fact: "", argument: "", idea: "", case: "What was decided?", law: "Why does it matter?", number: "What's the number?", quote: "Who said it?"};
  const draw = () => {
    if (!queue.length) {
      const due = pool.filter(isDue);
      return box.replaceChildren(el("div", {class: "box"}, el("h2", {}, done ? "Done, nice work" : pool.length ? "Nothing due right now" : "No cards of this kind here"),
        el("p", {}, done ? "You went through " + plural(done, "card") + "." : pool.length ? "You're up to date with these cards." : "Pick another topic or kind of card."),
        pool.length > 0 && el("div", {class: "row"}, button("btn", () => { early = !due.length; done = 0; queue = shuffle(due.length ? due : pool).slice(0, 20); total = queue.length; draw(); }, due.length ? "Next set" : "Practise anyway"))));
    }
    const c = queue[0];
    const answer = good => () => {
      queue.shift();
      if (good) {                                     // practising early doesn't push a card further away
        if (!early || !boxes[c.id]) { const b = Math.min((boxes[c.id]?.box || 0) + 1, 5); boxes[c.id] = {box: b, due: Date.now() + WAIT[b] * DAY - 6 * 3600e3}; }
        done++;
      } else { boxes[c.id] = {box: 0, due: 0}; queue.splice(Math.min(3, queue.length), 0, c); }
      record(c.topic.id, good); store("cards", boxes); draw(); box.querySelector(".card")?.focus();
    };
    const choices = el("div", {class: "row", hidden: true}, button("btn alt", answer(false), "Not yet"), button("btn", answer(true), "I knew it"));
    const face = button("card", () => { face.replaceChildren(el("b", {}, c.front), c.hint && el("span", {class: "soft"}, c.hint) || "", el("span", {}, c.back), c.more && el("span", {class: "more"}, c.more) || ""); choices.hidden = false; choices.firstChild.focus(); },
      el("b", {}, c.front), c.hint && el("span", {}, c.hint), el("span", {class: "soft"}, (ask[c.kind] + " Tap to check.").trim()));
    box.replaceChildren(el("div", {class: "track"}, el("i", {style: "width:" + Math.round(done / total * 100) + "%"})), el("p", {class: "small soft"}, c.topic.name), face, choices);
  };
  const kinds = el("select", {"aria-label": "Choose a kind of card", onchange: () => { deck = kinds.value; render(); }}, Object.entries(DECKS).map(([k, name]) => el("option", {value: k}, name)));
  kinds.value = deck;
  main.append(toRevise(), el("div", {class: "bar"}, el("h1", {}, "Flashcards"), el("div", {class: "tools", style: "margin:0"}, topicPick(id, v => location.hash = "#cards" + (v ? "/" + v : "")), kinds)), box); draw();
}

// [question when shown the front, question when shown the back]. A missing one is never asked
const QUIZ = {term: ["What does this mean?", "Which term is this?"], thinker: [, "Who argued this?"], case: [, "Which case is this?"], law: [, "Which law is this?"], number: ["What's the number?"], quote: ["Who said this?"]};
function makeQuiz(id) {
  return shuffle(cardsFor(byId[id] ? id : "").filter(c => QUIZ[c.kind])).slice(0, 10).map(c => {
    const same = cardsFor(c.topic.id).filter(x => x.kind === c.kind && x.back !== c.back && x.front !== c.front);
    const more = cardsFor("").filter(x => x.kind === c.kind && x.topic !== c.topic && x.front !== c.front);
    const wrong = [];
    for (const x of [...shuffle(same), ...shuffle(more)]) if (wrong.length < 3 && !wrong.some(w => w.front === x.front)) wrong.push(x);
    const [front, back] = QUIZ[c.kind], flip = back && (!front || Math.random() < .5);
    return {card: c, ask: flip ? back : front,
      text: flip ? c.back : c.front, options: shuffle([c, ...wrong]).map(x => ({text: flip ? x.front : x.back, ok: x === c}))};
  });
}
function viewQuiz(id) {
  let quiz = makeQuiz(id), at = 0, missed = [];
  const box = el("div", {class: "narrow"});
  const draw = () => {
    if (at >= quiz.length) return box.replaceChildren(el("div", {class: "box"}, el("h2", {}, "You got " + (quiz.length - missed.length) + " out of " + quiz.length),
      el("p", {}, missed.length ? "Have another look at these:" : "Full marks."), missed.map(c => el("div", {class: "eg"}, el("b", {}, c.front), el("p", {}, c.back))),
      el("div", {class: "row"}, button("btn", () => { quiz = makeQuiz(id); at = 0; missed = []; draw(); }, "New quiz"))));
    const q = quiz[at], result = el("div", {role: "status"});
    const opts = el("div", {class: "opts"}, q.options.map(o => button("", e => {
      [...opts.children].forEach((b, i) => { b.disabled = true; if (q.options[i].ok) { b.className = "right"; b.prepend("✓ "); } });
      if (!o.ok) { e.currentTarget.className = "wrong"; e.currentTarget.prepend("✗ "); missed.push(q.card); }
      record(q.card.topic.id, o.ok);
      const next = button("btn", () => { at++; draw(); }, at + 1 < quiz.length ? "Next" : "See score");
      result.append(el("div", {class: "row"}, el("b", {}, o.ok ? "Correct" : "Not quite"), next)); next.focus();
    }, o.text)));
    box.replaceChildren(el("div", {class: "track"}, el("i", {style: "width:" + at * 10 + "%"})), el("p", {class: "small soft"}, q.card.topic.name),
      el("h2", {style: "margin:6px 0"}, q.ask), el("p", {style: "font-size:1.1rem"}, q.text), opts, result);
  };
  main.append(toRevise(), el("div", {class: "bar"}, el("h1", {}, "Quiz"), topicPick(id, v => location.hash = "#quiz" + (v ? "/" + v : ""))), box); draw();
}
function viewTerms(id) {
  const box = el("div"), search = el("input", {type: "search", placeholder: "Search terms, e.g. sovereignty", "aria-label": "Search key terms", oninput: () => draw()}), pick = topicPick(id, () => draw());
  const draw = () => {
    const q = tokens(search.value), list = (pick.value ? [byId[pick.value]] : topics).map(t => ({...t, terms: Object.fromEntries(Object.entries(t.terms).filter(([a, b]) => q.every(w => (a + " " + b).toLowerCase().includes(w))))})).filter(t => Object.keys(t.terms).length);
    box.replaceChildren(list.length ? termList(list) : el("p", {class: "soft"}, "No terms match. Try a shorter word."));
  };
  main.append(toRevise(), el("h1", {}, "Key terms"), el("p", {class: "lede"}, "If your exam board or teacher words one differently, use theirs."), el("div", {class: "tools"}, search, pick), box);
  draw();
}

/* -------------------------------------------------------- essay practice */
const PARTS = [["Introduction", "Define the key terms, set out the debate and state your judgement."], ["Theme 1", "Point, evidence, explanation, counter, then say which is stronger."],
  ["Theme 2", "Same again. Link it to your overall judgement."], ["Theme 3", "Your strongest theme can go last."], ["Conclusion", "Restate your judgement and the main reason for it. Nothing new."]];
const CHECKS = ["I state my judgement in the introduction", "Each paragraph sets both sides against each other on one theme", "Every point has a specific example", "At least one example is from the last two years",
  "I explain what each example proves", "I say which side is stronger in every paragraph", "My conclusion matches my introduction"];
let timer = null;
function viewWrite(id, n) {
  const t = byId[id];
  if (!t || !t.debates[n]) {
    const pick = v => { const list = v ? [byId[v]] : topics; const x = list[Math.floor(Math.random() * list.length)]; location.hash = planLink(x, Math.floor(Math.random() * x.debates.length)); };
    const chosen = topicPick("", () => {}), mine = Object.keys(essays).filter(k => { const [a, b] = k.split("/"); return byId[a]?.debates[b] && essays[k].text.some(x => x.trim()); });
    main.append(toRevise(), el("h1", {}, "Essay practice"), el("p", {class: "lede"}, "Get a random question from one topic or the whole course. To choose an exact question, open its topic and press “Practise this essay”."),
      el("div", {class: "tools"}, chosen, button("btn", () => pick(chosen.value), "Give me a question")),
      mine.length > 0 && el("section", {class: "sec"}, el("h2", {}, "Carry on with"), el("div", {class: "grid"}, mine.map(k => { const [a, b] = k.split("/"); return el("a", {class: "topic s-" + byId[a].section, href: "#write/" + k}, icon(ICON[a]), el("b", {}, byId[a].debates[b]), el("span", {})); }))) || "");
    return;
  }
  writingPad({id: id + "/" + n, back: ["#write", "Essay practice"], topic: t, title: question(t, t.debates[n]), aqa: questionAQA(t.debates[n]), minutes: [["Edexcel", t.section === "ideas" ? 34 : 43], ["AQA", 39]], parts: PARTS, checks: CHECKS,
    plan: [clashes(t, n), t.examples.length > 0 && [el("h3", {}, "Examples you could use"), t.examples.map(([a, b]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {class: "small"}, b)))]]});
}
function writingPad({id, back, topic, title, aqa, note, minutes, before, parts, checks, plan, planName}) {
  const work = essays[id] = essays[id] || {text: parts.map(() => ""), ticks: []};
  const count = el("span", {class: "small soft"}), save = () => { store("essays", essays); count.textContent = plural(tokens(work.text.join(" ")).length, "word"); };
  let full = minutes[0][1] * 60, left = full, end = 0;
  const clock = el("span", {class: "clock"}), show = () => clock.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  const halt = text => { clearInterval(timer); timer = null; run.lastChild.textContent = text; };
  const run = button("btn alt", () => {
    if (timer) return halt("Carry on");
    if (!left) left = full;
    end = Date.now() + left * 1000; run.lastChild.textContent = "Pause";
    timer = setInterval(() => { left = Math.max(0, Math.round((end - Date.now()) / 1000)); show(); if (!left) { halt("Start again"); toast("Time's up"); } }, 500);
  }, icon("timer"), el("span", {}, "Start timer"));
  const lengths = el("div"), drawLengths = pick => lengths.replaceChildren(segment("Timer length", minutes.map(([b, m]) => [b, b + " " + m + " min"]), pick, b => { if (timer) halt("Start timer"); full = left = minutes.find(x => x[0] === b)[1] * 60; show(); drawLengths(b); }));
  drawLengths(minutes[0][0]); show(); save();
  main.append(el("div", {class: "narrow s-" + topic.section}, el("a", {class: "back", href: back[0]}, icon("chevron-left"), back[1]),
    el("p", {class: "small soft", style: "margin-bottom:6px"}, topic.name), el("h1", {style: "font-size:clamp(1.3rem,4vw,1.8rem)"}, title), el("p", {class: "small soft", style: "margin-top:8px"}, note || "AQA wording: " + aqa),
    before, el("div", {class: "row", style: "margin-top:18px"}, lengths, clock, run, count),
    parts.map(([name, tip], i) => { const area = el("textarea", {rows: i && i < parts.length - 1 ? "6" : "4", id: "p" + i, oninput: () => { work.text[i] = area.value; save(); }}); area.value = work.text[i] || "";
      return el("div", {class: "field"}, el("label", {for: "p" + i}, name), el("p", {class: "small soft"}, tip), area); }),
    el("section", {class: "sec"}, el("h2", {}, "Check your work"), checks.map((c, i) => { const x = el("input", {type: "checkbox", onchange: () => { work.ticks[i] = x.checked; save(); }}); x.checked = !!work.ticks[i]; return el("label", {class: "tick"}, x, c); }), el("p", {style: "margin-top:12px"}, el("a", {href: "#marks"}, "Compare it with the mark scheme"))),
    el("details", {class: "plan sec"}, el("summary", {}, planName || "Show the model plan"), el("div", {}, plan)),
    el("div", {class: "row sec"}, button("btn", () => copy(title + "\n\n" + work.text.filter(x => x.trim()).join("\n\n"), "Copied"), icon("copy"), "Copy my answer"),
      button("btn alt", () => { if (confirm("Clear this and start again?")) { delete essays[id]; store("essays", essays); render(); } }, "Clear"))));
}

/* ---------------------------------------------------------------- router */
const TABS = [["today", "Today", "newspaper"], ["big", "Big news", "flame"], ["topics", "Topics", "landmark"], ["past", "Past news", "calendar-clock"], ["revise", "Revise", "graduation-cap"], ["folders", "Folders", "folder"]];
const HOME = {search: "", concepts: "topics", concept: "topics", connect: "revise", results: "topics", truefalse: "revise", order: "revise", fix: "revise", videos: "revise", library: "topics", compare: "topics", mock: "revise", course: "topics", lesson: "topics", questions: "revise", question: "revise", topic: "topics", folder: "folders", cards: "revise", quiz: "revise", terms: "revise", write: "revise", guide: "revise", marks: "revise", sources: "revise", source: "revise", weak: "revise", timelines: "topics", timeline: "topics", thread: "topics", people: "topics", arguments: "topics", week: "topics", predict: "revise", models: "revise", links: "revise", checks: "revise", story: "today"};
const view = () => { const v = location.hash.slice(1).split("/"); return v[0] ? v : ["today"]; };
let turn = 0, cameFrom = null, here = location.hash;
const scrolls = {};
async function render() {
  const [name, a, b] = view(), mine = ++turn, live = () => mine === turn;
  closeReader(); document.querySelectorAll("dialog[open]").forEach(d => d.close()); if (timer) { clearInterval(timer); timer = null; }
  const tab = HOME[name] ?? name;
  $("nav").replaceChildren(...TABS.map(([k, text, pic]) => el("a", {href: "#" + k, "aria-current": k === tab ? "page" : null}, icon(pic), text)));
  main.replaceChildren();
  await ({today: () => viewToday(live), topics: () => viewTopics(live), topic: () => viewTopic(live, a, b), past: () => viewPast(live), story: () => viewStory(live, a, b),
    folders: viewFolders, folder: () => viewFolder(+a), revise: viewRevise, cards: () => viewCards(a), quiz: () => viewQuiz(a), terms: () => viewTerms(a),
    write: () => viewWrite(a, b), guide: viewGuide, marks: viewMarks, weak: viewWeak, sources: viewSources, source: () => viewSource(+a), timelines: viewTimelines, timeline: () => viewTimeline(live, a), thread: () => viewThread(a),
    big: () => viewBig(live), course: viewCourse, lesson: () => viewLesson(live, a, +b), questions: () => viewQuestions(a), question: () => viewQuestion(a, +b), people: () => viewPeople(live, a), arguments: () => viewArguments(a), week: () => viewWeek(live), predict: () => viewPredict(live), models: () => viewModels(live), search: () => viewSearch(live, a), videos: () => viewVideos(live, a), library: () => a ? viewShelf(live, a, b) : viewLibrary(), compare: () => viewCompare(live), mock: viewMock, concepts: viewConcepts, concept: () => viewConcept(live, a, b), connect: () => viewConnect(live), results: () => viewResults(live, a, b), truefalse: () => viewTrue(live, a), order: () => viewOrder(live), fix: () => viewFix(live), links: viewLinks, checks: viewChecks}[name] || (() => viewToday(live)))();
}
let goingBack = false;
history.scrollRestoration = "manual";
addEventListener("popstate", () => { goingBack = true; });
addEventListener("scroll", () => { scrolls[here] = scrollY; }, {passive: true});
document.addEventListener("click", e => { if (e.target.closest("a[href^='#']")) clicked = Date.now(); }, true);
let clicked = 0;
addEventListener("hashchange", async () => {
  const from = here, back = goingBack && Date.now() - clicked > 400; goingBack = false;
  here = location.hash; cameFrom = from !== here ? from || "#today" : cameFrom;
  const y = back ? scrolls[here] || 0 : 0;
  await render();
  if (!(["topic", "library"].includes(view()[0]) && view()[2] != null)) scrollTo({top: y, behavior: "instant"});
});
addEventListener("storage", e => { if (e.key === "folders") { folders = tidy(load("folders", null)) || folders; if (view()[0].startsWith("folder")) render(); } });

const updated = new Date(today.updated);
// The page is usually ready by 6am in London. GitHub decides exactly when, and it's sometimes late
// [an update can start from, usually ready by]. The first part matches SLOTS in build.py
const RUNS = [[[4, 0], [6, 0]], [[16, 30], [17, 30]]];
function londonParts(ms) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(ms).map(x => [x.type, +x.value])); return p; }
function runTime(now, addDays, at) {
  const p = londonParts(now), guess = Date.UTC(p.year, p.month - 1, p.day + addDays, ...at), q = londonParts(guess);
  return guess - (Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute) - guess);
}
function countdown(now = Date.now()) {
  const times = RUNS.map(([from, ready]) => [runTime(now, 0, from), runTime(now, 0, ready)]), last = times.filter(t => t[0] <= now).at(-1);
  if (last && +updated < last[0] && now >= last[1]) return "The latest update is late. It tries again every half hour";
  const waiting = last && +updated < last[0], next = times.find(t => t[0] > now), due = waiting ? last[1] : next ? next[1] : runTime(now, 1, RUNS[0][1]);
  const mins = Math.ceil((due - now) / 60e3), h = Math.floor(mins / 60);
  return "Next update due in " + (h ? h + "h " : "") + mins % 60 + "m";
}
const tick = () => { $("date").replaceChildren("Updated " + updated.toLocaleString("en-GB", {weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}), el("span", {class: "next"}, icon("timer"), countdown())); };
tick(); setInterval(tick, 20e3);
if (Date.now() - updated > 36 * 3600e3) { $("stale").textContent = "This page hasn't updated since then. On GitHub, open Actions, choose Morning update and press Run workflow."; $("stale").hidden = false; }
// If the app has been left open, offer the new page as soon as there is one
async function lookForNew() {
  if (document.hidden || Date.now() - updated < 3600e3) return;
  try { const r = await fetch("version.json?" + Date.now(), {cache: "no-store"}), v = r.ok && await r.json(); if (!v || !(new Date(v.updated) > updated)) return; } catch { return; }
  $("stale").replaceChildren("A newer update is ready. ", button("quiet", () => location.reload(), "Show it")); $("stale").hidden = false;
}
document.addEventListener("visibilitychange", lookForNew); setInterval(lookForNew, 15 * 60e3); lookForNew();
const down = today.status.filter(s => !s.ok).map(s => s.name);
$("foot").append(el("p", {}, "AI write-ups are checked four times but can still be wrong, so read the article before quoting it. Outlets have their own angles, so compare a few."),
  el("p", {}, "Loaded today: " + (today.status.filter(s => s.ok).map(s => s.name).join(", ") || "none") + "." + (down.length ? " Couldn't load: " + down.join(", ") + "." : "")));
headerTools();
render();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
