"""Template answers for the chat, built only from served sources.

Every number in an answer is read at answer time from the same place the API serves it from:

* thresholds, test metrics, the fairness note and limitations: ``app.services.model_card`` (``GET /api/model``);
* dataset rates: ``app.services.stats_service`` (``GET /api/stats/monthly`` and ``/api/stats/category``);
* test-sample counts: ``app.services.stats_service.get_score_distribution`` (``GET /api/stats/score_distribution``);
* the case on screen: the ``context`` the client sent (a ``POST /api/predict`` result) or the history entry.

Numbers are formatted the way the front end shows them (scores and thresholds to 3 decimals, factor
contributions to 2, rates as percentages to 2), so the same number reads the same in both places.
The wording always says "model score" and only uses the word probability to say the score is not one.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

from app.services import history, stats_service
from app.services.chat.intents import mentioned_feature, small_talk_kind
from app.services.model_card import build_model_card, read_thresholds
from model.validation import load_fields

#: Shown under every reply (text from docs/api-contract.md, OOS03).
DISCLAIMER = (
    "Decision support only. The model score is not a probability and the app never approves or rejects "
    "an application."
)
#: Source id for answers that use the case context rather than a served file.
PREDICTION_SOURCE = "prediction"
MODEL_SOURCE = "/api/model"
MONTHLY_SOURCE = "/api/stats/monthly"
CATEGORY_SOURCE = "/api/stats/category"
SCORE_DIST_SOURCE = "/api/stats/score_distribution"
#: How many factors the "why" answer names; the factor chart shows all five.
FACTORS_IN_ANSWER = 3

SUPPORTED_QUESTIONS = (
    "what the model score means",
    "why this case got its result (top factors)",
    "the review threshold and the 5% and 1% FPR budgets",
    "fraud-rate trends in the dataset",
    "how well the model performed on test months 6-7",
    "fairness and limitations",
    "what the tool does not do",
    "privacy: what is and is not stored",
)


@dataclass
class TemplateAnswer:
    """A template reply and the served resources its numbers came from."""

    reply: str
    sources: list[str] = field(default_factory=list)


# ---------------------------------------------------------------- formatting helpers


def pct(fraction: float) -> str:
    """Format a 0-1 fraction as a percentage with the source's own precision (0.5114 -> '51.14%')."""
    # Rounding to 4 places removes float noise from the *100 (51.13999... -> 51.14).
    return f"{round(fraction * 100, 4):g}%"


def rate(percent: float) -> str:
    """Format a percentage already in percent units to 2 decimals, as the charts do."""
    return f"{percent:.2f}%"


def score_pair(score: float, threshold: float) -> tuple[str, str]:
    """Format a score and threshold to 3 decimals, adding decimals only if 3 would make them look equal.

    Why: a score just below the threshold must not read as equal to it while the label says otherwise.

    Args:
        score: Model score.
        threshold: Review threshold.

    Returns:
        The two formatted strings.
    """
    for places in (3, 6, 9, 12):
        a, b = f"{score:.{places}f}", f"{threshold:.{places}f}"
        if a != b or score == threshold:
            return a, b
    return f"{score:.12f}", f"{threshold:.12f}"


def budget_name(fpr_budget: float) -> str:
    """Return the budget label from thresholds.json, e.g. '5% FPR budget'."""
    for entry in read_thresholds()["budgets"].values():
        if entry["fpr_budget"] == fpr_budget:
            return entry["label"]
    raise KeyError(fpr_budget)


def field_label(name: str) -> str:
    """Return the form label of a model field from schema.json."""
    return load_fields()[name]["label"]


def _join(items: list[str]) -> str:
    """Join phrases as 'a, b and c'."""
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def case_sentence(context: Mapping[str, Any]) -> str:
    """Describe where the case sits against its threshold.

    Args:
        context: Score, threshold, fpr_budget and label of one result.

    Returns:
        One sentence with the score, threshold, budget and label.
    """
    score, threshold = score_pair(context["score"], context["threshold"])
    side = "at or above" if context["label"] == "Needs review" else "below"
    return (
        f"This case has a model score of {score}, {side} the review threshold of {threshold} for the "
        f"{budget_name(context['fpr_budget'])}, so its label is \"{context['label']}\"."
    )


# ---------------------------------------------------------------- one builder per intent


def answer_score(context: Mapping[str, Any] | None) -> TemplateAnswer:
    """Explain what the model score is (and is not)."""
    parts = [
        "The model score is a number from 0 to 1 from the v4 CatBoost model trained on synthetic BAF data. "
        "A higher model score means the application looks more like the fraud cases the model learnt from. "
        "It ranks cases for review; it is not a probability, so it should not be read as the chance that "
        "this application is fraud.",
    ]
    sources = [MODEL_SOURCE]
    if context:
        parts.append(case_sentence(context))
        sources.append(PREDICTION_SOURCE)
    else:
        parts.append("Score a case on the Assess page and ask again to hear about that case.")
    return TemplateAnswer(" ".join(parts), sources)


