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

from models import (
    FitScoreResponse,
    TailorResumeResponse,
    GenerateBriefResponse,
)
from services.ats_analyser import analyse_fit, analyse_ats
from services.web_researcher import research_company
from services.brief_generator import generate_brief
from services.jd_extractor import extract_jd_from_image

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

limiter = Limiter(key_func=get_remote_address)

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


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"error": {"code": "RATE_LIMITED", "message": "You have reached the limit of 3 brief generations per hour. Please try again later."}},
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


def _resolve_jd(
    job_description: str,
    jd_image: Optional[UploadFile],
    jd_file: Optional[UploadFile],
) -> str:
    if jd_image and jd_image.filename and not job_description.strip():
        media_type = _get_image_media_type(jd_image)
        try:
            return extract_jd_from_image(jd_image.file.read(), media_type)
        except HTTPException:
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
        return _extract_file_text(jd_file)
    return job_description


def _extract_file_text(file: UploadFile) -> str:
    contents = file.file.read()
    name = (file.filename or "").lower()
    if name.endswith(".pdf"):
        with pdfplumber.open(io.BytesIO(contents)) as pdf:
            text = "\n".join(page.extract_text() or "" for page in pdf.pages)
    elif name.endswith(".docx"):
        doc = Document(io.BytesIO(contents))
        text = "\n".join(p.text for p in doc.paragraphs)
    else:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_FILE", "message": "Only .pdf and .docx files are supported."},
        )
    return text.strip()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/fit-score", response_model=FitScoreResponse)
@limiter.limit("10/hour")
def fit_score_endpoint(
    request: Request,
    job_description: str = Form(""),
    resume_text: Optional[str] = Form(None),
    resume_file: Optional[UploadFile] = File(None),
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
):
    logger.info("POST /api/v1/fit-score")
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    resolved_resume = _extract_file_text(resume_file) if resume_file and resume_file.filename else resume_text
    try:
        result = analyse_fit(job_description, resolved_resume)
        return result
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
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
    shared_context: Optional[str] = Form(None),
):
    logger.info("POST /api/v1/tailor-resume")
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    resolved_resume = _extract_file_text(resume_file) if resume_file and resume_file.filename else resume_text
    parsed_context = None
    if shared_context:
        try:
            parsed_context = json.loads(shared_context)
        except (json.JSONDecodeError, ValueError):
            pass
    try:
        result = analyse_ats(job_description, resolved_resume, parsed_context)
        return result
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
    jd_image: Optional[UploadFile] = File(None),
    jd_file: Optional[UploadFile] = File(None),
    shared_context: Optional[str] = Form(None),
):
    logger.info("POST /api/v1/generate-brief for company: %s", company_name)
    job_description = _resolve_jd(job_description, jd_image, jd_file)
    if len(job_description.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": "job_description: ensure this value has at least 50 characters"},
        )
    resolved_resume = _extract_file_text(resume_file) if resume_file and resume_file.filename else resume_text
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
