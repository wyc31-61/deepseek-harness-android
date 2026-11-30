#!/system/bin/sh
# Root manager "action" button: open the DSH companion app.
# KernelSU / APatch / Magisk all execute this script as root.

PKG=com.deepseek.dsh
MODDIR=${0%/*}

if [ -n "$(pm path "$PKG" 2>/dev/null)" ]; then
  echo "- 正在打开 DSH 伴侣…"
  am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  exit 0
fi

echo "- 尚未安装 DSH 伴侣"
echo "  安装包：$MODDIR/companion/dsh-companion.apk"
echo "  可在模块 WebUI 的“设置 → 伴侣应用”中一键安装，"
echo "  或在本终端执行："
echo "  pm install -r $MODDIR/companion/dsh-companion.apk"
exit 1
