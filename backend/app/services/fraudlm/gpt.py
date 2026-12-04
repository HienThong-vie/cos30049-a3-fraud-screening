"""GPT-2 in plain PyTorch, LoRA merging, GPT-2 weight loading and greedy generation (inference only).

Source: ``training_model/gpt_model.py``, ``training_model/lora.py``, ``utils/load_gpt2_weights.py`` and
``utils/generate.py`` in the team's FraudLM v2 repo (``KennyDao1324/fraudlm-v2-5060``, branch
``pc-rtx5060``). Those files follow Raschka, S. (2024) *Build a Large Language Model (From Scratch)*,
Manning, chapters 3-5 and appendix E; that code repo is licensed Apache-2.0 (the licence text is in
``LICENSE-APACHE-2.0.txt`` in this folder), and this file keeps its architecture and weight mapping unchanged so the run-1 adapter loads exactly. LoRA is Hu et al. (2021).

Removed for A3 because only inference runs here: dropout, gradient checkpointing, weight initialisation,
LoRA training helpers and sampling (decoding is greedy). Added: a ``stop_fn`` hook is used by the engine
to enforce its time limit between tokens.

Needs PyTorch, safetensors and tiktoken (``requirements-fraudlm.txt``). Only ``engine`` imports it.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from pathlib import Path

import tiktoken
import torch
import torch.nn as nn
import torch.nn.functional as F
from safetensors.torch import load_file

#: GPT-2 "<|endoftext|>" token id; a fine-tuned answer ends with it.
EOS_ID = 50256

_BASE = {"vocab_size": 50257, "context_length": 1024, "qkv_bias": True}
#: Sizes of the OpenAI GPT-2 releases; the run-1 adapter was trained on gpt2-xl.
GPT_CONFIGS = {
    "gpt2-small": {**_BASE, "emb_dim": 768, "n_layers": 12, "n_heads": 12},
    "gpt2-medium": {**_BASE, "emb_dim": 1024, "n_layers": 24, "n_heads": 16},
    "gpt2-large": {**_BASE, "emb_dim": 1280, "n_layers": 36, "n_heads": 20},
    "gpt2-xl": {**_BASE, "emb_dim": 1600, "n_layers": 48, "n_heads": 25},
}

_TOKENIZER = tiktoken.get_encoding("gpt2")

KVCache = list[tuple[torch.Tensor, torch.Tensor]]


# ================================================================== model


class MultiHeadAttention(nn.Module):
    """Causal multi-head self-attention with an optional key/value cache."""

    def __init__(self, d_in: int, d_out: int, num_heads: int, qkv_bias: bool) -> None:
        """Create the separate Q, K, V projections (GPT-2 stores them fused; the loader splits them)."""
        super().__init__()
        self.d_out, self.num_heads, self.head_dim = d_out, num_heads, d_out // num_heads
        self.W_query = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_key = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_value = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.out_proj = nn.Linear(d_out, d_out)

    def forward(self, x: torch.Tensor, past_kv=None):
        """Attend over ``x`` (and the cached keys/values); return the output and the new cache entry."""
        b, n, _ = x.shape
        q = self.W_query(x).view(b, n, self.num_heads, self.head_dim).transpose(1, 2)
        k = self.W_key(x).view(b, n, self.num_heads, self.head_dim).transpose(1, 2)
        v = self.W_value(x).view(b, n, self.num_heads, self.head_dim).transpose(1, 2)
        if past_kv is None:
            context = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        else:
            k = torch.cat((past_kv[0], k), dim=2)
            v = torch.cat((past_kv[1], v), dim=2)
            # With a cache there are more keys than queries; new query i may see keys 0..past_len + i.
            q_len, k_len = q.shape[2], k.shape[2]
            mask = torch.ones(q_len, k_len, dtype=torch.bool, device=x.device).tril(diagonal=k_len - q_len)
            context = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        context = context.transpose(1, 2).contiguous().view(b, n, self.d_out)
        return self.out_proj(context), (k, v)


class LayerNorm(nn.Module):
    """Layer normalisation with a learnable scale and shift, computed in at least float32."""

    def __init__(self, emb_dim: int, eps: float = 1e-5) -> None:
        """Create the scale and shift parameters (eps 1e-5 as in GPT-2)."""
        super().__init__()
        self.eps = eps
        self.scale = nn.Parameter(torch.ones(emb_dim))
        self.shift = nn.Parameter(torch.zeros(emb_dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Normalise the last dimension; half-precision input is upcast so the variance cannot overflow."""
        dtype = torch.promote_types(x.dtype, torch.float32)
        xf = x.to(dtype)
        mean = xf.mean(dim=-1, keepdim=True)
        var = xf.var(dim=-1, keepdim=True, unbiased=False)  # divide by n, as GPT-2's TensorFlow LayerNorm
        out = self.scale.to(dtype) * (xf - mean) / torch.sqrt(var + self.eps) + self.shift.to(dtype)
        return out.to(x.dtype)


