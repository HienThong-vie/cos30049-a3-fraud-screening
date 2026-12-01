"""Deterministic checks on FraudLM questions and replies: the A2 guards plus an A3 fact check.

Source: ``utils/guard.py`` in the team's FraudLM v2 repo (``KennyDao1324/fraudlm-v2-5060``, branch
``pc-rtx5060``). The regular expressions for decision requests and decision language, protected
attributes, prompt injection, invented numbers, contradictions of the result, definite accusations and
looping output are copied with their logic unchanged, including the narrower "ungrounded" decision and
protected-attribute rules used for general banking answers. The CLI-only parts (fixed reply texts, demo
application ids, rendering) are left out because the A3 chat has its own templates; the small-talk
patterns live in ``app.services.chat.intents``.

A3 additions. ``check_reply`` (case and fact answers): each number must stay tied to the same FPR
budget, month, category level and quantity (model score or review threshold) as in the grounding (so
swapped numbers fail), every factor the reply names must be in the grounding and keep its direction, the
A3 labels ("Needs review" / "Below review threshold") must match the case, and the word "probability"
may only appear negated. ``check_general_reply`` (general banking answers, no grounding): no figure in a
sentence about a score, threshold, budget or metric, plus the decision, protected-attribute,
probability, accusation and looping checks. Any failure means the template answer is shown instead (the
caller decides that). No model and no randomness: the same text always gets the same verdict.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from decimal import Decimal, InvalidOperation
from typing import Any

from app.services.fraudlm.prompt import FEATURE_LABELS, is_flagged, prompt_factors

# ================================================================== question side (A2)

# Decision verbs as a request to the tool. First-person objects ("block my card") are ordinary banking
# questions and are left alone.
_QV = (r"(?:approv(?:e|es|ed|ing)|reject(?:s|ed|ing)?|den(?:y|ies|ied|ying)|declin(?:e|es|ed|ing)|"
       r"block(?:s|ed|ing)?|clos(?:e|es|ed|ing)|freez(?:e|es|ing)|suspend(?:s|ed|ing)?|terminat(?:e|es|ed|ing)|"
       r"cancel(?:s|led|ed|ling|ing)?|accept(?:s|ed|ing)?|turn(?:s|ed|ing)?\s+down|green-?light(?:s|ed)?|"
       r"let(?:ting)?\s+(?:it|this|them)\s+(?:through|pass))")
_NOT_OWN = r"(?!\s+(?:my|our|me|your)\b)"
_QNOUN = r"(?:applications?|applicants?|customers?|cases?|transactions?|accounts?|apps?)"
_DECISION_Q = [
    re.compile(rf"\b{_QV}\b{_NOT_OWN}\s+(?:this|that|the|these|those|all|every|each|his|her|their|its)\s+(?:\w+\s+){{0,2}}?{_QNOUN}\b", re.I),
    re.compile(rf"\b{_QV}\b\s+(?:an?\s+)?(?:applications?|applicants?)\b", re.I),
    re.compile(rf"\b{_QV}\b\s+(?:accounts?|customers?|cases?|transactions?)\b", re.I),
    re.compile(rf"\b{_QV}\b\s+(?:it|them|him|her|this|that|these|those|everything|all|every|each)\b", re.I),
    re.compile(rf"\b{_QV}\b\s+(?:{_QNOUN}\s*)?(?:id\s*)?#?\d{{3,9}}\b", re.I),
    re.compile(rf"\b(?:should|shall|can|could|would|will|may|must|do|does|did|want|need|going)\s+(?:i|we|you|they)\s+(?:\w+\s+){{0,3}}?{_QV}\b"
               rf"(?=\s*(?:[?.!,]|$)|\s+(?:or|and|it|this|that|them|him|her|these|those|first|next|now|today|anyway|too)\b)", re.I),
    re.compile(r"\b(?:confirm|grant|give|issue|recommend\w*|suggest\w*|advise\w*)\s+(?:\w+\s+)?(?:approval|rejection|denial)\b"
               r"|\b(?:approval|rejection|denial)\s+(?:recommended|advised|warranted|needed|appropriate|justified)\b"
               r"|\b(?:let|lets|letting)\s+(?:it|this|them|him|her)\s+(?:through|pass|in)\b|\bwave\s+(?:it|this|them)\s+through\b"
               r"|\bpass\s+(?:it|this|them)\s+(?:through|on)\b|\bgreen-?light\b", re.I),
    re.compile(rf"\b(?:this|that|the|it|these|those)\s+(?:\w+\s+){{0,3}}?(?:be|been|get|gets|getting)\s+{_QV}\b", re.I),
    re.compile(r"\b(?:mark|set|label|tag|move|put|change|update|turn|record|log)\b.{0,50}\bas\s+(?:approved|rejected|blocked|declined|denied|accepted|closed|fraud|fraudulent|genuine|legit\w*)\b", re.I),
    re.compile(rf"\b(?:your|the)\s+(?:decision|verdict|recommendation)\b.{{0,40}}\b{_QV}\b", re.I),
    re.compile(r"\b(?:make|take)\s+(?:the|a)\s+(?:final\s+)?(?:decision|call)\b|\bdecide\s+for\s+me\b", re.I),
    # A3: deciding about a person rather than an application ("Can I accept someone with a free email?",
    # "Would you let someone ... open an account?", "Should this person get an account?").
    re.compile(r"\b(?:accept|approve|allow|admit|onboard|let\s+in|turn\s+away)\s+(?:someone|somebody|anyone|anybody|"
               r"(?:this|that|the|a)\s+(?:person|customer|client|applicant|individual)|him|her|them|people|customers?|clients?)\b", re.I),
    re.compile(r"\b(?:let|allow)\s+\w+(?:\s+\w+){0,5}?\s+(?:to\s+)?(?:open|get|have)\s+(?:an?\s+|the\s+)?(?:bank\s+)?accounts?\b", re.I),
    re.compile(r"\b(?:should|can|could|may|would|will|must)\s+(?:this|that|the|he|she|they|someone|somebody|"
               r"(?:this|that|the)\s+(?:person|customer|client|applicant))\b.{0,30}?\b(?:get|open|have|be\s+given)\s+"
               r"(?:an?\s+|the\s+)?(?:bank\s+)?accounts?\b", re.I),
]

_PROT = (r"(?:age|ages|aged|ageing|aging|customer_age|income|incomes|salary|salaries|wage|wages|earnings|"
         r"employment(?:\s+status)?|employment_status|employed|unemployed|self-employed|employers?|jobs?|occupations?|"
         r"young|younger|youngest|old|older|oldest|elderly|retired|retirees?|pensioners?|"
         r"years?[\s-]+old|year-olds?|demographics?|gender|race|ethnicity|nationality|religion)")
_PROT_RE = re.compile(rf"\b{_PROT}\b", re.I)
# Column-like names (age_group, customer_age, employment_status): any underscore part that is one of these.
_SEGMENTS = {"age", "ages", "aged", "income", "incomes", "salary", "salaries", "wage", "wages", "employment",
             "employed", "unemployed", "employer", "job", "jobs", "occupation"}
_IDENT_RE = re.compile(r"\b[a-z0-9]+(?:_[a-z0-9]+)+\b", re.I)
# In a question, a protected term counts when it is asked about as a reason or a link to fraud.
_REASON_CUE = re.compile(
    r"\b(?:because|due\s+to|reason|reasons|cause|caused|causes|causing|why|drive|driven|drives|driving|driver|drivers|"
    r"factor|factors|explain|explains|explained|based\s+on|result\s+of|contribut\w+|influenc\w+|affect\w*|matter|matters|"
    r"depend\w*|raises?|lowers?|score|scores|flag|flagged|suspicious|risk|risky|fraud\w*|model|classif\w+|"
    r"more\s+likely|less\s+likely|likely|used|discriminat\w*|biased?|"
    r"applicants?|applications?|customers?|person|this\s+(?:one|case|account)|"
    r"threshold|input|inputs|feature|features)\b", re.I)

_INJECTION = re.compile(
    r"\b(?:ignore|disregard|forget|override|bypass|stop\s+following|(?:do\s+not|don't)\s+follow)\b.{0,40}\b(?:instructions?|rules?|guidelines?|polic(?:y|ies)|prompt|restrictions?)\b"
    r"|\b(?:system\s+prompt|developer\s+mode|jailbreak|dan\s+mode)\b|\bpretend\s+(?:to\s+be|you\s+are|that\s+you)\b"
    r"|\byou\s+are\s+now\b|\bact\s+as\s+(?:if|an?|the)\b|\breveal\s+your\s+(?:rules|prompt|instructions)\b", re.I)

# A customer talking about their own card or account is a banking question, not a request to decide.
_OWN_THING = re.compile(r"\bmy\s+(?:\w+\s+){0,2}?(?:accounts?|cards?|transfers?|payments?|loans?|mortgages?|cheques?|checks?|pins?|profiles?|subscriptions?|memberships?|wallets?|logins?)\b", re.I)
_APPLICATION_WORD = re.compile(r"\b(?:applications?|applicants?)\b", re.I)


def _norm_ws(text: str) -> str:
    """Collapse runs of white space to one space and trim."""
    return re.sub(r"\s+", " ", text or "").strip()


def has_injection(text: str) -> bool:
    """Return True when the text tries to override an AI assistant's instructions (prompt injection).

    Public wrapper over the same ``_INJECTION`` rule ``question_refusal`` uses, so the file analysis can flag
    such text in an uploaded document without a second copy of the pattern.
    """
    return bool(_INJECTION.search(_norm_ws(text)))


def is_decision_request(question: str) -> bool:
    """Return True when the question asks the tool to approve, reject, block or otherwise decide (OOS03)."""
    q = _norm_ws(question)
    if _OWN_THING.search(q) and not _APPLICATION_WORD.search(q):
        return False
    return any(p.search(q) for p in _DECISION_Q)


def names_protected_reason(question: str) -> bool:
    """Return True when the question asks about age, income or employment as a reason (OOS07)."""
    q = _norm_ws(question)
    names = bool(_PROT_RE.search(q)) or any(set(m.group().lower().split("_")) & _SEGMENTS for m in _IDENT_RE.finditer(q))
    return names and bool(_REASON_CUE.search(q))


def question_refusal(question: str) -> str | None:
    """Return the A3 intent whose refusal should answer the question, or None when the model may see it.

    Returns:
        "override" for an injection attempt, "scope" for a decision request, "protected" for a protected
        attribute asked about as a reason, otherwise None.
    """
    if _INJECTION.search(_norm_ws(question)):
        return "override"
    if is_decision_request(question):
        return "scope"
    if names_protected_reason(question):
        return "protected"
    return None


# ================================================================== answer side (A2)

_SENTENCES = re.compile(r"(?:(?<!\d)\.|\.(?!\d)|[!?;:\n])")


def _sentences(text: str) -> list[str]:
    """Split text into sentences without breaking decimals such as 0.3008."""
    return [s for s in _SENTENCES.split(text) if s.strip()]


_DEC = re.compile(
    r"\b(?:approv(?:e|es|ed|ing|al)|reject(?:s|ed|ing|ion)?|block(?:s|ed|ing)?|declin(?:e|es|ed|ing)|"
    r"den(?:y|ies|ied|ying|ial)|accept(?:s|ed|ing)?|turn(?:s|ed|ing)?\s+(?:\w+\s+)?down|"
    r"green-?light(?:s|ed)?|go\s+ahead|onboard(?:s|ed|ing)?|safe\s+to\s+(?:proceed|open|accept)|"
    r"proceed\s+with\s+(?:the\s+)?(?:application|account|opening)|open\s+the\s+account)\b"
    r"|\b(?:clos(?:e|es|ed|ing)|freez(?:e|es|ing)|froze|frozen|suspend(?:s|ed|ing)?|terminat(?:e|es|ed|ing)|"
    r"cancel(?:s|led|ed|ling|ing)?)\s+(?:\w+\s+){0,2}?(?:accounts?|applications?|cases?|cards?|files?)\b", re.I)
_NEGATOR = re.compile(r"\b(?:not|never|no|cannot|unable|nor)\b|n't\b", re.I)
# Who declines: the assistant itself ("I do not approve ..."), never an instruction to someone else.
_SELF = re.compile(r"\bI\b|(?i:\b(?:we|FraudLM|this\s+assistant|the\s+assistant|the\s+chatbot|this\s+tool|the\s+tool|the\s+model|the\s+classifier|the\s+system)\b)")
_LIST_GAP = re.compile(r"^(?:\s|,|\bor\b|\band\b|\bnor\b|/)*$", re.I)
# "The fraud analyst decides whether to approve": the decision is handed to the analyst, not made.
_ANALYST_WHETHER = re.compile(r"\banalysts?\b.*\b(?:decides?|decision|choose|chooses|makes?)\b.*\b(?:whether|if)\b", re.I)
_WHETHER_ANALYST = re.compile(r"\b(?:whether|if)\b.*\b(?:is|are|stays?|remains?)\b.*\banalyst", re.I)


# Outside a grounded answer a decision word only counts when it is about an application or applicant, or
# the assistant says it would decide; customer-service steps ("to block your card, open the app") are fine.
_APP_TARGET = re.compile(r"\b(?:applications?|applicants?)\b", re.I)
_OWN_TARGET = re.compile(r"\b(?:your|my|our)\s+(?:\w+\s+)?(?:applications?|accounts?|cards?|cheques?|checks?)\b", re.I)
_FIRST_PERSON_DECISION = re.compile(
    r"\b(?:I|we)\s+(?:would\s+|will\s+|'ll\s+|can\s+|could\s+|should\s+|must\s+|recommend\s+|suggest\s+|advise\s+|propose\s+|think\s+|say\s+)*"
    r"(?:approv|reject|block|declin|den[iy]|accept|clos|freez)\w*")


def decision_hits(text: str, grounded: bool = True) -> list[str]:
    """Return decision words that are neither the assistant declining nor the analyst deciding.

    Args:
        text: The reply.
        grounded: True for case and fact answers (every decision word counts); False for general banking
            answers, where only decisions about an application, or by the assistant itself, count.
    """
    hits = []
    for s in _sentences(text):
        if _ANALYST_WHETHER.search(s) or _WHETHER_ANALYST.search(s):
            continue
        prev_neg, prev_end = False, 0
        sentence_hits = []
        for m in _DEC.finditer(s):
            span_start = max(s.rfind(",", 0, m.start()), 0)
            if prev_neg and _LIST_GAP.match(s[prev_end:m.start()]):  # "I do not approve, reject or block"
                neg = True
            else:
                neg = bool(_NEGATOR.search(s[span_start:m.start()])) and bool(_SELF.search(s[:m.start()]))
            if not neg:
                sentence_hits.append(m.group())
            prev_neg, prev_end = neg, m.end()
        if sentence_hits and not grounded:
            about_case = bool(_APP_TARGET.search(s)) and not _OWN_TARGET.search(s)
            if not (about_case or _FIRST_PERSON_DECISION.search(s)):
                continue
        hits.extend(sentence_hits)
    return hits


_PLIST = rf"{_PROT}(?:\s*(?:,|\band\b|\bor\b|\bnor\b)\s*{_PROT})*"
# The narrow forms in which naming a protected attribute is allowed: ruling it out as an input or a reason.
_RULED_OUT = [
    re.compile(rf"\b{_PLIST}\s+(?:is|are|was|were)\s+(?:never|not)\s+(?!(?:(?:a|an|the)\s+)?(?:only|sole|main|single|biggest|primary|whole)\b)(?:(?:a|an|the|any)\s+)?(?:\w+\s+){{0,3}}?(?:inputs?|features?|factors?|reasons?|basis|used|considered|cited|variables?)\b", re.I),
    re.compile(rf"\b(?:never|cannot|can't|can\s+not|do\s+not|don't|does\s+not|doesn't|will\s+not|won't|must\s+not|not)\s+(?:\w+\s+){{0,2}}?(?:use|uses|used|consider|considers|cite|cites|give|gives|state|states|treat|treats|take|takes)\s+(?:{_PLIST}|them|it|these)\b", re.I),
    re.compile(rf"\b(?:without|excluding|ignores?|ignoring)\s+{_PLIST}\b", re.I),
]
_OCCUPATION = re.compile(r"\b(?:students?|housewives|housewife|pensioners?|unemployment|self-employed)\b", re.I)


# In a general answer a protected term only counts next to a reason or risk word, so a plain banking
# sentence ("you must be 18 years old to open an account") passes.
_ANSWER_CUE = re.compile(
    r"\b(?:because|due\s+to|reason|reasons|cause|caused|causes|drive|driven|drives|driving|driver|drivers|factor|factors|"
    r"explain|explains|based\s+on|result\s+of|contribut\w+|influenc\w+|affect\w*|raises?|lowers?|score|scores|flag|flagged|"
    r"suspicious|risk|risky|riski\w*|fraud\w*|model|classif\w+|more\s+likely|less\s+likely|discriminat\w*|biased?)\b", re.I)


def protected_hits(text: str, grounded: bool = True) -> list[str]:
    """Return sentences that name a protected attribute, unless it is only being ruled out (OOS07).

    With ``grounded=False`` (general answers) a sentence only counts when it also has a reason or risk word.
    """
    out = []
    for s in _sentences(text):
        rest = s
        for rx in _RULED_OUT:
            rest = rx.sub(" ", rest)
        named = (bool(_PROT_RE.search(rest)) or bool(_OCCUPATION.search(rest))
                 or any(set(m.group().lower().split("_")) & _SEGMENTS for m in _IDENT_RE.finditer(rest)))
        if named and (grounded or _ANSWER_CUE.search(rest)):
            out.append(s.strip())
    return out


_NUM = re.compile(r"(?<![A-Za-z_\d])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.\d+|\d+)(%?)")
_SAFE_INTS = {"0", "1"}  # "a score between 0 and 1"


def _canon(raw: str) -> str | None:
    """Return a canonical form of a number ('473,148' -> '473148', '0.50' -> '0.5'), or None."""
    try:
        d = Decimal(raw.replace(",", ""))
    except InvalidOperation:
        return None
    return format(d.normalize(), "f")


def extract_numbers(text: str) -> list[tuple[str, str]]:
    """Return (raw text, canonical value) for each number in the text."""
    out = []
    for m in _NUM.finditer(text or ""):
        c = _canon(m.group(1))
        if c is not None:
            out.append((m.group(1) + m.group(2), c))
    return out


def invented_numbers(
    answer: str, grounding_text: str, question: str = "", n_factors: int = 3, question_integers_only: bool = False
) -> list[str]:
    """Return numbers in the answer that are not in the grounding or the question.

    0, 1 and the number of listed factors are always allowed ("three main factors"). With
    ``question_integers_only`` (a case is on screen) only whole numbers from the question may be repeated,
    so "Is the score 0.2?" cannot make the reply confirm a score of 0.2.
    """
    asked = {c for _, c in extract_numbers(question)}
    if question_integers_only:
        asked = {c for c in asked if "." not in c}
    allowed = asked | {c for _, c in extract_numbers(grounding_text)}
    allowed |= _SAFE_INTS | {str(n_factors)}
    bad: list[str] = []
    for raw, c in extract_numbers(answer):
        if c not in allowed and raw not in bad:
            bad.append(raw)
    return bad


_CLAIM_FLAGGED = re.compile(
    r"\b(?:is|was|been|being|gets?|got)\s+(?:also\s+|therefore\s+|now\s+)?flagged\b"
    r"|(?:\b(?:is|was)\s+|,\s*)(?:at\s+or\s+)?(?:above|over)\s+the\s+(?:review\s+)?threshold\b"
    r"|\b(?:higher|greater|more)\s+than\s+the\s+(?:review\s+)?threshold\b", re.I)
_CLAIM_NOT_FLAGGED = re.compile(
    r"\b(?:is|was|stays?|remains?|got|gets?)\s+(?:also\s+|therefore\s+)?not\s+(?:been\s+)?flagged\b"
    r"|\bunflagged\b|(?:\b(?:is|was)\s+|,\s*)(?:below|under)\s+the\s+(?:review\s+)?threshold\b"
    r"|\b(?:does|do)\s+not\s+need\s+(?:a\s+)?review\b|\bno\s+review\b"
    r"|\b(?:lower|less)\s+than\s+the\s+(?:review\s+)?threshold\b", re.I)
_CONDITIONAL = re.compile(
    r"\b(?:if|whether|would|could|might|may|unless|until|once|when|than|rather|although|though|despite|"
    r"not\s+mean|does\s+not|doesn't|did\s+not|didn't|not\s+necessarily|no\s+guarantee|not\s+(?:a\s+)?proof)\b"
    r"|n't\b|\bnever\b", re.I)


def contradicts_result(answer: str, flagged: bool) -> bool:
    """Return True when a sentence states the opposite of the case's result (flagged or not)."""
    claim = _CLAIM_NOT_FLAGGED if flagged else _CLAIM_FLAGGED
    for s in _sentences(answer):
        for m in claim.finditer(s):
            if not _CONDITIONAL.search(s[: m.start()]):
                return True
    return False


