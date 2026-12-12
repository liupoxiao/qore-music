package com.qoremusic.app;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.Nullable;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "MediaPlayback")
public class MediaPlaybackPlugin extends Plugin {

    private static WeakReference<MediaPlaybackPlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    @PluginMethod
    public void updateMetadata(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(ctx, MusicForegroundService.class);
        intent.setAction(MusicForegroundService.ACTION_UPDATE_METADATA);
        intent.putExtra(MusicForegroundService.EXTRA_TITLE, call.getString("title", "Qore Music"));
        intent.putExtra(MusicForegroundService.EXTRA_ARTIST, call.getString("artist", ""));
        intent.putExtra(MusicForegroundService.EXTRA_ALBUM, call.getString("album", ""));
        intent.putExtra(MusicForegroundService.EXTRA_COVER_URL, call.getString("coverUrl", ""));
        Integer dur = call.getInt("durationMs", 0);
        intent.putExtra(MusicForegroundService.EXTRA_DURATION_MS, dur != null ? dur.longValue() : 0L);

        startServiceCompat(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void updatePlaybackState(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(ctx, MusicForegroundService.class);
        intent.setAction(MusicForegroundService.ACTION_UPDATE_STATE);
        intent.putExtra(
            MusicForegroundService.EXTRA_IS_PLAYING,
            Boolean.TRUE.equals(call.getBoolean("isPlaying", false))
        );
        Integer pos = call.getInt("positionMs", 0);
        Integer dur = call.getInt("durationMs", 0);
        intent.putExtra(MusicForegroundService.EXTRA_POSITION_MS, pos != null ? pos.longValue() : 0L);
        intent.putExtra(MusicForegroundService.EXTRA_DURATION_MS, dur != null ? dur.longValue() : 0L);

        startServiceCompat(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            Intent intent = new Intent(ctx, MusicForegroundService.class);
            intent.setAction(MusicForegroundService.ACTION_STOP_SERVICE);
            ctx.startService(intent);
        }
        call.resolve();
    }

    public static void emitMediaAction(String action, @Nullable Long positionMs) {
        MediaPlaybackPlugin instance = activeInstance.get();
        if (instance == null) return;
        JSObject payload = new JSObject();
        payload.put("action", action);
        if (positionMs != null) {
            payload.put("positionMs", positionMs);
        }
        instance.notifyListeners("mediaAction", payload);
    }

    private static void startServiceCompat(Context ctx, Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(intent);
        } else {
            ctx.startService(intent);
        }
    }
}
