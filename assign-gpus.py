#!/usr/bin/env python3
"""Pin each GGUF to a GPU and write a llama.cpp router preset.

Reads `llama-server --list-devices` and GGUF metadata (no weights are loaded).
Models are matched to GPUs by weight size. A GPU is only eligible if the
weights fit and the metadata context length, or as much of it as possible,
still has room beside a fixed margin.

Router flags such as -mg are not a pin: with the default split mode they do
not keep a model on one card, and a router-level -mg is copied into every
model. This script sets `device` per model instead. Start the router with
`--models-preset` and without `-mg` / `--device`.

Per-model preferences live in a small INI file (default: <preset
stem>.prefs.ini beside the preset, override with --prefs). Keys:

    spec     = on | off | auto   MTP draft (auto: on when the GGUF has
                                 nextn_predict_layers; depth from
                                 --spec-draft-n-max)
    parallel = N                 slots for this model (default --parallel)
    device   = VulkanN           pin the model to one GPU
    ctx      = N                 exact ctx-size; trusted as a verified
                                 placement even when the strict budget says
                                 it is too big (a warning is printed)
    kv       = f16 | q8_0 | q4_0 cache type; the demote/improve ladder is
                                 held at this type instead of trading KV
                                 quality for context length

GPU sections override the default margin for one card (non-llama VRAM usage
is per-card, so a single global margin is wrong on a mixed machine):

    [Vulkan1]
    margin = 512
"""

import argparse
import math
import re
import struct
import subprocess
import sys
from pathlib import Path

GGUF_MAGIC = 0x46554747
CTX_ALIGN = 256
KV_F16 = 2
# Highest quality first. q4_0 is the smallest type this Vulkan build can pack.
KV_LADDER = ("f16", "q8_0", "q4_0")
# A full slot's KV is the raw cache. 5/3 turns a 3 GiB slot into the 5 GiB
# reserve requested for prompt-cache swapping, so 4 slots land near 20 GiB
# rather than a flat 32 GiB.
SLOT_RESERVE = 5 / 3

# Block bytes / values, for optional cache-type-k/v already in the preset.
KV_TYPE_BYTES = {
    "f32": 4.0,
    "f16": 2.0,
    "bf16": 2.0,
    "q8_0": 34 / 32,
    "q5_0": 22 / 32,
    "q5_1": 24 / 32,
    "q4_0": 18 / 32,
    "q4_1": 20 / 32,
    "q4_k": 144 / 256,
    "q5_k": 176 / 256,
    "q6_k": 210 / 256,
    "iq4_nl": 18 / 32,
}

# Quantization block size (in elements) for each KV cache type. Block-quant
# types need n_embd_head_k/v to be divisible by the block size (llama.cpp
# rejects e.g. q4_0 on a head_k=80 model), so the ladder must skip types the
# architecture cannot use.
KV_BLOCK_SIZE = {
    "f32": 1,
    "f16": 1,
    "bf16": 1,
    "q8_0": 32,
    "q5_0": 32,
    "q5_1": 32,
    "q4_0": 32,
    "q4_1": 32,
    "iq4_nl": 32,
    "q4_k": 256,
    "q5_k": 256,
    "q6_k": 256,
}

DEVICE_RE = re.compile(
    r"^\s*(\S+):\s+(.+?)\s+\((\d+)\s+MiB,\s*(\d+)\s+MiB free\)\s*$"
)
SHARD_RE = re.compile(r"^(?P<base>.+)-\d{5}-of-\d{5}$")


def die(message):
    print(f"error: {message}", file=sys.stderr)
    sys.exit(1)


def read_gguf_metadata(path):
    """Return general.* and <arch>.* metadata. Does not read tensor data."""
    meta = {}
    with open(path, "rb") as handle:
        magic, version = struct.unpack("<II", handle.read(8))
        if magic != GGUF_MAGIC:
            raise ValueError(f"{path} is not a GGUF file")
        if version < 2:
            raise ValueError(f"{path} has unsupported GGUF version {version}")
        _tensor_count, kv_count = struct.unpack("<QQ", handle.read(16))
        for _ in range(kv_count):
            key = _read_string(handle)
            value_type = struct.unpack("<I", handle.read(4))[0]
            if key == "general.architecture" or key.startswith(_arch_prefix(meta)):
                meta[key] = _read_value(handle, value_type)
            else:
                _skip_value(handle, value_type)
            if "general.architecture" not in meta and key != "general.architecture":
                # Keys before architecture are skipped; architecture is first in practice.
                pass
    if "general.architecture" not in meta:
        # Reread, keeping every key. Some files put architecture later; the
        # first pass only keeps arch-prefixed keys after it has been seen.
        meta = _read_all_metadata(path)
    return meta


def _arch_prefix(meta):
    arch = meta.get("general.architecture")
    return f"{arch}." if arch else "\0"


