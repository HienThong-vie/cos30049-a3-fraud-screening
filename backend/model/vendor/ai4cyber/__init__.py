"""Minimal vendored copy of the A2 ``ai4cyber`` package (BAF missing-value cleaning only).

The A2 package (``baf/experiment_suite/pipelines/baf/src/ai4cyber/`` in the A2 repository) also holds
training, clustering and evaluation code. A3 serves the frozen model, so only ``constants.py`` and the
``replace_missing_sentinels`` function in ``data.py`` are kept, under the same module names.
"""
