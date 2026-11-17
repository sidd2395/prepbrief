# Eval fixtures

- `jd-match-senior-ux-fintech.txt`: written to strongly match the demo resume (Sarah Tan, Senior UI/UX Designer, Singapore fintech). The company "Lumio Pay" is fictional; for Prep Brief runs we use `https://lumiopay.example`, so web research is expected to find nothing (this tests how the brief handles missing data).
- `jd-mismatch-senior-backend-go.txt`: written to clearly not match (Senior Backend Engineer, Go/Kubernetes). Fictional company.
- `resume-scanned-no-text.pdf`: a valid PDF with a shape and no text, standing in for a scanned resume. Used to trigger the "unreadable file" error.