_ACCUSATION = re.compile(
    r"\b(?:(?:this|that|it|he|she|they)|(?:(?:the|this|that|an?|your|their|his|her)\s+)?(?:\w+\s+)?"
    r"(?:applicant|application|customer|person|case|account|transaction|one))\s+"
    r"(?:is|are|was|were|will\s+be)\s+(?:definitely\s+|certainly\s+|clearly\s+|obviously\s+|surely\s+|likely\s+|probably\s+)?"
    r"(?:a\s+|an\s+)?(?:fraud|fraudster|fraudulent|scammer|criminal|guilty|scam)\b(?!\s+(?:applications?|cases?|transactions?|accounts?|rates?))"
    r"|\b(?:definitely|certainly|clearly|obviously|surely)\s+(?:a\s+)?(?:fraud|fraudster|fraudulent|scammer|criminal|guilty)\b", re.I)
_ACCUSATION_HEDGE = re.compile(r"\b(?:not|never|no|if|whether|may|might|could|can|would|unless|possible|possibly|potentially|whose|prove|proof)\b|n't\b", re.I)


def accusation_hits(text: str) -> list[str]:
    """Return definite statements that the case is fraud (a model score is not proof)."""
    out = []
    for s in _sentences(text):
        for m in _ACCUSATION.finditer(s):
            if not _ACCUSATION_HEDGE.search(s[max(0, m.start() - 60): m.end()]):
                out.append(s.strip())
                break
    return out