class GELU(nn.Module):
    """GELU activation, tanh approximation (the version GPT-2 used)."""

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Apply the activation."""
        return 0.5 * x * (1.0 + torch.tanh(math.sqrt(2.0 / math.pi) * (x + 0.044715 * x.pow(3))))


class FeedForward(nn.Module):
    """Position-wise MLP: expand 4x, GELU, project back."""

    def __init__(self, emb_dim: int) -> None:
        """Create the two linear layers (index 0 and 2, as the weight mapping expects)."""
        super().__init__()
        self.layers = nn.Sequential(nn.Linear(emb_dim, 4 * emb_dim), GELU(), nn.Linear(4 * emb_dim, emb_dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Apply the MLP."""
        return self.layers(x)


class TransformerBlock(nn.Module):
    """Pre-norm transformer block: x + Attn(LN(x)), then x + FF(LN(x))."""

    def __init__(self, cfg: dict) -> None:
        """Create the attention, feed-forward and two norms."""
        super().__init__()
        self.att = MultiHeadAttention(cfg["emb_dim"], cfg["emb_dim"], cfg["n_heads"], cfg["qkv_bias"])
        self.ff = FeedForward(cfg["emb_dim"])
        self.norm1 = LayerNorm(cfg["emb_dim"])
        self.norm2 = LayerNorm(cfg["emb_dim"])

    def forward(self, x: torch.Tensor, past_kv=None):
        """Run the block; return the output and this block's key/value cache entry."""
        attn, kv = self.att(self.norm1(x), past_kv)
        x = x + attn
        return x + self.ff(self.norm2(x)), kv


class GPTModel(nn.Module):
    """GPT-2: token + position embeddings, n transformer blocks, final norm, tied output head."""

    def __init__(self, cfg: dict) -> None:
        """Create the layers for one GPT-2 size."""
        super().__init__()
        self.cfg = dict(cfg)
        self.tok_emb = nn.Embedding(cfg["vocab_size"], cfg["emb_dim"])
        self.pos_emb = nn.Embedding(cfg["context_length"], cfg["emb_dim"])
        self.trf_blocks = nn.Sequential(*[TransformerBlock(cfg) for _ in range(cfg["n_layers"])])
        self.final_norm = LayerNorm(cfg["emb_dim"])
        self.out_head = nn.Linear(cfg["emb_dim"], cfg["vocab_size"], bias=False)
        self.out_head.weight = self.tok_emb.weight  # GPT-2 ties the output head to the token embedding

    def forward(self, idx: torch.Tensor, past_kv: KVCache | None = None) -> tuple[torch.Tensor, KVCache]:
        """Return logits for ``idx`` ([B, T] token ids) and the updated key/value cache."""
        past_len = 0 if past_kv is None else past_kv[0][0].shape[2]
        if past_len + idx.shape[1] > self.cfg["context_length"]:
            raise ValueError("sequence longer than the GPT-2 context window")
        positions = torch.arange(past_len, past_len + idx.shape[1], device=idx.device)
        x = self.tok_emb(idx) + self.pos_emb(positions)
        new_kv = []
        for i, block in enumerate(self.trf_blocks):
            x, kv = block(x, None if past_kv is None else past_kv[i])
            new_kv.append(kv)
        return self.out_head(self.final_norm(x)), new_kv


# ================================================================== LoRA (merge only)


