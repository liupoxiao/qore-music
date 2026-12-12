package com.qoremusic.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MusicForegroundService extends Service {

    public static final String ACTION_UPDATE_METADATA = "com.qoremusic.app.ACTION_UPDATE_METADATA";
    public static final String ACTION_UPDATE_STATE = "com.qoremusic.app.ACTION_UPDATE_STATE";
    public static final String ACTION_STOP_SERVICE = "com.qoremusic.app.ACTION_STOP_SERVICE";

    private static final String ACTION_MEDIA_PREV = "com.qoremusic.app.MEDIA_PREV";
    private static final String ACTION_MEDIA_TOGGLE = "com.qoremusic.app.MEDIA_TOGGLE";
    private static final String ACTION_MEDIA_NEXT = "com.qoremusic.app.MEDIA_NEXT";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_ALBUM = "album";
    public static final String EXTRA_COVER_URL = "coverUrl";
    public static final String EXTRA_DURATION_MS = "durationMs";
    public static final String EXTRA_IS_PLAYING = "isPlaying";
    public static final String EXTRA_POSITION_MS = "positionMs";

    private static final String CHANNEL_ID = "qore_music_playback";
    private static final int NOTIFICATION_ID = 7001;

    private MediaSessionCompat mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private PowerManager.WakeLock wakeLock;
    private final ExecutorService artworkExecutor = Executors.newSingleThreadExecutor();

    private volatile String currentTitle = "Qore Music";
    private volatile String currentArtist = "";
    private volatile String currentAlbum = "";
    private volatile String currentCoverUrl = "";
    private volatile Bitmap currentBitmap = null;
    private volatile long currentDurationMs = 0L;
    private volatile long currentPositionMs = 0L;
    private volatile boolean currentIsPlaying = false;
    private volatile boolean isForegroundStarted = false;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if (
            focusChange == AudioManager.AUDIOFOCUS_LOSS ||
            focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
        ) {
            if (currentIsPlaying) {
                MediaPlaybackPlugin.emitMediaAction("pause", null);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "QoreMusic::PlaybackLock");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSessionCompat(this, "QoreMusicSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                requestAudioFocus();
                MediaPlaybackPlugin.emitMediaAction("play", null);
            }

            @Override
            public void onPause() {
                MediaPlaybackPlugin.emitMediaAction("pause", null);
            }

            @Override
            public void onSkipToNext() {
                MediaPlaybackPlugin.emitMediaAction("next", null);
            }

            @Override
            public void onSkipToPrevious() {
                MediaPlaybackPlugin.emitMediaAction("prev", null);
            }

            @Override
            public void onSeekTo(long pos) {
                MediaPlaybackPlugin.emitMediaAction("seek", pos);
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }
        MediaButtonReceiver.handleIntent(mediaSession, intent);
        String action = intent.getAction();
        if (ACTION_STOP_SERVICE.equals(action)) {
            stopPlaybackService();
            return START_NOT_STICKY;
        } else if (ACTION_MEDIA_PREV.equals(action)) {
            MediaPlaybackPlugin.emitMediaAction("prev", null);
            return START_STICKY;
        } else if (ACTION_MEDIA_TOGGLE.equals(action)) {
            MediaPlaybackPlugin.emitMediaAction(currentIsPlaying ? "pause" : "play", null);
            return START_STICKY;
        } else if (ACTION_MEDIA_NEXT.equals(action)) {
            MediaPlaybackPlugin.emitMediaAction("next", null);
            return START_STICKY;
        } else if (ACTION_UPDATE_METADATA.equals(action)) {
            currentTitle = nonNullOr(intent.getStringExtra(EXTRA_TITLE), "Qore Music");
            currentArtist = nonNullOr(intent.getStringExtra(EXTRA_ARTIST), "");
            currentAlbum = nonNullOr(intent.getStringExtra(EXTRA_ALBUM), "");
            currentDurationMs = Math.max(0L, intent.getLongExtra(EXTRA_DURATION_MS, 0L));
            String nextCover = nonNullOr(intent.getStringExtra(EXTRA_COVER_URL), "");
            if (!nextCover.equals(currentCoverUrl)) {
                currentCoverUrl = nextCover;
                currentBitmap = null;
                fetchArtworkAsync(nextCover);
            }
            pushSessionMetadata();
            refreshNotification();
        } else if (ACTION_UPDATE_STATE.equals(action)) {
            currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);
            currentPositionMs = Math.max(0L, intent.getLongExtra(EXTRA_POSITION_MS, 0L));
            long dur = intent.getLongExtra(EXTRA_DURATION_MS, -1L);
            if (dur >= 0) currentDurationMs = dur;

            if (currentIsPlaying) {
                requestAudioFocus();
                acquireWakeLock();
            } else {
                releaseWakeLock();
            }

            pushPlaybackState();
            refreshNotification();
        }
        return START_STICKY;
    }

    private void fetchArtworkAsync(String coverUrl) {
        if (coverUrl == null || !coverUrl.startsWith("http")) return;
        artworkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(coverUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null && coverUrl.equals(currentCoverUrl)) {
                        currentBitmap = bmp;
                        pushSessionMetadata();
                        refreshNotification();
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void pushSessionMetadata() {
        MediaMetadataCompat.Builder builder = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentAlbum)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, currentDurationMs);
        if (currentBitmap != null) {
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, currentBitmap);
        }
        mediaSession.setMetadata(builder.build());
    }

    private void pushPlaybackState() {
        long actions =
            PlaybackStateCompat.ACTION_PLAY |
            PlaybackStateCompat.ACTION_PAUSE |
            PlaybackStateCompat.ACTION_PLAY_PAUSE |
            PlaybackStateCompat.ACTION_SKIP_TO_NEXT |
            PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS |
            PlaybackStateCompat.ACTION_SEEK_TO;
        int state = currentIsPlaying
            ? PlaybackStateCompat.STATE_PLAYING
            : PlaybackStateCompat.STATE_PAUSED;
        PlaybackStateCompat playbackState = new PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(state, currentPositionMs, currentIsPlaying ? 1.0f : 0.0f)
            .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private void refreshNotification() {
        Notification notification = buildNotification();
        if (!isForegroundStarted) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
                isForegroundStarted = true;
            } catch (SecurityException ignored) {
                // Notification permission denied on Android 13+; playback in WebView continues
            }
        } else {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                try {
                    nm.notify(NOTIFICATION_ID, notification);
                } catch (SecurityException ignored) {
                }
            }
        }
    }

    private Notification buildNotification() {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevIntent = serviceActionPendingIntent(ACTION_MEDIA_PREV, 1);
        PendingIntent toggleIntent = serviceActionPendingIntent(ACTION_MEDIA_TOGGLE, 2);
        PendingIntent nextIntent = serviceActionPendingIntent(ACTION_MEDIA_NEXT, 3);

        int toggleIcon = currentIsPlaying
            ? android.R.drawable.ic_media_pause
            : android.R.drawable.ic_media_play;
        String toggleLabel = currentIsPlaying ? "暂停" : "播放";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText(currentAlbum)
            .setContentIntent(contentIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(currentIsPlaying)
            .addAction(android.R.drawable.ic_media_previous, "上一首", prevIntent)
            .addAction(toggleIcon, toggleLabel, toggleIntent)
            .addAction(android.R.drawable.ic_media_next, "下一首", nextIntent)
            .setStyle(
                new MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2)
            );

        if (currentBitmap != null) {
            builder.setLargeIcon(currentBitmap);
        }
        return builder.build();
    }

    private PendingIntent serviceActionPendingIntent(String action, int reqCode) {
        Intent intent = new Intent(this, MusicForegroundService.class);
        intent.setAction(action);
        return PendingIntent.getService(
            this,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "音乐播放控制",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("在后台与锁屏状态持续播放音乐并显示媒体控制器");
            channel.setShowBadge(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private void requestAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setOnAudioFocusChangeListener(focusListener)
                    .build();
            }
            audioManager.requestAudioFocus(audioFocusRequest);
        }
    }

    private void acquireWakeLock() {
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(4 * 60 * 60 * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
    }

    private void stopPlaybackService() {
        releaseWakeLock();
        isForegroundStarted = false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
            audioManager.abandonAudioFocusRequest(audioFocusRequest);
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        artworkExecutor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static String nonNullOr(String val, String fallback) {
        return val != null ? val : fallback;
    }
}
