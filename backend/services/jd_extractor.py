import base64
import os
import logging

from services import llm

logger = logging.getLogger(__name__)


def extract_jd_from_image(image_bytes: bytes, media_type: str) -> str:
    b64 = base64.standard_b64encode(image_bytes).decode("utf-8")

    response = llm.create_message("jd_image", dict(
        model="claude-haiku-4-5-20251001",
        max_tokens=4000,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": media_type,
                            "data": b64,
                        },
                    },
                    {
                        "type": "text",
                        "text": "Extract the complete job description text from this image. Return only the raw text with no formatting or commentary.",
                    },
                ],
            }
        ],
    ))

    text = llm.text_of(response).strip()
    if not text:
        raise RuntimeError("No text extracted from image")
    logger.info("JD image extraction returned %d chars", len(text))
    return text