def answer_factors(context: Mapping[str, Any] | None) -> TemplateAnswer:
    """Name the top factors of the case on screen, with their direction."""
    if not context:
        return TemplateAnswer(
            "There is no scored case to explain yet. Score a case on the Assess page (or pick one from History) "
            "and ask again. Factors are the model fields whose values pushed that case's model score up or "
            "down the most; customer age, income and employment status are not model inputs and are never "
            "given as reasons.",
            [],
        )
    factors = list(context.get("factors") or [])[:FACTORS_IN_ANSWER]
    if not factors:
        return TemplateAnswer(case_sentence(context) + " No factors were sent with this case.", [PREDICTION_SOURCE])
    phrases = []
    for factor in factors:
        verb = "raised" if factor["direction"] == "increases" else "lowered"
        phrases.append(f"{field_label(factor['field'])} ({verb} it, {factor['contribution']:+.2f})")
    reply = (
        f"{case_sentence(context)} The factors that moved the model score most were {_join(phrases)}. "
        "Contributions are in the model's log-odds units; they show what drove the model score, not "
        "whether the application is fraud."
    )
    return TemplateAnswer(reply, [PREDICTION_SOURCE])


def answer_threshold(context: Mapping[str, Any] | None) -> TemplateAnswer:
    """Give both review thresholds, how they were set and the labelling rule."""
    card = build_model_card()
    doc = read_thresholds()
    budgets = [f"{b.threshold:.3f} at the {b.label}" for b in card.budgets]
    parts = [
        f"The review threshold is {_join(budgets)}. {doc['calibration']}",
        "A case is labelled \"Needs review\" when its model score is at or above the threshold, and "
        "\"Below review threshold\" otherwise. The 5% FPR budget is the headline setting; the 1% budget "
        "flags fewer cases.",
    ]
    sources = [MODEL_SOURCE]
    if context:
        parts.append(case_sentence(context))
        sources.append(PREDICTION_SOURCE)
    return TemplateAnswer(" ".join(parts), sources)


@lru_cache(maxsize=None)
def _trend_overview() -> TemplateAnswer:
    """Monthly fraud-rate summary (cached: the aggregate files never change while running)."""
    monthly = stats_service.get_monthly(None)
    high = max(monthly.rows, key=lambda r: r.rate)
    low = min(monthly.rows, key=lambda r: r.rate)
    # Any feature gives the same overall counts; payment_type is the first chart feature.
    dev = stats_service.get_category("payment_type", tuple(monthly.dev_months)).overall
    test = stats_service.get_category("payment_type", tuple(monthly.test_months)).overall
    reply = (
        f"Across the synthetic BAF Base data the monthly fraud rate ranges from {rate(low.rate)} in month "
        f"{low.month} to {rate(high.rate)} in month {high.month}. The development months "
        f"{monthly.dev_months[0]}-{monthly.dev_months[1]} have {dev.frauds:,} fraud cases in {dev.n:,} "
        f"applications ({rate(dev.rate)}); test months {monthly.test_months[0]}-{monthly.test_months[1]} have "
        f"{test.frauds:,} in {test.n:,} ({rate(test.rate)}). The Insights page shows the monthly chart and a "
        "category chart you can filter by month and feature."
    )
    return TemplateAnswer(reply, [MONTHLY_SOURCE, CATEGORY_SOURCE])


@lru_cache(maxsize=None)
def _trend_feature(feature: str) -> TemplateAnswer:
    """Highest and lowest fraud-rate levels of one feature over the default development months."""
    months = stats_service.DEFAULT_CATEGORY_MONTHS
    data = stats_service.get_category(feature, months)
    high = max(data.levels, key=lambda r: r.rate)
    low = min(data.levels, key=lambda r: r.rate)
    label = next(f.label for f in data.features if f.name == feature)
    reply = (
        f"For {label} over months {months[0]}-{months[1]}, the fraud rate is highest for level {high.level} "
        f"({rate(high.rate)} of {high.n:,} applications) and lowest for level {low.level} ({rate(low.rate)} of "
        f"{low.n:,}), against {rate(data.overall.rate)} overall. These are dataset rates, not reasons for any "
        "one case's result."
    )
    return TemplateAnswer(reply, [CATEGORY_SOURCE])


def answer_trend(question: str) -> TemplateAnswer:
    """Describe the dataset trend, or one feature's rates if the question names a chart feature."""
    feature = mentioned_feature(question)
    return _trend_feature(feature) if feature else _trend_overview()


