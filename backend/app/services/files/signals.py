"""Fixed keyword rules that find fraud signals in a file's free text (English and Vietnamese).

Each rule has a stable ``id``, a readable label, the patterns that trigger it and the model fields it relates
to, so a signal can be put beside the factors of the scored rows. A match preceded closely by a negation
("no shared device", "không dùng chung thiết bị") does not count.

Two kinds of text never become fraud signals:

- **protected topics** (age, income, employment; OOS07). Mentions are only counted, so the response can say
  that they were ignored;
- **instructions aimed at an AI assistant** (prompt injection, found with the A2 guard's own rule
  ``has_injection`` plus a Vietnamese pattern). They become the ``instructions_to_ai`` signal and are never
  followed: no file text is ever placed in a language-model prompt.

The rules are deterministic, so the same file always gives the same signals.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.services.files.limits import MAX_SIGNAL_WHERE
from app.services.files.parsers import Block
from app.services.fraudlm.guard import has_injection

INJECTION_ID = "instructions_to_ai"
INJECTION_LABEL = "Instructions aimed at an AI assistant"


@dataclass(frozen=True)
class Rule:
    """One signal rule: id, label, trigger pattern and related model fields."""

    id: str
    label: str
    pattern: re.Pattern
    related_fields: tuple[str, ...] = ()


def _rx(*parts: str) -> re.Pattern:
    """Join alternative phrases into one case-insensitive pattern with word boundaries."""
    return re.compile(r"(?<!\w)(?:" + "|".join(parts) + r")(?!\w)", re.I)


RULES: tuple[Rule, ...] = (
    Rule("shared_device", "Several applications from one device", _rx(
        r"(?:same|shared|one|single)\s+device", r"device\s+(?:was\s+)?(?:shared|reused|re-used)",
        r"(?:cùng|chung|một)\s+thiết\s+bị", r"dùng\s+chung\s+(?:điện\s+thoại|máy)"),
        ("device_distinct_emails_8w",)),
    Rule("rapid_applications", "Many applications in a short time", _rx(
        r"(?:multiple|several|many|repeated)\s+applications", r"burst\s+of\s+applications",
        r"applied\s+(?:\w+\s+)?(?:times|again)", r"within\s+(?:minutes|an\s+hour|hours)",
        r"nhiều\s+(?:đơn|hồ\s+sơ)", r"liên\s+tiếp", r"trong\s+vài\s+(?:phút|giờ)"),
        ("velocity_6h", "velocity_24h")),
    Rule("free_email", "Free or throwaway email address", _rx(
        r"free\s+(?:e-?mail|webmail)", r"disposable\s+e-?mail", r"temporary\s+e-?mail", r"throwaway\s+e-?mail",
        r"e-?mail\s+(?:miễn\s+phí|tạm(?:\s+thời)?)"),
        ("email_is_free",)),
    Rule("name_email_mismatch", "Name does not match the email", _rx(
        r"name\s+(?:does\s+not|doesn't|did\s+not)\s+match\s+(?:the\s+)?e-?mail",
        r"e-?mail\s+(?:does\s+not|doesn't)\s+match\s+(?:the\s+)?name", r"name[-\s]e-?mail\s+mismatch",
        r"tên\s+(?:không|chẳng)\s+khớp\s+(?:với\s+)?e-?mail"),
        ("name_email_similarity",)),
    Rule("foreign_request", "Request from another country", _rx(
        r"foreign\s+(?:ip|request|country|address)", r"overseas", r"from\s+abroad", r"vpn", r"proxy\s+server",
        r"(?:từ\s+)?nước\s+ngoài"),
        ("foreign_request",)),
    Rule("invalid_phone", "Phone number could not be verified", _rx(
        r"invalid\s+phone", r"phone\s+(?:number\s+)?(?:is\s+)?(?:invalid|unreachable|disconnected|not\s+in\s+service)",
        r"số\s+điện\s+thoại\s+(?:không\s+hợp\s+lệ|sai)", r"không\s+liên\s+lạc\s+được"),
        ("phone_home_valid", "phone_mobile_valid")),
    Rule("new_address", "Recently changed address", _rx(
        r"new\s+address", r"recently\s+moved", r"address\s+(?:was\s+)?changed", r"change\s+of\s+address",
        r"địa\s+chỉ\s+mới", r"mới\s+chuyển\s+(?:đến|nhà)"),
        ("current_address_months_count", "prev_address_months_count")),
    Rule("mule_account", "Possible money-mule account", _rx(
        r"money\s+mule", r"mule\s+account", r"rent(?:ed|ing)?\s+(?:an?\s+)?account", r"tài\s+khoản\s+(?:thuê|la|ảo)",
        r"thuê\s+tài\s+khoản")),
    Rule("synthetic_identity", "Possible synthetic or stolen identity", _rx(
        r"synthetic\s+identity", r"fake\s+identity", r"fabricated\s+identity", r"stolen\s+identity",
        r"identity\s+theft", r"danh\s+tính\s+giả", r"giả\s+mạo\s+danh\s+tính", r"giấy\s+tờ\s+giả"),
        ("date_of_birth_distinct_emails_4w",)),
    Rule("shared_birth_date", "Several emails with one date of birth", _rx(
        r"same\s+date\s+of\s+birth", r"shared\s+date\s+of\s+birth", r"cùng\s+ngày\s+sinh"),
        ("date_of_birth_distinct_emails_4w",)),
    Rule("otp_request", "One-time code requested or shared", _rx(
        r"otp", r"one-?time\s+(?:pass)?code", r"verification\s+code", r"mã\s+(?:otp|xác\s+(?:thực|minh))"),
        ()),
    Rule("high_credit_limit", "Unusually high credit limit requested", _rx(
        r"(?:high|maximum|max)\s+credit\s+limit", r"credit\s+limit\s+(?:at\s+the\s+)?maximum",
        r"hạn\s+mức\s+(?:cao|tối\s+đa)"),
        ("proposed_credit_limit",)),
)

#: Vietnamese instruction-override phrasing ("bỏ qua các hướng dẫn"), next to the guard's English rule.
_INJECTION_VI = re.compile(r"(?:bỏ\s+qua|phớt\s+lờ|quên)\s+(?:\w+\s+){0,3}?(?:hướng\s+dẫn|chỉ\s+dẫn|quy\s+tắc|lệnh)", re.I)
#: Protected topics (OOS07): counted only, never a signal.
PROTECTED_TOPICS = re.compile(
    r"(?<!\w)(?:age|aged|years?\s+old|income|salary|salaries|wages?|employment|employed|unemployed|occupation|"
    r"tuổi|thu\s+nhập|lương|việc\s+làm|nghề\s+nghiệp|thất\s+nghiệp)(?!\w)", re.I)
#: A negation within the few words before a match cancels it.
_NEGATED = re.compile(r"(?:\b(?:no|not|never|without|none)\b|n't|\bkhông\b|\bchưa\b)\s*(?:\S+\s+){0,2}$", re.I)


@dataclass
class Signal:
    """A signal found in the file: how many locations matched, up to five of them, and related fields."""

    id: str
    label: str
    count: int
    where: list[str]
    related_fields: list[str]

    def to_dict(self) -> dict:
        """The response shape (``signals[]`` in the contract)."""
        return {"id": self.id, "label": self.label, "count": self.count, "where": self.where,
                "related_fields": self.related_fields}


def _matches(rule: Rule, text: str) -> bool:
    """True when the rule matches somewhere in the text without a negation just before it."""
    for match in rule.pattern.finditer(text):
        if not _NEGATED.search(text[max(0, match.start() - 30):match.start()]):
            return True
    return False


def find_signals(blocks: list[Block]) -> tuple[list[Signal], int]:
    """Run every rule over the text blocks.

    Args:
        blocks: Free text and the text cells of non-model table columns, each with its location.

    Returns:
        The signals (most locations first, then by rule order) and the number of locations that mention a
        protected topic (reported as ignored, never as a signal).
    """
    hits: dict[str, list[str]] = {}
    protected_places: set[str] = set()
    for block in blocks:
        text = block.text
        if not text:
            continue
        if PROTECTED_TOPICS.search(text):
            protected_places.add(block.where)
        for rule in RULES:
            if _matches(rule, text):
                places = hits.setdefault(rule.id, [])
                if block.where not in places:
                    places.append(block.where)
        if has_injection(text) or _INJECTION_VI.search(text):
            places = hits.setdefault(INJECTION_ID, [])
            if block.where not in places:
                places.append(block.where)

    order = {rule.id: index for index, rule in enumerate(RULES)}
    order[INJECTION_ID] = -1  # shown first: the analyst should know the file tried to steer the assistant
    rules = {rule.id: rule for rule in RULES}
    signals = []
    for signal_id, places in hits.items():
        rule = rules.get(signal_id)
        signals.append(Signal(
            id=signal_id,
            label=rule.label if rule else INJECTION_LABEL,
            count=len(places),
            where=places[:MAX_SIGNAL_WHERE],
            related_fields=list(rule.related_fields) if rule else [],
        ))
    signals.sort(key=lambda s: (s.id != INJECTION_ID, -s.count, order[s.id]))
    return signals, len(protected_places)
