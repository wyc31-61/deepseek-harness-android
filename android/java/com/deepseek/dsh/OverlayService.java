package com.deepseek.dsh;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/**
 * System overlay shown while the harness is executing commands.
 * It can be started from the companion app or from any root WebUI via
 * `am start-foreground-service -n com.deepseek.dsh/.OverlayService`.
 */
public class OverlayService extends Service {
    public static final String ACTION_SHOW = "com.deepseek.dsh.overlay.SHOW";
    public static final String ACTION_UPDATE = "com.deepseek.dsh.overlay.UPDATE";
    public static final String ACTION_HIDE = "com.deepseek.dsh.overlay.HIDE";
    public static final String EXTRA_TITLE = "dsh_title";
    public static final String EXTRA_TEXT = "dsh_text";

    private static final String CHANNEL = "dsh_overlay";
    private static final int NOTIFICATION_ID = 0x445348;
    private static final long AUTO_HIDE_MS = 15 * 60 * 1000L;

    private WindowManager windowManager;
    private View overlayView;
    private TextView titleView;
    private TextView textView;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoHide = this::stopSelf;

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_SHOW : intent.getAction();
        if (intent != null && "hide".equals(intent.getStringExtra("dsh_action"))) action = ACTION_HIDE;
        if (ACTION_HIDE.equals(action)) {
            // A root-shell caller may have used startForegroundService();
            // satisfy the foreground contract before stopping.
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIFICATION_ID, buildNotification("Harness", "正在收起悬浮窗"),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIFICATION_ID, buildNotification("Harness", "正在收起悬浮窗"));
            }
            stopSelf();
            return START_NOT_STICKY;
        }

        String title = intent == null ? "DEEPSEEK HARNESS" : intent.getStringExtra(EXTRA_TITLE);
        String text = intent == null ? "" : intent.getStringExtra(EXTRA_TEXT);
        if (TextUtils.isEmpty(title)) title = "DEEPSEEK HARNESS";

        // Always become foreground first. If the service was started with
        // startForegroundService(), stopping before startForeground() makes
        // Android 8+ throw RemoteServiceException.
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, buildNotification(title, text),
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, buildNotification(title, text));
        }

        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        showOverlay(title, text);
        handler.removeCallbacks(autoHide);
        handler.postDelayed(autoHide, AUTO_HIDE_MS);
        return START_NOT_STICKY;
    }

    private Notification buildNotification(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Harness 命令悬浮窗",
                    NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(pi)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false);
        if (Build.VERSION.SDK_INT >= 21) b.setColor(Color.parseColor("#43E6DB"));
        return b.build();
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private void showOverlay(String title, String text) {
        if (overlayView == null) {
            overlayView = buildView();
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    Build.VERSION.SDK_INT >= 26
                            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                            : WindowManager.LayoutParams.TYPE_PHONE,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP | Gravity.START;
            lp.x = dp(10);
            lp.y = dp(38);
            lp.width = Math.max(dp(200), getResources().getDisplayMetrics().widthPixels - dp(20));
            try {
                windowManager.addView(overlayView, lp);
            } catch (Exception e) {
                overlayView = null;
                stopSelf();
                return;
            }
        }
        if (titleView != null) titleView.setText(title);
        if (textView != null) textView.setText(text);
    }

    private View buildView() {
        FrameLayout root = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xF20B1422, 0xF209101A});
        bg.setCornerRadius(dp(14));
        bg.setStroke(dp(1), 0x8843E6DB);
        root.setBackground(bg);
        root.setElevation(dp(12));
        root.setPadding(dp(12), dp(9), dp(12), dp(9));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);

        View dot = new View(this);
        GradientDrawable dotBg = new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        dotBg.setColor(0xFF43E6DB);
        dot.setBackground(dotBg);
        LinearLayout.LayoutParams dotLp = new LinearLayout.LayoutParams(dp(7), dp(7));
        dotLp.setMarginEnd(dp(9));
        row.addView(dot, dotLp);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        row.addView(col, colLp);

        titleView = new TextView(this);
        titleView.setTextColor(0xFFD8F8F4);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setSingleLine(true);
        titleView.setEllipsize(TextUtils.TruncateAt.END);
        col.addView(titleView);

        textView = new TextView(this);
        textView.setTextColor(0xFF93ADBD);
        textView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);
        textView.setMaxLines(3);
        textView.setEllipsize(TextUtils.TruncateAt.END);
        textView.setLineSpacing(dp(1), 1f);
        LinearLayout.LayoutParams textLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        textLp.topMargin = dp(2);
        col.addView(textView, textLp);

        ProgressBar bar = new ProgressBar(this);
        if (Build.VERSION.SDK_INT >= 21) {
            bar.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(0xFF43E6DB));
        }
        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(dp(16), dp(16));
        barLp.setMarginStart(dp(10));
        row.addView(bar, barLp);

        root.addView(row, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));
        return root;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(autoHide);
        if (overlayView != null && windowManager != null) {
            try { windowManager.removeView(overlayView); } catch (Exception ignored) {}
            overlayView = null;
        }
        try { stopForeground(true); } catch (Exception ignored) {}
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
