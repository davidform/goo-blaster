package @APP_ID@;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

// 全螢幕：狀態列、導覽列藏起來，從邊緣滑一下才會暫時出現。
// 為什麼：孩子在螢幕邊緣拉彈弓，會變成 Android 的「邊緣滑＝返回」手勢，玩到一半被丟回地圖。
//   導覽列藏著的時候，第一次邊緣滑只會叫出導覽列，第二次才是返回。
public class MainActivity extends BridgeActivity {
    private static final int SEA = 0xFF123A5E;
    private int density;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 相機孔旁邊的留白（capacitor.config.json 的 adjustMarginsForEdgeToEdge）預設是白的：改成遊戲的深藍色（跟 theme-color 一樣）
        getWindow().getDecorView().setBackgroundColor(SEA);
        ((View) getBridge().getWebView().getParent()).setBackgroundColor(SEA);
        // 系統字體調大時 WebView 會把網頁的字一起放大，版面會擠壞：遊戲的字已經照孩子看得清楚的大小排好，固定 100%
        getBridge().getWebView().getSettings().setTextZoom(100);
        density = getResources().getConfiguration().densityDpi;
        hideBars();
    }

    // 摺疊機打開／合起來：螢幕密度可能跟著變。我們不讓 Android 重開畫面（玩到一半會回到標題，見 prepare.js），
    // 但 WebView 有時還照舊的密度算網頁寬度（模擬器量到 122%，右邊會跑出螢幕）→ 高度縮 1 像素再放回來，讓它重新量一次
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (c.densityDpi == density) return;
        density = c.densityDpi;
        final View w = getBridge().getWebView();
        w.postDelayed(() -> {
            final ViewGroup.LayoutParams p = w.getLayoutParams();
            p.height = Math.max(1, w.getHeight() - 1);
            w.setLayoutParams(p);
            w.postDelayed(() -> {
                p.height = ViewGroup.LayoutParams.MATCH_PARENT;
                w.setLayoutParams(p);
            }, 100);
        }, 300);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
