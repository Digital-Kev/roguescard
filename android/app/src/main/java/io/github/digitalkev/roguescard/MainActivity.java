package io.github.digitalkev.roguescard;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the web game, which is stored inside the app. */
public class MainActivity extends Activity {
    /** Reserved by Google for files inside an app: a secure address that never reaches the internet. */
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private FrameLayout root;
    private View video;
    private WebChromeClient.CustomViewCallback videoDone;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(in);
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // the game has its own "larger text" setting
        web.setBackgroundColor(0);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        if (saved == null) web.loadUrl("https://" + HOST + "/index.html");
        else web.restoreState(saved);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    }

    /** The game closes what is open; on the main menu the app steps aside. */
    private void back() {
        if (video != null) {
            videoDone.onCustomViewHidden();
            return;
        }
        web.evaluateJavascript("window.dispatchEvent(new Event('app-back',{cancelable:true}))", unhandled -> {
            if (!"false".equals(unhandled)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.resumeTimers();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            if (r.hasGesture()) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                } catch (android.content.ActivityNotFoundException e) {
                    // no browser on this device
                }
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            try {
                return open("www" + u.getPath(), r.getRequestHeaders().get("Range"));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", new HashMap<>(), null);
            }
        }
    }

    /** One stored file, or the piece of it a video or sound player asks for. */
    private WebResourceResponse open(String path, String range) throws IOException {
        String type = type(path);
        Map<String, String> head = new HashMap<>();
        head.put("Cache-Control", "no-cache");
        if (!type.startsWith("video/") && !type.startsWith("audio/")) {
            return new WebResourceResponse(type, type.startsWith("image/png") ? null : "utf-8", 200, "OK", head, getAssets().open(path));
        }
        long size;
        try (AssetFileDescriptor fd = getAssets().openFd(path)) {
            size = fd.getLength();
        }
        head.put("Accept-Ranges", "bytes");
        long from = 0;
        long to = size - 1;
        boolean part = range != null && range.matches("bytes=\\d{1,15}-\\d{0,15}");
        if (part) {
            String[] ends = range.substring(6).split("-");
            from = Long.parseLong(ends[0]);
            if (ends.length > 1) to = Math.min(to, Long.parseLong(ends[1]));
            if (from > to) {
                head.put("Content-Range", "bytes */" + size);
                return new WebResourceResponse(type, null, 416, "Range Not Satisfiable", head, null);
            }
            head.put("Content-Range", "bytes " + from + "-" + to + "/" + size);
        }
        head.put("Content-Length", String.valueOf(to - from + 1));
        InputStream in = getAssets().open(path);
        for (long left = from; left > 0; ) {
            long n = in.skip(left);
            if (n <= 0) break;
            left -= n;
        }
        return new WebResourceResponse(type, null, part ? 206 : 200, part ? "Partial Content" : "OK", head, new Piece(in, to - from + 1));
    }

    private static String type(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "mp3": return "audio/mpeg";
            case "mp4": return "video/mp4";
            default: return "application/json";
        }
    }

    /** Stops after a number of bytes. */
    private static class Piece extends InputStream {
        private final InputStream in;
        private long left;

        Piece(InputStream in, long left) {
            this.in = in;
            this.left = left;
        }

        @Override
        public int read() throws IOException {
            if (left <= 0) return -1;
            left--;
            return in.read();
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (left <= 0) return -1;
            int n = in.read(b, off, (int) Math.min(len, left));
            if (n > 0) left -= n;
            return n;
        }

        @Override
        public void close() throws IOException {
            in.close();
        }
    }

    /** Full-screen button of the explainer video. */
    private class Chrome extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback done) {
            video = view;
            videoDone = done;
            view.setBackgroundColor(0xFF000000);
            root.addView(view);
        }

        @Override
        public void onHideCustomView() {
            root.removeView(video);
            video = null;
        }
    }
}