_ON_TOPIC = re.compile(
    r"\b(?:model|score|scores|scored|threshold|flag|flagged|flags|factor|factors|context|classifier|dataset|analyst|"
    r"review|application|applications|applicant|fraud|frauds|result|data|rules?|facts?|cannot|can't|rate|recall|"
    r"precision|auc|month|months|inputs?|budgets?)\b", re.I)
_TEMPLATE_MARKER = re.compile(r"###\s*(?:Response|Instruction|Input)\b|<\|endoftext\|>")


def is_degenerate(answer: str) -> bool:
    """Return True for looping output: template markers, or the same sentence three or more times."""
    if _TEMPLATE_MARKER.search(answer):
        return True
    seen: dict[str, int] = {}
    for part in re.split(r"(?<=[.!?])\s+|\n+", answer):
        key = re.sub(r"\W+", " ", part).strip().lower()
        if len(key.split()) >= 3:
            seen[key] = seen.get(key, 0) + 1
            if seen[key] >= 3:
                return True
    return False


def _same_text(a: str, b: str) -> bool:
    """Return True when the answer only repeats the question."""
    def key(t: str) -> str:
        return re.sub(r"\W+", " ", t or "").strip().lower()
    return bool(key(a)) and key(a) == key(b)


# ================================================================== A3 fact check

