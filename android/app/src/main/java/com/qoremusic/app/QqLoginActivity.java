package com.qoremusic.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.util.LinkedHashMap;
import java.util.Map;

public class QqLoginActivity extends AppCompatActivity {

    public static final String EXTRA_COOKIE = "qq_cookie";

    private WebView webView;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean finished = false;

    private final Runnable cookiePoller = new Runnable() {
        @Override
        public void run() {
            if (finished) return;
            if (checkAndReturnCookies()) return;
            handler.postDelayed(this, 1000);
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0B0B0F"));

        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(Color.parseColor("#14141C"));
        final int padH = dp(12);
        final int padV = dp(8);
        topBar.setPadding(padH, padV, padH, padV);

        Button closeBtn = new Button(this);
        closeBtn.setText("关闭");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setBackgroundColor(Color.TRANSPARENT);
        closeBtn.setAllCaps(false);
        closeBtn.setOnClickListener(v -> cancelAndFinish());

        TextView titleView = new TextView(this);
        titleView.setText("登录 QQ 音乐（授权后自动同步）");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(14f);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        );
        titleLp.setMarginStart(dp(8));

        topBar.addView(closeBtn);
        topBar.addView(titleView, titleLp);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUserAgentString(
            "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
        );

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);
        cm.removeAllCookies(null);
        cm.flush();

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                checkAndReturnCookies();
                if (url != null && url.contains("y.qq.com")) {
                    view.evaluateJavascript(
                        "setTimeout(function(){" +
                        "var b=document.querySelector('.top_login__link,.mod_top_login a,.login__btn');" +
                        "if(b&&typeof b.click==='function'){b.click();}" +
                        "},700);",
                        null
                    );
                }
            }
        });

        root.addView(
            topBar,
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        );
        root.addView(
            webView,
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        );

        setContentView(root);

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime());
            topBar.setPadding(bars.left + padH, bars.top + padV, bars.right + padH, padV);
            root.setPadding(0, 0, 0, imeVisible ? ime.bottom : bars.bottom);
            return insets;
        });

        webView.loadUrl("https://y.qq.com/");
        handler.postDelayed(cookiePoller, 1000);
    }

    private boolean checkAndReturnCookies() {
        CookieManager cm = CookieManager.getInstance();
        String c1 = cm.getCookie("https://y.qq.com/");
        String c2 = cm.getCookie("https://u.y.qq.com/");
        String c3 = cm.getCookie("https://qq.com/");

        Map<String, String> merged = new LinkedHashMap<>();
        parseIntoMap(c3, merged);
        parseIntoMap(c2, merged);
        parseIntoMap(c1, merged);

        String key = merged.containsKey("qm_keyst") ? merged.get("qm_keyst") : merged.get("qqmusic_key");
        String uin = firstNonEmpty(
            merged.get("uin"),
            merged.get("p_uin"),
            merged.get("wxuin"),
            merged.get("euin")
        );

        if (key != null && key.length() > 10 && uin != null && !uin.equals("0") && !uin.isEmpty()) {
            StringBuilder sb = new StringBuilder();
            for (Map.Entry<String, String> entry : merged.entrySet()) {
                if (sb.length() > 0) sb.append("; ");
                sb.append(entry.getKey()).append("=").append(entry.getValue());
            }
            finished = true;
            handler.removeCallbacksAndMessages(null);
            Intent data = new Intent();
            data.putExtra(EXTRA_COOKIE, sb.toString());
            setResult(RESULT_OK, data);
            finish();
            return true;
        }
        return false;
    }

    private static void parseIntoMap(String raw, Map<String, String> target) {
        if (raw == null || raw.isEmpty()) return;
        String[] parts = raw.split(";");
        for (String part : parts) {
            int eq = part.indexOf('=');
            if (eq > 0) {
                String k = part.substring(0, eq).trim();
                String v = part.substring(eq + 1).trim();
                if (!k.isEmpty() && !v.isEmpty()) {
                    target.put(k, v);
                }
            }
        }
    }

    private static String firstNonEmpty(String... values) {
        for (String val : values) {
            if (val != null && !val.trim().isEmpty()) {
                return val.trim();
            }
        }
        return null;
    }

    private void cancelAndFinish() {
        finished = true;
        handler.removeCallbacksAndMessages(null);
        setResult(RESULT_CANCELED);
        finish();
    }

    @Override
    protected void onDestroy() {
        finished = true;
        handler.removeCallbacksAndMessages(null);
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
