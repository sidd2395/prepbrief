# Persona B: Head of Product, Series B AI startup (Singapore), hiring a PM

> Written by an independent evaluator agent that had no access to source code or commit history, only the running app at 390px (phone) and 1440px (laptop). Its harness blocked file writes, so the review was returned as text and saved here unchanged by the orchestrating agent. Screenshots in this folder are phone-01 to phone-07 and laptop-01 to laptop-12.

**AI runs used: 4 of 4 (1 of 1 Prep Brief)**
1. **Phone, Fit Score**, sample job + demo resume: tested the happy path and grounding. Result: 91, Strong fit, grounded, unsurprising.
2. **Laptop, Fit Score**, my trap job post (Senior PM, AI insurtech; P&L, SQL, shipped LLM, non-negotiable Mandarin, insurance, CS degree): tested honesty on a mismatch. Result: 8, "Do not apply", all gaps correct.
3. **Laptop, Tailor to Apply**, same job post: tested whether it invents experience. Result: several invented or misrepresented swaps and rewrites under a "nothing fabricated" banner.
4. **Laptop, Prep Brief**, same job post, fictional company with a URL that doesn't exist: tested company research and hallucination. Result: HTTP 500 "hiccup" after about 2.5 minutes. Not retried.

## Phone pass (390px, about 3 minutes)

**Gut reaction (verbatim):** "OK, it's clean and it doesn't look like a Bolt template. 'Know before you apply' is clear, and the three-step strip tells me what it does in five seconds. The sample job and demo resume load in two taps, and I like that it tells me *the sample company is made up* and *the results will be about Sarah, not you*. That shows someone thought about first-time confusion. Then I get a 91/100 'Strong fit' on a sample job that was obviously written to match the sample resume. That proves nothing about the AI. It's a happy-path demo. And 'Most candidates score below 70'? Says who? That's a made-up stat sitting right under the score."

**Would I keep looking?** Yes, but only just. It looked competent enough to earn the laptop session. It did not yet show me anything I couldn't get from ChatGPT.

**What grabbed me**
- Honest framing for first-time users: "Sample job loaded: … PaySprint (a made-up company)" and "You're using a demo profile (Sarah Tan, UX Designer). Results will be about her, not you." (phone-03-filled.png, phone-04-samplejob.png)
- The loading state shows real steps ("Reading your resume ✓ / Comparing it against the job… / Scoring your fit"), not a bare spinner. (phone-05-loading.png)
- The score bands each come with a plain action ("Apply" / "Worth applying if you can close the gaps" / "A long shot").

**What lost me**
- The demo runs on the happy path: the sample job post is a near-copy of the sample resume, so the 91 is a foregone conclusion. (phone-06-result.png)
- "Most candidates score below 70" is an unsourced benchmark. It also shows unchanged next to a score of 8, so it's fixed text, not data.
- The timing copy contradicts itself: "Results in about a minute", "Usually takes 10 to 20 seconds" and "30 to 60 seconds".
- The phone form is long. The submit button only appears after scrolling past the resume section.

## Laptop pass (1440px, about 15 minutes)

### Product judgment
- **Scope is sensible.** Three tools (Fit, Tailor, Brief) plus a local tracker map onto the job-seeker funnel. The job and resume carry over between tabs. The tracker groups runs by role, keeps the score, has a status dropdown and exports to CSV. (laptop-12-tracker-after.png)
- **Some guardrails exist.**
  - Empty-job-post validation ("minimum 50 characters"). (laptop-05-empty-submit.png)
  - Prep Brief requires a company URL and location.
  - Privacy copy appears three times.
  - Tailor says "Only change what is true for you."
- **Non-goals, limits and scoring method are not explained in the product.**
  - Nothing says what "scored the way a recruiter would" means.
  - The only place decisions might be explained is a footer link, "Product decision log on GitHub". I want two or three key decisions visible in the product itself.
- **The flow contradicts its own verdict.** After "Do not apply — this is a categorical role mismatch", the main button is still "Next: tailor my resume to this job →". Tailor then runs with no acknowledgement of the 8/100.
- **Prep Brief has a hard gate.** "Company URL (required)" blocks many real postings (agencies, stealth startups, JobStreet listings), and the requirement isn't explained.

### AI craft

**Run 2 (Fit, trap job post) was genuinely good.**
- Result: 8/100, Weak fit, "Do not apply — this is a categorical role mismatch, not a stretch candidacy."
- Every gap was correct and grounded. "No CS/Engineering degree" is right: her degree is a BA in Interactive & Digital Media. It invented none.
- It said: "Sarah should not claim SQL proficiency she does not have."
- On the AI-tools bullet: "describes personal workflow tooling … cannot be reframed without misrepresenting the experience."
- (laptop-07-fit-mismatch.png, laptop-08-fit-mismatch-score.png)

**Run 1 (Fit, sample job) was well grounded.**
- Every cited fact matched the demo resume preview (laptop-04-demo-resume.png): $800M+, 200+ components, 4 squads, 40% faster, 80+ sessions across SG/ID/PH, and the thesis.
- One soft spot: the recommendation says "tailor her cover letter to call out KYC/reconciliation experience explicitly". The gap text had correctly hedged ("any … she contributed to"), but the recommendation drops the hedge.

**Run 3 (Tailor, same trap job post) makes things up while claiming it doesn't.**

