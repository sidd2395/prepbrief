import io
import json
import logging
import os
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
import pdfplumber
from docx import Document
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from pydantic import ValidationError

from models import (
    DemoResumeResponse,
    FitScoreResponse,
    GenerateBriefResponse,
    ResumeSource,
    TailorResumeResponse,
)
from services.ats_analyser import analyse_fit, analyse_ats
from services.demo_resume import DEMO_PROFILE, DEMO_RESUME
from services.web_researcher import research_company
from services.brief_generator import generate_brief
from services.jd_extractor import extract_jd_from_image
from services import llm

load_dotenv()

# Dev-only: serve cached real AI outputs for known inputs. check_replay_allowed raises
# (so the app refuses to start) if REPLAY_MODE is set anywhere but a local dev machine.
REPLAY_MODE = llm.check_replay_allowed()
if REPLAY_MODE:
    llm.configure(mode="replay", cache_dir=os.environ.get("REPLAY_CACHE_DIR") or None)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

# Rate limits protect the paid API; replay mode never calls it, so dev testing is not throttled.
limiter = Limiter(key_func=get_remote_address, enabled=not REPLAY_MODE)

app = FastAPI(title="PrepBrief API", version="1.0.0")
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://prepbrief-ochre.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}},
    )


@app.exception_handler(llm.ReplayMissError)
async def replay_miss_handler(request: Request, exc: llm.ReplayMissError):
    return JSONResponse(
        status_code=409,
        content={"error": {
            "code": "NOT_CACHED_IN_REPLAY_MODE",
            "message": (
                "Not cached in replay mode: this local preview only has saved answers for the "
                "demo resume with the sample job. Use those, or run the backend without REPLAY_MODE."
            ),
        }},
    )


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    path = request.url.path
    if path.endswith("/generate-brief"):
        what = "3 prep briefs per hour"
    elif path.endswith("/tailor-resume"):
        what = "10 resume tailoring runs per hour"
    else:
        what = "10 fit scores per hour"
    return JSONResponse(
        status_code=429,
        content={"error": {"code": "RATE_LIMITED", "message": f"You've hit the limit of {what}. The limit resets within an hour; your inputs are kept, so you can try again then."}},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    messages = []
    for e in errors:
        loc = e.get("loc", ())
        field = str(loc[-1]) if loc else "body"
        messages.append(f"{field}: {e['msg']}")
    return JSONResponse(
        status_code=422,
        content={"error": {"code": "VALIDATION_ERROR", "message": "; ".join(messages)}},
    )


def _get_image_media_type(upload: UploadFile) -> str:
    ct = (upload.content_type or "").lower()
    if ct in ("image/jpeg", "image/png", "image/webp"):
        return ct
    name = (upload.filename or "").lower()
    if name.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if name.endswith(".png"):
        return "image/png"
    if name.endswith(".webp"):
        return "image/webp"
    raise HTTPException(
        status_code=400,
        detail={"code": "INVALID_FILE", "message": "Only .jpg, .jpeg, .png, and .webp images are supported."},
    )


def _normalize_newlines(text: Optional[str]) -> Optional[str]:
    """Browsers send textarea text in multipart forms with CRLF line endings."""
    return text.replace("\r\n", "\n").replace("\r", "\n") if text else text


def _resolve_jd(
    job_description: str,
    jd_image: Optional[UploadFile],
    jd_file: Optional[UploadFile],
) -> str:
    job_description = _normalize_newlines(job_description)
    if jd_image and jd_image.filename and not job_description.strip():
        media_type = _get_image_media_type(jd_image)
        try:
            return extract_jd_from_image(jd_image.file.read(), media_type)
        except (HTTPException, llm.ReplayMissError):
            raise
        except Exception as exc:
            logger.error("JD image extraction failed: %s", exc, exc_info=True)
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "IMAGE_EXTRACTION_FAILED",
                    "message": "We could not read that image. Please paste the job description text instead.",
                },
            )
    if jd_file and jd_file.filename and not job_description.strip():
        return _extract_file_text(
            jd_file,
            error_code="JD_UNREADABLE",
            error_message="We couldn't read text from that job description file. Please paste the text instead.",
        )
    return job_description


MIN_RESUME_CHARS = 100


def _extract_file_text(
    file: UploadFile,
    error_code: str,
    error_message: str,
    min_chars: int = 1,
) -> str:
    contents = file.file.read()
    name = (file.filename or "").lower()
    if not name.endswith((".pdf", ".docx")):
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_FILE", "message": "Only .pdf and .docx files are supported."},
        )
    try:
        if name.endswith(".pdf"):
            with pdfplumber.open(io.BytesIO(contents)) as pdf:
                text = "\n".join(page.extract_text() or "" for page in pdf.pages)
        else:
            doc = Document(io.BytesIO(contents))
            text = "\n".join(p.text for p in doc.paragraphs)
    except Exception as exc:
        logger.warning("File parse failed (%s): %s", name, exc)
        raise HTTPException(status_code=422, detail={"code": error_code, "message": error_message})
    text = text.strip()
    if len(text) < min_chars:
        raise HTTPException(status_code=422, detail={"code": error_code, "message": error_message})
    return text


