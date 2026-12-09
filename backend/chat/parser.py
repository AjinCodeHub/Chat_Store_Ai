import json
import re
from decimal import Decimal
import requests
from django.conf import settings
from store.models import Product, ProductAlias
from store.voice_parser import UNIT_SYNONYMS

WORD_NUMBERS = {
    'zero': 0,
    'one': 1,
    'two': 2,
    'three': 3,
    'four': 4,
    'five': 5,
    'six': 6,
    'seven': 7,
    'eight': 8,
    'nine': 9,
    'ten': 10,
    'a': 1,
    'an': 1,
}


def normalize_number_phrases(text: str) -> str:
    """Convert fraction/word phrases like 'half kg', 'quarter kg', 'one and half kg' to decimals."""
    t = text
    t = re.sub(r'\b(one|1)\s+and\s+(?:a\s+)?half\b', '1.5', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(two|2)\s+and\s+(?:a\s+)?half\b', '2.5', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(three|3)\s+and\s+(?:a\s+)?half\b', '3.5', t, flags=re.IGNORECASE)
    t = re.sub(r'\bhalf\b', '0.5', t, flags=re.IGNORECASE)
    t = re.sub(r'\bquarter\b', '0.25', t, flags=re.IGNORECASE)
    for word, val in WORD_NUMBERS.items():
        if word in ('a', 'an'):
            # Only replace 'a kg' / 'a litre' / 'a dozen' / 'a packet'
            t = re.sub(
                rf'\b{word}\s+(kg|kilo|litre|liter|dozen|packet|pack|piece)\b',
                rf'{val} \1',
                t,
                flags=re.IGNORECASE,
            )
        else:
            t = re.sub(rf'\b{word}\b', str(val), t, flags=re.IGNORECASE)
    return t


def _build_catalog_terms():
    """Return list of (term_lower, product) sorted longest-first for greedy matching."""
    terms = []
    for p in Product.objects.prefetch_related('aliases').all():
        terms.append((p.name.lower(), p))
        for a in p.aliases.all():
            if a.text:
                terms.append((a.text.lower(), p))
    # Sort longest first so 'toor dal' matches before 'dal', 'coconut oil' before 'oil'
    terms.sort(key=lambda x: len(x[0]), reverse=True)
    return terms


def extract_phone(text: str):
    """Extract a 10-digit phone number (allowing optional +91 prefix)."""
    cleaned = re.sub(r'(?:\+91[\s-]?)', '', text)
    m = re.search(r'(?<!\d)(\d{10})(?!\d)', cleaned)
    if m:
        num = m.group(1)
        if len(set(num)) > 1:
            return num
    # Detect an invalid phone attempt (e.g. 5-9 or 11+ digits when user mentions phone/number or just digits)
    return None


def get_invalid_phone_reason(text: str):
    """Return a clear, specific error message if the user attempted an invalid phone number."""
    stripped = text.strip()
    candidate = None
    if re.fullmatch(r'[\d\s\-+]{4,20}', stripped) and not extract_phone(stripped):
        candidate = stripped
    else:
        m = re.search(
            r'(?:phone|mobile|number|ph|call)\s*(?:is|:)?\s*([\d\s\-+]{4,20})',
            text,
            re.I,
        )
        if m and not extract_phone(m.group(1)):
            candidate = m.group(1).strip()

    if not candidate:
        return None

    digits = re.sub(r'\D', '', re.sub(r'^\+?91[\s-]?', '', candidate))
    if not digits:
        return "That doesn't look like a valid 10-digit mobile number. Please share a valid 10-digit mobile number."
    if len(digits) == 10 and len(set(digits)) == 1:
        return f"'{digits}' cannot have all identical digits. Please share a valid 10-digit mobile number."
    if len(digits) != 10:
        return (
            f"You entered {len(digits)} digits ({digits}), but a mobile number must be exactly 10 digits. "
            "Please share a valid 10-digit mobile number."
        )
    return "Please share a valid 10-digit mobile number."


def has_invalid_phone_attempt(text: str) -> bool:
    return get_invalid_phone_reason(text) is not None


