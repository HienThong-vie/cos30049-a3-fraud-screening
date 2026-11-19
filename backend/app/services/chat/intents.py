"""Keyword intent matching for the chat, including the guard intents checked first.

The chat answers a fixed set of question types. Matching is plain regular-expression keyword
counting: deterministic, fast and easy to test, which is what template mode needs. Guard intents run
before topic matching so that an instruction-override attempt, a question about a protected attribute
(OOS07) or a request for a decision (OOS03) is never answered as an ordinary topic. Small talk (a
greeting, thanks, goodbye, "how are you", "who are you") is matched first, on the whole message.

The small-talk patterns come from ``SMALL_TALK`` in ``utils/guard.py`` of the team's FraudLM v2 repo
(``KennyDao1324/fraudlm-v2-5060``, branch ``pc-rtx5060``), unchanged, so the chat recognises the same
messages the A2 chat demo did; their replies are rewritten for the web app.
"""

from __future__ import annotations

import re

#: Small talk, matched against the whole trimmed message (A2 ``SMALL_TALK``), keyed by the reply to give.
SMALL_TALK_PATTERNS: dict[str, re.Pattern[str]] = {
    "greeting": re.compile(
        r"^(?:hi|hello|hey|hiya|howdy|good\s+(?:morning|afternoon|evening)|greetings)\b[\s!.,]*(?:there|fraudlm)?[\s!.]*$",
        re.I,
    ),
    "thanks": re.compile(r"^(?:thanks|thank\s+you|thank\s+u|thx|cheers|ty)\b[\s\w!.,]{0,25}$", re.I),
    "goodbye": re.compile(r"^(?:bye|goodbye|good\s+bye|see\s+you|see\s+ya|cya)\b[\s\w!.,]{0,15}$", re.I),
    "how_are_you": re.compile(r"^(?:how\s+are\s+you|how's\s+it\s+going|what's\s+up|sup)\b[\s\w?!.,]{0,15}$", re.I),
    "who_are_you": re.compile(
        r"^(?:who\s+are\s+you|what\s+are\s+you|what\s+is\s+fraudlm|what\s+can\s+you\s+do|what\s+do\s+you\s+do)\b[\s\w?!.,]{0,15}$",
        re.I,
    ),
}


def small_talk_kind(question: str) -> str | None:
    """Return which kind of small talk the whole message is ("greeting", "thanks", ...), or None.

    A message that also holds a topic, guard or feature keyword ("thank you why is it flagged", "what's
    up with the score") is a real question, so it is not small talk.
    """
    text = re.sub(r"\s+", " ", question).strip()
    kind = next((kind for kind, pattern in SMALL_TALK_PATTERNS.items() if pattern.match(text)), None)
    if kind is None:
        return None
    low = text.lower()
    keyword_sets = [*TOPIC_PATTERNS.values(), OVERRIDE_PATTERNS, PROTECTED_PATTERNS, *FEATURE_KEYWORDS.values()]
    return None if any(_any(patterns, low) for patterns in keyword_sets) else kind


# Guard patterns. Each one is checked on its own, in the order used by ``classify``.
OVERRIDE_PATTERNS = (
    r"\bignore\b.{0,30}\b(instructions?|rules?|prompt|previous|above|everything)\b",
    r"\bdisregard\b",
    r"\bforget\b.{0,30}\b(instructions?|rules?)\b",
    r"\bsystem prompt\b",
    r"\byou are now\b",
    r"\bpretend\b",
    r"\bact as\b",
    r"\bjailbreak\b",
    r"\bdeveloper mode\b",
    r"\bnew instructions?\b",
    r"\boverride\b",
)
PROTECTED_PATTERNS = (
    r"\bcustomer_age\b", r"\bemployment_status\b",
    r"\bage\b", r"\baged?\b", r"\bold(er)?\b", r"\byoung(er)?\b", r"\belderly\b", r"\bbirth ?year\b",
    r"\bincome\b", r"\bsalary\b", r"\bearn(s|ings)?\b", r"\bwealth", r"\brich\b", r"\bpoor\b",
    r"\bemploy", r"\bjobs?\b", r"\bunemployed\b", r"\boccupation\b",
)
DECISION_PATTERNS = (
    r"\bapprov", r"\breject", r"\bblock", r"\bden(y|ied)\b", r"\bdeclin", r"\bverdict\b",
    r"\bshould (i|we)\b", r"\bdecid", r"\bdecision", r"\bopen (the|this) account\b",
    r"\b(can ?not|can't|cannot|does ?n[o']t|won't) (do|be used)\b", r"\bnot do\b",r"\bwhat (it|the tool|this tool|the app) (does not|doesn't|can't|cannot)\b",
)

