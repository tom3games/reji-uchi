#!/bin/zsh
# 使い方: zsh gen.sh <名前> [参照の名前]
k=$1; ref=$2; cd ~/Desktop/claudecode/reji-uchi/art
if [[ $k == items* ]]; then s=1536x1024; else s=1024x1536; fi
if [[ -n $ref ]]; then python3 ~/.claude/skills/3d-homepage/scripts/codex_imagegen.py raw/$k.png prompts/$k.md raw/$ref.png --quality high --size $s > logs/$k.log 2>&1
else python3 ~/.claude/skills/3d-homepage/scripts/codex_imagegen.py raw/$k.png prompts/$k.md --quality high --size $s > logs/$k.log 2>&1; fi
echo "$k done $?"