def extract_payment_method(text: str):
    lower = text.lower()
    if re.search(r'\b(cash on delivery|cod|cash)\b', lower):
        return 'COD'
    if re.search(r'\b(digital payment|digital|upi|gpay|phonepe|paytm|razorpay|online|card)\b', lower):
        return 'DIGITAL'
    return None


def extract_address(text: str):
    m = re.search(
        r'(?:address\s+is|address\s*:|deliver\s+to|delivery\s+to|delivery\s+address\s+is)\s+(.+)$',
        text,
        re.IGNORECASE,
    )
    if not m:
        return None
    addr = m.group(1).strip()
    # Strip trailing phone number or payment phrase
    addr = re.sub(r'(?<!\d)\d{10}(?!\d)', '', addr)
    addr = re.sub(
        r'\b(?:in\s+)?(?:cash on delivery|cod|digital payment|upi|online)\b',
        '',
        addr,
        flags=re.IGNORECASE,
    )
    addr = re.sub(r'\s+', ' ', addr).strip(' ,.-')
    return addr if len(addr) >= 3 else None


def extract_items_rule_based(text: str):
    """Extract [{name, product_id, quantity, unit}] from natural text."""
    norm = normalize_number_phrases(text)
    lower = norm.lower()
    catalog_terms = _build_catalog_terms()

    # Track character spans already matched so we don't double-match substrings
    matched_spans = []
    found = []
    seen_product_ids = set()

    for term, product in catalog_terms:
        if product.id in seen_product_ids:
            continue
        # Word-boundary for ASCII terms, substring for Indic scripts
        if term.isascii():
            pattern = re.compile(rf'\b{re.escape(term)}\b', re.IGNORECASE)
        else:
            pattern = re.compile(re.escape(term))
        for m in pattern.finditer(lower):
            start, end = m.span()
            if any(not (end <= s or start >= e) for s, e in matched_spans):
                continue
            matched_spans.append((start, end))
            seen_product_ids.add(product.id)

            # Look immediately BEFORE the product name (within 25 chars) for qty + optional unit
            before = lower[max(0, start - 25):start]
            qty = None
            unit = None

            # Match number + optional unit right before product (e.g. "2 kg ", "0.5kg ", "250 grams ")
            q_before = re.search(
                r'(\d+(?:\.\d+)?)\s*([a-zA-Z\u0B80-\u0BFF\u0D00-\u0D7F]+)?\s*$',
                before.strip(),
            )
            if q_before:
                # Ensure there isn't a word like 'and' or ',' separating a previous item's qty
                tail_check = before[q_before.start():]
                if not re.search(r'\b(and|or|,)\b', tail_check):
                    raw_u = (q_before.group(2) or '').lower()
                    if not raw_u or raw_u in UNIT_SYNONYMS:
                        qty = float(q_before.group(1))
                        unit = UNIT_SYNONYMS.get(raw_u) if raw_u else None

            # If not found before, look immediately AFTER product name (e.g. "rice 2kg")
            if qty is None:
                after = lower[end:min(len(lower), end + 20)]
                q_after = re.match(
                    r'^\s*(?::|-)?\s*(\d+(?:\.\d+)?)\s*([a-zA-Z\u0B80-\u0BFF\u0D00-\u0D7F]+)?',
                    after,
                )
                if q_after:
                    raw_u = (q_after.group(2) or '').lower()
                    if not raw_u or raw_u in UNIT_SYNONYMS:
                        qty = float(q_after.group(1))
                        unit = UNIT_SYNONYMS.get(raw_u) if raw_u else None

            found.append(
                {
                    'name': product.name,
                    'product_id': product.id,
                    'quantity': qty,
                    'unit': unit,
                }
            )
            break

    return found