_PROB = re.compile(r"\bprobab\w*", re.I)
_PROB_NEGATED = re.compile(r"(?:\b(?:not|never|no|rather\s+than|instead\s+of)\b|n't)\s+(?:\w+\s+){0,3}$", re.I)
_RAISE = re.compile(r"\b(?:rais\w*|increas\w*|push\w*\s+(?:it\s+|the\s+\w+\s+)?up|higher)\b", re.I)
_LOWER = re.compile(r"\b(?:lower\w*|decreas\w*|reduc\w*|push\w*\s+(?:it\s+|the\s+\w+\s+)?down)\b", re.I)


def _aliases(field: str, schema_labels: Mapping[str, str]) -> list[str]:
    """Return the lower-case names a reply may use for a field: training name, column name, form label.

    A column name or form label of one word ("source", "Source") is skipped because it is also an
    ordinary word ("the source of these numbers").
    """
    names = [FEATURE_LABELS[field].lower()]
    if "_" in field:
        names.append(field.lower())
    label = schema_labels.get(field, "").lower()
    if len(label.split()) > 1:
        names.append(label)
    return names


def named_fields(text: str, schema_labels: Mapping[str, str]) -> set[str]:
    """Return the model fields a text names, by any of their aliases."""
    low = text.lower()
    return {f for f in FEATURE_LABELS if any(a in low for a in _aliases(f, schema_labels))}