def _resolve_resume(
    resume_text: Optional[str],
    resume_file: Optional[UploadFile],
    use_demo: bool,
) -> str:
    """Return the resume to analyse. Never falls back to the demo profile."""
    resume_text = _normalize_newlines(resume_text)
    has_file = bool(resume_file and resume_file.filename)
    try:
        source = ResumeSource(resume_text=resume_text, has_file=has_file, use_demo=use_demo)
    except ValidationError as exc:
        message = exc.errors()[0]["msg"].removeprefix("Value error, ")
        raise HTTPException(status_code=422, detail={"code": "RESUME_REQUIRED", "message": message})
    if source.use_demo:
        return DEMO_RESUME
    if has_file:
        return _extract_file_text(
            resume_file,
            error_code="RESUME_UNREADABLE",
            error_message=(
                "We couldn't read text from that resume file. If it's a scanned PDF or an image, "
                "paste your resume text instead."
            ),
            min_chars=MIN_RESUME_CHARS,
        )
    return source.resume_text.strip()


@app.get("/health")
def health():
    return {"status": "ok", **({"replay_mode": True} if REPLAY_MODE else {})}


@app.get("/api/v1/demo-resume", response_model=DemoResumeResponse)
def demo_resume_endpoint():
    """The exact demo resume the analysis endpoints use when use_demo=true."""
    return {**DEMO_PROFILE, "text": DEMO_RESUME}


@app.post("/api/v1/parse-resume")
@limiter.limit("60/hour")
def parse_resume_endpoint(request: Request, resume_file: UploadFile = File(...)):
    """Check an uploaded resume can be read, before any AI run is spent on it. No AI call."""
    text = _extract_file_text(
        resume_file,
        error_code="RESUME_UNREADABLE",
        error_message=(
            "We couldn't read text from that resume file. If it's a scanned PDF or an image, "
            "paste your resume text instead."
        ),
        min_chars=MIN_RESUME_CHARS,
    )
    return {"ok": True, "chars": len(text)}


@app.post("/api/v1/fit-score", response_model=FitScoreResponse)
@limiter.limit("10/hour")
def fit_score_endpoint(
    request: Request,
    job_description: str = Form(""),
    resume_text: Optional[str] = Form(None),
    resume_file: Optional[UploadFile] = File(None),
    use_demo: bool = Form(False),
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
):
    logger.info("POST /api/v1/fit-score")
    resolved_resume = _resolve_resume(resume_text, resume_file, use_demo)
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    try:
        result = analyse_fit(job_description, resolved_resume)
        return result
    except llm.ReplayMissError:
        raise
    except RuntimeError as exc:
        logger.error("fit-score failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "LLM_ERROR", "message": "Failed to generate fit score. Please try again."},
        )
    except Exception as exc:
        logger.error("Unexpected error in fit-score: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."},
        )


@app.post("/api/v1/tailor-resume", response_model=TailorResumeResponse)
@limiter.limit("10/hour")
def tailor_resume_endpoint(
    request: Request,
    job_description: str = Form(""),
    resume_text: Optional[str] = Form(None),
    resume_file: Optional[UploadFile] = File(None),
    use_demo: bool = Form(False),
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
    shared_context: Optional[str] = Form(None),
):
    logger.info("POST /api/v1/tailor-resume")
    resolved_resume = _resolve_resume(resume_text, resume_file, use_demo)
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    parsed_context = None
    if shared_context:
        try:
            parsed_context = json.loads(shared_context)
        except (json.JSONDecodeError, ValueError):
            pass
    try:
        result = analyse_ats(job_description, resolved_resume, parsed_context)
        return result
    except llm.ReplayMissError:
        raise
    except RuntimeError as exc:
        logger.error("tailor-resume failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "LLM_ERROR", "message": "Failed to generate resume suggestions. Please try again."},
        )
    except Exception as exc:
        logger.error("Unexpected error in tailor-resume: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."},
        )


@app.post("/api/v1/generate-brief", response_model=GenerateBriefResponse)
@limiter.limit("3/hour")
def generate_brief_endpoint(
    request: Request,
    job_description: str = Form(""),
    company_name: str = Form(...),
    company_location: str = Form(...),
    company_url: str = Form(...),
    resume_text: Optional[str] = Form(None),
    resume_file: Optional[UploadFile] = File(None),
    use_demo: bool = Form(False),
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
    shared_context: Optional[str] = Form(None),
):
    logger.info("POST /api/v1/generate-brief for company: %s", company_name)
    resolved_resume = _resolve_resume(resume_text, resume_file, use_demo)
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    parsed_context = None
    if shared_context:
        try:
            parsed_context = json.loads(shared_context)
        except (json.JSONDecodeError, ValueError):
            pass
    try:
        company_research = research_company(company_name, company_location, company_url)
        result = generate_brief(
            job_description,
            company_name,
            company_location,
            company_url,
            resolved_resume,
            company_research,
            parsed_context,
        )
        return result
    except llm.ReplayMissError:
        raise
    except RuntimeError as exc:
        logger.error("generate-brief failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "LLM_ERROR", "message": "Failed to generate brief. Please try again."},
        )
    except Exception as exc:
        logger.error("Unexpected error in generate-brief: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."},
        )
