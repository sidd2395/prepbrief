# PrepBrief — Know before you apply.

**Live demo:** https://prepbrief-ochre.vercel.app  
**GitHub:** https://github.com/sidd2395/prepbrief

---

## Why I built this

Most job applications fail before a human ever reads them. Not because candidates lack the experience, but because the process has blind spots that are hard to see from the inside.

Resumes use different language than the JD even when the experience is identical. Candidates apply to roles without a clear read on fit. Interview prep happens in scattered browser tabs with no structure.

I built PrepBrief to close those gaps systematically. The three modes map directly to the three moments where most candidates lose ground: before applying, when submitting, and the night before the interview. Each one is a tool I wanted to exist and could not find anywhere else.

---

## What this project demonstrates
It is a demonstration of how I approach building AI products.

The problem came from a real frustration. The three mode structure came from recognising that different stages of job searching need different tools, not one big tool. The ATS translation constraint came from thinking through what happens when a candidate gets to an interview having inflated their resume. The coaching layer came from recognising that a gap list without guidance is noise. The hard questions section came from the insight that preparing for uncomfortable questions is more valuable than rehearsing easy ones.

The technical implementation was built with Claude Code. The product decisions, the scope calls, and this document are my own work.

---

## What it does

**Mode 1: Fit Score**

Paste a JD and your resume. Get an honest 0 to 100 score with specific reasoning behind it. For every gap found, a coaching tip tailored to your actual experience. A keyword mismatch gets different advice than a genuine experience gap or a seniority signal. The coaching references your specific resume by name, not a generic template.

**Mode 2: Tailor to Apply**

Finds the language gaps between your resume and the JD and shows you exactly what to change. Only surfaces rewording for experience you already have. Every suggestion has to point to a line in your resume, and a second check tones down or removes anything that claims more than that line says. You can see what was removed and why. Also rewrites your strongest matching bullets to use JD language directly.

**Mode 3: Prep Brief**

Researches the company live via web search, then generates a full interview brief covering the format to expect, the six most likely questions based on your specific resume and JD with talking points drawn from your actual background, the three hardest questions they are likely to ask given your gaps and how to answer them honestly, and culture fit signals with stories from your experience that align.

**Tracker**

Saves every analysis automatically, grouped by role, with full run history. Slide-out panel to revisit any past output. Status tracking, notes, and CSV export.

---

## The product decisions that matter

**Three modes rather than one flow.** A fit score is useful before you apply. ATS optimisation is useful the day you apply. Interview prep is useful the night before the interview. Collapsing them creates overwhelm or wasted output at every stage. Separating them makes each feel fast and purposeful.

**ATS analysis that does not inflate your resume.** Every keyword tool on the market will suggest skills to add regardless of whether the candidate has them. PrepBrief only surfaces language differences between what the candidate actually has and what the JD is scanning for. The constraint is called out explicitly on every output card. It is a product decision, not a technical limitation, and it matters because the candidate's credibility in an interview depends on the resume being true. A prompt alone does not hold this line (the first version inflated almost half of its claims), so it is enforced by checks on the server and measured, below.

**Coaching on gaps, not just listing them.** PrepBrief classifies every gap as a missing experience, a keyword mismatch, or a seniority signal, and each type gets different coaching. The coaching references your specific resume by name, not a template.

**Hard questions as a dedicated section.** Most interview prep tools give you likely questions. PrepBrief adds a section specifically for the questions that probe your gaps directly. Each one explains what the interviewer is probing for and gives a specific approach to answering honestly without being disqualified.

**Coherence across modes.** When Mode 1 completes, the key strengths and gaps are stored in the session and passed as context to Modes 2 and 3. All three modes tell a consistent story about the same candidate.

**Stateless by design.** PrepBrief has no database and no user accounts. Job search information is some of the most private professional data a person shares. A stateless architecture means there is nothing to breach and nothing to explain.

---

## How I tested it

AI writing about a person's experience tends to round up: "mentored" becomes "managed", "presented at 2 internal board meetings" becomes "presented to the C-suite". I built an eval to measure that instead of trusting the prompt.

Four made-up candidates (a career switcher, a backend engineer, a new graduate and a senior product manager), each with every true fact on their resume written down, plus the exaggerations an AI is likely to make. Four Singapore job posts. A separate AI model grades every claim the app would show about the candidate against those facts. Before the last round I also wrote down the true rewordings a good coach would suggest, so the app cannot score well just by showing nothing.

| | First version | Now |
|---|---|---|
| Claims about the candidate that went beyond the resume (Tailor and Prep Brief) | 46 of 98 (47%) | 1 of 46 (2%) |
| Known exaggerations shown | 17 | 2 |
| Fit score reasons and tips that went beyond the resume | 7 of 64 (11%, before Fit was checked) | 1 of 59 (2%) |
| Useful true rewordings shown | 2 of 26 (before toning down instead of deleting) | 3 of 26 |
| Same resume and job, scored again | 0 points apart | 0 points apart |

What this says: the checks work, and the app now rarely claims more than the resume shows, but it is not at zero and Tailor is still too cautious to be very useful. The next fix is in the Tailor prompt itself. The test set is small (16 resume and job pairs), so it is a check, not a guarantee.

Every call was logged with a hard budget cap: the whole eval cost USD 1.35. Details, every graded claim and the round-by-round changes: [docs/eval/grounding/results.md](docs/eval/grounding/results.md). The app shows the same numbers to users under "How we check accuracy".

| Sample job result | Tailor to Apply | How we check accuracy |
|---|---|---|
| ![Fit score result](docs/screenshots/laptop-1440-result-fit.jpg) | ![Tailor suggestions, some toned down](docs/screenshots/laptop-1440-result-tailor.jpg) | ![Accuracy section on a phone](docs/screenshots/accuracy-round3.jpg) |

---

## What was cut and why

Cover letter generation was declined. AI-generated cover letters are obvious to experienced recruiters, and a letter that does not sound like the candidate is worse than none. The Prep Brief gives candidates the raw material to write one themselves.

Salary benchmarking was cut. Hallucinated salary ranges are worse than no salary information.

Backend database and accounts were deferred. The stateless constraint became a feature rather than a limitation.

---

## What is next

PDF export for the Prep Brief so candidates can read it on their phone before the interview.

Resume version tracking to show fit score progression across multiple resume iterations for the same role.

Salary and negotiation context based on company stage, role level, and Singapore market signals.

---

## Tech stack

Backend: Python FastAPI on Railway  
Frontend: React with Tailwind CSS on Vercel  
LLM: Anthropic API with web search for live company research  
Storage: Fully stateless, no database, localStorage for session persistence

---

## How to run locally

Clone the repo and add your Anthropic API key:

```
cp backend/.env.example backend/.env
```

Open `backend/.env` and replace the placeholder with a key from console.anthropic.com.

Then run:

```
chmod +x start.sh
./start.sh
```

Open http://localhost:3000. Fields are pre-filled with a sample role. Press Ctrl+C to stop.

---

## Data privacy

PrepBrief sends job descriptions and resume text to the Anthropic API for processing. It does not store, log, or retain any of that information. No database, no user accounts, no server-side persistence. Anthropic does not use API call data for model training.
