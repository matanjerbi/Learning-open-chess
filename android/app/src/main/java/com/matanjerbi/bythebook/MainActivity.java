package com.matanjerbi.bythebook;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** מציג את האפליקציה מתוך הקבצים שב-APK. אין הרשאת אינטרנט. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private TextToSpeech tts;
    private volatile boolean hebrew;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF8E2F1C);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                return HOST.equals(u.getHost()) ? asset(u.getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        });
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Speaker(), "Native");
        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            boolean ok = tts.setLanguage(new Locale("iw", "IL")) >= TextToSpeech.LANG_AVAILABLE;
            if (ok) bestVoice();
            hebrew = ok;
        }, "com.google.android.tts"); // אם המנוע של גוגל לא מותקן, המערכת עוברת לברירת המחדל
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { finished(id); }
            @Override public void onError(String id) { finished(id); }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** בוחר את הקול העברי האיכותי ביותר שכבר מותקן במכשיר. */
    private void bestVoice() {
        try {
            Voice best = tts.getVoice();
            for (Voice v : tts.getVoices()) {
                String lang = v.getLocale().getLanguage();
                if (!(lang.equals("iw") || lang.equals("he")) || v.isNetworkConnectionRequired()
                        || v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (best == null || v.getQuality() > best.getQuality()) best = v;
            }
            if (best != null) tts.setVoice(best);
        } catch (RuntimeException ignored) { }
    }

    private void finished(String id) {
        int n = Integer.parseInt(id);
        runOnUiThread(() -> web.evaluateJavascript("window.ttsDone && ttsDone(" + n + ")", null));
    }

    /** קריינות הסרטונים, דרך מנוע הדיבור של הטלפון. */
    private class Speaker {
        @JavascriptInterface public boolean ready() { return hebrew; }
        @JavascriptInterface public void stop() { tts.stop(); }
        @JavascriptInterface public void speak(String text, String id, float rate) {
            tts.setSpeechRate(rate);
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.ERROR) finished(id);
        }
    }

    @Override protected void onPause() { super.onPause(); web.evaluateJavascript("window.appPause && appPause()", null); }

    private WebResourceResponse asset(String path) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        try {
            String type = mime(path);
            return new WebResourceResponse(type, type.startsWith("text") || type.endsWith("json") ? "utf-8" : null,
                    200, "OK", h, getAssets().open(path.substring(1)));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? appBack() : false", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override protected void onDestroy() { tts.shutdown(); web.destroy(); super.onDestroy(); }
}
