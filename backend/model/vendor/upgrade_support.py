"""Feature engineering and pipeline steps of the frozen A2 v4 champion, vendored unchanged.

Why this module is vendored
---------------------------
``champion.joblib`` is a pickled scikit-learn ``Pipeline`` whose first two steps are instances of
``upgrade_support.FeatureScreen`` and ``upgrade_support.NativeFrame``. Unpickling looks these classes up
by that exact module path, so the back end must be able to import a module called ``upgrade_support``
that defines them. ``model.bundle`` registers this file under that name in ``sys.modules`` before
``joblib.load`` runs.

``baf_features`` is the preprocessing step that turns the 26 cleaned application fields into the 60
candidate features the pipeline expects. It must be the same code that built the training frame, or
the scores would drift from the A2 results.

Source
------
A2 repository ``COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-1``, branch
``account-applications``, file ``baf/experiment_suite/training_model/upgrade_support.py``
(commit c4346595a577ab3d033831ab7501eaf8046db254). ``FeatureScreen``, ``NativeFrame`` and
``baf_features`` are copied without changes to their logic; only comments were added. The A2 helper
``before_bucket_history`` is left out because the BAF model does not use it.
"""
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin


class FeatureScreen(TransformerMixin, BaseEstimator):
    """Training-fitted column screen: drops listed columns, sparse or duplicate V-columns (IEEE) and any
    column constant in the training rows (on BAF, 16 missing-value flags of fields never missing in months
    0-3)."""
    def __init__(self, local_only=False, missing_limit=.98, correlation_limit=.995, sample_rows=20000, drop_columns=()):
        """Store the screening settings (scikit-learn convention: no work in __init__)."""
        self.local_only = local_only
        self.missing_limit = missing_limit
        self.correlation_limit = correlation_limit
        self.sample_rows = sample_rows
        self.drop_columns = drop_columns

    def fit(self, X, y=None):
        """Decide which columns to keep, from the training rows only.

        Kept so the class matches the pickled object; A3 never refits the model.
        """
        columns = list(X.columns)
        dropped = list(self.drop_columns)
        if self.local_only:
            dropped += [c for c in columns if c.startswith('feature_') and int(c.split('_')[1]) >= 94]
        # The V-column rules apply to another A2 dataset (IEEE-CIS); BAF has no V-columns.
        vcols = [c for c in columns if c.startswith('V') and c[1:].isdigit()]
        dropped += [c for c in vcols if X[c].isna().mean() > self.missing_limit or X[c].nunique() <= 1]
        useful = [c for c in vcols if c not in dropped]
        if useful:
            sample = X[useful].sample(n=min(len(X), self.sample_rows), random_state=42)
            corr = sample.corr().abs()
            kept = []
            for c in useful:
                if any(corr.loc[c, other] >= self.correlation_limit for other in kept):
                    dropped.append(c)
                else:
                    kept.append(c)
        dropped += [c for c in columns if X[c].nunique(dropna=False) <= 1]
        self.columns_ = [c for c in columns if c not in dropped]
        self.dropped_ = sorted(set(dropped))
        self.n_features_in_ = len(columns)
        return self

    def transform(self, X):
        """Keep the columns chosen in fit (44 of the 60 BAF candidates for the champion)."""
        return X[self.columns_].copy()


class NativeFrame(TransformerMixin, BaseEstimator):
    """Pass columns to CatBoost unchanged, turning categories into text with an explicit __MISSING__ value."""
    def fit(self, X, y=None):
        """Record the training columns and which of them are categorical."""
        self.columns_ = list(X.columns)
        self.categorical_ = [c for c in X if not pd.api.types.is_numeric_dtype(X[c])]
        return self

    def transform(self, X):
        """Return the training columns, with categories as text and missing ones labelled."""
        result = X[self.columns_].copy()
        for c in self.categorical_:
            result[c] = result[c].astype('string').fillna('__MISSING__').astype(str)
        return result


def baf_features(frame):
    """Build the 60 BAF candidate features from the 26 cleaned inputs: missing-value flags and count, log1p
    of six skewed counts, two velocity ratios, device-email x foreign request, both phones invalid, and
    payment type|device OS."""
    frame = frame.copy()
    # Every field except the four category codes must be numeric; errors='raise' rejects bad text early.
    for column in frame.columns:
        if column not in {'payment_type', 'housing_status', 'source', 'device_os'}:
            frame[column] = pd.to_numeric(frame[column], errors='raise')
    result = frame.copy()
    numeric = frame.select_dtypes(include='number').columns
    for c in numeric:
        result[c + '_missing'] = frame[c].isna().astype('int8')
    result['missing_numeric_count'] = frame[numeric].isna().sum(axis=1).astype('int16')
    for c in ['velocity_6h', 'velocity_24h', 'velocity_4w', 'zip_count_4w',
              'bank_branch_count_8w', 'device_distinct_emails_8w']:
        result[c + '_log1p'] = np.log1p(frame[c].clip(lower=0))
    # Ratios use a floor of 1 on the denominator and a cap, so a zero or tiny count cannot explode them.
    for short, long in [('velocity_6h', 'velocity_24h'), ('velocity_24h', 'velocity_4w')]:
        result[short + '_to_' + long] = (frame[short] / frame[long].clip(lower=1)).clip(0, 10000)
    result['device_emails_foreign'] = frame.device_distinct_emails_8w * frame.foreign_request
    result['phone_both_invalid'] = ((frame.phone_home_valid == 0) & (frame.phone_mobile_valid == 0)).astype('int8')
    result['payment_device'] = frame.payment_type.astype(str) + '|' + frame.device_os.astype(str)
    return result
