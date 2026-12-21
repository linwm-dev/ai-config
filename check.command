#!/bin/zsh -l
# 切到本脚本所在目录（即仓库根目录），无论从哪里双击都能找到 scripts/sync.mjs
cd "$(dirname "$0")" || exit 1

# 从 Finder 双击启动的终端，PATH 往往不含 Homebrew / nvm / volta 安装的 node，这里补上常见位置
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] 未找到 Node.js。请安装 Node.js 18 及以上版本（https://nodejs.org 或 brew install node）后重试。"
  code=2
else  node scripts/sync.mjs --check
  code=$?
  echo
  if [ "$code" -eq 0 ]; then
    echo "[OK] 全部入口已与仓库同步。"
  elif [ "$code" -eq 1 ]; then
    echo "[OUT OF SYNC] 有入口未同步，双击 install.command 更新。"
  else
    echo "[ERROR] 退出码 $code，请查看上方信息。"
  fi
fi

# 双击运行时窗口会在脚本结束后关闭，这里等待回车，方便查看结果
if [ -z "$AI_CONFIG_NO_PAUSE" ]; then
  printf '按回车键关闭窗口...'
  read -r dummy
fi
exit "$code"