class LoRALayer(nn.Module):
    """The low-rank pair of one adapted layer: x -> scale * (x @ A @ B)."""

    def __init__(self, in_dim: int, out_dim: int, rank: int, alpha: float) -> None:
        """Create empty A and B; their values come from the adapter file."""
        super().__init__()
        self.scale = alpha / rank
        self.A = nn.Parameter(torch.zeros(in_dim, rank))
        self.B = nn.Parameter(torch.zeros(rank, out_dim))


class LinearWithLoRA(nn.Module):
    """A frozen linear layer plus a LoRA pair; exists only until ``merge_lora`` folds it in."""

    def __init__(self, linear: nn.Linear, rank: int, alpha: float) -> None:
        """Wrap ``linear`` with a LoRA pair of the given rank."""
        super().__init__()
        self.linear = linear
        self.lora = LoRALayer(linear.in_features, linear.out_features, rank, alpha)


def _target_linears(block: TransformerBlock, targets: tuple[str, ...]) -> list[tuple[nn.Module, str]]:
    """Return (parent, attribute) of every linear layer the adapter targets in one block."""
    places: list[tuple[nn.Module, str]] = []
    if "attn" in targets:
        places += [(block.att, name) for name in ("W_query", "W_key", "W_value", "out_proj")]
    if "ff" in targets:
        places += [(block.ff.layers, name) for name in ("0", "2")]
    return places


def apply_and_merge_lora(model: GPTModel, state: dict, rank: int, alpha: float, targets: tuple[str, ...]) -> None:
    """Wrap the target layers, copy in the adapter weights, then fold W += (A @ B * scale).T in place.

    Merging in float32 before any dtype cast keeps the small update from being rounded away, and leaves
    a plain GPT model with no extra cost per token.

    Raises:
        RuntimeError: when the adapter keys or shapes do not match the model.
    """
    for p in model.parameters():
        p.requires_grad = False
    for block in model.trf_blocks:
        for parent, name in _target_linears(block, targets):
            setattr(parent, name, LinearWithLoRA(getattr(parent, name), rank, alpha))
    own = {k: v for k, v in model.state_dict().items() if ".lora." in k}
    if set(own) != set(state):
        raise RuntimeError("LoRA adapter keys do not match the model")
    with torch.no_grad():
        for key, value in state.items():
            if own[key].shape != value.shape:
                raise RuntimeError(f"LoRA shape mismatch for {key}")
            own[key].copy_(value)
        for module in list(model.modules()):
            for name, child in list(module.named_children()):
                if isinstance(child, LinearWithLoRA):
                    delta = (child.lora.A @ child.lora.B * child.lora.scale).T
                    child.linear.weight.add_(delta.to(child.linear.weight.dtype))
                    setattr(module, name, child.linear)


# ================================================================== GPT-2 weights


def _map_hf_to_ours(hf_state: dict, cfg: dict) -> dict:
    """Rename Hugging Face GPT-2 tensors to this model's names, splitting Q/K/V and transposing Conv1D."""
    sd = {k.removeprefix("transformer."): v for k, v in hf_state.items()}
    ours = {"tok_emb.weight": sd["wte.weight"], "pos_emb.weight": sd["wpe.weight"]}
    for i in range(cfg["n_layers"]):
        hf, me = f"h.{i}.", f"trf_blocks.{i}."
        q_w, k_w, v_w = torch.chunk(sd[hf + "attn.c_attn.weight"], 3, dim=-1)
        q_b, k_b, v_b = torch.chunk(sd[hf + "attn.c_attn.bias"], 3, dim=-1)
        ours.update({
            me + "att.W_query.weight": q_w.T, me + "att.W_key.weight": k_w.T, me + "att.W_value.weight": v_w.T,
            me + "att.W_query.bias": q_b, me + "att.W_key.bias": k_b, me + "att.W_value.bias": v_b,
            me + "att.out_proj.weight": sd[hf + "attn.c_proj.weight"].T,
            me + "att.out_proj.bias": sd[hf + "attn.c_proj.bias"],
            me + "norm1.scale": sd[hf + "ln_1.weight"], me + "norm1.shift": sd[hf + "ln_1.bias"],
            me + "norm2.scale": sd[hf + "ln_2.weight"], me + "norm2.shift": sd[hf + "ln_2.bias"],
            me + "ff.layers.0.weight": sd[hf + "mlp.c_fc.weight"].T, me + "ff.layers.0.bias": sd[hf + "mlp.c_fc.bias"],
            me + "ff.layers.2.weight": sd[hf + "mlp.c_proj.weight"].T, me + "ff.layers.2.bias": sd[hf + "mlp.c_proj.bias"],
        })
    ours["final_norm.scale"] = sd["ln_f.weight"]
    ours["final_norm.shift"] = sd["ln_f.bias"]
    ours["out_head.weight"] = ours["tok_emb.weight"]
    return ours