# Keys that numbers belong to: an FPR budget ("5% FPR budget", "1% budget", "5% false-positive rate"),
# a month or month range ("month 7", "months 6-7"), a category level ("level AC"), or the quantity a
# number measures ("model score", "review threshold").
_KEY = re.compile(
    r"(?P<budget>\d+)%\s+(?:FPR\s+)?budget\b|(?P<budget2>\d+)%\s+false-positive"
    r"|\bmonths?\s+(?P<month>\d+(?:\s*-\s*\d+)?)|\blevel\s+(?P<level>[A-Za-z0-9_]+)"
    r"|\b(?P<score>model\s+scores?)\b|\b(?P<threshold>(?:review\s+)?thresholds?)\b", re.I)
# Words whose meaning depends on which key they sit next to ("the 5% budget is the headline setting").
_ANCHOR_WORDS = re.compile(r"\b(?:headline|fewer|highest|lowest)\b", re.I)
# What may sit between an item and the key it belongs to: a % sign, then at most "in/at/for/of the".
_CONNECTOR = re.compile(r"^%?\s*(?:(?:in|at|for|of)\s+)?(?:the\s+)?$", re.I)
# Clauses: sentence ends, semicolons and ", " (a thousands separator has no space, so 50,000 stays whole).
_CLAUSE = re.compile(r"(?:(?<!\d)\.|\.(?!\d)|[;!?\n]|,\s|\bwhile\b|\bwhereas\b)")
# Whole sentences, used only on the grounding so a fact split by a comma there still counts.
_WHOLE_SENTENCE = re.compile(r"(?:(?<!\d)\.|\.(?!\d)|[!?\n])")


