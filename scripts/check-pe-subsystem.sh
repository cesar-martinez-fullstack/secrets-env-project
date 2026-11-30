#!/usr/bin/env bash
# Fails unless a Windows executable uses the GUI subsystem, so it opens no console window.
set -euo pipefail

exe="${1:?usage: check-pe-subsystem.sh <file.exe>}"
readonly GUI_SUBSYSTEM=2

read_uint() {
  od -An -tu"$2" -j"$1" -N"$2" "$exe" | tr -d ' '
}

if [ "$(head -c 2 "$exe")" != "MZ" ]; then
  echo "$exe is not a Windows executable" >&2
  exit 1
fi

pe_offset=$(read_uint 60 4)
subsystem=$(read_uint $((pe_offset + 92)) 2)

if [ "$subsystem" != "$GUI_SUBSYSTEM" ]; then
  echo "$exe has PE subsystem $subsystem, expected $GUI_SUBSYSTEM (GUI, no console)" >&2
  exit 1
fi
echo "$exe: GUI subsystem, no console window"
