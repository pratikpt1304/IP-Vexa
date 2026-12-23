#!/bin/bash
# Launcher script for Vexa on Linux
cd "$(dirname "$0")/extracted_app" || exit 1
npx -y electron@28 --disable-gpu --no-sandbox . "$@"
