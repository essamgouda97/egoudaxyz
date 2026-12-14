---
title: 'Mizan: AI data visual layer'
date: '2026-04-06'
updated: '2026-12-13'
description: 'A civic transparency site for Egypt’s economy — budget, debt, prices, the pound, the law — run by AI agents that cite every number and check each other.'
tags: [mizan, civic-tech, egypt, open-data]
---

> الإِسْنَادُ مِنَ الدِّينِ، وَلَوْلَا الإِسْنَادُ لَقَالَ مَنْ شَاءَ مَا شَاءَ
>
> — عبد الله بن المبارك (ت. 181 هـ / 797 م)

> "The isnad is part of the religion; were it not for the isnad, whoever wished would say whatever they wished."
>
> — Abdullah ibn al-Mubarak (d. 181 AH / 797 CE)

The isnad tradition is simple: every claim must have a chain of sources. No chain, no trust.

1,400 years ago, Islamic scholars solved the misinformation problem. They didn't trust what someone said — they asked *who told you, and who told them*. A hadith without a chain of narrators was worthless. The chain was the proof.

That principle is the backbone of [Mizan](https://mizanmasr.com).

## The problem

Egyptian government data exists. Budget numbers, debt figures, prices, exchange rates, the text of the law. But it's scattered across government PDFs, JavaScript-rendered portals, and websites that change without notice. No APIs. No structured formats. No single place to look. No chain of custody for the numbers.

Mizan (ميزان — "scales") makes it visible. All cited. Arabic and English.

## Rebuilt from scratch

The first version was a Next.js app on a hosted database, with a data agent filling 26 tables. It worked, but it was a dashboard — and every dashboard needs someone to keep feeding it.

So in December 2026 I threw it away and started again. The new Mizan is one page that grows on its own. It runs on a server in my house. No hosted backend, no monthly bill.

The home page is a tree of questions — the "Bloom". Five big ones sit at the root: where does Egypt's money go, where do its dollars come from, how much does it owe, how fast are prices rising, and how many people can't find work. Every answer is a chart of official data and a short caption in both languages. Every answer opens new questions. Money questions open as a flowing ribbon that splits the way the money does.

## How a question grows

Four times a day, the agents wake up:

1. **Fetch** — pull fresh series from the World Bank and IMF APIs. If an API is down, keep the last good copy.
2. **Pick** — the planner looks at the tree and picks the next question worth asking. It writes a chart spec: which series, which years. No numbers.
3. **Draw** — code computes the chart from the cached data. The model never touches a number.
4. **Write** — the writer drafts the caption in English and Arabic.
5. **Check** — every number in the caption must exist in the chart data (code, not vibes). Then a second model from a *different vendor* fact-checks the whole thing.
6. **Publish or set aside** — pass both checks and it goes live. Fail and it's rejected, with the reason logged.

The agents are the AI CLIs already signed in on the server — Antigravity for planning and writing (it's the best at Arabic), Codex for checking, Claude for building new chart types. No API keys. If one harness is down, its role falls back to another — but the checker is never the same harness as the writer.

## Isnad for the modern age

This is where isnad meets AI.

The scholars had a [science of narrator criticism](https://en.wikipedia.org/wiki/Biographical_evaluation) (*ilm al-jarh wa al-ta'dil*) — they graded narrators as trustworthy, weak, or rejected. Mizan applies the same logic, with code and models as the critics:

| Step | Who checks | What fails it |
|------|------------|---------------|
| The numbers | Code | Any number in the caption that isn't in the chart data |
| The claim | A second model, other vendor | Anything the data can't strictly answer |
| The source | Real Chrome, every week | A dead link, a wrong page, figures that don't match |
| The words | A word list | Jargon an ordinary reader wouldn't know |

The old roadmap said "a single narrator is never enough." Now it isn't — the writer and the checker are never the same model.

## Every source gets opened

Every reference on the site is a link. Once a week, an agent opens each one in a real browser on the server and asks three questions: did the page load, does it actually show the cited data, and — for official data services — do their numbers still match what Mizan shows?

Next to each source, readers see the result in plain words. Some government sites show automated browsers a "prove you're human" screen. That gets recorded, never worked around.

## Tools for your own money

Charts about the country are nice. Questions about *your* money are better. Three tools run in the browser on the same data:

- **Is my salary keeping up with prices?**
- **Where would my savings have held their value?** — cash, a bank deposit, dollars, or gold
- **Where does my income tax go?** — your tax under Law 7 of 2024, split the way the 2026/27 budget law spends it

They're at [mizanmasr.com/tools](https://mizanmasr.com/tools/).

## Law as code

The newest part: Egyptian law written as [Lean](https://lean-lang.org) code that a proof checker accepts or rejects. Each rule sits next to the official text it comes from, with a plain sentence on what it means and examples the code works out itself.

A rule only goes live if Lean accepts it and a second model agrees with it. The rules are public and MIT licensed at [lean-egyptian-law](https://github.com/essamgouda97/lean-egyptian-law). The goal is every Egyptian law, decree and decision. See [mizanmasr.com/law](https://mizanmasr.com/law/).

## Watch the agents work

I wanted to *see* how the agents find and add information. So [the about page](https://mizanmasr.com/about.html) replays real runs step by step — wake, fetch, pick, draw, write, check, second opinion, publish or set aside — with the planner's own reasoning and the checker's objections.

## Built for AI readers too

People ask chatbots before they search. So every build also writes clean copies for AI agents: an [llms.txt](https://mizanmasr.com/llms.txt) map of every answer, a markdown and JSON copy of each one with every number and its year, and the raw yearly series behind them. An agent can quote Mizan without running JavaScript or reading a chart.

## Where this is going

**Next up** — the detailed budget split (wages, subsidies, investment) from the Ministry of Finance's own statements. Two models extract it independently, and a figure is accepted only when they agree and cite the page.

**After that** — monthly prices from the central bank, a tracker for the commitments Egypt made to the IMF, and every law in the Lean repo.

**The bigger vision** — the isnad model isn't limited to government data. It's a general fact-checking system. Any claim, any source chain, checked by code and by models that didn't write it. The scholars built the methodology for authenticating knowledge. Agents can scale it to everything.

---

Every number has a source. Every source gets opened every week. Every caption is checked by a model that didn't write it. The isnad scholars figured this out 1,400 years ago. We're just adding agents.