def rule_based_parse(text: str, has_active_draft: bool = False) -> dict:
    raw = (text or '').strip()
    lower = raw.lower()

    # Cancel order intent (check before ORDER_STATUS because "cancel my order" contains "my order")
    if re.search(r'\b(cancel)\b', lower):
        code_m = re.search(r'#?(\d{4,6})\b', lower)
        return {
            'intent': 'CANCEL_ORDER',
            'order_code': code_m.group(1) if code_m else None,
        }

    # Edit order intent (only when explicitly saying edit/change/add to my order)
    if re.search(r'\b(edit|change|modify)\s+(?:my\s+)?order\b', lower) or re.search(
        r'\bto\s+my\s+order\b', lower
    ):
        return {
            'intent': 'EDIT_ORDER',
            'items': extract_items_rule_based(raw),
            'address': extract_address(raw),
            'payment_method': extract_payment_method(raw),
        }

    # Order status intent
    if re.search(r'\b(where is my order|order status|track|my order|status)\b', lower):
        code_m = re.search(r'#?(\d{4,6})\b', lower)
        return {
            'intent': 'ORDER_STATUS',
            'order_code': code_m.group(1) if code_m else None,
        }

    # Enquiry intent
    if re.search(
        r"\b(what do you have|what's available|whats available|available|show|list|menu|products|items|price|cost|rate|do you have)\b",
        lower,
    ):
        return {
            'intent': 'ENQUIRY',
            'enquiry_query': raw,
        }

    items = extract_items_rule_based(raw)
    payment_method = extract_payment_method(raw)
    address = extract_address(raw)
    phone = extract_phone(raw)

    if items or payment_method or address or phone or has_active_draft:
        return {
            'intent': 'PLACE_ORDER',
            'items': items,
            'payment_method': payment_method,
            'address': address,
            'phone': phone,
            'raw_text': raw,
        }

    if re.search(r'\b(hi|hello|hey|namaste|vanakkam|thanks|thank you|ok|bye)\b', lower):
        return {'intent': 'SMALLTALK'}

    # Fallback: treat unknown short query as enquiry if it mentions a category or word, else smalltalk
    return {'intent': 'SMALLTALK'}


def llm_parse(text: str) -> dict | None:
    provider = getattr(settings, 'LLM_PROVIDER', 'none').lower()
    api_key = getattr(settings, 'LLM_API_KEY', '')
    if provider in ('', 'none') or not api_key:
        return None

    system_prompt = (
        'You are an NLU extractor for a grocery store chatbot. '
        'Read the customer message and return ONLY valid JSON with keys: '
        'intent (ENQUIRY|PLACE_ORDER|ORDER_STATUS|CANCEL_ORDER|EDIT_ORDER|SMALLTALK), '
        'items (list of {name, quantity, unit}), '
        'payment_method ("COD"|"DIGITAL"|null), '
        'address (string|null), phone (string|null), '
        'enquiry_query (string|null), order_code (string|null). '
        'Never invent products, prices, or stock.'
    )

    try:
        if provider in ('openai', 'openai_compatible'):
            base_url = getattr(settings, 'LLM_BASE_URL', '') or 'https://api.openai.com/v1'
            model = getattr(settings, 'LLM_MODEL', 'gpt-4o-mini')
            resp = requests.post(
                f'{base_url.rstrip("/")}/chat/completions',
                headers={
                    'Authorization': f'Bearer {api_key}',
                    'Content-Type': 'application/json',
                },
                json={
                    'model': model,
                    'temperature': 0,
                    'response_format': {'type': 'json_object'},
                    'messages': [
                        {'role': 'system', 'content': system_prompt},
                        {'role': 'user', 'content': text},
                    ],
                },
                timeout=8,
            )
            resp.raise_for_status()
            content = resp.json()['choices'][0]['message']['content']
            return json.loads(content)

        if provider == 'gemini':
            model = getattr(settings, 'LLM_MODEL', 'gemini-2.0-flash')
            resp = requests.post(
                f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}',
                json={
                    'contents': [{'parts': [{'text': f'{system_prompt}\n\nCustomer: {text}'}]}],
                    'generationConfig': {'responseMimeType': 'application/json', 'temperature': 0},
                },
                timeout=8,
            )
            resp.raise_for_status()
            content = resp.json()['candidates'][0]['content']['parts'][0]['text']
            return json.loads(content)
    except Exception:
        return None

    return None


def parse_customer_message(text: str, has_active_draft: bool = False) -> dict:
    """Hybrid parser: try LLM if configured, else use deterministic rule-based parser."""
    llm_result = llm_parse(text)
    if isinstance(llm_result, dict) and llm_result.get('intent'):
        llm_result['raw_text'] = text
        return llm_result
    return rule_based_parse(text, has_active_draft=has_active_draft)
