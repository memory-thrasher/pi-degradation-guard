#!/bin/sh
set -e
cd "$(dirname "$0")"

MODELS_DIR=/mnt/data/ai_models
PRESET=$HOME/projects/pi/presets.ini
LLAMA_SERVER=$HOME/projects/llama.cpp/build/bin/llama-server
export LD_LIBRARY_PATH=$HOME/projects/llama.cpp/build/bin${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}

# Per-GPU margins (non-llama VRAM usage) live in presets.prefs.ini [VulkanN]
# sections; the default 1024 MiB applies to cards without one (Vulkan2).
python3 ./assign-gpus.py --models-dir "$MODELS_DIR" --preset "$PRESET" --spec-draft-n-max 4 --parallel 4 2>&1 | tee assign-gpus.log
exec nice -n10 "$LLAMA_SERVER" --models-dir "$MODELS_DIR" --models-preset "$PRESET" --no-models-autoload --jinja --host 0.0.0.0 --port 8000 --offline 2>&1 | tee llama-server.log