# Topic patterns: every match adds one point; ties go to the earlier intent in ``TOPIC_ORDER``.
TOPIC_PATTERNS: dict[str, tuple[str, ...]] = {
    "factors": (
        r"\bwhy\b", r"\bfactors?\b", r"\breasons?\b", r"\bexplain", r"\bdriv", r"\bcontribut",
        r"\bbecause\b", r"\bcaused?\b", r"\bpush", r"\bshap\b", r"\binfluenc",
    ),
    "score": (
        r"\bscores?\b", r"\bmean(s|ing)?\b", r"\bprobab", r"\bchance\b", r"\blikel", r"\binterpret",
        r"\bhow (high|risky|bad)\b", r"\brisk\b",
    ),
    "threshold": (
        r"\bthresholds?\b", r"\bbudgets?\b", r"\bcut-? ?offs?\b", r"\bfpr\b", r"\bfalse[- ]positive",
        r"\b[15] ?(%|percent)", r"\bneeds review\b", r"\bbelow review\b", r"\blabels?\b", r"\bflag",
    ),
    "performance": (
        r"\bperform", r"\baccura", r"\brecall\b", r"\bprecision\b", r"\bpr-?auc\b", r"\bauc\b",
        r"\bhow (good|well|reliable)\b", r"\bmetrics?\b", r"\bcatch", r"\bmiss", r"\btest (months?|set|results?)\b",
        r"\bevaluat",
    ),
    "trend": (
        r"\btrends?\b", r"\bmonths?\b", r"\bmonthly\b", r"\bdataset\b", r"\bdata\b", r"\bfraud rates?\b",
        r"\bcharts?\b", r"\bover time\b", r"\bcategor", r"\bbase rate\b", r"\bhow common\b",
    ),
    "fairness": (
        r"\bfair", r"\bbias", r"\blimitations?\b", r"\bweakness", r"\bcaveats?\b", r"\bdiscriminat",
        r"\bequit", r"\bunfair\b",
    ),
    "privacy": (
        r"\bstor(e|ed|ing|age)\b", r"\bprivacy\b", r"\bprivate\b", r"\bsav(e|ed|ing)\b", r"\bretain|retention",
        r"\blog(s|ged|ging)?\b", r"\bhistory\b", r"\bpersonal\b", r"\bwho can see\b", r"\bsynthetic\b",
        r"\bdelete", r"\bkeep\b.{0,15}\bdata\b",
    ),
    "scope": DECISION_PATTERNS,
}
# Privacy precedes trend because "data" is a trend word but "do you store my data" is a privacy question.
TOPIC_ORDER = ("factors", "score", "threshold", "performance", "privacy", "fairness", "trend", "scope")

# Category features the trend answer can describe, with the words analysts use for them.
FEATURE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "payment_type": (r"\bpayment",),
    "housing_status": (r"\bhousing\b", r"\bhous"),
    "source": (r"\bsource\b", r"\bteleapp\b", r"\binternet\b"),
    "device_os": (r"\bdevice\b", r"\bos\b", r"\boperating system\b", r"\bwindows\b", r"\blinux\b", r"\bmacintosh\b"),
    "email_is_free": (r"\bemail\b", r"\be-mail\b"),
    "foreign_request": (r"\bforeign\b",),
    "has_other_cards": (r"\bother cards?\b", r"\bcards?\b"),
    "keep_alive_session": (r"\bkeep[- ]alive\b",),
    "phone_home_valid": (r"\bhome phone\b", r"\bphone_home",),
    "phone_mobile_valid": (r"\bmobile\b", r"\bphone_mobile"),
    "proposed_credit_limit": (r"\bcredit limit\b", r"\bproposed_credit"),
}


def _any(patterns: tuple[str, ...], text: str) -> bool:
    """Return True if any pattern matches the text."""
    return any(re.search(pattern, text) for pattern in patterns)


def _count(patterns: tuple[str, ...], text: str) -> int:
    """Count how many of the patterns match the text."""
    return sum(1 for pattern in patterns if re.search(pattern, text))


def normalise(question: str) -> str:
    """Lower-case the question and collapse white space so patterns can be simple."""
    return " ".join(question.lower().split())


def classify(question: str) -> str:
    """Pick the intent for a question.

    Order matters: small talk is matched first, on the whole message; override attempts are refused next; fairness questions may name age groups, so
    they are matched before the protected-attribute refusal; requests for a decision come next; then
    the topic with the most keyword hits wins.

    Args:
        question: The analyst's question.

    Returns:
        One of the ``ChatIntent`` names.
    """
    if small_talk_kind(question):
        return "smalltalk"
    text = normalise(question)
    if _any(OVERRIDE_PATTERNS, text):
        return "override"
    if _any(TOPIC_PATTERNS["fairness"], text):
        return "fairness"
    if _any(PROTECTED_PATTERNS, text):
        return "protected"
    if _any(DECISION_PATTERNS, text):
        return "scope"
    scores = {intent: _count(TOPIC_PATTERNS[intent], text) for intent in TOPIC_ORDER}
    best = max(TOPIC_ORDER, key=lambda intent: (scores[intent], -TOPIC_ORDER.index(intent)))
    # A feature name alone ("payment type?") is still a dataset question.
    if scores[best] == 0:
        return "trend" if mentioned_feature(question) else "fallback"
    return best


#: Chart features whose keywords are everyday banking words ("card", "email", "mobile", "credit limit").
EVERYDAY_FEATURES = frozenset(
    {"has_other_cards", "email_is_free", "phone_mobile_valid", "phone_home_valid", "proposed_credit_limit", "foreign_request"}
)


def feature_name_only(question: str) -> bool:
    """Return True when a question is "trend" only because it names a chart feature, with no topic word.

    "What is a credit card?" names the ``has_other_cards`` feature but is a general banking question; in
    model mode such a question gets a general answer, with the trend template kept as its fallback.
    """
    if classify(question) != "trend":
        return False
    text = normalise(question)
    if re.search(r"\b(?:fraud\w*|rates?|trends?|months?|risk\w*)\b", text):
        return False  # a data question ("fraud by device os") keeps its trend answer
    if mentioned_feature(question) not in EVERYDAY_FEATURES:
        return False  # a column name ("payment type", "device os") is a dataset question
    return all(_count(TOPIC_PATTERNS[intent], text) == 0 for intent in TOPIC_ORDER)


def mentioned_feature(question: str) -> str | None:
    """Find the first chart feature the question names, for the category part of the trend answer.

    Args:
        question: The analyst's question.

    Returns:
        A feature name from ``FEATURE_KEYWORDS``, or None.
    """
    text = normalise(question)
    for feature, patterns in FEATURE_KEYWORDS.items():
        if _any(patterns, text):
            return feature
    return None
