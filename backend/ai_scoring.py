"""
backend/ai_scoring.py

Real AI-based carbon credit scoring using OpenAI or Google Gemini.
Falls back to the deterministic formula when no API key is configured or
when the AI call fails.
"""

import os
import logging

logger = logging.getLogger(__name__)

# ─── Fallback formula (mirrors the original calculate_carbon_score) ────────────

def _fallback_score(proof_type: str, quantity: float, description: str):
    base_scores = {
        "tree_planting":  0.022,
        "solar_energy":   0.05,
        "wind_energy":    0.04,
        "methane_capture": 0.08,
        "reforestation":  0.03,
        "certificate":    1.0,
        "other":          0.01,
    }
    multiplier = base_scores.get(proof_type, 0.01)
    score = quantity * multiplier
    confidence = min(95, 60 + len(description) * 0.5)
    return round(score, 4), round(confidence, 1)


# ─── OpenAI scoring ───────────────────────────────────────────────────────────

async def _openai_score(proof_type: str, quantity: float, description: str, evidence_url: str):
    import openai

    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        return None

    client = openai.AsyncOpenAI(api_key=api_key)

    prompt = f"""You are an expert carbon credit auditor. Analyse the following carbon offset proof and provide:
1. An estimated carbon score (tonnes CO2e verified) — a float.
2. A confidence percentage (0-100) reflecting how reliable the proof is.

Proof details:
- Type: {proof_type}
- Quantity claimed: {quantity} tonnes CO2e
- Description: {description}
- Evidence URL: {evidence_url}

Respond ONLY with a JSON object like: {{"score": 12.34, "confidence": 78.5}}
Do not include any other text."""

    response = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
        temperature=0.1,
    )

    import json
    data = json.loads(response.choices[0].message.content)
    score = round(float(data.get("score", 0)), 4)
    confidence = round(float(data.get("confidence", 70)), 1)
    confidence = max(0, min(100, confidence))
    return score, confidence


# ─── Google Gemini scoring ────────────────────────────────────────────────────

async def _gemini_score(proof_type: str, quantity: float, description: str, evidence_url: str):
    import google.genai as genai
    import asyncio
    import json

    api_key = os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        return None

    client = genai.Client(api_key=api_key)

    prompt = f"""You are an expert carbon credit auditor. Analyse the following carbon offset proof and provide:
1. An estimated carbon score (tonnes CO2e verified) — a float.
2. A confidence percentage (0-100) reflecting how reliable the proof is.

Proof details:
- Type: {proof_type}
- Quantity claimed: {quantity} tonnes CO2e
- Description: {description}
- Evidence URL: {evidence_url}

Respond ONLY with a JSON object like: {{"score": 12.34, "confidence": 78.5}}
Do not include any other text."""

    # google-genai is sync; run in executor to avoid blocking the event loop
    loop = asyncio.get_event_loop()
    response = await loop.run_in_executor(
        None,
        lambda: client.models.generate_content(
            model="gemini-2.0-flash",
            contents=prompt,
        ),
    )

    text = response.text.strip()
    # Strip markdown code fences if present
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    data = json.loads(text)
    score = round(float(data.get("score", 0)), 4)
    confidence = round(float(data.get("confidence", 70)), 1)
    confidence = max(0, min(100, confidence))
    return score, confidence


# ─── Public entry point ───────────────────────────────────────────────────────

async def ai_carbon_score(
    proof_type: str,
    quantity: float,
    description: str,
    evidence_url: str = "",
):
    """
    Analyse a carbon credit proof and return (score, confidence).

    Tries OpenAI first, then Google Gemini, then falls back to the
    deterministic formula so this function never raises in production.
    """
    # Try OpenAI
    try:
        result = await _openai_score(proof_type, quantity, description, evidence_url)
        if result is not None:
            logger.info("AI carbon score computed via OpenAI: %s", result)
            return result
    except Exception as exc:
        logger.warning("OpenAI scoring failed: %s", exc)

    # Try Google Gemini
    try:
        result = await _gemini_score(proof_type, quantity, description, evidence_url)
        if result is not None:
            logger.info("AI carbon score computed via Gemini: %s", result)
            return result
    except Exception as exc:
        logger.warning("Gemini scoring failed: %s", exc)

    # Fallback
    logger.info("Using fallback carbon scoring formula")
    return _fallback_score(proof_type, quantity, description)
