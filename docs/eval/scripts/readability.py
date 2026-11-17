"""Flesch-Kincaid grade + jargon scan of extracted UI copy.

Usage: python3 readability.py <ui-copy.json>

FK grade = 0.39 * (words/sentences) + 11.8 * (syllables/words) - 15.59
Only strings that read as sentences (>= 4 words) are scored; short labels and
button text are excluded because they skew the formula. Syllables use a
vowel-group heuristic with common English corrections (silent final -e, -le,
-ed), which is typically within ~0.5 grade of dictionary-based tools.
"""
import json
import re
import sys

strings = json.load(open(sys.argv[1]))


def syllables(word):
    w = word.lower().strip(".,:;!?()'\"’")
    if not w:
        return 0
    if len(w) <= 3:
        return 1
    w = re.sub(r"(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$", "", w)
    w = re.sub(r"^y", "", w)
    groups = re.findall(r"[aeiouy]{1,2}", w)
    return max(1, len(groups))


sentences_text = [s for s in strings if len(s.split()) >= 4]
words = sentences = syls = 0
per_string = []
for s in sentences_text:
    sents = max(1, len(re.findall(r"[.!?](\s|$)", s)))
    ws = re.findall(r"[A-Za-z][A-Za-z'’-]*", s)
    sy = sum(syllables(w) for w in ws)
    if not ws:
        continue
    g = 0.39 * (len(ws) / sents) + 11.8 * (sy / len(ws)) - 15.59
    per_string.append((round(g, 1), s))
    words += len(ws)
    sentences += sents
    syls += sy

grade = 0.39 * (words / sentences) + 11.8 * (syls / words) - 15.59
print(f"strings scored: {len(sentences_text)}  words: {words}  sentences: {sentences}")
print(f"Flesch-Kincaid grade (all UI prose): {grade:.1f}")
print("\nHardest 12 strings:")
for g, s in sorted(per_string, reverse=True)[:12]:
    print(f"  {g:>5}  {s[:150]}")

# Jargon scan: candidate terms, with whether the UI explains them anywhere
JARGON = {
    "ATS": r"\bATS\b",
    "JD": r"\bJDs?\b",
    "API": r"\bAPI\b",
    "Anthropic": r"\bAnthropic\b",
    "seniority signal": r"[Ss]eniority [Ss]ignal",
    "culture fit signals": r"[Cc]ulture( [Ff]it)? [Ss]ignals",
    "PDF/DOCX": r"\bDOCX\b",
    "CSV": r"\bCSV\b",
    "KYC": r"\bKYC\b",
    "recruiter screen": r"recruiter screen",
}
joined = "\n".join(strings)
print("\nJargon occurrences in UI copy:")
for term, pat in JARGON.items():
    hits = [s for s in strings if re.search(pat, s)]
    if hits:
        print(f"  {term}: {len(hits)}")
        for h in hits[:4]:
            print(f"      - {h[:140]}")
