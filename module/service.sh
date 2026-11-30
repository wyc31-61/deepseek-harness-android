#!/system/bin/sh
# DeepSeek Harness late-start service.
# Keeps the private config directory and the public workspace ready.

MODDIR=${0%/*}
LOG=/data/adb/dsh/module.log

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG" 2>/dev/null
}

mkdir -p /data/adb/dsh/backgrounds 2>/dev/null
chmod 700 /data/adb/dsh /data/adb/dsh/backgrounds 2>/dev/null

# Wait briefly for /sdcard to be mounted (do not block boot indefinitely).
i=0
while [ ! -d /sdcard ] && [ "$i" -lt 30 ]; do
  sleep 2
  i=$((i + 1))
done

if [ -d /sdcard ]; then
  mkdir -p /sdcard/dsh/.dsh 2>/dev/null
  if [ ! -f /sdcard/dsh/README.md ]; then
    cat > /sdcard/dsh/README.md <<'EOF'
# DeepSeek Harness 工作区

这是 DSH 在手机上的默认工作区。Harness 与终端都会以这里为当前目录。

- 可以让 Harness 读写这里的文件、执行 shell 命令、操作屏幕。
- 配置与 API Key 保存在 /data/adb/dsh/config.json（需要 root 才能读取）。
- 删除本文件不会影响运行，但 .dsh 目录用于保存内部状态。
EOF
  fi
fi

if [ -f "$MODDIR/companion/dsh-companion.apk" ]; then
  chmod 0644 "$MODDIR/companion/dsh-companion.apk" 2>/dev/null
fi

if [ -f /data/adb/dsh/config.json ]; then
  chmod 600 /data/adb/dsh/config.json 2>/dev/null
fi

log "service started (module=$MODDIR)"
exit 0