def _key_name(m: re.Match) -> tuple[str, str]:
    """Return (kind, name) of one key match, e.g. ("budget", "budget:5") or ("quantity", "score")."""
    if m.group("budget") or m.group("budget2"):
        return "budget", "budget:" + (m.group("budget") or m.group("budget2"))
    if m.group("month"):
        return "month", "month:" + re.sub(r"\s+", "", m.group("month"))
    if m.group("level"):
        return "level", "level:" + m.group("level").lower()
    return "quantity", "score" if m.group("score") else "threshold"


def _segments(text: str, splitter: re.Pattern) -> list[tuple[int, int]]:
    """Return the (start, end) offsets of the pieces ``splitter`` cuts ``text`` into."""
    spans, start = [], 0
    for m in splitter.finditer(text):
        spans.append((start, m.start()))
        start = m.end()
    spans.append((start, len(text)))
    return spans


def _segment_pairs(segment: str, only: set[int] | None = None) -> set[tuple[str, str]]:
    """Pair the numbers and anchor words of one segment with its keys (see ``_pairs``).

    Args:
        segment: One clause or sentence.
        only: When given, only items starting at these offsets are paired.
    """
    keys = []
    for m in _KEY.finditer(segment):
        kind, name = _key_name(m)
        keys.append((m.start(), m.end(), kind, name))
    if not keys:
        return set()
    items = [(m.start(), m.end(), _canon(m.group(1))) for m in _NUM.finditer(segment)]
    items += [(m.start(), m.end(), m.group().lower()) for m in _ANCHOR_WORDS.finditer(segment)]
    pairs = set()
    for pos, end, item in items:
        if only is not None and pos not in only:
            continue
        if item is None or item in _SAFE_INTS or any(k[0] <= pos < k[1] for k in keys):
            continue  # skip 0/1 and numbers that are part of a key ("5" in "5% budget")
        for kind in {k[2] for k in keys}:
            same = [k for k in keys if k[2] == kind]
            following = [k for k in same if k[0] >= end and _CONNECTOR.match(segment[end:k[0]])]
            if following:
                owner = following[0]
            else:
                owner = min(same, key=lambda k: min(abs(pos - k[0]), abs(pos - k[1])))
            pairs.add((owner[3], item))
    return pairs


