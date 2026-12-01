package com.deepseek.dsh;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Keeps the screen awake while the Harness is executing a task.
 *
 * The WebView can be paused or repainted while the app is in the background.
 * A foreground service + wake lock keeps the display alive so UI automation
 * commands have a visible, interactive screen to work with. It is released as
 * soon as the agent turn finishes.
 */
public class KeepAliveService extends Service {
    public static final String ACTION_START = "com.deepseek.dsh.KEEPALIVE_START";
    public static final String ACTION_STOP = "com.deepseek.dsh.KEEPALIVE_STOP";
    public static final String EXTRA_ACTION = "dsh_action";

    private static final String CHANNEL = "dsh_task";
    private static final int NOTIFICATION_ID = 0x4453;
    private static final long MAX_HOLD_MS = 30 * 60 * 1000L;

    private PowerManager.WakeLock wakeLock;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? "" : intent.getStringExtra(EXTRA_ACTION);
        if (action == null) action = "";
        if ("stop".equals(action) || ACTION_STOP.equals(intent == null ? null : intent.getAction())) {
            // If a caller used startForegroundService() to deliver "stop",
            // Android still requires a startForeground() call before stopSelf().
            startForegroundCompat();
            release();
            stopSelf();
            return START_NOT_STICKY;
        }

        startForegroundCompat();
        acquire();
        return START_NOT_STICKY;
    }

    private void startForegroundCompat() {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, piFlags);

        b.setContentTitle("Harness 正在执行任务")
                .setContentText("屏幕保持常亮，任务结束后自动释放")
                .setSmallIcon(R.drawable.ic_launcher)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pi)
                .setPriority(Notification.PRIORITY_LOW);

        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, n);
        }
    }

    @SuppressWarnings("deprecation")
    private void acquire() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm == null) return;
        wakeLock = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "dsh:harness-task");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(MAX_HOLD_MS);
    }

    private void release() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (RuntimeException ignored) {}
        }
        wakeLock = null;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL, "Harness 任务", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("任务执行期间保持屏幕常亮");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        release();
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        release();
        try { stopForeground(true); } catch (RuntimeException ignored) {}
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