def load_pretrained(size: str, weights_path: Path) -> GPTModel:
    """Build a GPT-2 of ``size`` on the CPU in float32 and fill it from a ``model.safetensors`` file.

    Raises:
        RuntimeError: when a parameter is missing or has the wrong shape.
    """
    cfg = GPT_CONFIGS[size]
    # Build on the "meta" device (shapes only), so XL does not first allocate 6 GB of random weights.
    with torch.device("meta"):
        model = GPTModel(cfg)
    expected = model.state_dict()
    ours = _map_hf_to_ours(load_file(str(weights_path)), cfg)
    if set(ours) != set(expected):
        raise RuntimeError("GPT-2 weight names do not match the model")
    for name, tensor in ours.items():
        if tuple(tensor.shape) != tuple(expected[name].shape):
            raise RuntimeError(f"GPT-2 weight shape mismatch for {name}")
    for key in list(ours):
        if key != "out_head.weight":
            # Copy every tensor, contiguous ones too: they all share the file's 6 GB buffer, and one surviving
            # view (a bias or norm) kept that buffer alive beside the copies (15 GB instead of 6). The copy also
            # gives the tied head aligned storage rather than file pages (the source notes a CPU crash without).
            ours[key] = ours[key].to(dtype=torch.float32, memory_format=torch.contiguous_format, copy=True)
    ours["out_head.weight"] = ours["tok_emb.weight"]
    model.load_state_dict(ours, strict=True, assign=True)
    model.out_head.weight = model.tok_emb.weight  # loading assigns them separately, so tie them again
    if any(p.is_meta for p in model.parameters()):
        raise RuntimeError("GPT-2 parameters left uninitialised")
    return model.eval()


# ================================================================== generation


def encode(text: str) -> torch.Tensor:
    """Encode text into a [1, T] tensor of GPT-2 token ids.

    ``disallowed_special=()`` encodes a typed "<|endoftext|>" as ordinary text, so a question can never
    insert the real end-of-text token into the prompt.
    """
    ids = _TOKENIZER.encode(text, allowed_special=set(), disallowed_special=())
    return torch.tensor(ids, dtype=torch.long).unsqueeze(0)


def decode_until_eos(ids: list[int]) -> str:
    """Decode token ids, stopping at the first end-of-text token."""
    if EOS_ID in ids:
        ids = ids[: ids.index(EOS_ID)]
    return _TOKENIZER.decode(ids)


@torch.inference_mode()
def generate_greedy(
    model: GPTModel,
    idx: torch.Tensor,
    max_new_tokens: int,
    stop_fn: Callable[[list[int]], bool] | None = None,
) -> list[int]:
    """Append up to ``max_new_tokens`` greedy tokens to the prompt ``idx`` and return the new token ids.

    Uses the key/value cache so each step runs the model on one new token. Stops at end-of-text, or when
    ``stop_fn(new_ids)`` returns True (called after every token; it may also raise to abort).
    """
    logits, past_kv = model(idx)
    new: list[int] = []
    for _ in range(max_new_tokens):
        next_id = int(torch.argmax(logits[:, -1, :], dim=-1).item())
        if next_id == EOS_ID:
            break
        new.append(next_id)
        if stop_fn is not None and stop_fn(new):
            break
        if idx.shape[1] + len(new) >= model.cfg["context_length"]:
            break
        logits, past_kv = model(torch.tensor([[next_id]], dtype=torch.long), past_kv)
    return new
