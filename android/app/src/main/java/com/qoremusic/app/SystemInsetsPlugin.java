package com.qoremusic.app;

import android.app.Activity;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.util.Locale;

@CapacitorPlugin(name = "SystemInsets")
public class SystemInsetsPlugin extends Plugin {

    private static WeakReference<SystemInsetsPlugin> activeInstance = new WeakReference<>(null);
    private static int cachedTop = 0;
    private static int cachedRight = 0;
    private static int cachedBottom = 0;
    private static int cachedLeft = 0;
    private static int cachedIme = 0;

    private WebViewListener pageListener;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);

        if (pageListener == null && getBridge() != null) {
            pageListener = new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    super.onPageCommitVisible(view, url);
                    injectCssToBridge(getBridge(), cachedTop, cachedRight, cachedBottom, cachedLeft, cachedIme);
                }
            };
            getBridge().addWebViewListener(pageListener);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (pageListener != null && getBridge() != null) {
            getBridge().removeWebViewListener(pageListener);
            pageListener = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getInsets(PluginCall call) {
        call.resolve(buildPayload(cachedTop, cachedRight, cachedBottom, cachedLeft, cachedIme));
    }

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void setSystemBarStyle(PluginCall call) {
        boolean isLight = Boolean.TRUE.equals(call.getBoolean("isLight", false));
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        getBridge().executeOnMainThread(() -> {
            Window window = activity.getWindow();
            if (window != null) {
                View decorView = window.getDecorView();
                WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, decorView);
                controller.setAppearanceLightStatusBars(isLight);
                controller.setAppearanceLightNavigationBars(isLight);

                int bgColor = isLight ? Color.parseColor("#F5F5F7") : Color.parseColor("#0B0B0F");
                decorView.setBackgroundColor(bgColor);
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().setBackgroundColor(bgColor);
                }

                window.setStatusBarColor(Color.TRANSPARENT);
                window.setNavigationBarColor(Color.TRANSPARENT);
                View statusBarBg = decorView.findViewById(android.R.id.statusBarBackground);
                if (statusBarBg != null) {
                    statusBarBg.setBackgroundColor(Color.TRANSPARENT);
                }
            }
            call.resolve();
        });
    }

    public static void updateInsets(Bridge bridge, int top, int right, int bottom, int left, int ime) {
        boolean changed =
            top != cachedTop ||
            right != cachedRight ||
            bottom != cachedBottom ||
            left != cachedLeft ||
            ime != cachedIme;

        cachedTop = Math.max(0, top);
        cachedRight = Math.max(0, right);
        cachedBottom = Math.max(0, bottom);
        cachedLeft = Math.max(0, left);
        cachedIme = Math.max(0, ime);

        injectCssToBridge(bridge, cachedTop, cachedRight, cachedBottom, cachedLeft, cachedIme);

        SystemInsetsPlugin instance = activeInstance.get();
        if (changed && instance != null) {
            instance.notifyListeners(
                "insetsChanged",
                buildPayload(cachedTop, cachedRight, cachedBottom, cachedLeft, cachedIme)
            );
        }
    }

    private static JSObject buildPayload(int top, int right, int bottom, int left, int ime) {
        JSObject obj = new JSObject();
        obj.put("top", top);
        obj.put("right", right);
        obj.put("bottom", bottom);
        obj.put("left", left);
        obj.put("ime", ime);
        return obj;
    }

    private static void injectCssToBridge(
        Bridge bridge,
        int top,
        int right,
        int bottom,
        int left,
        int ime
    ) {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = String.format(
            Locale.US,
            "try{var s=document.documentElement.style;" +
            "s.setProperty('--native-inset-top','%dpx');" +
            "s.setProperty('--native-inset-right','%dpx');" +
            "s.setProperty('--native-inset-bottom','%dpx');" +
            "s.setProperty('--native-inset-left','%dpx');" +
            "s.setProperty('--native-inset-ime','%dpx');" +
            "s.setProperty('--safe-area-inset-top','%dpx');" +
            "s.setProperty('--safe-area-inset-right','%dpx');" +
            "s.setProperty('--safe-area-inset-bottom','%dpx');" +
            "s.setProperty('--safe-area-inset-left','%dpx');" +
            "}catch(e){}",
            top,
            right,
            bottom,
            left,
            ime,
            top,
            right,
            bottom,
            left
        );
        bridge.executeOnMainThread(() -> {
            if (bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }
}
