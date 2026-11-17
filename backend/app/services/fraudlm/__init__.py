"""Optional FraudLM model mode: GPT-2 XL with the team's run-1 LoRA adapter, run on the CPU.

Only ``prompt`` and ``guard`` are imported by the always-on chat service; they need no deep-learning
library. ``engine``, ``gpt`` and ``fetch`` need PyTorch (``requirements-fraudlm.txt``) and are imported
lazily, and only when ``FRAUDLM_ENABLED`` is true, so the API and its tests run without PyTorch.

Technical sources: the team's FraudLM v2 code (``KennyDao1324/fraudlm-v2-5060``, branch ``pc-rtx5060``)
and Raschka, S. (2024) *Build a Large Language Model (From Scratch)*, Manning (code repo Apache-2.0;
the licence text is in ``LICENSE-APACHE-2.0.txt`` in this folder).
"""
