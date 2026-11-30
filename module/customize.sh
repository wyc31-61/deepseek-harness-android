#!/system/bin/sh
# DeepSeek Harness module installer hook.
# Executed by Magisk / KernelSU / APatch after the zip has been extracted to $MODPATH.

ui_print "****************************************"
ui_print "  DeepSeek Harness  by wyc3161  v1.1.0"
ui_print "****************************************"

if [ "$BOOTMODE" = "false" ]; then
  abort "! 请在 Magisk / KernelSU / APatch 管理器中刷入本模块"
fi

ui_print "- 安装目录: $MODPATH"

# Root manager WebUI (webroot/) + terminal bridge + companion APK.
mkdir -p /data/adb/dsh/backgrounds
chmod 700 /data/adb/dsh /data/adb/dsh/backgrounds 2>/dev/null
mkdir -p /sdcard/dsh 2>/dev/null

# Normalize permissions: directories 0755, regular files 0644, scripts 0755.
find "$MODPATH" -type d -exec chmod 0755 {} \; 2>/dev/null
find "$MODPATH" -type f -exec chmod 0644 {} \; 2>/dev/null
for f in "$MODPATH"/*.sh "$MODPATH"/META-INF/com/google/android/update-binary; do
  [ -f "$f" ] && chmod 0755 "$f"
done

if [ -f "$MODPATH/companion/dsh-companion.apk" ]; then
  chmod 0644 "$MODPATH/companion/dsh-companion.apk"
  ui_print "- 已内置 DSH 伴侣 APK（用于悬浮窗与独立界面）"
  if command -v pm >/dev/null 2>&1; then
    ui_print "- 正在安装伴侣应用…"
    if cp "$MODPATH/companion/dsh-companion.apk" /data/local/tmp/dsh-companion.apk 2>/dev/null \
      && chmod 0644 /data/local/tmp/dsh-companion.apk 2>/dev/null \
      && pm install -r /data/local/tmp/dsh-companion.apk >/dev/null 2>&1; then
      ui_print "  伴侣应用已安装"
      rm -f /data/local/tmp/dsh-companion.apk 2>/dev/null
    else
      ui_print "! 自动安装失败，可在 WebUI 设置页重试"
    fi
  else
    ui_print "  安装：模块设置页 → 安装伴侣，或执行"
    ui_print "  pm install -r $MODPATH/companion/dsh-companion.apk"
  fi
else
  ui_print "! 未找到伴侣 APK：仍可使用 root 管理器内的 WebUI 和顶部命令条"
fi

ui_print "- 配置文件: /data/adb/dsh/config.json（仅 root 可读）"
ui_print "- 默认工作区: /sdcard/dsh"
ui_print "- 打开方式: 在 root 管理器模块页打开 WebUI"
ui_print "- 完成，重启后生效（WebUI 可立即使用）"