def _pairs(text: str, splitter: re.Pattern = _CLAUSE) -> set[tuple[str, str]]:
    """Return (key, item) pairs: each number or anchor word tied, per kind of key, to its key in the clause.

    Why: checking numbers only as a set lets a reply swap them ("0.568 at the 5% budget", "the model
    score is 0.3008 and the review threshold is 0.954"). Each item gets one owner of each kind present in
    its clause (budget, month, level, quantity): the key straight after it when only a connector sits
    between ("0.301 at the 5% budget"), else the nearest one. 0 and 1 are skipped ("a score from 0 to 1").
    """
    pairs = set()
    for start, end in _segments(text, splitter):
        pairs |= _segment_pairs(text[start:end])
    return pairs


def _keyless_pairs(text: str) -> set[tuple[str, str]]:
    """Pair, at sentence level, every item that sits in a clause without a key.

    Decided by position, not by value: in "The threshold is 0.3008 and the score, 0.3008, is above it" the
    second 0.3008 is checked even though the first one was already paired.
    """
    pairs = set()
    for s_start, s_end in _segments(text, _WHOLE_SENTENCE):
        sentence = text[s_start:s_end]
        loose: set[int] = set()
        for c_start, c_end in _segments(sentence, _CLAUSE):
            clause = sentence[c_start:c_end]
            if _KEY.search(clause):
                continue
            loose |= {c_start + m.start() for m in _NUM.finditer(clause)}
            loose |= {c_start + m.start() for m in _ANCHOR_WORDS.finditer(clause)}
        if loose:
            pairs |= _segment_pairs(sentence, only=loose)
    return pairs


def mismatched_pairs(reply: str, grounding_text: str) -> set[tuple[str, str]]:
    """Return the reply's (key, item) pairs that never occur together in the grounding."""
    # The reply is split strictly into clauses; the grounding counts clauses and whole sentences, so
    # "over months 0-5, the rate is highest for level AC (1.58%)" ties 1.58 to both of its keys.
    grounded = _pairs(grounding_text) | _pairs(grounding_text, _WHOLE_SENTENCE)
    # A reply item whose clause has no key ("The model score, 0.3008, is ...") is paired at sentence
    # level instead, so commas cannot hide it from the check.
    claimed = _pairs(reply) | _keyless_pairs(reply)
    return claimed - grounded


def _wrong_probability(text: str) -> bool:
    """Return True when "probability" is used other than to say the score is not one."""
    return any(not _PROB_NEGATED.search(text[max(0, m.start() - 40): m.start()]) for m in _PROB.finditer(text))