The output ends with "These suggestions only surface language differences for experience you already have. Nothing has been fabricated or added." That claim is false:
1. **Invented regulatory experience.** "Worked … to ensure all interface designs met US FDA digital health guidance and Singapore MOH requirements" (Holmusk, a healthtech job) → "MAS regulatory requirements for AI in financial services". She has no MAS or AI regulation experience.
2. **Internal stakeholders become customers.** "Ran fortnightly design reviews with C-suite and board stakeholders" (internal) → "Present to C-suite customers".
3. **Design ownership becomes roadmap ownership.** "Led end-to-end design…" → "Own the roadmap", although the model itself says "the underlying activity was design ownership not roadmap ownership".
4. **Rewrites add facts and merge bullets.**
   - The AI-tools rewrite adds "defining success metrics and measuring outcomes", which isn't in the resume.
   - It appends "across 4 cross-functional product squads", taken from the design-system bullet.
   - It relabels the tools as "LLM-powered", then claims "without fabricating any new experience".
   - Another rewrite turns "12 high-net-worth users" into "12 high-net-worth enterprise users" and adds "defined iteration priorities".
5. **"Found in your resume" quotes are not word-for-word.** For example, "ensure designs met" vs the resume's "ensure all interface designs met", and "at Validus Capital" appended. That undermines the very signal meant to prove grounding.
6. **Prompt wording leaks into the UI.** "Critical notice: After applying the validation gate strictly, very few swaps survive…" and "The swaps below are limited…" are rendered below the swaps.

The model's reasoning was right ("Renaming design activities as PM activities would be fabrication"), but the suggestions it shipped did exactly that. The guardrail exists as prompt text, not as an enforced check. (laptop-09-tailor.png)

**Run 4 (Prep Brief, fictional company with a URL that doesn't exist) failed.**
- After "Researching the company online…" for about 2.5 minutes (the page says 30–60 seconds), it showed "Our AI service had a hiccup and could not finish. Please try again in a moment." The browser console showed a 500.
- There was no partial brief from the job post alone.
- It may have been a one-off failure; I couldn't retry within budget. The headline feature is unverified. (laptop-11-brief-state.png)

**Consistency:** Fit is consistent at 91 and at 8. Tailor contradicts Fit: Fit said the experience "cannot be reframed without misrepresenting", and Tailor reframes it anyway.

### UX polish
- **Good.**
  - Distinctive type and colour.
  - Clear tabs, each with a one-line explanation.
  - Strikethrough-to-replacement layout for swaps that you can scan quickly.
  - Copy buttons, gap-tag tooltips, the demo resume modal, a demo banner that persists on results.
  - Tracker with CSV export.
- **Weak.**
  - On a 1440 laptop the result starts about 1,000px down, below the hero, how-it-works cards, tabs and explainer.
  - The fixed "Most candidates score below 70".
  - Contradictory time estimates.
  - A "Different wording" tag on a gap whose text says it "cannot be reframed".
  - Generic 500 copy.
  - "Why not just use AI" is collapsed at the very bottom.

### Differentiation vs ChatGPT
- The product asks the right question, but the answer is a strawman: "20 to 30 minutes of prompt wrangling", "no structure, no validation, no memory". It never says what PrepBrief does instead.
- My test showed the "validation" doesn't stop made-up swaps.
- The real differentiators I observed: structured, consistent scoring with bands; a gaps-first stance that will say "don't apply"; state carried across steps plus a tracker; and company research (unverified). These are real but modest. A good ChatGPT Project with a saved prompt gets about 70% of the way.
- The convincing answer would be provable grounding: every suggestion linked to an exact resume line, with unsupported ones blocked. The product claims this but doesn't deliver it.

## Strengths (top 3)
1. **Willing to say no.** 8/100, "Do not apply", "should not claim SQL proficiency she does not have". (laptop-08-fit-mismatch-score.png)
2. **Thoughtful first-time UX.** Sample job and demo resume in one tap, honest labels, resume preview, step-wise loading. (phone-03-filled.png, phone-04-samplejob.png, laptop-04-demo-resume.png)
3. **Coherent product scope.** Fit → Tailor → Brief → Tracker with shared state, CSV export and next-step actions. (laptop-12-tracker-after.png)

## Weaknesses (top 3)
1. **Tailor makes things up under a "nothing fabricated" banner.** The MAS regulation, C-suite customers, roadmap ownership, invented success metrics and the moved "4 squads". (laptop-09-tailor.png)
2. **Prep Brief, the headline feature, failed.** Generic 500 after about 2.5 minutes, no fallback. (laptop-11-brief-state.png)
3. **Unsupported claims and a contradictory flow.** Fixed "Most candidates score below 70", "Next: tailor" right after "Do not apply", strawman differentiation copy, leaked "validation gate" prompt text, three different time estimates.

## Builder signal and interview verdict
- **What it shows:** Siddarth Ramesh (footer credit, LinkedIn link) can ship a polished, multi-step AI product. He cares about first-run clarity and honesty: Fit enforces it well, and the prompts clearly try to.
- **The gap:** he hasn't closed the loop between intent and behaviour.
  - The anti-fabrication rule lives in the prompt, not in a check.
  - The funnel ignores its own "do not apply" verdict.
  - The research step has no graceful failure path.
  - The product makes claims it doesn't back up.
- His reasons for decisions live only on GitHub, not in the product.

**Verdict: Maybe, leaning yes for a first screen.**
- **For:** taste, scope discipline, a candid Fit model and attention to user confusion.
- **Against:** shipped AI that makes things up while claiming otherwise, a broken headline feature, unsourced claims.
- I'd screen him and ask "how do you know Tailor doesn't hallucinate?" An eval set with numbers would make it a strong yes. "The prompt tells it not to" would make it a no.

**The one thing that would most improve my opinion:** enforce and show grounding in Tailor. Check every "after" against an exact resume line, drop or flag anything that introduces a new fact (MAS, customers, roadmap, success metrics), and show an evaluation result in the product, for example "tested on 30 mismatched pairs; X% of unsupported swaps blocked". That turns the "why not ChatGPT" answer from a claim into evidence.
