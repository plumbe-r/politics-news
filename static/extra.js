"use strict";
/* Read aloud, videos, the library, search, mock exams and small extras. Loaded before app.js, which starts everything. */

/* ---------------------------------------------------------- read aloud */
// Browsers go silent on long speech, so this speaks one short piece at a time and checks that each one really started.
const synth = window.speechSynthesis;
const setting = (name, empty) => { try { return JSON.parse(localStorage.getItem(name)) ?? empty; } catch { return empty; } };
let voices = [], reader = null;
function findVoices() {
  try { voices = synth.getVoices().filter(v => /^en\b/i.test(v.lang.replace("_", "-"))); } catch { voices = []; }
  // British first, then the more natural sounding ones
  const rank = v => (/GB/i.test(v.lang) ? 8 : 0) + (/natural|premium|enhanced|siri/i.test(v.name) ? 4 : 0) + (/google|online|daniel|serena|libby|sonia|ryan/i.test(v.name) ? 2 : 0) + (v.default ? 1 : 0);
  voices.sort((a, b) => rank(b) - rank(a));
  if (reader) reader.drawVoices();
}
if (synth) { findVoices(); synth.addEventListener?.("voiceschanged", findVoices); }

// Splits text at the ends of sentences, then at commas, so no piece takes more than about ten seconds
function pieces(text) {
  const plain = text.replace(/[*“”"]/g, "").replace(/ v (?=[A-Z])/g, " versus ").replace(/\s+/g, " ").trim(), done = [];
  const sentences = plain.split(/(?<=[.!?:;])\s+(?=[A-Z0-9'‘£$])/).reduce((list, s) => {     // don't break after "Dr." or an initial
    if (list.length && /(?:\b(?:Mr|Mrs|Ms|Dr|St|No|Prof|Sir)|\b[A-Z])\.$/.test(list.at(-1))) list[list.length - 1] += " " + s; else list.push(s);
    return list;
  }, []);
  for (const s of sentences) {
    let rest = s;
    while (rest.length > 170) {
      const near = Math.max(rest.lastIndexOf(", ", 165), rest.lastIndexOf(" – ", 165), rest.lastIndexOf(" and ", 160));
      const cut = near > 60 ? near + 1 : rest.lastIndexOf(" ", 165) > 0 ? rest.lastIndexOf(" ", 165) : 165;
      done.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
    }
    if (rest) done.push(rest);
  }
  return done.filter(p => /[\p{L}\p{N}]/u.test(p));
}

function closeReader() { if (reader) reader.close(); }
function openReader(title, blocks) {              // blocks: [text, element on the page]
  closeReader();
  const list = blocks.flatMap(([text, node], b) => pieces(text).map(p => ({text: p, node, b})));
  if (!list.length) return;
  let at = 0, playing = false, token = 0, tries = 0, begun = 0, heard = false, quietFor = 0, current = null, watch = null, wait = null, plainVoice = false, refused = 0;
  const speeds = [0.8, 1, 1.15, 1.3, 1.5, 1.75, 2];
  let speed = speeds.includes(setting("speed", 1)) ? setting("speed", 1) : 1;
  const note = el("p", {class: "small", role: "status", hidden: true}), where = el("span", {class: "small soft"}), bar = el("i");
  const pick = el("select", {"aria-label": "Voice", onchange: () => { plainVoice = false; store("voice", pick.value); again(); }});
  const rate = el("select", {"aria-label": "Speed", onchange: () => { speed = +rate.value; store("speed", speed); again(); }}, speeds.map(x => el("option", {value: x}, x + "x")));
  rate.value = String(speed);
  const small = (name, words, click) => { const b = button("round", click, icon(name)); b.setAttribute("aria-label", words); b.title = words; return b; };
  const main1 = small("pause", "Pause", () => playing ? pause() : play());
  const box = el("section", {class: "player", "aria-label": "Read aloud"},
    el("div", {class: "track"}, bar),
    el("div", {class: "playrow"}, el("div", {class: "now"}, el("b", {}, title), where),
      el("div", {class: "playbtns"}, small("skip-back", "Back a paragraph", () => jump(-1)), main1, small("skip-forward", "Forward a paragraph", () => jump(1)), small("x", "Close", () => close()))),
    el("div", {class: "playopts"}, pick, rate), note);

  const say = text => { note.textContent = text; note.hidden = !text; };
  function drawVoices() {
    const chosen = setting("voice", "");
    pick.replaceChildren(...(voices.length ? voices : [{name: "", lang: "", voiceURI: ""}]).map(v => el("option", {value: v.voiceURI}, v.name ? v.name.replace(/^Microsoft /, "").replace(/ - English.*$/, "").replace(/ Online \(Natural\)/, " (natural)") + (/GB/i.test(v.lang) ? "" : " · " + v.lang.slice(-2)) : "Standard voice")));
    pick.value = voices.some(v => v.voiceURI === chosen) ? chosen : pick.options[0].value;
  }
  function mark() {
    document.querySelectorAll(".reading").forEach(n => n.classList.remove("reading"));
    const p = list[at]; if (!p) return;
    bar.style.width = at / list.length * 100 + "%";
    const left = list.slice(at).reduce((n, x) => n + x.text.length, 0) / (15 * speed);
    where.textContent = left > 50 ? "About " + plural(Math.round(left / 60) || 1, "minute") + " left" : "Nearly finished";
    if (!p.node) return;
    p.node.classList.add("reading");
    const r = p.node.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 190) p.node.scrollIntoView({block: "center", behavior: "smooth"});
  }
  const face = () => { main1.replaceChildren(icon(playing ? "pause" : "play")); main1.setAttribute("aria-label", playing ? "Pause" : "Play"); main1.title = playing ? "Pause" : "Play"; };

  function speak() {
    const mine = ++token, p = list[at];
    if (!p) return finish();
    mark();
    const u = current = new SpeechSynthesisUtterance(p.text);      // kept in "current" because Chrome forgets ones nothing points to
    // After two failures, stop asking for a particular voice, then try any voice stored on the device
    const voice = plainVoice ? null : tries < 2 ? voices.find(v => v.voiceURI === pick.value) : tries < 3 ? voices.find(v => v.localService) : null;
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang.replace("_", "-") : "en-GB"; u.rate = speed;
    heard = false; quietFor = 0; begun = Date.now();
    u.onstart = () => { if (mine !== token) return; heard = true; if (tries > 1) { plainVoice = !voice; if (voice) pick.value = voice.voiceURI; } tries = 0; say(""); };   // keep whichever voice worked
    u.onend = () => { if (mine === token && playing) { if (!heard && Date.now() - begun < 150) { refused++; return retry(); } at++; speak(); } };
    u.onerror = e => { if (mine === token && playing) e.error === "not-allowed" ? (pause(), say("Your browser blocked the sound. Press play.")) : retry(); };
    try { synth.resume(); synth.speak(u); } catch { retry(); }
  }
  // Stops whatever is being said. Chrome needs a moment afterwards, but iPhones need speech to begin inside the tap itself
  function start() {
    clearTimeout(wait);
    if (synth.speaking || synth.pending) { token++; synth.cancel(); wait = setTimeout(speak, 90); } else speak();
  }
  function retry() {
    if (++tries > 4) { pause(); return say(refused > 3 ? "This browser won't read aloud, which is common inside other apps. Open the app in Chrome, Edge or Safari instead." : voices.length ? "No sound is coming out. Try another voice, check your volume, and on an iPhone check the silent switch." : "This device doesn't have a voice installed, or this browser can't use it. Try Chrome, Edge or Safari."); }
    token++; synth.cancel(); clearTimeout(wait); wait = setTimeout(speak, 150 * tries);
  }
  function check() {                                     // runs every second while playing
    if (!playing) return;
    const length = list[at] ? list[at].text.length : 0, gone = Date.now() - begun;
    if (!heard && gone > 4000) return retry();                             // asked to speak, but never started
    quietFor = !synth.speaking && !synth.pending ? quietFor + 1 : 0;
    if (heard && quietFor > 1) { at++; return start(); }                   // finished without telling us
    if (heard && gone > 7000 + length * 130 / speed) { at++; start(); }    // stuck part way through
  }
  function play() { if (at >= list.length) at = 0; playing = true; tries = refused = 0; say(""); face(); clearInterval(watch); watch = setInterval(check, 1000); start(); }
  function pause() { playing = false; token++; clearInterval(watch); clearTimeout(wait); synth.cancel(); face(); }
  function again() { if (playing) { tries = 0; start(); } mark(); }
  function jump(step) {
    const now = list[at] || list.at(-1), first = list.findIndex(p => p.b === now.b);
    // Going back returns to the start of this paragraph first, then to the one before
    const b = step > 0 ? list.find(p => p.b > now.b)?.b : at - first > 1 ? now.b : [...list].reverse().find(p => p.b < now.b)?.b ?? now.b;
    if (b == null) return;
    at = list.findIndex(p => p.b === b); again();
  }
  function finish() { playing = false; clearInterval(watch); at = list.length; face(); document.querySelectorAll(".reading").forEach(n => n.classList.remove("reading")); bar.style.width = "100%"; where.textContent = "Finished"; }
  function close() { pause(); document.querySelectorAll(".reading").forEach(n => n.classList.remove("reading")); box.remove(); document.body.classList.remove("listening"); reader = null; }
  reader = {close, drawVoices, get state() { return {at, playing, total: list.length, said: list.map(p => p.text)}; }};
  drawVoices(); document.body.append(box); document.body.classList.add("listening"); play();
}
addEventListener("pagehide", () => synth && synth.cancel());
// getBlocks is only called when the button is pressed, so the page is finished by then
const listenButton = (title, getBlocks) => button("btn alt", () => {
  if (!synth || !window.SpeechSynthesisUtterance) return toast("This browser can't read aloud. Open the app in Chrome, Edge or Safari.");
  if (!voices.length) findVoices();
  openReader(title, getBlocks());
}, icon("volume-2"), el("span", {}, "Listen"));
const readable = (root, what = "h1, h2, h3, h4, p, li, dt, dd") => [...root.querySelectorAll(what)]
  .filter(n => !n.closest("[hidden], .noread, button, .btn, nav, details:not([open]) > div") && !n.querySelector(".btn") && !n.parentElement.closest("li, p") && n.textContent.trim()).map(n => [n.textContent, n]);

/* -------------------------------------------------------------- videos */
const NO_VIDEOS = {groups: {}, new: []}, getVideos = () => getFile("videos.json", NO_VIDEOS);
function clip([id, title, channel], extra) {
  const frame = el("div", {class: "frame"}), watch = "https://www.youtube.com/watch?v=" + id;
  const go = button("poster", () => frame.replaceChildren(el("iframe", {src: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0", title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin"})),
    el("img", {src: "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg", alt: "", loading: "lazy", width: "320", height: "180", onerror: e => e.target.remove()}), el("span", {class: "playmark"}, icon("play")));
  go.setAttribute("aria-label", "Play video: " + title);
  frame.append(go);
  return el("article", {class: "clip"}, frame, el("h3", {}, title), el("p", {class: "small soft"}, [channel, extra].filter(Boolean).join(" · ")), el("p", {class: "small"}, out(watch, "Open on YouTube")));
}
async function viewVideos(live, id) {
  const v = await getVideos(); if (!live()) return;
  const pick = topicPick(id, x => location.hash = "#videos" + (x ? "/" + x : "")), fresh = v.new.filter(x => !byId[id] || x.topic === id);
  const show = [...(byId[id] ? [] : [["skills", "Exam technique"]]), ...topics.filter(t => !byId[id] || t.id === id).map(t => [t.id, t.name])].filter(([k]) => v.groups[k]?.length);
  main.append(toRevise(), el("h1", {}, "Videos"), el("p", {class: "lede"}, "Explainers from teachers, Parliament and big YouTube channels, sorted by topic. Links are checked every morning, but anything recorded before 2025 may have old examples in it."),
    el("div", {class: "tools"}, pick),
    fresh.length > 0 && el("section", {class: "sec"}, el("h2", {}, "New this week or so"), el("p", {class: "lede"}, "Picked out automatically from " + [...new Set(v.new.map(x => x.channel))].join(", ") + "."), el("div", {class: "clips"}, fresh.slice(0, 6).map(x => clip([x.id, x.title, x.channel], niceDate(x.day))))),
    show.length ? show.map(([k, name]) => el("section", {class: "sec s-" + (byId[k]?.section || "none")}, el("h2", {}, name), el("div", {class: "clips"}, v.groups[k].map(x => clip(x))))) : el("p", {class: "soft"}, "No videos could be loaded. Check your connection."));
}

/* ------------------------------------------------------------- library */
const getLibrary = () => getFile("library.json", {shelves: [], essays: [], compare: []});
const SHELF_ICON = {"elections-uk": "vote", "elections-us": "vote", pms: "door-closed", presidents: "star", "cases-uk": "scale", "cases-us": "gavel", "laws-uk": "scroll-text", "laws-us": "scroll-text", "groups-uk": "megaphone", "groups-us": "megaphone", stats: "chart-column", quotes: "quote", thinkers: "lightbulb", resignations: "door-closed", referendums: "vote", rebellions: "landmark", uspower: "star"};
const shelfClass = id => /us$|presidents|uspower/.test(id) ? "s-usa" : id === "thinkers" ? "s-ideas" : /cases|laws|pms|resign|rebel/.test(id) ? "s-uk-gov" : "s-uk-politics";
const entry = (x, open) => x.text ? el("details", {class: "plan", open}, el("summary", {}, x.name, el("span", {class: "role"}, x.detail)), el("div", {}, el("p", {}, rich(x.text)), x.use && el("p", {class: "verdict", style: "margin-bottom:0"}, el("b", {}, "Use it: "), rich(x.use))))
  : el("div", {class: "number"}, el("b", {}, x.name), el("p", {}, x.detail));
function viewLibrary() {
  main.append(toTopics(), el("h1", {}, "The library"), el("p", {class: "lede"}, "Evidence to drop into any essay. Each entry says what happened and how to use it."),
    el("div", {class: "grid two"}, shelves.map(([id, name, , n]) => el("a", {class: "topic " + shelfClass(id), href: "#library/" + id}, icon(SHELF_ICON[id] || "library"), el("b", {}, name), el("span", {}, n))),
      el("a", {class: "topic s-uk-politics", href: "#results"}, icon("trending-up"), el("b", {}, "Votes against seats"), el("span", {})), el("a", {class: "topic s-usa", href: "#compare"}, icon("git-compare"), el("b", {}, "UK and USA side by side"), el("span", {})), el("a", {class: "topic s-none", href: "#videos"}, icon("circle-play"), el("b", {}, "Videos"), el("span", {}, videoCount))));
}
async function viewShelf(live, id, n) {
  const shelf = (await getLibrary()).shelves.find(s => s.id === id); if (!live()) return;
  if (!shelf) return shelves.some(s => s[0] === id) ? main.append(toTopics("#library", "The library"), el("p", {class: "lede"}, "This couldn't be loaded. Check your connection.")) : void (location.hash = "#library");
  const box = el("div"), count = el("p", {class: "small soft", role: "status", style: "margin-bottom:14px"}), search = el("input", {type: "search", placeholder: "Search " + shelf.name, "aria-label": "Search " + shelf.name, oninput: () => draw()});
  const used = [...new Set(shelf.items.map(x => x.topic))], pick = used.length > 3 && el("select", {"aria-label": "Choose a topic", onchange: () => draw()}, el("option", {value: ""}, "All topics"), used.map(t => el("option", {value: t}, byId[t].name)));
  let newest = false;
  const order = /elections|pms|presidents|cases/.test(id) && button("btn alt", () => { newest = !newest; order.textContent = newest ? "Oldest first" : "Newest first"; draw(); }, "Newest first");
  const draw = () => {
    const q = tokens(search.value), hits = shelf.items.map((x, i) => [x, i]).filter(([x]) => (!pick || !pick.value || x.topic === pick.value) && q.every(w => [x.name, x.detail, x.text, x.use].join(" ").toLowerCase().includes(w)));
    if (newest) hits.reverse();
    count.textContent = plural(hits.length, "entry");
    box.replaceChildren(...hits.map(([x, i]) => entry(x, String(i) === n)));
  };
  draw();
  main.append(el("div", {class: "narrow " + shelfClass(id)}, toTopics("#library", "The library"), el("h1", {}, shelf.name), el("p", {class: "lede"}, shelf.intro), el("div", {class: "tools"}, search, pick, order,
    listenButton(shelf.name, () => shelf.items.map(x => [x.name + ". " + x.detail + ". " + x.text, null]))), count, box));
  if (n != null) box.querySelector("details[open]")?.scrollIntoView({block: "center"});
}
async function viewCompare(live) {
  const rows = (await getLibrary()).compare; if (!live()) return;
  main.append(toTopics("#library", "The library"), el("h1", {}, "UK and USA side by side"), el("p", {class: "lede"}, "The comparisons that come up most, with the reason each difference matters."),
    rows.map(([name, uk, us, why]) => el("section", {class: "box"}, el("h2", {}, name), el("div", {class: "pair"}, el("div", {class: "s-uk-politics"}, el("b", {}, "UK"), el("p", {}, uk)), el("div", {class: "s-usa"}, el("b", {}, "USA"), el("p", {}, us))), el("p", {class: "small"}, el("b", {}, "Why it matters: "), why))),
    el("div", {class: "row sec"}, el("a", {class: "btn alt", href: "#topic/comparative"}, "Comparative topic"), el("a", {class: "btn alt", href: "#questions/comparative"}, "Example questions")));
}
// A different thing to learn each day, the same for everyone
async function todaysBit() {
  const lib = await getLibrary(); if (!lib.shelves.length) return null;
  const n = Math.floor(Date.parse(today.day) / 864e5), from = id => { const s = lib.shelves.find(x => x.id === id), i = n * 7 % s.items.length; return [s, s.items[i], i]; };
  const big = from(["cases-us", "elections-uk", "presidents", "laws-uk", "cases-uk", "pms", "elections-us", "groups-uk"][n % 8]), number = from("stats")[1], quote = from("quotes")[1];
  return el("section", {class: "region"}, el("h2", {}, "Learn something today"), el("div", {class: "grid three"},
    el("a", {class: "box bit " + shelfClass(big[0].id), href: "#library/" + big[0].id + "/" + big[2]}, el("span", {class: "small soft"}, big[0].name), el("h3", {}, big[1].name), el("p", {}, big[1].detail)),
    el("a", {class: "box bit s-ideas", href: "#library/stats"}, el("span", {class: "small soft"}, "Number to know"), el("h3", {}, number.name), el("p", {}, number.detail)),
    el("a", {class: "box bit s-uk-gov", href: "#library/quotes"}, el("span", {class: "small soft"}, "Quote to use"), el("h3", {}, quote.name), el("p", {}, quote.detail))));
}

/* -------------------------------------------------------------- search */
let searchIndex = null;
async function buildSearch() {
  if (searchIndex) return searchIndex;
  const [lessons, lib, clips, stories] = await Promise.all([getLessons(), getLibrary(), getVideos(), withArchive(years)]);
  const list = [], add = (kind, title, sub, text, href, pic, cls) => list.push({kind, title, sub, text, href, pic, cls, low: title.toLowerCase(), all: (title + " " + sub + " " + text).toLowerCase()});
  for (const t of topics) {
    const cls = "s-" + t.section;
    add("Topics", t.name, "", "", "#topic/" + t.id, ICON[t.id], cls);
    (lessons?.[t.id] || []).forEach((l, i) => add("Lessons", l.title, t.name, l.text.concat(l.deep || []).join(" ").replace(/\*/g, ""), "#lesson/" + t.id + "/" + i, "graduation-cap", cls));
    Object.entries(t.terms).forEach(([a, b]) => add("Key terms", label(a), t.name, b, "#terms/" + t.id, "book-open", cls));
    Object.entries(t.thinkers).forEach(([a, b]) => add("Thinkers", a, t.name, b, "#topic/" + t.id, "lightbulb", cls));
    t.debates.forEach((d, i) => add("Essay plans", d, t.name, t.plans[i][0].flat().join(" "), "#topic/" + t.id + "/" + i, "pen-line", cls));
    questions[t.id].forEach((q, i) => add("Example questions", wording(q), t.name + " · " + TYPES[q[0]].slice(0, 2).join(", "), q[2], "#question/" + t.id + "/" + i, "file-check", cls));
    (clips.groups[t.id] || []).forEach(([, title, who]) => add("Videos", title, who || t.name, "", "#videos/" + t.id, "circle-play", cls));
  }
  for (const s of lib.shelves) s.items.forEach((x, i) => add("Library", x.name, s.name, (x.detail + ". " + x.text + " " + x.use).replace(/\*/g, ""), "#library/" + s.id + "/" + i, SHELF_ICON[s.id], shelfClass(s.id)));
  for (const p of people.list) add("People", p.name, p.role, (p.text || "") + " " + p.use, "#people/" + p.topic, "user-round", "s-" + byId[p.topic].section);
  for (const t of timelines) add("Timelines", t.title, plural(t.events.length, "event"), t.events.map(e => e.slice(0, 4).join(" ")).join(" "), "#timeline/" + t.id, "history", "s-" + t.section);
  for (const [id, [name, topic, , means]] of Object.entries(concepts)) add("Ideas in the news", name, byId[topic].name, means + " " + (lib.concepts?.[id]?.ask || ""), "#concept/" + id, "link", "s-" + byId[topic].section);
  for (const s of stories) add("News", s.title, niceDate(s.day), s.summary, storyHash(s), picture(s), tone(s));
  if (!lessons || !lib.shelves.length) return list;       // something didn't load, so try again next time
  return searchIndex = list;
}
const ORDER = ["Topics", "Ideas in the news", "Lessons", "Library", "Key terms", "Thinkers", "Essay plans", "People", "Timelines", "Example questions", "Videos", "News"];
function snippet(x, q) {
  const low = x.text.toLowerCase(), hit = Math.min(...q.map(w => low.indexOf(w)).filter(i => i >= 0)), from = Number.isFinite(hit) ? Math.max(0, low.lastIndexOf(" ", Math.max(0, hit - 50)) + 1) : 0;
  const part = (from ? "…" : "") + x.text.slice(from, from + 170) + (x.text.length > from + 170 ? "…" : "");
  const find = new RegExp("(" + q.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
  return part.split(find).map((p, i) => i % 2 ? el("mark", {}, p) : p);
}
async function viewSearch(live, words) {
  let start = ""; try { start = decodeURIComponent(words || ""); } catch {}
  const box = el("div"), status = el("p", {class: "small soft", role: "status", style: "margin-bottom:8px"}), open = new Set();
  const input = el("input", {type: "search", placeholder: "Try prorogation, Burke or Roe v Wade", "aria-label": "Search everything", value: start, oninput: () => { clearTimeout(input.t); input.t = setTimeout(draw, 130); }});
  main.append(el("h1", {}, "Search"), el("p", {class: "lede"}, "Lessons, cases, people, quotes, essay plans, videos and news since " + years.at(-1) + ", all at once."), el("form", {class: "tools", role: "search", onsubmit: e => { e.preventDefault(); draw(); input.blur(); }}, input), status, box);
  if (!start) input.focus({preventScroll: true});
  status.textContent = "Getting everything ready";
  const list = await buildSearch(); if (!live()) return;
  function draw() {
    if (!/^#search/.test(location.hash)) return;      // already leaving this page
    const q = tokens(input.value).filter(w => w.length > 1 || /\d/.test(w)); history.replaceState(null, "", "#search" + (input.value.trim() ? "/" + encodeURIComponent(input.value.trim()) : "")); here = location.hash;
    if (!q.length) { status.textContent = ""; return box.replaceChildren(el("p", {class: "small soft"}, "Or start with one of these:"), el("div", {class: "chips", style: "margin-top:10px"}, ["Parliamentary sovereignty", "Prorogation", "Thatcher", "Filibuster", "Human nature", "Reform UK", "Dobbs"].map(w => el("a", {href: "#search/" + encodeURIComponent(w), class: "s-uk-politics"}, w)))); }
    const whole = q.join(" "), score = x => (x.low === whole ? 60 : 0) + (x.low.startsWith(whole) ? 20 : 0) + (x.low.includes(whole) ? 15 : 0) + q.filter(w => x.low.includes(w)).length * 6 + (x.all.includes(whole) ? 4 : 0) - (["Videos", "News", "Example questions"].includes(x.kind) ? 14 : 0);
    const hits = list.filter(x => q.every(w => x.all.includes(w))).map(x => [score(x), x]);
    status.textContent = hits.length ? plural(hits.length, "result") : "Nothing found. Try one word, or a different spelling.";
    box.replaceChildren(...ORDER.map(kind => [kind, hits.filter(([, x]) => x.kind === kind).sort((a, b) => b[0] - a[0])]).filter(([, h]) => h.length).sort((a, b) => b[1][0][0] - a[1][0][0]).map(([kind, h]) => el("section", {class: "sec"}, el("h2", {}, kind),
      h.slice(0, open.has(kind) ? 60 : 4).map(([, x]) => el("a", {class: "hit " + x.cls, href: x.href}, icon(x.pic), el("div", {}, el("b", {}, x.title), el("span", {class: "small soft"}, x.sub), x.text && el("p", {class: "small"}, snippet(x, q))))),
      h.length > 4 && !open.has(kind) && button("quiet", () => { open.add(kind); draw(); }, "Show more (" + (Math.min(h.length, 60) - 4) + ")"))));
  }
  draw();
}

/* --------------------------------------------------------- mock exams */
const PAPERS = [
  ["e1", "Edexcel", "Paper 1", "UK politics and core ideas", 84], ["e2", "Edexcel", "Paper 2", "UK government and optional ideas", 84], ["e3", "Edexcel", "Paper 3A", "USA and comparative", 84],
  ["a1", "AQA", "Paper 1", "UK government and politics", 77], ["a2", "AQA", "Paper 2", "USA and comparative", 77], ["a3", "AQA", "Paper 3", "Political ideas", 77]];
const CORE = ["idea-liberalism", "idea-conservatism", "idea-socialism"];
function makeMock(id, idea) {
  const inSection = s => topics.filter(t => t.section === s).map(t => t.id), pol = inSection("uk-politics"), gov = inSection("uk-gov"), usa = inSection("usa").filter(t => t !== "comparative"), used = [];
  const ask = (type, from, n = 1) => shuffle(from.flatMap(t => questions[t].map((q, i) => [t, i, q]).filter(([, , q]) => q[0] === type))).filter(x => !used.includes(x[0] + x[1])).reduce((list, x) => {
    if (list.length < n && !(list.some(y => y[0] === x[0]) && from.length > 1)) { list.push(x); used.push(x[0] + x[1]); } return list; }, []).map(([t, i]) => ["q", t, i]);
  const source = paper => ["s", shuffle(sources.map((s, i) => [s, i]).filter(([s]) => paper.includes(s.topic)))[0][1]], optional = idea && !CORE.includes(idea) ? idea : "idea-feminism";
  // Each part: heading, marks for one answer, answers to give, the choice of questions
  return {
    e1: () => { const s = source(pol), left = pol.filter(t => t !== sources[s[1]].topic); return [["Section A: the source question", 30, 1, [s]], ["Section A: the essay", 30, 1, ask("E30", left, 2)], ["Section B: core ideas", 24, 1, ask("E24", CORE, 2)]]; },
    e2: () => { const s = source(gov), left = gov.filter(t => t !== sources[s[1]].topic); return [["Section A: the source question", 30, 1, [s]], ["Section A: the essay", 30, 1, ask("E30", left, 2)], ["Section B: " + byId[optional].name.toLowerCase(), 24, 1, ask("E24", [optional], 2)]]; },
    e3: () => [["Section A", 12, 1, ask("E12", ["comparative"], 2)], ["Section B: use a comparative theory", 12, 1, ask("E12T", ["comparative"], 1)], ["Section C", 30, 2, ask("E30", usa, 3)]],
    a1: () => [["Section A", 9, 3, ask("A9", pol.concat(gov), 3)], ["Section B: the extract", 25, 1, [source(pol.concat(gov))]], ["Section C", 25, 1, ask("A25", pol.concat(gov), 2)]],
    a2: () => [["Section A", 9, 3, ask("A9", usa.concat("comparative"), 3)], ["Section B", 25, 1, ask("A25", usa, 1)], ["Section C: comparative", 25, 1, ask("A25", ["comparative"], 2)]],
    a3: () => [["Section A", 9, 3, ask("A9", CORE.concat(optional), 3)], ["Section B: core ideas", 25, 1, ask("A25", CORE, 1)], ["Section C: " + byId[optional].name.toLowerCase(), 25, 1, ask("A25", [optional], 1)]]}[id]();
}
const mockText = (board, [kind, a, b]) => kind === "s" ? (board === "AQA" ? "Analyse, evaluate and compare the arguments in the extract for and against the view that " + sources[a].view + "." : "Using the source, evaluate the view that " + sources[a].view + ". Use the source and your own knowledge, and consider this view and the alternative to it in a balanced way.") : wording(questions[a][b]);
const mockLink = ([kind, a, b]) => kind === "s" ? "#source/" + a : "#question/" + a + "/" + b;
const validMock = m => m && PAPERS.some(p => p[0] === m.id) && Array.isArray(m.parts) && m.parts.every(p => Array.isArray(p[3]) && p[3].every(([k, a, b]) => k === "s" ? sources[a] : questions[a]?.[b]));
function viewMock() {
  let m = setting("mock", null); if (!validMock(m)) m = null;
  const save = () => store("mock", m);
  if (!m) {
    let idea = setting("idea", "idea-feminism"); if (!byId[idea] || CORE.includes(idea)) idea = "idea-feminism";
    const pick = el("select", {"aria-label": "Your optional idea", onchange: () => { idea = pick.value; store("idea", idea); }}, topics.filter(t => t.section === "ideas" && !CORE.includes(t.id)).map(t => el("option", {value: t.id}, t.name))); pick.value = idea;
    return main.append(toRevise(), el("h1", {}, "Mock exams"), el("p", {class: "lede"}, "Builds a two-hour practice paper with the same sections, marks and choices as the real one. The questions were written for this app and change every time."),
      el("label", {class: "field", style: "display:block;margin:0 0 24px"}, el("span", {class: "small soft", style: "display:block;margin-bottom:6px"}, "Your optional idea (used in Edexcel Paper 2 and AQA Paper 3)"), pick),
      ["Edexcel", "AQA"].map(board => el("section", {class: "region"}, el("h2", {}, board), el("div", {class: "grid three"}, PAPERS.filter(p => p[1] === board).map(([id, , name, about, marks]) => el("button", {type: "button", class: "panel", onclick: () => { m = {id, parts: makeMock(id, idea), text: {}, chosen: {}, left: 7200, end: 0}; save(); render(); scrollTo(0, 0); }}, icon("clipboard-list"), el("h3", {}, name), el("p", {}, about + ". " + marks + " marks, 2 hours.")))))),
      el("p", {class: "small soft"}, "Two AQA sections use an extract in the real exam where this gives you an essay question instead. Nothing is marked for you, but each question links to help you can check yourself against."));
  }
  const [, board, name, about, marks] = PAPERS.find(p => p[0] === m.id), clock = el("span", {class: "clock"});
  const show = () => { if (m.end) { m.left = Math.max(0, Math.round((m.end - Date.now()) / 1000)); if (!m.left) { m.end = 0; save(); toast("Time's up. Pens down."); draw(); } } const h = Math.floor(m.left / 3600); clock.textContent = h + ":" + String(Math.floor(m.left / 60) % 60).padStart(2, "0") + ":" + String(m.left % 60).padStart(2, "0"); };
  const run = button("btn", () => { if (m.end) { show(); m.end = 0; } else { if (!m.left) m.left = 7200; m.end = Date.now() + m.left * 1000; } save(); draw(); }, "Start");
  const draw = () => { run.textContent = m.end ? "Pause" : m.left < 7200 && m.left ? "Carry on" : "Start the clock"; clearInterval(timer); timer = m.end ? setInterval(show, 500) : null; };
  let help = !!m.done; const answers = el("div");
  const body = () => answers.replaceChildren(...m.parts.map(([title, each, need, choice], p) => el("section", {class: "sec"}, el("h2", {}, title), el("p", {class: "small soft", style: "margin:-6px 0 12px"}, (choice.length > need ? "Answer " + need + " of these " + choice.length + ". " : need > 1 ? "Answer all " + need + ". " : "") + each + " marks" + (need > 1 ? " each" : "") + ", about " + Math.round(each * 120 / marks * need) + " minutes" + (need > 1 ? " in total" : "") + "."),
    choice.map((q, i) => {
      const k = p + "-" + i, area = el("textarea", {rows: "8", "aria-label": "Your answer to " + title + " question " + (i + 1), placeholder: "Write or plan here, or do it on paper", oninput: () => { m.text[k] = area.value; save(); n.textContent = plural(tokens(area.value).length, "word"); }}), n = el("span", {class: "small soft"}, m.text[k] ? plural(tokens(m.text[k]).length, "word") : "");
      area.value = m.text[k] || "";
      return el("details", {class: "plan", open: choice.length <= need || !!m.text[k]}, el("summary", {}, mockText(board, q)), el("div", {}, q[0] === "s" && el("div", {class: "box source", style: "margin:0 0 14px"}, sources[q[1]].text.map(x => el("p", {}, x))), area, el("div", {class: "row", style: "margin-top:8px"}, n, help && el("a", {class: "btn alt", href: mockLink(q)}, "See help for this question"))));
    }))));
  body(); draw(); show();
  main.append(el("div", {class: "narrow"}, toRevise(), el("p", {class: "small soft"}, board + " " + name + " · " + marks + " marks"), el("h1", {}, about), el("div", {class: "examclock"}, clock, run),
    answers, el("div", {class: "row sec"}, button("btn", () => { if (m.end) { show(); m.end = 0; } m.done = help = true; save(); draw(); body(); toast("Help is now linked under each question"); }, "I've finished"),
      button("btn alt", () => copy(m.parts.flatMap(([title, , , choice], p) => choice.map((q, i) => m.text[p + "-" + i]?.trim() ? mockText(board, q) + "\n\n" + m.text[p + "-" + i] : "").filter(Boolean)).join("\n\n---\n\n"), "Answers copied"), icon("copy"), "Copy my answers"),
      button("btn alt", () => { if (confirm("Throw this paper away and choose another?")) { m = null; localStorage.removeItem("mock"); render(); } }, "New paper")), el("p", {class: "small soft", style: "margin-top:14px"}, "Saved on this device as you type. Compare your answers with the ", el("a", {href: "#marks"}, "mark schemes"), " and ", el("a", {href: "#models"}, "model answers"), ".")));
}

/* ------------------------------------------------------ small extras */
const SIZES = [100, 112, 125];
let size = SIZES.includes(setting("size", 100)) ? setting("size", 100) : 100;
document.documentElement.style.fontSize = size + "%";
function headerTools() {
  const text = button("round", () => { size = SIZES[(SIZES.indexOf(size) + 1) % SIZES.length]; document.documentElement.style.fontSize = size + "%"; store("size", size); toast(["Normal", "Large", "Extra large"][SIZES.indexOf(size)] + " text"); }, icon("a-large-small"));
  text.setAttribute("aria-label", "Change text size"); text.title = "Text size";
  const find = el("a", {class: "find", href: "#search"}, icon("search"), el("span", {}, "Search everything"));
  find.setAttribute("aria-label", "Search everything");
  $("tools").append(find, text);
  addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = "#search"; } });
}
// The lesson to go back to: the last one opened, or the one after it once that's done
function carryOn() {
  const last = setting("last", null); if (!last || !course[last[0]]?.[last[1]]) return null;
  let [id, n] = last;
  if (lessonsDone.includes(lessonKey(id, n))) { n = course[id].findIndex((_, i) => !lessonsDone.includes(lessonKey(id, i))); if (n < 0) return null; }
  return el("a", {class: "resume s-" + byId[id].section, href: "#lesson/" + id + "/" + n}, icon("graduation-cap"), el("span", {}, el("span", {class: "small soft"}, "Carry on where you left off"), el("b", {}, course[id][n][0])), icon("arrow-right"));
}

/* ------------------------------------------------- election results */
const PARTY = {Con: ["Conservative", "usa"], Lab: ["Labour", "gov"], Lib: ["Liberals and Lib Dems", "idea"], Green: ["Greens", "pol"], Dem: ["Democrat", "usa"], Rep: ["Republican", "gov"], Reform: ["Reform UK", "soft"], SNP: ["SNP", "soft"], UKIP: ["UKIP", "soft"]};
const named = (b, words) => { b.setAttribute("aria-label", words); b.title = words; return b; };
async function viewResults(live, country, year) {
  const all = (await getLibrary()).results; if (!live()) return;
  if (!all) return main.append(toTopics("#library", "The library"), el("p", {class: "lede"}, "This couldn't be loaded. Check your connection."));
  country = country === "US" ? "US" : "UK"; try { year = decodeURIComponent(year || ""); } catch { year = ""; }
  const list = all[country], at = Math.max(0, list.findIndex(x => x[0] === year)) || (list[0][0] === year ? 0 : list.length - 1), [when, turnout, total, parties] = list[at];
  const go = y => { location.replace("#results/" + country + "/" + encodeURIComponent(y)); };
  const pick = el("select", {"aria-label": "Choose an election", onchange: () => go(pick.value)}, list.map(x => el("option", {value: x[0]}, x[0]))); pick.value = when;
  const seatWord = country === "US" ? "Electoral College votes" : "seats", row = (name, value, tone) => el("div", {class: "barrow"}, el("span", {class: "small"}, name), el("i", {class: "meter"}, el("u", {style: "width:" + value + "%;background:var(--" + tone + ")"})), el("b", {}, (+value).toFixed(1) + "%"));
  const gaps = parties.map(([p, v, s]) => [p, s / total * 100 - v]).sort((a, b) => b[1] - a[1]), full = p => PARTY[p]?.[0] || p, they = p => ({Con: "The Conservatives", Dem: "The Democrats", Rep: "The Republicans", Lib: +when.slice(-4) < 1990 ? "The Liberals" : "The Lib Dems", Green: "The Greens", SNP: "The SNP"}[p] || full(p)), best = parties.reduce((a, b) => b[2] > a[2] ? b : a), most = parties.reduce((a, b) => b[1] > a[1] ? b : a);
  const need = Math.floor(total / 2) + 1, mentions = (await getLibrary()).shelves.find(s => s.id === (country === "US" ? "elections-us" : "elections-uk")), story = mentions.items.findIndex(x => x.name === when || x.name.replace("February", "Feb").replace("October", "Oct") === when);
  main.append(toTopics("#library", "The library"), el("h1", {}, "Votes against seats"), el("p", {class: "lede"}, country === "UK" ? "What each party won at every general election since 1945, and what it would have won if seats matched votes." : "The popular vote and the Electoral College at every presidential election since 1960."),
    el("div", {class: "row", style: "margin-bottom:20px"}, segment("Choose a country", [["UK", "UK"], ["US", "USA"]], country, c => location.replace("#results/" + c)),
      at > 0 && named(button("round", () => go(list[at - 1][0]), icon("chevron-left")), "Previous election"), pick, at + 1 < list.length && named(button("round flip", () => go(list[at + 1][0]), icon("chevron-left")), "Next election")),
    el("section", {class: "box"}, el("h2", {}, when + ": " + (best[2] >= need ? full(best[0]) + (country === "UK" ? " majority" : " win") : "nobody won a majority")),
      parties.map(([p, v, s]) => el("div", {class: "party"}, el("h3", {}, full(p)), row("Votes", v, PARTY[p]?.[1] || "soft"), row(country === "US" ? "Electors" : "Seats", s / total * 100, PARTY[p]?.[1] || "soft"),
        el("p", {class: "small soft"}, s + " " + seatWord + ". If they matched votes: about " + Math.round(total * v / 100) + "."))),
      el("p", {class: "verdict", style: "margin:14px 0 0"}, el("b", {}, "What it shows: "), (best !== most ? they(most[0]) + " won the most votes and still lost. " : "") + they(gaps[0][0]) + " gained most from the system, with a share of " + seatWord + " " + gaps[0][1].toFixed(0) + " points above its share of votes. " + they(gaps.at(-1)[0]) + " lost most, by " + Math.abs(gaps.at(-1)[1]).toFixed(0) + " points."),
      turnout && el("p", {class: "small", style: "margin-top:12px"}, "Turnout: " + turnout + "%"),
      story >= 0 && el("p", {class: "small", style: "margin-top:8px"}, el("a", {href: "#library/" + mentions.id + "/" + story}, "Why it happened"))),
    country === "UK" && el("section", {class: "sec"}, el("h2", {}, "Turnout since 1945"), el("div", {class: "columns", role: "img", "aria-label": "Turnout fell from " + list[1][1] + "% in 1950 to " + list.at(-1)[1] + "% in 2024"}, list.map(x => el("span", {class: x[0] === when ? "on" : "", title: x[0] + ": " + x[1] + "%"}, el("i", {style: "height:" + (x[1] - 40) * 2 + "%"})))), el("p", {class: "small soft"}, "1945 on the left, 2024 on the right. The bars start at 40%, so the changes look bigger than they are.")),
    el("p", {class: "small soft sec"}, "Rounded figures. Smaller parties are left out, so the totals don't reach 100%. Under a proportional system people would probably vote differently, so “if they matched votes” is only a guide."));
}

/* ------------------------------------------------------- quick games */
async function viewTrue(live, id) {
  const every = (await getLibrary()).truefalse || []; if (!live()) return;
  let list = [], at = 0, right = 0; const box = el("div", {class: "narrow"}), start = () => { list = shuffle(every.filter(x => !byId[id] || x[3] === id)).slice(0, 10); at = right = 0; draw(); };
  const draw = () => {
    if (!list.length) return box.replaceChildren(el("p", {class: "soft"}, "Nothing here yet."));
    if (at >= list.length) return box.replaceChildren(el("div", {class: "box"}, el("h2", {}, "You got " + right + " out of " + list.length), el("p", {}, right === list.length ? "Nothing fooled you." : "These are mistakes that cost marks every year, so it's better to make them here."), el("div", {class: "row"}, button("btn", start, "Go again"))));
    const [answer, claim, why, topic] = list[at], result = el("div", {role: "status"}), choose = said => () => {
      [...opts.children].forEach(b => b.disabled = true); const ok = said === answer; right += ok; record(topic, ok); opts.children[answer ? 0 : 1].className = "right"; if (!ok) opts.children[said ? 0 : 1].className = "wrong";
      const next = button("btn", () => { at++; draw(); }, at + 1 < list.length ? "Next" : "See score"); result.append(el("p", {class: "verdict"}, el("b", {}, (ok ? "Correct. " : "Not quite. ") + (answer ? "It's true. " : "It's false. ")), rich(why)), next); next.focus(); };
    const opts = el("div", {class: "opts pairopts"}, button("", choose(true), "True"), button("", choose(false), "False"));
    box.replaceChildren(el("div", {class: "track"}, el("i", {style: "width:" + at / list.length * 100 + "%"})), el("p", {class: "small soft"}, byId[topic].name), el("h2", {style: "margin:6px 0 4px"}, rich(claim)), opts, result);
  };
  main.append(toRevise(), el("div", {class: "bar"}, el("h1", {}, "True or false"), topicPick(id, v => location.hash = "#truefalse" + (v ? "/" + v : ""))), box); start();
}
async function viewOrder(live) {
  const lib = await getLibrary(); if (!live()) return;
  const events = lib.shelves.filter(s => /^(cases|laws|referendums|rebellions|resignations|elections)/.test(s.id)).flatMap(s => s.items.map((x, i) => ({name: x.name.replace(/, [^,]*\d{4}.*$/, ""), year: +(x.name.match(/\d{4}/) || [0])[0], detail: x.detail, href: "#library/" + s.id + "/" + i, us: s.id.endsWith("us"), election: s.id.startsWith("elections")}))).filter(x => x.year && !/\d{4}/.test(x.name) && !x.election);
  let side = "uk", set = [], done = []; const box = el("div", {class: "narrow"}), tabs = el("div");
  const start = () => { done = []; set = []; for (const x of shuffle(events.filter(e => e.us === (side === "us")))) if (set.length < 5 && !set.some(y => Math.abs(y.year - x.year) < 3 || y.name === x.name)) set.push(x); draw(); };
  const draw = wrong => {
    tabs.replaceChildren(segment("Choose a country", [["uk", "UK"], ["us", "USA"]], side, s => { side = s; start(); }));
    const right = [...set].sort((a, b) => a.year - b.year), over = done.length === set.length;
    box.replaceChildren(...(done.length ? [line(done.map(x => ({when: String(x.year), title: x.name, href: over ? x.href : null, text: x.detail})))] : []),
      over ? el("div", {class: "row sec"}, el("b", {}, "All in order."), button("btn", start, "Another set")) : el("div", {}, el("p", {class: "soft", role: "status"}, wrong ? "Something else came first. Try again." : done.length ? "What came next?" : "Which came first?"),
        el("div", {class: "opts"}, set.filter(x => !done.includes(x)).map(x => button("", () => { if (x === right[done.length]) { done.push(x); if (done.length === set.length - 1) done.push(right.at(-1)); draw(); } else draw(true); }, el("b", {}, x.name), el("span", {class: "role"}, x.detail))))));
  };
  main.append(toRevise(), el("h1", {}, "Put them in order"), el("p", {class: "lede"}, "Knowing what came first helps you explain causes. Tap the earliest event, then the next."), el("div", {style: "margin-bottom:18px"}, tabs), box); start();
}
async function viewFix(live) {
  const list = (await getLibrary()).paragraphs || []; if (!live()) return;
  main.append(el("div", {class: "narrow"}, toRevise(), el("h1", {}, "Fix the paragraph"), el("p", {class: "lede"}, "Each of these would score badly. Work out why before you look, then compare it with a stronger version. All of them were written for this app."),
    list.map((p, i) => { const bad = el("div", {hidden: true}, el("h3", {}, "What's wrong with it"), el("ul", {class: "plainlist", style: "margin:8px 0 14px"}, p.problems.map(x => el("li", {}, x)))), good = el("div", {hidden: true}, el("h3", {}, "A stronger version"), el("p", {class: "why", style: "margin-top:8px"}, rich(p.better)));
      const show = button("btn alt", () => { if (bad.hidden) { bad.hidden = false; show.textContent = "Show a stronger version"; } else { good.hidden = false; show.hidden = true; } }, "What's wrong with it?");
      return el("section", {class: "box s-" + byId[p.topic].section}, el("p", {class: "small soft"}, "Paragraph " + (i + 1) + " · " + byId[p.topic].name), el("h2", {}, p.question), el("p", {}, p.weak), el("div", {style: "margin-top:16px"}, bad, good, show)); })));
}

/* ------------------------------------------ tap a word for its meaning */
let meanings = null;
function meaningOf(word) {
  if (!meanings) { meanings = {}; for (const t of topics) for (const [a, b] of Object.entries(t.terms)) for (const name of [label(a), a.replace(/ \(.*\)$/, "")]) meanings[name.toLowerCase()] ??= [label(a), b]; }
  const w = word.toLowerCase().replace(/[.,:;]$/, ""); return meanings[w] || meanings[w.replace(/ies$/, "y")] || meanings[w.replace(/s$/, "")] || meanings[w + "s"];
}
function explain(word, found) {
  const tip = el("div", {class: "meaning", role: "note", hidden: true}, el("b", {}, found[0]), " " + found[1]), b = button("term-link", () => { tip.hidden = !tip.hidden; b.setAttribute("aria-expanded", String(!tip.hidden)); }, word);
  b.setAttribute("aria-expanded", "false"); return [b, tip];
}
// A lesson paragraph, with key terms you can tap. Each meaning opens under its paragraph
function lessonPart(text) {
  const tips = [], p = el("p", {}, rich(text).map(x => { if (!(x instanceof Element) || x.tagName !== "B") return x; const f = meaningOf(x.textContent); if (!f) return x; const [b, tip] = explain(x.textContent, f); tips.push(tip); return b; }));
  return [p, ...tips];
}

/* ------------------------------------------------ what a story affects */
const conceptTone = id => "s-" + byId[concepts[id][1]].section;
const conceptLink = (id, text) => el("a", {href: "#concept/" + id, class: conceptTone(id)}, text || concepts[id][0]);
const whyLinked = (texts, side, [id, n]) => typeof n === "number" ? texts[id]?.why[side]?.[n] : texts[id]?.other[n];
function conceptChips(s, most) {
  const list = (s.affects || []).filter(x => concepts[x[0]]).slice(0, most);
  return list.length > 0 && el("ul", {class: "ideas", "aria-label": "What this affects"}, list.map(([id]) => el("li", {}, conceptLink(id))));
}
function affectsBox(s, texts) {
  const list = (s.affects || []).filter(x => concepts[x[0]]);
  if (!list.length || !texts) return null;
  const said = new Set();
  return el("section", {class: "sec", id: "affects"}, el("h2", {}, "What this affects"), el("p", {class: "lede"}, "The course ideas this story connects to, and why."),
    list.map(x => { const [id, , quote] = x, [name, topic, lesson, means] = concepts[id];
      return el("div", {class: "box affect " + conceptTone(id)}, el("h3", {}, conceptLink(id)), el("p", {class: "small soft"}, means),
        el("p", {}, whyLinked(texts, s.region, x) || ""),
        !said.has(quote || s.title) && said.add(quote || s.title) && el("p", {class: "from-story"}, el("b", {}, "In this story: "), quote || s.title),
        texts[id] && el("p", {class: "small"}, el("b", {}, "Ask yourself: "), texts[id].ask),
        el("p", {class: "small"}, el("a", {href: "#lesson/" + topic + "/" + lesson}, "Lesson: " + course[topic][lesson][0]), " · ", el("a", {href: "#concept/" + id}, "More stories like this"))); }),
    el("p", {class: "small soft", style: "margin-top:10px"}, "Matched by the words in the story, using explanations written for this app. Decide for yourself how strong each link is."));
}
// Buttons at the top of a long story that jump to each part
function storyMap(top, left) {
  const parts = [...left.querySelectorAll(":scope > section > h2")]; if (parts.length < 4) return;
  const words = left.innerText.trim().split(/\s+/).length;
  top.append(el("p", {class: "small soft"}, "About " + plural(Math.max(1, Math.round(words / 220)), "minute") + " to read all of it"),
    el("div", {class: "jump still noread", role: "navigation", "aria-label": "Parts of this story"}, parts.map(h => button("", () => h.scrollIntoView({behavior: "smooth", block: "start"}), h.textContent.replace(/^The background: .*/, "Background")))));
}
function conceptStrip(list) {
  const count = {}; for (const s of list) for (const [id] of s.affects || []) if (concepts[id]) (count[id] ||= []).push(s);
  const top = Object.entries(count).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  return top.length > 2 && el("section", {class: "region"}, el("h2", {}, "What today's news affects"), el("p", {class: "lede"}, "The ideas that come up most in today's stories."),
    el("div", {class: "ideabars"}, top.map(([id, s]) => el("a", {href: "#concept/" + id, class: conceptTone(id)}, el("span", {}, concepts[id][0]), el("i", {}, el("u", {style: "width:" + s.length / top[0][1].length * 100 + "%"})), el("b", {}, plural(s.length, "story"))))),
    el("p", {style: "margin-top:14px"}, el("a", {href: "#concepts"}, "All ideas")));
}
function viewConcepts() {
  main.append(toTopics(), el("h1", {}, "Ideas in the news"), el("p", {class: "lede"}, "The ideas examiners want to see you use. Pick one to see what it means and every story that affects it."),
    [["UK politics", "uk-politics"], ["UK government", "uk-gov"], ["USA and comparing", "usa"]].map(([name, sec]) => el("section", {class: "sec"}, el("h2", {}, name),
      el("div", {class: "grid two"}, Object.entries(concepts).filter(([, c]) => byId[c[1]].section === sec).map(([id, [n, , , means]]) => el("a", {class: "box bit " + conceptTone(id), href: "#concept/" + id}, el("h3", {}, n), el("p", {class: "small"}, means)))))));
}
async function viewConcept(live, id, side) {
  if (!concepts[id]) return void (location.hash = "#concepts");
  const [name, topic, lesson, means] = concepts[id], [lib, all] = await Promise.all([getLibrary(), withArchive(years)]); if (!live()) return;
  const info = lib.concepts?.[id], every = all.filter(s => (s.affects || []).some(x => x[0] === id)).sort((a, b) => b.day.localeCompare(a.day));
  const both = every.some(s => s.region === "uk") && every.some(s => s.region === "us"), hits = every.filter(s => !both || !["uk", "us"].includes(side) || s.region === side);
  const reasons = info ? [...new Set(["uk", "us"].flatMap(r => info.why[r]).concat(Object.values(info.other)))] : [];
  const term = meaningOf(name), box = el("div"); let shown = 12;
  const draw = () => box.replaceChildren(...hits.slice(0, shown).map(s => { const x = s.affects.find(y => y[0] === id), why = lib.concepts && whyLinked(lib.concepts, s.region, x);
    return el("a", {class: "hit " + tone(s), href: storyHash(s)}, icon(picture(s)), el("div", {}, el("b", {}, s.title), el("span", {class: "small soft"}, niceDate(s.day) + " · " + s.region.toUpperCase().replace("US", "USA")), why && el("p", {class: "small"}, why))); }),
    hits.length > shown ? button("btn alt", () => { shown += 20; draw(); }, "Show more (" + (hits.length - shown) + " left)") : "");
  draw();
  main.append(el("div", {class: "narrow " + conceptTone(id)}, toTopics("#concepts", "Ideas in the news"), el("h1", {}, name), el("p", {class: "lede"}, means),
    info && el("div", {class: "box"}, el("h2", {}, "Ask this about any story"), el("p", {}, info.ask)),
    reasons.length > 0 && el("section", {class: "sec"}, el("h2", {}, "How the news affects it"), el("ul", {class: "plainlist"}, reasons.map(r => el("li", {}, r)))),
    el("div", {class: "row sec"}, el("a", {class: "btn", href: "#lesson/" + topic + "/" + lesson}, icon("graduation-cap"), "Lesson: " + course[topic][lesson][0]), el("a", {class: "btn alt", href: "#questions/" + topic}, "Example questions"),
      listenButton(name, () => [[name + ". " + means, null], ...reasons.map(r => [r, null])])),
    el("section", {class: "sec"}, el("h2", {}, plural(hits.length, "story") + (hits.length ? " since " + hits.at(-1).day.slice(0, 4) : "")),
      both && el("div", {style: "margin-bottom:14px"}, segment("Choose a country", [["all", "All"], ["uk", "UK"], ["us", "USA"]], ["uk", "us"].includes(side) ? side : "all", v => location.replace("#concept/" + id + (v === "all" ? "" : "/" + v)))), box)));
}
// Real stories: which idea does each one connect to?
async function viewConnect(live) {
  const [lib, all] = await Promise.all([getLibrary(), getBank()]); if (!live()) return;
  const usable = all.filter(s => s.affects?.length && s.affects[0][2]); let list = [], at = 0, right = 0; const box = el("div", {class: "narrow"});
  const start = () => { list = shuffle(usable.slice(-60)).slice(0, 8); at = right = 0; draw(); };
  const draw = () => {
    if (!list.length) return box.replaceChildren(el("p", {class: "soft"}, "There aren't any linked stories yet. Try again after the next update."));
    if (at >= list.length) return box.replaceChildren(el("div", {class: "box"}, el("h2", {}, "You got " + right + " out of " + list.length), el("p", {}, "Linking news to ideas like this is what turns a fact into analysis."), el("div", {class: "row"}, button("btn", start, "Go again"))));
    const s = list[at], linked = s.affects.map(x => x[0]), best = s.affects[0], same = Object.keys(concepts).filter(i => !linked.includes(i) && (s.region === "uk" ? /^uk/ : /^us/).test(concepts[i][1]));
    const choices = shuffle([best[0], ...shuffle(same).slice(0, 3)]), result = el("div", {role: "status"});
    const opts = el("div", {class: "opts"}, choices.map(id => button("", () => {
      [...opts.children].forEach(b => b.disabled = true); const ok = id === best[0]; right += ok; record(concepts[best[0]][1], ok);
      opts.children[choices.indexOf(best[0])].className = "right"; if (!ok) opts.children[choices.indexOf(id)].className = "wrong";
      const next = button("btn", () => { at++; draw(); }, at + 1 < list.length ? "Next" : "See score");
      result.append(el("p", {class: "verdict"}, el("b", {}, ok ? "Correct. " : "The strongest link is " + concepts[best[0]][0].toLowerCase() + ". "), whyLinked(lib.concepts || {}, s.region, best) || ""), el("p", {class: "small", style: "margin:0 0 14px"}, el("a", {href: storyHash(s)}, "Read the story")), next); next.focus();
    }, concepts[id][0])));
    box.replaceChildren(el("div", {class: "track"}, el("i", {style: "width:" + at / list.length * 100 + "%"})), el("p", {class: "small soft"}, niceDate(s.day) + " · " + s.links[0].outlet), el("h2", {style: "margin:6px 0"}, s.title), el("p", {}, best[2]), el("p", {class: "small soft", style: "margin-top:12px"}, "Which idea does this connect to most?"), opts, result);
  };
  main.append(toRevise(), el("h1", {}, "What does it affect?"), el("p", {class: "lede"}, "Real stories from the last few weeks."), box); start();
}
