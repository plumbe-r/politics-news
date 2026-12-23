"use strict";
const {today, sections, topics, exam, mistakes, icons, models, exemplars, predict, links, spot} = window.DATA;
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
  node.append(...kids.flat(2).filter(k => k != null && k !== false && k !== ""));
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
const plural = (n, word) => n + " " + (n === 1 ? word : word.endsWith("y") ? word.slice(0, -1) + "ies" : word + "s");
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
let settings = {board: "edexcel", dates: {}, ...load("settings", {})};
if (!exam[settings.board]) settings.board = "edexcel";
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
  const lines = [s.title + " (" + niceDate(s.day) + ")", s.summary, ...(s.facts || []).map(f => "- " + f)];
  if (s.essay) lines.push("Essay: \"" + byId[s.essay.topic].debates[s.essay.debate] + "\" - " + s.essay.side + " this. " + s.essay.reason);
  if (s.topics.length) lines.push("Topics: " + s.topics.concat(s.ideas).filter(t => byId[t]).map(t => byId[t].name).join(", "));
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
function tile(s, showDate) {
  const t = topicOf(s);
  const star = button("star", () => chooseFolders(s, () => {
    star.setAttribute("aria-pressed", String(isSaved(s)));
    if (view()[0] === "folder") render();
  }), icon("bookmark"));
  star.setAttribute("aria-label", "Save to folder: " + s.title); star.setAttribute("aria-pressed", String(isSaved(s)));
  return el("article", {class: "tile " + tone(s) + (read.includes(key(s)) ? " read" : "")},
    el("div", {class: "pic"}, icon(picture(s))),
    el("h3", {}, el("a", {href: storyHash(s)}, s.title)),
    el("p", {class: "sum"}, s.summary),
    el("div", {class: "foot"}, el("span", {}, el("b", {}, t ? t.name : "In the news"), " · " +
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
const question = (t, d) => t.section === "ideas" ? "To what extent do you agree? “" + d + "”"
  : settings.board === "aqa" ? "“" + d + "” Analyse and evaluate this statement." : "Evaluate the view that “" + d + "”";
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
    el("h1", {}, lead.title), el("p", {}, lead.summary), el("span", {class: "go"}, "Read the full breakdown", icon("arrow-right"))));
  for (const [id, name] of [["uk", "UK"], ["us", "USA"]]) {
    if (region !== "all" && region !== id) continue;
    const rest = list.filter(s => s.region === id && s !== lead);
    main.append(el("section", {class: "region"}, el("h2", {}, name),
      rest.length ? el("div", {class: "grid two"}, rest.map(s => tile(s)))
        : el("p", {class: "soft"}, lead && lead.region === id ? "Just the one big story today." : "No stories could be loaded for this section today.")));
  }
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
let speaking = null;
function stopSpeaking() { if (speaking && "speechSynthesis" in window) speechSynthesis.cancel(); speaking = null; }
async function viewStory(live, day, id) {
  let url = ""; try { url = decodeURIComponent(id || ""); } catch {}
  let s = (await getDay(day)).find(x => key(x) === url);
  if (!s) for (const f of folders) s = s || f.items[url];
  if (!live()) return;
  const back = button("back", () => cameFrom ? history.back() : (location.hash = "#today"), icon("chevron-left"), "Back");
  if (!s) return main.append(back, el("h2", {}, "This story couldn't be loaded"), el("p", {class: "lede"}, "Check your internet connection and try again."));
  if (!read.includes(url)) { read.push(url); read = read.slice(-600); store("read", read); }

  const text = [s.title, s.summary, ...(s.detail || []), ...(s.facts || [])].join(" ").toLowerCase();
  const reports = s.links.filter(l => !l.comment);
  const save = button("btn", () => chooseFolders(s, () => label2()), icon("bookmark"), el("span", {}));
  const label2 = () => save.lastChild.textContent = isSaved(s) ? "Saved" : "Save";
  label2();
  const listen = "speechSynthesis" in window && button("btn alt", () => {
    if (speaking) { stopSpeaking(); listen.lastChild.textContent = "Listen"; return; }
    const parts = [s.title, ...(s.detail?.length ? s.detail : [s.summary])];
    speaking = parts.map(p => { const u = new SpeechSynthesisUtterance(p); u.lang = "en-GB"; return u; });
    speaking.at(-1).onend = () => { if (speaking) { speaking = null; listen.lastChild.textContent = "Listen"; } };
    speaking.forEach(u => speechSynthesis.speak(u)); listen.lastChild.textContent = "Stop";
  }, icon("volume-2"), el("span", {}, "Listen"));

  const top = el("div", {class: "top"}, el("h1", {}, s.title),
    el("p", {class: "small soft"}, niceDate(s.day) + " · " + reports.map(l => l.outlet).join(", ")),
    chips(s.topics.concat(s.ideas)),
    el("div", {class: "row"}, save, listen, button("btn alt", () => copy(noteText(s), "Copied as a revision note"), icon("copy"), "Copy as note")));

  const left = el("div"), side = el("aside");
  const written = s.detail && s.detail.length;
  left.append(el("section", {class: "sec body"}, (written ? s.detail : [s.summary]).map(p => el("p", {}, p)),
    el("p", {class: "small soft"}, written ? "Written by AI from " + reports.slice(0, 4).map(l => l.outlet).join(", ") + ". Check the article before you quote it."
      : "This outlet only shares a short preview, so read the article for the full detail."),
    el("p", {style: "margin-top:16px"}, el("a", {class: "btn alt", href: key(s), target: "_blank", rel: "noopener noreferrer"}, "Read it on " + s.links[0].outlet, icon("arrow-right")))));
  if (s.facts?.length) left.append(el("section", {class: "sec"}, el("h2", {}, "Key facts"),
    el("ul", {class: "facts"}, s.facts.map(f => el("li", {}, icon("check"), el("span", {}, highlight(f)))))));
  if (s.background?.length) left.append(el("section", {class: "sec"}, el("h2", {}, "Who and what"),
    el("div", {class: "who"}, s.background.map(b => el("div", {class: "box"}, el("h3", {}, out(b.url, b.name)), el("p", {}, b.text)))),
    el("p", {class: "small soft", style: "margin-top:8px"}, "From Wikipedia (CC BY-SA).")));
  if (s.links.length > 1) left.append(el("section", {class: "sec"}, el("h2", {}, "How each outlet put it"),
    el("ul", {class: "list"}, s.links.map(l => el("li", {}, el("b", {}, l.outlet + (l.comment ? " (" + l.comment + ")" : "")), out(l.url, l.title))))));
  left.append(el("section", {class: "sec"}, el("h2", {}, "My note"), noteBox(s)));

  const box = checkBox(s); if (box) side.append(box);
  // Exam help: the AI's checked angle if there is one, otherwise a question to think about
  const t = topicOf(s);
  if (t) {
    const e = s.essay && byId[s.essay.topic]?.debates[s.essay.debate] ? s.essay : null;
    const et = e ? byId[e.topic] : t;
    const n = e ? e.debate : [...s.title].reduce((a, c) => a + c.charCodeAt(0), 0) % t.debates.length;
    side.append(el("div", {class: "box s-" + et.section}, el("h2", {}, "Use it in an essay"), el("p", {class: "q"}, "“" + et.debates[n] + "”"),
      e ? [el("p", {}, el("b", {}, e.side === "supports" ? "Could support this. " : "Could go against this. "), e.reason),
          el("p", {class: "small soft"}, "Suggested by AI and double-checked, but make sure you agree.")]
        : el("p", {}, "Your turn: does this story support that, go against it, or neither?"),
      el("div", {class: "row"}, el("a", {class: "btn alt", href: "#topic/" + et.id + "/" + n}, "See the essay plan"))));
    const all = s.topics.concat(s.ideas).filter(i => byId[i]).flatMap(i => Object.entries(byId[i].terms));
    const hit = all.filter(([a]) => text.includes(label(a).toLowerCase()));
    const terms = [...hit, ...all.filter(x => !hit.includes(x)).slice(n, n + 3)].slice(0, 4);
    if (terms.length) side.append(el("div", {class: "box"}, el("h2", {}, "Terms to use"), terms.map(([a, b]) => el("div", {class: "eg"}, el("b", {}, label(a)), el("p", {class: "small"}, b)))));
    if (t.examples.length) side.append(el("div", {class: "box"}, el("h2", {}, "Pair it with a classic example"),
      [0, 1].map(k => t.examples[(n + k) % t.examples.length]).map(([a, b]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {class: "small"}, b)))));
  }
  main.append(back, el("article", {class: "story " + tone(s)}, top, left, side));

  const all = today.stories, at = all.findIndex(x => key(x) === url);
  if (at >= 0) main.append(el("div", {class: "pager"}, at > 0 ? el("a", {href: storyHash(all[at - 1])}, "Previous story") : el("span"),
    at + 1 < all.length && el("a", {href: storyHash(all[at + 1])}, "Next story")));
  const related = (await getBank()).filter(x => key(x) !== url && t && x.topics.includes(t.id)).slice(-4).reverse();
  if (live() && related.length) main.append(el("section", {class: "sec"}, el("h2", {}, "More on " + t.name), el("div", {class: "grid two"}, related.map(x => tile(x, true)))));
}

/* --------------------------------------------------------------- topics */
async function viewTopics(live) {
  const list = await getBank(); if (!live()) return;
  const has = id => list.filter(s => s.topics.includes(id) || s.ideas.includes(id)).length;
  main.append(el("h1", {}, "Topics"), el("p", {class: "lede"}, "Essay plans, classic examples, key terms and news evidence for the whole course."),
    sections.map(([id, name]) => el("section", {class: "region s-" + id}, el("h2", {}, name), el("div", {class: "grid two"},
      topics.filter(t => t.section === id).map(t => el("a", {class: "topic", href: "#topic/" + t.id}, icon(ICON[t.id]), el("b", {}, t.name),
        el("span", {}, has(t.id) ? plural(has(t.id), "story") : "")))))));
}
async function viewTopic(live, id, open) {
  const t = byId[id];
  if (!t) { location.hash = "#topics"; return; }
  const list = (await getBank()).slice().reverse(); if (!live()) return;
  const part = (name, ...kids) => { const s = el("section", {class: "sec"}, el("h2", {}, name), kids); parts.push([name, s]); return s; };
  const parts = [], box = el("div", {class: "s-" + t.section});
  const rows = pairs => pairs.map(([a, b]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {}, b)));
  part("Essay plans", el("p", {class: "lede"}, "Each theme sets the two sides against each other, which is how top answers are built."),
    t.debates.map((d, i) => {
      const found = list.filter(s => s.essay && s.essay.topic === id && s.essay.debate === i).slice(0, 6);
      return el("details", {class: "plan", open: String(i) === open}, el("summary", {}, d), el("div", {}, clashes(t, i),
        found.length > 0 && [el("h3", {style: "margin:4px 0 8px"}, "Evidence from the news"), el("ul", {class: "list", style: "margin-bottom:16px"}, found.map(s => el("li", {},
          el("b", {}, (s.essay.side === "supports" ? "Could support it" : "Could go against it") + " · " + niceDate(s.day)), el("a", {href: storyHash(s)}, s.title))))],
        el("a", {class: "btn alt", href: planLink(t, i)}, icon("pen-line"), "Practise this essay")));
    }));
  if (t.themes.length) part("The four themes", el("p", {class: "lede"}, "Organise 24-mark answers around these, comparing strands in every paragraph."),
    t.themes.map(([theme, same, split]) => el("div", {class: "clash"}, el("h4", {}, theme), el("p", {}, el("b", {}, "What they share"), same), el("p", {}, el("b", {}, "Where they split"), split))));
  if (Object.keys(t.thinkers).length) part("Key thinkers", rows(Object.entries(t.thinkers)));
  if (t.examples.length) part("Classic examples", rows(t.examples));
  part("Quick facts", el("div", {}, t.cards.map(([q, a, use]) => el("details", {class: "plan"}, el("summary", {}, q), el("div", {}, el("p", {}, a), el("p", {class: "small soft", style: "margin-top:6px"}, use))))));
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

/* ------------------------------------------------------------ past news */
async function viewPast(live) {
  const list = (await getBank()).slice().reverse(); if (!live()) return;
  const search = el("input", {type: "search", placeholder: "Search, e.g. House of Lords", "aria-label": "Search past news"});
  const day = el("select", {"aria-label": "Filter by day"}, el("option", {value: ""}, "All days"), [...new Set(list.map(s => s.day))].map(d => el("option", {value: d}, niceDate(d))));
  let span = "all"; const tabs = el("div", {style: "margin-bottom:14px"});
  const drawTabs = () => tabs.replaceChildren(segment("Choose a time period", PERIODS, span, id => { span = id; day.value = ""; drawTabs(); reset(); }));
  const topic = topicPick("", () => reset());
  const results = el("div", {class: "grid two"}), more = el("div", {style: "margin-top:18px"}), count = el("p", {class: "small soft", role: "status", style: "margin-bottom:12px"});
  let shown = 24;
  const draw = () => {
    const q = tokens(search.value);
    const hits = list.filter(s => (span === "all" || (span === "today" ? s.day === today.day : inPeriod(s, span))) && (!day.value || s.day === day.value) && (!topic.value || s.topics.includes(topic.value) || s.ideas.includes(topic.value)) &&
      q.every(w => (s.title + " " + s.summary).toLowerCase().includes(w)));
    count.textContent = bankFailed ? "Older stories couldn't be loaded, so this is just today's." : hits.length ? plural(hits.length, "story") : "Nothing matches. Try fewer words or another topic.";
    results.replaceChildren(...hits.slice(0, shown).map(s => tile(s, true)));
    more.replaceChildren(...(hits.length > shown ? [button("btn alt", () => { shown += 24; draw(); }, "Show more")] : []));
  };
  const reset = () => { shown = 24; draw(); };
  search.addEventListener("input", reset); day.addEventListener("change", reset);
  main.append(el("h1", {}, "Past news"), el("p", {class: "lede"}, "Every story from every day so far."), tabs, el("div", {class: "tools"}, search, day, topic), count, results, more);
  drawTabs(); draw();
}

/* --------------------------------------------------------------- folders */
function viewFolders() {
  const pick = el("input", {type: "file", accept: ".json,application/json", hidden: true, onchange: () => pick.files[0] && restore(pick.files[0])});
  main.append(el("h1", {}, "Folders"), el("p", {class: "lede"}, "Your own collections. Press the bookmark on any story to add it."),
    el("div", {class: "grid two s-uk-politics"}, folders.map((f, i) => el("a", {class: "topic", href: "#folder/" + i}, icon("folder"), el("b", {}, f.name), el("span", {}, plural(Object.keys(f.items).length, "story"))))),
    folderForm(() => render()),
    el("section", {class: "sec"}, el("h2", {}, "Move to another device"),
      el("p", {class: "lede"}, "Folders, notes, essays and flashcard progress stay on this device. Download a backup, send it to your other device and add it there. Clearing your browser data deletes them, so back up now and then."),
      el("div", {class: "row"}, button("btn alt", backup, "Download backup"), button("btn alt", () => pick.click(), "Add from backup"), pick)));
}
function backup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({politicsNews: 2, folders, notes, cards: boxes, essays, settings})], {type: "application/json"}));
  const a = el("a", {href: url, download: "politics-news-backup.json"});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function restore(file) {
  let data = {}, list = null;
  try { data = JSON.parse(await file.text()); list = tidy(data.folders); } catch {}
  if (!list) return toast("That isn't a backup file from this app");
  for (const f of list) { const mine = findFolder(f.name); if (mine) Object.assign(mine.items, f.items); else folders.push(f); }  // adds, never deletes
  for (const [k, v] of Object.entries(data.notes || {})) if (typeof v === "string" && !notes[k]) notes[k] = v;
  for (const [k, v] of Object.entries(data.cards || {})) if (v && v.box >= (boxes[k]?.box || 0)) boxes[k] = {box: +v.box || 0, due: +v.due || 0};
  for (const [k, v] of Object.entries(data.essays || {})) if (v && Array.isArray(v.text) && !essays[k]) essays[k] = {text: v.text.map(String), ticks: Array.isArray(v.ticks) ? v.ticks : []};
  if (data.settings && exam[data.settings.board] && !Object.keys(settings.dates).length) settings = {board: data.settings.board, dates: data.settings.dates || {}};
  saveFolders(); store("notes", notes); store("cards", boxes); store("essays", essays); store("settings", settings);
  toast("Backup added"); render();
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
const DAY = 86400e3, WAIT = [0, 1, 3, 7, 14, 30];          // days until a card comes back
const cardsFor = id => topics.filter(t => !id || t.id === id).flatMap(t => [
  ...Object.entries(t.terms).map(([a, b]) => ({id: t.id + "|" + a, front: label(a), back: b, topic: t, kind: "term"})),
  ...Object.entries(t.thinkers).map(([a, b]) => ({id: t.id + "|" + a, front: a, back: b, topic: t, kind: "thinker"})),
  ...t.examples.map(([a, b]) => ({id: t.id + "|" + a, front: a, back: b, topic: t, kind: "example"})),
  ...t.cards.map(([a, b, use]) => ({id: t.id + "|" + a, front: a, back: b, more: use, topic: t, kind: "fact"})),
  ...t.plans.flatMap(([rows, verdict], i) => rows.flatMap(([theme, yes, no]) => [[yes, no, "for"], [no, yes, "against"]].map(([mine, other, side]) =>
    ({id: t.id + "|" + i + theme + side, front: "“" + t.debates[i] + "”", hint: theme + ": what's the argument " + side + "?", back: mine, more: "The other side: " + other, topic: t, kind: "argument"})))),
  ...t.themes.map(([theme, same, split]) => ({id: t.id + "|t" + theme, front: t.name + ": " + theme.toLowerCase(), hint: "What do its strands share, and where do they split?", back: "Shared: " + same, more: "Split: " + split, topic: t, kind: "idea"}))]);
const DECKS = {"": "Every kind of card", term: "Key terms", thinker: "Key thinkers", example: "Classic examples", fact: "Quick facts", argument: "Essay arguments", idea: "Political ideas"};
const isDue = c => (boxes[c.id]?.due || 0) <= Date.now();
function topicPick(value, change, first) {
  const pick = el("select", {"aria-label": "Choose a topic", onchange: () => change(pick.value)}, el("option", {value: ""}, first || "All topics"),
    sections.map(([id, name]) => el("optgroup", {label: name}, topics.filter(t => t.section === id).map(t => el("option", {value: t.id}, t.name)))));
  pick.value = byId[value] ? value : "";
  return pick;
}
const toRevise = () => el("a", {class: "back", href: "#revise"}, icon("chevron-left"), "Revise");
const daysTo = date => Math.round((new Date(date + "T12:00:00") - new Date(new Date().toDateString()).getTime() - 12 * 3600e3) / DAY);
const upcoming = () => Object.entries(settings.dates).filter(([, d]) => d).map(([name, d]) => ({name, days: daysTo(d)})).filter(x => x.days >= 0).sort((a, b) => a.days - b.days);
const nextExam = () => upcoming()[0];

function viewRevise() {
  const all = cardsFor(""), known = all.filter(c => (boxes[c.id]?.box || 0) >= 3).length, soon = upcoming();
  const go = (href, pic, name, text) => el("a", {class: "panel", href}, icon(pic), el("h3", {}, name), el("p", {}, text));
  main.append(el("h1", {style: "margin-bottom:18px"}, "Revise"),
    soon.length > 0 && el("div", {class: "count"}, soon.map(x => el("div", {}, el("b", {}, String(x.days)), (x.days === 1 ? "day to " : "days to ") + x.name))) || "",
    [["Practise", [
      ["#cards", "layers", "Flashcards", all.length + " cards. Ones you know come back less often. You know " + known + " well so far."],
      ["#quiz", "circle-question-mark", "Quiz", "Ten quick questions on any topic."],
      ["#write", "pen-line", "Essay practice", "Plan or write to a timer, then check it against a detailed plan."]]],
    ["Learn", [
      ["#terms", "book-open", "Key terms", "Search every definition."],
      ["#models", "award", "Top answers", "Model answers explained, plus real marked answers from the exam boards."],
      ["#guide", "graduation-cap", "How to get an A*", "What each question wants, and mistakes examiners keep seeing."]]],
    ["Get ready", [
      ["#predict", "telescope", "Predictions", "What might come up, based on every paper since 2019 and what's in the news."],
      ["#exams", "calendar-clock", "Exam board and dates", exam[settings.board].name + (soon.length ? "" : ". Add your dates for a countdown.")],
      ["#links", "link", "Useful links", "Official sites, past papers and wider reading."],
      ["#checks", "search-check", "Fact checks", "Claims that have been tested, and how to spot false news."]]]]
      .map(([name, list]) => el("section", {class: "region"}, el("h2", {}, name), el("div", {class: "grid two"}, list.map(x => go(...x))))));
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
  if (settings.board !== "edexcel") main.append(el("p", {class: "box sec"}, "The list below is based on Edexcel papers. AQA covers many of the same topics, but its questions follow their own pattern."));
  for (const paper of ["Paper 1", "Paper 2", "Paper 3"]) main.append(el("section", {class: "sec"}, el("h2", {}, paper + " for " + predict.year), el("div", {class: "grid two"},
    predict.picks.filter(p => p[0] === paper).map(([, id, focus, chance, why, n]) => el("div", {class: "box s-" + byId[id].section},
      el("p", {class: "small soft"}, el("span", {class: "tag"}, chance), " " + byId[id].name), el("h3", {}, focus), el("p", {class: "soft"}, why),
      el("div", {class: "row"}, el("a", {class: "btn alt", href: "#topic/" + id + "/" + n}, "Closest essay plan")))))));
  main.append(el("section", {class: "sec"}, el("h2", {}, "What came up recently"), el("p", {class: "lede"}, "Less likely to be repeated straight away, though it does happen."),
    predict.recent.map(([year, items]) => el("details", {class: "plan"}, el("summary", {}, year), el("div", {}, el("ul", {class: "plainlist"}, items.map(x => el("li", {}, x))))))),
    el("p", {class: "small soft sec"}, "“Overdue” means it has never been a question's main focus. “Strong” means it's common or has a clear gap. “Possible” is a reasonable outside bet. Past topics from ", out(predict.source[1], predict.source[0]), "."));
}
function viewModels() {
  main.append(toRevise(), el("h1", {}, "Top answers"), el("p", {class: "lede"}, "Read how a strong answer is built, then look at real ones that examiners marked."),
    el("section", {class: "sec"}, el("h2", {}, "Model answers, explained"), el("p", {class: "lede"}, "Written for this app to show the method. They haven't been marked by an examiner, so learn the technique rather than the words."),
      models.map(m => el("details", {class: "plan"}, el("summary", {}, m.title + ": " + m.question), el("div", {},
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
function viewExams() {
  const board = exam[settings.board], names = ["Paper 1", "Paper 2", "Paper 3"];
  const pick = el("div", {class: "seg"}, Object.entries(exam).map(([id, b]) => {
    const x = button("", () => { settings.board = id; store("settings", settings); render(); }, b.name); x.setAttribute("aria-pressed", String(id === settings.board)); return x; }));
  main.append(toRevise(), el("h1", {}, "Exam board and dates"), el("p", {class: "lede"}, "This changes the exam guide and how practice questions are worded."), pick,
    el("div", {class: "narrow"}, names.map(n => {
      const input = el("input", {type: "date", id: "d-" + n, onchange: () => { settings.dates[n] = input.value; store("settings", settings); }}); input.value = settings.dates[n] || "";
      return el("div", {class: "field"}, el("label", {for: "d-" + n}, n), input);
    })),
    board.dates.length > 0 && el("div", {class: "sec"}, button("btn alt", () => { for (const [n, d] of board.dates) settings.dates[n] = d; store("settings", settings); render(); toast("Dates added"); }, "Fill in the summer 2027 dates"),
      el("p", {class: "small soft", style: "margin-top:8px"}, "Based on Pearson's 2027 timetable. Check them with your school.")) || "");
}
function viewGuide() {
  const b = exam[settings.board];
  main.append(toRevise(), el("h1", {}, "How to get an A*"), el("p", {class: "lede"}, "For " + b.name + ". ", el("a", {href: "#exams"}, "Change exam board")),
    el("div", {class: "box verdict"}, el("p", {}, el("b", {}, "The biggest difference: "), "top answers pick a side, defend it from the first line to the last, and show why the other side is weaker on the same theme.")),
    el("section", {class: "sec"}, el("h2", {}, "How to answer each question"), b.types.map(([name, time, marks, tips], i) => el("details", {class: "plan", open: i === 0}, el("summary", {}, name),
      el("div", {}, el("p", {class: "soft", style: "margin-bottom:10px"}, time + ". " + marks), el("ul", {class: "facts s-uk-politics"}, tips.map(x => el("li", {}, icon("check"), el("span", {}, x)))))))),
    el("section", {class: "sec"}, el("h2", {}, "A paragraph that works"), el("div", {class: "box"}, [
      ["Point", "Make one claim that answers the question."], ["Evidence", "Give a specific, recent example."], ["Explain", "Say what the example proves."],
      ["Counter", "Give the best opposing argument on the same theme."], ["Judge", "Say which is stronger and why, then link back to the question."]].map(([a, x]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {}, x))))),
    el("section", {class: "sec"}, el("h2", {}, "Mistakes to avoid"), el("div", {class: "box"}, mistakes.map(m => el("div", {class: "eg"}, el("p", {}, m))))),
    el("section", {class: "sec"}, el("h2", {}, "The papers"), el("div", {class: "grid"}, b.papers.map(([name, size, parts]) => el("div", {class: "box"}, el("h3", {}, name), el("p", {class: "small soft"}, size), el("ul", {style: "margin:8px 0 0;padding-left:1.2em"}, parts.map(p => el("li", {}, p))))))),
    el("p", {class: "small soft sec"}, "Based on the exam boards' specifications, papers and examiner reports. Always go with your teacher if they say something different."));
}

let deck = "";
function viewCards(id) {
  const pool = cardsFor(byId[id] ? id : "").filter(c => !deck || c.kind === deck), box = el("div", {class: "narrow"});
  let queue = shuffle(pool.filter(isDue)).slice(0, 20), early = false, done = 0, total = queue.length;
  const ask = {term: "What does it mean?", thinker: "What did they argue?", example: "Why does it matter?", fact: "", argument: "", idea: ""};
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
      store("cards", boxes); draw(); box.querySelector(".card")?.focus();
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

function makeQuiz(id) {
  return shuffle(cardsFor(byId[id] ? id : "").filter(c => c.kind === "term" || c.kind === "thinker")).slice(0, 10).map(c => {
    const same = cardsFor(c.topic.id).filter(x => x.kind === c.kind && x.back !== c.back && x.front !== c.front);
    const more = cardsFor("").filter(x => x.kind === c.kind && x.topic !== c.topic && x.front !== c.front);
    const wrong = [];
    for (const x of [...shuffle(same), ...shuffle(more)]) if (wrong.length < 3 && !wrong.some(w => w.front === x.front)) wrong.push(x);
    const flip = c.kind === "thinker" || Math.random() < .5;
    return {card: c, ask: flip ? (c.kind === "thinker" ? "Who argued this?" : "Which term is this?") : "What does this mean?",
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
  const k = id + "/" + n, work = essays[k] = essays[k] || {text: PARTS.map(() => ""), ticks: []};
  const count = el("span", {class: "small soft"}), save = () => { store("essays", essays); count.textContent = plural(tokens(work.text.join(" ")).length, "word"); };
  const minutes = t.section === "ideas" && settings.board === "edexcel" ? 34 : settings.board === "aqa" ? 39 : 43;
  let left = minutes * 60, end = 0;
  const clock = el("span", {class: "clock"}), show = () => clock.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  const run = button("btn alt", () => {
    if (timer) { clearInterval(timer); timer = null; run.lastChild.textContent = "Carry on"; return; }
    if (!left) left = minutes * 60;
    end = Date.now() + left * 1000; run.lastChild.textContent = "Pause";
    timer = setInterval(() => { left = Math.max(0, Math.round((end - Date.now()) / 1000)); show(); if (!left) { clearInterval(timer); timer = null; run.lastChild.textContent = "Start again"; toast("Time's up"); } }, 500);
  }, icon("timer"), el("span", {}, "Start timer"));
  show(); save();
  main.append(el("div", {class: "narrow s-" + t.section}, el("a", {class: "back", href: "#write"}, icon("chevron-left"), "Essay practice"),
    el("p", {class: "small soft", style: "margin-bottom:6px"}, t.name), el("h1", {style: "font-size:clamp(1.4rem,4vw,1.9rem)"}, question(t, t.debates[n])),
    el("div", {class: "row", style: "margin-top:16px"}, clock, run, count),
    PARTS.map(([name, tip], i) => { const area = el("textarea", {rows: i % 4 ? "6" : "4", id: "p" + i, oninput: () => { work.text[i] = area.value; save(); }}); area.value = work.text[i] || "";
      return el("div", {class: "field"}, el("label", {for: "p" + i}, name), el("p", {class: "small soft"}, tip), area); }),
    el("section", {class: "sec"}, el("h2", {}, "Check your work"), CHECKS.map((c, i) => { const x = el("input", {type: "checkbox", onchange: () => { work.ticks[i] = x.checked; save(); }}); x.checked = !!work.ticks[i]; return el("label", {class: "tick"}, x, c); })),
    el("details", {class: "plan sec"}, el("summary", {}, "Show the model plan"), el("div", {}, clashes(t, n), t.examples.length > 0 && [el("h3", {}, "Examples you could use"), t.examples.map(([a, b]) => el("div", {class: "eg"}, el("b", {}, a), el("p", {class: "small"}, b)))])),
    el("div", {class: "row sec"}, button("btn", () => copy(question(t, t.debates[n]) + "\n\n" + work.text.filter(x => x.trim()).join("\n\n"), "Essay copied"), icon("copy"), "Copy essay"),
      button("btn alt", () => { if (confirm("Clear this essay and start again?")) { delete essays[k]; store("essays", essays); render(); } }, "Clear"))));
}

/* ---------------------------------------------------------------- router */
const TABS = [["today", "Today", "newspaper"], ["topics", "Topics", "landmark"], ["past", "Past news", "calendar-clock"], ["revise", "Revise", "graduation-cap"], ["folders", "Folders", "folder"]];
const HOME = {topic: "topics", folder: "folders", cards: "revise", quiz: "revise", terms: "revise", write: "revise", guide: "revise", exams: "revise", predict: "revise", models: "revise", links: "revise", checks: "revise", story: "today"};
const view = () => { const v = location.hash.slice(1).split("/"); return v[0] ? v : ["today"]; };
let turn = 0, cameFrom = null, here = location.hash;
const scrolls = {};
async function render() {
  const [name, a, b] = view(), mine = ++turn, live = () => mine === turn;
  stopSpeaking(); if (timer) { clearInterval(timer); timer = null; }
  const tab = HOME[name] || name;
  $("nav").replaceChildren(...TABS.map(([k, text, pic]) => el("a", {href: "#" + k, "aria-current": k === tab ? "page" : null}, icon(pic), text)));
  main.replaceChildren();
  await ({today: () => viewToday(live), topics: () => viewTopics(live), topic: () => viewTopic(live, a, b), past: () => viewPast(live), story: () => viewStory(live, a, b),
    folders: viewFolders, folder: () => viewFolder(+a), revise: viewRevise, cards: () => viewCards(a), quiz: () => viewQuiz(a), terms: () => viewTerms(a),
    write: () => viewWrite(a, b), guide: viewGuide, exams: viewExams, predict: () => viewPredict(live), models: viewModels, links: viewLinks, checks: viewChecks}[name] || (() => viewToday(live)))();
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
  if (!(view()[0] === "topic" && view()[2] != null)) scrollTo({top: y, behavior: "instant"});
});
addEventListener("storage", e => { if (e.key === "folders") { folders = tidy(load("folders", null)) || folders; if (view()[0].startsWith("folder")) render(); } });

const updated = new Date(today.updated);
$("date").textContent = "Updated " + updated.toLocaleString("en-GB", {weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
if (Date.now() - updated > 36 * 3600e3) { $("stale").textContent = "This page hasn't updated since then. Open the Actions tab on GitHub to see why."; $("stale").hidden = false; }
const down = today.status.filter(s => !s.ok).map(s => s.name);
$("foot").append(el("p", {}, "AI write-ups are checked four times but can still be wrong, so read the article before quoting it. Outlets have their own angles, so compare a few."),
  el("p", {}, "Loaded today: " + (today.status.filter(s => s.ok).map(s => s.name).join(", ") || "none") + "." + (down.length ? " Couldn't load: " + down.join(", ") + "." : "")));
render();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