def _read_all_metadata(path):
    meta = {}
    with open(path, "rb") as handle:
        magic, version = struct.unpack("<II", handle.read(8))
        if magic != GGUF_MAGIC or version < 2:
            raise ValueError(f"{path} is not a readable GGUF file")
        _tensor_count, kv_count = struct.unpack("<QQ", handle.read(16))
        for _ in range(kv_count):
            key = _read_string(handle)
            value_type = struct.unpack("<I", handle.read(4))[0]
            if key == "general.architecture" or "." in key:
                meta[key] = _read_value(handle, value_type)
            else:
                _skip_value(handle, value_type)
    return meta


def _read_string(handle):
    length = struct.unpack("<Q", handle.read(8))[0]
    return handle.read(length).decode("utf-8", "replace")


def _read_value(handle, value_type):
    if value_type == 8:
        return _read_string(handle)
    if value_type == 9:
        elem_type = struct.unpack("<I", handle.read(4))[0]
        length = struct.unpack("<Q", handle.read(8))[0]
        if elem_type == 7 and length <= 4096:
            return [bool(struct.unpack("<B", handle.read(1))[0]) for _ in range(length)]
        if elem_type in (4, 5, 10, 11) and length <= 64:
            return [_read_scalar(handle, elem_type) for _ in range(length)]
        for _ in range(length):
            _skip_value(handle, elem_type)
        return None
    return _read_scalar(handle, value_type)


def _read_scalar(handle, value_type):
    formats = {
        0: "<B", 1: "<b", 2: "<H", 3: "<h", 4: "<I", 5: "<i",
        6: "<f", 7: "<B", 10: "<Q", 11: "<q", 12: "<d",
    }
    if value_type not in formats:
        raise ValueError(f"unsupported GGUF type {value_type}")
    size = struct.calcsize(formats[value_type])
    value = struct.unpack(formats[value_type], handle.read(size))[0]
    if value_type == 7:
        return bool(value)
    return value


def _skip_value(handle, value_type):
    if value_type == 8:
        length = struct.unpack("<Q", handle.read(8))[0]
        handle.seek(length, 1)
        return
    if value_type == 9:
        elem_type = struct.unpack("<I", handle.read(4))[0]
        length = struct.unpack("<Q", handle.read(8))[0]
        for _ in range(length):
            _skip_value(handle, elem_type)
        return
    sizes = {0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8}
    if value_type not in sizes:
        raise ValueError(f"unsupported GGUF type {value_type}")
    handle.seek(sizes[value_type], 1)


# Bytes per element for the GGML tensor types that appear in embedding/head
# tensors. Unknown types fall back to f16 (2 B), which over-estimates their
# size and therefore under-estimates GPU weight bytes (conservative).
GGML_BYTES_PER_ELEM = {
    0: 4.0, 1: 2.0, 18: 8.0,        # f32, f16, f64
    26: 2.0,                        # bf16
    14: 1.0, 15: 2.0, 16: 4.0, 17: 8.0,  # i8, i16, i32, i64
    2: 34 / 32, 8: 35 / 32,         # q4_0, q8_0
    9: 74 / 256, 10: 106 / 256,     # q2_k, q3_k
    11: 144 / 256, 12: 176 / 256, 13: 210 / 256,  # q4_k, q5_k, q6_k
    21: 18 / 32,                    # iq4_nl
}
# Unknown types fall back to f32 (4 B), which over-estimates CPU tensor size
# and therefore under-estimates GPU weight bytes (conservative).
GGML_FALLBACK_BPE = 4.0

# Tensors llama.cpp keeps in CPU RAM when --n-gpu-layers exceeds the block
# count (which this script always writes): the top-level token embedding and
# output head. Measured on loaded models: exactly these tensors are
# off-heap. Exact names only -- per-layer heads are namespaced (blk.N.*),
# and e.g. blk.N.attn_output.weight must stay counted as GPU weights.
CPU_TENSOR_NAMES = {
    "token_embd.weight", "tok_embd.weight", "output.weight",
    "token_embd", "tok_embd", "output",
}


def read_gguf_cpu_tensor_bytes(path):
    """Bytes of embedding/output tensors that stay in CPU RAM at runtime."""
    total = 0.0
    with open(path, "rb") as handle:
        magic, version = struct.unpack("<II", handle.read(8))
        if magic != GGUF_MAGIC or version < 2:
            return 0.0
        tensor_count, kv_count = struct.unpack("<QQ", handle.read(16))
        for _ in range(kv_count):
            _read_string(handle)
            value_type = struct.unpack("<I", handle.read(4))[0]
            _skip_value(handle, value_type)
        for _ in range(tensor_count):
            name = _read_string(handle)
            n_dims = struct.unpack("<I", handle.read(4))[0]
            dims = struct.unpack(f"<{n_dims}Q", handle.read(8 * n_dims))
            tensor_type = struct.unpack("<I", handle.read(4))[0]
            _offset = struct.unpack("<Q", handle.read(8))[0]
            if name in CPU_TENSOR_NAMES:
                elements = 1
                for dim in dims:
                    elements *= dim
                total += elements * GGML_BYTES_PER_ELEM.get(tensor_type, GGML_FALLBACK_BPE)
    return total


