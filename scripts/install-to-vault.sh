#!/bin/sh
# Builds the plugin and copies it into a vault's plugins folder.
# Usage: sh scripts/install-to-vault.sh [vault path]   (default: test-vault)
set -e
vault="${1:-test-vault}"
target="$vault/.obsidian/plugins/topic-scout"
npm run build
mkdir -p "$target"
cp main.js manifest.json styles.css "$target/"
echo "Installed into $target. Turn on Topic Scout under Settings → Community plugins."
