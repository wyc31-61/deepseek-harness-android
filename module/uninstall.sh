#!/system/bin/sh
# DeepSeek Harness uninstall hook.

# Stop the companion app and its overlay so nothing keeps running.
am force-stop com.deepseek.dsh >/dev/null 2>&1

# Remove the companion as well; keeping a root-capable WebView app around after
# the module is gone would be surprising. (Ignore failures on odd ROMs.)
if command -v pm >/dev/null 2>&1; then
  pm uninstall com.deepseek.dsh >/dev/null 2>&1
fi

# Remove private configuration (contains the API key) and background images.
# The user workspace /sdcard/dsh is intentionally preserved.
rm -rf /data/adb/dsh

exit 0