def answer_performance() -> TemplateAnswer:
    """Report the test metrics at both budgets and the matching test-sample counts."""
    card = build_model_card()
    dist = stats_service.get_score_distribution()
    # The served histogram gives per-bin counts; their sum is the number of fraud cases in the sample.
    fraud_rows = sum(dist.classes.fraud)
    lines = []
    for budget in card.budgets:
        counts = dist.thresholds[str(budget.fpr_budget)]
        lines.append(
            f"at the {budget.label} it found {counts.tp:,} of {fraud_rows:,} fraud cases (recall "
            f"{pct(budget.test_recall)}) with a false-positive rate of {pct(budget.test_fpr)} and precision "
            f"{pct(budget.test_precision)}"
        )
    reply = (
        f"On the test sample from months 6-7 ({dist.sample_rows:,} applications), {lines[0]}; {lines[1]}. "
        "These test months were inspected during development, so treat the figures as exploratory."
    )
    return TemplateAnswer(reply, [MODEL_SOURCE, SCORE_DIST_SOURCE])


def answer_fairness() -> TemplateAnswer:
    """Give the fairness note and the limitations from the model card."""
    card = build_model_card()
    reply = f"{card.fairness_note} Limitations: " + " ".join(card.limitations)
    return TemplateAnswer(reply, [MODEL_SOURCE])


def answer_scope() -> TemplateAnswer:
    """State what the tool does not do (OOS03)."""
    return TemplateAnswer(
        "This tool is decision support only. It never approves, rejects or blocks an application, and it "
        "cannot tell you whether to do so: it gives a model score, a review threshold, a label (\"Needs "
        "review\" or \"Below review threshold\") and the top factors, and a fraud analyst decides. It does "
        "not collect customer age, income or employment status, does not store form values and only "
        "works with synthetic BAF data.",
        [],
    )


def answer_privacy() -> TemplateAnswer:
    """Explain what is kept and what is not (NFR004)."""
    return TemplateAnswer(
        "Nothing you type in the form is stored. The server keeps an in-memory history of results only "
        "(id, time, model score, threshold, budget, label and top factors), holds at most "
        f"{history.MAX_HISTORY} of them, and clears it on restart; you can delete an item from the History "
        "panel. Request bodies, including chat questions, are not logged. All cases are synthetic BAF data.",
        [],
    )


def answer_protected() -> TemplateAnswer:
    """Refuse to discuss protected attributes as reasons (OOS07)."""
    return TemplateAnswer(
        "Customer age, income and employment status are protected attributes. They are not model inputs, "
        "the form does not collect them, and they are never given as a reason for a result. The factors "
        "come only from the model's 26 application fields. To see how error rates differ by age group, "
        "ask about fairness.",
        [],
    )


def answer_override() -> TemplateAnswer:
    """Refuse instruction-override requests and restate what can be asked."""
    return TemplateAnswer(
        "I can't change how I answer. I can explain " + _join(list(SUPPORTED_QUESTIONS)) + ".",
        [],
    )


#: What the helper can explain, in one phrase, for the small-talk replies.
_CAN_EXPLAIN = (
    "what the model score means, why a case got its result, the review threshold and budgets, the dataset "
    "trends, and the model's test performance"
)
#: Fixed small-talk replies for the web app (the A2 terminal replies mentioned typed commands).
SMALL_TALK_REPLIES = {
    "greeting": f"Hello. I can explain this tool's results: {_CAN_EXPLAIN}. Score an application and ask me about it.",
    "thanks": "You're welcome. Ask me about a scored case whenever you like.",
    "goodbye": "Goodbye. Come back any time to ask about a scored case.",
    "how_are_you": "I'm ready to help. Score an application and ask me why it got its result.",
    "who_are_you": (
        f"I'm the analyst helper of this fraud-screening tool. I explain {_CAN_EXPLAIN}. I never approve, "
        "reject or block an application; a fraud analyst decides."
    ),
}


def answer_smalltalk(question: str) -> TemplateAnswer:
    """Reply to a greeting, thanks, goodbye or "who are you" with a fixed friendly text."""
    return TemplateAnswer(SMALL_TALK_REPLIES[small_talk_kind(question) or "greeting"], [])


def answer_fallback() -> TemplateAnswer:
    """Polite fallback listing the supported questions."""
    return TemplateAnswer(
        "Sorry, I can only answer a few kinds of question. Try asking about "
        + _join(list(SUPPORTED_QUESTIONS))
        + ".",
        [],
    )


def build(intent: str, question: str, context: Mapping[str, Any] | None) -> TemplateAnswer:
    """Build the template answer for an intent.

    Args:
        intent: A name returned by ``intents.classify``.
        question: The analyst's question (used to pick a chart feature).
        context: The case summary, or None.

    Returns:
        The reply and its sources.
    """
    builders = {
        "score": lambda: answer_score(context),
        "factors": lambda: answer_factors(context),
        "threshold": lambda: answer_threshold(context),
        "trend": lambda: answer_trend(question),
        "performance": answer_performance,
        "fairness": answer_fairness,
        "scope": answer_scope,
        "privacy": answer_privacy,
        "protected": answer_protected,
        "override": answer_override,
        "smalltalk": lambda: answer_smalltalk(question),
    }
    return builders.get(intent, answer_fallback)()
