from pydantic import BaseModel, Field
from typing import Optional, List, Literal


class Gap(BaseModel):
    gap: str
    gap_type: Literal["missing_experience", "keyword_mismatch", "seniority_signal"]
    coaching_tip: str


class FitScoreRequest(BaseModel):
    job_description: str = Field(..., min_length=50, max_length=10000)
    resume_text: Optional[str] = Field(None, max_length=10000)


class FitScoreResponse(BaseModel):
    fit_score: int = Field(..., ge=0, le=100)
    verdict: Literal["strong fit", "moderate fit", "weak fit"]
    summary: str
    top_reasons: List[str]
    gaps: List[Gap] = []
    recommendation: str


class SharedContext(BaseModel):
    key_strengths: List[str] = []
    key_gaps: List[str] = []
    years_experience: Optional[float] = None
    seniority_level: Optional[str] = None
    industry_background: Optional[str] = None


class TailorResumeRequest(BaseModel):
    job_description: str = Field(..., min_length=50, max_length=10000)
    resume_text: Optional[str] = Field(None, max_length=10000)
    shared_context: Optional[SharedContext] = None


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


class TailorResumeResponse(BaseModel):
    swaps: SwapGroups
    resume_rewrites: List[ResumeRewrite] = []
    important_note: str


class GenerateBriefRequest(BaseModel):
    job_description: str = Field(..., min_length=50, max_length=10000)
    company_name: str = Field(..., min_length=1, max_length=200)
    company_location: str = Field(..., min_length=1, max_length=200)
    company_url: str = Field(..., min_length=1, max_length=500)
    resume_text: Optional[str] = Field(None, max_length=10000)
    shared_context: Optional[SharedContext] = None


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
    hard_questions: List[HardQuestion]
    questions_to_ask: List[str]
    culture_signals: List[str]
