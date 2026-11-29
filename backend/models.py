from pydantic import BaseModel, Field, model_validator
from typing import Optional, List, Literal


class Gap(BaseModel):
    gap: str
    gap_type: Literal["missing_experience", "keyword_mismatch", "seniority_signal"]
    coaching_tip: str


class ResumeSource(BaseModel):
    """Where the resume for a request comes from. Exactly one source is allowed.

    The demo profile is only ever used when the client explicitly opts in with
    use_demo=true; an empty or missing resume is a validation error, never a
    silent fallback.
    """

    resume_text: Optional[str] = Field(None, max_length=10000)
    has_file: bool = False
    use_demo: bool = False

    @model_validator(mode="after")
    def exactly_one_source(self) -> "ResumeSource":
        has_text = bool(self.resume_text and self.resume_text.strip())
        count = sum([has_text, self.has_file, self.use_demo])
        if count == 0:
            raise ValueError(
                "Please add your resume (upload a file or paste the text), or choose to try the demo resume."
            )
        if self.use_demo and (has_text or self.has_file):
            raise ValueError("Send either your own resume or use_demo, not both.")
        return self


class DemoResumeResponse(BaseModel):
    name: str
    title: str
    text: str


class FitScoreResponse(BaseModel):
    fit_score: int = Field(..., ge=0, le=100)
    verdict: Literal["strong fit", "moderate fit", "weak fit"]
    summary: str
    top_reasons: List[str]
    gaps: List[Gap] = []
    recommendation: str
    grounding: Optional["FitGrounding"] = None


class FitGrounding(BaseModel):
    checked: int = 0
    adjusted: int = 0
    removed_unsupported: int = 0
    relabelled: int = 0


class SharedContext(BaseModel):
    key_strengths: List[str] = []
    key_gaps: List[str] = []
    years_experience: Optional[float] = None
    seniority_level: Optional[str] = None
    industry_background: Optional[str] = None


class Swap(BaseModel):
    your_phrase: str
    jd_phrase: str
    reason: str
    resume_evidence: str


class SwapGroups(BaseModel):
    skills: List[Swap] = []
    tools: List[Swap] = []
    responsibilities: List[Swap] = []
    seniority_signals: List[Swap] = []


class ResumeRewrite(BaseModel):
    original_bullet: str
    rewritten_bullet: str
    reason: str
    adjusted: bool = False  # toned down by the grounding check to match the resume line


class RemovedSuggestion(BaseModel):
    resume_line: str
    reason: str


class GroundingReport(BaseModel):
    """What the server-side checks did, shown to the user as one honest line."""
    checked: int = 0
    shown: Optional[int] = None
    adjusted: int = 0
    removed_unsourced: int = 0
    removed_unsupported: int = 0
    note: Optional[str] = None


class TailorResumeResponse(BaseModel):
    swaps: SwapGroups
    resume_rewrites: List[ResumeRewrite] = []
    removed: List[RemovedSuggestion] = []
    important_note: str
    grounding: Optional[GroundingReport] = None


class CompanyContext(BaseModel):
    what_they_do: str
    stage_and_size: str
    recent_news: str
    culture_signals: str
    news_recency: Literal["current", "dated", "background", "unknown"] = "unknown"


class InterviewQuestion(BaseModel):
    question: str
    rationale: str
    talking_points: List[str]


class HardQuestion(BaseModel):
    question: str
    why_they_ask: str
    how_to_answer: str


class GenerateBriefResponse(BaseModel):
    company_context: CompanyContext
    interview_format: str
    interview_questions: List[InterviewQuestion]
    hard_questions: List[HardQuestion] = []
    questions_to_ask: List[str]
    culture_signals: List[str] = []
    # True when the full brief failed and this shorter one was built from the job post alone
    fallback: bool = False
    fallback_reason: Optional[str] = None
    grounding: Optional[GroundingReport] = None

FitScoreResponse.model_rebuild()