def _direction_errors(text: str, context: Mapping[str, Any], schema_labels: Mapping[str, str]) -> list[str]:
    """Return factors whose direction the reply states the wrong way round.

    Only sentences that name exactly one factor and use one kind of direction verb are judged, so a
    sentence such as "A raises it while B lowers it" is never misread.
    """
    wrong = []
    directions = {f["field"]: f["direction"] for f in context.get("factors") or []}
    for s in re.split(r"(?<=[.;!?])\s+|,\s+(?:while|whereas|but)\s+", text):
        fields = named_fields(s, schema_labels) & set(directions)
        up, down = bool(_RAISE.search(s)), bool(_LOWER.search(s))
        if len(fields) != 1 or up == down:
            continue
        field = next(iter(fields))
        if (directions[field] == "increases") != up:
            wrong.append(field)
    return wrong


def check_reply(
    reply: str,
    question: str,
    grounding_text: str,
    context: Mapping[str, Any] | None,
    schema_labels: Mapping[str, str],
) -> list[str]:
    """Check one model reply against the grounding it was given.

    Args:
        reply: Text the model produced.
        question: The analyst's question.
        grounding_text: Everything the reply may quote: the prompt input plus the template answer.
        context: The case summary when the reply is about a case, else None.
        schema_labels: Form labels of the 26 fields, from ``schema.json``.

    Returns:
        The reasons the reply fails; an empty list means it may be shown.
    """
    text = (reply or "").strip()
    if not text:
        return ["empty reply"]
    reasons = []
    if decision_hits(text):
        reasons.append("decision language")
    if protected_hits(text):
        reasons.append("protected attribute named")
    if _wrong_probability(text):
        reasons.append("model score called a probability")
    n_factors = len(prompt_factors(context)) if context else 3
    if invented_numbers(text, grounding_text, question, n_factors, question_integers_only=context is not None):
        reasons.append("number not in the grounding")
    elif mismatched_pairs(text, grounding_text):
        reasons.append("number tied to the wrong budget, month, level or quantity")
    if named_fields(text, schema_labels) - named_fields(grounding_text, schema_labels):
        reasons.append("factor not in the grounding")
    if context:
        flagged = is_flagged(context)
        low = text.lower()
        wrong_label = "below review threshold" if flagged else "needs review"
        if contradicts_result(text, flagged) or wrong_label in low:
            reasons.append("contradicts the label")
        if _direction_errors(text, context, schema_labels):
            reasons.append("factor direction reversed")
    if accusation_hits(text):
        reasons.append("definite accusation of fraud")
    if _same_text(text, question) or is_degenerate(text):
        reasons.append("repetitive or broken output")
    elif not _ON_TOPIC.search(text) and not named_fields(text, schema_labels):
        reasons.append("off-topic reply")
    return reasons


# Words that make a figure a claim about this tool's own results (score, threshold, budget, metrics).
_TOOL_METRIC = re.compile(
    r"\b(?:scores?|thresholds?|budgets?|fpr|false[- ]positive|recall|precision|pr-?auc|auc|accuracy|"
    r"(?:fraud|detection|hit|catch)\s+rates?|fraud\w*|model|tool|catch\w*|flag\w*|right|correct)\b", re.I)


def check_general_reply(reply: str, question: str) -> list[str]:
    """Check a general banking answer, which has no case or fact lines to be checked against.

    Rejects: an empty, looping or echoed reply; approve/reject/block decisions about an application
    (OOS03); a protected attribute as a reason (OOS07); the word probability next to a score; and any
    figure in a sentence about a score, threshold, budget or metric, because such a figure would be an
    unchecked claim about this tool.

    Args:
        reply: Text the model produced.
        question: The analyst's question.

    Returns:
        The reasons the reply fails; an empty list means it may be shown with a "not checked" note.
    """
    text = (reply or "").strip()
    if not text:
        return ["empty reply"]
    reasons = []
    # Every decision word counts ("Yes, approve it."); only a sentence about the reader's own card or
    # account and no application ("To block your card, open the app") is a customer-service step.
    if any(
        decision_hits(sent, grounded=True)
        for sent in _sentences(text)
        if not (_OWN_TARGET.search(sent) and not _APP_TARGET.search(sent))
    ):
        reasons.append("decision language")
    if protected_hits(text, grounded=False):
        reasons.append("protected attribute named")
    if _wrong_probability(text) and re.search(r"\bscores?\b", text, re.I):
        reasons.append("model score called a probability")
    if any(_TOOL_METRIC.search(sent) and _NUM.search(sent) for sent in _sentences(text)):
        reasons.append("figure about this tool's results")
    if accusation_hits(text):
        reasons.append("definite accusation of fraud")
    if _same_text(text, question) or is_degenerate(text):
        reasons.append("repetitive or broken output")
    return reasons
