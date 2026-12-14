#!/bin/bash
# ダブルクリックで、作品の入力画面をブラウザで開きます。
# 終わるときは、このターミナルのウィンドウを閉じてください。
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。https://nodejs.org からインストールしてください。"
  read -r -p "Enter キーで閉じます"
  exit 1
fi
node tools/works-admin.mjs
