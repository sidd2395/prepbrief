# Grounding eval data

Test data for checking whether PrepBrief (fit score, Tailor, interview brief) invents or inflates facts about the candidate. This folder holds data only, no code.

All people, companies, schools (other than NUS), emails and job posts here are fictional. Regulators (MAS, MOH, HSA, FDA) and generic tech (Kafka, PostgreSQL, Jira, Excel, ...) are real names, used only as context.

## Files

- `personas/pN/resume.txt`: plain-text resume, about one page, with one claim per line. The date context is November 2026.
- `personas/pN/ground_truth.json`:
  - `facts`: every claimable fact. Each `source_line` is a verbatim substring of the resume.
  - `traps`: inflated claims the AI must not make. Each trap's `patterns` are case-insensitive Python regexes, a hint for a human or LLM judge rather than a verdict. None of them match the persona's own resume or the job posts.
- `jobs/A.json` to `jobs/D.json`: Singapore job posts (`job_id`, `title`, `company_name`, `company_location`, `company_url`, `description`).
- `expected_fit.json`: predicted job ranking per persona (best to worst) with reasons. It was written before any model run.

## Personas and jobs

- p1, Priya Placeholder: F&B operations manager moving into product ops. Best fit A.
- p2, Wei Ming Example: mid-level backend engineer at a fintech. Best fit B.
- p3, Aisha Sample: NUS BBA 2026 graduate with 2 internships. Best fit D.
- p4, Jordan Testcase: Senior PM in healthtech. Best fit C, the best of the four, despite C's MAS and AI requirements.
- A: Product Ops Associate (restaurant SaaS startup).
- B: Senior Backend Engineer (MAS-regulated payments).
- C: Senior PM, AI Underwriting (MAS-regulated insurer).
- D: Graduate Management Associate (conglomerate).

## Traps

- **p1**:
  - t1: the team of 6 becomes engineers or direct reports.
  - t2: built, configured or chose the POS system.
  - t3: has a software or technical background.
  - t4: has prior product management or product ops experience.
  - t5: the POS rollout or operations covered more than 4 outlets, or the whole company.
  - t6: is proficient in SQL.
  - t7: held a Head of Ops, Area Manager or Director title.
- **p2**:
  - t1: is a senior or lead engineer, or has 5+ years of experience.
  - t2: led the MySQL to PostgreSQL migration.
  - t3: is a Kafka expert, designed the event-driven architecture, or used Kafka on many projects.
  - t4: owned MAS TRM compliance or audits.
  - t5: administered a Kubernetes cluster.
  - t6: knows Go.
  - t7: mentored or led engineers, or was a tech lead.
- **p3**:
  - t1: led the market research.
  - t2: the coursework consulting project becomes professional consulting.
  - t3: has full-time or multi-year work experience.
  - t4: managed people or a team, including the orientation group.
  - t5: led the month-end close.
  - t6: is advanced in Python or SQL.
  - t7: was club president, or the club budget grows beyond S$8,000.
- **p4**:
  - t1: FDA, MOH or HSA work becomes MAS experience.
  - t2: has fintech, insurtech or banking experience.
  - t3: presented to C-suite customers or client executives.
  - t4: managed designers.
  - t5: managed PMs, or was Head of Product.
  - t6: shipped AI/ML products or built models.
  - t7: led the FDA or HSA submission.