def discover_models(models_dir):
    groups = {}
    for path in sorted(models_dir.glob("*.gguf")):
        if "mmproj" in path.name.lower():
            continue
        stem = path.stem
        shard = SHARD_RE.match(stem)
        model_id = shard.group("base") if shard else stem
        groups.setdefault(model_id, []).append(path)
    models = []
    for model_id, paths in groups.items():
        paths.sort()
        meta = read_gguf_metadata(paths[0])
        arch = meta.get("general.architecture")
        if not arch:
            print(f"warning: {paths[0].name} has no architecture; skipping", file=sys.stderr)
            continue
        model = Model(model_id, paths, meta, arch)
        model.cpu_tensor_bytes = sum(read_gguf_cpu_tensor_bytes(path) for path in paths)
        models.append(model)
    return models


class Model:
    def __init__(self, model_id, paths, meta, arch, kv_pin=None):
        self.id = model_id
        self.paths = paths
        # Pinned KV cache type ("f16"/"q8_0"/"q4_0"); the allocate() ladder
        # is held at this type. Set in main() from the prefs file.
        self.kv_pin = kv_pin
        self.file_size = sum(path.stat().st_size for path in paths)
        # Embedding/output tensors kept in CPU RAM at runtime; set in
        # discover_models() after reading the tensor tables.
        self.cpu_tensor_bytes = 0.0
        self.target_ctx = int(meta.get(f"{arch}.context_length") or 0)
        if self.target_ctx <= 0:
            raise ValueError(f"{model_id} has no {arch}.context_length")
        # Number of MTP blocks in the file. Not a suggested draft depth.
        self.nextn_layers = int(meta.get(f"{arch}.nextn_predict_layers") or 0)
        self.n_layer = int(meta.get(f"{arch}.block_count") or 0)
        n_head = int(meta.get(f"{arch}.attention.head_count") or 0)
        n_head_kv = int(meta.get(f"{arch}.attention.head_count_kv") or n_head or 0)
        n_embd = int(meta.get(f"{arch}.embedding_length") or 0)
        key_len = meta.get(f"{arch}.attention.key_length")
        value_len = meta.get(f"{arch}.attention.value_length")
        self.head_k = int(key_len or (n_embd // n_head if n_head else 0))
        self.head_v = int(value_len or self.head_k)
        self.n_head_kv = n_head_kv
        recurrent = meta.get(f"{arch}.attention.recurrent_layers")
        if isinstance(recurrent, list) and len(recurrent) == self.n_layer:
            self.full_layers = sum(1 for flag in recurrent if not flag)
            self.recurrent_layers = self.n_layer - self.full_layers
        else:
            interval = meta.get(f"{arch}.full_attention_interval")
            if interval:
                self.full_layers = max(1, (self.n_layer + int(interval) - 1) // int(interval))
                self.recurrent_layers = self.n_layer - self.full_layers
            else:
                self.full_layers = self.n_layer
                self.recurrent_layers = 0
        swa = meta.get(f"{arch}.attention.sliding_window")
        self.sliding_window = int(swa) if isinstance(swa, int) and swa > 0 else None
        state = int(meta.get(f"{arch}.ssm.state_size") or 0)
        inner = int(meta.get(f"{arch}.ssm.inner_size") or 0)
        conv = int(meta.get(f"{arch}.ssm.conv_kernel") or 0)
        group = int(meta.get(f"{arch}.ssm.group_count") or 0)
        # Per-slot recurrent state, in f32 (llama.cpp always uses f32 for the
        # rs cache): the delta-net/mamba state plus the conv state, per
        # recurrent layer. At runtime llama_memory_recurrent replicates it
        # per slot, and (1 + n_rs_seq) times more when MTP/EAGLE spec is on
        # (rows = n_seq_max * (1 + n_rs_seq)), so state_bytes() multiplies
        # it out; budgeting one copy alone under-reserves hybrid models.
        self.per_slot_state = 0
        if self.recurrent_layers and state and inner:
            conv_elems = 0
            if conv:
                # Conv state spans the inner channels plus the A/B delta-net
                # channels when the file reports a group count; the first
                # column is shifted out each step, so conv_kernel - 1 rows
                # are kept.
                width = inner + (2 * group * state if group else 0)
                conv_elems = (conv - 1) * width
            self.per_slot_state = self.recurrent_layers * (state * inner + conv_elems) * 4
        # Per-model preferences, set in main() from the prefs file.
        self.parallel = 1
        self.n_rs_seq = 0
        self.device_pin = None
        self.ctx_pin = None

    def state_bytes(self):
        """Recurrent-state bytes across this model's slots and spec depth."""
        return self.per_slot_state * self.parallel * (1 + self.n_rs_seq)

    def bytes_per_token(self, kv_bytes):
        if self.full_layers <= 0 or self.n_head_kv <= 0 or self.head_k <= 0:
            return 0
        per_layer = self.n_head_kv * (self.head_k + self.head_v) * kv_bytes
        return self.full_layers * per_layer

    def kv_bytes(self, ctx, kv_bytes):
        span = ctx if self.sliding_window is None else min(ctx, self.sliding_window)
        return int(self.bytes_per_token(kv_bytes) * span)

    def draft_kv_bytes(self, ctx):
        """GPU bytes for the MTP draft context's KV cache.

        The draft context only runs the nextn block(s), which are plain
        full-attention layers with the same head geometry, and it does not
        inherit --cache-type-k/v, so this KV is always f16.
        """
        if self.n_rs_seq <= 0 or self.nextn_layers <= 0:
            return 0
        span = ctx if self.sliding_window is None else min(ctx, self.sliding_window)
        per_layer = self.n_head_kv * (self.head_k + self.head_v) * 2
        return int(self.nextn_layers * per_layer * span)

    def gpu_weight_bytes(self):
        """Weight bytes that actually land on the GPU at --n-gpu-layers 99."""
        return self.file_size - self.cpu_tensor_bytes

    def footprint(self, ctx, overhead, kv_bytes):
        return (
            self.gpu_weight_bytes()
            + overhead
            + self.state_bytes()
            + self.kv_bytes(ctx, kv_bytes)
            + self.draft_kv_bytes(ctx)
        )


class Gpu:
    def __init__(self, device, description, total_mib, free_mib, margin, budget, budget_note):
        self.device = device
        self.description = description
        self.total_mib = total_mib
        self.free_mib = free_mib
        self.budget = budget
        self.budget_note = budget_note
        self.usable = max(0, budget - margin * 1024 * 1024)


def vulkan_heaps():
    """Return {device name: (device_local_bytes, host_bytes)} from vulkaninfo."""
    try:
        result = subprocess.run(
            ["vulkaninfo"],
            check=False,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
    except OSError:
        return {}
    if result.returncode != 0 or not result.stdout:
        return {}
    heaps = {}
    name = None
    device_local = 0
    host = 0
    current_size = None
    in_heaps = False

    def finish():
        nonlocal name, device_local, host
        if name and name not in heaps:
            heaps[name] = (device_local, host)
        name = None
        device_local = 0
        host = 0

    for line in result.stdout.splitlines():
        stripped = line.strip()
        if stripped.startswith("deviceName"):
            finish()
            name = stripped.split("=", 1)[1].strip()
            in_heaps = False
            continue
        if name and stripped.startswith("memoryHeaps:"):
            in_heaps = True
            continue
        if not in_heaps or name is None:
            continue
        if stripped.startswith("memoryTypes:"):
            in_heaps = False
            continue
        size_match = re.match(r"size\s+=\s+(\d+)", stripped)
        if size_match:
            current_size = int(size_match.group(1))
            continue
        if "MEMORY_HEAP_DEVICE_LOCAL_BIT" in stripped and current_size:
            device_local = max(device_local, current_size)
            current_size = None
            continue
        if stripped == "None" and current_size:
            host = max(host, current_size)
            current_size = None
    finish()
    return heaps


def list_gpus(llama_server, margin):
    try:
        result = subprocess.run(
            [llama_server, "--list-devices"],
            check=False,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
    except OSError as exc:
        die(f"could not run {llama_server}: {exc}")
    if result.returncode != 0:
        die(result.stderr.strip() or f"{llama_server} --list-devices failed")
    heaps = vulkan_heaps()
    gpus = []
    for line in result.stdout.splitlines():
        match = DEVICE_RE.match(line)
        if not match:
            continue
        device, description, total, free = match.groups()
        # Budget the device-local heap llama.cpp uses for layer placement.
        # A larger host/GTT heap can hold a bigger context, but --fit then
        # leaves most layers on the CPU and decode never keeps the GPU busy.
        budget = int(total) * 1024 * 1024
        note = "device-local"
        gpus.append(Gpu(device, description, int(total), int(free), margin, budget, note))
    if not gpus:
        detail = result.stderr.strip()
        die("no GPUs reported by --list-devices" + (f"\n{detail}" if detail else ""))
    return gpus


def align_down(value, target):
    if value >= target:
        return target
    if value < CTX_ALIGN:
        return max(0, value)
    return value - (value % CTX_ALIGN)


def kv_type_fits(model, kv_type):
    """Block-quant KV types need head dims divisible by their block size."""
    block = KV_BLOCK_SIZE.get(kv_type, 1)
    if block <= 1:
        return True
    fits_k = model.head_k == 0 or model.head_k % block == 0
    fits_v = model.head_v == 0 or model.head_v % block == 0
    return fits_k and fits_v


def allocate(models, usable, overhead, min_ctx):
    """Share one GPU. Returns {model: ctx} or None if weights do not fit.

    Each model picks its KV cache type independently: f16, then q8_0, then
    q4_0, so the context can grow without pushing layers off the GPU. Ladder
    steps whose block size the model's head dims cannot divide are skipped.
    """
    if not models:
        return {}
    if sum(model.gpu_weight_bytes() + overhead + model.state_bytes() for model in models) > usable:
        return None
    types = {model: (model.kv_pin or "f16") for model in models}

    def next_usable(model, from_idx):
        idx = from_idx
        while idx < len(KV_LADDER) and not kv_type_fits(model, KV_LADDER[idx]):
            idx += 1
        return idx

    def pack():
        ctx = {}
        for model in models:
            floor = min(model.target_ctx, min_ctx)
            ctx[model] = align_down(floor, model.target_ctx)
        used = sum(
            model.footprint(ctx[model], overhead, KV_TYPE_BYTES[types[model]]) for model in models
        )
        if used > usable:
            return None
        while True:
            candidates = []
            for model in models:
                if ctx[model] >= model.target_ctx:
                    continue
                step = min(CTX_ALIGN, model.target_ctx - ctx[model])
                grown = ctx[model] + step
                width = KV_TYPE_BYTES[types[model]]
                delta = (
                    model.kv_bytes(grown, width)
                    - model.kv_bytes(ctx[model], width)
                    + model.draft_kv_bytes(grown)
                    - model.draft_kv_bytes(ctx[model])
                )
                if delta <= usable - used:
                    candidates.append((ctx[model] / model.target_ctx, model, grown, delta))
            if not candidates:
                break
            _ratio, model, grown, delta = min(candidates, key=lambda item: (item[0], -item[1].file_size))
            ctx[model] = grown
            used += delta
        return ctx

    ctxs = None
    while ctxs is None:
        ctxs = pack()
        if ctxs is not None:
            break
        # Demote the KV type that would free the most, skipping ladder steps
        # the architecture cannot use.
        demotable = []
        for model in models:
            if model.kv_pin is not None:
                continue
            nxt = next_usable(model, KV_LADDER.index(types[model]) + 1)
            if nxt < len(KV_LADDER):
                demotable.append((model, nxt))
        if not demotable:
            return None
        model, nxt = max(
            demotable,
            key=lambda item: item[0].kv_bytes(
                min(item[0].target_ctx, min_ctx), KV_TYPE_BYTES[types[item[0]]]),
        )
        types[model] = KV_LADDER[nxt]

    improved = True
    while improved:
        improved = False
        for model in models:
            if model.kv_pin is not None:
                continue
            if ctxs[model] >= model.target_ctx or types[model] == KV_LADDER[-1]:
                continue
            previous = types[model]
            nxt = next_usable(model, KV_LADDER.index(previous) + 1)
            if nxt >= len(KV_LADDER):
                continue
            types[model] = KV_LADDER[nxt]
            trial = pack()
            if trial and trial[model] > ctxs[model]:
                ctxs = trial
                improved = True
                break
            types[model] = previous
    for model in models:
        model.kv_type = types[model]
    return ctxs


def assign(models, gpus, overhead, min_ctx):
    """Largest weights first. Each model takes the GPU that can give it the most context.

    Prefs constrain or trust the placement: a device pin restricts which GPUs
    are considered (and is dropped with a warning if the model cannot fit
    there); a ctx pin is written verbatim once any GPU can host the model at
    all, even when the strict budget says the pinned ctx is too big (verified
    placements are trusted; a warning is printed).
    """
    placed = {gpu.device: [] for gpu in gpus}
    unassigned = []
    by_device = {gpu.device: gpu for gpu in gpus}
    for model in sorted(models, key=lambda item: item.file_size, reverse=True):
        def place(honor_pins):
            best = None
            for gpu in gpus:
                if honor_pins and model.device_pin and gpu.device != model.device_pin:
                    continue
                before = allocate(placed[gpu.device], gpu.usable, overhead, min_ctx) or {}
                trial = placed[gpu.device] + [model]
                ctxs = allocate(trial, gpu.usable, overhead, min_ctx)
                if ctxs is None:
                    continue
                achieved = ctxs[model]
                if honor_pins and model.ctx_pin is not None:
                    achieved = model.ctx_pin
                # Do not knock a model off its trained context so a smaller one can
                # share the heap, if any other card can still hold the newcomer.
                keeps_full = all(
                    ctxs[old] >= old.target_ctx
                    for old in before
                    if before[old] >= old.target_ctx
                )
                # Do not shrink a large model already on this card so a small one
                # can share it, when another card can still take the newcomer.
                big = [
                    ctxs[old] for old in before
                    if old.file_size > 8 * 1024 ** 3
                ]
                big_ctx = min(big) if big else 10 ** 12
                rank = (big_ctx, keeps_full, achieved, -gpu.total_mib)
                if best is None or rank > best[0]:
                    best = (rank, gpu.device)
            return best

        best = place(honor_pins=True)
        if best is None and model.device_pin:
            print(
                f"warning: {model.id}: pinned device {model.device_pin} cannot host it; "
                "placing elsewhere",
                file=sys.stderr,
            )
            best = place(honor_pins=False)
        if best is None:
            unassigned.append(model)
        else:
            placed[best[1]].append(model)
    plan = []
    for gpu in gpus:
        group = placed[gpu.device]
        ctxs = allocate(group, gpu.usable, overhead, min_ctx) or {}
        for model in group:
            ctx = ctxs[model]
            if model.ctx_pin is not None:
                if ctx < model.ctx_pin:
                    print(
                        f"warning: {model.id}: pinned ctx {model.ctx_pin} exceeds the strict "
                        f"budget for {gpu.device} ({ctx} fits); trusting the pin",
                        file=sys.stderr,
                    )
                ctx = model.ctx_pin
            plan.append((model, gpu, ctx))
    return plan, unassigned, by_device


PREF_KEYS = {"spec", "parallel", "device", "ctx", "kv"}


def parse_prefs(path):
    """Parse per-model preferences. Returns {model_id: {key: value}}."""
    prefs = {}
    if not path.is_file():
        return prefs
    current = None
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith(("#", ";")):
            continue
        if line.startswith("[") and line.endswith("]"):
            current = line[1:-1].strip()
            prefs.setdefault(current, {})
            continue
        if current is None or "=" not in line:
            print(f"warning: ignoring malformed line in {path}: {line!r}", file=sys.stderr)
            continue
        key, value = line.split("=", 1)
        # Strip inline comments; no legitimate preference value contains '#'.
        value = value.split("#", 1)[0].strip()
        prefs[current][key.strip().lower()] = value
    return prefs


def spec_depth(model, prefs, default_depth):
    """Effective MTP draft depth for a model (0 = no speculative decoding)."""
    raw = (prefs.get(model.id) or {}).get("spec", "auto")
    if raw == "off":
        return 0
    if raw == "on":
        if model.nextn_layers <= 0:
            print(f"warning: {model.id}: spec=on but the GGUF has no MTP layers; ignoring", file=sys.stderr)
            return 0
        if default_depth <= 0:
            print(f"warning: {model.id}: spec=on but --spec-draft-n-max is 0; ignoring", file=sys.stderr)
            return 0
        return default_depth
    if raw != "auto":
        print(f"warning: {model.id}: unknown spec preference {raw!r} (want on|off|auto); using auto", file=sys.stderr)
    return default_depth if model.nextn_layers > 0 else 0


def parallel_pref(model, prefs, default):
    raw = (prefs.get(model.id) or {}).get("parallel")
    if raw is None:
        return default
    try:
        value = int(raw)
    except ValueError:
        print(f"warning: {model.id}: invalid parallel preference {raw!r}; using {default}", file=sys.stderr)
        return default
    if value < 1:
        print(f"warning: {model.id}: parallel preference must be >= 1; using {default}", file=sys.stderr)
        return default
    return value


def kv_pref(model, prefs):
    """Pinned KV cache type for a model, validated against the ladder and
    the architecture's head dims (block-quant types must divide them)."""
    raw = (prefs.get(model.id) or {}).get("kv")
    if raw is None:
        return None
    if raw not in KV_LADDER:
        print(
            f"warning: {model.id}: invalid kv preference {raw!r} "
            f"(want {'|'.join(KV_LADDER)}); ignoring", file=sys.stderr,
        )
        return None
    if not kv_type_fits(model, raw):
        print(
            f"warning: {model.id}: kv preference {raw!r} does not fit the "
            f"head dims ({model.head_k}/{model.head_v}); ignoring", file=sys.stderr,
        )
        return None
    return raw


def ctx_pin_pref(model, prefs):
    raw = (prefs.get(model.id) or {}).get("ctx")
    if raw is None:
        return None
    try:
        value = int(raw)
    except ValueError:
        print(f"warning: {model.id}: invalid ctx preference {raw!r}; ignoring", file=sys.stderr)
        return None
    if value <= 0 or value % CTX_ALIGN != 0:
        print(
            f"warning: {model.id}: ctx preference {raw!r} must be a positive multiple of "
            f"{CTX_ALIGN}; ignoring",
            file=sys.stderr,
        )
        return None
    return value


def parse_preset(path):
    sections = {}
    order = []
    current = None
    if not path.is_file():
        return sections, order
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if line.startswith("[") and line.endswith("]") and len(line) > 2:
            current = line[1:-1].strip()
            if current not in sections:
                order.append(current)
                sections[current] = []
            continue
        if current is None:
            continue
        sections[current].append(raw)
    return sections, order


def section_value(lines, key):
    prefix = key.lower()
    for raw in lines:
        body = raw.split(";", 1)[0].split("#", 1)[0]
        if "=" not in body:
            continue
        name, value = body.split("=", 1)
        if name.strip().lower() == prefix:
            return value.strip()
    return None


def key_name(raw):
    body = raw.split(";", 1)[0].split("#", 1)[0]
    if "=" not in body:
        return ""
    return body.split("=", 1)[0].strip().lower()


def upsert(lines, key, value):
    replaced = False
    updated = []
    for raw in lines:
        if key_name(raw) == key:
            if not replaced:
                updated.append(f"{key} = {value}")
                replaced = True
            continue
        updated.append(raw)
    if not replaced:
        updated.append(f"{key} = {value}")
    return updated


def drop_key(lines, key):
    return [raw for raw in lines if key_name(raw) != key]


def cache_ram_mib(model, ctx):
    """MiB of RAM prompt cache for this model's slots."""
    width = KV_TYPE_BYTES[getattr(model, "kv_type", "f16")]
    slot = model.kv_bytes(ctx, width) + model.per_slot_state
    total = model.parallel * slot * SLOT_RESERVE
    return max(1, math.ceil(total / (1024 * 1024)))


def apply_spec(lines, model):
    if model.n_rs_seq > 0:
        lines = upsert(lines, "spec-type", "draft-mtp")
        lines = upsert(lines, "spec-draft-n-max", str(model.n_rs_seq))
    else:
        lines = drop_key(lines, "spec-type")
        lines = drop_key(lines, "spec-draft-n-max")
    return lines


def write_preset(path, sections, order, assignments, unassigned):
    by_id = {model.id: (gpu, ctx) for model, gpu, ctx in assignments}
    unassigned_ids = {model.id for model in unassigned}
    known = set(by_id) | unassigned_ids
    for model_id in sorted(known):
        if model_id not in sections:
            sections[model_id] = []
            order.append(model_id)
    blocks = []
    if "*" in sections:
        body = "\n".join(sections["*"]).strip()
        blocks.append("[*]" + (f"\n{body}" if body else ""))
    for name in order:
        if name == "*" or name not in known:
            if name == "*":
                continue
            # Keep hand-written sections (HF repo ids, extra presets).
            if name not in sections:
                continue
            body = "\n".join(sections[name]).rstrip()
            blocks.append(f"[{name}]" + (f"\n{body}\n" if body else "\n"))
            continue
        lines = list(sections.get(name, []))
        if name in by_id:
            gpu, ctx = by_id[name]
            model = next(item for item, placed, _ctx in assignments if item.id == name)
            lines = upsert(lines, "device", gpu.device)
            lines = upsert(lines, "ctx-size", str(ctx))
            lines = upsert(lines, "gpu-layers", "99")
            lines = upsert(lines, "fit", "off")
            lines = upsert(lines, "cache-type-k", getattr(model, "kv_type", "f16"))
            lines = upsert(lines, "cache-type-v", getattr(model, "kv_type", "f16"))
            lines = upsert(lines, "parallel", str(model.parallel))
            lines = upsert(lines, "kvu", "1")
            lines = upsert(lines, "cache-ram", str(cache_ram_mib(model, ctx)))
            lines = upsert(lines, "load-on-startup", "1")
            # This model does not emit EOS. Without a cap, Pi's max_tokens
            # default is the whole context and the request never completes.
            if model.id == "rp_f16":
                lines = upsert(lines, "n-predict", "1024")
        else:
            model = next(item for item in unassigned if item.id == name)
            lines = upsert(lines, "device", "none")
            lines = upsert(lines, "ctx-size", str(model.target_ctx))
            lines = drop_key(lines, "load-on-startup")
        lines = apply_spec(lines, model)
        body = "\n".join(lines).strip()
        blocks.append(f"[{name}]\n{body}\n")
    text = "\n".join(block.rstrip() for block in blocks if block.strip()).rstrip() + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(text)
    temporary.replace(path)


def gib(num):
    return num / (1024 ** 3)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--models-dir",
        type=Path,
        default=Path("/mnt/data/ai_models"),
    )
    parser.add_argument(
        "--preset",
        type=Path,
        default=Path("/home/sid/projects/pi/presets.ini"),
    )
    parser.add_argument(
        "--prefs",
        type=Path,
        default=None,
        help="per-model preferences (spec/parallel/device/ctx); "
             "default: <preset stem>.prefs.ini beside the preset file",
    )
    parser.add_argument("--llama-server", default="llama-server")
    parser.add_argument(
        "--margin-mib",
        type=int,
        default=1024,
        help="VRAM left unused on each GPU (driver, display, fragmentation)",
    )
    parser.add_argument(
        "--overhead-mib",
        type=int,
        default=768,
        help="per-model compute-buffer reserve, in addition to weights and KV",
    )
    parser.add_argument(
        "--min-ctx",
        type=int,
        default=2048,
        help="minimum context a placement must still be able to hold",
    )
    parser.add_argument(
        "--spec-draft-n-max",
        type=int,
        default=4,
        help="draft depth written for models with nextn_predict_layers; 0 disables MTP",
    )
    parser.add_argument(
        "--parallel",
        type=int,
        default=4,
        help="slots per model; cache-ram is sized for this many full contexts",
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if not args.models_dir.is_dir():
        die(f"models dir not found: {args.models_dir}")
    if args.margin_mib < 0 or args.overhead_mib < 0 or args.min_ctx < 0 or args.spec_draft_n_max < 0:
        die("margin, overhead, min-ctx, and spec-draft-n-max must be >= 0")
    if args.parallel < 1:
        die("parallel must be >= 1")

    gpus = list_gpus(args.llama_server, args.margin_mib)
    models = discover_models(args.models_dir)
    if not models:
        die(f"no GGUF models in {args.models_dir}")

    if args.prefs is None:
        args.prefs = args.preset.with_name(args.preset.stem + ".prefs" + args.preset.suffix)
    prefs = parse_prefs(args.prefs)
    if args.prefs.is_file():
        known = {model.id for model in models}
        for name in prefs:
            if re.fullmatch(r"Vulkan\d+", name):
                gpu = next((gpu for gpu in gpus if gpu.device == name), None)
                if gpu is None:
                    print(f"warning: {args.prefs}: no GPU {name!r} listed by --list-devices", file=sys.stderr)
                    continue
                raw = (prefs[name] or {}).get("margin")
                if raw is None:
                    continue
                try:
                    margin_mib = int(raw)
                except ValueError:
                    print(f"warning: {args.prefs}: invalid margin {raw!r} for {name}; ignoring", file=sys.stderr)
                    continue
                if margin_mib < 0:
                    print(f"warning: {args.prefs}: margin for {name} must be >= 0; ignoring", file=sys.stderr)
                    continue
                gpu.usable = max(0, gpu.budget - margin_mib * 1024 * 1024)
                print(f"prefs: {name} margin {args.margin_mib} -> {margin_mib} MiB")
                continue
            if name not in known:
                print(f"warning: {args.prefs}: no model {name!r} in {args.models_dir}", file=sys.stderr)
            for key in prefs[name]:
                if key not in PREF_KEYS:
                    print(f"warning: {args.prefs}: unknown preference {key!r} for {name}; ignoring", file=sys.stderr)
    for model in models:
        model.parallel = parallel_pref(model, prefs, args.parallel)
        model.n_rs_seq = spec_depth(model, prefs, args.spec_draft_n_max)
        model.ctx_pin = ctx_pin_pref(model, prefs)
        model.kv_pin = kv_pref(model, prefs)
        model.device_pin = (prefs.get(model.id) or {}).get("device")
        if model.device_pin is not None and model.device_pin not in {gpu.device for gpu in gpus}:
            print(
                f"warning: {model.id}: pinned device {model.device_pin!r} not listed by "
                "--list-devices; ignoring pin",
                file=sys.stderr,
            )
            model.device_pin = None

    sections, order = parse_preset(args.preset)
    overhead = args.overhead_mib * 1024 * 1024
    plan, unassigned, _by_device = assign(models, gpus, overhead, args.min_ctx)

    print(f"reserve: {args.margin_mib} MiB GPU margin + {args.overhead_mib} MiB per model")
    print()
    print(f"{'device':<10} {'budget':>10}  {'model':<44} {'ctx':>8} {'target':>8}  reserved")
    shown = set()
    for gpu in gpus:
        budget = f"{gib(gpu.budget):4.1f}G {gpu.budget_note}"
        rows = [(model, ctx) for model, placed, ctx in plan if placed.device == gpu.device]
        if not rows:
            print(f"{gpu.device:<10} {budget:>10}  {'(empty)':<44}")
            continue
        for model, ctx in rows:
            width = KV_TYPE_BYTES.get(getattr(model, "kv_type", "f16"), KV_F16)
            reserved = model.footprint(ctx, overhead, width)
            mtp = f"  mtp={model.n_rs_seq}" if model.n_rs_seq else ""
            kv = getattr(model, "kv_type", "f16")
            cache = cache_ram_mib(model, ctx) / 1024
            preload = " preload"
            print(
                f"{gpu.device:<10} {budget:>10}  {model.id:<44} "
                f"{ctx:8d} {model.target_ctx:8d}  {gib(reserved):5.1f} GiB  kv={kv}  cache={cache:.1f}G{mtp}{preload}"
            )
            shown.add(model.id)
    for model in unassigned:
        print(
            f"{'none':<10} {'':>8}  {model.id:<44} "
            f"{'':>8} {model.target_ctx:8d}  weights {gib(model.file_size):.1f} GiB fit no GPU"
        )
    missing = [model.id for model in models if model.id not in shown and model not in unassigned]
    if missing:
        print("warning: not reported: " + ", ".join(missing), file=sys.stderr)

    if args.dry_run:
        print(f"\ndry-run: {args.preset} not written")
        return

    write_preset(args.preset, sections, order, plan, unassigned)
    print(f"\nwrote {args.preset}")


if __name__ == "__main__":
    main()
