#!/usr/bin/env bash
#
# Read a single value out of .env without executing it.
#
# Sourcing an env file runs it as shell, which breaks on perfectly ordinary values
# like `BOT_NAME=Blackjack Assistant` and would execute anything a stray line
# contained. The deployment scripts read only the keys they need, through this.

env_value() {
  local key="$1" file="${2:-.env}" value
  [[ -f "$file" ]] || return 1
  value=$(sed -n "s/^[[:space:]]*${key}[[:space:]]*=//p" "$file" | head -n1)
  # Strip one layer of surrounding quotes and any trailing carriage return.
  value="${value%$'\r'}"
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  printf '%s' "$value"
}

require_env_value() {
  local key="$1" value
  value=$(env_value "$key") || true
  if [[ -z "$value" ]]; then
    echo "$key is not set in .env" >&2
    exit 1
  fi
  printf '%s' "$value"
}
