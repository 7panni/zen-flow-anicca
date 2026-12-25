package com.qiye.sewuchang.flow;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.content.res.Configuration;
import android.os.Build;
import android.webkit.*;

public final class FlowActivity extends Activity {
    private WebView page;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(0xfffaf7ee);
        getWindow().setNavigationBarColor(0xfffaf7ee);
        page = new WebView(this);
        page.setBackgroundColor(0xfffaf7ee);
        page.setOverScrollMode(View.OVER_SCROLL_NEVER);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().getDecorView().findViewById(android.R.id.content).setOnApplyWindowInsetsListener((v, wi) -> {
                android.graphics.Insets edges = wi.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                if (landscape()) {
                    v.setPadding(0, 0, 0, 0);
                    android.graphics.Insets cutout = wi.getInsets(WindowInsets.Type.displayCutout());
                    left = cutout.left;
                    right = cutout.right;
                } else {
                    left = right = 0;
                    if (Build.VERSION.SDK_INT >= 35)
                        v.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                    else v.setPadding(0, 0, 0, 0);
                }
                updateControls();
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(page);
        fitDisplay();
        WebSettings settings = page.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                updateControls();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (req.hasGesture() && "https".equals(u.getScheme()) && ("github.com".equals(u.getHost()) || "7panni.com".equals(u.getHost()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        page.loadUrl("file:///android_asset/index.html");
    }
    private int left, right;
    private boolean landscape() {
        return getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
    }
    private void updateControls() {
        float scale = getResources().getDisplayMetrics().density;
        page.evaluateJavascript("if(document.documentElement){document.documentElement.style.setProperty('--cut-left','"
            + Math.round(left/scale) + "px');document.documentElement.style.setProperty('--cut-right','"
            + Math.round(right/scale) + "px')}",null);
    }
    private void fitDisplay() {
        boolean wide = landscape();
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = !wide ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                : Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(!wide && Build.VERSION.SDK_INT < 35);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                if (wide) {
                    bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    bars.hide(WindowInsets.Type.systemBars());
                } else {
                    bars.show(WindowInsets.Type.systemBars());
                }
            }
        } else {
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            if (wide) flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
            decor.setSystemUiVisibility(flags);
        }
        decor.requestApplyInsets();
    }
    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        fitDisplay();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && page != null && landscape()) fitDisplay();
    }
    @Override protected void onPause() {
        page.evaluateJavascript("stopInput(); if(creek.ctx)creek.ctx.suspend()",null);
        page.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        page.onResume();
        page.evaluateJavascript("if(typeof creek!=='undefined')creek.visibility()",null);
    }
    @Override protected void onDestroy() {
        page.destroy();
        super.onDestroy();
    }
}
